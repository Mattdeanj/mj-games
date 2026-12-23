"""Build a drivable route (lon/lat polyline) for a trail from Overture/OSM segments."""
import pickle,math,heapq,re
from shapely import wkb
_seg=None
def segs(tid):
    global _seg
    if _seg is None: _seg=pickle.load(open('all_seg.pkl','rb'))
    return _seg[tid]
def dist(a,b):
    k=math.cos(math.radians((a[1]+b[1])/2))
    return math.hypot((a[0]-b[0])*k,a[1]-b[1])*111320
def key(p): return (round(p[0],6),round(p[1],6))
DRIVABLE={"track","unclassified","residential","service","tertiary","secondary","primary","trunk","unknown","path","living_street"}
def graph(tid,pat=None,classes=DRIVABLE,extra=()):
    """nodes are every vertex (OSM ways share vertices at junctions). edge cost favours names matching pat."""
    G={}
    rx=re.compile(pat,re.I) if pat else None
    for s in segs(tid):
        if s["subtype"]!="road" or s["class"] not in classes: continue
        g=wkb.loads(s["geometry"])
        if g.geom_type!="LineString": continue
        name=(s["names"] or {}).get("primary") or ""
        named=bool(rx and rx.search(name))
        mult=1.0 if named else (3.0 if s["class"]=="track" else 8.0)
        if s["class"]=="path" and not named: mult=30
        c=list(g.coords)
        for a,b in zip(c,c[1:]):
            d=dist(a,b);ka,kb=key(a),key(b)
            G.setdefault(ka,[]).append((kb,d*mult,d,named));G.setdefault(kb,[]).append((ka,d*mult,d,named))
    return G
def nearest(G,pt):
    return min(G,key=lambda n:dist(n,pt))
def shortest(G,a,b):
    D={a:0};P={};h=[(0,a)]
    while h:
        d,u=heapq.heappop(h)
        if u==b:break
        if d>D.get(u,1e18):continue
        for v,w,_,_ in G[u]:
            nd=d+w
            if nd<D.get(v,1e18):D[v]=nd;P[v]=u;heapq.heappush(h,(nd,v))
    if b not in D: return None
    p=[b]
    while p[-1]!=a:p.append(P[p[-1]])
    return p[::-1]
def via(tid,pts,pat=None,**kw):
    """route through the given (lat,lon) waypoints in order."""
    G=graph(tid,pat,**kw)
    out=[];named=0;tot=0
    ns=[nearest(G,(lo,la)) for la,lo in pts]
    for (la,lo),n in zip(pts,ns):
        d=dist(n,(lo,la))
        if d>150: print("  waypoint",la,lo,"is",round(d),"m from the nearest road")
    for a,b in zip(ns,ns[1:]):
        p=shortest(G,a,b)
        if p is None: raise SystemExit("no route between %s and %s"%(a,b))
        out+=p if not out else p[1:]
    for a,b in zip(out,out[1:]):
        d=dist(a,b);tot+=d
        if any(v==b and nm for v,_,_,nm in G[a]): named+=d
    return out,tot,named
if __name__=="__main__":
    import sys
    p,tot,named=via("t34",[(38.5756,-109.5226),(38.5873,-109.5405),(38.5733,-109.5303)],"hell.s revenge")
    print(len(p),round(tot),round(named))

def chain(tid,pat,start,classes=DRIVABLE,gap=60,exclude=None,minlen=0):
    rx=re.compile(pat,re.I);ex=re.compile(exclude,re.I) if exclude else None
    L=[]
    for s in segs(tid):
        name=(s["names"] or {}).get("primary") or ""
        if s["subtype"]!="road" or s["class"] not in classes or not rx.search(name): continue
        if ex and ex.search(name): continue
        g=wkb.loads(s["geometry"])
        if g.geom_type=="LineString":
            c=list(g.coords)
            if sum(dist(a,b) for a,b in zip(c,c[1:]))>=minlen: L.append(c)
    if not L: raise SystemExit("no ways match "+pat)
    if start is None:
        # walk to one end first, then run the whole chain from there
        far=_walk(L,L[0][0],gap)[-1]
        out=_walk(L,far,gap)
    else: out=_walk(L,(start[1],start[0]),gap)
    tot=sum(dist(a,b) for a,b in zip(out,out[1:]))
    return out,tot,tot
