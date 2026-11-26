#!/usr/bin/env python3
"""
Layered top-view models of the jets, built from published dimensions.

    python3 tools/aircraft_planforms.py

Writes the F/A-18E Super Hornet ("plane"), F-35C Lightning II ("f35"),
F-22 Raptor ("f22"), B-2 Spirit ("stealth_bomber"), MH-60R Seahawk
("helicopter") and MQ-9 ("drone") into tools/aircraft_outlines.json.

Each aircraft is laid out in metres (x across from the centreline, y back
from the nose) with its real length and span, and is described as a stack of
layers drawn in order: stores under the wing, wings and stabilators, the
fuselage, raised bulges and spines, flat stealth facets, shadows, canted tails,
canopy and markings. tools/build_unit_icons.mjs paints each layer kind in the
fleet's colours. Light comes from the upper left, so facets that slope to the
left are lit and those sloping right fall into shade.
"""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VIEW = 240.0
PAD = 5.0


def ogive(y0, y1, w0, w1, steps=10, power=0.55):
    """Nose curve: half-width growing from w0 at y0 to w1 at y1."""
    return [(w0 + (w1 - w0) * (i / steps) ** power, y0 + (y1 - y0) * i / steps) for i in range(steps + 1)]


def ellipse(cx, cy, rx, ry, steps=24):
    return [(cx + rx * math.cos(2 * math.pi * i / steps), cy + ry * math.sin(2 * math.pi * i / steps)) for i in range(steps)]


def teardrop(y0, y1, half, peak=0.42, steps=24, front=0.9):
    """Canopy bubble: pointed at the front, widest at `peak`, rounded behind."""
    right = []
    for i in range(steps + 1):
        t = i / steps
        s = (t / peak) * 0.5 if t < peak else 0.5 + (t - peak) / (1 - peak) * 0.5
        w = half * math.sin(math.pi * s) ** (front if t < peak else 0.6)
        right.append((w, y0 + (y1 - y0) * t))
    left = [(-x, y) for x, y in reversed(right[1:-1])]
    return right + left


def rrect(x0, y0, x1, y1, r, steps=5):
    pts = []
    for cx, cy, a0 in ((x1 - r, y0 + r, -90), (x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180)):
        pts += [(cx + r * math.cos(math.radians(a0 + 90 * i / steps)), cy + r * math.sin(math.radians(a0 + 90 * i / steps)))
                for i in range(steps + 1)]
    return pts


def shift(points, dx, dy):
    return [(x + dx, y + dy) for x, y in points]


def flip(points):
    return [(-x, y) for x, y in points]


class Model:
    def __init__(self, length, span):
        self.scale = (VIEW - PAD * 2) / max(length, span)
        self.width = round(span * self.scale + PAD * 2, 1)
        self.height = round(length * self.scale + PAD * 2, 1)
        self.cx = self.width / 2
        self.layers = []
        self.keyline = 2.6

    def pt(self, x, y):
        return (round(self.cx + x * self.scale, 1), round(PAD + y * self.scale, 1))

    def path(self, points, closed=True):
        d = 'M' + ' L'.join(f'{x},{y}' for x, y in (self.pt(*p) for p in points))
        return d + (' Z' if closed else '')

    def add(self, kind, points, closed=True, **extra):
        self.layers.append({'kind': kind, 'd': self.path(points, closed), **extra})

    def pair(self, kind, right, closed=True, tone=None, right_tone=None, **extra):
        """A right-side shape and its mirror. Tones: left (lit) and right (shaded)."""
        left_extra = dict(extra)
        right_extra = dict(extra)
        if tone is not None:
            left_extra['tone'] = tone
            right_extra['tone'] = right_tone if right_tone is not None else tone
        self.add(kind, flip(right), closed, side='L', **left_extra)
        self.add(kind, right, closed, side='R', **right_extra)

    def centre(self, kind, right, **extra):
        """A symmetric shape from its right half (nose to tail on the centreline)."""
        self.add(kind, right + flip(list(reversed(right[1:-1]))), **extra)

    def shadowed_tails(self, tail, dx, dy, stripe=None, edge=None):
        """Canted fins: cast shadow, outer edge, lit or shaded inner face, squadron stripe."""
        self.pair('shadow', shift(tail, dx, dy))
        if edge:
            self.pair('tailEdge', edge)
        self.pair('tail', tail)
        if stripe:
            self.pair('stripe', stripe, closed=False)

    def roundels(self, x, y, r):
        for sx in (-x, x):
            px, py = self.pt(sx, y)
            self.layers.append({'kind': 'roundel', 'x': px, 'y': py, 'r': round(r * self.scale, 1)})

    def done(self):
        return {'width': self.width, 'height': self.height, 'keyline': self.keyline, 'layers': self.layers}


