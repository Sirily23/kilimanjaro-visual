import fs from "node:fs";
import path from "node:path";

const input = JSON.parse(
  fs.readFileSync(process.argv[2] || "/tmp/kili-routes.json", "utf8"),
);
const campsInput = JSON.parse(
  fs.readFileSync(process.argv[3] || "/tmp/kili-camps.json", "utf8"),
);
const outputDir = path.resolve(process.argv[4] || "public/routes");
const routeIds = new Map([
  [8737224, "machame"],
  [8737225, "mweka"],
  [8737241, "lemosho"],
  [8737242, "northern-circuit"],
  [8737291, "shira"],
  [8737292, "marangu"],
  [8737343, "rongai"],
  [8737371, "umbwe"],
]);

const elements = new Map(
  input.elements.map((element) => [`${element.type}/${element.id}`, element]),
);
const campElements = campsInput.elements.filter(
  (element) => element.tags?.name && (element.lat || element.center),
);
const point = (element) =>
  element.lat
    ? [element.lon, element.lat]
    : [element.center.lon, element.center.lat];
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function joinWays(relation) {
  const ways = relation.members
    .filter((member) => member.type === "way")
    .map((member) => elements.get(`way/${member.ref}`))
    .filter((way) => way?.geometry?.length > 1)
    .map((way) => way.geometry.map((node) => [node.lon, node.lat]));
  if (!ways.length) return [];

  const line = ways[0].slice();
  for (const way of ways.slice(1)) {
    const end = line[line.length - 1];
    const reverse = distance(end, way[way.length - 1]) < distance(end, way[0]);
    const ordered = reverse ? way.slice().reverse() : way;
    line.push(...ordered.slice(distance(end, ordered[0]) < 1e-7 ? 1 : 0));
  }
  return line;
}

function campFeature(element) {
  const tags = element.tags || {};
  const rawName = tags.name;
  const name = /shira cave/i.test(rawName)
    ? "Shira Cave Camp"
    : /lava tower/i.test(rawName)
      ? "Lava Tower Camp"
      : /barafu (hut|camp)/i.test(rawName)
        ? "Barafu Camp"
        : /karanga (hut|camp)/i.test(rawName)
          ? "Karanga Camp"
          : /machame (hut|camp)/i.test(rawName)
            ? "Machame Camp"
            : rawName;
  const elevation = Number.parseFloat(String(tags.ele || "").replace(/,/g, ""));
  return {
    type: "Feature",
    properties: {
      feature_type: "camp",
      name,
      elevation_m: Number.isFinite(elevation) ? elevation : null,
      elevation_source: Number.isFinite(elevation)
        ? "OpenStreetMap ele tag"
        : null,
      osm_id: `${element.type}/${element.id}`,
    },
    geometry: { type: "Point", coordinates: point(element) },
  };
}

function mappedCamps(line) {
  const chosen = new Map();
  for (const camp of campElements) {
    const rawName = camp.tags.name;
    if (
      !/(gate|camp|hut|peak|point|tower|cave|^shira$)/i.test(rawName) ||
      /wall|helipad/i.test(rawName)
    )
      continue;
    const p = point(camp);
    if (!line.some((linePoint) => distance(p, linePoint) < 0.006)) continue;
    const feature = campFeature(camp);
    const current = chosen.get(feature.properties.name);
    if (
      !current ||
      (current.properties.elevation_m == null &&
        feature.properties.elevation_m != null)
    )
      chosen.set(feature.properties.name, feature);
  }
  return [...chosen.values()];
}

fs.mkdirSync(outputDir, { recursive: true });
for (const [relationId, routeId] of routeIds) {
  const relation = elements.get(`relation/${relationId}`);
  const line = joinWays(relation);
  const routeName = relation.tags.name;
  const routeCamps = mappedCamps(line);
  const features = [
    {
      type: "Feature",
      properties: {
        feature_type: "route",
        route: routeName,
        day: null,
        day_label:
          "Full OSM relation; itinerary day boundaries are not encoded in OSM",
        geometry_source: "OpenStreetMap hiking relation",
        osm_relation_id: relationId,
      },
      geometry: { type: "LineString", coordinates: line },
    },
    ...routeCamps,
  ];
  fs.writeFileSync(
    path.join(outputDir, `${routeId}.geojson`),
    `${JSON.stringify(
      {
        type: "FeatureCollection",
        properties: {
          route: routeName,
          route_source:
            "Tanzania National Parks Authority route list and Kilimanjaro National Park map",
          geometry_source: "OpenStreetMap contributors, ODbL",
          osm_relation_id: relationId,
          osm_data_timestamp: input.osm3s?.timestamp_osm_base || null,
          day_boundaries:
            "not provided by the source; do not treat the single line as a day-by-day itinerary",
        },
        features,
      },
      null,
      2,
    )}\n`,
  );
}

fs.writeFileSync(
  path.join(outputDir, "README.md"),
  `# Kilimanjaro route data

The route geometries in this directory are exported from named OpenStreetMap hiking relations and are provided under the OpenStreetMap [ODbL](https://www.openstreetmap.org/copyright). The Tanzania National Parks Authority brochure is used to confirm the Kilimanjaro route names and park context, not to claim that it supplies GPS geometry.

The source relations do not encode trekking itinerary days. Each file therefore contains one complete route LineString with day: null; day-by-day segments must not be inferred from these files.

Generated by scripts/build_osm_routes.mjs from an Overpass API snapshot. Verify the current OSM data and attribution before publishing.
`,
);
