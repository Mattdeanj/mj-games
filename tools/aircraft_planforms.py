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
        return {'width': self.width, 'height': self.height, 'layers': self.layers}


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
    """F-35C Lightning II: 15.67 m long, 13.1 m span (the carrier variant's big wing)."""
    m = Model(15.67, 13.1)
    m.pair('wing', [(1.6, 12.2), (3.62, 13.95), (3.62, 14.75), (1.5, 15.15)])
    m.pair('wing', [(0.6, 6.5), (1.95, 6.7), (6.55, 9.78), (6.55, 11.2), (4.1, 11.78), (2.05, 12.4), (0.6, 12.45)])
    # Wide, flat-sided fuselage with chines and caret intakes
    body = (ogive(0.0, 3.1, 0.0, 0.78, power=0.62) + [(0.86, 3.9), (0.9, 4.3), (1.72, 4.98), (1.82, 6.0), (1.98, 7.0),
                                                     (2.1, 12.2), (1.95, 13.3), (1.15, 14.7), (0.0, 14.75)])
    m.centre('body', body)
    # Faceted upper surfaces: nose, intake shoulders, dorsal hump and its flanks
    m.pair('facet', [(0.0, 0.0), (0.78, 3.1), (0.86, 3.9), (0.42, 4.0), (0.0, 2.4)], tone=0.22, right_tone=-0.2)
    m.pair('facet', [(0.86, 3.9), (0.9, 4.3), (1.72, 4.98), (1.82, 6.0), (1.0, 6.35), (0.42, 4.0)], tone=0.1, right_tone=-0.28)
    m.pair('facet', [(1.0, 6.35), (1.82, 6.0), (1.98, 7.0), (2.1, 12.2), (1.95, 13.3), (0.82, 13.75), (1.12, 11.4), (1.12, 7.2)],
           tone=0.14, right_tone=-0.22)
    m.pair('facet', [(0.0, 5.0), (0.42, 4.0), (1.0, 6.35), (1.12, 7.2), (1.12, 11.4), (0.82, 13.75), (0.0, 14.1)],
           tone=0.2, right_tone=0.02)
    # Diverterless intake bumps and the dark intake mouths
    m.pair('hilite', ellipse(1.18, 5.25, 0.32, 0.55, 14), tone=0.28)
    m.pair('dark', [(0.9, 4.3), (1.72, 4.98), (1.62, 5.2), (0.98, 4.7)])
    # Sawtooth door edges and panel lines
    m.add('zig', [(-0.7, 6.3), (-0.45, 6.05), (-0.2, 6.3), (0.05, 6.05), (0.3, 6.3), (0.55, 6.05), (0.75, 6.3)], closed=False)
    m.pair('line', [(4.55, 8.82), (4.55, 11.66)], closed=False)
    m.pair('line', [(2.2, 11.65), (6.35, 11.05)], closed=False)
    m.pair('line', [(1.65, 14.0), (3.45, 14.55)], closed=False)
    m.pair('edgeHi', [(1.95, 6.7), (6.55, 9.78)], closed=False)
    m.pair('edgeHi', [(1.6, 12.2), (3.62, 13.95)], closed=False)
    # Single engine nozzle with a serrated lip
    m.add('nozzle', [(-0.78, 14.5), (0.78, 14.5), (0.7, 15.45)]
          + [(0.7 - 0.14 * i, 15.67 if i % 2 else 15.45) for i in range(1, 11)] + [(-0.78, 14.5)])
    m.add('dark', ellipse(0, 15.3, 0.45, 0.16, 12))
    # Canted tails
    tail = [(1.4, 10.3), (1.62, 10.2), (2.55, 12.45), (2.65, 13.8), (1.55, 13.55)]
    m.shadowed_tails(tail, 0.45, 0.4, stripe=[(1.72, 11.0), (2.4, 12.8)],
                     edge=[(1.62, 10.2), (1.8, 10.25), (2.75, 12.5), (2.85, 13.85), (2.65, 13.8), (2.55, 12.45)])
    m.add('glass', teardrop(2.15, 5.15, 0.5, peak=0.4))
    m.add('frame', [(-0.36, 4.75), (0.36, 4.75)], closed=False)
    m.add('glint', [(-0.25, 2.8), (-0.38, 3.5), (-0.4, 4.1)], closed=False)
    m.roundels(5.25, 10.55, 0.42)
    return m.done()


