#!/usr/bin/env python3
"""Hillshade + surface preview of a baked trail: python3 preview.py t34 out.png [scale]"""
import sys,json,os,numpy as np
from PIL import Image
HERE=os.path.dirname(os.path.abspath(__file__))
D=os.path.join(HERE,"..","..","client","games","rig-hero","data",sys.argv[1])
m=json.load(open(os.path.join(D,"meta.json")))
N=m["near"]["n"];S=m["near"]["size"]
ts=[t for p in m["near"]["packs"] for t in p["tiles"]]
x0=min(t[0] for t in ts);x1=max(t[0] for t in ts)+1;z0=min(t[1] for t in ts);z1=max(t[1] for t in ts)+1
sc=int(sys.argv[3]) if len(sys.argv)>3 else max(1,int(max(x1-x0,z1-z0)*S/2400)+1)
W=(x1-x0)*S//sc;H=(z1-z0)*S//sc
img=np.zeros((H,W,3),np.uint8)+40
COL=np.array([[120,95,70],[170,140,120],[215,190,140],[70,50,35],[240,240,250],[110,140,70],[150,140,125],[60,110,150]],float)
for p in m["near"]["packs"]:
    h=np.asarray(Image.open(os.path.join(D,p["h"]))).astype(float)*m["near"]["q"]
    s=np.asarray(Image.open(os.path.join(D,p["s"])))
    for k,t in enumerate(p["tiles"]):
        r,c=divmod(k,p["cols"])
        hh=h[r*N:(r+1)*N,c*N:(c+1)*N];ss=s[r*N:(r+1)*N,c*N:(c+1)*N]
        gy,gx=np.gradient(hh)
        sh=np.clip(0.75-gx*0.9-gy*0.6,0.15,1.4)
        col=COL[np.minimum(ss[...,0],7)]*sh[...,None]
        col=col*(1-ss[...,1:2]/255*0.5)+np.array([255,255,255])*ss[...,1:2]/255*0.5
        col[...,1]+=ss[...,2]/4
        col=np.clip(col,0,255)[:S:sc,:S:sc]
        a=(t[1]-z0)*S//sc;b=(t[0]-x0)*S//sc
        img[a:a+col.shape[0],b:b+col.shape[1]]=col
Image.fromarray(img).save(sys.argv[2])
print(W,H,"scale",sc)
