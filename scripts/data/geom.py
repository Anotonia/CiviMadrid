from osgeo import ogr,gdal
import ctypes as C,ctypes.util
L=C.CDLL(ctypes.util.find_library("geos_c"))
P=C.c_void_p
def bind(name,ret,*args):
    f=getattr(L,name); f.restype=ret; f.argtypes=args
    return f
bind('initGEOS',None,P,P)(None,None)
load=bind('GEOSGeomFromWKB_buf',P,C.c_char_p,C.c_size_t)
cdt=bind('GEOSConstrainedDelaunayTriangulation',P,P)
wkb=bind('GEOSGeomToWKB_buf',P,P,C.POINTER(C.c_size_t))
destroy=bind('GEOSGeom_destroy',None,P)
release=bind('GEOSFree',None,P)
def triangulate(g):
    data=bytes(g.ExportToWkb())
    geom=load(data,len(data))
    triangles=cdt(geom)
    destroy(geom)
    if not triangles:raise ValueError('triangulation failed')
    n=C.c_size_t()
    buf=wkb(triangles,C.byref(n))
    result=ogr.CreateGeometryFromWkb(C.string_at(buf,n.value))
    release(buf);destroy(triangles)
    return result
if __name__=='__main__':
    print(triangulate(ogr.CreateGeometryFromWkt('POLYGON ((0 0,1 0,1 1,0 1,0 0))')))

