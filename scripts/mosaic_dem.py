from pathlib import Path
import rasterio
from rasterio.merge import merge

source_dir = Path("data/dem")
paths = sorted(source_dir.glob("Copernicus_S*_E037.tif"))
if len(paths) < 2:
    raise SystemExit("Expected both Copernicus S03/E037 and S04/E037 tiles")
with rasterio.open(paths[0]) as first, rasterio.open(paths[1]) as second:
    mosaic, transform = merge([first, second])
    profile = first.profile.copy()
    profile.update(height=mosaic.shape[1], width=mosaic.shape[2], transform=transform, compress="deflate", tiled=True)
    with rasterio.open(source_dir / "kili_glo30.tif", "w", **profile) as destination:
        destination.write(mosaic)
print(source_dir / "kili_glo30.tif")
