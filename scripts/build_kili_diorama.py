"""Build a compact Kilimanjaro diorama from a local Copernicus GLO-30 GeoTIFF.

The script deliberately keeps network access out of the mesh step. Download a
verified Copernicus GLO-30 tile first, then pass it with --dem. This makes the
asset build reproducible and prevents a browser/runtime dependency on GIS data.

Example:
  python scripts/build_kili_diorama.py --dem data/dem/kili_glo30.tif
"""

from __future__ import annotations

import argparse
import json
import math
import os
from pathlib import Path
from typing import Iterable

import numpy as np
import rasterio
import requests
import trimesh
from scipy.ndimage import gaussian_filter
from scipy.interpolate import RegularGridInterpolator

BOUNDS = (37.18, -3.20, 37.52, -2.98)  # west, south, east, north
MIN_ELEV = 1500.0
MAX_ELEV = 5895.0
WORLD_WIDTH = 10.0
VERTICAL_EXAGGERATION = 1.45
ROUTE_NAMES = ("machame", "lemosho", "marangu", "rongai", "northern_circuit", "umbwe", "western_breach")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dem", type=Path, required=True, help="Copernicus GLO-30 GeoTIFF covering Kilimanjaro")
    parser.add_argument("--output-dir", type=Path, default=Path("public"))
    parser.add_argument("--routes-dir", type=Path, default=Path("data/routes"), help="Optional GPX route directory")
    parser.add_argument("--overpass-url", default="https://overpass-api.de/api/interpreter")
    parser.add_argument("--query-osm", action="store_true", help="Fetch tagged Kilimanjaro paths from Overpass")
    parser.add_argument("--grid", type=int, default=320, help="Maximum terrain grid dimension")
    return parser.parse_args()