def missile(m, x, y0, y1, r=0.2):
    """AIM-9X from above: body, seeker head and fins."""
    m.add('missile', rrect(x - r, y0, x + r, y1, r))
    m.add('missileFin', [(x - r * 2.4, y1 - 0.55), (x, y1 - 0.95), (x + r * 2.4, y1 - 0.55), (x + r * 2.4, y1 - 0.25), (x - r * 2.4, y1 - 0.25)])
    m.add('missileFin', [(x - r * 1.8, y0 + 0.75), (x, y0 + 0.45), (x + r * 1.8, y0 + 0.75), (x + r * 1.8, y0 + 0.95), (x - r * 1.8, y0 + 0.95)])
    m.add('seeker', ellipse(x, y0 + r * 0.9, r * 0.7, r * 0.8, 10))


def super_hornet():
    """F/A-18E/F Super Hornet: 18.31 m long, 13.62 m span over the wingtip missiles."""
    m = Model(18.31, 13.62)
    # Stores under the wing; only their noses show ahead of the leading edge.
    for sx in (-1, 1):
        m.add('store', rrect(sx * 3.15 - 0.36, 6.7, sx * 3.15 + 0.36, 11.0, 0.36))
        m.add('missile', rrect(sx * 5.0 - 0.17, 7.4, sx * 5.0 + 0.17, 10.6, 0.17))
    # Stabilators: big swept slabs
    m.pair('wing', [(1.2, 14.0), (3.45, 16.05), (3.45, 16.95), (2.6, 17.05), (1.2, 17.35)])
    # Wing and leading-edge extension as one plate: the LEX sweeps from the
    # windscreen to the wing root; the wing has the dogtooth snag at 60 % span.
    wing = ([(0.4, 3.9), (0.66, 3.9)] + [(0.66 + 1.95 * t ** 1.9, 3.9 + 4.45 * t) for t in (0.2, 0.4, 0.6, 0.8, 1.0)]
            + [(4.3, 8.95), (4.3, 8.72), (6.15, 9.45), (6.15, 11.5), (4.2, 11.95), (2.1, 12.55), (0.4, 12.6)])
    m.pair('wing', wing)
    # Fuselage: rounded radome, cockpit, then the broad twin-engine body
    body = (ogive(0.0, 3.4, 0.0, 0.68, power=0.45) + [(0.7, 4.4), (0.72, 5.8), (0.85, 7.0), (1.25, 7.9), (1.42, 8.9),
                                         (1.44, 16.5), (1.3, 17.45), (0.0, 17.45)])
    m.centre('body', body)
    # Twin engine nacelles bulging along the back, with the valley between them
    m.pair('tube', rrect(0.08, 8.2, 1.36, 17.6, 0.6))
    m.add('shade', [(-0.12, 10.5), (0.12, 10.5), (0.1, 17.5), (-0.1, 17.5)], tone=0.35)
    # Dorsal spine behind the cockpit
    m.add('tube', rrect(-0.5, 5.4, 0.5, 11.6, 0.5))
    # LEX spoilers and the LEX fence
    m.pair('line', [(1.05, 6.0), (1.45, 6.0), (1.75, 7.2), (1.3, 7.2)])
    m.pair('line', [(2.4, 8.4), (1.42, 10.4)], closed=False)
    # Panel lines: flaps, aileron, wing fold, stabilator hinge, radome
    m.pair('line', [(1.5, 11.75), (4.2, 11.4)], closed=False)
    m.pair('line', [(4.3, 11.3), (6.0, 10.9)], closed=False)
    m.pair('line', [(4.3, 9.0), (4.3, 11.9)], closed=False)
    m.pair('line', [(1.5, 15.4), (3.3, 16.6)], closed=False)
    m.add('line', [(-0.58, 2.3), (0, 2.38), (0.58, 2.3)], closed=False)
    # Leading-edge highlights
    m.pair('edgeHi', [(4.3, 8.72), (6.15, 9.45)], closed=False)
    m.pair('edgeHi', [(2.61, 8.35), (4.3, 8.95)], closed=False)
    m.pair('edgeHi', [(1.2, 14.0), (3.45, 16.05)], closed=False)
    # Engine nozzles with their petals
    for sx in (-0.7, 0.7):
        m.add('nozzle', [(sx - 0.55, 17.35), (sx + 0.55, 17.35), (sx + 0.48, 18.31), (sx - 0.48, 18.31)])
        m.add('dark', ellipse(sx, 18.12, 0.36, 0.17, 12))
        m.add('line', [(sx - 0.2, 17.5), (sx - 0.17, 18.1)], closed=False)
        m.add('line', [(sx + 0.2, 17.5), (sx + 0.17, 18.1)], closed=False)
    # Wingtip AIM-9Xs
    missile(m, 6.38, 8.85, 11.95)
    missile(m, -6.38, 8.85, 11.95)
    # Twin tails canted out 20 degrees, standing on the nacelles
    tail = [(1.05, 10.6), (1.3, 10.55), (2.55, 13.45), (2.68, 15.2), (1.3, 14.95)]
    m.shadowed_tails(tail, 0.5, 0.45, stripe=[(1.4, 11.6), (2.35, 14.0)],
                     edge=[(1.3, 10.55), (1.48, 10.6), (2.78, 13.5), (2.88, 15.25), (2.68, 15.2), (2.55, 13.45)])
    # Two-seat bubble canopy
    m.add('glass', teardrop(2.7, 6.2, 0.6, peak=0.5, front=0.5))
    m.add('frame', [(-0.38, 3.35), (0, 3.15), (0.38, 3.35)], closed=False)
    m.add('frame', [(-0.6, 4.5), (0.6, 4.5)], closed=False)
    m.add('glint', [(-0.3, 3.25), (-0.42, 3.9), (-0.44, 4.2)], closed=False)
    m.add('glint', [(-0.36, 4.6), (-0.42, 5.25)], closed=False)
    m.roundels(4.9, 10.4, 0.45)
    return m.done()