def raptor():
    """F-22 Raptor: 18.92 m long, 13.56 m span; 42-degree diamond wing, chined nose."""
    m = Model(18.92, 13.56)
    lead = math.tan(math.radians(42))
    tip_le = 7.7 + (6.78 - 2.05) * lead
    tip_te = tip_le + 0.9
    root_te = tip_te + (6.78 - 2.55) * math.tan(math.radians(17))
    m.pair('wing', [(2.15, 14.5), (4.6, 16.7), (4.6, 17.55), (2.15, 18.1)])
    m.pair('wing', [(0.6, 7.5), (2.05, 7.7), (6.78, tip_le), (6.78, tip_te), (2.55, root_te), (0.6, root_te)])
    body = (ogive(0.0, 3.7, 0.0, 0.84, power=0.7) + [(0.92, 4.5), (0.96, 4.75), (2.02, 5.55), (2.08, 6.8), (2.12, 7.8),
                                                    (2.25, 14.3), (2.2, 17.9), (1.62, 18.15), (1.5, 18.92), (0.3, 18.92),
                                                    (0.22, 18.55), (0.0, 18.5)])
    m.centre('body', body)
    # Chined nose: a ridge down the middle with a lit and a shaded flank
    m.pair('facet', [(0.0, 0.0), (0.84, 3.7), (0.92, 4.5), (0.5, 4.6), (0.0, 3.0)], tone=0.26, right_tone=-0.24)
    # Caret intake shoulders sloping out
    m.pair('facet', [(0.92, 4.5), (0.96, 4.75), (2.02, 5.55), (2.08, 6.8), (1.3, 7.15), (0.5, 4.6)], tone=0.08, right_tone=-0.32)
    # Upper deck and the flanks of the intake trunks
    m.pair('facet', [(1.3, 7.15), (2.08, 6.8), (2.12, 7.8), (2.25, 14.3), (2.2, 17.9), (1.62, 18.15), (1.25, 15.6), (1.25, 8.6)],
           tone=0.12, right_tone=-0.2)
    m.pair('facet', [(0.0, 6.4), (0.5, 4.6), (1.3, 7.15), (1.25, 8.6), (1.25, 15.6), (0.9, 18.15), (0.0, 18.15)],
           tone=0.18, right_tone=0.0)
    m.pair('dark', [(0.96, 4.75), (2.02, 5.55), (1.9, 5.82), (1.05, 5.15)])
    # Raised spine behind the canopy
    m.pair('facet', [(0.0, 6.3), (0.34, 6.7), (0.3, 11.4), (0.0, 12.2)], tone=0.32, right_tone=-0.08)
    # Edge-aligned sawtooth panels and control-surface hinge lines
    m.add('zig', [(-0.95, 7.6), (-0.65, 7.25), (-0.35, 7.6), (-0.05, 7.25), (0.25, 7.6), (0.55, 7.25), (0.85, 7.6)], closed=False)
    m.pair('line', [(2.6, root_te - 0.75), (6.6, tip_te - 0.6)], closed=False)
    m.pair('line', [(2.3, 8.7), (5.0, 11.15)], closed=False)
    m.pair('line', [(2.3, 15.6), (4.45, 17.35)], closed=False)
    m.pair('edgeHi', [(2.05, 7.7), (6.78, tip_le)], closed=False)
    m.pair('edgeHi', [(2.15, 14.5), (4.6, 16.7)], closed=False)
    # Flat thrust-vectoring nozzles
    m.pair('nozzleBox', [(0.28, 18.2), (1.5, 18.2), (1.5, 18.92), (0.3, 18.92)])
    m.pair('dark', [(0.42, 18.62), (1.36, 18.62), (1.36, 18.84), (0.42, 18.84)])
    # Big canted tails out on the booms
    tail = [(1.85, 11.8), (2.1, 11.6), (3.4, 14.0), (3.52, 15.75), (2.05, 16.45)]
    m.shadowed_tails(tail, 0.5, 0.45, stripe=[(2.15, 12.5), (3.15, 14.6)],
                     edge=[(2.1, 11.6), (2.3, 11.65), (3.62, 14.05), (3.72, 15.8), (3.52, 15.75), (3.4, 14.0)])
    # Long frameless canopy
    m.add('glass', teardrop(2.85, 6.6, 0.54, peak=0.38))
    m.add('glint', [(-0.28, 3.5), (-0.42, 4.3), (-0.45, 5.0)], closed=False)
    m.roundels(5.25, 12.4, 0.42)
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
