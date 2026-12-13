import { CATEGORIES, type NYC311Details, type RepairIssue } from "../../../../shared/contract.ts";

export function manualUrl(category: string) {
  return "https://portal.311.nyc.gov/article/?kanumber=" + (category === "heat_hot_water" ? "KA-01036" : "KA-01074");
}

export function initialDetails(issue: RepairIssue): NYC311Details {
  return {
    address: issue.address, unit: issue.unit, borough: "", zip: "",
    category: issue.category, problem: "",
    description: issue.detected.map(d => d.evidence_en || d.evidence).filter(Boolean).join("\n"),
    contactName: "", phone: "", email: "",
  };
}

export function validateDetails(input: unknown): NYC311Details {
  if (!input || typeof input !== "object") throw Error("Check the complaint details.");
  const raw = input as Record<string, unknown>;
  const keys = ["address", "unit", "borough", "zip", "category", "problem", "description", "contactName", "phone", "email"] as const;
  const result = {} as NYC311Details;
  for (const key of keys) {
    if (typeof raw[key] !== "string" || raw[key].length > (key === "description" ? 4000 : 200)) throw Error("Check the complaint details.");
    Object.assign(result, { [key]: raw[key].trim() });
  }
  if (!CATEGORIES.includes(result.category) || result.category === "other") throw Error("This category requires manual filing.");
  if (!result.address || !result.unit || !result.problem || !result.description || !result.contactName) throw Error("Complete the address, apartment, specific problem, description and contact name.");
  if (!["Manhattan", "Bronx", "Brooklyn", "Queens", "Staten Island"].includes(result.borough)) throw Error("Choose the borough.");
  if (!/^\d{5}$/.test(result.zip) || !/^\+?[\d ()-]{10,25}$/.test(result.phone) || (result.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.email))) throw Error("Check ZIP code, phone and email.");
  return result;
}