def lightning_c():
    """F-35C Lightning II: 15.67 m long, 13.1 m span (the carrier variant's big wing).

    The outline follows the reference 3-view: a slim chined nose flaring into
    the caret intakes, whose lips jut forward beside the cockpit and cut back in
    before the body widens into the wing; stabilators that reach behind the
    nozzle on short booms.
    """
    m = Model(15.67, 13.1)
    m.keyline = 1.7
    # Stabilators on their booms, reaching past the nozzle
    m.pair('wing', [(1.66, 13.25), (2.8, 12.99), (4.44, 13.94), (4.5, 14.82), (1.5, 15.62)])
    m.pair('ram', [(2.8, 12.99), (4.44, 13.94), (4.44, 14.14), (2.74, 13.22)])
    nose = [(0.0, 0.0), (0.12, 0.3), (0.25, 0.62), (0.41, 1.06), (0.55, 1.6), (0.65, 2.12), (0.75, 2.65), (0.82, 3.19),
            (0.9, 3.6), (0.98, 3.98), (1.05, 4.28), (1.1, 4.41)]
    intake = [(1.45, 4.04), (1.79, 4.36)]
    side = [(1.82, 4.7), (1.86, 5.2), (1.92, 5.7), (1.98, 6.19), (2.04, 6.6), (2.11, 6.99), (2.2, 7.35), (2.31, 7.62),
            (2.52, 7.72), (2.82, 7.9)]
    wing = [(6.38, 10.49), (6.54, 11.69), (2.86, 12.75), (2.72, 12.95)]
    aft = [(1.72, 13.62), (1.62, 15.6), (1.38, 15.62), (1.28, 14.38), (1.04, 14.22), (0.98, 13.3), (0.88, 13.45),
           (0.72, 13.8), (0.0, 13.8)]
    m.centre('skin', nose + intake + side + wing + aft)
    # Radar-absorbent edges along the wing leading edges and control surfaces
    m.pair('ram', [(2.82, 7.9), (6.38, 10.49), (6.4, 10.74), (2.78, 8.15)])
    m.pair('ram', [(2.86, 12.75), (6.54, 11.69), (6.5, 11.5), (2.95, 12.52)])
    # Soft volumes: nose, the hump behind the canopy, the intake bumps, the aft engine bay
    m.add('glow', ellipse(-0.2, 2.1, 0.24, 1.4), tone=0.34, blur=2.2)
    m.add('dim', ellipse(0.55, 2.8, 0.2, 1.1), tone=0.22, blur=2)
    m.pair('dim', [(0.42, 3.9), (0.78, 4.0), (1.3, 5.4), (1.45, 7.3), (1.08, 7.4), (0.72, 5.3)], tone=0.16, right_tone=0.3, blur=2.2)
    m.add('glow', ellipse(-0.45, 8.8, 0.55, 3.9), tone=0.3, blur=4.5)
    m.add('glow', ellipse(-0.14, 7.6, 0.1, 2.9), tone=0.3, blur=1.6)
    m.add('dim', ellipse(1.05, 9.0, 0.42, 3.7), tone=0.24, blur=4.5)
    m.pair('glow', ellipse(1.42, 5.05, 0.26, 0.55), tone=0.42, right_tone=0.22, blur=1.6)
    m.pair('dim', ellipse(1.62, 5.45, 0.12, 0.45), tone=0.12, right_tone=0.28, blur=1.4)
    m.add('glow', ellipse(-0.32, 12.6, 0.42, 1.0), tone=0.22, blur=2.5)
    # Sharp chines: the nose edge, the hump edge, and the body blending into the wing
    m.pair('crease', [(0.36, 0.98), (0.6, 2.12), (0.77, 3.19), (0.93, 4.0)], closed=False)
    m.pair('crease', [(0.45, 4.5), (0.9, 5.8), (1.15, 7.6), (1.15, 10.5), (0.95, 12.6), (0.82, 13.35)], closed=False)
    m.pair('crease', [(1.72, 4.48), (1.8, 5.2), (1.92, 6.19), (2.05, 6.99), (2.26, 7.7), (2.42, 8.3), (2.48, 10.0), (2.4, 11.6), (2.32, 12.7)],
           closed=False)
    # Intake mouths and auxiliary doors
    m.pair('dark', [(1.12, 4.42), (1.45, 4.1), (1.52, 4.24), (1.22, 4.52)])
    m.pair('dark', [(1.84, 6.35), (1.92, 6.3), (1.97, 6.95), (1.89, 6.98)])
    # Panel lines: flaperon, aileron, wing fold, sawtooth access panels
    m.pair('panel', [(2.9, 12.28), (4.5, 11.84)], closed=False)
    m.pair('panel', [(4.62, 11.8), (6.46, 11.28)], closed=False)
    m.pair('panel', [(4.55, 9.22), (4.55, 12.2)], closed=False)
    m.add('zig', [(-0.5, 4.78), (-0.33, 4.58), (-0.17, 4.78), (0.0, 4.58), (0.17, 4.78), (0.33, 4.58), (0.5, 4.78)], closed=False)
    m.pair('zig', [(0.3, 11.6), (0.45, 11.42), (0.6, 11.6), (0.75, 11.42), (0.9, 11.6)], closed=False)
    # Single nozzle with a serrated lip
    teeth = [(0.62 - 0.124 * i, 14.62 if i % 2 else 14.4) for i in range(11)]
    m.add('nozzle', [(-0.68, 13.7), (0.68, 13.7)] + teeth + [(-0.68, 13.7)])
    m.add('dark', ellipse(0, 14.3, 0.42, 0.12, 12))
    # Canted tails, nearly edge-on from above
    tail = [(1.88, 10.85), (2.5, 12.2), (2.62, 12.98), (2.12, 13.7)]
    m.shadowed_tails(tail, 0.32, 0.28, stripe=[(2.0, 11.4), (2.42, 12.3)])
    # Slim gold canopy with its one frame bow
    m.add('glass', teardrop(1.85, 4.42, 0.37, peak=0.45, front=0.6))
    m.add('frame', [(-0.36, 2.95), (0.0, 2.85), (0.36, 2.95)], closed=False)
    m.add('glint', [(-0.16, 2.2), (-0.26, 2.65)], closed=False)
    m.add('glint', [(-0.25, 3.2), (-0.27, 3.9)], closed=False)
    m.roundels(5.15, 10.95, 0.36)
    return m.done()


