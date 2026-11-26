#!/usr/bin/env python3
"""
Layered top-view models of the fleet's ships, built from published dimensions.

    python3 tools/ship_models.py

Writes tools/ship_models.json, which tools/build_unit_icons.mjs paints in each
fleet's colours. Every ship is laid out in metres: y runs back from the bow and
x runs out from the centreline (starboard positive). Beams are widened by a
per-ship factor so the hulls read at board size; anything round or square
(turrets, domes, launch cells) is drawn with helpers that undo the widening.

Superstructure is built from raised blocks: each block casts a soft shadow to
the lower right, shows its side faces, and has its roof lifted toward the
light, so the ships read as three-dimensional from above. Light comes from the
upper left, as on the aircraft.
"""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def shift(points, dx, dy):
    return [(x + dx, y + dy) for x, y in points]


def flip(points):
    return [(-x, y) for x, y in points]


def sym(right):
    """A symmetric outline from its right half, listed bow to stern on the centreline."""
    return right + flip(list(reversed(right[1:-1])))


def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def inset_polygon(points, d, widen):
    """Offset a convex polygon inward by d metres (measured after widening)."""
    pts = [(x * widen, y) for x, y in points]
    area = sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts)))
    sign = 1 if area > 0 else -1
    lines = []
    for i in range(len(pts)):
        (x0, y0), (x1, y1) = pts[i], pts[(i + 1) % len(pts)]
        ex, ey = x1 - x0, y1 - y0
        n = math.hypot(ex, ey) or 1
        nx, ny = -ey / n * sign, ex / n * sign
        lines.append(((x0 + nx * d, y0 + ny * d), (ex, ey)))
    out = []
    for i in range(len(lines)):
        (p1, d1), (p2, d2) = lines[i - 1], lines[i]
        den = d1[0] * d2[1] - d1[1] * d2[0]
        if abs(den) < 1e-9:
            out.append(p2)
            continue
        t = ((p2[0] - p1[0]) * d2[1] - (p2[1] - p1[1]) * d2[0]) / den
        out.append((p1[0] + d1[0] * t, p1[1] + d1[1] * t))
    return [(x / widen, y) for x, y in out]


def chamfer(x0, y0, x1, y1, c):
    return [(x0 + c, y0), (x1 - c, y0), (x1, y0 + c), (x1, y1 - c), (x1 - c, y1), (x0 + c, y1), (x0, y1 - c), (x0, y0 + c)]


class Ship:
    def __init__(self, length, half_beam, widen, view_h=400.0, pad=4.0, margin=0.0):
        self.s = (view_h - pad * 2) / length
        self.w = widen
        self.pad = pad
        self.width = round((half_beam + margin) * 2 * widen * self.s + pad * 2, 1)
        self.height = view_h
        self.cx = self.width / 2
        self.layers = []
        self.lift = (0.0, 0.0)
        self.craft_scale = 1.0

    # ---- geometry
    def pt(self, x, y):
        return (round(self.cx + (x + self.lift[0]) * self.w * self.s, 2), round(self.pad + (y + self.lift[1]) * self.s, 2))

    def path(self, points, closed=True):
        d = 'M' + ' L'.join(f'{x:g},{y:g}' for x, y in (self.pt(*p) for p in points))
        return d + (' Z' if closed else '')

    def circle(self, cx, cy, r, steps=20):
        """A circle that stays round once the beam is widened."""
        return [(cx + r / self.w * math.cos(2 * math.pi * i / steps), cy + r * math.sin(2 * math.pi * i / steps)) for i in range(steps)]

    def oval(self, cx, cy, rx, ry, steps=20):
        return [(cx + rx / self.w * math.cos(2 * math.pi * i / steps), cy + ry * math.sin(2 * math.pi * i / steps)) for i in range(steps)]

    def box(self, cx, cy, size_x, size_y):
        """A rectangle measured in true metres both ways (not widened)."""
        hx = size_x / 2 / self.w
        return rect(cx - hx, cy - size_y / 2, cx + hx, cy + size_y / 2)

    # ---- layers
    def add(self, kind, points, closed=True, **extra):
        self.layers.append({'kind': kind, 'd': self.path(points, closed), **extra})

    def multi(self, kind, shapes, closed=True, **extra):
        self.layers.append({'kind': kind, 'd': ' '.join(self.path(s, closed) for s in shapes), **extra})

    def pair(self, kind, right, closed=True, **extra):
        self.add(kind, flip(right), closed, **extra)
        self.add(kind, right, closed, **extra)

    def text(self, x, y, size, text, **extra):
        px, py = self.pt(x, y)
        self.layers.append({'kind': 'text', 'x': px, 'y': py, 'size': round(size * self.s, 1), 'text': text, **extra})

    def block(self, points, height, roof='roof', shadow=0.5, slope=None):
        """A raised block: cast shadow, sloped side walls (lit on the left, shaded on the
        right) and a roof lifted toward the light. Returns the roof's lift for details."""
        base = self.lift
        slope = min(1.3, 0.35 + height * 0.08) if slope is None else slope
        self.add('castShadow', shift(points, height * 0.34 / self.w, height * 0.36), tone=shadow, blur=round(0.9 + height * 0.06, 1))
        self.add('side', points)
        self.lift = (base[0] - height * 0.03 / self.w * 1.5, base[1] - height * 0.045)
        inner = inset_polygon(points, slope, self.w)
        self.add(roof, inner)
        xs = [p[0] for p in inner]
        ys = [p[1] for p in inner]
        if (max(xs) - min(xs)) * self.w > 9 and max(ys) - min(ys) > 9:
            # weathering on big roofs: a darker lee side and a soft highlight
            self.add('dim', [(max(xs) * 0.2 + min(xs) * 0.8, min(ys)), (max(xs), min(ys)), (max(xs), max(ys)), (max(xs) * 0.3 + min(xs) * 0.7, max(ys))],
                     tone=0.1, blur=4, clip='roof')
        lifted = self.lift
        self.lift = base
        self.last_roof = inset_polygon(points, slope, self.w)
        return lifted

    def on(self, lifted):
        """Draw the following details on a roof returned by block()."""
        self.lift = lifted

    def ground(self):
        self.lift = (0.0, 0.0)

    def spar(self, points, width, height):
        """A mast or yard: thin dark member with a long soft shadow."""
        self.add('sparShadow', shift(points, height * 0.34 / self.w, height * 0.36), closed=False, w=width, blur=0.8)
        self.add('spar', points, closed=False, w=width)

    def done(self):
        return {'width': self.width, 'height': self.height, 'layers': self.layers}


# ------------------------------------------------------------------ fittings
def vls(m, cx, y0, cols, rows, cell=0.92, gap=0.2):
    """Mk 41 launch cells: a plate with square hatches, cols across and rows long."""
    pitch = cell + gap
    w = cols * pitch + gap
    h = rows * pitch + gap
    m.add('vlsPlate', m.box(cx, y0 + h / 2, w * 1.0, h))
    cells = []
    for c in range(cols):
        for r in range(rows):
            x = cx + (-w / 2 + gap + c * pitch + cell / 2) / m.w
            y = y0 + gap + r * pitch + cell / 2
            cells.append(m.box(x, y, cell, cell))
    m.multi('vlsCell', cells)


def mk45(m, x, y, flip_aft=False, scale=1.0):
    """Mk 45 5-inch gun: faceted stealth gunhouse and long barrel."""
    d = 1 if flip_aft else -1
    s = scale
    barrel = [(x - 0.17 * s / m.w, y), (x + 0.17 * s / m.w, y), (x + 0.12 * s / m.w, y + d * 8.2 * s), (x - 0.12 * s / m.w, y + d * 8.2 * s)]
    m.add('castShadow', shift(barrel, 0.25, 0.5), tone=0.3, blur=0.8)
    m.add('barrel', barrel)
    house = [(0.0, -2.4), (1.05, -1.7), (1.55, 0.2), (1.45, 2.4), (-1.45, 2.4), (-1.55, 0.2), (-1.05, -1.7)]
    pts = [(x + px * s / m.w * 1.25, y + d * -py * s if flip_aft else y + py * s) for px, py in house]
    m.add('castShadow', shift(pts, 0.45, 0.7), tone=0.35, blur=1.0)
    m.add('turret', pts)
    m.add('turretHi', [(x - 0.9 * s / m.w * 1.25, y + d * -1.0 * s if flip_aft else y - 1.0 * s), (x - 0.15 * s / m.w, y + d * -2.0 * s if flip_aft else y - 2.0 * s)], closed=False)


def ciws(m, x, y, r=1.05):
    """Phalanx CIWS: white radome on a mount, barrel forward."""
    m.add('castShadow', shift(m.circle(x, y, r), 0.4, 0.6), tone=0.35, blur=0.9)
    m.add('barrel', [(x - 0.12 / m.w, y), (x + 0.12 / m.w, y), (x + 0.12 / m.w, y - r - 1.4), (x - 0.12 / m.w, y - r - 1.4)])
    m.add('dome', m.circle(x, y, r))


