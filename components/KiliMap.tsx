"use client";

import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, Map as MapLibreMap, Marker } from "maplibre-gl";

const GROUND = {
  center: [37.239, -3.173] as [number, number],
  zoom: 10.8,
  pitch: 80,
  bearing: 8,
};
const WIDE = {
  center: [37.36, -3.1] as [number, number],
  zoom: 9,
  pitch: 0,
  bearing: 0,
};
const HOME = {
  center: [37.36, -3.105] as [number, number],
  zoom: 11.9,
  pitch: 72,
  bearing: 8,
};
const TERRARIUM =
  "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
const IMAGERY =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const UHURU_PEAK = [37.3539987, -3.0764084] as [number, number];
const DEFAULT_EXAGGERATION = 1.2;
const ROUTES = [
  ["machame", "Machame"],
  ["lemosho", "Lemosho"],
  ["mweka", "Mweka descent"],
  ["northern-circuit", "Northern Circuit"],
  ["shira", "Shira"],
  ["marangu", "Marangu"],
  ["rongai", "Rongai"],
  ["umbwe", "Umbwe"],
] as const;
const INITIAL_VIEW = GROUND;
type Phase = "starting" | "terrain" | "ready" | "slow";
const PHASE_LABEL: Record<Phase, string> = {
  starting: "Starting map…",
  terrain: "Loading terrain and imagery…",
  ready: "",
  slow: "Taking longer than usual. Check your connection.",
};

type RouteLine = GeoJSON.Feature<GeoJSON.LineString>;

function routeLineFromData(data: GeoJSON.FeatureCollection): RouteLine | null {
  const feature = data.features.find(
    (candidate) => candidate.geometry?.type === "LineString",
  );
  return feature?.geometry?.type === "LineString"
    ? (feature as RouteLine)
    : null;
}

function bearingBetween(from: [number, number], to: [number, number]) {
  const radians = Math.PI / 180;
  const y = Math.sin((to[0] - from[0]) * radians) * Math.cos(to[1] * radians);
  const x =
    Math.cos(from[1] * radians) * Math.sin(to[1] * radians) -
    Math.sin(from[1] * radians) *
      Math.cos(to[1] * radians) *
      Math.cos((to[0] - from[0]) * radians);
  return (Math.atan2(y, x) / radians + 360) % 360;
}

function shortestBearing(from: number, to: number) {
  return from + (((to - from + 540) % 360) - 180) * 0.12;
}

function routeLength(points: [number, number][]) {
  const radians = Math.PI / 180;
  let total = 0;
  for (let index = 1; index < points.length; index += 1) {
    const [lon1, lat1] = points[index - 1];
    const [lon2, lat2] = points[index];
    const a =
      Math.sin(((lat2 - lat1) * radians) / 2) ** 2 +
      Math.cos(lat1 * radians) *
        Math.cos(lat2 * radians) *
        Math.sin(((lon2 - lon1) * radians) / 2) ** 2;
    total += 2 * 6_371_000 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  return total;
}

function pointAlong(points: [number, number][], distanceMetres: number) {
  const target = Math.max(0, Math.min(routeLength(points), distanceMetres));
  let travelled = 0;
  for (let index = 1; index < points.length; index += 1) {
    const start = points[index - 1];
    const end = points[index];
    const segment = routeLength([start, end]);
    if (travelled + segment >= target) {
      const ratio = segment ? (target - travelled) / segment : 0;
      return [
        start[0] + (end[0] - start[0]) * ratio,
        start[1] + (end[1] - start[1]) * ratio,
      ] as [number, number];
    }
    travelled += segment;
  }
  return points[points.length - 1];
}

function routeBounds(points: [number, number][]) {
  const lons = points.map(([lon]) => lon);
  const lats = points.map(([, lat]) => lat);
  return [
    Math.min(...lons),
    Math.min(...lats),
    Math.max(...lons),
    Math.max(...lats),
  ] as [number, number, number, number];
}

function doneGradient(progress: number) {
  const stop = Math.min(Math.max(progress, 0.0001), 0.9999);
  return ["step", ["line-progress"], "#ff4f00", stop, "rgba(255,79,0,0)"];
}

function pointBehind(point: [number, number], bearing: number, metres: number) {
  const radians = Math.PI / 180;
  const distance = metres / 6_371_000;
  const direction = (bearing + 180) * radians;
  return [
    point[0] +
      (Math.sin(direction) * distance) / Math.cos(point[1] * radians) / radians,
    point[1] + (Math.cos(direction) * distance) / radians,
  ] as [number, number];
}

function waitIdle(map: MapLibreMap, timeout = 8_000) {
  return new Promise<void>((resolve) => {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      window.clearTimeout(timer);
      map.off("idle", finish);
      resolve();
    };
    const timer = window.setTimeout(finish, timeout);
    map.once("idle", finish);
  });
}