def _walk(L,cur,gap):
    out=[];used=set()
    while True:
        best=None
        for i,c in enumerate(L):
            if i in used: continue
            for rev in(0,1):
                d=dist(c[-1] if rev else c[0],cur)
                if best is None or d<best[0]: best=(d,i,rev)
        if best is None or (out and best[0]>gap): break
        _,i,rev=best;used.add(i)
        c=L[i][::-1] if rev else L[i]
        out+=c if not out else c[1:];cur=out[-1]
    return out
def plot(p,fn,others=()):
    from PIL import Image,ImageDraw
    xs=[q[0] for q in p];ys=[q[1] for q in p]
    w,e,s,n=min(xs),max(xs),min(ys),max(ys);k=math.cos(math.radians(s))
    sc=900/max((e-w)*k,n-s,1e-6)
    im=Image.new("RGB",(int((e-w)*k*sc)+40,int((n-s)*sc)+40),"white");d=ImageDraw.Draw(im)
    f=lambda q:((q[0]-w)*k*sc+20,(n-q[1])*sc+20)
    for o in others: d.line([f(q) for q in o],fill=(200,200,200),width=1)
    for i in range(len(p)-1):
        t=i/len(p);d.line([f(p[i]),f(p[i+1])],fill=(int(255*t),0,int(255*(1-t))),width=3)
    d.ellipse([f(p[0])[0]-6,f(p[0])[1]-6,f(p[0])[0]+6,f(p[0])[1]+6],fill="green")
    im.save(fn)

def park(tid,centre,radius=2500,target=4000,pick=0,classes=("track",)):
    """A trail that is not named on the map: a long run of the mapped tracks inside its park.
    pick 0 starts from one end of the longest run, pick 1 from the other, so two trails in one park differ."""
    c0=(centre[1],centre[0]);G={}
    for s in segs(tid):
        if s["subtype"]!="road" or s["class"] not in classes: continue
        g=wkb.loads(s["geometry"])
        if g.geom_type!="LineString": continue
        c=list(g.coords)
        for a,b in zip(c,c[1:]):
            if dist(a,c0)>radius or dist(b,c0)>radius: continue
            d=dist(a,b);ka,kb=key(a),key(b)
            G.setdefault(ka,[]).append((kb,d,d,False));G.setdefault(kb,[]).append((ka,d,d,False))
    if not G: raise SystemExit("no tracks near %s"%(centre,))
    def far(a):
        D={a:0};P={};h=[(0,a)]
        while h:
            d,u=heapq.heappop(h)
            if d>D[u]: continue
            for v,w,_,_ in G[u]:
                if d+w<D.get(v,1e18): D[v]=d+w;P[v]=u;heapq.heappush(h,(d+w,v))
        e=max(D,key=D.get);p=[e]
        while p[-1]!=a: p.append(P[p[-1]])
        return e,D[e],p[::-1],len(D)
    # the biggest connected patch near the centre
    seen=set();best=None
    for n in sorted(G,key=lambda n:dist(n,c0))[:400]:
        if n in seen: continue
        e,d,p,size=far(n)
        comp=set();st=[n]
        while st:
            u=st.pop()
            if u in comp: continue
            comp.add(u);st+= [v for v,_,_,_ in G[u]]
        seen|=comp
        if best is None or len(comp)>best[0]: best=(len(comp),n)
    a,_,_,_=far(best[1]);b,d,p,_=far(a)
    if pick: p=p[::-1]
    out=[p[0]];tot=0
    for q in p[1:]:
        tot+=dist(out[-1],q);out.append(q)
        if tot>=target: break
    return out,tot,0
