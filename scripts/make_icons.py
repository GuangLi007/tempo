from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
ICONS = ROOT / "public" / "icons"
ICONS.mkdir(parents=True, exist_ok=True)


def gradient(size: int) -> Image.Image:
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    t = ((x / size) * 0.42 + (y / size) * 0.58)
    start = np.array([178, 179, 255], dtype=np.float32)
    end = np.array([103, 100, 226], dtype=np.float32)
    arr = start[None, None, :] * (1 - t[..., None]) + end[None, None, :] * t[..., None]
    return Image.fromarray(arr.astype(np.uint8), "RGB").convert("RGBA")


def rounded_mask(size: int, radius: int) -> Image.Image:
    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    draw.rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=255)
    return mask


def draw_mark(img: Image.Image, scale: float = 1.0) -> None:
    size = img.size[0]
    draw = ImageDraw.Draw(img)
    ink = (13, 14, 20, 255)
    # Proportional geometry, centered and scaled for maskable safe area.
    cx = size / 2
    cy = size / 2
    w = size * scale
    left = cx - w * 0.5
    top = cy - w * 0.5
    line_h = w * 0.082
    x1 = left + w * 0.27
    x2 = left + w * 0.73
    ys = [top + w * 0.34, top + w * 0.5, top + w * 0.66]
    lengths = [x2 - x1, x2 - x1 - w * 0.15, x2 - x1]
    for y, length in zip(ys, lengths):
        draw.rounded_rectangle(
            (x1, y - line_h / 2, x1 + length, y + line_h / 2),
            radius=line_h / 2,
            fill=ink,
        )
    dot_r = w * 0.046
    draw.ellipse(
        (x2 - dot_r, ys[1] - dot_r, x2 + dot_r, ys[1] + dot_r),
        fill=ink,
    )


def make_icon(size: int, path: Path, rounded: bool = True, mark_scale: float = 0.58) -> None:
    scale = 4
    hi = size * scale
    img = gradient(hi)
    draw_mark(img, mark_scale)
    if rounded:
        img.putalpha(rounded_mask(hi, int(hi * 0.22)))
    img = img.resize((size, size), Image.Resampling.LANCZOS)
    img.save(path)


make_icon(192, ICONS / "icon-192.png", mark_scale=0.58)
make_icon(512, ICONS / "icon-512.png", mark_scale=0.56)
make_icon(512, ICONS / "icon-maskable-512.png", rounded=False, mark_scale=0.46)
make_icon(180, ICONS / "apple-touch-icon.png", mark_scale=0.58)

print("icons written to", ICONS)
