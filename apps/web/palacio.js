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
  ['塞戈维亚桥','Puente de Segovia',-382,439,583,206,-.46,.36],
  ['全景','Madrid · 5 km²',0,0,610,2460,-.17,1.1]
];
// Bridge-local metres. Centre and bearing fitted to the municipal viario raster.
// End and centre clear spans from Memoria de Madrid. Intermediate spans
// interpolated symmetrically. Deck, stonework, lanes and traffic are schematic.
const waves=[['早高峰',900,180],['午间',420,820],['散场',650,650]];
const plans=[['混行',740,400],['小客车优先',940,200],['公交优先',500,950]];
function resolveBridge(log){
  let queue=[0,0],score=0,credit=3;
  const rows=[];
  for(const k of log){
    if(!Number.isInteger(k)||k<0||k>2||k>credit||rows.length===3)throw Error('无效的桥梁调度指令');
    const demand=waves[rows.length];
    const need=queue.map((q,i)=>q+demand[i+1]);
    queue=need.map((q,i)=>Math.max(0,q-plans[k][i+1]));
    credit-=k;score+=queue[0]+queue[1];
    rows.push({k,need,queue,score,credit});
  }
  return {queue,score,credit,rows,won:rows.length===3&&score<=300};
}
function bridgeGeometry(dynamic,plan=0,phase=0){
  const v=[];
  const granite=0xd7c5aa,cream=0xffecd0,slate=0x5d656b;
  function vertex(p,col,k){
    const [x,y,z]=p;
    v.push(-382+x-z*.028,y-610,439+z+x*.028,25000,k*(col>>16)/255,k*(col>>8&255)/255,k*(col&255)/255);
  }
  function quad(a,b,c,d,col,k=1){
    for(const p of [a,b,c,a,c,d])vertex(p,col,k);
  }
  function box(x,y,z,w,h,d,col){
    const a=x-w/2,b=x+w/2,l=z-d/2,r=z+d/2,t=y+h;
    quad([a,t,l],[a,t,r],[b,t,r],[b,t,l],col);
    for(const Z of [l,r])quad([a,y,Z],[b,y,Z],[b,t,Z],[a,t,Z],col,Z===r?.88:.65);
    for(const X of [a,b])quad([X,y,l],[X,t,l],[X,t,r],[X,y,r],col,X===b?.68:.95);
  }
  function round(x,y,z,r,R,h,color,n=12){
    const pt=(i,r,Y)=>[x+r*Math.cos(i*2*Math.PI/n),Y,z+r*Math.sin(i*2*Math.PI/n)];
    for(let i=0;i<n;i++)quad(pt(i,r,y),pt(i+1,r,y),pt(i+1,R,y+h),pt(i,R,y+h),color,.83-.16*Math.cos(i*2*Math.PI/n));
  }
  if(dynamic){
    for(const dir of [-1,1]){
      const special=dir*8.6;
      if(plan===2)box(0,585.23,special,164,.015,3.3,0x218b82);
      if(plan===1)for(let i=-75;i<=75;i+=10)box(i,585.23,special,4,.015,.25,0xffbb33);
      for(let lane=0;lane<3;lane++){
        const count=[[5,4,4],[6,6,5],[5,4,3]][plan][lane];
        const speed=[[8,7,6],[9,9,8],[6,6,10]][plan][lane];
        for(let i=0;i<count;i++){
          const bus=lane===2&&(plan===2||i===0);
          const z=dir*(1.8+3.4*lane);
          const x=dir*((phase*speed+i*172/count+lane*19+(dir+1)*7)%172-86);
          const w=bus?10:4.15,d=bus?2.45:1.85;
          const paint=bus?0x177bbd:[0xeee7d7,0xed5344,0x2d4556,0xffb335,0xd1d8da][(i+lane+dir+1)%5];
          box(x,585.35,z,w,bus?1.12:.64,d,paint);
          box(x,585.35+(bus?1.12:.64),z,bus?w-.12:2.55,bus?1.42:.58,d-.16,0x183741);
          box(x,bus?587.89:586.57,z,bus?w:2.45,.14,d-.12,bus?cream:paint);
          if(bus)for(let j=-4;j<=4;j+=2)box(x+j,586.46,z,.105,1.44,d-.08,0xebe2cb);
          for(const s of [-1,1]){
            box(x+s*w*.31,585.25,z,.65,.56,d+.07,0x1e2a2a);
            box(x+dir*w*.5,585.65,z+s*d*.33,.06,.18,.36,0xfff5bb);
          }
        }
      }
    }
    return new Float32Array(v);
  }
  // Each voussoir has its own front, rear and soffit. No opaque wall behind the openings.
  const gap=5.15, spans=Array.from({length:9},(_,i)=>13.22-Math.abs(4-i)*(13.22-10.35)/4);
  const half=(spans.reduce((a,b)=>a+b,0)+gap*8)/2;
  let left=-half;
  const piers=[];
  for(const width of spans){
    const r=width/2,c=left+r;
    const arc=(j,R,z)=>[c-R*Math.cos(j*Math.PI/28),577.24+R*Math.sin(j*Math.PI/28),z];
    for(let i=0;i<28;i++){
      for(const s of [-1,1]){
        const Z=14.85*s,A=arc(i,r,Z),B=arc(i+1,r,Z),C=arc(i+1,r+.66,Z),D=arc(i,r+.66,Z);
        quad(A,B,C,D,i%2?0xa89885:0xc2b09a,s>0?.94:.75);
        quad(D,C,[C[0],584.67,Z],[D[0],584.67,Z],granite,s>0?.94:.73);
      }
      quad(arc(i,r,-14.85),arc(i+1,r,-14.85),arc(i+1,r,14.85),arc(i,r,14.85),0x6a5a4a,.76);
    }
    left+=width;
    if(piers.length<8){
      const x=left+gap/2;piers.push(x);
      box(x,575,0,gap-1.32,9.67,29.7,granite);
      box(x,575,0,gap,2.24,29.7,granite);
    }
    left+=gap;
  }
  for(const s of [-1,1]){
    box(s*(half+4.66),575,0,8,9.67,29.7,granite);
    for(const x of [-half-2,...piers,half+2]){
      const z=14.84*s;
      round(x,575,z,2.05,2.05,3.15,0xb7aa93,s>0?16:4);
      round(x,578.15,z,2.05,.08,1.68,granite,s>0?16:4);
      box(x,578.55,z,1.18,7.88,.96,granite);
      box(x,586.43,z,1.26,.24,1.1,cream);
      for(let j=0;j<8;j++){
        const a=j*Math.PI/8,b=(j+1)*Math.PI/8;
        round(x,587.15-.48*Math.cos(a),z,.48*Math.sin(a),.48*Math.sin(b),.48*(Math.cos(a)-Math.cos(b)),granite);
      }
    }
    if(s===1)box(0,584.65,0,171,.47,30.5,cream);
    box(0,585.12,s*12.98,172,.2,4.24,0xdccbb3);
    box(0,585.2,s*14.8,171,.98,.46,granite);
    box(0,586.18,s*14.8,171,.16,.68,cream);
    for(const x of [-66,-33,0,33,66]){
      box(x,585.32,s*11.52,.13,4.5,.13,0x314542);
      box(x,589.82,s*11.52,.41,.62,.41,0xffe6aa);
      round(x,590.44,s*11.52,.41,.045,.36,0x243633,4);
    }
  }
  // Taper the approach slabs into the sampled banks, including the side faces.
  for(const s of [-1,1]){
    const a=85.5*s,b=106*s;
    for(const [z1,z2,lift,col] of [[-15,-10.9,.12,0xdccbb3],[-10.9,10.9,0,slate],[10.9,15,.12,0xdccbb3]]){
      const A=[a,585.21+lift,z1],B=[a,585.21+lift,z2];
      const C=[b,583.8+lift,z2],D=[b,583.8+lift,z1];
      quad(A,B,C,D,col);
      quad(A,D,[b,577,z1],[a,577,z1],granite,.8);
      quad(B,C,[b,577,z2],[a,577,z2],granite,.87);
    }
    for(const z of [-6.9,-3.5,0,3.5,6.9]){
      quad([a,585.23,z],[a,585.23,z+.13],[b,583.82,z+.13],[b,583.82,z],cream);
    }
  }
  box(0,585.1,0,171,.11,21.8,slate);
  box(0,585.21,0,171,.075,.34,cream);
  for(const z of [-6.9,-3.5,3.5,6.9])for(let x=-84;x<86;x+=6)box(x,585.211,z,3,.014,.12,cream);
  return new Float32Array(v);
}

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
  if(part==25000.){
    outColor=vec4(attr.yzw,1.);return;
  }
  vec3 img=texture(aerial,uv).rgb;
  vec3 color=img*1.07+vec3(.045,.037,.026);
  if(part<.5){
    float dx=pos.x+382.;
    float dz=pos.z-439.-dx*.028;
    if(abs(dx)<75. && abs(dz)<15.6){
      float water=abs(dx)<24.?1.:.68;
      color=mix(vec3(.30,.34,.25),vec3(.135,.28,.28),water)+.018*sin(pos.x*1.6+pos.z*2.7);
      road=0.;
    }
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
  const deck=bridgeGeometry(false);
  const total=deck.length/7+terrain+parts.reduce((n,p)=>n+p[6].length+6*p[5].reduce((s,r)=>s+r.length,0),0);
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
  vertices.set(deck,at);at+=deck.length;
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
  // Keep the depth of the full city when only traffic moves.
  const staticLayer=gl.createFramebuffer();
  const colorTex=tex(3,gl.NEAREST),depthTex=tex(4,gl.NEAREST);
  const copy=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,`#version 300 es
    out vec2 uv;
    void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(uv*2.-1.,0.,1.);}`],
    [gl.FRAGMENT_SHADER,`#version 300 es
    precision highp float;
    uniform highp sampler2D backgroundTex,depthTex;
    in vec2 uv;out vec4 frag;
    void main(){frag=texture(backgroundTex,uv);gl_FragDepth=texture(depthTex,uv).r;}`]]){
    const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);gl.attachShader(copy,sh);
  }
  gl.linkProgram(copy);
  if(!gl.getProgramParameter(copy,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(copy));
  gl.useProgram(copy);
  gl.uniform1i(gl.getUniformLocation(copy,'backgroundTex'),3);
  gl.uniform1i(gl.getUniformLocation(copy,'depthTex'),4);
  gl.useProgram(program);
  let frameKey='',sizeKey='';
  function captureStart(){
    gl.bindFramebuffer(gl.FRAMEBUFFER,staticLayer);
    const w=canvas.width,h=canvas.height;
    if(sizeKey===w+'x'+h)return;
    sizeKey=w+'x'+h;
    gl.activeTexture(gl.TEXTURE3);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,colorTex,0);
    gl.activeTexture(gl.TEXTURE4);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,w,h,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depthTex,0);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('桥梁缓存不可用');
  }
  const carBuffer=gl.createBuffer(),carsVAO=gl.createVertexArray();
  gl.bindVertexArray(carsVAO);gl.bindBuffer(gl.ARRAY_BUFFER,carBuffer);
  gl.vertexAttribPointer(0,3,gl.FLOAT,false,28,0);gl.vertexAttribPointer(1,4,gl.FLOAT,false,28,12);
  gl.enableVertexAttribArray(0);gl.enableVertexAttribArray(1);gl.bindVertexArray(null);
  function paintTraffic(){
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.useProgram(copy);gl.depthFunc(gl.ALWAYS);gl.drawArrays(gl.TRIANGLES,0,3);
    gl.depthFunc(gl.LESS);gl.useProgram(program);
    const traffic=bridgeGeometry(true,choice,clock);
    gl.bindVertexArray(carsVAO);gl.bindBuffer(gl.ARRAY_BUFFER,carBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,traffic,gl.STREAM_DRAW);
    gl.drawArrays(gl.TRIANGLES,0,traffic.length/7);gl.bindVertexArray(null);
  }
  let history=[],choice=0,clock=0,prev=0,motion=!matchMedia('(prefers-reduced-motion: reduce)').matches;
  let movingFrame=0;
  function tick(now){
    movingFrame=0;
    if(place!==3||!motion||dialog.open||$('guide').open)return;
    if(now-prev>48){
      clock+=Math.min(.15,(now-prev)/1000);
      prev=now;schedule();
    }
    movingFrame=requestAnimationFrame(tick);
  }
  function resume(){
    if(!movingFrame&&motion&&place===3)movingFrame=requestAnimationFrame(tick);
    $('pause').textContent=motion?'暂停':'播放';
  }
  dialog.addEventListener('close',resume);
  $('pause').onclick=()=>{motion=!motion;resume()};
  $('arch').onclick=()=>{tx=-382;tz=439;ty=581.4;angle=-.36;pitch=.155;dist=innerWidth>850?118:140;schedule()};
  function dashboard(){
    const state=resolveBridge(history),n=history.length,end=n===3;
    $('round').textContent=end?'三轮结束 · 剩余 '+state.credit+' 点':(n+1)+' / 3　'+waves[n][0]+'　·　剩余 '+state.credit+' 点';
    $('demand').textContent=end?(state.won?'调度达标':'调度未达标'):'本轮新增　小客车 '+waves[n][1]+' 人 / 公交 '+waves[n][2]+' 人';
    $('carry').textContent='已滞留　小客车 '+state.queue[0]+' 人 / 公交 '+state.queue[1]+' 人';
    $('policies').hidden=end;
    $('decide').hidden=end;
    $('undo').disabled=!n;
    if(end){
      $('forecast').textContent='累计 '+state.score+' 人次 · 目标 ≤ 300';
      $('summary').textContent=state.rows.map((r,i)=>waves[i][0]+' '+plans[r.k][0]+' '+(r.queue[0]+r.queue[1])).join('　');
    }else{
      const next=resolveBridge([...history,choice]);
      $('forecast').textContent='预计本轮滞留 '+(next.queue[0]+next.queue[1])+' 人 · 累计 '+next.score+' / 300';
      $('summary').textContent='可送达上限　小客车 '+plans[choice][1]+' 人 / 公交 '+plans[choice][2]+' 人';
    }
    plans.forEach((p,k)=>{
      $('policy'+k).disabled=k>state.credit;
      $('policy'+k).setAttribute('aria-pressed',String(choice===k));
    });
    $('decide').textContent=n===2?'确认并结算':'确认本轮';
    schedule();
  }
  plans.forEach(([label],k)=>{
    const b=document.createElement('button');b.textContent=label+' · '+k;b.id='policy'+k;
    b.onclick=()=>{choice=k;dashboard()};$('policies').append(b);
  });
  $('decide').onclick=()=>{
    if(history.length===3||choice>resolveBridge(history).credit)return;
    history.push(choice);
    if(history.length<3)choice=0;
    dashboard();
  };
  $('undo').onclick=()=>{choice=history.pop()??0;dashboard()};
  $('again').onclick=()=>{history=[];choice=0;dashboard()};
  $('rules').onclick=()=>$('guide').showModal();
  $('guide').addEventListener('close',resume);
  $('guideClose').onclick=()=>$('guide').close();

  function draw(pass=0){
    const W=innerWidth,H=innerHeight,ratio=Math.min(devicePixelRatio,1.55,Math.sqrt(2300000/(W*H)));
    if(canvas.width!==Math.round(W*ratio)||canvas.height!==Math.round(H*ratio)){
      canvas.width=Math.round(W*ratio);canvas.height=Math.round(H*ratio);
    }
    const bridge=place===3&&pass===0;
    if(bridge){
      const key=[W,H,ratio,tx,tz,ty,dist,angle,pitch,mode,roadsOn,selected,street].join();
      if(frameKey===key){gl.uniform1i(u.pass,0);paintTraffic();return}
      frameKey=key;captureStart();
    }
    const a=Math.sin(pitch),b=Math.cos(pitch),s=Math.sin(angle),c=Math.cos(angle);
    const f=Math.min(W*.99,H*1.17);
    view={a,b,c,s,k:dist/f};
    gl.uniform3f(u.axisX,c,0,-s);gl.uniform3f(u.axisY,-a*s,b,-a*c);
    gl.uniform3f(u.eye,b*s,a,b*c);gl.uniform3f(u.center,tx,ty-610,tz);
    gl.uniform2f(u.lens,2*f/W,2*f/H);
    gl.uniform2f(u.offset,place===3?(W>850?-.205:0):(W>850?-.095:0),place===3?(W>850?0:.19):(W>850?-.05:.086));
    gl.uniform1f(u.distanceV,dist);gl.uniform1i(u.pass,pass);gl.uniform1i(u.thematic,+mode);gl.uniform1i(u.roadsOn,+roadsOn);
    gl.uniform1f(u.selected,selected);gl.uniform1f(u.street,street);
    gl.viewport(0,0,canvas.width,canvas.height);
    if(pass===2)gl.clearColor(0,0,0,1);else gl.clearColor(.88,.9,.865,1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES,0,total);
    if(bridge)paintTraffic();
  }
  let raf=0;
  function schedule(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;draw()})}
  function info(sub,title,stats){$('sub').textContent=sub;$('title').textContent=title;$('stats').textContent=stats}
  function preset(i){
    place=i;selected=street=0;frameKey='';
    document.body.classList.toggle('crossing',i===3);
    $('region').textContent=i===3?'塞戈维亚桥　/　交通调度模拟':'马德里 · 王宫与河谷　/　只读探索';
    if(i===3){dashboard();resume()}
    const [label,es,x,z,y,d,r,p]=places[i];
    tx=x;tz=z;ty=y;dist=i===3&&innerWidth<=850?228:d;angle=r;pitch=p;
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
    if(key===25000){preset(3);return}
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
  const zoom=f=>{dist=clamp(dist*f,place===3?62:135,3800);schedule()};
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
    }else{angle+=dx*.007;pitch=clamp(pitch+dy*.005,place===3?.12:.26,1.5707)}
    schedule();
  };
  canvas.onpointerup=e=>{if(tap)pick(e.clientX,e.clientY);pointers.delete(e.pointerId);tap=false};
  canvas.onpointercancel=e=>{pointers.delete(e.pointerId);tap=false};
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(.001*e.deltaY))};
  addEventListener('keydown',e=>{
    if(dialog.open||$('guide').open)return;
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
  <h3>地形与影像 · IGN / SCNE</h3><p>Obra derivada de MDT05 y PNOA MA · consulta 2026-12-19 · CC BY 4.0 scne.es。5 米地形网格插值，正射影像按 1 米输出，投影至地面和屋顶。桥轴参考市政道路及影像。九拱、中央净跨 13.22 米、两端 10.35 米参考市档案。其余跨度、桥高、栏杆与桥下水面均为示意，非实测。交通情景为虚构。地点按钮为近似取景点。此视图不提供开发许可或工程依据。</p>
  <a href="https://www.memoriademadrid.es/view/397291/puente-de-segovia" target="_blank" rel="noopener">桥梁档案</a>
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
  preset(offline && !location.hash?3:0);draw();
  document.body.dataset.ready='true';
}
load().then(renderer).catch(error=>{$('title').textContent='无法加载地图';$('stats').textContent=error.message;console.error(error)});
