# KILI-NAV 3D

Mount Kilimanjaro is difficult to understand from a flat route map. KILI-NAV lets you see the climb as a real landscape: where the trail begins, how long the approach feels, how the camps rise toward Uhuru Peak, and why the mountain demands respect.

## Why use it?

- **Prepare with perspective.** See the full climb from the plains to the summit before choosing a route or committing to an itinerary.
- **Know what the numbers mean.** Follow the route through the changing terrain and understand the distance and elevation gain as a physical journey, not just a table of figures.
- **Build confidence before the trail.** Recognise the camps, ridges, and summit approach so the mountain feels familiar when you arrive.
- **Relive the experience afterwards.** Play the route back across the mountain and reconnect the places you walked with the landscape around them.

KILI-NAV currently maps the Machame, Lemosho, Marangu, Rongai, Umbwe, Shira, Mweka, and Northern Circuit routes.

## Run locally

Requirements: Node.js 20 or newer.

```bash
git clone https://github.com/Sirily23/kilimanjaro-visual.git
cd kilimanjaro-visual
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Useful commands:

```bash
npm run build
npx tsc --noEmit
npx prettier --write app components scripts
```

## Route data and attribution

The route GeoJSON files are generated from named OpenStreetMap hiking relations using Overpass. They are provided under the [OpenStreetMap ODbL](https://www.openstreetmap.org/copyright). See [`public/routes/README.md`](public/routes/README.md) for the data notes and limitations.

Raw DEM files and local development dependencies are intentionally ignored by Git. Production terrain is loaded from the configured terrain tile source rather than from the local DEM directory.

## Project structure

- `app/` — Next.js entry point and global styles
- `components/KiliMap.tsx` — MapLibre map, terrain, routes, labels, and playback
- `public/routes/` — route GeoJSON files and attribution notes
- `scripts/` — route-data generation utilities
