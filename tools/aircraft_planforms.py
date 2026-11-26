#!/usr/bin/env python3
"""
Top-view planforms for the jets, drawn from published dimensions.

    python3 tools/aircraft_planforms.py

Writes the F/A-18E Super Hornet ("plane"), F-35C Lightning II ("f35") and
F-22 Raptor ("f22") and B-2 Spirit ("stealth_bomber") into
tools/aircraft_outlines.json (the helicopter and drone keep their traced
outlines from tools/trace_aircraft.py).

Each aircraft is laid out in metres (x across from the centreline, y back
from the nose), using its real length and span and the usual 3-view features:
sweep angles, leading-edge extensions, intakes, stabilators and canted tails.
Only the right half is described; the left is mirrored. Besides the outline,
each gets "details": canopy, tails, intakes, nozzles, missiles and panel lines,
which tools/build_unit_icons.mjs paints in the fleet's colours.
"""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VIEW = 240.0
PAD = 4.0


def ogive(y0, y1, w0, w1, steps=8, power=0.55):
    """Nose curve: half-width growing from w0 at y0 to w1 at y1."""
    return [(w0 + (w1 - w0) * (i / steps) ** power, y0 + (y1 - y0) * i / steps) for i in range(steps + 1)]


def arc(cx, cy, rx, ry, a0, a1, steps=8):
    return [(cx + rx * math.cos(math.radians(a)), cy + ry * math.sin(math.radians(a)))
            for a in [a0 + (a1 - a0) * i / steps for i in range(steps + 1)]]


class Plan:
    def __init__(self, length, span):
        self.scale = (VIEW - PAD * 2) / max(length, span)
        self.width = round(span * self.scale + PAD * 2, 1)
        self.height = round(length * self.scale + PAD * 2, 1)
        self.cx = self.width / 2

    def pt(self, x, y):
        return (round(self.cx + x * self.scale, 1), round(PAD + y * self.scale, 1))

    def closed(self, points):
        return 'M' + ' L'.join(f'{x},{y}' for x, y in (self.pt(*p) for p in points)) + ' Z'

    def line(self, points):
        return 'M' + ' L'.join(f'{x},{y}' for x, y in (self.pt(*p) for p in points))

    def body(self, right):
        """Right half from nose to tail centre; mirrored into one closed outline."""
        left = [(-x, y) for x, y in reversed(right[1:-1])]
        return self.closed(right + left)

    def both(self, points, kind, closed=True):
        """A detail on the right and its mirror on the left."""
        draw = self.closed if closed else self.line
        return [{'d': draw(points), 'kind': kind}, {'d': draw([(-x, y) for x, y in points]), 'kind': kind}]

    def roundels(self, x, y, r):
        a = self.pt(x, y)
        b = self.pt(-x, y)
        return [{'kind': 'roundel', 'x': a[0], 'y': a[1], 'r': round(r * self.scale, 1)},
                {'kind': 'roundel', 'x': b[0], 'y': b[1], 'r': round(r * self.scale, 1)}]