def ram(m, x, y):
    """RAM launcher: a box of 21 cells."""
    m.add('castShadow', shift(m.box(x, y, 1.6, 2.0), 0.35, 0.5), tone=0.35, blur=0.8)
    m.add('launcher', m.box(x, y, 1.6, 2.0))
    m.add('dark', m.box(x, y - 0.55, 1.2, 0.5))


def rhib(m, x, y, length=7.0, width=2.6):
    hull = [(x, y - length / 2), (x + width / 2 / m.w, y - length / 2 + 1.6), (x + width / 2 / m.w, y + length / 2),
            (x - width / 2 / m.w, y + length / 2), (x - width / 2 / m.w, y - length / 2 + 1.6)]
    m.add('castShadow', shift(hull, 0.3, 0.5), tone=0.3, blur=0.8)
    m.add('boat', hull)
    m.add('boatInner', shift([(px * 0.55 + x * 0.45, py * 0.75 + y * 0.25) for px, py in hull], 0, 0.2))


def array_face(m, a, b, depth=1.0):
    """A SPY radar face on a sloped deckhouse wall: a dark panel between the wall's foot
    (a-b) and a line `depth` metres in toward the roof."""
    ax, ay = a
    bx, by = b
    vx, vy = (bx - ax) * m.w, by - ay
    n = math.hypot(vx, vy) or 1
    nx, ny = -vy / n * depth, vx / n * depth
    trim = 0.12
    a2 = (ax + (bx - ax) * trim, ay + (by - ay) * trim)
    b2 = (bx - (bx - ax) * trim, by - (by - ay) * trim)
    m.add('array', [a, b, (b2[0] + nx / m.w, b2[1] + ny), (a2[0] + nx / m.w, a2[1] + ny)])


def illuminator(m, x, y, r=1.1):
    """SPG-62 fire-control illuminator: a dish on a pedestal."""
    m.add('castShadow', shift(m.circle(x, y, r), 0.6, 0.7), tone=0.4, blur=0.8)
    m.add('turret', m.circle(x, y, r))
    m.add('dark', m.circle(x - 0.15 / m.w, y - 0.15, r * 0.45))


def rafts(m, x, y0, count, step=1.5, size=(0.9, 1.25)):
    """Life-raft canisters in a row along a deck edge."""
    m.multi('raft', [m.box(x, y0 + i * step, size[0], size[1]) for i in range(count)])


def mk38(m, x, y, aft=False):
    """Mk 38 25 mm gun: small turret and barrel."""
    d = 1 if aft else -1
    m.add('castShadow', shift(m.circle(x, y, 0.9), 0.5, 0.6), tone=0.4, blur=0.7)
    m.add('barrel', [(x - 0.09 / m.w, y), (x + 0.09 / m.w, y), (x + 0.09 / m.w, y + d * 3.0), (x - 0.09 / m.w, y + d * 3.0)])
    m.add('turret', m.circle(x, y, 0.9))


def decoys(m, x, y):
    """Mk 36 SRBOC / Nulka decoy launcher: a dark box of tubes."""
    m.add('launcher', m.box(x, y, 1.5, 1.2))
    m.multi('dark', [m.circle(x + dx / m.w, y + dy, 0.22, 8) for dx in (-0.4, 0, 0.4) for dy in (-0.25, 0.25)])


def whip(m, x0, y0, x1, y1):
    m.spar([(x0, y0), (x1, y1)], 0.12, 6)


def lifelines(m, outline_right, inset=0.5):
    """Guard rails just inside the deck edge."""
    m.pair('lifeline', [(x - inset, y) for x, y in outline_right], closed=False)


def helo_deck(m, cx, cy, r, length):
    """Flight-deck markings: centreline, landing circle, deck-edge lines."""
    m.add('mark', [(cx, cy - length / 2), (cx, cy + length / 2)], closed=False, w=0.35, dash='3 2')
    m.add('mark', m.circle(cx, cy, r, 32), w=0.4)
    m.add('mark', [(cx - r * 0.42 / m.w, cy - r * 0.5), (cx - r * 0.42 / m.w, cy + r * 0.5)], closed=False, w=0.5)
    m.add('mark', [(cx + r * 0.42 / m.w, cy - r * 0.5), (cx + r * 0.42 / m.w, cy + r * 0.5)], closed=False, w=0.5)
    m.add('mark', [(cx - r * 0.42 / m.w, cy), (cx + r * 0.42 / m.w, cy)], closed=False, w=0.5)


def anchors(m, y_hawse, y_windlass, half):
    for sx in (-1, 1):
        m.add('chain', [(sx * half, y_hawse), (sx * half * 0.45, y_windlass)], closed=False)
        m.add('fitting', m.circle(sx * half * 0.4, y_windlass + 0.6, 0.8))
        m.add('fitting', m.circle(sx * half, y_hawse, 0.55))


def bollards(m, ys, half):
    for y in ys:
        for sx in (-1, 1):
            m.add('fitting', m.circle(sx * half, y, 0.35, 8))


# ------------------------------------------------------------------ parked aircraft
def rotate(points, angle):
    a = math.radians(angle)
    c, s_ = math.cos(a), math.sin(a)
    return [(x * c - y * s_, x * s_ + y * c) for x, y in points]


def place(m, points, x, y, angle, scale=1.0):
    """Aircraft drawn in true metres (nose up, centred) placed on a deck and turned."""
    pts = rotate([(px * scale, py * scale) for px, py in points], angle)
    return [(x + px / m.w, y + py) for px, py in pts]


HORNET_FOLDED = sym([(0, -9.1), (0.55, -6), (0.7, -3.5), (1.6, -1.5), (2.6, -0.6), (4.3, 0.4), (4.3, 2.3), (2.2, 3.4),
                     (1.5, 4.8), (3.4, 6.9), (3.4, 7.9), (1.2, 8.2), (0.9, 9.1), (0, 9.1)])
F35_FOLDED = sym([(0, -7.8), (0.75, -4.7), (1.5, -3.3), (1.95, -1.8), (4.2, 0.3), (4.2, 2.6), (2.0, 3.6), (3.6, 4.9),
                  (3.6, 5.7), (1.4, 6.6), (0.6, 7.8), (0, 7.8)])
F35B = sym([(0, -7.8), (0.75, -4.7), (1.5, -3.3), (1.95, -1.8), (5.35, 1.6), (5.35, 2.8), (2.0, 3.6), (3.4, 4.9),
            (3.4, 5.7), (1.4, 6.6), (0.6, 7.8), (0, 7.8)])
HAWKEYE_FOLDED = sym([(0, -8.8), (0.9, -7.5), (1.2, -4), (2.2, -2.2), (2.2, 5.5), (1.0, 6.0), (0.8, 7.0), (3.9, 7.4),
                      (3.9, 8.8), (0, 8.8)])
SEAHAWK = sym([(0, -7.6), (0.9, -6.8), (1.15, -4.5), (1.15, 0.5), (0.45, 2.0), (0.35, 6.6), (2.1, 7.0), (2.1, 7.6), (0, 7.8)])
OSPREY = sym([(0, -8.7), (1.0, -7.6), (1.3, -5), (1.3, 3.5), (0.7, 5.4), (2.8, 6.6), (2.8, 8.0), (0, 8.4)])


def parked(m, shape, x, y, angle=0, scale=None, tails=None, glass=(-6.4, -4.2), rotor=None, dome=None, wing=None):
    """A parked aircraft: shadow, airframe, canopy, squadron tails, and any rotor or radome.
    Drawn true to shape (undoing the beam widening) and a little oversize on the narrower
    decks so they still read."""
    scale = scale or m.craft_scale
    body = place(m, shape, x, y, angle, scale)
    m.add('castShadow', shift(body, 1.0, 1.4), tone=0.45, blur=0.9)
    if wing:
        m.add('craft', place(m, wing, x, y, angle, scale))
    m.add('craft', body)
    if tails:
        for t in tails:
            m.add('craftTail', place(m, t, x, y, angle, scale))
    if glass:
        g0, g1 = glass
        m.add('craftGlass', place(m, [(0, g0), (0.42, (g0 + g1) / 2), (0, g1), (-0.42, (g0 + g1) / 2)], x, y, angle, scale))
    if dome:
        dx, dy, r = dome
        cx, cy = place(m, [(dx, dy)], x, y, angle, scale)[0]
        m.add('castShadow', shift(m.circle(cx, cy, r * scale), 1.6 / m.w, 1.8), tone=0.35, blur=1.0)
        m.add('dome', m.circle(cx, cy, r * scale))
        m.add('panel', [(cx - r * scale * 0.9 / m.w, cy), (cx + r * scale * 0.9 / m.w, cy)], closed=False)
    if rotor:
        for blade in rotor:
            m.add('rotor', place(m, blade, x, y, angle, scale), closed=False, w=0.22)