def raptor():
    """F-22 Raptor: 18.92 m long, 13.56 m span; 42-degree diamond wing, chined nose."""
    m = Model(18.92, 13.56)
    m.keyline = 1.7
    lead = math.tan(math.radians(42))
    root_le = (2.05, 7.45)
    tip_le = (6.78, root_le[1] + (6.78 - root_le[0]) * lead)
    tip_te = (6.78, tip_le[1] + 0.9)
    root_te = (2.85, tip_te[1] + (6.78 - 2.85) * math.tan(math.radians(17)))
    # Stabilators with the notched trailing edge
    stab_tip = (4.6, 14.35 + 2.3 * lead)
    m.pair('wing', [(2.15, 14.5), (2.3, 14.35), stab_tip, (4.6, stab_tip[1] + 0.93), (2.72, 17.92), (2.62, 17.7), (2.12, 17.86)])
    m.pair('ram', [(2.3, 14.35), stab_tip, (4.58, stab_tip[1] + 0.2), (2.25, 14.58)])
    nose = [(0.0, 0.0), (0.1, 0.3), (0.22, 0.7), (0.36, 1.25), (0.5, 1.85), (0.62, 2.5), (0.72, 3.15), (0.8, 3.75),
            (0.87, 4.3), (0.93, 4.8), (0.97, 5.05)]
    intake = [(2.02, 5.95), (1.95, 6.75), (1.97, 7.2)]
    wing = [root_le, tip_le, tip_te, root_te, (2.38, 14.0)]
    aft = [(2.28, 14.3), (2.25, 17.9), (2.1, 18.35), (1.55, 18.3), (1.5, 18.75), (1.32, 18.92), (0.42, 18.92),
           (0.3, 18.7), (0.12, 18.62), (0.0, 18.72)]
    m.centre('skin', nose + intake + wing + aft)
    # Two-tone grey camouflage in angular patches
    for patch in ([(-2.9, 9.4), (-4.4, 10.3), (-5.5, 11.7), (-4.3, 12.4), (-3.2, 11.4)],
                  [(3.3, 9.9), (5.5, 11.3), (5.95, 12.25), (4.7, 12.5), (3.6, 11.7)],
                  [(-1.25, 7.9), (-0.45, 9.1), (-0.65, 11.2), (-1.6, 10.5)],
                  [(0.6, 12.8), (1.65, 12.1), (1.85, 14.6), (0.95, 15.3)],
                  [(-3.0, 15.15), (-4.4, 16.3), (-4.5, 17.15), (-3.35, 17.45)],
                  [(3.1, 15.7), (4.5, 16.5), (4.25, 17.25), (3.0, 17.3)],
                  [(0.18, 2.6), (0.58, 2.05), (0.74, 3.3), (0.42, 3.85)],
                  [(-1.9, 13.2), (-1.0, 14.1), (-1.3, 16.4), (-2.1, 15.6)]):
        m.add('camo', patch)
    m.pair('ram', [root_le, tip_le, (tip_le[0] - 0.02, tip_le[1] + 0.26), (root_le[0] - 0.05, root_le[1] + 0.26)])
    m.pair('ram', [root_te, tip_te, (6.74, tip_te[1] - 0.2), (2.9, root_te[1] - 0.22)])
    # Soft volumes: nose, intake trunks, spine, twin engine humps
    m.add('glow', ellipse(-0.24, 2.6, 0.22, 1.6), tone=0.34, blur=2.2)
    m.add('dim', ellipse(0.55, 3.2, 0.2, 1.3), tone=0.22, blur=2)
    m.pair('glow', [(1.0, 5.4), (1.7, 5.95), (1.65, 8.5), (1.3, 11.5), (1.05, 9.0)], tone=0.28, right_tone=0.1, blur=2.6)
    m.pair('dim', [(1.7, 6.0), (1.95, 6.8), (2.1, 9.5), (1.8, 12.0), (1.45, 11.2), (1.7, 8.5)], tone=0.1, right_tone=0.3, blur=2.6)
    m.pair('dim', [(0.55, 6.4), (0.85, 6.6), (1.0, 9.5), (0.8, 11.0), (0.5, 9.0)], tone=0.2, right_tone=0.28, blur=2.2)
    m.add('glow', ellipse(-0.12, 8.8, 0.14, 2.6), tone=0.34, blur=1.8)
    m.pair('glow', ellipse(0.62, 15.2, 0.3, 2.8), tone=0.34, right_tone=0.18, blur=3)
    m.pair('dim', ellipse(1.15, 15.4, 0.25, 2.6), tone=0.12, right_tone=0.26, blur=3)
    m.add('dim', ellipse(0.0, 15.6, 0.12, 2.6), tone=0.3, blur=1.6)
    # Sharp chines: nose edges, intake trunk ridges, body blending into the wing
    m.pair('crease', [(0.3, 1.05), (0.6, 2.5), (0.79, 3.75), (0.95, 4.95)], closed=False)
    m.pair('crease', [(1.62, 5.7), (1.6, 8.5), (1.35, 11.6), (1.15, 13.2)], closed=False)
    m.pair('crease', [(1.9, 6.0), (1.88, 6.75), (1.95, 7.6), (2.25, 9.6), (2.3, 12.5), (2.2, 14.2), (2.15, 17.8)], closed=False)
    m.pair('dark', [(0.99, 5.1), (2.0, 5.96), (1.92, 6.16), (1.05, 5.4)])
    # Edge-aligned panel lines: leading-edge flap, flaperon, aileron, sawtooth access panels
    m.pair('panel', [(2.25, 8.0), (5.6, 11.0)], closed=False)
    m.pair('panel', [(3.0, root_te[1] - 0.72), (4.9, tip_te[1] - 0.2)], closed=False)
    m.pair('panel', [(5.0, tip_te[1] - 0.12), (6.65, tip_te[1] - 0.62)], closed=False)
    m.add('zig', [(-0.55, 6.85), (-0.37, 6.62), (-0.18, 6.85), (0.0, 6.62), (0.18, 6.85), (0.37, 6.62), (0.55, 6.85)], closed=False)
    m.pair('zig', [(0.3, 12.6), (0.48, 12.4), (0.66, 12.6), (0.84, 12.4), (1.02, 12.6)], closed=False)
    m.pair('panel', [(2.4, 15.6), (4.45, 17.25)], closed=False)
    # Flat thrust-vectoring nozzles with sawtooth flaps
    m.pair('nozzleBox', [(0.28, 18.2), (1.48, 18.2), (1.45, 18.72), (1.22, 18.92), (0.52, 18.92), (0.3, 18.72)])
    m.pair('dark', [(0.42, 18.6), (1.34, 18.6), (1.3, 18.72), (0.46, 18.72)])
    # Big canted tails out on the booms
    tail = [(2.0, 12.15), (3.32, 14.65), (3.42, 16.35), (2.12, 16.95)]
    m.shadowed_tails(tail, 0.42, 0.36, stripe=[(2.2, 12.8), (3.15, 14.7)])
    # Long frameless canopy
    m.add('glass', teardrop(2.75, 6.55, 0.5, peak=0.4, front=0.6))
    m.add('glint', [(-0.2, 3.4), (-0.34, 4.1)], closed=False)
    m.add('glint', [(-0.36, 4.6), (-0.38, 5.4)], closed=False)
    m.roundels(5.35, 12.0, 0.36)
    return m.done()