def super_hornet():
    """F/A-18E Super Hornet: 18.31 m long, 13.62 m span over the wingtip missiles."""
    p = Plan(18.31, 13.62)
    right = (
        ogive(0.0, 3.4, 0.0, 0.62)
        + [(0.68, 4.0)]
        # Leading-edge extension: the long curved strake from the cockpit to the wing root
        + [(0.82, 5.0), (1.08, 6.0), (1.48, 7.0), (2.0, 7.8), (2.6, 8.35)]
        # Wing: 20-degree leading edge with the dogtooth snag at 60 % span
        + [(4.3, 8.95), (4.32, 8.8), (6.2, 9.55)]
        # Wingtip with the missile rail
        + [(6.2, 11.45)]
        # Trailing edge: flaps and ailerons, nearly straight
        + [(4.2, 11.85), (2.2, 12.45)]
        # Fuselage past the wing, under the tails
        + [(1.75, 13.0), (1.7, 14.1)]
        # Stabilator: big swept slab
        + [(3.4, 16.05), (3.4, 16.95), (1.5, 17.25)]
        # Nozzles
        + [(1.15, 17.6), (1.1, 18.31), (0.0, 18.31)]
    )
    details = []
    # Bubble canopy (two-seat F model)
    details.append({'kind': 'glass', 'd': p.closed(arc(0, 4.55, 0.42, 1.45, -90, 270, 20))})
    details += p.both([(0.42, 3.95), (0.0, 3.85)], 'frame', closed=False)
    details += p.both([(0.44, 5.0), (0.0, 4.95)], 'frame', closed=False)
    # Twin tails canted out 20 degrees, standing on the fuselage ahead of the stabilators
    details += p.both([(1.4, 10.7), (1.55, 10.5), (2.45, 13.6), (2.5, 14.7), (1.65, 14.4)], 'tail')
    details += p.both([(1.65, 11.5), (2.3, 14.0)], 'stripe', closed=False)
    # Engine nozzles
    details += p.both([(0.95, 17.75)], 'nozzle', closed=False)
    # Wingtip AIM-9s
    details += p.both([(6.2, 9.4), (6.45, 9.4), (6.45, 11.9), (6.2, 11.9)], 'missile')
    # Drop tanks under the wings
    details += p.both([(3.0, 8.0), (3.2, 7.6), (3.4, 8.0), (3.4, 11.3), (3.0, 11.3)], 'tank')
    # Panel lines: LEX edge fence, flap hinge, stabilator hinge
    details += p.both([(2.4, 8.6), (1.4, 10.7)], 'line', closed=False)
    details += p.both([(2.4, 11.6), (6.0, 10.9)], 'line', closed=False)
    details += p.both([(1.75, 15.3), (3.3, 16.5)], 'line', closed=False)
    details += p.roundels(4.9, 10.3, 0.45)
    return p, right, details


def lightning_c():
    """F-35C Lightning II: 15.67 m long, 13.1 m span (the carrier variant's big wing)."""
    p = Plan(15.67, 13.1)
    right = (
        ogive(0.0, 3.0, 0.0, 0.72)
        + [(0.82, 3.9)]
        # Caret intake lip, slanting out beside the cockpit
        + [(0.9, 4.55), (1.55, 5.05), (1.62, 5.7)]
        + [(1.75, 6.6)]
        # Wing: 35-degree leading edge out to the big carrier wingtip
        + [(6.55, 9.95), (6.55, 11.35)]
        # Trailing edge, slightly forward-swept
        + [(4.0, 11.85), (2.05, 12.25)]
        # Stabilator
        + [(1.95, 12.6), (3.6, 13.55), (3.6, 14.45), (1.5, 15.05)]
        # Single round nozzle
        + [(0.72, 15.2), (0.62, 15.67), (0.0, 15.67)]
    )
    details = []
    details.append({'kind': 'glass', 'd': p.closed(arc(0, 3.65, 0.4, 1.3, -90, 270, 20))})
    details += p.both([(0.4, 4.2), (0.0, 4.1)], 'frame', closed=False)
    # Intake mouths
    details += p.both([(0.9, 4.6), (1.5, 5.08), (1.42, 5.45), (0.95, 5.15)], 'dark')
    # Canted tails
    details += p.both([(1.4, 10.6), (1.55, 10.45), (2.25, 12.9), (2.3, 13.9), (1.5, 13.6)], 'tail')
    details += p.both([(1.6, 11.3), (2.1, 13.0)], 'stripe', closed=False)
    details.append({'kind': 'nozzle', 'd': p.closed(arc(0, 15.45, 0.55, 0.28, 0, 360, 16))})
    # Weapons-bay doors and the wing fold line
    details += p.both([(0.5, 6.4), (0.5, 10.6), (1.25, 10.6), (1.25, 6.4)], 'line')
    details += p.both([(4.6, 8.65), (4.6, 11.7)], 'line', closed=False)
    details += p.both([(2.2, 11.5), (6.3, 11.15)], 'line', closed=False)
    details += p.roundels(5.3, 10.5, 0.42)
    return p, right, details