const mapStyle = {
  version: 8,
  sources: {
    dem: {
      type: "raster-dem",
      tiles: [TERRARIUM],
      encoding: "terrarium",
      tileSize: 256,
      maxzoom: 14,
    },
    hillshadeDem: {
      type: "raster-dem",
      tiles: [TERRARIUM],
      encoding: "terrarium",
      tileSize: 256,
      maxzoom: 14,
    },
    imagery: {
      type: "raster",
      tiles: [IMAGERY],
      tileSize: 256,
      attribution: "Esri World Imagery",
    },
  },
  terrain: { source: "dem", exaggeration: DEFAULT_EXAGGERATION },
  sky: {
    "sky-color": "#2b5870",
    "sky-horizon-blend": 0.5,
    "horizon-color": "#a9c4cb",
    "horizon-fog-blend": 0.6,
    "fog-color": "#8fb0b8",
    "fog-ground-blend": 0.4,
  },
  layers: [
    {
      id: "background",
      type: "background",
      paint: { "background-color": "#5d747b" },
    },
    {
      id: "imagery",
      type: "raster",
      source: "imagery",
      paint: {
        "raster-opacity": [
          "interpolate",
          ["linear"],
          ["zoom"],
          11.5,
          0.64,
          13.5,
          0.25,
        ],
        "raster-brightness-min": 0.16,
        "raster-brightness-max": 0.88,
        "raster-saturation": -0.35,
        "raster-contrast": 0.08,
        "raster-fade-duration": 0,
      },
    },
    {
      id: "zones",
      type: "color-relief",
      source: "dem",
      paint: {
        "color-relief-color": [
          "interpolate",
          ["linear"],
          ["elevation"],
          800,
          "#6b7a4a",
          1800,
          "#2f5d3a",
          2800,
          "#5f7a52",
          4000,
          "#8a7d68",
          5000,
          "#b9b4aa",
        ],
        "color-relief-opacity": [
          "interpolate",
          ["linear"],
          ["zoom"],
          11.5,
          0,
          13.5,
          0.55,
        ],
      },
    },
    {
      id: "hillshade",
      type: "hillshade",
      source: "hillshadeDem",
      paint: {
        "hillshade-shadow-color": "#122b34",
        "hillshade-highlight-color": "#c3d5d8",
        "hillshade-accent-color": "#39616a",
        "hillshade-exaggeration": 0.3,
      },
    },
    {
      id: "snow-cap",
      type: "color-relief",
      source: "dem",
      paint: {
        "color-relief-color": [
          "interpolate",
          ["linear"],
          ["elevation"],
          0,
          "rgba(0,0,0,0)",
          5000,
          "rgba(0,0,0,0)",
          5200,
          "rgba(238,243,239,0.12)",
          5350,
          "rgba(246,248,242,0.32)",
          5550,
          "rgba(250,250,244,0.56)",
          5750,
          "rgba(255,254,247,0.78)",
          5895,
          "rgba(255,255,250,0.9)",
        ],
        "color-relief-opacity": 0.84,
      },
    },
    {
      id: "snow-ridge-shadows",
      type: "hillshade",
      source: "hillshadeDem",
      paint: {
        "hillshade-shadow-color": "rgba(28,55,63,0.48)",
        "hillshade-highlight-color": "rgba(255,255,255,0.2)",
        "hillshade-accent-color": "rgba(50,86,96,0.48)",
        "hillshade-exaggeration": 0.46,
      },
    },
  ],
} as unknown as maplibregl.StyleSpecification;

