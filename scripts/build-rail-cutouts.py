#!/usr/bin/env python3
"""
Build transparent cut-outs of product photos for the homepage clothing rail.

ClothingRailHero expects each photo to be a transparent cut-out on a 200 x 310
portrait canvas, with every garment drawn at the same scale. Product uploads are
JPGs on white/grey studio backgrounds at assorted sizes, so this script:

  1. removes the studio background (flood fill from the image border),
  2. trims the padding around the shirt,
  3. scales every shirt to the same width and places it at the same spot on a
     600 x 930 canvas (200 x 310 at 3x, so it stays sharp on retina screens),
  4. writes public/img/rail/<upload-name>.webp and a manifest at
     src/lib/data/railCutouts.json mapping each upload path to its cut-out.

Only each product's first photo is used: the second photo is usually a
lifestyle shot, not the back of the shirt.

Usage (from the repo root, backend running):
  python3 -m pip install pillow numpy scipy
  python3 scripts/build-rail-cutouts.py \
      --api http://localhost:3003 \
      --uploads ../jersey-republic-backend

Re-run it after adding products; existing cut-outs are rebuilt.
"""
import argparse
import json
import os
import sys
import urllib.request

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

CANVAS_W, CANVAS_H = 600, 930          # 200 x 310 at 3x
SHIRT_W = int(CANVAS_W * 0.92)         # every shirt is this wide
TOP = 18                               # collar sits just under the hanger bar
BOTTOM_MARGIN = 12
WORK_MAX = 1400                        # downscale big uploads before processing

JERSEY_COLLECTIONS = {
    "PREMIER_LEAGUE", "LA_LIGA", "SERIE_A", "BUNDESLIGA", "LIGUE_1",
    "CHAMPIONS_LEAGUE", "NATIONAL_TEAMS", "UZBEKISTAN_LEAGUE", "RETRO", "OTHER",
}

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "public", "img", "rail")
MANIFEST = os.path.join(ROOT, "src", "lib", "data", "railCutouts.json")


def fetch_products(api):
    seen = {}
    for order in ("productViews", "createdAt"):
        url = f"{api.rstrip('/')}/product/all?order={order}&page=1&limit=200"
        with urllib.request.urlopen(url, timeout=20) as res:
            for p in json.load(res):
                seen[p["_id"]] = p
    return [p for p in seen.values() if p.get("productCollection") in JERSEY_COLLECTIONS]


def first_image(product):
    imgs = product.get("productImages") or []
    if isinstance(imgs, str):
        try:
            imgs = json.loads(imgs)
        except ValueError:
            imgs = [imgs]
    for entry in imgs:
        path = entry if isinstance(entry, str) else (entry or {}).get("url") or (entry or {}).get("path")
        if path:
            return path.strip()
    return None


def cut_out(img):
    """Return an RGBA image with the studio background removed, or None."""
    img = img.convert("RGB")
    if max(img.size) > WORK_MAX:
        img.thumbnail((WORK_MAX, WORK_MAX), Image.LANCZOS)
    a = np.asarray(img).astype(np.int16)
    h, w, _ = a.shape

    border = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
    bg = np.median(border, axis=0)
    spread = np.abs(border - bg).max(axis=1)
    # A studio backdrop is near-uniform; a photo whose border varies a lot is a
    # lifestyle shot and cannot be cut out this way.
    if np.percentile(spread, 90) > 30:
        return None

    dist = np.abs(a - bg).max(axis=2)
    # Pure-white backdrops need a tight tolerance or white shirts leak into them.
    tol = 4 if bg.mean() > 250 else 14 if bg.mean() > 240 else 22
    candidate = dist <= tol

    labels, _ = ndimage.label(candidate)
    edge_labels = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    edge_labels = edge_labels[edge_labels != 0]
    background = np.isin(labels, edge_labels)

    fg = ~background
    # keep the largest connected piece (the shirt), drop specks of dust/noise
    fl, n = ndimage.label(fg)
    if n == 0:
        return None
    sizes = ndimage.sum(fg, fl, range(1, n + 1))
    fg = fl == (int(np.argmax(sizes)) + 1)
    fg = ndimage.binary_fill_holes(fg)
    # shave the 1px halo of backdrop colour, then soften the edge
    fg = ndimage.binary_erosion(fg, iterations=1)

    alpha = Image.fromarray((fg * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
    out = img.convert("RGBA")
    out.putalpha(alpha)
    return out


def place(cut):
    box = cut.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    if not box:
        return None
    shirt = cut.crop(box)
    sw, sh = shirt.size
    scale = SHIRT_W / sw
    max_h = CANVAS_H - TOP - BOTTOM_MARGIN
    if sh * scale > max_h:
        scale = max_h / sh
    shirt = shirt.resize((max(1, round(sw * scale)), max(1, round(sh * scale))), Image.LANCZOS)
    canvas = Image.new("RGBA", (CANVAS_W, CANVAS_H), (0, 0, 0, 0))
    canvas.paste(shirt, ((CANVAS_W - shirt.width) // 2, TOP), shirt)
    return canvas


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--api", default="http://localhost:3003")
    ap.add_argument("--uploads", default=os.path.join(ROOT, "..", "jersey-republic-backend"),
                    help="folder that contains uploads/products")
    args = ap.parse_args()

    os.makedirs(OUT_DIR, exist_ok=True)
    manifest = {}
    skipped = []
    for product in sorted(fetch_products(args.api), key=lambda p: p["_id"]):
        src = first_image(product)
        name = product.get("productName", "").strip()
        if not src or src.startswith("http"):
            skipped.append((name, "no local image"))
            continue
        path = os.path.join(args.uploads, src.lstrip("/"))
        if not os.path.exists(path):
            skipped.append((name, f"missing {src}"))
            continue
        cut = cut_out(Image.open(path))
        placed = place(cut) if cut else None
        if placed is None:
            skipped.append((name, "background is not a plain studio backdrop"))
            continue
        base = os.path.splitext(os.path.basename(src))[0] + ".webp"
        placed.save(os.path.join(OUT_DIR, base), "WEBP", quality=88, method=6)
        manifest[src] = f"/img/rail/{base}"
        print(f"ok    {name:28} {src}")

    with open(MANIFEST, "w", encoding="utf-8") as f:
        json.dump(dict(sorted(manifest.items())), f, indent=2)
        f.write("\n")
    for name, why in skipped:
        print(f"skip  {name:28} {why}")
    print(f"\n{len(manifest)} cut-outs written to {os.path.relpath(OUT_DIR, ROOT)}, manifest {os.path.relpath(MANIFEST, ROOT)}")


if __name__ == "__main__":
    sys.exit(main())
