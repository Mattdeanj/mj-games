# Overture transportation segments inside bounding boxes, read straight from the public S3 bucket over HTTPS.
import requests,re,sys,json,io,pickle,os,concurrent.futures as cf
import fsspec,pyarrow.parquet as pq,pyarrow.compute as pc,pyarrow as pa
REL="release/2026-12-16.0/"
B="https://overturemaps-us-west-2.s3.amazonaws.com/"
def ls(prefix):
    out=[];tok=None
    while True:
        p={"list-type":"2","prefix":prefix}
        if tok:p["continuation-token"]=tok
        t=requests.get(B,params=p,timeout=60).text
        out+=re.findall(r"<Key>([^<]+)</Key><LastModified>[^<]+</LastModified><ETag>[^<]+</ETag>(?:<ChecksumAlgorithm>[^<]+</ChecksumAlgorithm>)*(?:<ChecksumType>[^<]+</ChecksumType>)?<Size>(\d+)",t)
        m=re.search(r"<NextContinuationToken>([^<]+)",t)
        if not m:break
        tok=m.group(1)
    return out
def scan(theme,typ,boxes,cols,cache):
    """boxes: {name:(w,s,e,n)} -> {name: [rows]}"""
    if os.path.exists(cache): return pickle.load(open(cache,'rb'))
    files=ls(REL+f"theme={theme}/type={typ}/")
    print(len(files),"files",file=sys.stderr)
    fs=fsspec.filesystem("https")
    def one(f):
        key,size=f
        res={k:[] for k in boxes}
        for attempt in range(4):
            try:
                with fs.open(B+key,block_size=4<<20,cache_type="readahead") as fh:
                    pf=pq.ParquetFile(fh)
                    md=pf.metadata
                    sch=md.schema.to_arrow_schema()
                    # locate bbox columns
                    names=[md.row_group(0).column(i).path_in_schema for i in range(md.num_columns)]
                    ix={n:names.index("bbox."+n) for n in("xmin","xmax","ymin","ymax")}
                    for rg in range(md.num_row_groups):
                        g=md.row_group(rg)
                        st={n:g.column(i).statistics for n,i in ix.items()}
                        x0,x1,y0,y1=st["xmin"].min,st["xmax"].max,st["ymin"].min,st["ymax"].max
                        hit=[k for k,(w,s,e,n) in boxes.items() if x0<e and x1>w and y0<n and y1>s]
                        if not hit: continue
                        t=pf.read_row_group(rg,columns=cols+["bbox"])
                        bb=t.column("bbox").combine_chunks()
                        xmin,xmax,ymin,ymax=[bb.field(n) for n in("xmin","xmax","ymin","ymax")]
                        for k in hit:
                            w,s,e,n=boxes[k]
                            m=pc.and_(pc.and_(pc.less(xmin,e),pc.greater(xmax,w)),pc.and_(pc.less(ymin,n),pc.greater(ymax,s)))
                            res[k]+=t.filter(m).drop_columns(["bbox"]).to_pylist()
                return res
            except Exception as ex:
                err=ex
        print("FAIL",key,err,file=sys.stderr);return res
    out={k:[] for k in boxes}
    with cf.ThreadPoolExecutor(12) as ex:
        for i,r in enumerate(ex.map(one,files)):
            for k,v in r.items(): out[k]+=v
            if i%20==0: print(i,file=sys.stderr,flush=True)
    pickle.dump(out,open(cache,'wb'))
    return out
if __name__=="__main__":
    r=scan("transportation","segment",{"moab":(-109.56,38.56,-109.47,38.62)},["id","subtype","class","subclass","names","geometry","road_surface"],"moab.pkl")
    import collections
    print(len(r["moab"]))
    print(collections.Counter((x["class"],(x["names"] or {}).get("primary")) for x in r["moab"]).most_common(50))