def hornet(m, x, y, angle=0):
    parked(m, HORNET_FOLDED, x, y, angle, tails=[[(0.9, 1.6), (2.1, 4.6), (2.2, 6.0), (1.1, 5.8)], [(-0.9, 1.6), (-2.1, 4.6), (-2.2, 6.0), (-1.1, 5.8)]],
           glass=(-6.6, -3.6))


def lightning(m, x, y, angle=0, shape=F35_FOLDED):
    parked(m, shape, x, y, angle, tails=[[(1.4, 2.6), (2.1, 4.2), (2.2, 5.0), (1.5, 5.4)], [(-1.4, 2.6), (-2.1, 4.2), (-2.2, 5.0), (-1.5, 5.4)]],
           glass=(-5.6, -3.2))


def hawkeye(m, x, y, angle=0):
    parked(m, HAWKEYE_FOLDED, x, y, angle, glass=(-8.0, -6.6), dome=(0, 1.2, 3.65),
           tails=[[(3.3, 7.0), (3.9, 7.0), (3.9, 9.2), (3.3, 9.2)], [(-3.3, 7.0), (-3.9, 7.0), (-3.9, 9.2), (-3.3, 9.2)]])


def seahawk(m, x, y, angle=0):
    parked(m, SEAHAWK, x, y, angle, glass=(-7.0, -5.6),
           rotor=[[(0, -1.2), (0.5, 7.6)], [(0, -1.2), (-0.5, 7.6)], [(0, -1.2), (0.25, 7.8)], [(0, -1.2), (-0.25, 7.8)]])


def osprey(m, x, y, angle=0):
    """MV-22 in helicopter mode: wing across, nacelles up, two proprotor discs."""
    k = m.craft_scale
    wing = [(-7.0, -1.6), (7.0, -1.6), (7.0, 0.6), (-7.0, 0.6)]
    for sx in (-1, 1):
        cx, cy = place(m, [(sx * 7.0, -0.5)], x, y, angle, k)[0]
        m.add('disc', [(cx + 5.8 * k / m.w * math.cos(2 * math.pi * i / 28), cy + 5.8 * k * math.sin(2 * math.pi * i / 28)) for i in range(28)])
    parked(m, OSPREY, x, y, angle, glass=(-8.0, -6.6), wing=wing,
           tails=[[(2.0, 6.6), (2.8, 6.6), (2.8, 8.0), (2.0, 8.0)], [(-2.0, 6.6), (-2.8, 6.6), (-2.8, 8.0), (-2.0, 8.0)]])
    for sx in (-1, 1):
        m.add('craft', place(m, [(sx * 6.4, -1.9), (sx * 7.6, -1.9), (sx * 7.6, 1.0), (sx * 6.4, 1.0)], x, y, angle, k))
        cx, cy = place(m, [(sx * 7.0, -0.5)], x, y, angle, k)[0]
        for j in range(3):
            a = math.radians(angle + 30 + j * 120)
            m.add('rotor', [(cx, cy), (cx + 5.6 * k * math.sin(a) / m.w, cy - 5.6 * k * math.cos(a))], closed=False, w=0.25)


# ------------------------------------------------------------------ ships
def destroyer():
    """Arleigh Burke-class destroyer, Flight IIA: 155.3 m long, 20.1 m beam."""
    m = Ship(155.3, 10.2, 1.5, margin=0.9)
    hull = sym([(0, 0), (1.2, 3), (2.6, 7), (4.4, 13), (6.2, 20), (7.8, 28), (8.9, 36), (9.6, 46), (10.0, 58), (10.1, 72),
                (10.1, 104), (9.9, 124), (9.5, 138), (9.0, 148), (8.5, 155.3), (0, 155.3)])
    deck_right = [(0, 1.6), (1.4, 5), (3.1, 10), (4.9, 16), (6.6, 23), (8.0, 31), (8.9, 40), (9.3, 50), (9.5, 60),
                  (9.5, 104), (9.3, 124), (8.9, 138), (8.4, 148), (8.0, 154.6), (0, 154.6)]
    m.add('hullShadow', shift(hull, 0.9, 1.8), tone=0.45, blur=2.6)
    m.add('hull', hull)
    m.add('deck', sym(deck_right))
    m.add('glow', [(-1.5, 4), (-6, 18), (-9.0, 40), (-9.0, 150), (-5, 150), (-3, 40)], tone=0.14, blur=6)
    lifelines(m, deck_right[2:-1])
    # Foredeck: jackstaff, anchors, breakwater
    m.spar([(0, 1.2), (0, 3.6)], 0.25, 3)
    anchors(m, 9.5, 17.0, 3.6)
    m.add('breakwater', [(-6.6, 25.5), (0, 21.0), (6.6, 25.5), (6.6, 26.3), (0, 21.9), (-6.6, 26.3)])
    bollards(m, (98, 128), 7.4)
    m.add('deckPlate', m.box(0, 38.2, 11.5, 7.8))
    mk45(m, 0, 29.5, scale=1.4)
    vls(m, 0, 35.2, 8, 4)
    # Forward deckhouse: angled front carrying the forward SPY-1D faces
    house = [(-3.6, 45.0), (3.6, 45.0), (7.6, 50.0), (7.6, 75.0), (-7.6, 75.0), (-7.6, 50.0)]
    top = m.block(house, 7, slope=1.7)
    array_face(m, (3.6, 45.0), (7.6, 50.0), 1.7)
    array_face(m, (-7.6, 50.0), (-3.6, 45.0), 1.7)
    m.on(top)
    rafts(m, 5.6, 60.0, 6, step=1.6)
    rafts(m, -5.6, 60.0, 6, step=1.6)
    decoys(m, 5.0, 53.6)
    decoys(m, -5.0, 53.6)
    # Bridge level with windows across its face, and the pilothouse roof above
    bridge = [(-3.6, 47.4), (3.6, 47.4), (6.0, 50.4), (6.0, 58.0), (-6.0, 58.0), (-6.0, 50.4)]
    tb = m.block(bridge, 5, roof='roof2', slope=0.9)
    m.add('window', [(-3.5, 47.5), (3.5, 47.5), (4.4, 48.6), (-4.4, 48.6)])
    m.add('glint', [(-3.0, 47.9), (-0.6, 47.9)], closed=False)
    m.on(tb)
    illuminator(m, 0, 55.0, 1.25)
    m.on(top)
    # Raked mast with yards and the fleet's colours on the halyard
    m.add('castShadow', shift(m.box(0, 63.0, 3.2, 6.0), 2.4, 3.0), tone=0.35, blur=1.4)
    m.add('roof2', m.box(0, 63.0, 3.2, 6.0))
    m.spar([(0, 60.5), (0, 69.5)], 0.7, 24)
    m.spar([(-6.4, 63.4), (6.4, 63.4)], 0.35, 26)
    m.spar([(-3.6, 66.6), (3.6, 66.6)], 0.3, 28)
    m.add('dome', m.circle(0, 61.4, 0.9))
    m.add('flag', [(0.35, 68.8), (3.0, 69.4), (3.0, 70.9), (0.35, 70.3)])
    ciws(m, 0, 72.6, 1.05)
    m.ground()
    mk38(m, 8.3, 76.6)
    mk38(m, -8.3, 76.6)
    # Two boxy stacks with their exhausts, RHIBs on davits between them
    for y0 in (78.0, 92.0):
        stack = [(-3.6, y0), (3.6, y0), (4.2, y0 + 1.2), (4.2, y0 + 8.5), (-4.2, y0 + 8.5), (-4.2, y0 + 1.2)]
        st = m.block(stack, 11, slope=0.9)
        m.on(st)
        m.add('grille', m.box(0, y0 + 4.3, 5.6, 5.8))
        for ex, ey in ((-1.3, y0 + 3.1), (1.3, y0 + 3.1), (0, y0 + 5.9)):
            m.add('dark', m.oval(ex, ey, 0.95, 1.0))
        m.ground()
    whip(m, 4.6, 89.0, 8.6, 94.5)
    whip(m, -4.6, 89.0, -8.6, 94.5)
    rhib(m, 7.8, 87.0)
    rhib(m, -7.8, 87.0)
    # Aft deckhouse with the aft SPY-1D faces, two illuminators and the aft CIWS
    aft = [(-7.0, 102.0), (7.0, 102.0), (7.0, 109.5), (3.2, 113.5), (-3.2, 113.5), (-7.0, 109.5)]
    ta = m.block(aft, 6.5, slope=1.6)
    array_face(m, (7.0, 109.5), (3.2, 113.5), 1.6)
    array_face(m, (-3.2, 113.5), (-7.0, 109.5), 1.6)
    m.on(ta)
    illuminator(m, 3.0, 106.5, 1.1)
    illuminator(m, -3.0, 106.5, 1.1)
    ciws(m, 0, 104.6, 1.0)
    m.ground()
    m.add('deckPlate', m.box(0, 120.0, 11.5, 9.6))
    vls(m, 0, 115.6, 8, 8)
    # Twin hangars and the flight deck
    hangar = [(-7.8, 124.4), (7.8, 124.4), (7.8, 135.8), (-7.8, 135.8)]
    th = m.block(hangar, 6.5, roof='roof2', slope=0.8)
    m.on(th)
    m.add('panel', [(0, 124.8), (0, 135.2)], closed=False)
    m.add('panel', [(-6.8, 130.0), (-0.6, 130.0)], closed=False)
    m.add('panel', [(0.6, 130.0), (6.8, 130.0)], closed=False)
    m.add('dark', m.box(-3.6, 126.0, 2.4, 0.9))
    m.add('dark', m.box(3.6, 126.0, 2.4, 0.9))
    m.ground()
    m.add('flightDeck', [(-8.3, 136.4), (8.3, 136.4), (8.0, 154.0), (-8.0, 154.0)])
    helo_deck(m, 0, 145.0, 4.6, 17.0)
    m.pair('lifeline', [(8.1, 136.6), (7.8, 153.8)], closed=False)
    m.add('accent', m.box(0, 153.0, 9.0, 0.9))
    return m.done()