def read_dem(path: Path, grid: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    with rasterio.open(path) as src:
        window = rasterio.windows.from_bounds(*BOUNDS, transform=src.transform)
        elev = src.read(1, window=window, boundless=True, fill_value=np.nan).astype(np.float32)

    valid = np.isfinite(elev) & (elev > -100)
    if not valid.any():
        raise ValueError("DEM contains no valid pixels inside the Kilimanjaro bounds")
    fill = float(np.nanmedian(elev[valid]))
    elev = np.where(valid, elev, fill)
    elev = gaussian_filter(elev, sigma=1.1)
    step = max(1, math.ceil(max(elev.shape) / grid))
    sampled = elev[::step, ::step]
    rows, cols = sampled.shape
    world_depth = WORLD_WIDTH * rows / cols
    x = np.linspace(-WORLD_WIDTH / 2, WORLD_WIDTH / 2, cols)
    z = np.linspace(-world_depth / 2, world_depth / 2, rows)
    xx, zz = np.meshgrid(x, z)
    scale = (WORLD_WIDTH / 38000.0) * VERTICAL_EXAGGERATION
    height = np.maximum(0.0, (sampled - MIN_ELEV) * scale)
    return height, x, z


def build_mesh(height: np.ndarray, x: np.ndarray, z: np.ndarray, base_y: float = -0.65) -> trimesh.Trimesh:
    rows, cols = height.shape
    xx, zz = np.meshgrid(x, z)
    top = np.column_stack((xx.ravel(), height.ravel(), zz.ravel()))
    faces: list[list[int]] = []
    for row in range(rows - 1):
        for col in range(cols - 1):
            i = row * cols + col
            faces.extend(([i, i + cols, i + 1], [i + 1, i + cols, i + cols + 1]))

    bottom = top.copy()
    bottom[:, 1] = base_y
    vertices = np.vstack((top, bottom))
    top_count = len(top)

    def stitch(edge: Iterable[int]) -> None:
        edge_list = list(edge)
        for first, second in zip(edge_list, edge_list[1:]):
            faces.extend(([first, second, first + top_count], [second, second + top_count, first + top_count]))

    stitch(range(cols))
    stitch(row * cols + cols - 1 for row in range(rows))
    stitch(range((rows - 1) * cols + cols - 1, (rows - 1) * cols - 1, -1))
    stitch(row * cols for row in range(rows - 1, -1, -1))
    bottom_start = top_count
    faces.extend(([bottom_start, bottom_start + cols - 1, bottom_start + (rows - 1) * cols],
                  [bottom_start + cols - 1, bottom_start + rows * cols - 1, bottom_start + (rows - 1) * cols]))
    mesh = trimesh.Trimesh(vertices=vertices, faces=np.asarray(faces), process=True)
    mesh.fix_normals()
    return mesh


def gps_to_3d(interpolator: RegularGridInterpolator, lon: float, lat: float, x: np.ndarray, z: np.ndarray, offset: float = 0.03) -> dict[str, float]:
    u = (lon - BOUNDS[0]) / (BOUNDS[2] - BOUNDS[0])
    v = (BOUNDS[3] - lat) / (BOUNDS[3] - BOUNDS[1])
    wx = -WORLD_WIDTH / 2 + u * WORLD_WIDTH
    wz = -WORLD_WIDTH * len(z) / len(x) / 2 + v * WORLD_WIDTH * len(z) / len(x)
    wy = float(interpolator([[wz, wx]])[0]) + offset
    return {"x": round(wx, 4), "y": round(wy, 4), "z": round(wz, 4), "elev": round(MIN_ELEV + (wy - offset) / ((WORLD_WIDTH / 38000.0) * VERTICAL_EXAGGERATION))}


def load_gpx_routes(routes_dir: Path, interpolator: RegularGridInterpolator, x: np.ndarray, z: np.ndarray) -> dict[str, list[dict[str, float]]]:
    import gpxpy
    routes: dict[str, list[dict[str, float]]] = {}
    for path in sorted(routes_dir.glob("*.gpx")):
        with path.open() as handle:
            gpx = gpxpy.parse(handle)
        points = [point for track in gpx.tracks for segment in track.segments for point in segment.points]
        if points:
            routes[path.stem.lower()] = [gps_to_3d(interpolator, point.longitude, point.latitude, x, z) for point in points]
    return routes


def fetch_osm_routes(url: str, interpolator: RegularGridInterpolator, x: np.ndarray, z: np.ndarray) -> dict[str, list[dict[str, float]]]:
    query = f"[out:json][timeout:60];way[highway]({BOUNDS[1]},{BOUNDS[0]},{BOUNDS[3]},{BOUNDS[2]});out geom tags;"
    response = requests.post(url, data=query, timeout=90)
    response.raise_for_status()
    routes: dict[str, list[dict[str, float]]] = {name: [] for name in ROUTE_NAMES}
    for element in response.json().get("elements", []):
        tags = element.get("tags", {})
        label = " ".join(str(tags.get(key, "")) for key in ("name", "route", "description")).lower().replace(" ", "_")
        match = next((name for name in ROUTE_NAMES if name in label), None)
        if match:
            routes[match].extend(gps_to_3d(interpolator, point["lon"], point["lat"], x, z) for point in element.get("geometry", []))
    return {name: points for name, points in routes.items() if points}


def main() -> None:
    args = parse_args()
    if not args.dem.exists():
        raise FileNotFoundError(f"Missing DEM: {args.dem}. Supply a Copernicus GLO-30 GeoTIFF with --dem.")
    args.output_dir.mkdir(parents=True, exist_ok=True)
    height, x, z = read_dem(args.dem, args.grid)
    peak = float(height.max())
    mesh = build_mesh(height, x, z)
    mesh.export(args.output_dir / "kilimanjaro_diorama.glb", file_type="glb")

    interpolator = RegularGridInterpolator((z, x), height, bounds_error=False, fill_value=0.0)
    routes = load_gpx_routes(args.routes_dir, interpolator, x, z) if args.routes_dir.exists() else {}
    if args.query_osm:
        routes.update(fetch_osm_routes(args.overpass_url, interpolator, x, z))
    with (args.output_dir / "routes_snapped.json").open("w") as handle:
        json.dump({"bounds": BOUNDS, "peak_elevation_m": round(MIN_ELEV + peak / ((WORLD_WIDTH / 38000.0) * VERTICAL_EXAGGERATION)), "routes": routes}, handle)
    print(f"Exported {args.output_dir / 'kilimanjaro_diorama.glb'}")
    print(f"Peak vertex: {MIN_ELEV + peak / ((WORLD_WIDTH / 38000.0) * VERTICAL_EXAGGERATION):.0f} m")
    print(f"Routes snapped: {', '.join(routes) if routes else 'none (add GPX files or use --query-osm)'}")


if __name__ == "__main__":
    main()
