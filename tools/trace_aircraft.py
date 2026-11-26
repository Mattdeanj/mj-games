#!/usr/bin/env python3
"""
Traces the aircraft reference silhouettes into vector outlines for the icon generator.

    python3 tools/trace_aircraft.py

Reads the silhouette PNGs in tools/aircraft-reference/ and writes
tools/aircraft_outlines.json with, for each aircraft:
  - viewBox width/height
  - outline: the body outline as SVG path data
  - holes: cut-outs inside the silhouette (canopy panes and similar)
  - accents: lighter painted details (for example the F-35's canted tails)

Afterwards run tools/aircraft_planforms.py: the jets and the B-2 are drawn from
dimensioned planforms rather than traced.

tools/build_unit_icons.mjs draws the shading, canopies, tails and fleet colours
on top of these outlines.
"""
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent
SOURCES = {
    'plane': 'plane.png',
    'f35': 'f35.png',
    'helicopter': 'helicopter.png',
    'drone': 'drone.png',
    'stealth_bomber': 'stealth_bomber.png',
}
TARGET = 240  # longest side of the output viewBox
PAD = 4


def contour_to_path(contour, scale, offset_x, offset_y):
    points = contour.reshape(-1, 2)
    parts = [f"{(x * scale + offset_x):.1f},{(y * scale + offset_y):.1f}" for x, y in points]
    return 'M' + ' L'.join(parts) + ' Z'


def trace(name, filename):
    image = np.array(Image.open(ROOT / 'aircraft-reference' / filename).convert('RGBA'))
    alpha = image[..., 3] > 128
    ys, xs = np.where(alpha)
    y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    image = image[y0:y1 + 1, x0:x1 + 1]
    alpha = alpha[y0:y1 + 1, x0:x1 + 1]
    height, width = alpha.shape
    scale = (TARGET - PAD * 2) / max(width, height)
    view_w = round(width * scale + PAD * 2, 1)
    view_h = round(height * scale + PAD * 2, 1)
    epsilon = max(0.6, 0.0016 * max(width, height))

    mask = alpha.astype(np.uint8) * 255
    contours, hierarchy = cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    outline, holes = [], []
    min_area = (max(width, height) * 0.006) ** 2
    for index, contour in enumerate(contours):
        if cv2.contourArea(contour) < min_area:
            continue
        simplified = cv2.approxPolyDP(contour, epsilon, True)
        path = contour_to_path(simplified, scale, PAD, PAD)
        if hierarchy[0][index][3] == -1:
            outline.append(path)
        else:
            holes.append(path)

    # Lighter painted details inside the silhouette.
    rgb = image[..., :3].astype(int)
    brightness = rgb.mean(axis=2)
    body = np.median(brightness[alpha])
    accent_mask = ((brightness > body + 40) & alpha).astype(np.uint8) * 255
    accent_mask = cv2.dilate(accent_mask, np.ones((3, 3), np.uint8))
    accents = []
    accent_contours, _ = cv2.findContours(accent_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    for contour in accent_contours:
        if cv2.contourArea(contour) < (max(width, height) * 0.004) ** 2:
            continue
        accents.append(contour_to_path(cv2.approxPolyDP(contour, epsilon * 0.7, True), scale, PAD, PAD))

    return {'width': view_w, 'height': view_h, 'outline': outline, 'holes': holes, 'accents': accents}


def main():
    result = {name: trace(name, filename) for name, filename in SOURCES.items()}
    out = ROOT / 'aircraft_outlines.json'
    out.write_text(json.dumps(result, indent=1))
    for name, data in result.items():
        print(f"{name}: {data['width']}x{data['height']} outline={len(data['outline'])} holes={len(data['holes'])} accents={len(data['accents'])}")


if __name__ == '__main__':
    main()
