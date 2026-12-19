"""Acquire public municipal layers in Madrid Río / Palacio. Staging only."""
import pathlib, json, hashlib, datetime, urllib.request, urllib.parse, concurrent.futures
root=pathlib.Path('palacio-stage')
root.mkdir(exist_ok=True)
bbox='437800,4473400,440300,4475400'
def get(name,url):
    with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'CiviMadrid/0.2 (github.com/Anotonia/CiviMadrid)'}),timeout=45) as r:
        data=r.read(40000000)
    (root/name).write_bytes(data)
    (root/(name+'.meta')).write_text(json.dumps(dict(url=url,at=datetime.datetime.now(datetime.timezone.utc).isoformat(),sha256=hashlib.sha256(data).hexdigest())))
    return data
def layer(item):
    key,layer=item
    base='https://sigma.madrid.es/hosted/rest/services/CARTOGRAFIA/'+layer
    get(key+'-info.json',base+'?f=json')
    args=dict(f='json',geometry=bbox,geometryType='esriGeometryEnvelope',inSR=25830,outSR=25830,spatialRel='esriSpatialRelIntersects',outFields='*',returnGeometry='true')
    ids=json.loads(get(key+'-ids.json',base+'/query?'+urllib.parse.urlencode(dict(args,returnIdsOnly='true'))))['objectIds']
    print(key,len(ids),flush=True)
    for n in range(0,len(ids),800):
        query=urllib.parse.urlencode(dict(args,objectIds=','.join(map(str,ids[n:n+800]))))
        result=json.loads(get(key+'-'+str(n)+'.json',base+'/query?'+query))
        if len(result['features'])!=len(ids[n:n+800]):raise ValueError('incomplete page')
def terrain():
    for host in ['https://servicios.idee.es','https://www.ign.es']:
        try:
            base=host+'/wcs-inspire/mdt?service=WCS&version=2.0.1&request='
            get('cap.xml',base+'GetCapabilities')
            for size in [5,25]:
                data=get('mdt'+str(size)+'.tif',base+'GetCoverage&coverageId=Elevacion25830_'+str(size)+'&format=image/tiff&subset=x(437700,440400)&subset=y(4473300,4475500)')
                if data[:2] in [b'II',b'MM']:return
        except Exception as e: print(e)
    raise RuntimeError('No valid terrain response')
layers={'height':'EDIFICIOS_ALTURAS/MapServer/0','roads':'ANCHO_MEDIO_VIARIO/MapServer/0','parks':'CARTO_MAPAS_BASE/MapServer/4','water':'CARTO_MAPAS_BASE/MapServer/1'}
with concurrent.futures.ThreadPoolExecutor(3) as pool:
    jobs=[pool.submit(terrain)]+[pool.submit(layer,item) for item in layers.items()]
    for job in jobs:
        if job.exception():print('Source unavailable',job.exception())