def spirit():
    """B-2 Spirit: 21.0 m long, 52.4 m span; 33-degree leading edge, double-W trailing edge."""
    m = Model(21.0, 52.4)
    lead = math.tan(math.radians(33))
    wing = [(0.0, 0.0), (0.9, 0.45), (26.2, 26.2 * lead), (26.2, 26.2 * lead + 1.5),
            (18.0, 15.4), (11.4, 20.0), (5.6, 16.9), (0.0, 21.0)]
    m.centre('wing', wing)
    # Outer wing panels a shade apart, lit on the left
    m.pair('facet', [(9.0, 0.45 + 8.1 * lead), (26.2, 26.2 * lead), (26.2, 26.2 * lead + 1.5), (18.0, 15.4), (11.4, 20.0), (10.6, 19.4)],
           tone=0.1, right_tone=-0.12)
    # Engine humps with the sawtooth intakes on top and the exhaust trenches behind
    m.pair('facet', [(2.2, 2.6), (6.2, 4.6), (9.0, 6.7), (10.0, 12.0), (8.6, 16.6), (5.6, 16.9), (2.4, 12.0)], tone=0.16, right_tone=-0.1)
    # Crew compartment hump: a ridge down the middle, lit on the left
    m.pair('facet', [(0.0, 0.3), (1.6, 1.6), (2.6, 4.8), (2.4, 9.5), (1.2, 13.0), (0.0, 13.8)], tone=0.3, right_tone=0.02)
    m.pair('dark', [(3.1, 6.5), (4.0, 5.8), (4.9, 6.5), (5.8, 5.8), (6.7, 6.5), (6.4, 7.2), (3.4, 7.2)])
    m.pair('trench', [(5.2, 13.0), (8.2, 13.0), (9.1, 15.2), (8.6, 15.5), (5.9, 15.1)])
    m.pair('line', [(25.3, 17.6), (18.4, 14.2)], closed=False)
    m.pair('line', [(17.2, 15.3), (11.8, 18.9)], closed=False)
    m.pair('line', [(10.8, 19.6), (5.9, 16.9)], closed=False)
    m.pair('edgeHi', [(0.9, 0.45), (26.2, 26.2 * lead)], closed=False)
    # Four cockpit windows
    m.pair('glass', [(0.25, 2.3), (1.25, 2.85), (1.05, 3.4), (0.25, 3.05)])
    m.pair('glass', [(1.45, 2.95), (2.1, 3.3), (1.8, 3.75), (1.25, 3.45)])
    m.roundels(16.5, 12.6, 0.9)
    return m.done()


