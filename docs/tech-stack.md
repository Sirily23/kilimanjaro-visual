# KILI-NAV 3D: tech stack

Dec 20, 2026 · @Isaac

> This document describes the target stack and architecture for KILI-NAV 3D. Items marked as an upgrade, phase two, optional, or roadmap work are not assumed to be implemented yet.

## Overview

KILI-NAV 3D is a browser-based 3D route explorer for Kilimanjaro, built as a Next.js (React, TypeScript) app on a MapLibre GL JS 3D terrain map, using free Terrarium elevation tiles at launch and tiles built from the Copernicus GLO-30 model as the upgrade. The target is the look and feel of the reference mockup: a dark, cinematic 3D mountain with glowing route lines, camps, an elevation profile, day-by-day stages and live waypoint details.

Design principles:

- **Real geometry, not a texture trick.** Terrain, slope, distance and elevation gain all come from the same DEM, so the 3D view, the chart and the stats can never disagree.
- **One source of truth for routes.** Every route is a GeoJSON file; the map, chart, day stepper and detail panel all read from it.
- **Static first.** Terrain tiles and route files are pre-built and served from a CDN. Servers only handle weather and any user data.
- **Custom look on a proven engine.** Use MapLibre’s built-in 3D terrain and add the styling (contours, one glowing route) as map layers, with no raw shader work.

## Design language

The interface borrows Apple’s clarity and Dieter Rams’ restraint so the mountain stays the hero and every number can be trusted. The night theme matches the reference mockup, and a daylight theme uses the same structure.

| Principle                    | In KILI-NAV                                                                                                                                          |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Useful                       | Each control answers a planning question: where, how high, how long, how hard. No decorative badges or widgets.                                      |
| Understandable               | One idea per panel. Plain labels with units (m, km, h). The day stepper and chart need no instructions.                                              |
| Unobtrusive                  | The mountain is the content. Panels float at the edges, collapse to one line, and never cover the route or summit by default.                        |
| Honest                       | Every number comes from data. Estimates such as time and weather are labeled, vertical exaggeration is shown when on, and data sources are credited. |
| Thorough to the last detail  | Tabular numerals, consistent decimals, aligned units, visible focus states, designed loading and empty states.                                       |
| As little design as possible | One accent color, one glow (the route), hairline borders. No grid overlays, gradients or effects for decoration.                                     |

Apple-style behavior:

- **Clarity:** type stays legible over imagery. Panels use a frosted backdrop blur with enough opacity to keep text at 4.5:1 contrast against bright snow.
- **Deference:** the interface recedes. Panels fade to low opacity while the camera moves and return when it stops.
- **Depth:** hierarchy comes from layers and motion, a panel floating over the map, not from borders and shadows everywhere.
- **Direct manipulation:** dragging the chart cursor moves the point on the route, and clicking the route moves the chart cursor.

| Token          | Night (default)                | Daylight                       |
| -------------- | ------------------------------ | ------------------------------ |
| Background     | #0E0F11                        | #F4F3EF                        |
| Panel          | #141619 at 72% with 20 px blur | #FFFFFF at 72% with 20 px blur |
| Hairline       | White at 10%                   | Black at 8%                    |
| Primary text   | #F5F5F4                        | #1A1A18                        |
| Secondary text | #A1A19E                        | #6B6A66                        |
| Accent         | #FF4F00                        | #FF4F00                        |

Secondary text stays above 4.5:1 on both themes (about 7:1 on night, about 4.9:1 on daylight). The accent is about 5.8:1 on the night background but only about 3:1 on daylight, so use it for the route, lines and icons, never for small text on daylight.

Rules:

- **Type:** Inter for text with the system UI font as fallback, and tabular numerals for telemetry so digits never jump. Sizes 11, 13, 15, 20 and 28 px; weights 400 and 600 only. Elevation and distance are set as large, light numerals.
- **Space and shape:** 8 px grid, 16 px panel padding, 12 px panel corners, 8 px control corners, hit targets of at least 44 px.
- **Motion:** panels move in 200 to 300 ms with ease-out; camera moves take 1.5 to 2.5 s with ease-in-out. With reduced motion enabled, camera moves become cuts.
- **Accent:** orange marks only the active route, the selected waypoint and the playhead. Warnings such as altitude risk use a separate semantic color, never the accent.
- **From the mockup, drop by default:** the “Live 3D viewport” badge, the grid overlay, the mesh layer, and the collaborator avatars until collaboration exists. Keep the day stepper, elevation profile, one waypoint card, layer toggles and camera controls.
- **Implementation:** define the tokens as CSS variables in the Tailwind theme so the two themes swap with one attribute, and have the map style, chart and panels read the same variables.

