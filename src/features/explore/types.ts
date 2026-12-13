/** GET /api/explore response (netlify/server/lib/explore/nearby.ts). */
export type ExploreKind = "good" | "mixed" | "bad";
export type ExploreBuilding = { bbl: string; address: string; lat: number; lon: number; total: number; open: number; kind: ExploreKind };
export type ExploreResponse = { demo: boolean; buildings: ExploreBuilding[] };
