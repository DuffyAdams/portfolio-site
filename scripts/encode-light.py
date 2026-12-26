# /// script
# dependencies = ["pillow>=11.3"]
# ///
"""Turns the light baked by scene/build.py (scene/light/*.webp) into the AVIF files the site loads.
Run after a bake: uv run scripts/encode-light.py"""
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
QUALITY = 62  # about 40% smaller than the WebP bakes, with no difference you can see in the rendered scene


def encode(source: Path):
    out = ROOT / 'static' / 'scene' / f'{source.stem}.avif'
    Image.open(source).convert('RGB').save(out, 'AVIF', quality=QUALITY, speed=4, max_threads=4, subsampling='4:2:0')
    return f'{source.stem:10} {source.stat().st_size // 1000:5} -> {out.stat().st_size // 1000} KB'


if __name__ == '__main__':
    with ProcessPoolExecutor(4) as pool:
        for line in pool.map(encode, sorted((ROOT / 'scene' / 'light').glob('*.webp'))):
            print(line)