def blade(m, cx, cy, angle, radius, chord, tip_kind='tip'):
    """One rotor blade from the hub outwards, with a swept tip and painted tip band."""
    ux, uy = math.cos(math.radians(angle)), math.sin(math.radians(angle))
    nx, ny = -uy, ux
    at = lambda r, w: (cx + ux * r + nx * w, cy + uy * r + ny * w)
    m.add('blade', [at(0.5, -chord * 0.35), at(radius - 0.5, -chord / 2), at(radius, -chord * 0.15),
                    at(radius, chord / 2), at(0.5, chord * 0.35)])
    m.add(tip_kind, [at(radius - 1.05, -chord / 2), at(radius - 0.65, -chord / 2), at(radius - 0.65, chord / 2), at(radius - 1.05, chord / 2)])
    m.add('bladeHi', [at(0.9, chord * 0.3), at(radius - 0.2, chord * 0.42)], closed=False)


def seahawk():
    """MH-60R Seahawk: 16.36 m four-blade rotor, 15.26 m fuselage, tail rotor to starboard."""
    m = Model(19.6, 16.36)
    hub = (0.0, 8.18)
    m.add('disc', ellipse(hub[0], hub[1], 8.18, 8.18, 48))
    # Stub pylons: Mk 54 torpedo to port, Hellfire rack to starboard
    m.pair('wing', [(0.9, 7.0), (2.15, 7.25), (2.15, 7.85), (0.9, 8.0)])
    m.add('store', rrect(-2.05, 5.6, -1.6, 9.1, 0.22))
    m.add('missileFin', [(-2.25, 8.8), (-1.4, 8.8), (-1.4, 9.15), (-2.25, 9.15)])
    for x in (1.55, 1.85, 2.15):
        m.add('missile', rrect(x - 0.12, 6.3, x + 0.12, 8.0, 0.12))
    # Horizontal stabilator at the tail
    m.pair('wing', [(0.2, 16.2), (2.2, 16.35), (2.25, 16.95), (0.2, 17.0)])
    # Fuselage: rounded nose, wide cabin, engine deck, slim tail boom and pylon
    body = (ogive(1.4, 3.6, 0.0, 1.05, power=0.45) + [(1.15, 4.6), (1.18, 9.6), (0.95, 10.8), (0.48, 11.8),
                                                     (0.34, 15.0), (0.42, 15.6), (0.36, 17.4), (0.15, 17.7), (0.0, 17.7)])
    m.centre('body', body)
    # Cabin roof, engine cowlings with exhausts, and the spine
    m.add('facet', [(-0.75, 4.2), (0.75, 4.2), (0.85, 9.6), (-0.85, 9.6)], tone=0.18)
    m.pair('tube', rrect(0.12, 6.1, 0.9, 10.4, 0.38))
    m.pair('dark', ellipse(0.98, 10.1, 0.16, 0.36, 10))
    m.add('tube', rrect(-0.3, 10.2, 0.3, 15.2, 0.3))
    # Windscreen and cockpit windows
    m.pair('glass', [(0.12, 2.1), (0.88, 2.65), (0.95, 3.35), (0.12, 3.05)])
    m.add('frame', [(0, 2.05), (0, 3.1)], closed=False)
    m.pair('dark', [(1.1, 4.9), (1.18, 4.9), (1.18, 6.1), (1.1, 6.1)])
    m.pair('line', [(1.16, 6.9), (0.85, 6.9)], closed=False)
    # Tail rotor to starboard, seen edge-on, with its spinning disc
    m.add('disc', ellipse(0.62, 16.6, 0.22, 1.7, 16))
    m.add('blade', [(0.52, 14.95), (0.72, 14.95), (0.72, 18.25), (0.52, 18.25)])
    m.add('tip', [(0.52, 14.95), (0.72, 14.95), (0.72, 15.3), (0.52, 15.3)])
    m.add('tip', [(0.52, 17.9), (0.72, 17.9), (0.72, 18.25), (0.52, 18.25)])
    m.add('stripe', [(0.0, 12.3), (0.0, 14.6)], closed=False)
    # Main rotor: four blades in an X, and the hub
    for angle in (-135, -45, 45, 135):
        blade(m, hub[0], hub[1], angle, 8.18, 0.62)
    m.add('hub', ellipse(hub[0], hub[1], 0.62, 0.62, 16))
    m.add('hubCap', ellipse(hub[0], hub[1], 0.26, 0.26, 12))
    return m.done()