def raptor():
    """F-22 Raptor: 18.92 m long, 13.56 m span; 42-degree diamond wing."""
    p = Plan(18.92, 13.56)
    lead = math.tan(math.radians(42))
    right = (
        # Chined nose, flat-sided
        ogive(0.0, 3.6, 0.0, 0.82, power=0.62)
        + [(0.9, 4.6)]
        # Caret intakes, slanting out beside the cockpit
        + [(0.95, 5.1), (1.8, 5.75), (1.85, 6.6)]
        + [(1.95, 7.6)]
        # Wing: 42-degree leading edge out to the tip
        + [(6.78, 7.6 + (6.78 - 1.95) * lead)]
        + [(6.78, 7.6 + (6.78 - 1.95) * lead + 0.85)]
        # Trailing edge swept forward 17 degrees
        + [(2.35, 7.6 + (6.78 - 1.95) * lead + 0.85 + (6.78 - 2.35) * math.tan(math.radians(17)))]
        # Tail booms and stabilators
        + [(2.2, 14.55), (4.55, 17.0), (4.55, 17.75), (2.1, 18.3)]
        # Flat 2-D nozzles
        + [(1.3, 18.25), (1.25, 18.92), (0.0, 18.92)]
    )
    details = []
    details.append({'kind': 'glass', 'd': p.closed(arc(0, 3.95, 0.44, 1.55, -90, 270, 20))})
    # Intake mouths
    details += p.both([(0.95, 5.15), (1.75, 5.78), (1.62, 6.15), (1.0, 5.65)], 'dark')
    # Canted tails, set out on the booms
    details += p.both([(1.95, 11.6), (2.2, 11.35), (3.55, 14.4), (3.65, 16.05), (2.2, 16.6)], 'tail')
    details += p.both([(2.25, 12.4), (3.3, 15.0)], 'stripe', closed=False)
    # Square thrust-vectoring nozzles
    details += p.both([(0.2, 18.35), (1.15, 18.35), (1.15, 18.9), (0.2, 18.9)], 'nozzleBox')
    # Edge-aligned panel lines (the sawtooth doors) and hinge lines
    details += p.both([(0.35, 7.0), (0.6, 6.7), (0.85, 7.0), (1.1, 6.7)], 'line', closed=False)
    details += p.both([(2.6, 13.6), (6.5, 12.45)], 'line', closed=False)
    details += p.both([(2.35, 15.6), (4.4, 17.45)], 'line', closed=False)
    details += p.roundels(5.2, 12.2, 0.42)
    return p, right, details


def spirit():
    """B-2 Spirit: 21.0 m long, 52.4 m span; 33-degree leading edge, double-W trailing edge."""
    p = Plan(21.0, 52.4)
    lead = math.tan(math.radians(33))
    right = (
        [(0.0, 0.0), (0.9, 0.45), (26.2, 26.2 * lead), (26.2, 26.2 * lead + 1.5)]
        # Double-W trailing edge
        + [(18.0, 15.4), (11.4, 20.0), (5.6, 16.9), (0.0, 21.0)]
    )
    details = []
    # Four cockpit windows
    details += p.both([(0.25, 2.3), (1.25, 2.85), (1.05, 3.4), (0.25, 3.05)], 'glass')
    details += p.both([(1.45, 2.95), (2.1, 3.3), (1.8, 3.75), (1.25, 3.45)], 'glass')
    # Dorsal intakes with sawtooth lips, set into a raised hump
    details += p.both([(3.2, 6.6), (4.1, 5.9), (5.0, 6.6), (5.9, 5.9), (6.8, 6.6), (6.5, 7.2), (3.5, 7.2)], 'dark')
    # Recessed exhaust trenches over the trailing edge
    details += p.both([(5.0, 12.6), (8.6, 12.6), (9.5, 14.9), (8.8, 15.2), (5.9, 14.8)], 'trench')
    # Control-surface hinge lines along the trailing edge
    details += p.both([(25.3, 17.6), (18.4, 14.2)], 'line', closed=False)
    details += p.both([(17.2, 15.3), (11.8, 18.9)], 'line', closed=False)
    details += p.both([(2.2, 9.5), (2.2, 15.8)], 'line', closed=False)
    details += p.roundels(16.5, 12.4, 0.9)
    return p, right, details


def main():
    path = ROOT / 'aircraft_outlines.json'
    data = json.loads(path.read_text())
    for name, build in (('plane', super_hornet), ('f35', lightning_c), ('f22', raptor), ('stealth_bomber', spirit)):
        plan, right, details = build()
        data[name] = {
            'width': plan.width,
            'height': plan.height,
            'outline': [plan.body(right)],
            'holes': [],
            'accents': [],
            'details': details,
        }
    path.write_text(json.dumps(data, indent=1) + '\n')
    print('wrote plane, f35, f22, stealth_bomber')


if __name__ == '__main__':
    main()
