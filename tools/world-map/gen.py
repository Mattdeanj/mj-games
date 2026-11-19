import numpy as np, cv2, json, math, collections
GRID = 20                 # gameplay squares per side
UNITS = 100               # board size in world units (5 units per square)
YOFF = 19                 # world map (0..62 tall) centred vertically
RES = 8                   # raster pixels per world unit
CELL = UNITS / GRID

LANDMASSES = {
 'americas': [(2,12),(5,9),(9,8),(12,7),(16,6),(21,5.5),(25,6),(28,7),(30,9),(28.5,11),(27,12.5),(28.5,14),(31,12.5),(33,13),(34.5,16),(33.5,19.5),(31.5,21.5),(32,24),(31,27),(30,30),(28.5,32.5),(27,34.5),(25.5,33.5),(24,34),(24.5,36.5),(25.5,39),(24.5,40.5),
              (27,40.2),(31,40.8),(34,42.5),(36.3,45),(36,48),(34,52),(31,55),(29,57.5),(27,60),(25,62),(23.5,61),(22.5,58),(21,53),(20,48),(20.2,45),(21.2,42.2),
              (21.5,41),(19.5,39.5),(17.5,37),(15,34.5),(13,32),(11,29),(10,25.5),(9,21.5),(7,19),(4.5,18),(2.5,16)],
 'greenland': [(30.5,4),(34,1.8),(40,1.2),(44,2.3),(43.2,6),(40.5,9),(37.5,12),(35,11),(33,8.5),(31,6.5)],
 'iceland': [(40.2,13.2),(43,12.4),(45.2,13.6),(44,15.4),(41,15.3)],
 'britain': [(40.2,18.2),(42.2,17),(43.8,19.2),(44.3,22.2),(42.6,24.2),(40.3,23.6),(41.2,21.4),(39.6,20.2)],
 'eurasia': [(49,5),(53,4),(56,6),(60,6),(64,5),(68,3),(74,2.5),(80,3),(86,3.5),(92,4),(97,6),(96.5,9),(95,12.5),(93.5,17.5),(91.5,15.5),(88.5,16),(87,19.5),(86,23),(87.3,26.5),(85.3,29),(86.2,32),(84,35),(81.5,36.5),(81,39),(79.2,42.2),(78,41),(77.3,37.5),(75.3,36.2),(74,38.5),(71.2,43),(68.3,40),(66.5,34.5),(64,34.3),(61.5,37),(60,40.5),(57.5,42.2),
             (59.5,43),(62.3,44),(60.5,48),(58.3,52),(57.2,56),(55.2,60),(52.2,62),(50,61),(48.2,56.5),(47.2,52),(46,48),(43.8,45.2),(40,44.2),(37.2,41.3),(36.3,37.2),(38.2,34.2),(41,32.6),
             (46,33.6),(51,34),(55.2,33.6),(56.4,30.3),(55,28.2),(52.5,28),(50.5,30.5),(48.6,27.5),(46.5,29.2),(44.5,31.2),(40.3,31),(39.2,28.2),(41,26),(42.2,24.6),(45,23),(47,21),(50,21.6),(53,20.6),(54.6,17.2),(54.2,12.5),(52.4,13.2),(51.3,16.6),(49.2,18.2),(47.2,15.6),(46.6,11),(48,7.2)],
 'japan': [(88.2,19.2),(90.2,18),(91.8,21),(91.2,26.2),(89.2,28.3),(88.3,25.2),(89.1,22.2)],
 'madagascar': [(61,52.3),(63.2,51.4),(63.8,55),(62.2,58.6),(60.6,57.2)],
 'indonesia': [(75,44.2),(79,43),(83,45),(84.2,48),(80,49.2),(77,47.6)],
 'newguinea': [(86,43.2),(90,42),(95.2,44.6),(93.2,47.3),(88,46.6)],
 'australia': [(78,52.3),(82,50.2),(86,49.2),(89,50.3),(92,49.6),(95,52.2),(97.2,56),(95.2,60.2),(91,62),(86,60.2),(82,61),(78.2,59.2),(77.2,55.3)],
}
# (id, name, abbr, continent, landmass, seed x, seed y, value)
T = [
 ('alaska','Alaska','AK','north-america','americas',5,13,1), ('northwest','Northwest Territory','NWT','north-america','americas',15,9,1),
 ('greenland','Greenland','GR','north-america','greenland',37,6,2), ('alberta','Alberta','AB','north-america','americas',14,17,1),
 ('ontario','Ontario','ON','north-america','americas',22,17,2), ('quebec','Quebec','QC','north-america','americas',30,16,1),
 ('western_us','Western United States','WUS','north-america','americas',14,26,1), ('eastern_us','Eastern United States','EUS','north-america','americas',24,26,1),
 ('central_america','Central America','CA','north-america','americas',19,34,1),
 ('venezuela','Venezuela','VE','south-america','americas',26,41.5,1), ('peru','Peru','PE','south-america','americas',22.5,48,1),
 ('brazil','Brazil','BR','south-america','americas',31,46,2), ('argentina','Argentina','AR','south-america','americas',25,56,1),
 ('iceland','Iceland','IC','europe','iceland',42.5,14,1), ('scandinavia','Scandinavia','SC','europe','eurasia',50.5,10,1),
 ('great_britain','Great Britain','GB','europe','britain',42,20.5,1), ('northern_europe','Northern Europe','NE','europe','eurasia',49.5,23.5,1),
 ('western_europe','Western Europe','WE','europe','eurasia',42.5,28.5,1), ('southern_europe','Southern Europe','SE','europe','eurasia',50,28.5,1),
 ('ukraine','Ukraine','UKR','europe','eurasia',58,13,2),
 ('north_africa','North Africa','NAF','africa','eurasia',44,39,2), ('egypt','Egypt','EG','africa','eurasia',53,35,1),
 ('east_africa','East Africa','EAF','africa','eurasia',59,45,2), ('congo','Congo','CG','africa','eurasia',50.5,48,1),
 ('south_africa','South Africa','SAF','africa','eurasia',52.5,56.5,2), ('madagascar','Madagascar','MD','africa','madagascar',62.2,55,1),
 ('ural','Ural','UR','asia','eurasia',64.5,14,1), ('siberia','Siberia','SI','asia','eurasia',70.5,12,2), ('yakutsk','Yakutsk','YA','asia','eurasia',79,6.5,1),
 ('kamchatka','Kamchatka','KA','asia','eurasia',90,9,2), ('irkutsk','Irkutsk','IR','asia','eurasia',78.5,13,1), ('mongolia','Mongolia','MO','asia','eurasia',81,20.5,1),
 ('japan','Japan','JP','asia','japan',90,23,1), ('afghanistan','Afghanistan','AFG','asia','eurasia',64.5,24,1), ('middle_east','Middle East','ME','asia','eurasia',60,34,1),
 ('india','India','IN','asia','eurasia',70,37,1), ('china','China','CH','asia','eurasia',77,29,2), ('siam','Siam','SM','asia','eurasia',78,38,1),
 ('indonesia','Indonesia','ID','australia','indonesia',79.5,46,1), ('new_guinea','New Guinea','NG','australia','newguinea',90.5,44.5,1),
 ('western_australia','Western Australia','WA','australia','australia',83,56,1), ('eastern_australia','Eastern Australia','EA','australia','australia',91.5,55.5,1),
]
N = UNITS * RES
def to_px(pt): return (int(round(pt[0]*RES)), int(round((pt[1]+YOFF)*RES)))
rng = np.random.default_rng(7)
def wiggle(poly, depth=4, amp=0.9):
    # Midpoint displacement: hand-drawn, wiggly coastlines.
    pts = [np.array(p, float) for p in poly]
    a = amp
    for _ in range(depth):
        out = []
        for i in range(len(pts)):
            p, q = pts[i], pts[(i+1) % len(pts)]
            m = (p+q)/2
            d = q-p; L = np.hypot(*d) or 1
            n = np.array([-d[1], d[0]])/L
            out += [p, m + n*rng.uniform(-a, a)*min(1, L/4)]
        pts = out; a *= 0.55
    return [tuple(p) for p in pts]