def reaper():
    """MQ-9 Reaper / SeaGuardian: 11.7 m long, about 20 m span, V-tail and pusher prop."""
    m = Model(11.7, 20.1)
    # Pods under the wing
    m.pair('store', rrect(4.2, 3.7, 4.62, 6.4, 0.21))
    # Long straight wing with a little taper and upturned tips
    m.pair('wing', [(0.3, 4.6), (9.6, 4.95), (10.05, 5.05), (10.05, 5.55), (9.6, 5.6), (0.3, 6.15)])
    m.pair('tailEdge', [(9.6, 4.95), (10.05, 5.05), (10.05, 5.55), (9.6, 5.6)])
    # V-tail, swept and canted up
    m.pair('wing', [(0.25, 9.2), (2.55, 10.75), (2.6, 11.15), (0.25, 10.75)])
    # Slim fuselage with the bulging satcom nose
    body = (ogive(0.0, 1.6, 0.0, 0.58, power=0.42) + [(0.6, 2.4), (0.5, 3.4), (0.55, 5.6), (0.42, 8.6),
                                                     (0.3, 10.6), (0.2, 11.25), (0.0, 11.3)])
    m.centre('body', body)
    m.add('hilite', ellipse(-0.14, 1.05, 0.28, 0.6, 14), tone=0.3)
    m.add('tube', rrect(-0.3, 5.2, 0.3, 9.3, 0.3))
    m.pair('dark', ellipse(0.5, 7.2, 0.08, 0.35, 8))
    m.pair('line', [(1.0, 5.85), (9.4, 5.42)], closed=False)
    m.pair('line', [(3.2, 4.7), (3.2, 6.0)], closed=False)
    m.pair('edgeHi', [(0.55, 4.61), (9.6, 4.95)], closed=False)
    m.pair('edgeHi', [(0.3, 9.25), (2.55, 10.75)], closed=False)
    m.pair('stripe', [(0.8, 9.85), (2.0, 10.65)], closed=False)
    # Three-blade pusher prop, a blur seen edge-on
    m.add('disc', ellipse(0, 11.45, 1.45, 0.18, 20))
    m.add('blade', [(-1.4, 11.38), (1.4, 11.38), (1.4, 11.52), (-1.4, 11.52)])
    m.add('hub', ellipse(0, 11.45, 0.2, 0.2, 10))
    m.roundels(7.3, 5.3, 0.38)
    return m.done()


def main():
    path = ROOT / 'aircraft_outlines.json'
    data = json.loads(path.read_text())
    for name, build in (('plane', super_hornet), ('f35', lightning_c), ('f22', raptor), ('stealth_bomber', spirit),
                        ('helicopter', seahawk), ('drone', reaper)):
        data[name] = build()
    path.write_text(json.dumps(data, indent=1) + '\n')
    print('wrote plane, f35, f22, stealth_bomber, helicopter, drone')


if __name__ == '__main__':
    main()
