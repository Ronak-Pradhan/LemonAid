import { datasetUrl, nycJson } from "./client.ts";

const aliases = new Map(Object.entries({
  plumber: "MASTER PLUMBER", plumbing: "MASTER PLUMBER", electrician: "ELECTRICAL CONTRACTOR",
  electrical: "ELECTRICAL CONTRACTOR", contractor: "GENERAL CONTRACTOR", general: "GENERAL CONTRACTOR",
}));

export function licenseType(trade: string) {
  const key = trade.trim().toLowerCase();
  return aliases.get(key) ?? key.toUpperCase();
}

/** DOB's own license type codes (BIS "Skilled Trades Licensees" search form). */
const BIS_CODE: Record<string, string> = {
  "ELECTRICAL CONTRACTOR": "A", "ELECTRICAL FIRM": "B", "FIRE SUPPRESSION CONTRACTOR": "F",
  "GENERAL CONTRACTOR": "G", "OIL BURNER INSTALLER": "O", "MASTER PLUMBER": "P",
};
const BIS = "https://a810-bisweb.nyc.gov/bisweb";

/** The DOB page a person can read for one license (status, expiration, insurance), not the raw open-data row. */
export function verifyUrl(type: string, license: string) {
  const code = BIS_CODE[type];
  if (!code) return `${BIS}/LicenseTypeServlet?vlfirst=N`;
  const params = new URLSearchParams({ licensetype: code, licno: license.padStart(6, "0"), requestid: "0" });
  return `${BIS}/LicenseQueryServlet?${params}`;
}

/** Words that read better upper-case or lower-case than in title case. */
const KEEP_UPPER = new Set(["LLC", "LLP", "PC", "NYC", "NY", "USA", "HVAC", "II", "III", "IV"]);
const KEEP_LOWER = new Set(["and", "of", "the", "for", "at", "by", "in"]);

/** "A-LINE" -> "A-Line", "O'BRIEN" -> "O'Brien", "J.R." -> "J.R.". */
const titleWord = (w: string) => w.toLowerCase().replace(/(^|[-'./])([a-z])/g, (_, sep: string, c: string) => sep + c.toUpperCase());

/**
 * DOB names are all caps ("A-LINE PLBG AND HTG INC"). Title-case them but keep the
 * registered words: "Plbg" stays "Plbg", because some registered names already
 * repeat the expansion ("PLUMBING PLBG & PLBG CORP") and expanding would misquote them.
 * The verify link then shows the same name.
 */
export function displayName(raw: string) {
  return raw
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w, i) => {
      if (KEEP_UPPER.has(w.toUpperCase())) return w.toUpperCase();
      if (i > 0 && KEEP_LOWER.has(w.toLowerCase())) return w.toLowerCase();
      return titleWord(w);
    })
    .join(" ");
}

type DobLicense = {
  license_type: string; license_status: string; business_zip_code: string;
  license_number: string; business_name?: string; first_name?: string; last_name?: string;
};

export async function licensedPros(trade: string, zip: string) {
  const type = licenseType(trade);
  const rows = await nycJson<DobLicense[]>(datasetUrl("t8hj-ruu2", {
    license_type: type, license_status: "ACTIVE", business_zip_code: zip,
    $select: "license_type,license_status,business_zip_code,license_number,business_name,first_name,last_name",
    $order: "business_name,license_number", $limit: "100",
  }));
  return rows.flatMap(row => {
    const name = row.business_name?.trim() || [row.first_name, row.last_name].filter(Boolean).join(" ").trim();
    if (!name || !row.license_number || row.license_type !== type ||
        row.license_status !== "ACTIVE" || row.business_zip_code !== zip) return [];
    const license = String(row.license_number);
    return [{ name: displayName(name), license, status: "ACTIVE" as const, verifyUrl: verifyUrl(type, license) }];
  });
}