land = {}
for name, poly in LANDMASSES.items():
    m = np.zeros((N,N), np.uint8)
    cv2.fillPoly(m, [np.array([to_px(p) for p in wiggle(poly)], np.int32)], 1)
    land[name] = m
terr = np.full((N,N), -1, np.int32)
ys, xs = np.mgrid[0:N, 0:N].astype(float)
# Warp space a little so territory borders wander like hand-drawn ones.
def smooth_noise(scale, amp, seed):
    r = np.random.default_rng(seed)
    g = r.uniform(-1, 1, (N//scale+2, N//scale+2)).astype(np.float32)
    return cv2.resize(g, (N, N), interpolation=cv2.INTER_CUBIC) * amp
xs = xs + smooth_noise(24, 1.4*RES, 1) + smooth_noise(8, 0.45*RES, 2)
ys = ys + smooth_noise(24, 1.4*RES, 3) + smooth_noise(8, 0.45*RES, 4)
# Territory split: nearest seed on the same landmass (extra seeds shape the borders).
EXTRA_SEEDS = {
 'alaska': [(7,16)], 'northwest': [(22,8),(27,8.5)], 'alberta': [(13,21)], 'ontario': [(22.5,21)], 'quebec': [(31.5,20)],
 'western_us': [(17,29),(13,24)], 'eastern_us': [(27,29),(25,31)], 'central_america': [(21.5,38)],
 'venezuela': [(30,42)], 'peru': [(23,52)], 'brazil': [(32,50),(28.5,51)], 'argentina': [(25.5,60)],
 'scandinavia': [(49,15),(52.5,7)], 'ukraine': [(58,10),(58,17),(57,23)], 'northern_europe': [(52,22.5)],
 'western_europe': [(44,25)], 'southern_europe': [(50,28.5),(53.5,27.5)],
 'ural': [(64,9),(64.5,15),(65,21)], 'siberia': [(70,6),(70.5,13),(71,20)], 'yakutsk': [(78,6)],
 'kamchatka': [(93,6),(86,6)], 'irkutsk': [(78,13)], 'mongolia': [(80,20),(84,22)],
 'china': [(74,26),(80,28),(70,25)], 'afghanistan': [(64.5,26)], 'middle_east': [(58.5,32),(59,38),(63,36)],
 'india': [(71,41)], 'siam': [(79,41)],
 'north_africa': [(42,38),(45,42),(48,36)], 'egypt': [(56.5,35)], 'east_africa': [(57,41),(59.5,45),(56,51)],
 'congo': [(52,51)], 'south_africa': [(51,56),(54,59)],
}
for name, m in land.items():
    idx = [i for i, t in enumerate(T) if t[4] == name]
    best = np.full((N, N), np.inf); lab = np.full((N, N), -1)
    for i in idx:
        for (px, py) in [(T[i][5], T[i][6])] + EXTRA_SEEDS.get(T[i][0], []):
            sx, sy = px * RES, (py + YOFF) * RES
            d = (xs - sx) ** 2 + (ys - sy) ** 2
            upd = d < best; best[upd] = d[upd]; lab[upd] = i
    terr[m == 1] = lab[m == 1]
np.save('./terr.npy', terr)
