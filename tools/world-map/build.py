import numpy as np, cv2, json, collections, sys
sys.path.insert(0,'.'); import gen
terr=np.load('terr.npy').copy(); T=gen.T; G=gen.GRID; RES=gen.RES; CP=int(gen.CELL*RES); N=terr.shape[0]
nT=len(T)
# 1. keep each territory's largest piece; hand stray specks to their neighbours
for i in range(nT):
    m=(terr==i).astype(np.uint8)
    n,lab,stats,_=cv2.connectedComponentsWithStats(m,4)
    if n<=2: continue
    keep=1+np.argmax(stats[1:,cv2.CC_STAT_AREA])
    terr[(lab>0)&(lab!=keep)]=-2
for _ in range(200):
    holes=terr==-2
    if not holes.any(): break
    for dy,dx in [(1,0),(-1,0),(0,1),(0,-1)]:
        sh=np.roll(terr,(dy,dx),(0,1))
        fill=holes&(sh>=0)
        terr[fill]=sh[fill]; holes=terr==-2
# 2. gameplay squares
cov=np.zeros((G,G,nT))
for r in range(G):
    for c in range(G):
        blk=terr[r*CP:(r+1)*CP, c*CP:(c+1)*CP]
        cnt=np.bincount(blk[blk>=0].ravel(), minlength=nT)
        cov[r,c]=cnt/blk.size
cell=np.where(cov.sum(2)>=0.5, cov.argmax(2), -1)
for i in range(nT):
    if not (cell==i).any():
        r,c=np.unravel_index(cov[:,:,i].argmax(),(G,G)); cell[r,c]=i
# 3. outlines in board units (1 unit = 1 square)
S=float(CP)
def contour_paths(mask, eps):
    cs,_=cv2.findContours(mask.astype(np.uint8),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
    out=[]
    for c in cs:
        if cv2.contourArea(c)<30: continue
        a=cv2.approxPolyDP(c,eps,True)[:,0,:]
        out.append('M'+'L'.join(f'{x/S:.3f} {y/S:.3f}' for x,y in a)+'Z')
    return ''.join(out)
coast=contour_paths(terr>=0, 1.0)
terrs=[]
dist_all={}
for i,t in enumerate(T):
    mask=(terr==i)
    path=contour_paths(mask,1.0)
    dt=cv2.distanceTransform(mask.astype(np.uint8),cv2.DIST_L2,5)
    y,x=np.unravel_index(dt.argmax(),dt.shape)
    row=mask[y]; xs=np.where(row)[0]
    # width of the run containing x
    l=x; 
    while l>0 and row[l-1]: l-=1
    rr=x
    while rr<N-1 and row[rr+1]: rr+=1
    cells=[[int(r),int(c)] for r,c in zip(*np.where(cell==i))]
    anchor=max(cells,key=lambda rc: cov[rc[0],rc[1],i])
    terrs.append({'territoryId':t[0],'territoryName':t[1],'territoryAbbr':t[2],'continent':t[3],'landmass':t[4],'value':t[7],
                  'row':anchor[0],'col':anchor[1],'cells':[{'row':r,'col':c} for r,c in cells],
                  'path':path,'label':{'x':round(float((l+rr)/2/S),3),'y':round(float(y/S),3),'w':round(float((rr-l)/S),3),'h':round(float(2*dt.max()/S),3)}})
# 4. borders the player can see
adj=collections.defaultdict(set)
for a,b in [(terr[:-1],terr[1:]),(terr[:,:-1],terr[:,1:])]:
    m=(a!=b)&(a>=0)&(b>=0)
    for x,y in set(zip(a[m].tolist(),b[m].tolist())):
        adj[T[x][0]].add(T[y][0]); adj[T[y][0]].add(T[x][0])
# 5. classic sea routes (decorative): closest points
ROUTES=[('greenland','northwest'),('greenland','quebec'),('greenland','iceland'),('iceland','great_britain'),('iceland','scandinavia'),
 ('great_britain','scandinavia'),('great_britain','northern_europe'),('great_britain','western_europe'),('scandinavia','northern_europe'),
 ('western_europe','north_africa'),('southern_europe','north_africa'),('southern_europe','egypt'),('brazil','north_africa'),
 ('east_africa','madagascar'),('south_africa','madagascar'),('siam','indonesia'),('indonesia','new_guinea'),('indonesia','western_australia'),
 ('new_guinea','eastern_australia'),('new_guinea','western_australia'),('japan','kamchatka'),('japan','mongolia'),('alaska','<west'),('kamchatka','>east')]
idx={t[0]:i for i,t in enumerate(T)}
def pts(i):
    cs,_=cv2.findContours((terr==i).astype(np.uint8),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
    return np.vstack([c[:,0,:] for c in cs])[::3]
routes=[]
for a,b in ROUTES:
    pa=pts(idx[a]).astype(float)
    if b in ('<west','>east'):
        p=pa[pa[:,0].argmin()] if b=='<west' else pa[pa[:,0].argmax()]
        routes.append([round(float(p[0]/S),3),round(float(p[1]/S),3),0 if b=='<west' else G,round(float(p[1]/S),3)]); continue
    pb=pts(idx[b]).astype(float)
    d=((pa[:,None,:]-pb[None,:,:])**2).sum(2); k=np.unravel_index(d.argmin(),d.shape)
    p,q=pa[k[0]],pb[k[1]]
    # trim a little off each end so the dashes start at the coast
    v=q-p; L=np.hypot(*v) or 1; p2=p+v/L*min(4,L*0.1); q2=q-v/L*min(4,L*0.1)
    routes.append([round(float(v),3) for v in (p2[0]/S,p2[1]/S,q2[0]/S,q2[1]/S)])
json.dump({'grid':G,'territories':terrs,'coast':coast,'adjacency':{k:sorted(v) for k,v in adj.items()},'routes':routes,'cells':cell.tolist()},open('out.json','w'))
print('territories', len(terrs), 'coast chars', len(coast))
