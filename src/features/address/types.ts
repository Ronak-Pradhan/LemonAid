import type { BuildingInfo, BuildingResponse } from "@shared/contract";

/*
  AddressReport exactly as the plan defines it for T12 (GET /api/address?q=).
  Kept here until Daanvir adds it to shared/contract.ts; then import it from there.
*/
export type AddressReport = {
  cityRepairStats?: {
    complaints: { medianDays: number; sampleSize: number } | null;
    violations: { medianDays: number; sampleSize: number } | null;
    openViolations: number;
    closedViolations: number;
    periodYears: number;
    categories: { category: string; medianDays: number; sampleSize: number }[];
  } | null;
  building: BuildingInfo;
  repairSpeed: { medianDays: number; confirmedRepairs: number; demo: boolean };
  scamFlags: { reusedPhotoUrls: string[]; listerMatchesDeedOwner: boolean | null };
  city: BuildingResponse;
  rent: { medianUsd: number; sampleSize: number; sources: string[] } | null;
  buildingRent?: {
    buildingName: string;
    checkedAt: string;
    sourceUrl: string;
    units: { unit: string; bedrooms: number; bathrooms: number | null; monthlyUsd: number;
      netEffectiveUsd: number | null; squareFeet: number | null; sourceUrl: string }[];
  } | null;
  quotes: { text: string; sourceUrl: string; site: string }[];
  reputation?: {
    sourceUrl: string;
    rating: number | null;
    reviewCount: number | null;
    management: string;
    concerns: string[];
    positives: string[];
  } | null;
  discussions?: {
    title: string;
    summary: string;
    sourceUrl: string;
    site: string;
  }[];
  additionalRentals?: {
    address: string;
    monthlyUsd: number;
    source: string;
  }[];
  nearbyViolations: { lat: number; lon: number; open: number }[];
<<<<<<< HEAD
  runLog: { site: string; ms: number; ok: boolean; empty?: boolean; reason?: string }[];
=======
  /** site is the English label; code + param localize it; demo marks a recorded replay. */
  runLog: { site: string; code?: string; param?: string; demo?: boolean; ms: number; ok: boolean; empty?: boolean }[];
>>>>>>> origin/main
};

/** Where the camera goes. Comes from the report, or from NYC GeoSearch before the report arrives. */
export type Target = { lat: number; lon: number; label: string; bbl?: string; bin?: string; borough?: string };
