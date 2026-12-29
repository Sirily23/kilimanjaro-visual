export type Camp = { name: string; elevation: number; progress: number };
export type RouteId = "machame" | "lemosho";

export type RouteDefinition = {
  id: RouteId;
  name: string;
  color: string;
  meta: string;
  stats: string;
  distanceKm: number;
  elevationGain: number;
  days: number;
  camps: Camp[];
  points: ReadonlyArray<readonly [number, number, number]>;
};

export const machameCamps: Camp[] = [
  { name: "Machame Gate", elevation: 1_800, progress: 0 },
  { name: "Machame Camp", elevation: 2_835, progress: 0.18 },
  { name: "Shira Camp", elevation: 3_750, progress: 0.38 },
  { name: "Barranco Camp", elevation: 3_960, progress: 0.63 },
  { name: "Barafu Camp", elevation: 4_673, progress: 0.84 },
  { name: "Uhuru Peak", elevation: 5_895, progress: 1 },
];

export const machameRoute = [
  [0.08, 0.08, 0.03],
  [0.12, 0.14, 0.11],
  [0.18, 0.19, 0.2],
  [0.25, 0.22, 0.28],
  [0.31, 0.2, 0.34],
  [0.38, 0.16, 0.39],
  [0.45, 0.12, 0.43],
  [0.53, 0.09, 0.47],
  [0.6, 0.04, 0.5],
  [0.66, -0.02, 0.54],
  [0.72, -0.09, 0.59],
  [0.77, -0.14, 0.66],
  [0.82, -0.13, 0.74],
  [0.86, -0.08, 0.82],
  [0.91, -0.02, 0.9],
  [0.95, 0.01, 0.96],
] as const;

export const lemoshoRoute = [
  [0.02, 0.18, 0.03],
  [0.08, 0.2, 0.12],
  [0.15, 0.17, 0.21],
  [0.23, 0.13, 0.29],
  [0.31, 0.08, 0.35],
  [0.39, 0.03, 0.4],
  [0.47, -0.01, 0.45],
  [0.56, -0.04, 0.5],
  [0.65, -0.08, 0.58],
  [0.73, -0.1, 0.67],
  [0.81, -0.08, 0.75],
  [0.88, -0.03, 0.84],
  [0.95, 0.01, 0.96],
] as const;

export const lemoshoCamps: Camp[] = [
  { name: "Londorossi Gate", elevation: 2_100, progress: 0 },
  { name: "Shira 1 Camp", elevation: 3_500, progress: 0.23 },
  { name: "Shira 2 Camp", elevation: 3_840, progress: 0.42 },
  { name: "Barranco Camp", elevation: 3_960, progress: 0.66 },
  { name: "Barafu Camp", elevation: 4_673, progress: 0.86 },
  { name: "Uhuru Peak", elevation: 5_895, progress: 1 },
];

export const routes: Record<RouteId, RouteDefinition> = {
  machame: {
    id: "machame",
    name: "Machame Route",
    color: "#f26a3e",
    meta: "Orange",
    stats: "62 km  /  7 days  /  +4,095 m",
    distanceKm: 62,
    elevationGain: 4_095,
    days: 7,
    camps: machameCamps,
    points: machameRoute,
  },
  lemosho: {
    id: "lemosho",
    name: "Lemosho Route",
    color: "#3168a8",
    meta: "Blue",
    stats: "70 km  /  8 days  /  +4,115 m",
    distanceKm: 70,
    elevationGain: 4_115,
    days: 8,
    camps: lemoshoCamps,
    points: lemoshoRoute,
  },
};

export const totalDistanceKm = 62;

export function routeMetrics(
  progress: number,
  route: RouteDefinition = routes.machame,
) {
  const clamped = Math.max(0, Math.min(1, progress));
  const elevation = Math.round(
    route.camps[0].elevation +
      (5895 - route.camps[0].elevation) * Math.pow(clamped, 0.82),
  );
  const distance = +(route.distanceKm * clamped).toFixed(1);
  const slope = Math.round(
    8 + Math.sin(clamped * Math.PI * 3) * 5 + clamped * 4,
  );
  const oxygen = Math.round(98 - Math.max(0, elevation - 1800) * 0.0045);
  return { elevation, distance, slope, oxygen };
}
