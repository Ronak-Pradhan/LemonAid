// Maps 311 complaint types and HPD violation text to our categories. Ported from LemonAid 1 (lib/data/categories.ts).
import type { Category } from "../../../../shared/contract.ts";

const complaintTypes: ReadonlyMap<string, Category> = new Map([
  ["heat/hot water", "heat_hot_water"],
  ["heating", "heat_hot_water"],
  ["water leak", "mold_leak"],
  ["plumbing", "plumbing"],
  ["electric", "electrical"],
  ["electrical", "electrical"],
  ["lead", "lead_paint"],
  ["door/window", "safety_structural"],
  ["flooring/stairs", "safety_structural"],
  ["safety", "safety_structural"],
  ["elevator", "safety_structural"],
]);

const descriptionPatterns: [Category, RegExp][] = [
  ["lead_paint", /\blead[- ]based paint\b|\blead paint\b|\b(?:presumed|positive) (?:to be |for )?lead\b/i],
  ["pests", /\b(?:infestation|insects?|pests?|mice|mouse|rodents?|rats?|roaches|cockroaches|bed ?bugs?)\b/i],
  ["safety_structural", /\b(?:gas leak|fire escape|smoke detect\w*|carbon monoxide|window guard|collaps\w*)\b/i],
  ["heat_hot_water", /\b(?:hot water|adequate heat|heating system|boiler|radiator)\b/i],
  ["mold_leak", /\b(?:mou?ld|mildew|damp(?:ness)?|water stains?|leak(?:s|ing|age)?)\b/i],
  ["electrical", /\b(?:electric\w*|wiring|circuit breaker|outlets?|light fixtures?|ceiling lights?)\b/i],
  ["plumbing", /\b(?:plumb\w*|sewage|sewer|drains?|faucets?|toilets?|water closets?|bathtubs?|wash basins?|sinks?|water supply)\b/i],
  ["safety_structural", /\b(?:elevators?|doors?|windows?|locks?|stairs?|handrails?|railings?|structural|floors?|cut hazard|alarms?)\b/i],
];

export function violationCategory(description = ""): Category {
  return descriptionPatterns.find(([, pattern]) => pattern.test(description))?.[0] ?? "other";
}

export function complaintCategory(type = "", ...descriptors: (string | undefined)[]): Category {
  const normalizedType = type.trim().toLowerCase().replace(/\s*\/\s*/g, "/");
  // General paint and plaster complaints do not establish a lead hazard.
  return complaintTypes.get(normalizedType) ?? violationCategory([type, ...descriptors].join(" "));
}
