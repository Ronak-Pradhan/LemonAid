// Verified resident sign-off (T15, P1). Prototype of a Bilt capability: the
// Bilt Member MCP's list_my_leases answers for the signed-in member only, and no
// team member has a lease on Bilt, so this reads stand-in data in that exact
// response shape. Screens always label it "stand-in lease data".
import type { VerifiedResident } from "../../../../shared/contract.ts";
import { fixture } from "../mock.ts";

/** One lease in the Bilt MCP list_my_leases response. */
type BiltLease = { leaseId: string; propertyName: string; unit: string };
type ListMyLeasesResponse = { leases: BiltLease[] };

/** "Apt 4b", "#4B", " 4B " and "unit 4-b" all mean 4B. */
export function normalizeUnit(unit: string): string {
  return unit
    .toUpperCase()
    .replace(/\b(APARTMENT|APT|UNIT|NO)\b\.?/g, "")
    .replace(/[^A-Z0-9]/g, "");
}

/**
 * The verified resident of `unit`, from the member's Bilt leases (stand-in
 * data), or null when no lease matches. Never returns a name or an address.
 */
export async function verifyResident(unit: string): Promise<VerifiedResident | null> {
  const wanted = normalizeUnit(unit);
  if (!wanted) return null;
  const { leases } = fixture<ListMyLeasesResponse>("bilt/list_my_leases.json");
  const lease = leases.find((l) => normalizeUnit(l.unit) === wanted);
  return lease ? { leaseId: lease.leaseId, unit: lease.unit, source: "bilt_prototype" } : null;
}