def cruiser():
    """Ticonderoga-class cruiser: 172.8 m long, 16.8 m beam. Two 61-cell VLS, guns fore
    and aft, SPY-1B faces forward and to starboard on the forward deckhouse, aft and to
    port on the aft deckhouse."""
    m = Ship(172.8, 8.5, 1.78, margin=0.9)
    deck_right = [(0, 1.6), (1.2, 5), (2.6, 11), (4.1, 18), (5.6, 27), (6.8, 37), (7.6, 48), (8.0, 60), (8.1, 75),
                  (8.1, 130), (7.9, 150), (7.5, 162), (7.0, 172.0), (0, 172.0)]
    hull = sym([(0, 0), (1.1, 3), (2.4, 8), (3.9, 15), (5.4, 24), (6.7, 34), (7.7, 46), (8.3, 58), (8.5, 72),
                (8.5, 130), (8.3, 150), (7.9, 162), (7.4, 172.8), (0, 172.8)])
    m.add('hullShadow', shift(hull, 0.8, 1.8), tone=0.45, blur=2.6)
    m.add('hull', hull)
    m.add('deck', sym(deck_right))
    m.add('glow', [(-1.2, 4), (-5, 20), (-7.4, 45), (-7.4, 168), (-4, 168), (-2.5, 40)], tone=0.14, blur=6)
    lifelines(m, deck_right[2:-1])
    m.spar([(0, 1.2), (0, 3.6)], 0.25, 3)
    anchors(m, 10.5, 18.0, 3.0)
    m.add('breakwater', [(-5.2, 22.5), (0, 19.0), (5.2, 22.5), (5.2, 23.3), (0, 19.8), (-5.2, 23.3)])
    bollards(m, (100, 150), 6.0)
    mk45(m, 0, 28.0, scale=1.35)
    m.add('deckPlate', m.box(0, 39.0, 9.8, 9.6))
    vls(m, 0, 34.6, 8, 8)
    m.add('launcher', m.box(-3.05 / m.w * 2.05, 35.6, 1.9, 1.9))
    # Forward deckhouse: tall and boxy, SPY-1B on the forward and starboard faces
    house = [(-6.6, 47.0), (6.6, 47.0), (7.4, 49.0), (7.4, 84.0), (-7.4, 84.0), (-7.4, 49.0)]
    top = m.block(house, 9, slope=1.8)
    array_face(m, (0.6, 47.0), (6.2, 47.0), 1.8)
    array_face(m, (7.4, 66.0), (7.4, 76.0), 1.8)
    m.on(top)
    bridge = [(-5.4, 48.6), (5.4, 48.6), (5.8, 49.6), (5.8, 58.0), (-5.8, 58.0), (-5.8, 49.6)]
    tb = m.block(bridge, 4, roof='roof2', slope=0.8)
    m.add('window', [(-5.3, 48.7), (5.3, 48.7), (5.5, 49.8), (-5.5, 49.8)])
    m.add('glint', [(-4.6, 49.1), (-1.6, 49.1)], closed=False)
    m.on(tb)
    illuminator(m, -2.6, 54.5, 1.15)
    illuminator(m, 2.6, 54.5, 1.15)
    m.on(top)
    rafts(m, -5.4, 62.0, 7, step=1.6)
    decoys(m, 5.0, 61.5)
    decoys(m, -5.0, 78.5)
    ciws(m, 4.4, 80.0, 1.05)
    # Forward mast carrying the big SPS-49 air-search antenna
    m.add('castShadow', shift(m.box(0, 70.0, 3.0, 5.0), 3.0, 3.6), tone=0.35, blur=1.4)
    m.add('roof2', m.box(0, 70.0, 3.0, 5.0))
    m.spar([(-5.6, 69.5), (5.6, 69.5)], 0.35, 24)
    m.spar([(0, 66.5), (0, 76.0)], 0.6, 22)
    m.add('castShadow', shift([(-4.6, 72.6), (4.6, 72.6), (4.6, 74.0), (-4.6, 74.0)], 4.2, 5.0), tone=0.3, blur=1.6)
    m.add('antenna', [(-4.6, 72.6), (4.6, 72.6), (4.6, 74.0), (-4.6, 74.0)])
    m.add('flag', [(0.3, 75.3), (2.4, 75.9), (2.4, 77.3), (0.3, 76.7)])
    m.ground()
    # Paired stacks, boats and the main mast between them
    for y0 in (87.0, 106.0):
        for sx in (-1, 1):
            stack = [(sx * 0.4, y0), (sx * 4.4, y0 + 0.6), (sx * 4.6, y0 + 8.0), (sx * 0.4, y0 + 8.0)]
            if sx < 0:
                stack = list(reversed(stack))
            st = m.block(stack, 10, slope=0.6)
            m.on(st)
            m.add('dark', m.oval(sx * 2.4, y0 + 2.6, 0.9, 1.0))
            m.add('dark', m.oval(sx * 2.4, y0 + 5.4, 0.9, 1.0))
            m.ground()
    m.add('castShadow', shift(m.box(0, 99.0, 2.6, 4.0), 3.6, 4.2), tone=0.35, blur=1.4)
    m.add('roof2', m.box(0, 99.0, 2.6, 4.0))
    m.spar([(-4.4, 99.0), (4.4, 99.0)], 0.3, 26)
    m.add('dome', m.circle(0, 99.0, 0.8))
    rhib(m, 6.5, 99.0, length=7.0, width=2.6)
    rhib(m, -6.5, 99.0, length=7.0, width=2.6)
    mk38(m, 6.8, 92.0)
    mk38(m, -6.8, 92.0)
    # Aft deckhouse: SPY-1B on the aft and port faces, aft CIWS
    aft = [(-7.2, 116.0), (7.2, 116.0), (7.2, 133.0), (6.4, 135.0), (-6.4, 135.0), (-7.2, 133.0)]
    ta = m.block(aft, 8, slope=1.7)
    array_face(m, (5.8, 135.0), (-0.8, 135.0), 1.7)
    array_face(m, (-7.2, 129.0), (-7.2, 119.0), 1.7)
    m.on(ta)
    illuminator(m, 0, 120.5, 1.15)
    ciws(m, -3.8, 125.5, 1.05)
    m.add('panel', [(-4.8, 130.5), (4.8, 130.5)], closed=False)
    m.add('dark', m.box(-2.6, 131.6, 3.2, 0.8))
    m.add('dark', m.box(2.6, 131.6, 3.2, 0.8))
    m.ground()
    # Flight deck, aft VLS and the aft gun on the fantail with the Harpoons
    m.add('flightDeck', [(-7.6, 136.0), (7.6, 136.0), (7.6, 152.0), (-7.6, 152.0)])
    helo_deck(m, 0, 144.0, 4.2, 15.5)
    m.add('deckPlate', m.box(0, 158.4, 9.8, 9.6))
    vls(m, 0, 154.0, 8, 8)
    m.add('launcher', m.box(3.05 / m.w * 2.05, 155.0, 1.9, 1.9))
    mk45(m, 0, 167.2, flip_aft=True, scale=1.25)
    for sx in (-1, 1):
        for k in range(4):
            y = 163.5 + k * 0.9
            can = [(sx * 3.6, y), (sx * 7.0, y - 1.4), (sx * 7.0, y - 0.8), (sx * 3.6, y + 0.6)]
            m.add('launcher', can if sx > 0 else list(reversed(can)))
    m.add('accent', m.box(0, 171.2, 7.0, 0.8))
    return m.done()


