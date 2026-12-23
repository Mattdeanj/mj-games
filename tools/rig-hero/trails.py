"""Where each Mud, Steel, and Glory trail is in the real world, and how to trace it on the map.

route: a list of steps, joined end to end.
  ("chain", regex, (lat, lon))             follow every way whose name matches, starting nearest the point
  ("via", [(lat, lon), ...], regex|None)   shortest drivable path through the points, preferring matching names
"""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
TRAILS = json.load(open(os.path.join(HERE, "msg-trails.json")))

BIOMES = {
    # veg0..veg1: NDVI range mapped to tree/shrub density. rock_slope: steeper than this reads as bare rock.
    "slickrock": dict(slickrock=True, sandy=True, gravel=False, rough=0.7, ndvi=0.08, veg0=0.16, veg1=0.60, rock_slope=30),
    "desert":    dict(slickrock=False, sandy=True, gravel=True, rough=0.8, ndvi=0.10, veg0=0.10, veg1=0.45, rock_slope=27),
    "alpine":    dict(slickrock=False, sandy=False, gravel=True, rough=1.1, ndvi=0.35, veg0=0.30, veg1=0.75, rock_slope=33),
    "sierra":    dict(slickrock=False, sandy=True, gravel=False, rough=1.2, ndvi=0.30, veg0=0.25, veg1=0.70, rock_slope=28),
    "forest":    dict(slickrock=False, sandy=False, gravel=False, rough=0.9, ndvi=0.70, veg0=0.40, veg1=0.85, rock_slope=36),
    "pine":      dict(slickrock=False, sandy=True, gravel=False, rough=0.5, ndvi=0.55, veg0=0.35, veg1=0.80, rock_slope=38),
    "prairie":   dict(slickrock=False, sandy=False, gravel=True, rough=0.6, ndvi=0.50, veg0=0.50, veg1=0.90, rock_slope=32),
}
STATE_BIOME = {"UT": "slickrock", "NV": "desert", "AZ": "desert", "TX": "desert", "CA": "sierra", "CO": "alpine", "MT": "alpine",
               "FL": "pine", "MI": "pine", "SC": "pine", "KS": "prairie", "IN": "prairie", "MN": "forest", "WI": "forest"}

def biome(T):
    b = T.get("biome") or STATE_BIOME.get(T["state"], "forest")
    return dict(BIOMES[b], id=b)

def R(tid, **kw): TRAILS[tid].update(kw)

# ---- Utah (Moab)
R("t34", route=[("chain", r"hell.s revenge", (38.5756, -109.5226))])

def route_for(tid):
    import route
    T = TRAILS[tid]; out = []; tot = 0; named = 0
    for step in T["route"]:
        if step[0] == "chain":
            p, a, b = route.chain(T.get("box", tid), step[1], step[2], **(step[3] if len(step) > 3 else {}))
        else:
            p, a, b = route.via(T.get("box", tid), step[1], step[2] if len(step) > 2 else None)
        if out and step[0] == "chain" and route.dist(out[-1], p[0]) > 1:
            pass
        out += p if not out else p[1:]; tot += a; named += b
    if T.get("reverse"): out = out[::-1]
    return out, tot, named
