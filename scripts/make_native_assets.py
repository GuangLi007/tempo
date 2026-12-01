from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"
BUILD = ROOT / "build"
DESKTOP = ROOT / "desktop"
for folder in (ASSETS, BUILD, DESKTOP):
    folder.mkdir(parents=True, exist_ok=True)


def gradient(size: int) -> Image.Image:
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    t = (x / size) * 0.42 + (y / size) * 0.58
    start = np.array([178, 179, 255], dtype=np.float32)
    end = np.array([103, 100, 226], dtype=np.float32)
    arr = start[None, None, :] * (1 - t[..., None]) + end[None, None, :] * t[..., None]
    return Image.fromarray(arr.astype(np.uint8), "RGB").convert("RGBA")


def draw_mark(img: Image.Image, width_ratio: float = 0.52, color=(13, 14, 20, 255)) -> None:
    size = img.size[0]
    draw = ImageDraw.Draw(img)
    cx = size / 2
    cy = size / 2
    w = size * width_ratio
    left = cx - w / 2
    top = cy - w / 2
    line_h = w * 0.085
    x1 = left + w * 0.23
    x2 = left + w * 0.77
    ys = [top + w * 0.34, top + w * 0.5, top + w * 0.66]
    lengths = [x2 - x1, x2 - x1 - w * 0.16, x2 - x1]
    for y, length in zip(ys, lengths):
        draw.rounded_rectangle(
            (x1, y - line_h / 2, x1 + length, y + line_h / 2),
            radius=line_h / 2,
            fill=color,
        )
    dot_r = w * 0.047
    draw.ellipse((x2 - dot_r, ys[1] - dot_r, x2 + dot_r, ys[1] + dot_r), fill=color)


def rounded_mask(size: int, radius: int) -> Image.Image:
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        (0, 0, size - 1, size - 1), radius=radius, fill=255
    )
    return mask


# Full app icon (Android legacy + PWA style).
icon = gradient(1024)
draw_mark(icon, 0.56)
icon.putalpha(rounded_mask(1024, 225))
icon.save(ASSETS / "icon-only.png")

# Android adaptive icon foreground (transparent, safe zone).
foreground = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
draw_mark(foreground, 0.42)
foreground.save(ASSETS / "icon-foreground.png")

background = gradient(1024)
background.save(ASSETS / "icon-background.png")

# Splash image: quiet dark field with the mark centered.
for name, bg_color in (("splash.png", (13, 14, 17, 255)), ("splash-dark.png", (13, 14, 17, 255))):
    splash = Image.new("RGBA", (2732, 2732), bg_color)
    logo = gradient(460)
    draw_mark(logo, 0.56)
    logo.putalpha(rounded_mask(460, 105))
    splash.alpha_composite(logo, ((2732 - 460) // 2, (2732 - 460) // 2))
    splash.save(ASSETS / name)

# Windows icon must carry several resolutions for Explorer/taskbar.
icon.save(BUILD / "icon.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
icon.resize((256, 256), Image.Resampling.LANCZOS).save(DESKTOP / "icon.ico")
icon.resize((256, 256), Image.Resampling.LANCZOS).save(BUILD / "icon.png")
icon.resize((512, 512), Image.Resampling.LANCZOS).save(ROOT / "public" / "icons" / "icon-512.png")
icon.resize((192, 192), Image.Resampling.LANCZOS).save(ROOT / "public" / "icons" / "icon-192.png")
icon.resize((180, 180), Image.Resampling.LANCZOS).save(ROOT / "public" / "icons" / "apple-touch-icon.png")

print("native assets generated")