def frigate():
    """Constellation-class frigate: 151.2 m long, 19.8 m beam."""
    m = Ship(151.2, 9.9, 1.38, margin=0.9)
    deck_right = [(0, 1.6), (1.4, 5), (3.0, 10), (4.8, 17), (6.4, 25), (7.8, 34), (8.8, 44), (9.3, 55), (9.5, 68),
                  (9.5, 120), (9.3, 138), (9.0, 150.4), (0, 150.4)]
    hull = sym([(0, 0), (1.2, 3), (2.5, 7), (4.2, 13), (6.0, 21), (7.6, 30), (8.8, 40), (9.6, 52), (9.9, 66),
                (9.9, 120), (9.7, 138), (9.4, 151.2), (0, 151.2)])
    m.add('hullShadow', shift(hull, 0.8, 1.8), tone=0.45, blur=2.6)
    m.add('hull', hull)
    m.add('deck', sym(deck_right))
    m.add('glow', [(-1.2, 4), (-6, 22), (-8.8, 45), (-8.8, 146), (-4, 146), (-3, 40)], tone=0.14, blur=6)
    lifelines(m, deck_right[2:-1])
    m.spar([(0, 1.2), (0, 3.4)], 0.25, 3)
    anchors(m, 9.0, 15.5, 3.4)
    bollards(m, (96, 118), 7.2)
    # Mk 110 57 mm gun in its faceted stealth shield
    cupola = [(0, -2.6), (1.5, -1.2), (1.9, 1.2), (1.5, 2.6), (-1.5, 2.6), (-1.9, 1.2), (-1.5, -1.2)]
    gun = [(px / m.w * 1.3, 23.0 + py) for px, py in cupola]
    barrel = [(-0.12 / m.w, 23.0), (0.12 / m.w, 23.0), (0.09 / m.w, 16.6), (-0.09 / m.w, 16.6)]
    m.add('castShadow', shift(barrel, 0.25, 0.5), tone=0.3, blur=0.8)
    m.add('barrel', barrel)
    m.add('castShadow', shift(gun, 0.6, 0.9), tone=0.4, blur=1.0)
    m.add('turret', gun)
    m.add('turretHi', [(-1.0 / m.w, 21.6), (-0.2 / m.w, 20.7)], closed=False)
    m.add('deckPlate', m.box(0, 31.8, 10.4, 6.0))
    vls(m, 0, 29.0, 8, 4)
    # Superstructure: bridge forward, then the integrated mast with three SPY-6 faces
    house = [(-4.4, 38.0), (4.4, 38.0), (8.0, 44.0), (8.0, 78.0), (-8.0, 78.0), (-8.0, 44.0)]
    top = m.block(house, 7, slope=1.6)
    m.on(top)
    bridge = [(-3.8, 40.0), (3.8, 40.0), (6.4, 44.6), (6.4, 50.5), (-6.4, 50.5), (-6.4, 44.6)]
    tb = m.block(bridge, 4, roof='roof2', slope=0.8)
    m.add('window', [(-3.7, 40.1), (3.7, 40.1), (4.5, 41.4), (-4.5, 41.4)])
    m.add('glint', [(-3.2, 40.5), (-0.8, 40.5)], closed=False)
    m.on(top)
    mast = [(-4.6, 52.0), (4.6, 52.0), (6.0, 55.0), (6.0, 66.0), (-6.0, 66.0), (-6.0, 55.0)]
    tm = m.block(mast, 14, slope=2.0)
    array_face(m, (-4.6, 52.0), (4.6, 52.0), 2.0)
    array_face(m, (6.0, 56.0), (6.0, 65.0), 2.0)
    array_face(m, (-6.0, 65.0), (-6.0, 56.0), 2.0)
    m.on(tm)
    m.spar([(0, 57.0), (0, 63.5)], 0.6, 28)
    m.spar([(-3.6, 61.0), (3.6, 61.0)], 0.3, 30)
    m.add('dome', m.circle(-1.9, 58.0, 1.0))
    m.add('dome', m.circle(1.9, 58.0, 1.0))
    m.add('flag', [(0.3, 63.0), (2.4, 63.6), (2.4, 65.0), (0.3, 64.4)])
    m.on(top)
    rafts(m, 6.2, 68.0, 5, step=1.6)
    rafts(m, -6.2, 68.0, 5, step=1.6)
    decoys(m, 4.4, 74.5)
    decoys(m, -4.4, 74.5)
    m.ground()
    # One big funnel, boats in their bays, NSM launchers crossing amidships
    funnel = [(-4.0, 80.5), (4.0, 80.5), (5.0, 83.0), (5.0, 92.0), (-5.0, 92.0), (-5.0, 83.0)]
    tf = m.block(funnel, 10, slope=1.1)
    m.on(tf)
    m.add('grille', m.box(0, 86.5, 5.2, 7.2))
    m.add('dark', m.oval(-1.4, 85.0, 1.0, 2.1))
    m.add('dark', m.oval(1.4, 85.0, 1.0, 2.1))
    m.ground()
    rhib(m, 7.8, 84.0, length=7.6, width=2.8)
    rhib(m, -7.8, 84.0, length=7.6, width=2.8)
    for k in range(4):
        y = 95.0 + k * 1.0
        m.add('launcher', [(-6.0, y + 1.6), (-0.4, y - 0.5), (-0.4, y + 0.2), (-6.0, y + 2.3)])
        m.add('launcher', [(0.4, y - 0.5), (6.0, y + 1.6), (6.0, y + 2.3), (0.4, y + 0.2)])
    # Hangar with RAM on its roof, then the long flight deck
    hangar = [(-8.4, 101.5), (8.4, 101.5), (8.4, 118.5), (-8.4, 118.5)]
    th = m.block(hangar, 7, roof='roof2', slope=0.9)
    m.on(th)
    ram(m, 0, 106.0)
    m.add('panel', [(-7.2, 112.0), (7.2, 112.0)], closed=False)
    m.add('dark', m.box(0, 117.0, 7.0, 0.8))
    m.ground()
    m.add('flightDeck', [(-8.8, 119.2), (8.8, 119.2), (8.6, 149.6), (-8.6, 149.6)])
    helo_deck(m, 0, 132.0, 5.0, 29.0)
    m.pair('lifeline', [(8.6, 119.4), (8.4, 149.4)], closed=False)
    m.add('accent', m.box(0, 148.8, 9.0, 0.9))
    return m.done()


