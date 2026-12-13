// S3: licensed pros from NYC DOB license data ("DOB License Info", NYC Open Data t8hj-ruu2).
// Public, no key. Only ACTIVE licenses are returned, and never contact details.
// Falls back to a recorded list (fixtures/nyc/pros.json) when the city API is down
// or MOCK_NYC=1.
import type { LicensedPro, ProTrade } from "../../../../shared/contract.ts";
import { fixture } from "../mock.ts";
import { fetchNYC, nycMock, openDataUrl } from "./nyc.ts";

const DATASET = "t8hj-ruu2";

/** DOB license types per trade we offer. */
export const LICENSE_TYPES: Record<ProTrade, string[]> = {
  plumber: ["MASTER PLUMBER"],
  electrician: ["ELECTRICAL CONTRACTOR", "ELECTRICAL FIRM"],
  general_contractor: ["GENERAL CONTRACTOR"],
  oil_burner: ["OIL BURNER INSTALLER"],
  fire_suppression: ["FIRE SUPPRESSION CONTRACTOR"],
};

/** DOB's public license search, where anyone can check a license number. */
export const DOB_LICENSE_SEARCH = "https://a810-bisweb.nyc.gov/bisweb/LicenseTypeServlet?vlfirst=N";

type Row = {
  license_type?: string;
  license_number?: string;
  first_name?: string;
  last_name?: string;
  business_name?: string;
  business_zip_code?: string;
  license_status?: string;
};

const SMALL = new Set(["of", "and", "the"]);
const titleCase = (s: string) =>
  s
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b([a-z])([a-z']*)/g, (w, first: string, rest: string) => (SMALL.has(w) ? w : first.toUpperCase() + rest))
    .replace(/^([a-z])/, (c) => c.toUpperCase())
    .replace(/\b(Llc|Inc|Corp|Co)\b/g, (w) => (w === "Llc" ? "LLC" : w));

function toPro(row: Row): LicensedPro | null {
  if (row.license_status?.trim().toUpperCase() !== "ACTIVE" || !row.license_number) return null;
  const person = [row.first_name, row.last_name].filter(Boolean).join(" ");
  const name = row.business_name?.trim() || person;
  if (!name) return null;
  return { name: titleCase(name), license: row.license_number.trim(), status: "ACTIVE", verifyUrl: DOB_LICENSE_SEARCH };
}

const quote = (s: string) => `'${s.replace(/'/g, "''")}'`;

async function query(types: string[], zipClause: string, limit: number): Promise<Row[]> {
  const url = new URL(`${DATASET}.json`, openDataUrl);
  url.search = new URLSearchParams({
    $select: "license_type,license_number,first_name,last_name,business_name,business_zip_code,license_status",
    $where: `license_status = 'ACTIVE' AND license_type in (${types.map(quote).join(",")})${zipClause}`,
    $order: "business_name ASC",
    $limit: String(limit),
  }).toString();
  const rows = await fetchNYC<Row[]>(url, 5_000);
  if (!Array.isArray(rows)) throw new Error("Unexpected response from DOB License Info");
  return rows;
}

function unique(pros: (LicensedPro | null)[], limit: number): LicensedPro[] {
  const seen = new Set<string>();
  const out: LicensedPro[] = [];
  for (const p of pros) {
    if (!p || seen.has(p.license)) continue;
    seen.add(p.license);
    out.push(p);
    if (out.length === limit) break;
  }
  return out;
}

/** ACTIVE DOB licensees for a trade, in the ZIP first, then nearby ZIPs (same first 3 digits). */
export async function findLicensedPros(trade: ProTrade, zip?: string, limit = 8): Promise<LicensedPro[]> {
  const types = LICENSE_TYPES[trade];
  const fromFixture = () => unique(fixture<Record<string, Row[]>>("nyc/pros.json")[trade]?.map(toPro) ?? [], limit);
  if (nycMock()) return fromFixture();
  try {
    const validZip = zip && /^\d{5}$/.test(zip) ? zip : undefined;
    let rows = await query(types, validZip ? ` AND business_zip_code = ${quote(validZip)}` : "", limit * 2);
    // Widen to nearby ZIPs, then the whole city (some trades, like electricians, list no business ZIP).
    if (validZip && rows.filter((r) => toPro(r)).length < 3) {
      rows = rows.concat(await query(types, ` AND starts_with(business_zip_code, ${quote(validZip.slice(0, 3))})`, limit * 2));
    }
    if (validZip && rows.filter((r) => toPro(r)).length < 3) rows = rows.concat(await query(types, "", limit * 2));
    return unique(rows.map(toPro), limit);
  } catch (error) {
    console.warn("DOB license lookup failed, using the recorded list", error);
    return fromFixture();
  }
}