export default function KiliMap() {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const orbitRef = useRef<number | null>(null);
  const tourFrameRef = useRef<number | null>(null);
  const tourStoppedRef = useRef(false);
  const routeLineRef = useRef<RouteLine | null>(null);
  const routeDataRef = useRef<GeoJSON.FeatureCollection | null>(null);
  const routeProgressRef = useRef(0);
  const lastRouteReadoutRef = useRef("");
  const cameraBearingRef = useRef(0);
  const exaggerationRef = useRef(DEFAULT_EXAGGERATION);
  const readoutFrameRef = useRef<number | null>(null);
  const pendingPointRef = useRef<maplibregl.LngLat | null>(null);
  const lastReadoutRef = useRef("");
  const [loaded, setLoaded] = useState(false);
  const [orbiting, setOrbiting] = useState(false);
  const [exaggeration, setExaggeration] = useState(DEFAULT_EXAGGERATION);
  const [selectedRoute, setSelectedRoute] = useState("machame");
  const [routePlaying, setRoutePlaying] = useState(false);
  const [routeProgress, setRouteProgress] = useState(0);
  const [routeReadout, setRouteReadout] = useState<{
    distance: number;
    elevation: number | null;
    camp: string | null;
  } | null>(null);
  const [readout, setReadout] = useState<{
    elevation: number;
    slope: number;
  } | null>(null);
  const [phase, setPhase] = useState<Phase>("starting");

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    maplibregl.setMaxParallelImageRequests(32);
    maplibregl.setWorkerUrl(
      new URL(
        "maplibre-gl/dist/maplibre-gl-worker.mjs",
        import.meta.url,
      ).toString(),
    );
    const map = new maplibregl.Map({
      container: host,
      style: mapStyle,
      ...INITIAL_VIEW,
      minZoom: 9,
      maxZoom: 13.5,
      maxPitch: 85,
      maxBounds: [
        [36.0, -4.2],
        [38.7, -2.0],
      ],
      attributionControl: { compact: true },
      trackResize: true,
      fadeDuration: 0,
    });
    mapRef.current = map;
    if (process.env.NODE_ENV !== "production")
      (window as Window & { map?: MapLibreMap }).map = map;
    const slowTimer = window.setTimeout(
      () => setPhase((current) => (current === "ready" ? current : "slow")),
      15_000,
    );
    let introTimer: number | undefined;
    map.addControl(
      new maplibregl.NavigationControl({
        showCompass: true,
        showZoom: true,
        visualizePitch: true,
      }),
      "bottom-right",
    );
    map.addControl(
      new maplibregl.ScaleControl({ maxWidth: 120, unit: "metric" }),
      "bottom-right",
    );
    map.on("error", (event) => {
      const detail = event as maplibregl.MapLibreEvent & {
        sourceId?: string;
        tile?: { tileID?: { canonical?: unknown } };
        error?: { message?: string };
      };
      console.warn(
        "[KILI-NAV tile]",
        detail.sourceId,
        detail.tile?.tileID?.canonical,
        detail.error?.message,
      );
    });
    const stopOrbit = (event: { originalEvent?: unknown }) => {
      if (event.originalEvent) {
        setOrbiting(false);
        tourStoppedRef.current = true;
        if (tourFrameRef.current !== null)
          window.cancelAnimationFrame(tourFrameRef.current);
        tourFrameRef.current = null;
        setRoutePlaying(false);
      }
    };
    ["dragstart", "zoomstart", "rotatestart", "pitchstart"].forEach((event) =>
      map.on(event as never, stopOrbit as never),
    );
    const updateReadout = (event: maplibregl.MapMouseEvent) => {
      pendingPointRef.current = event.lngLat;
      if (readoutFrameRef.current !== null) return;
      readoutFrameRef.current = window.requestAnimationFrame(() => {
        readoutFrameRef.current = null;
        const point = pendingPointRef.current;
        if (!point) return;
        const exaggeration = exaggerationRef.current;
        const real = (value: number | null) =>
          value == null ? null : value / exaggeration;
        const elevation = real(map.queryTerrainElevation(point));
        if (elevation == null) return;
        const delta = 0.0015;
        const north =
          real(
            map.queryTerrainElevation({
              lng: point.lng,
              lat: point.lat + delta,
            }),
          ) ?? elevation;
        const east =
          real(
            map.queryTerrainElevation({
              lng: point.lng + delta / Math.cos((point.lat * Math.PI) / 180),
              lat: point.lat,
            }),
          ) ?? elevation;
        const metres = delta * 111_320;
        const slope =
          (Math.atan(
            Math.hypot(
              (north - elevation) / metres,
              (east - elevation) / metres,
            ),
          ) *
            180) /
          Math.PI;
        const next = `${Math.round(elevation)}:${Math.round(slope * 10)}`;
        if (next !== lastReadoutRef.current) {
          lastReadoutRef.current = next;
          setReadout({ elevation, slope });
        }
      });
    };
    map.on("mousemove", updateReadout);
    map.on("load", () => {
      setPhase("terrain");
      map.addSource("route", {
        type: "geojson",
        data: "/routes/machame.geojson",
        lineMetrics: true,
        attribution: "© OpenStreetMap contributors",
      } as never);
      map.addLayer({
        id: "route-ahead",
        type: "line",
        source: "route",
        filter: ["==", ["get", "feature_type"], "route"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#ffb38a",
          "line-width": 2.5,
          "line-opacity": 0.35,
        },
      });
      const initialRoutePromise = fetch("/routes/machame.geojson")
        .then(
          (response) => response.json() as Promise<GeoJSON.FeatureCollection>,
        )
        .then((data) => {
          routeDataRef.current = data;
          routeLineRef.current = routeLineFromData(data);
          return data;
        })
        .catch(() => null);
      map.addLayer({
        id: "route-done",
        type: "line",
        source: "route",
        filter: ["==", ["get", "feature_type"], "route"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-width": 4,
          "line-gradient": doneGradient(0.0001) as never,
        },
      });
      map.addLayer({
        id: "route-camps",
        type: "circle",
        source: "route",
        filter: ["==", ["get", "feature_type"], "camp"],
        paint: {
          "circle-radius": 5,
          "circle-color": "#ff4f00",
          "circle-stroke-color": "#fff",
          "circle-stroke-width": 1.5,
        },
      });
      map.addLayer({
        id: "route-camp-labels",
        type: "symbol",
        source: "route",
        filter: [
          "all",
          ["==", ["get", "feature_type"], "camp"],
          [
            "match",
            ["get", "name"],
            [
              "Machame Gate",
              "Machame Camp",
              "Shira 2 Camp",
              "Barranco Camp",
              "Barafu Camp",
            ],
            true,
            false,
          ],
        ],
        layout: {
          "text-field": ["get", "name"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 9, 8, 10.5, 10],
          "text-offset": [0, 1.2],
          "text-anchor": "top",
        },
        paint: {
          "text-color": "#f2f6f4",
          "text-halo-color": "#071016",
          "text-halo-width": 1.5,
        },
      });
      map.addLayer({
        id: "route-detail-labels",
        type: "symbol",
        source: "route",
        filter: [
          "all",
          ["==", ["get", "feature_type"], "camp"],
          [
            "match",
            ["get", "name"],
            [
              "Machame Gate",
              "Machame Camp",
              "Shira 2 Camp",
              "Barranco Camp",
              "Barafu Camp",
            ],
            false,
            true,
          ],
        ],
        layout: {
          "text-field": ["get", "name"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 11.4, 0, 11.5, 10],
          "text-offset": [0, 1.2],
          "text-anchor": "top",
        },
        paint: {
          "text-color": "#f2f6f4",
          "text-halo-color": "#071016",
          "text-halo-width": 1.5,
        },
      });
      map.addSource("you", {
        type: "geojson",
        data: {
          type: "Feature",
          properties: {},
          geometry: { type: "Point", coordinates: [37.2386206, -3.173433] },
        },
      });
      map.addLayer({
        id: "you-dot",
        type: "circle",
        source: "you",
        paint: {
          "circle-radius": 7,
          "circle-color": "#fff",
          "circle-stroke-color": "#ff4f00",
          "circle-stroke-width": 3,
        },
      });
      const peak = document.createElement("div");
      peak.className = "peak-marker";
      peak.innerHTML =
        '<span class="peak-label"><strong>Uhuru Peak</strong><small>5,895 m</small><i class="peak-stem"></i><i class="peak-dot"></i></span>';
      const marker = new maplibregl.Marker({ element: peak, anchor: "bottom" })
        .setLngLat(UHURU_PEAK)
        .addTo(map);
      markerRef.current = marker;
      setLoaded(true);
      map.once("idle", async () => {
        const initialRoute = await initialRoutePromise;
        if (!mapRef.current) return;
        window.clearTimeout(slowTimer);
        const line =
          routeLineRef.current ||
          (initialRoute ? routeLineFromData(initialRoute) : null);
        if (line) {
          const points = line.geometry.coordinates as [number, number][];
          const gate = points[0];
          const bearing = bearingBetween(gate, points[points.length - 1]);
          const overview = map.cameraForBounds(routeBounds(points), {
            bearing,
            pitch: 66,
            padding: { top: 140, bottom: 240, left: 340, right: 140 },
          } as never) || { ...HOME, bearing };
          void (async () => {
            for (const view of [
              WIDE,
              overview,
              { center: gate, zoom: GROUND.zoom, pitch: GROUND.pitch, bearing },
            ]) {
              map.jumpTo(view as never);
              await waitIdle(map);
            }
            if (!mapRef.current) return;
            setPhase("ready");
            const reduced = window.matchMedia(
              "(prefers-reduced-motion: reduce)",
            ).matches;
            introTimer = window.setTimeout(
              () =>
                reduced
                  ? map.jumpTo(overview)
                  : map.flyTo({ ...overview, duration: 5000 }),
              520,
            );
          })();
        }
        if (process.env.NODE_ENV !== "production") {
          const elevation = map.queryTerrainElevation({
            lng: 37.3533,
            lat: -3.0758,
          });
          console.info(
            `[KILI-NAV] Uhuru Peak terrain elevation: ${elevation == null ? "unavailable" : (elevation / exaggerationRef.current).toFixed(0)} m (target ≈ 5,895 m)`,
          );
        }
      });
    });
    return () => {
      window.clearTimeout(slowTimer);
      if (introTimer) window.clearTimeout(introTimer);
      if (tourFrameRef.current !== null)
        window.cancelAnimationFrame(tourFrameRef.current);
      if (orbitRef.current) window.clearInterval(orbitRef.current);
      if (readoutFrameRef.current !== null)
        window.cancelAnimationFrame(readoutFrameRef.current);
      map.off("mousemove", updateReadout);
      markerRef.current?.remove();
      map.remove();
      mapRef.current = null;
      if (process.env.NODE_ENV !== "production")
        delete (window as Window & { map?: MapLibreMap }).map;
    };
  }, []);

  useEffect(() => {
    exaggerationRef.current = exaggeration;
    const map = mapRef.current;
    if (map && loaded) map.setTerrain({ source: "dem", exaggeration });
  }, [exaggeration, loaded]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const source = map.getSource("route") as GeoJSONSource | undefined;
    fetch(`/routes/${selectedRoute}.geojson`)
      .then((response) => response.json() as Promise<GeoJSON.FeatureCollection>)
      .then((data) => {
        routeDataRef.current = data;
        routeLineRef.current = routeLineFromData(data);
        source?.setData(data);
        routeProgressRef.current = 0;
        setRouteProgress(0);
      })
      .catch(() => undefined);
  }, [selectedRoute, loaded]);
  useEffect(() => {
    if (orbitRef.current) window.clearInterval(orbitRef.current);
    orbitRef.current = null;
    if (orbiting)
      orbitRef.current = window.setInterval(
        () =>
          mapRef.current?.setBearing(
            (mapRef.current.getBearing() + 0.12) % 360,
          ),
        50,
      );
    return () => {
      if (orbitRef.current) window.clearInterval(orbitRef.current);
    };
  }, [orbiting]);

  const resetView = () => {
    const map = mapRef.current;
    if (!map) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    map[reduced ? "jumpTo" : "flyTo"]({
      ...HOME,
      duration: reduced ? 0 : 1800,
    });
  };
  const applyProgress = (value: number, followCamera = false) => {
    const map = mapRef.current;
    const line = routeLineRef.current;
    if (!map || !line) return;
    const progress = Math.max(0, Math.min(1, value));
    const points = line.geometry.coordinates as [number, number][];
    const total = routeLength(points);
    const here = pointAlong(points, total * progress);
    const ahead = pointAlong(points, total * Math.min(progress + 0.03, 1));
    const bearing = bearingBetween(here, ahead);
    routeProgressRef.current = progress;
    setRouteProgress(progress);
    if (map.getLayer("route-done"))
      map.setPaintProperty(
        "route-done",
        "line-gradient",
        doneGradient(progress) as never,
      );
    const markerSource = map.getSource("you") as GeoJSONSource | undefined;
    markerSource?.setData({
      type: "Feature",
      properties: {},
      geometry: { type: "Point", coordinates: here },
    });
    const realElevation = map.queryTerrainElevation({
      lng: here[0],
      lat: here[1],
    });
    const elevation =
      realElevation == null ? null : realElevation / exaggerationRef.current;
    const nearestCamp = routeDataRef.current?.features
      .filter(
        (feature) =>
          feature.properties?.feature_type === "camp" &&
          feature.geometry?.type === "Point",
      )
      .map((feature) => ({
        name: String(feature.properties?.name || "Camp"),
        point: feature.geometry as GeoJSON.Point,
      }))
      .sort(
        (a, b) =>
          Math.hypot(
            a.point.coordinates[0] - here[0],
            a.point.coordinates[1] - here[1],
          ) -
          Math.hypot(
            b.point.coordinates[0] - here[0],
            b.point.coordinates[1] - here[1],
          ),
      )[0];
    const camp =
      nearestCamp &&
      Math.hypot(
        nearestCamp.point.coordinates[0] - here[0],
        nearestCamp.point.coordinates[1] - here[1],
      ) < 0.004
        ? nearestCamp.name
        : null;
    const readoutKey = `${Math.round((total * progress) / 1000)}:${elevation == null ? "" : Math.round(elevation)}:${camp || ""}`;
    if (readoutKey !== lastRouteReadoutRef.current) {
      lastRouteReadoutRef.current = readoutKey;
      setRouteReadout({ distance: (total * progress) / 1000, elevation, camp });
    }
    if (followCamera) {
      cameraBearingRef.current = shortestBearing(
        cameraBearingRef.current || bearing,
        bearing,
      );
      map.jumpTo({
        center: pointBehind(here, cameraBearingRef.current, 180),
        bearing: cameraBearingRef.current,
        pitch: 64,
        zoom: 12.3,
      });
    }
  };
  const playRoute = () => {
    const map = mapRef.current;
    const line = routeLineRef.current;
    if (!map || !line) return;
    if (routePlaying) {
      tourStoppedRef.current = true;
      if (tourFrameRef.current !== null)
        window.cancelAnimationFrame(tourFrameRef.current);
      tourFrameRef.current = null;
      setRoutePlaying(false);
      return;
    }
    const points = line.geometry.coordinates as [number, number][];
    const startProgress =
      routeProgressRef.current >= 1 ? 0 : routeProgressRef.current;
    const startTime = performance.now();
    cameraBearingRef.current = bearingBetween(
      points[0],
      points[1] || points[0],
    );
    tourStoppedRef.current = false;
    setRoutePlaying(true);
    const frame = (now: number) => {
      if (tourStoppedRef.current) return;
      const progress = Math.min(
        startProgress + ((now - startTime) / 40_000) * (1 - startProgress),
        1,
      );
      applyProgress(progress, true);
      if (progress < 1)
        tourFrameRef.current = window.requestAnimationFrame(frame);
      else {
        tourFrameRef.current = null;
        setRoutePlaying(false);
      }
    };
    tourFrameRef.current = window.requestAnimationFrame(frame);
  };
  const isReady = phase === "ready";
  const selectedRouteLabel =
    ROUTES.find(([value]) => value === selectedRoute)?.[1] || "Mapped route";
  return (
    <div className="kili-map-shell" data-ready={isReady}>
      <div
        ref={hostRef}
        className="kili-map"
        aria-label="3D terrain map of Mount Kilimanjaro"
      />
      <header className="map-wordmark">
        <span>⌁</span>
        <strong>KILI-NAV 3D</strong>
        <small>Mount Kilimanjaro, Tanzania</small>
      </header>
      <label className="route-picker" htmlFor="route-select">
        <span>Route</span>
        <select
          id="route-select"
          value={selectedRoute}
          disabled={!isReady}
          onChange={(event) => setSelectedRoute(event.target.value)}
        >
          {ROUTES.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {readout && isReady && (
        <div className="terrain-readout" aria-live="polite">
          <span>Cursor terrain</span>
          <strong>{Math.round(readout.elevation).toLocaleString()} m</strong>
          <small>Slope {readout.slope.toFixed(1)}° · approximate</small>
        </div>
      )}
      <div
        className="boot"
        data-ready={isReady}
        role="status"
        aria-live="polite"
      >
        <img className="boot-poster" src="/hero-poster.webp" alt="" />
        <div className="boot-card">
          <div className="boot-bar" />
          {phase !== "slow" && <p>{PHASE_LABEL[phase]}</p>}
          {phase === "slow" && (
            <>
              <p>{PHASE_LABEL.slow}</p>
              <button onClick={() => window.location.reload()}>
                Try again
              </button>
            </>
          )}
        </div>
      </div>
      {isReady && routeReadout && (
        <div className="route-readout" aria-live="polite">
          <span>{routeReadout.camp || selectedRouteLabel}</span>
          <strong>
            {routeReadout.elevation == null
              ? "—"
              : `${Math.round(routeReadout.elevation).toLocaleString()} m`}
          </strong>
          <small>{routeReadout.distance.toFixed(1)} km · mapped route</small>
        </div>
      )}
      <section className="route-playback" aria-label="Route playback">
        <button
          disabled={!isReady}
          className={routePlaying ? "active" : ""}
          onClick={playRoute}
        >
          {routePlaying ? "Pause" : "Play route"}
        </button>
        <input
          aria-label="Route progress"
          type="range"
          min="0"
          max="1"
          step="0.001"
          value={routeProgress}
          disabled={!isReady}
          onChange={(event) => {
            tourStoppedRef.current = true;
            if (tourFrameRef.current !== null)
              window.cancelAnimationFrame(tourFrameRef.current);
            tourFrameRef.current = null;
            setRoutePlaying(false);
            applyProgress(Number(event.target.value), true);
          }}
        />
        <span>{Math.round(routeProgress * 100)}%</span>
      </section>
      <section className="map-controls" aria-label="Map controls">
        <button disabled={!isReady} onClick={resetView}>
          Reset view
        </button>
        <button
          disabled={!isReady}
          className={orbiting ? "active" : ""}
          onClick={() => setOrbiting((value) => !value)}
        >
          {orbiting ? "Stop orbit" : "Orbit"}
        </button>
        <div className="scale-control">
          <span>Vertical scale</span>
          <div>
            {[1, 1.1, 1.2].map((value) => (
              <button
                disabled={!isReady}
                key={value}
                className={exaggeration === value ? "active" : ""}
                onClick={() => setExaggeration(value)}
              >
                {value}×
              </button>
            ))}
          </div>
        </div>
        <small>Terrain exaggeration: {exaggeration}×</small>
      </section>
    </div>
  );
}