def battleship():
    """Trump-class guided-missile battleship (BBG-1 Defiant), as rendered: about 268 m long
    and 35 m in beam. Twelve hypersonic CPS cells in the bow, a railgun flanked by two
    5-inch guns, 128 Mk 41 cells in two banks, a SPY-6 integrated mast with lasers, RAM
    launchers amidships, and a hangar and flight deck for V-22s aft."""
    m = Ship(268.0, 17.5, 1.95, margin=1.0)
    m.craft_scale = 1.2
    deck_right = [(0, 2.5), (2.2, 8), (5.0, 18), (8.2, 32), (11.2, 48), (13.6, 64), (15.4, 82), (16.4, 100), (16.7, 120),
                  (16.7, 200), (16.4, 230), (15.9, 250), (15.2, 267.0), (0, 267.0)]
    hull = sym([(0, 0), (2.0, 5), (4.6, 14), (7.8, 28), (10.9, 44), (13.5, 60), (15.5, 78), (16.8, 96), (17.5, 116),
                (17.5, 200), (17.2, 230), (16.7, 250), (16.0, 268.0), (0, 268.0)])
    m.add('hullShadow', shift(hull, 1.0, 2.2), tone=0.45, blur=3)
    m.add('hull', hull)
    m.add('deck', sym(deck_right))
    m.add('glow', [(-2, 6), (-9, 34), (-15.5, 90), (-15.5, 262), (-8, 262), (-5, 80)], tone=0.14, blur=7)
    lifelines(m, deck_right[2:-1])
    m.spar([(0, 1.8), (0, 5.0)], 0.3, 4)
    anchors(m, 13.0, 23.0, 5.2)
    bollards(m, (128, 200), 12.0)
    # Twelve large CPS hypersonic cells in the bow
    m.add('deckPlate', m.box(0, 36.0, 12.0, 15.4))
    m.multi('cps', [m.box(dx, 30.0 + r * 3.6, 3.0, 3.0) for dx in (-3.6 / m.w, 0, 3.6 / m.w) for r in range(4)])
    m.multi('dark', [m.circle(dx, 30.0 + r * 3.6, 0.9, 12) for dx in (-3.6 / m.w, 0, 3.6 / m.w) for r in range(4)])
    # The railgun: a big faceted turret with a long twin-rail barrel, flanked by two Mk 45s
    for dx in (-0.55, 0.55):
        rail = [(dx / m.w - 0.2 / m.w, 56.0), (dx / m.w + 0.2 / m.w, 56.0), (dx / m.w + 0.2 / m.w, 34.0), (dx / m.w - 0.2 / m.w, 34.0)]
        m.add('castShadow', shift(rail, 0.6, 1.4), tone=0.35, blur=1.0)
        m.add('barrel', rail)
    m.add('barrel', m.box(0, 34.6, 2.4, 1.4))
    m.add('barrel', m.box(0, 45.0, 2.0, 0.8))
    rg = [(px / m.w * 1.55, 61.0 + py) for px, py in [(0, -7.4), (2.4, -6.6), (4.8, -3.0), (5.2, 2.0), (4.6, 7.0), (-4.6, 7.0), (-5.2, 2.0), (-4.8, -3.0), (-2.4, -6.6)]]
    m.add('castShadow', shift(rg, 1.6, 2.6), tone=0.5, blur=1.6)
    m.add('turret', rg)
    m.add('turretHi', [(-4.4 / m.w * 1.55, 58.0), (-2.2 / m.w * 1.55, 54.6), (0, 53.8)], closed=False)
    m.add('panel', [(-4.8 / m.w * 1.55, 63.0), (4.8 / m.w * 1.55, 63.0)], closed=False)
    m.add('panel', [(0, 54.0), (0, 63.0)], closed=False)
    m.add('dark', m.box(0, 66.6, 3.0, 0.8))
    mk45(m, 10.6, 66.0, scale=1.45)
    mk45(m, -10.6, 66.0, scale=1.45)
    # Forward Mk 41 bank: 64 cells
    m.add('deckPlate', m.box(0, 79.5, 13.2, 11.6))
    vls(m, 0, 74.2, 12, 10, cell=0.86, gap=0.2)
    # Superstructure: bridge, the integrated mast with four SPY-6 faces, lasers on the corners
    house = [(-8.0, 88.0), (8.0, 88.0), (13.0, 96.0), (13.0, 150.0), (-13.0, 150.0), (-13.0, 96.0)]
    top = m.block(house, 9, slope=2.0)
    m.on(top)
    bridge = [(-7.0, 90.5), (7.0, 90.5), (10.6, 96.5), (10.6, 104.0), (-10.6, 104.0), (-10.6, 96.5)]
    tb = m.block(bridge, 5, roof='roof2', slope=1.0)
    m.add('window', [(-6.9, 90.6), (6.9, 90.6), (8.0, 92.2), (-8.0, 92.2)])
    m.add('glint', [(-6.0, 91.1), (-1.6, 91.1)], closed=False)
    m.on(top)
    for sx in (-1, 1):
        lz = sx * 9.4
        m.add('castShadow', shift(m.circle(lz, 100.0, 1.8), 1.0, 1.4), tone=0.4, blur=1.0)
        m.add('turret', m.circle(lz, 100.0, 1.8))
        m.add('lens', m.circle(lz, 99.4, 0.8))
    mast = [(-6.6, 106.0), (6.6, 106.0), (9.0, 109.0), (9.0, 124.0), (6.6, 127.0), (-6.6, 127.0), (-9.0, 124.0), (-9.0, 109.0)]
    tm = m.block(mast, 22, slope=2.6)
    array_face(m, (-6.6, 106.0), (6.6, 106.0), 2.6)
    array_face(m, (9.0, 109.0), (9.0, 124.0), 2.6)
    array_face(m, (6.6, 127.0), (-6.6, 127.0), 2.6)
    array_face(m, (-9.0, 124.0), (-9.0, 109.0), 2.6)
    m.on(tm)
    m.spar([(0, 110.5), (0, 122.5)], 0.8, 34)
    m.spar([(-5.0, 116.0), (5.0, 116.0)], 0.35, 36)
    m.add('dome', m.circle(-2.6, 112.0, 1.3))
    m.add('dome', m.circle(2.6, 112.0, 1.3))
    m.add('flag', [(0.35, 121.6), (3.0, 122.3), (3.0, 124.0), (0.35, 123.3)])
    m.on(top)
    # Twin uptakes in the after part of the superstructure
    for sx in (-1, 1):
        up = [(sx * 2.0, 131.0), (sx * 8.0, 131.0), (sx * 8.4, 133.0), (sx * 8.4, 144.0), (sx * 2.0, 144.0)]
        if sx < 0:
            up = list(reversed(up))
        tu = m.block(up, 6, slope=0.9)
        m.on(tu)
        m.add('grille', m.box(sx * 5.2, 137.6, 5.6, 9.0))
        m.add('dark', m.oval(sx * 5.2, 135.4, 1.3, 1.6))
        m.add('dark', m.oval(sx * 5.2, 139.8, 1.3, 1.6))
        m.on(top)
    ciws(m, 10.6, 146.0, 1.2)
    ciws(m, -10.6, 146.0, 1.2)
    rafts(m, 11.0, 106.0, 8, step=1.8)
    rafts(m, -11.0, 106.0, 8, step=1.8)
    m.ground()
    # Amidships: the second Mk 41 bank between RAM launchers, boats outboard
    m.add('deckPlate', m.box(0, 160.0, 13.2, 11.6))
    vls(m, 0, 154.7, 12, 10, cell=0.86, gap=0.2)
    ram(m, 11.4, 158.0)
    ram(m, -11.4, 158.0)
    rhib(m, 14.4, 168.0, length=9.0, width=3.0)
    rhib(m, -14.4, 168.0, length=9.0, width=3.0)
    mk38(m, 11.0, 172.0)
    mk38(m, -11.0, 172.0)
    # Hangar for V-22s, then the flight deck down on the stern
    hangar = [(-13.6, 176.0), (13.6, 176.0), (13.6, 206.0), (-13.6, 206.0)]
    th = m.block(hangar, 9, roof='roof2', slope=1.2)
    m.on(th)
    m.add('panel', [(0, 177.0), (0, 205.0)], closed=False)
    m.add('panel', [(-12.4, 191.0), (12.4, 191.0)], closed=False)
    m.add('dark', m.box(-6.0, 204.8, 10.0, 1.0))
    m.add('dark', m.box(6.0, 204.8, 10.0, 1.0))
    ciws(m, 0, 182.0, 1.2)
    for sx in (-1, 1):
        m.add('grille', m.box(sx * 8.0, 186.0, 4.0, 6.0))
        m.add('launcher', m.box(sx * 9.6, 198.0, 2.0, 2.6))
        decoys(m, sx * 4.0, 198.0)
        whip(m, sx * 12.0, 180.0, sx * 15.0, 186.0)
    m.ground()
    m.add('flightDeck', [(-15.8, 207.0), (15.8, 207.0), (15.4, 265.5), (-15.4, 265.5)])
    helo_deck(m, 0, 226.0, 7.2, 34.0)
    m.add('mark', m.circle(0, 250.0, 6.0, 32), w=0.4)
    m.add('mark', [(0, 244.5), (0, 264.0)], closed=False, w=0.35, dash='3 2')
    m.pair('lifeline', [(15.6, 207.2), (15.2, 265.3)], closed=False)
    osprey(m, 0, 250.0, 0)
    m.add('accent', m.box(0, 264.6, 14.0, 1.0))
    return m.done()


