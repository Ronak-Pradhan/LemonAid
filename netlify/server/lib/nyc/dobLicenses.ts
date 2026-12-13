import { datasetUrl, nycJson } from "./client.ts";

const aliases = new Map(Object.entries({
  plumber: "MASTER PLUMBER", plumbing: "MASTER PLUMBER", electrician: "ELECTRICAL CONTRACTOR",
  electrical: "ELECTRICAL CONTRACTOR", contractor: "GENERAL CONTRACTOR",
}));

export function licenseType(trade: string) {
  const key = trade.trim().toLowerCase();
  return aliases.get(key) ?? key.toUpperCase();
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
    return [{ name, license, status: "ACTIVE" as const,
      verifyUrl: datasetUrl("t8hj-ruu2", { license_type: type, license_number: license }) }];
  });
}
