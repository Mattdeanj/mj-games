"""Where each Mud, Steel, and Glory trail is in the real world, and how to trace it on the map.

route: a list of steps, joined end to end.
  ("chain", regex, (lat, lon))             follow every way whose name matches, starting nearest the point
  ("via", [(lat, lon), ...], regex|None)   shortest drivable path through the points, preferring matching names
"""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
TRAILS = json.load(open(os.path.join(HERE, "msg-trails.json")))
# Paved circuits (owner, 2026-12-24: a "Tracks" choice after the states). Each has its lap as `line` (lon, lat), taken
# from OpenStreetMap's raceway ways, so it needs no route steps. `paved` makes bake.py lay a road instead of a trail.
TRACKS = json.load(open(os.path.join(HERE, "tracks.json")))
TRAILS.update(TRACKS)

BIOMES = {
    # veg0..veg1: NDVI range mapped to tree/shrub density. rock_slope: steeper than this reads as bare rock.
    "slickrock": dict(slickrock=True, sandy=True, gravel=False, rough=0.7, ndvi=0.08, veg0=0.16, veg1=0.60, rock_slope=30),
    "desert":    dict(slickrock=False, sandy=True, gravel=True, rough=0.8, ndvi=0.10, veg0=0.10, veg1=0.45, rock_slope=27),
    "alpine":    dict(slickrock=False, sandy=False, gravel=True, rough=1.1, ndvi=0.35, veg0=0.30, veg1=0.75, rock_slope=33),
    "sierra":    dict(slickrock=False, sandy=True, gravel=False, rough=1.2, ndvi=0.30, veg0=0.25, veg1=0.70, rock_slope=28),
    "forest":    dict(slickrock=False, sandy=False, gravel=False, rough=0.9, ndvi=0.70, veg0=0.40, veg1=0.85, rock_slope=36),
    "boreal":    dict(slickrock=False, sandy=False, gravel=False, rough=0.5, ndvi=0.60, veg0=0.35, veg1=0.78, rock_slope=38, rock_rough=34),
    "pine":      dict(slickrock=False, sandy=True, gravel=False, rough=0.5, ndvi=0.55, veg0=0.35, veg1=0.80, rock_slope=38),
    # Antarctica: nothing grows. Snow, blue ice or bare volcanic ground is read from the satellite picture (antarctica.py)
    "polar":     dict(slickrock=False, sandy=False, gravel=True, rough=0.5, ndvi=0.0, veg0=0.9, veg1=1.0, rock_slope=31),
    "jungle":    dict(slickrock=False, sandy=False, gravel=False, rough=0.45, ndvi=0.85, veg0=0.30, veg1=0.75, rock_slope=60),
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
R("t33", route=[("via", [(38.5803, -109.5013), (38.5812, -109.4816), (38.5768, -109.4761), (38.5791, -109.4686), (38.5841, -109.4696)], r"fins and things"), ("chain", r"^fins and things \(north\)$", (38.5841, -109.4696), dict(gap=30, minlen=3000))])
# from the Potash Road car park, up to the mesa and once round the loop; it ends where the loop closes
R("t35", route=[("via", [(38.5333, -109.6076), (38.5321, -109.6125)], r"poison spider"), ("chain", r"^poison spider$", (38.5321, -109.6125))])
R("t36", route=[("chain", r"^pritchett canyon trail$", (38.5352, -109.5997))])
# from Highway 128 at Dewey Bridge up the county road (mapped as Shura Road), then the trail and the loop at the overlook
R("t37", route=[("via", [(38.8117, -109.3033), (38.7702, -109.2491), (38.7325, -109.2614), (38.7206, -109.2663)], r"shura|top of the world"), ("chain", r"^top of the world trail$", (38.7206, -109.2663), dict(gap=30))])
# ---- the rest of the West
# the whole Backway: Castle Hot Springs Road at Cow Creek Road, the staging strip, Fort Misery, Oro Belle, Senator Highway, the town
R("t3", route=[("via", [(33.9361, -112.3247), (33.9506, -112.3112), (34.0607, -112.3656)], r"cow creek road|crown king trail"), ("chain", r"^crown king trail$", (34.0607, -112.3656)),
               ("via", [(34.1725, -112.3610), (34.2056, -112.3385)], r"crown king trail|oro belle|senator")])
R("t5", route=[("chain", r"^dusy-ershim ohv route$", None, dict(gap=400))], start="south")
R("t6", route=[("chain", r"^gold mountain road$", None, dict(gap=300))], start="east")
# 3N93 only: from 3N16 in the west to Coxey Truck Trail (3N14). East of that the same map name is the easy road 3N08
R("t7", route=[("via", [(34.2753, -117.0509), (34.3004, -116.9823)], r"^holcomb creek road$")])
# Red Mountain Pass on US 550, over the pass, the switchbacks, Bridal Veil Falls, then the road down to Telluride
R("t9", route=[("chain", r"^black bear pass road$", (37.8967, -107.7134)), ("via", [(37.9195, -107.7677), (37.9375, -107.8123)], r"bridal veil road|black bear")])
R("t10", route=[("chain", r"^holy cross city road$", None)], start="low")
R("t21", route=[("chain", r"^wild bill - truman creek$", None)], start="low")
R("t22", route=[("chain", r"^rocky gap road$", None, dict(gap=300))], start="east")
R("t31", route=[("chain", r"^black gap road$", None)], start="north")
# ---- the East
R("t24", route=[("chain", r"^dickey bell trail$", None, dict(gap=300))], start="low")
R("t38", route=[("chain", r"^peters mill run atv trail$", None, dict(gap=300))], start="south")

R("t8", route=[("via", [(39.0118, -120.3179), (39.046, -120.1683)], r"rubicon")])
R("t25", route=[("chain", r"^firebreak five$", None, dict(gap=300))], start="low")
R("t18", route=[("chain", r"^ohv trail$", None, dict(gap=400))])
R("t39", route=[("chain", r"^bw-#16-med$", None, dict(gap=300))], start="low")
# ---- trails inside off-road parks. Where the park's own trail names are not on the map, the route is a
# run of the mapped tracks in that park (approx=True), so the ground is the right place but not the exact line.
R("t32", route=[("chain", r"^fm tro \(lvl 4\)$", None, dict(gap=300))], approx=True)
# not the real line (a run of park tracks), so not built: needs a GPS track of the trail
# R("t14", route=[("chain", r"^main trail$", (37.965, -94.866), dict(gap=300))], approx=True)
# not the real line (a run of park tracks), so not built: needs a GPS track of the trail
# R("t26", route=[("chain", r"^rcp-green-11$", None, dict(gap=300))], approx=True)
# not the real line (a run of park tracks), so not built: needs a GPS track of the trail
# R("t27", route=[("park", (40.602, -76.487), dict(radius=1400, target=3000, pick=1))], approx=True)
# not the real line (a run of park tracks), so not built: needs a GPS track of the trail
# R("t1", route=[("park", (33.96, -86.98), dict(target=3500))], approx=True)
# not the real line (a run of park tracks), so not built: needs a GPS track of the trail
# R("t2", route=[("park", (33.96, -86.98), dict(target=3500, pick=1))], approx=True)
# not the real line (a run of park tracks), so not built: needs a GPS track of the trail
# R("t12", route=[("park", (34.865, -83.925), dict(target=5000, radius=3500, classes=("track", "path", "unknown")))], approx=True)
# not the real line (a run of park tracks), so not built: needs a GPS track of the trail
# R("t13", route=[("park", (40.285, -87.25), dict(target=3000, radius=3000, classes=("track", "path", "unknown", "service")))], approx=True)
R("t15", route=[("park", (36.76, -88.085), dict(target=5000))], approx=True)
# not the real line (a run of park tracks), so not built: needs a GPS track of the trail
# R("t16", route=[("park", (39.38, -79.21), dict(target=4000))], approx=True)
# not the real line (a run of park tracks), so not built: needs a GPS track of the trail
# R("t19", route=[("park", (37.08, -92.76), dict(target=4000))], approx=True)
# not the real line (a run of park tracks), so not built: needs a GPS track of the trail
# R("t20", route=[("park", (37.08, -92.76), dict(target=4000, pick=1))], approx=True)
# not the real line (a run of park tracks), so not built: needs a GPS track of the trail
# R("t23", route=[("park", (44.485, -71.29), dict(radius=3000, target=6000))], approx=True)
# not the real line (a run of park tracks), so not built: needs a GPS track of the trail
# R("t28", route=[("park", (34.3, -81.96), dict(target=4000))], approx=True)
# not the real line (a run of park tracks), so not built: needs a GPS track of the trail
# R("t29", route=[("park", (36.1, -84.34), dict(radius=3000, target=4000))], approx=True)
# not the real line (a run of park tracks), so not built: needs a GPS track of the trail
# R("t30", route=[("park", (36.1, -84.34), dict(radius=3000, target=5000, pick=1))], approx=True)
R("t17", route=[("park", (42.823, -83.56), dict(radius=1500, target=2500, classes=("track", "service", "unknown", "path")))], approx=True)
R("t4", note="Hot Springs Off-Road Park: its trails are not on the open map yet")
R("t40", note="not located: which park is Rock Crawler in?")
# not the real line (a run of park tracks), so not built: needs a GPS track of the trail
# R("t11", route=[("park", (29.3, -81.78), dict(radius=3000, target=6000))], approx=True)

def route_for(tid):
    import route
    T = TRAILS[tid]; out = []; tot = 0; named = 0
    for step in T["route"]:
        if step[0] == "chain":
            p, a, b = route.chain(T.get("box", tid), step[1], step[2], **(step[3] if len(step) > 3 else {}))
        elif step[0] == "park":
            p, a, b = route.park(T.get("box", tid), step[1], **step[2])
        else:
            p, a, b = route.via(T.get("box", tid), step[1], step[2] if len(step) > 2 else None)
        if out and step[0] == "chain" and route.dist(out[-1], p[0]) > 1:
            pass
        out += p if not out else p[1:]; tot += a; named += b
    if T.get("reverse"): out = out[::-1]
    return out, tot, named