def carrier():
    """Gerald R. Ford-class carrier: 333 m long, 78 m across the flight deck. Island well
    aft to starboard, 9-degree angled deck, two bow and two waist catapults, three
    arresting wires, two deck-edge elevators forward of the island and one to port aft."""
    m = Ship(333.0, 39.0, 1.18, view_h=440.0, margin=1.4)
    m.craft_scale = 1.1
    deck = [(-2, 0.0), (6, 2), (12, 7), (16.5, 16), (19.5, 28), (22, 48), (24.5, 70), (27.5, 90), (30.0, 106),
            (32.0, 112), (32.0, 222), (34.0, 224), (34.0, 286), (32.0, 290), (31.0, 312), (27.0, 326), (16.0, 331.5), (-6.0, 332.5),
            (-16.0, 330.5), (-24.0, 320), (-30.0, 296), (-34.0, 262), (-37.0, 210), (-38.5, 150), (-38.5, 124), (-33.0, 118),
            (-22.0, 110), (-18.5, 90), (-16.0, 60), (-13.5, 30), (-9.5, 11)]
    m.add('hullShadow', shift(deck, 1.4, 3.0), tone=0.5, blur=3.4)
    hull = [(0, -1.0), (8, 6), (14, 20), (17, 40), (19, 80), (20, 300), (16, 326), (-16, 326), (-20, 300), (-19, 80), (-17, 40), (-14, 20), (-8, 6)]
    m.add('hull', hull)
    # Sponsons with RAM, ESSM and CIWS at the deck corners, under the deck edge
    for x, y, sx in ((23.0, 52.0, 1), (-15.2, 48.0, -1), (32.6, 302.0, 1), (-28.0, 306.0, -1)):
        spon = [(x, y - 5), (x + sx * 4.4, y - 3), (x + sx * 4.4, y + 4), (x, y + 6)]
        m.add('castShadow', shift(spon, 1.2, 2.0), tone=0.4, blur=1.0)
        m.add('side', spon if sx > 0 else list(reversed(spon)))
        if y < 100:
            ram(m, x + sx * 2.2, y)
        else:
            ciws(m, x + sx * 2.2, y + 1, 1.4)
    m.add('hull', deck, )
    m.layers[-1]['kind'] = 'catwalk'
    inner = inset_polygon(deck, 1.3, m.w)
    m.add('flightDeck', inner)
    m.add('glow', [(-12, 10), (-24, 120), (-32, 250), (-10, 320), (-4, 120)], tone=0.08, blur=10)
    # Rubber and exhaust staining along the landing area and on the bow catapults
    ax0, ay0, ax1, ay1 = 2.0, 330.0, -25.0, 124.0
    L = math.hypot((ax1 - ax0) * m.w, ay1 - ay0)
    ux, uy = (ax1 - ax0) * m.w / L, (ay1 - ay0) / L
    nx, ny = -uy, ux

    def along(t, off):
        return (ax0 + (ux * L * t + nx * off) / m.w, ay0 + uy * L * t + ny * off)
    m.add('dim', [along(0.05, -6), along(0.45, -6), along(0.45, 6), along(0.05, 6)], tone=0.16, blur=5)
    # Landing area: edge lines, dashed centreline, wires, foul line
    m.add('mark', [along(0.02, -12.5), along(1.0, -12.5)], closed=False, w=0.6)
    m.add('mark', [along(0.02, 12.5), along(1.0, 12.5)], closed=False, w=0.6)
    m.add('accentLine', [along(0.0, 0), along(1.0, 0)], closed=False, w=0.6, dash='6 4')
    for t in (0.13, 0.17, 0.21):
        m.add('mark', [along(t, -11), along(t, 11)], closed=False, w=0.5)
    m.add('warn', [along(1.0, 12.5), (32.0, 140.0)], closed=False, w=0.6, dash='3 2')
    m.add('warn', [along(0.02, 12.5), along(0.0, 15.0)], closed=False, w=0.5)
    # Catapults: two on the bow, two in the waist, each with its jet blast deflector
    for x0, y0, x1, y1 in ((-4.0, 14.0, -4.0, 100.0), (11.0, 22.0, 11.0, 104.0)):
        m.add('cat', [(x0, y0), (x1, y1)], closed=False, w=0.5)
        jbd = m.box(x1, y1 + 4.0, 12.0, 2.0)
        m.add('castShadow', shift(jbd, 1.0, 2.0), tone=0.4, blur=1.0)
        m.add('jbd', jbd)
    for off, t0, t1 in ((-7.0, 0.62, 0.96), (6.0, 0.55, 0.9)):
        m.add('cat', [along(t0, off), along(t1, off)], closed=False, w=0.5)
        jx, jy = along(t0 - 0.03, off)
        jbd = m.box(jx, jy, 12.0, 2.0)
        m.add('castShadow', shift(jbd, 1.0, 2.0), tone=0.4, blur=1.0)
        m.add('jbd', jbd)
    # Deck-edge elevators
    for x, y0, y1 in ((32.0, 150.0, 172.0), (32.0, 200.0, 222.0), (-31.0, 262.0, 282.0)):
        plat = [(x, y0), (x + (6.0 if x > 0 else -6.0), y0), (x + (6.0 if x > 0 else -6.0), y1), (x, y1)]
        m.add('castShadow', shift(plat, 0.8, 1.6), tone=0.3, blur=0.9)
        m.add('elevator', plat if x > 0 else list(reversed(plat)))
    m.add('accentLine', [(16.0, 30.0), (16.0, 140.0), (24.0, 160.0), (24.0, 300.0)], closed=False, w=0.4, dash='2 3')
    m.text(3.5, 74.0, 22.0, '78')
    # The island, set well aft, with its SPY-6 faces, mast and stack
    island = [(22.0, 228.0), (30.0, 226.0), (33.5, 230.0), (33.5, 256.0), (30.0, 260.0), (22.0, 258.0)]
    ti = m.block(island, 14, slope=1.6)
    array_face(m, (22.0, 228.0), (30.0, 226.0), 1.6)
    array_face(m, (33.5, 236.0), (33.5, 250.0), 1.6)
    array_face(m, (30.0, 260.0), (22.0, 258.0), 1.6)
    m.on(ti)
    m.add('window', [(23.0, 229.0), (29.6, 227.6), (30.2, 229.2), (23.4, 230.6)])
    up = [(24.0, 233.0), (31.0, 233.0), (31.0, 244.0), (24.0, 244.0)]
    tu = m.block(up, 8, roof='roof2', slope=0.8)
    m.on(tu)
    m.spar([(27.5, 236.0), (27.5, 243.0)], 0.6, 36)
    m.spar([(24.5, 239.0), (31.0, 239.0)], 0.3, 38)
    m.add('dome', m.circle(26.0, 236.8, 1.1))
    m.add('flag', [(27.8, 242.2), (30.4, 242.8), (30.4, 244.4), (27.8, 243.8)])
    m.on(ti)
    m.add('grille', m.box(27.5, 252.0, 6.0, 6.0))
    m.add('dark', m.oval(26.4, 252.0, 1.0, 1.6))
    m.add('dark', m.oval(28.6, 252.0, 1.0, 1.6))
    m.ground()
    # The air wing on deck: Super Hornets and F-35Cs with wings folded, noses inboard and
    # tails over the edge, Hawkeyes and Seahawks aft
    for x, y in ((12.5, 22.0), (15.5, 36.0), (18.0, 50.0)):
        hornet(m, x, y, 305)
    for x, y in ((-9.5, 26.0), (-11.5, 40.0)):
        lightning(m, x, y, 55)
    for y in (120.0, 134.0, 186.0):
        hornet(m, 24.0, y, 280)
    lightning(m, 24.0, 200.0, 280)
    hawkeye(m, 22.5, 274.0, 250)
    hawkeye(m, 20.5, 296.0, 250)
    seahawk(m, 10.0, 314.0, 200)
    hornet(m, 24.0, 314.0, 250)
    m.add('accent', m.box(-2.0, 330.0, 26.0, 1.2))
    return m.done()


def amphibious():
    """America-class amphibious assault ship (LHA-6): 257.3 m long, 32.3 m beam, no well
    deck. Island to starboard amidships with two stacks, a port deck-edge elevator and a
    starboard one aft of the island, nine landing spots down the port side."""
    m = Ship(257.3, 18.0, 1.75, margin=0.8)
    m.craft_scale = 1.25
    deck = [(0, 0.5), (5, 2.5), (10, 8), (13.5, 17), (15.5, 28), (16.2, 40), (16.2, 230), (15.6, 257.0),
            (-15.6, 257.0), (-16.2, 230), (-16.2, 40), (-15.5, 28), (-13.5, 17), (-10, 8), (-5, 2.5)]
    m.add('hullShadow', shift(deck, 1.0, 2.6), tone=0.5, blur=3)
    m.add('catwalk', deck)
    inner = inset_polygon(deck, 0.9, m.w)
    m.add('flightDeck', inner)
    m.add('glow', [(-8, 10), (-15, 60), (-15, 250), (-6, 250), (-4, 60)], tone=0.08, blur=8)
    # Sponsons: RAM forward, CIWS and RAM aft
    for x, y, sx, kind in ((15.0, 34.0, 1, 'ram'), (-15.0, 238.0, -1, 'ciws'), (16.2, 246.0, 1, 'ram'), (-14.4, 30.0, -1, 'ciws')):
        spon = [(x, y - 4), (x + sx * 3.0, y - 2.5), (x + sx * 3.0, y + 3), (x, y + 4.5)]
        m.add('castShadow', shift(spon, 1.0, 1.8), tone=0.4, blur=1.0)
        m.add('side', spon if sx > 0 else list(reversed(spon)))
        if kind == 'ram':
            ram(m, x + sx * 1.5, y)
        else:
            ciws(m, x + sx * 1.5, y, 1.25)
    # Deck markings: centreline down the port side, nine landing spots, tram lines
    m.add('mark', [(-4.0, 14.0), (-4.0, 254.0)], closed=False, w=0.4)
    m.add('accentLine', [(-3.2, 18.0), (-3.2, 254.0)], closed=False, w=0.4, dash='5 4')
    for k in range(9):
        y = 34.0 + k * 24.0
        m.add('mark', m.circle(-9.0, y, 6.2, 28), w=0.35, dash='2 1.6')
        m.add('markFill', m.circle(-9.0, y, 0.7, 10))
        m.add('mark', [(-15.4, y), (-12.0, y)], closed=False, w=0.5)
    m.text(-4.0, 22.0, 15.0, '6')
    # Deck-edge elevators
    for x, y0, y1 in ((-16.0, 118.0, 136.0), (16.0, 168.0, 186.0)):
        out = 5.0 if x > 0 else -5.0
        plat = [(x, y0), (x + out, y0), (x + out, y1), (x, y1)]
        m.add('castShadow', shift(plat, 0.8, 1.6), tone=0.3, blur=0.9)
        m.add('elevator', plat if x > 0 else list(reversed(plat)))
    # The island: bridge, two stacks, masts with radars
    island = [(8.6, 92.0), (13.8, 90.0), (15.4, 94.0), (15.4, 158.0), (13.0, 161.0), (8.6, 160.0)]
    ti = m.block(island, 16, slope=1.2)
    m.on(ti)
    m.add('window', [(9.2, 92.4), (13.6, 90.8), (14.0, 92.4), (9.6, 94.0)])
    for y0 in (100.0, 138.0):
        st = m.block([(9.6, y0), (14.4, y0), (14.4, y0 + 10.0), (9.6, y0 + 10.0)], 6, roof='roof2', slope=0.5)
        m.on(st)
        m.add('dark', m.oval(12.0, y0 + 3.0, 1.2, 1.6))
        m.add('dark', m.oval(12.0, y0 + 7.0, 1.2, 1.6))
        m.on(ti)
    m.spar([(12.0, 114.0), (12.0, 132.0)], 0.6, 36)
    m.spar([(9.0, 120.0), (15.0, 120.0)], 0.35, 38)
    m.add('castShadow', shift([(9.4, 124.4), (14.6, 124.4), (14.6, 125.6), (9.4, 125.6)], 4.0, 4.6), tone=0.3, blur=1.4)
    m.add('antenna', [(9.4, 124.4), (14.6, 124.4), (14.6, 125.6), (9.4, 125.6)])
    m.add('dome', m.circle(12.0, 116.0, 1.2))
    m.add('flag', [(12.3, 130.6), (14.8, 131.2), (14.8, 132.8), (12.3, 132.2)])
    m.add('array', m.box(12.0, 151.0, 4.0, 5.0))
    m.ground()
    # The air combat element on deck: F-35Bs forward, Ospreys aft, a Seahawk
    for y in (44.0, 62.0, 80.0):
        lightning(m, 10.0, y, 300, shape=F35B)
    for y in (196.0, 216.0, 236.0):
        osprey(m, 8.8, y, 300)
    seahawk(m, -9.0, 250.0, 180)
    m.add('accent', m.box(-3.0, 255.6, 12.0, 1.0))
    return m.done()