## Architecture at a glance

Static build pipelines turn the Copernicus DEM, Sentinel imagery and route tracks into files on a CDN. In the browser, the MapLibre map and the React panels share one store, and the Next.js server only proxies weather.

```text
DEM + imagery + routes
          │ build-time pipelines
          ▼
      CDN / object storage ───────┐
                                  │ static assets
                                  ▼
Browser: Next.js shell + MapLibre 3D viewer + React panels
                    │ shared Zustand store
                    ▼
             /api/weather ── Open-Meteo
```

## Frontend

Build on Next.js 16 with the App Router. Version 16.x has been the Active LTS line since Oct. 21, 2025, while 15.x is in Maintenance LTS ([Next.js support policy](https://nextjs.org/support-policy)), so a new project should start on 16.

| Layer           | Choice                                                                                                                         | Why                                                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| Framework       | Next.js 16, App Router, Turbopack                                                                                              | Stable default bundler, React 19, React Compiler support                                                             |
| Language        | TypeScript (strict)                                                                                                            | Shared types for routes, waypoints and chart data                                                                    |
| Rendering split | Server Components for page shell and metadata; the 3D viewer is a client component loaded with `next/dynamic` and `ssr: false` | MapLibre needs `window` and WebGL, so they can never render on the server                                            |
| Styling         | Tailwind CSS + shadcn/ui (Radix primitives)                                                                                    | Fast to build the dark glass panels; accessible dialogs, tabs, switches and sliders                                  |
| Client state    | Zustand, one store                                                                                                             | Active day, selected waypoint, layer toggles, camera mode and playback time drive the map, chart and panels together |
| Tooling         | pnpm, ESLint, Vitest, Playwright                                                                                               | Playwright screenshot tests catch regressions in the 3D viewport                                                     |

Integration notes:

- Import `maplibre-gl/dist/maplibre-gl.css` in the client-only map component, and create the map inside an effect so it never runs on the server.
- Drive the map imperatively through one thin `useMap` hook that owns creation and teardown. The store, not React props, pushes changes into the map, which avoids re-render cost on every camera frame.
- Call `map.remove()` on unmount and keep one map instance per page.
- Pin the latest stable MapLibre GL JS release when the project starts, and confirm the current version on npm.

## 3D engine and terrain rendering

Use MapLibre GL JS as the primary engine. It is open source under a BSD license, needs no API key, and renders tilted 3D terrain, hillshade and a sky from raster elevation tiles with a few lines of configuration. For a single mountain it looks close to a full globe viewer and is much faster to build. Pin the latest stable release when the project starts.

| Option                           | Best for                                                                                                                     | Trade-off                                                                    |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| **MapLibre GL JS (recommended)** | 3D terrain from `raster-dem` tiles, satellite draping, tilted camera, GeoJSON route layers, `flyTo` camera moves, no API key | No true globe or space-to-summit zoom; a mesh-grid look needs a custom layer |
| CesiumJS                         | A real globe, ellipsoid-accurate heights, quantized-mesh terrain, long cinematic fly-throughs                                | Larger bundle and more setup; terrain must be tiled in a Cesium format       |
| three.js + react-three-fiber     | Full artistic control with shaders on a heightmap mesh                                                                       | You build level of detail, picking, coordinates and camera rigs yourself     |

How each mockup feature maps to MapLibre:

- **Terrain:** a `raster-dem` source set as the map’s terrain, with exaggeration of about 1.2 to 1.4x, plus a hillshade layer and a sky.
- **Satellite look:** a raster imagery layer under the terrain, color-graded dark.
- **Contours:** the `maplibre-contour` plugin draws lines from the same elevation tiles, restyled as thin hairlines.
- **Glowing route:** each route drawn as stacked line layers, a wide blurred one beneath a thin bright one, one color per day stage.
- **Camps and peak labels:** symbol layers or markers, which sit on the terrain automatically.
- **Camera:** `flyTo` for day changes and a slow bearing change for orbit. The default maximum pitch is 60°, so set `maxPitch` higher (about 70°) for the dramatic angle.
- **Route playback:** an animation loop advances `routeProgress` in the store and moves the camera along the route.
- **Picking:** clicking a camp or route point selects it in the store, which updates the detail panel and the chart cursor.

Upgrade path: if the project later needs a true globe or ellipsoid-accurate heights, the same GeoJSON routes, store and panels can move to CesiumJS (currently 1.148.1, per the [Cesium release notes](https://cesium.com/blog/2026/12/04/cesium-releases-in-december-2026/)) without changing the UI.

## Terrain data pipeline

Version 1 needs no data pipeline. MapLibre reads free Terrarium elevation tiles straight from AWS, a global bare-earth dataset published on S3 with no account needed ([AWS Open Data registry](https://registry.opendata.aws/terrain-tiles/)). The dataset has its own attribution terms, so credit it in the UI, and check the summit and ridges before committing to it.

```ts
map.on("load", () => {
  map.addSource("terrain", {
    type: "raster-dem",
    tiles: [
      "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
    ],
    encoding: "terrarium",
    tileSize: 256,
    maxzoom: 14,
  });
  map.setTerrain({ source: "terrain", exaggeration: 1.3 });
});
```

**Upgrade path: Copernicus DEM tiles.** GLO-30 is a 30 m digital surface model published as Cloud Optimized GeoTIFFs in the public bucket `copernicus-dem-30m` (region eu-central-1), readable without an AWS account and free for the general public ([AWS Open Data registry](https://registry.opendata.aws/copernicus-dem/)). Kilimanjaro (about 3.07°S, 37.36°E) falls inside the single tile `S04_00_E037_00`, so no stitching is needed. Use it when the Terrarium terrain looks too soft or noisy.

1. **Download** the tile with the AWS CLI using `--no-sign-request`.
2. **Clip** to the area of interest, roughly 36.9 to 37.7°E and 2.8 to 3.5°S, which covers all major gates and the northern Rongai side.
3. **Clean.** Fill nodata cells and apply at most a light smoothing pass to reduce DSM noise on the forested lower slopes. MapLibre uses tile heights as they are, so the viewer needs no geoid conversion.
4. **Encode and tile** into Terrain-RGB or Terrarium PNG tiles (for example with `rio-rgbify`) and pack them into one PMTiles file. MapLibre reads it through the PMTiles protocol, so a static host is enough and no tile server is needed.
5. **Imagery.** Build a cloud-free Sentinel-2 composite (10 m) and cut it into XYZ tiles, color-graded to the dark palette. Credit Copernicus Sentinel data.
6. **Validate.** The summit sample must read about 5,895 m, and each camp elevation must match the published figure within a few meters. Add this as an automated check.
7. **Automate.** Wrap steps 1 to 5 in one script (Python with rasterio and GDAL) so the terrain can be rebuilt from scratch and versioned in object storage.

```bash
aws s3 cp --no-sign-request \
  s3://copernicus-dem-30m/Copernicus_DSM_COG_10_S04_00_E037_00_DEM/Copernicus_DSM_COG_10_S04_00_E037_00_DEM.tif .
gdalwarp -te 36.9 -3.5 37.7 -2.8 Copernicus_DSM_COG_10_S04_00_E037_00_DEM.tif kili_clip.tif
```

Check the object key with `aws s3 ls` before scripting it. Cite the dataset as “Copernicus Digital Elevation Model (DEM), accessed on <date>”, as the registry asks.

## Route and waypoint data

Every route is one GeoJSON FeatureCollection in the repo: a LineString per day stage plus Point features for gates, camps, passes and the summit. The 3D scene, chart, day stepper and detail panel all read the same files, validated at build time with a Zod schema.

Waypoint fields:

| Field             | Example                  | Notes                                                         |
| ----------------- | ------------------------ | ------------------------------------------------------------- |
| `id`              | `machame-barranco-camp`  | Stable key used by the store and URLs                         |
| `type`            | gate, camp, pass, peak   | Drives marker icon and panel layout                           |
| `route` and `day` | `machame`, 3             | Links the point to a stage                                    |
| `lon`, `lat`      | 37.3556, -3.0758         | WGS84                                                         |
| `elevation_m`     | 5,895                    | Sampled from the same DEM as the terrain, never typed by hand |
| `notes`           | Altitude, water, hazards | Free text shown in the detail panel                           |

Where the tracks come from:

- **OpenStreetMap** trails and camps via Overpass. The data is under the ODbL, so keep the attribution.
- **Your own GPS tracks** from a trek or from a guiding partner, which avoids licensing questions.
- **Hand tracing in QGIS** against the imagery to clean up noisy tracks.
- **Third-party GPX** (Wikiloc, AllTrails, Komoot) only after checking each site’s reuse terms.
- **Climber uploads (optional).** Past climbers drop a GPX file and the browser converts it to GeoJSON with `@tmcw/togeojson`. The track shows as an extra route and is never stored on a server.

Derived numbers are computed at build time, not hard-coded:

- Distance, cumulative elevation gain and per-segment slope from the draped line, using Turf.js.
- Simplify tracks with Douglas-Peucker (tolerance around 10 m) so the line stays smooth but light.
- Trekking time from Tobler’s hiking function with an altitude penalty, then compared with typical guide itineraries per day.

The mockup’s figures are placeholders and some will not survive this pipeline. It shows Machame Gate at 1,800 m and a 62.4 km route taking 2 h 3 min, and published camp elevations differ between sources. Compute from the DEM and cross-check against the park authority’s figures before any number goes on screen.

## UI panels, charts and state

The panels are ordinary React DOM floating over the canvas, not drawn inside the 3D scene. That keeps them accessible, searchable and easy to restyle. One Zustand store holds `routeProgress` (distance along the route), the selected waypoint, the active day, layer flags and camera mode, so any panel can drive any other.

| Mockup element             | Implementation                                                                                  | Behavior                                                                        |
| -------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Day stepper (left)         | Radix and shadcn components, Motion for transitions                                             | Selecting a day flies the camera to that stage and filters the chart            |
| Layer toggles              | Radix Switch bound to store flags                                                               | Show or hide contours, hillshade, weather and camp labels on the map            |
| Elevation profile (bottom) | visx (D3 on React) area chart with a draggable cursor                                           | Hover moves a marker on the 3D route; clicking the route moves the chart cursor |
| Acclimatization panel      | Computed from the route: sleeping altitude per night against the highest point reached that day | Flags days that gain too much sleeping altitude                                 |
| Waypoint detail (right)    | Server-rendered content, client shell                                                           | Name, elevation, difficulty, weather and notes for the selected point           |
| Camera controls            | Buttons calling the map camera                                                                  | Orbit, pan, fly-through and a zoom readout                                      |
| Route tour playback        | Radix Slider bound to the playback loop in the store                                            | Scrubbing sets `routeProgress`; play advances it                                |
| GIS coordinates readout    | Terrain-elevation query on pointer move, throttled                                              | Live lat, lon and elevation under the cursor                                    |

Details that matter:

- **Two-way sync** goes through the store only. The chart never talks to the map directly.
- **Share state in the URL** (route, day, selected waypoint, camera) so a link reopens the same view.
- **Accessibility:** keyboard-operable panels, visible focus, ARIA labels on charts, and `prefers-reduced-motion` turns off fly-throughs and glow animation.
- **Responsive layout:** side panels collapse into a bottom sheet on phones, where the viewer gets a lower quality preset.

## Weather and live data

Weather is the only live data in version 1. A Next.js Route Handler (`/api/weather`) takes a camp’s latitude, longitude and elevation, calls Open-Meteo, and returns a trimmed payload cached for about an hour. The browser never calls the weather provider directly, so rate limits and any future API key stay server-side.

- **Provider:** Open-Meteo, which accepts an elevation per request and needs no key for non-commercial use. Confirm its terms if the product becomes commercial.
- **Per camp and day:** temperature, wind, precipitation chance and an approximate freezing level, shown in the waypoint panel and the optional weather layer.
- **Limits to state in the UI:** global models use grids several kilometers wide, so summit conditions are indicative only. Label the panel “not a safety forecast” and link to the park authority and guide operators for go or no-go decisions.
- **Later additions:** seasonal climatology (best months to climb) from historical reanalysis, which can be precomputed at build time and needs no server.

## Backend, storage and hosting

Version 1 is almost entirely static: pre-built terrain, imagery and route files on a CDN, plus one small server route for weather. A database is only needed once users can save things.

| Concern                            | Choice                                                                                          | Notes                                                                                                                       |
| ---------------------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| App hosting                        | Vercel (or a Node container on any cloud)                                                       | Preview deployment for every pull request                                                                                   |
| Terrain, imagery and route files   | Object storage with a CDN (Cloudflare R2 or S3 with CloudFront)                                 | Immutable, versioned paths with long cache headers and CORS enabled; one PMTiles file per tile set works on any static host |
| Map and tile keys                  | None needed for MapLibre or Terrarium tiles; any future key is restricted to the site’s domains | Never ship an unrestricted token                                                                                            |
| Database (phase 2)                 | Postgres with Drizzle ORM                                                                       | Saved views, custom routes and trip plans                                                                                   |
| Auth (phase 2)                     | Auth.js                                                                                         | Only when accounts exist                                                                                                    |
| Real-time collaboration (optional) | Yjs over a WebSocket provider                                                                   | Covers the shared-cursor and collaborator avatars in the mockup                                                             |
| CI                                 | GitHub Actions: lint, type-check, Vitest, Playwright screenshots                                | The terrain build runs as a separate manual workflow                                                                        |
| Monitoring                         | Sentry plus Web Vitals, with frame-time and WebGL capability reports                            | Shows which devices fall back to the low preset                                                                             |

## Performance and quality targets

These are working targets for the team to confirm on real devices, not measured results.

| Metric                                       | Desktop          | Mobile          |
| -------------------------------------------- | ---------------- | --------------- |
| Page shell Largest Contentful Paint          | 2.5 s or better  | 2.5 s or better |
| Interactive 3D view after load               | 3 s on broadband | 5 s on 4G       |
| Frame rate while orbiting                    | 60 fps           | 30 fps          |
| App JavaScript before the 3D chunk (gzipped) | 200 KB or less   | 200 KB or less  |
| Device pixel ratio cap                       | 2                | 1.5             |

How to hit them:

- **Lazy-load the engine.** The viewer chunk loads after the shell paints, with a static hero image of the mountain shown until the first frame.
- **Three quality presets** (high, medium, low) chosen from WebGL capability and a short frame-time probe: terrain detail level, resolution scale, and whether the contour and glow layers draw.
- **Render only when needed** when nothing is animating, so an idle tab does not burn the GPU or battery.
- **Cache everything immutable.** Terrain tiles, imagery and route files use content-hashed paths and long cache headers.

## Risks, licensing and data caveats

| Risk                                                                                                                          | Mitigation                                                                                                                                                                                                                                  |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The DEM is a surface model, so forest canopy adds height on the lower slopes                                                  | Accept it for the visual; for gate and camp elevations, use the park’s published figures where they differ from the DEM and show the source                                                                                                 |
| The GLO-30 Public release distributed on AWS is the 2021 release, and summit ice has changed since the satellite acquisitions | Add a footnote on terrain vintage; do not present glacier extent as current                                                                                                                                                                 |
| Route elevations and terrain heights come from different sources, so the chart and the map disagree                           | Sample route elevations from the same tiles the map uses, and keep the automated summit and camp elevation check                                                                                                                            |
| 30 m cells look blocky in extreme close-ups of the crater rim                                                                 | Limit the maximum zoom and pitch near the crater rim; revisit with a finer source only if its license allows                                                                                                                                |
| Licensing and attribution                                                                                                     | Copernicus DEM is free for the general public and the registry asks for a citation with access date. Keep ODbL attribution for OpenStreetMap, credit Sentinel imagery, and check Wikiloc, AllTrails and Komoot terms before reusing any GPX |
| Users treat the app as a navigation or safety tool                                                                            | State plainly that routes, times and weather are indicative and not for navigation; link to the park authority and licensed guides                                                                                                          |
| Dependency churn                                                                                                              | Start on Next.js 16 (15.x security releases are scheduled only through Jan. 31, 2027, per the support policy) and pin MapLibre GL JS to a tested release                                                                                    |
| Devices without capable WebGL                                                                                                 | Detect early and fall back to a static hero image with the route list and elevation chart                                                                                                                                                   |
| Free Terrarium tiles come from several blended sources, so ridges can look softer or noisier than expected                    | Check the summit, Barranco and Shira areas in the first week; switch to Copernicus-based PMTiles if needed; always show the dataset attribution                                                                                             |

## Build roadmap

Three gates keep the 3D view, the data and the frame rate honest. Work moves to the next phase only when the gate before it passes. Dates are still to be set.

1. **Foundation:** map shell, route GeoJSON, Terrarium terrain, route layers and basic waypoint selection.
2. **Data integrity:** shared DEM sampling, elevation profile, day stages, derived stats, route validation and source attribution.
3. **Experience:** camera choreography, route playback, responsive panels, daylight theme, accessibility and weather proxy.
4. **Production:** performance presets, screenshot tests, WebGL fallback, CDN caching, monitoring and deployment.
5. **Optional later phase:** Copernicus-based PMTiles, saved views, authentication and real-time collaboration.
