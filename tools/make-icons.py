#!/usr/bin/env python3
"""Draw the QuietTube mark with the Python standard library."""

import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BG = (20, 58, 48, 255)
PAPER = (244, 241, 234, 255)


def chunk(tag, data):
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)


def png(size, painter):
    rows = bytearray()
    for y in range(size):
        rows.append(0)
        for x in range(size):
            rows.extend(painter(x, y, size))
    header = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    compressed = zlib.compress(bytes(rows), 9)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", compressed) + chunk(b"IEND", b"")


def png_opaque_rgb(size, painter):
    """Truecolor PNG, color type 2. No alpha channel and no tRNS chunk."""
    rows = bytearray()
    for y in range(size):
        rows.append(0)
        for x in range(size):
            red, green, blue, alpha = painter(x, y, size)
            if alpha != 255:
                # Corners outside the rounded mark were transparent. Fill them
                # with the same green field so the artwork stays unchanged.
                blend = alpha / 255
                red = round(red * blend + BG[0] * (1 - blend))
                green = round(green * blend + BG[1] * (1 - blend))
                blue = round(blue * blend + BG[2] * (1 - blend))
            rows.extend((red, green, blue))
    header = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)
    compressed = zlib.compress(bytes(rows), 9)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", compressed) + chunk(b"IEND", b"")


def paint(x, y, size):
    cx = (x + 0.5) / size - 0.5
    cy = (y + 0.5) / size - 0.5
    radius = 0.22
    half = 0.5 - radius
    ax = abs(cx) - half
    ay = abs(cy) - half
    if abs(cx) > 0.5 or abs(cy) > 0.5:
        return (0, 0, 0, 0)
    if ax > 0 and ay > 0 and (ax * ax + ay * ay) > radius * radius:
        return (0, 0, 0, 0)

    def inside(ox, oy, r):
        dx = cx - ox
        dy = cy - oy
        return (dx * dx) + (dy * dy) <= r * r

    if inside(-0.08, 0.0, 0.22) and not inside(0.05, -0.02, 0.18):
        return PAPER
    if inside(0.24, 0.16, 0.045):
        return PAPER
    return BG


def main():
    app_icon = ROOT / "QuietTube" / "Assets.xcassets" / "AppIcon.appiconset" / "AppIcon.png"
    app_icon.parent.mkdir(parents=True, exist_ok=True)
    app_icon.write_bytes(png_opaque_rgb(1024, paint))
    for name, size in (("icon-48.png", 48), ("icon-96.png", 96), ("icon-128.png", 128)):
        path = ROOT / "QuietTubeExtension" / "Resources" / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(png(size, paint))


if __name__ == "__main__":
    main()
