"""Build the read-only Madrid terrain and cadastral-style scene. Run with GDAL 3, GEOS >=3.10, numpy."""
from geom import *
from pathlib import Path
import numpy as np, json, hashlib, gzip, base64, sys
gdal.UseExceptions()
ogr.UseExceptions()
root=Path(sys.argv[1] if len(sys.argv)>1 else 'gis')
meta={}
def checked(name):
    m=json.loads((root/(name+'.meta')).read_bytes())
    raw=(root/name).read_bytes()
    assert hashlib.sha256(raw).hexdigest()==m['sha256']
    meta[name]=dict(m,url=m['url'].split('&objectIds=')[0])
    return raw
def features(k):
    query=json.loads(checked(k+'-ids.json'))
    ids=set(query['objectIds']);key=query['objectIdFieldName']
    seen=set()
    for path in sorted(root.glob(k+'-[0-9]*.json')):
        page=json.loads(checked(path.name))
        assert page['spatialReference']['wkid']==25830
        for f in page['features']:
            oid=f['attributes'][key]
            assert oid in ids and oid not in seen
            seen.add(oid)
            yield f
    assert ids==seen
    print(k,'complete',len(ids))
def polygons(g):
    if g.IsEmpty():return
    if g.GetGeometryName()=='POLYGON':yield g
    elif g.GetGeometryName() in ('MULTIPOLYGON','GEOMETRYCOLLECTION'):
        for p in g:yield from polygons(p)
def makepoly(rings):
    poly=ogr.Geometry(ogr.wkbPolygon)
    for coords in rings:
        r=ogr.Geometry(ogr.wkbLinearRing)
        for x,y in coords:r.AddPoint_2D(x,y)
        poly.AddGeometry(r)
    return poly
def vertices(g):
    points=[];index={};loops=[];tri=[]
    for ring in g:
        loop=[]
        for x,y in ring.GetPoints()[:-1]:
            if (x,y) not in index:
                index[x,y]=len(points)//2
                points.extend([round((x-439050)*100),round((4474400-y)*100)])
            loop.append(index[x,y])
        loops.append(loop)
    mesh=triangulate(g)
    assert abs(mesh.GetArea()-g.GetArea())<.01
    for t in mesh:
        for pt in t.GetGeometryRef(0).GetPoints()[:3]:tri.append(index[pt[:2]])
    return points,loops,tri
clip=ogr.CreateGeometryFromWkt('POLYGON ((437800 4473400,440300 4473400,440300 4475400,437800 4475400,437800 4473400))')
buildings=[];repairs=0;outside=0
for f in features('height'):
    a=f['attributes']
    g=makepoly(f['geometry']['rings'])
    if not g.IsValid():g=g.MakeValid();repairs+=1
    if not clip.Contains(g):g=g.Intersection(clip)
    if g.IsEmpty():outside+=1;continue
    for p in polygons(g):
        if p.GetArea()<.001:continue
        assert abs(a['Z_EDIFICIO_CAMBIO_ALTURA']-a['Z_EDIFICIO_HUELLA']-a['ALTURA'])<.01
        buildings.append([a['ID_3D'],a['OBJECTID'],round(a['Z_EDIFICIO_HUELLA']*100),round(a['ALTURA']*100),*vertices(p)])
print('parts',len(buildings),'unique',len(set(b[0] for b in buildings)),'fixed',repairs,'outside',outside)
# Polygonal street extent sampled on a 1 m grid, including disjoint components.
roads=[None]
ds=ogr.GetDriverByName('Memory').CreateDataSource('')
layer=ds.CreateLayer('vias',geom_type=ogr.wkbPolygon)
layer.CreateField(ogr.FieldDefn('seq',ogr.OFTInteger))
for f in features('roads'):
    a=f['attributes']
    roads.append([a['VIAS'],round(a['Ancho_medio'] or 0,1),a['OBJECTID_1']])
    feat=ogr.Feature(layer.GetLayerDefn());feat.SetField('seq',len(roads)-1)
    feat.SetGeometry(makepoly(f['geometry']['rings']));layer.CreateFeature(feat)
grid=gdal.GetDriverByName('MEM').Create('',2500,2000,1,gdal.GDT_UInt16)
grid.SetGeoTransform((437800,1,0,4475400,0,-1))
gdal.RasterizeLayer(grid,[1],layer,options=['ATTRIBUTE=seq'])
mask=grid.ReadAsArray().astype('<u2')
checked('mdt5.tif')
checked('pnoa2500.jpg')
dem=gdal.Open(str(root/'mdt5.tif'))
assert dem.GetGeoTransform()==(437700,5,0,4475500,0,-5) and dem.GetSpatialRef().GetAuthorityCode(None)=='25830'
elev=dem.ReadAsArray()[20:420,20:520]
assert elev.shape==(400,500) and 500<elev.min()<elev.max()<750
print('DEM',elev.min(),elev.max(),'street pixels',np.count_nonzero(mask))
blob=lambda data:base64.b64encode(data).decode()
out=dict(buildings=buildings,roads=roads,elev=blob((elev-500).astype('uint8').tobytes()),mask=blob(mask.tobytes()),meta=meta,repairs=repairs)
Path('palacio.gz').write_bytes(gzip.compress(json.dumps(out,separators=(',',':'),ensure_ascii=False).encode(),6,mtime=0))
