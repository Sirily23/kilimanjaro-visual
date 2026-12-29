"use client";

import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import { routes } from "@/data/routes";
import type { RouteId } from "@/data/explorer-store";
import TerrainPreview from "@/components/TerrainPreview";

type SceneLayers = {
  contours: boolean;
  climate: boolean;
  camps: boolean;
  satellite: boolean;
};
const BOUNDS = { west: 36.95, east: 37.65, south: -3.42, north: -2.82 };

function toLngLat(x: number, z: number): [number, number] {
  return [
    BOUNDS.west + x * (BOUNDS.east - BOUNDS.west),
    BOUNDS.south + (z + 0.18) * (BOUNDS.north - BOUNDS.south),
  ];
}

function routeCoordinates(route: RouteId): [number, number][] {
  return routes[route].points.map(([x, z]) => toLngLat(x, z));
}

function campCoordinates(route: RouteId) {
  const points = routeCoordinates(route);
  return routes[route].camps.map((camp) => ({
    camp,
    coordinates:
      points[
        Math.min(
          points.length - 1,
          Math.round(camp.progress * (points.length - 1)),
        )
      ],
  }));
}

function featureCollection(features: GeoJSON.Feature[]) {
  return { type: "FeatureCollection" as const, features };
}

export default function MountainScene({
  progress,
  activeRoute,
  layers,
}: {
  progress: number;
  activeRoute: RouteId;
  layers: SceneLayers;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const stateRef = useRef({ progress, activeRoute, layers });

  useEffect(() => {
    stateRef.current = { progress, activeRoute, layers };
    const map = mapRef.current;
    if (map?.isStyleLoaded()) updateMap(map, stateRef.current);
  }, [progress, activeRoute, layers]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const map = new maplibregl.Map({
      container: host,
      center: [37.3556, -3.0758],
      zoom: 10.6,
      pitch: 58,
      bearing: -22,
      maxPitch: 70,
      attributionControl: false,
      style: {
        version: 8,
        sources: {
          terrain: {
            type: "raster-dem",
            tiles: [
              "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
            ],
            encoding: "terrarium",
            tileSize: 256,
            maxzoom: 14,
          },
        },
        terrain: { source: "terrain", exaggeration: 1.25 },
        layers: [
          {
            id: "background",
            type: "background",
            paint: { "background-color": "#101315" },
          },
          {
            id: "hillshade",
            type: "hillshade",
            source: "terrain",
            paint: {
              "hillshade-shadow-color": "#0b1011",
              "hillshade-highlight-color": "#c6c9bd",
              "hillshade-accent-color": "#69746d",
              "hillshade-exaggeration": 0.45,
            },
          },
        ],
      },
    });
    mapRef.current = map;
    map.addControl(
      new maplibregl.NavigationControl({ showCompass: false, showZoom: false }),
      "bottom-right",
    );

    map.on("load", () => {
      map.addSource("imagery", {
        type: "raster",
        tiles: [
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        ],
        tileSize: 256,
        attribution: "Esri World Imagery",
      });
      map.addLayer({
        id: "imagery",
        type: "raster",
        source: "imagery",
        layout: { visibility: "none" },
        paint: {
          "raster-opacity": 0.42,
          "raster-saturation": -0.75,
          "raster-contrast": 0.1,
        },
      });

      for (const route of ["machame", "lemosho"] as const) {
        map.addSource(`route-${route}`, {
          type: "geojson",
          data: {
            type: "Feature",
            properties: { route },
            geometry: {
              type: "LineString",
              coordinates: routeCoordinates(route),
            },
          },
        });
        map.addLayer({
          id: `route-${route}-glow`,
          type: "line",
          source: `route-${route}`,
          layout: { visibility: route === "machame" ? "visible" : "none" },
          paint: {
            "line-color": routes[route].color,
            "line-width": 12,
            "line-opacity": 0.24,
            "line-blur": 5,
          },
        });
        map.addLayer({
          id: `route-${route}-line`,
          type: "line",
          source: `route-${route}`,
          layout: { visibility: route === "machame" ? "visible" : "none" },
          paint: {
            "line-color": routes[route].color,
            "line-width": 3,
            "line-opacity": 1,
          },
        });
      }

      const camps = (["machame", "lemosho"] as RouteId[]).flatMap((route) =>
        campCoordinates(route).map(({ camp, coordinates }) => ({
          type: "Feature" as const,
          properties: { name: camp.name, elevation: camp.elevation, route },
          geometry: { type: "Point" as const, coordinates },
        })),
      );
      map.addSource("camps", {
        type: "geojson",
        data: featureCollection(camps),
      });
      map.addLayer({
        id: "camp-points",
        type: "circle",
        source: "camps",
        paint: {
          "circle-radius": 4,
          "circle-color": [
            "match",
            ["get", "route"],
            "lemosho",
            routes.lemosho.color,
            routes.machame.color,
          ],
          "circle-stroke-color": "#f4f1e9",
          "circle-stroke-width": 1.5,
        },
      });
      map.addLayer({
        id: "camp-labels",
        type: "symbol",
        source: "camps",
        layout: {
          "text-field": ["get", "name"],
          "text-size": 10,
          "text-offset": [0, 1.3],
          "text-anchor": "top",
        },
        paint: {
          "text-color": "#f2f1eb",
          "text-halo-color": "#111516",
          "text-halo-width": 1.5,
        },
      });
      map.addSource("progress-point", {
        type: "geojson",
        data: featureCollection([]),
      });
      map.addLayer({
        id: "progress-point",
        type: "circle",
        source: "progress-point",
        paint: {
          "circle-radius": 6,
          "circle-color": routes.machame.color,
          "circle-stroke-color": "#fff7ed",
          "circle-stroke-width": 2,
        },
      });
      updateMap(map, stateRef.current);
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  return (
    <div
      className="mountain-canvas"
      aria-label="Interactive 3D Kilimanjaro terrain map"
    >
      <div ref={hostRef} className="maplibre-host" />
      <TerrainPreview />
    </div>
  );
}

function updateMap(
  map: MapLibreMap,
  state: { progress: number; activeRoute: RouteId; layers: SceneLayers },
) {
  const { activeRoute, progress, layers } = state;
  for (const route of ["machame", "lemosho"] as const) {
    const visibility = route === activeRoute ? "visible" : "none";
    for (const layer of [`route-${route}-glow`, `route-${route}-line`])
      if (map.getLayer(layer))
        map.setLayoutProperty(layer, "visibility", visibility);
  }
  if (map.getLayer("camp-points"))
    map.setLayoutProperty(
      "camp-points",
      "visibility",
      layers.camps ? "visible" : "none",
    );
  if (map.getLayer("camp-labels"))
    map.setLayoutProperty(
      "camp-labels",
      "visibility",
      layers.camps ? "visible" : "none",
    );
  if (map.getLayer("imagery"))
    map.setLayoutProperty(
      "imagery",
      "visibility",
      layers.satellite ? "visible" : "none",
    );
  if (map.getLayer("hillshade"))
    map.setPaintProperty(
      "hillshade",
      "hillshade-exaggeration",
      layers.contours ? 0.5 : 0.25,
    );

  const source = map.getSource("progress-point") as GeoJSONSource | undefined;
  if (source) {
    const coordinates = routeCoordinates(activeRoute);
    const index = Math.min(
      coordinates.length - 1,
      Math.round(progress * (coordinates.length - 1)),
    );
    source.setData({
      type: "Feature",
      properties: {},
      geometry: { type: "Point", coordinates: coordinates[index] },
    });
    if (map.getLayer("progress-point"))
      map.setPaintProperty(
        "progress-point",
        "circle-color",
        routes[activeRoute].color,
      );
  }
}
