from pathlib import Path
import base64,gzip,json,hashlib
import sys,re,subprocess
repo=Path(__file__).resolve().parents[2]
web=repo/'apps/web'
local=not (web/'index.html').exists()
if local:web=Path('.')
assetsDir=web/'public/data' if not local else web
game=(web/('rio.html' if local else 'index.html')).read_text()
gamecss=game.split('<style>')[1].split('</style>')[0]
gamebody=game.split('</style>')[1].split('<script')[0].replace('href="./palacio.html"','href="#map"')
if local:
    engine=Path('engine.js').read_text()
else:
    files=['campaign','index','fixtures','geography']
    ts='\n'.join(re.sub(r'^import [^;]+;|^export \{[^;]+;|^export ','',(repo/('packages/sim-core/src/'+name+'.ts')).read_text(),flags=re.M) for name in files)
    engine=subprocess.check_output(['node','-e',"console.log(require('node:module').stripTypeScriptTypes(require('fs').readFileSync(0,'utf8')))"],input=ts,text=True)
src=(web/'rio.js').read_text().split('\n',3)[3].replace('<a href="./classic.html">原版与 Madrid Explore</a>','')
page=(web/'palacio.html').read_text().replace('href="./" id="game"','href="#rio" id="game"')
scene=(web/'palacio.js').read_text()
def encode(name):return base64.b64encode(Path(name).read_bytes()).decode()
photo=Path('ortho/pnoa2500.jpg') if local else assetsDir/'pnoa2500.jpg'
geodata=json.loads(gzip.decompress((assetsDir/'palacio.gz').read_bytes()))
assert hashlib.sha256(photo.read_bytes()).hexdigest()==geodata['meta']['pnoa2500.jpg']['sha256']
assets=[encode(assetsDir/'palacio.gz'),encode(photo)]
scripts="""<script type="module">
addEventListener('hashchange',()=>location.reload());
if(location.hash==='#rio'){
 document.querySelector('style').textContent="""+json.dumps(gamecss)+""";
 document.body.innerHTML="""+json.dumps(gamebody)+""";
 document.title='CiviMadrid · 河畔新城';
 """+engine+'\nconst rules=SYNTHETIC_PARAMS;\n'+src+"""
}else{
 window.palacioAssets="""+json.dumps(assets)+""";
 """+scene+"""
}
</script>"""
out=page.replace('<script type="module" src="./palacio.js"></script>',scripts)
assert out.count('</script>')==1 and 'href="./' not in out
dest=Path(sys.argv[1] if len(sys.argv)>1 else 'CiviMadrid-Palacio-3D.html')
dest.write_text(out)
print(hashlib.sha256(dest.read_bytes()).hexdigest())
if local:Path('combined.mjs').write_text(scripts.split('type="module">')[1].split('</script>')[0])