def submarine():
    """Virginia-class attack submarine: 114.9 m long, 10.4 m beam. Two large Virginia
    payload tubes ahead of the sail, a clean sail with its masts, horizontal stern planes
    with end plates, a pumpjet."""
    m = Ship(114.9, 5.2, 2.15, view_h=300.0, margin=2.6)
    right = [(0, 0), (1.6, 0.6), (2.9, 2.0), (3.9, 4.0), (4.6, 6.6), (5.0, 9.6), (5.2, 13), (5.2, 72), (5.0, 80), (4.5, 88),
             (3.7, 96), (2.8, 103), (1.9, 108), (1.2, 111), (0, 111.5)]
    hull = sym(right)
    m.add('hullShadow', shift(hull, 0.5, 1.6), tone=0.35, blur=2.8)
    # Stern planes with end plates, and the rudder seen edge-on
    for sx in (-1, 1):
        plane = [(sx * 1.6, 99.8), (sx * 5.6, 101.6), (sx * 5.6, 104.4), (sx * 1.4, 104.9)]
        m.add('castShadow', shift(plane, 0.4, 1.0), tone=0.3, blur=0.8)
        m.add('subPlane', plane if sx > 0 else list(reversed(plane)))
        m.add('subPlane', [(sx * 5.3, 100.9), (sx * 6.0, 100.9), (sx * 6.0, 105.1), (sx * 5.3, 105.1)])
    m.add('subHull', hull)
    m.add('glow', [(-2.6, 4), (-1.2, 2), (-1.4, 90), (-2.4, 90)], tone=0.32, blur=3)
    m.add('dim', [(3.0, 8), (5.2, 13), (5.2, 80), (3.0, 92)], tone=0.25, blur=3)
    m.multi('tile', [[(-5.0, y), (5.0, y)] for y in range(16, 98, 3)], closed=False)
    m.add('tileSeam', [(0, 2.0), (0, 108.0)], closed=False)
    # Virginia payload tubes and the hatches along the casing
    for y in (11.5, 18.0):
        m.add('hatch', m.circle(0, y, 2.4))
        m.add('panel', m.circle(0, y, 1.6, 18))
    m.multi('hatch', [m.box(0, 52.0, 1.4, 2.4), m.box(0, 66.0, 1.4, 2.4), m.box(0, 84.0, 1.2, 2.0)])
    # The sail, with its base fillet, masts and the fleet's colours
    sail_r = [(0, 24.0), (1.2, 24.6), (1.75, 26.5), (1.85, 30), (1.8, 34.0), (1.5, 36.0), (0.8, 37.0), (0, 37.2)]
    sail = sym(sail_r)
    fillet = sym([(0, 22.0), (2.1, 24.0), (2.6, 28), (2.5, 35), (1.6, 38.5), (0, 39.2)])
    m.add('castShadow', shift(sail, 2.4 / m.w, 3.0), tone=0.45, blur=1.3)
    m.add('subFillet', fillet)
    m.add('subSail', sail)
    m.add('glow', [(-1.2, 25.0), (-0.3, 25.0), (-0.4, 36.0), (-1.2, 35.0)], tone=0.3, blur=1.2)
    for y, r in ((27.0, 0.42), (29.4, 0.5), (31.8, 0.36), (33.8, 0.42)):
        m.add('mast', m.circle(0, y, r, 10))
    m.add('flag', [(0.2, 35.0), (1.4, 35.3), (1.4, 36.2), (0.2, 35.9)])
    m.add('accent', m.box(0, 92.0, 4.4, 0.9))
    # Pumpjet propulsor
    m.add('rubber', [(-1.4, 110.0), (1.4, 110.0), (1.3, 114.6), (-1.3, 114.6)])
    m.add('panel', [(-1.2, 112.2), (1.2, 112.2)], closed=False)
    return m.done()


def swcc():
    """SOC-R special operations craft (riverine): an 11 m open boat with a crew of four,
    a minigun forward, machine guns either beam and a .50 aft, twin waterjets."""
    m = Ship(13.2, 1.45, 1.3, view_h=140.0, pad=3.0, margin=1.3)
    hull_r = [(0, 0.0), (0.45, 0.4), (0.9, 1.4), (1.25, 2.8), (1.42, 4.4), (1.45, 6), (1.45, 10.8), (0, 10.8)]
    hull = sym(hull_r)
    # Twin waterjet wakes spreading behind
    for sx in (-1, 1):
        m.add('foam', [(sx * 0.4, 10.7), (sx * 1.0, 10.7), (sx * 1.2, 12.2), (sx * 0.9, 13.2), (sx * 0.3, 13.2), (sx * 0.2, 12.0)], tone=0.75, blur=1.4)
        m.add('foam', [(sx * 1.35, 9.0), (sx * 1.55, 9.0), (sx * 2.6, 13.2), (sx * 2.2, 13.2)], tone=0.45, blur=1.0)
    m.add('hullShadow', shift(hull, 0.15, 0.4), tone=0.45, blur=1.8)
    m.add('hull', hull)
    m.add('deck', sym([(0, 0.6), (0.7, 1.6), (1.1, 3.0), (1.22, 4.6), (1.22, 10.5), (0, 10.5)]))
    m.add('rubberRail', hull, )
    # Bow minigun on its tub
    m.add('turret', m.circle(0, 2.6, 0.48))
    m.add('barrel', [(-0.06, 2.4), (0.06, 2.4), (0.06, 0.8), (-0.06, 0.8)])
    # Coxswain console with windscreen
    cons = [(-0.75, 5.0), (0.75, 5.0), (0.8, 6.3), (-0.8, 6.3)]
    tc = m.block(cons, 1.2, roof='roof', slope=0.12)
    m.add('window', [(-0.72, 5.05), (0.72, 5.05), (0.66, 5.35), (-0.66, 5.35)])
    m.ground()
    # Beam machine guns and the aft .50
    for sx in (-1, 1):
        m.add('barrel', [(sx * 0.9, 4.2), (sx * 1.9, 3.5), (sx * 1.95, 3.62), (sx * 0.95, 4.36)])
        m.add('fitting', m.circle(sx * 0.95, 4.3, 0.18, 8))
    m.add('barrel', [(-0.07, 9.4), (0.07, 9.4), (0.07, 11.6), (-0.07, 11.6)])
    m.add('turret', m.circle(0, 9.2, 0.4))
    # The crew: helmets and shoulders at their stations
    for x, y in ((0, 3.4), (-0.75, 4.6), (0.75, 4.6), (0, 6.9), (0, 8.5)):
        m.add('castShadow', shift(m.circle(x, y, 0.36), 0.12, 0.2), tone=0.4, blur=0.6)
        m.add('crewBody', m.oval(x, y + 0.05, 0.42, 0.26))
        m.add('crew', m.circle(x, y, 0.25, 14))
    # Twin waterjet nozzles and the fleet stripe
    m.add('rubber', [(-0.85, 10.6), (-0.35, 10.6), (-0.35, 11.2), (-0.85, 11.2)])
    m.add('rubber', [(0.35, 10.6), (0.85, 10.6), (0.85, 11.2), (0.35, 11.2)])
    m.add('accent', m.box(0, 10.0, 1.6, 0.25))
    return m.done()



def main():
    data = {name: build() for name, build in (('destroyer', destroyer), ('cruiser', cruiser), ('frigate', frigate), ('battleship', battleship),
                                             ('carrier', carrier), ('amphibious', amphibious), ('submarine', submarine), ('swcc', swcc))}
    (ROOT / 'ship_models.json').write_text(json.dumps(data, indent=0) + '\n')
    print('wrote', ', '.join(data))


if __name__ == '__main__':
    main()
