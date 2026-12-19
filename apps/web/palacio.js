// Palacio • immutable ETRS89 / UTM 30N cutout. No simulation writes.
const $=id=>document.getElementById(id);
const canvas=document.querySelector('canvas'),dialog=document.querySelector('dialog');
const gl=canvas.getContext('webgl2',{alpha:false,antialias:true});
const offline=window.palacioAssets;
const unpack=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const root='./data/';
async function load(){
  const raw=offline?unpack(offline[0]):new Uint8Array(await (await fetch(root+'palacio.gz')).arrayBuffer());
  const stream=new Blob([raw]).stream();
  const data=await new Response(raw[0]===31?stream.pipeThrough(new DecompressionStream('gzip')):stream).json();
  const photo=new Image();
  photo.src=offline?'data:image/jpeg;base64,'+offline[1]:root+'pnoa2500.jpg';
  await photo.decode();
  if(photo.naturalWidth!==2500||photo.naturalHeight!==2000)throw Error('正射影像尺寸异常');
  return {data,photo};
}
const places=[
  ['王宫','Palacio Real',348,9,636,540,-.37,.69],
  ['皇家剧院','Teatro Real',680,-22,640,395,.68,.67],
  ['西班牙广场','Plaza de España',570,-577,637,690,-.35,.61],
  ['塞戈维亚桥','Puente de Segovia',-382,422,578,650,1.14,.72],
  ['全景','Madrid · 5 km²',0,0,610,2460,-.17,1.1]
];
const programSource=[
`#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec4 detail;
uniform vec3 axisX,axisY,eye,center;
uniform vec2 lens,offset;
uniform float distanceV;
uniform highp int pass;
out vec3 pos,sun;
out vec4 attr;
void main(){
  pos=position; attr=detail;
  sun=vec3((pos.x+.56*pos.y)/2800.+.5,(pos.z-.38*pos.y)/2300.+.5,.75-pos.y/400.);
  vec3 q=position-center;
  float w=distanceV-dot(q,eye);
  gl_Position=pass==1?vec4(sun*2.-1.,1.):vec4(vec2(dot(q,axisX),dot(q,axisY))*lens+offset*w,1.00012*w-1.6,w);
}`,
`#version 300 es
precision highp float;
in vec3 pos,sun;
in vec4 attr;
uniform sampler2D aerial,shadowMap,streets;
uniform highp int pass;
uniform float selected,street;
uniform bool thematic,roadsOn;
out vec4 outColor;
void main(){
  if(pass==1){outColor=vec4(1.);return;}
  vec2 uv=pos.xz/vec2(2500.,2000.)+.5;
  float part=floor(attr.x+.5),h=attr.y;
  vec2 rg=floor(texture(streets,uv).rg*255.+.5);
  float road=rg.x+256.*rg.y;
  if(pass==2){
    float key=part>0.?part:30000.+road;
    outColor=vec4(mod(key,256.)/255.,floor(key/256.)/255.,0.,1.);return;
  }
  vec3 img=texture(aerial,uv).rgb;
  vec3 color=img*1.07+vec3(.045,.037,.026);
  if(part<.5){
    if(thematic)color=mix(color,vec3(.8,.83,.76),.68);
    if(roadsOn && road>0.)color=mix(color,vec3(.98,.77,.44),.57);
    if(street>0. && abs(street-road)<.4)color=vec3(1.,.51,.06);
  }else{
    float fac=attr.z;
    if(fac<.99){
      float pattern=fract(attr.w/3.3);
      float row=fract((pos.y+610.)/3.24);
      float fade=1.-smoothstep(.15,.55,fwidth(attr.w/3.3)+fwidth(row));
      float windows=step(.24,pattern)*step(pattern,.72)*step(.25,row)*step(row,.8)*fade;
      color=mix(vec3(.94,.815,.665),vec3(.99,.93,.8),mod(part,5.)/5.);
      color=mix(color,vec3(.24,.325,.35),windows*.7)*fac;
    }else{
      color=mix(color,vec3(.93,.73,.56),.24);
    }
    if(thematic){
      vec3 a=mix(vec3(1.,.92,.74),vec3(.9,.48,.235),clamp(h/22.,0.,1.));
      vec3 b=mix(vec3(.67,.22,.15),vec3(.24,.18,.29),clamp((h-35.)/70.,0.,1.));
      color=mix(a,b,smoothstep(22.,35.,h))*fac;
    }
    if(abs(selected-part)<.4)color=vec3(.16,.88,.82)*fac;
  }
  float lit=0.;
  for(int i=0;i<2;i++)for(int j=0;j<2;j++){
    float d=texture(shadowMap,sun.xy+(vec2(float(i),float(j))-.5)/2048.).r;
    lit+=.25*step(d+.0025,sun.z);
  }
  color*=mix(vec3(1.04,1.015,.98),vec3(.64,.73,.83),lit);
  outColor=vec4(color,1.);
}`];
function renderer({data,photo}){
  if(!gl)throw Error('此设备需要启用 WebGL 2');
  const program=gl.createProgram();
  programSource.forEach((source,i)=>{
    const sh=gl.createShader(i?gl.FRAGMENT_SHADER:gl.VERTEX_SHADER);
    gl.shaderSource(sh,source);gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(program,sh);
  });
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const u={};
  for(const name of ['axisX','axisY','eye','center','lens','offset','distanceV','pass','aerial','shadowMap','streets','selected','street','thematic','roadsOn'])u[name]=gl.getUniformLocation(program,name);
  function tex(unit,filter){
    const t=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);
    for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,filter);
    for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
    return t;
  }
  tex(0,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,photo);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  tex(1,gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,2500,2000,0,gl.RG,gl.UNSIGNED_BYTE,unpack(data.mask));
  gl.uniform1i(u.aerial,0);gl.uniform1i(u.streets,1);gl.uniform1i(u.shadowMap,2);
  const shadow=tex(2,gl.NEAREST),fb=gl.createFramebuffer();
  gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,2048,2048,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shadow,0);
  gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('阴影缓存不可用');
  gl.bindTexture(gl.TEXTURE_2D,null);
  const dem=unpack(data.elev),parts=data.buildings;
  const terrain=500*400*6;
  const total=terrain+parts.reduce((n,p)=>n+p[6].length+6*p[5].reduce((s,r)=>s+r.length,0),0);
  let vertices=new Float32Array(total*7),at=0;
  function point(x,y,z,id=0,h=0,light=0,l=0){
    vertices[at++]=x;vertices[at++]=y-610;vertices[at++]=z;
    vertices[at++]=id;vertices[at++]=h;vertices[at++]=light;vertices[at++]=l;
  }
  const clamp=(v,l,h)=>Math.max(l,Math.min(v,h));
  function height(x,z){return dem[clamp(z,0,399)*500+clamp(x,0,499)]+500}
  function ground(x,z){
    point(5*x-1250,(height(x,z)+height(x-1,z)+height(x,z-1)+height(x-1,z-1))*.25,5*z-1000);
  }
  for(let z=0;z<400;z++)for(let x=0;x<500;x++){
    ground(x,z);ground(x+1,z);ground(x+1,z+1);
    ground(x,z);ground(x+1,z+1);ground(x,z+1);
  }
  const counts=new Map();
  parts.forEach(([group,oid,base,delta,pts,rings,tris],i)=>{
    const id=i+1,h=delta/100,y=(base+delta)/100;
    counts.set(group,(counts.get(group)||0)+1);
    for(const j of tris)point(pts[j*2]/100,y,pts[j*2+1]/100,id,h,1);
    for(const ring of rings)for(let k=0;k<ring.length;k++){
      const a=ring[k]*2,b=ring[(k+1)%ring.length]*2;
      const x=pts[a]/100,z=pts[a+1]/100,X=pts[b]/100,Z=pts[b+1]/100;
      const len=Math.hypot(X-x,Z-z)||1;
      const shade=.81-.145*((Z-z)*.83+(X-x)*.55)/len;
      const bottom=Math.min(base/100-1,height(Math.floor((x+1250)/5),Math.floor((z+1000)/5))-1,height(Math.floor((X+1250)/5),Math.floor((Z+1000)/5))-1);
      point(x,bottom,z,id,h,shade);point(X,bottom,Z,id,h,shade,len);point(X,y,Z,id,h,shade,len);
      point(x,bottom,z,id,h,shade);point(X,y,Z,id,h,shade,len);point(x,y,z,id,h,shade);
    }
  });
  if(at!==vertices.length)throw Error('模型完整性检查失败');
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);vertices=null;
  gl.vertexAttribPointer(0,3,gl.FLOAT,false,28,0);
  gl.vertexAttribPointer(1,4,gl.FLOAT,false,28,12);
  gl.enableVertexAttribArray(0);gl.enableVertexAttribArray(1);gl.enable(gl.DEPTH_TEST);
  gl.viewport(0,0,2048,2048);gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.uniform1i(u.pass,1);gl.drawArrays(gl.TRIANGLES,0,total);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,shadow);
  let tx,tz,ty,dist,angle,pitch,place,selected=0,street=0,mode=false,roadsOn=false,orbit=false,view;
  function draw(pass=0){
    const W=innerWidth,H=innerHeight,ratio=Math.min(devicePixelRatio,1.55,Math.sqrt(2300000/(W*H)));
    if(canvas.width!==Math.round(W*ratio)||canvas.height!==Math.round(H*ratio)){
      canvas.width=Math.round(W*ratio);canvas.height=Math.round(H*ratio);
    }
    const a=Math.sin(pitch),b=Math.cos(pitch),s=Math.sin(angle),c=Math.cos(angle);
    const f=Math.min(W*.99,H*1.17);
    view={a,b,c,s,k:dist/f};
    gl.uniform3f(u.axisX,c,0,-s);gl.uniform3f(u.axisY,-a*s,b,-a*c);
    gl.uniform3f(u.eye,b*s,a,b*c);gl.uniform3f(u.center,tx,ty-610,tz);
    gl.uniform2f(u.lens,2*f/W,2*f/H);
    gl.uniform2f(u.offset,W>850?-.095:0,W>850?-.05:.086);
    gl.uniform1f(u.distanceV,dist);gl.uniform1i(u.pass,pass);gl.uniform1i(u.thematic,+mode);gl.uniform1i(u.roadsOn,+roadsOn);
    gl.uniform1f(u.selected,selected);gl.uniform1f(u.street,street);
    gl.viewport(0,0,canvas.width,canvas.height);
    if(pass===2)gl.clearColor(0,0,0,1);else gl.clearColor(.88,.9,.865,1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES,0,total);
  }
  let raf=0;
  function schedule(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;draw()})}
  function info(sub,title,stats){$('sub').textContent=sub;$('title').textContent=title;$('stats').textContent=stats}
  function preset(i){
    place=i;selected=street=0;
    const [label,es,x,z,y,d,r,p]=places[i];
    tx=x;tz=z;ty=y;dist=d;angle=r;pitch=p;
    document.querySelectorAll('nav button').forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
    info('MADRID · '+es,label,'5 km² · '+counts.size.toLocaleString('en-US')+' 个建筑编号');
    schedule();
  }
  function pick(x,y){
    gl.disable(gl.DITHER);draw(2);
    const pixel=new Uint8Array(4);
    gl.readPixels(Math.floor(x*canvas.width/innerWidth),canvas.height-1-Math.floor(y*canvas.height/innerHeight),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
    gl.enable(gl.DITHER);
    const key=pixel[0]+256*pixel[1];
    selected=street=0;
    if(key>0&&key<=parts.length){
      selected=key;
      const [group,oid,base,h]=parts[key-1];
      info('ID '+group+' · 分段 '+oid,'市政估高 '+(h/100).toFixed(1)+' m','基底 '+(base/100).toFixed(1)+' m · 顶部 '+((base+h)/100).toFixed(1)+' m');
    }else if(key>30000&&data.roads[key-30000]){
      street=key-30000;
      const [name,width,oid]=data.roads[street];
      info('VIARIO · '+oid,name||'未命名路段',width>0?'市政平均宽度 '+width+' m':'无可用宽度');
    }else info('TERRENO · MDT05','地形与正射影像','点选建筑或打开路网查看街道');
    schedule();
  }
  places.forEach(([label],i)=>{
    const button=document.createElement('button');button.textContent=label;
    button.onclick=()=>preset(i);document.querySelector('nav').append(button);
  });
  const zoom=f=>{dist=clamp(dist*f,135,3800);schedule()};
  $('in').onclick=()=>zoom(.75);$('out').onclick=()=>zoom(1.33);
  $('top').onclick=()=>{pitch=1.5707;angle=0;schedule()};
  $('home').onclick=()=>preset(place);
  $('height').onclick=()=>{mode=!mode;$('legend').hidden=!mode;$('height').setAttribute('aria-pressed',String(mode));schedule()};
  $('roads').onclick=()=>{roadsOn=!roadsOn;$('roads').setAttribute('aria-pressed',String(roadsOn));schedule()};
  let last=0;
  function spin(now){
    if(!orbit)return;
    angle+=Math.min(.1,(now-last)/1000)*.18;last=now;schedule();requestAnimationFrame(spin);
  }
  $('orbit').onclick=()=>{orbit=!orbit;$('orbit').setAttribute('aria-pressed',String(orbit));if(orbit)requestAnimationFrame(spin)};
  const pointers=new Map();
  let tap=false;
  function span(){
    const [a,b]=Array.from(pointers.values());
    return Math.hypot(a.x-b.x,a.y-b.y)||1;
  }
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    if(orbit)$('orbit').click();
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});tap=pointers.size===1;
  };
  canvas.onpointermove=e=>{
    const p=pointers.get(e.pointerId);if(!p||!view)return;
    const dx=e.clientX-p.x,dy=e.clientY-p.y;
    if(tap&&Math.hypot(dx,dy)<4)return;
    tap=false;
    const old=pointers.size===2?span():0;
    p.x=e.clientX;p.y=e.clientY;
    if(old)zoom(old/span());
    if(old||e.shiftKey||e.buttons===2){
      const {a,c,s}=view,k=view.k*(old ? .5 : 1);
      tx=clamp(tx-k*(dx*c+dy*s/a),-1200,1200);
      tz=clamp(tz-k*(-dx*s+dy*c/a),-950,950);
      ty=height(Math.floor((tx+1250)/5),Math.floor((tz+1000)/5));
    }else{angle+=dx*.007;pitch=clamp(pitch+dy*.005,.26,1.5707)}
    schedule();
  };
  canvas.onpointerup=e=>{if(tap)pick(e.clientX,e.clientY);pointers.delete(e.pointerId);tap=false};
  canvas.onpointercancel=e=>{pointers.delete(e.pointerId);tap=false};
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(.001*e.deltaY))};
  addEventListener('keydown',e=>{
    if(dialog.open)return;
    if(e.key==='Home')preset(place);
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){angle+=e.key==='ArrowRight'?.2:-.2;schedule()}
    if(/^[1-5]$/.test(e.key))preset(+e.key-1);
  });
  addEventListener('resize',schedule);
  $('sources').innerHTML=`<h2>王宫与曼萨纳雷斯河谷</h2>
  <p>ETRS89 / UTM 30N · EPSG:25830<br>东坐标 437800–440300 m，北坐标 4473400–4475400 m。2026-12-19 为下载日期，各图层采集时间可能不同。</p>
  <h3>建筑与道路 · Ayuntamiento de Madrid</h3>
  <p>16,501 条分段记录，4,450 个建筑编号。高度来自分段最高点减去建筑基底最低点，不能当作檐口高度或楼层数。修复 ${data.repairs} 个无效多边形后，按轮廓和内院拉伸。窗户、材质和阴影为示意。路网来自 830 条市政道路记录，栅格化至 1 米，均宽由面积和周长推算，并非车道宽度。重叠处显示一条记录。</p>
  <a href="https://geoportal.madrid.es/IDEAM_WBGEOPORTAL/dataset.iam?id=ALTURAS_EDIFICIOS" target="_blank" rel="noopener">市政估高</a>
  <a href="https://sigma.madrid.es/hosted/rest/services/CARTOGRAFIA/ANCHO_MEDIO_VIARIO/MapServer" target="_blank" rel="noopener">道路</a>
  <h3>地形与影像 · IGN / SCNE</h3><p>Obra derivada de MDT05 y PNOA MA · consulta 2026-12-19 · CC BY 4.0 scne.es。5 米地形网格插值，正射影像按 1 米输出，投影至地面和屋顶。桥梁为影像覆盖，未单独重建桥体。地点按钮为近似取景点。此视图不提供开发许可或工程依据。</p>
  <a href="https://servicios.idee.es/wcs-inspire/mdt?service=WCS&version=2.0.1&request=GetCapabilities" target="_blank" rel="noopener">MDT05</a>
  <a href="https://www.ign.es/wms-inspire/pnoa-ma?service=WMS&version=1.3.0&request=GetCapabilities" target="_blank" rel="noopener">PNOA</a>
  <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>
  <button id="manifest">下载源数据清单</button>`;
  $('manifest').onclick=()=>{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify({credit:$('credit').textContent,extent:[437800,4473400,440300,4475400],epsg:25830,sources:data.meta},null,2)],{type:'application/json'}));
    a.download='Palacio-sources.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  };
  $('about').onclick=$('info').onclick=()=>dialog.showModal();
  $('close').onclick=()=>dialog.close();
  preset(0);draw();
  document.body.dataset.ready='true';
}
load().then(renderer).catch(error=>{$('title').textContent='无法加载地图';$('stats').textContent=error.message;console.error(error)});
