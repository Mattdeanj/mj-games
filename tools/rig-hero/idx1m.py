# Build an index of every USGS 3DEP 1 m DEM tile: (zone,x,y) -> keys
import requests,re,json,os,concurrent.futures as cf
B="https://prd-tnm.s3.amazonaws.com/"
def ls(prefix,delim=None):
    out=[];tok=None
    while True:
        p={"list-type":"2","prefix":prefix}
        if delim:p["delimiter"]=delim
        if tok:p["continuation-token"]=tok
        for a in range(5):
            try:
                t=requests.get(B,params=p,timeout=60,verify=os.path.expanduser('~/.ccr/ca-bundle.crt') if os.path.exists(os.path.expanduser('~/.ccr/ca-bundle.crt')) else True).text;break
            except Exception as e: err=e
        else: raise err
        out+=re.findall(r"<Prefix>([^<]+)</Prefix>" if delim else r"<Key>([^<]+)</Key>",t)
        m=re.search(r"<NextContinuationToken>([^<]+)",t)
        if not m:break
        tok=m.group(1)
    return out
projs=[p for p in ls("StagedProducts/Elevation/1m/Projects/","/") if p.count("/")==5]
print(len(projs),flush=True)
def one(p):
    return [k for k in ls(p+"TIFF/") if k.endswith(".tif")]
idx={}
with cf.ThreadPoolExecutor(24) as ex:
    for ks in ex.map(one,projs):
        for k in ks:
            m=re.search(r"USGS_1[mM]_(\d+)_x(\d+)y(\d+)_",k)
            if m: idx.setdefault("%s_%s_%s"%m.groups(),[]).append(k); continue
            # older projects leave the UTM zone out of the name: filed under zone 0, checked when the tile is opened
            m=re.search(r"USGS_one_meter_x(\d+)y(\d+)_",k)
            if m: idx.setdefault("0_%s_%s"%m.groups(),[]).append(k)
json.dump(idx,open("idx1m.json","w"))
print(len(idx))
