import {createSyntheticWorld,SYNTHETIC_PARAMS as rules} from '../../packages/sim-core/src/fixtures';
import {evaluateCampaign,canonicalStateHash} from '../../packages/sim-core/src/index';
import {reduceWorldWithGeography,replayWithGeography} from '../../packages/sim-core/src/geography';

const $=id=>document.getElementById(id);
const canvas=document.querySelector('canvas'), dialog=document.querySelector('dialog');
const gl=canvas.getContext('webgl',{antialias:true,alpha:true});
if(!gl){
  dialog.textContent='此设备无法启动 WebGL。请在支持硬件加速的浏览器中打开。';
  dialog.showModal();
  throw Error('WebGL unavailable');
}
// Perspective city renderer. Static district, building sites and traffic use separate buffers.
const program=gl.createProgram();
function shader(type,source){
  const s=gl.createShader(type);
  gl.shaderSource(s,source);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
  gl.attachShader(program,s);
}
shader(gl.VERTEX_SHADER,`
attribute vec3 p, rgb;
attribute float material;
uniform vec3 rightV, upV, eyeV, target;
uniform vec2 lens, offset;
uniform float distanceV, pass, tick;
varying vec3 color, pos, sun;
varying float kind, depthV;
void main(){
  pos=p;
  if(material>9.5){
    float dir=material<40.?1.:-1.;
    float center=material-(dir>0.?20.:60.);
    pos.z+=mod(center+tick*dir*.42+8.,16.)-8.-center;
  }
  color=rgb;kind=material;
  sun=vec3((pos.x+.68*pos.y)/16.+.5,(pos.z-.39*pos.y)/16.+.5,.75-pos.y*.14);
  vec3 q=pos-target;
  float w=distanceV-dot(q,eyeV);
  depthV=w;
  gl_Position=pass>.5?vec4(sun*2.-1.,1.):vec4(vec2(dot(q,rightV),dot(q,upV))*lens+offset*w,1.008*w-.36,w);
}`);
shader(gl.FRAGMENT_SHADER,`
precision highp float;
varying vec3 color,pos,sun;
varying float kind,depthV;
uniform float pass,tick,night,distanceV;
uniform sampler2D shadows;
void main(){
  if(pass>.5){
    float z=gl_FragCoord.z*255.;
    gl_FragColor=vec4(floor(z)/255.,fract(z),0.,1.);return;
  }
  vec3 c=color;
  float shade=0.;
  if(max(abs(sun.x-.5),abs(sun.y-.5))<.499){
    for(int i=0;i<2;i++)for(int j=0;j<2;j++){
      vec2 uv=sun.xy+(vec2(float(i),float(j))-.5)/1536.;
      vec2 z=texture2D(shadows,uv).rg;
      shade+=.25*step(z.x+z.y/255.+.0017,sun.z);
    }
  }
  if(kind>.5 && kind<1.5){
    float ripple=sin(pos.x*39.+pos.z*28.+tick*1.6)+sin(pos.z*89.-tick*2.+3.*sin(pos.x*9.));
    c+=vec3(.17,.17,.13)*smoothstep(1.46,2.,ripple);
    c+=.04*sin(pos.z*24.+pos.x*3.+tick);
  }
  vec3 day=c*mix(vec3(1.05,1.,.94),vec3(.65,.73,.84),shade);
  vec3 dusk=c*vec3(.26,.39,.61)*(1.-shade*.33);
  if(kind>1.5&&kind<2.5)dusk=vec3(1.,.79,.4);
  if(pos.y<.07 && kind<.5){
    vec2 grid=mod(vec2(abs(pos.x)-.92,pos.z+.45)+.6,1.2)-.6;
    if(abs(pos.x)>1.05)dusk+=vec3(.39,.21,.045)*exp(-dot(grid,grid)*44.);
    else dusk+=vec3(.42,.24,.065)*exp(-pow(abs(fract(pos.z+.5)-.5),2.)*52.);
  }
  if(kind>2.5&&kind<3.5){day=c;dusk=c*.91;}
  vec3 lit=mix(day,dusk,night);
  float fog=smoothstep(distanceV*.42,distanceV*.42+13.,depthV-distanceV*.65);
  gl_FragColor=vec4(mix(lit,mix(vec3(1.,.91,.77),vec3(.16,.24,.39),night),fog),1.);
}`);
gl.linkProgram(program);
if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
gl.useProgram(program);
gl.enable(gl.DEPTH_TEST);
const uniforms={};
for(const name of ['rightV','upV','eyeV','target','lens','offset','distanceV','pass','tick','night'])
  uniforms[name]=gl.getUniformLocation(program,name);
const attrs=['p','rgb','material'].map(n=>gl.getAttribLocation(program,n));
attrs.forEach(a=>gl.enableVertexAttribArray(a));
const surface=gl.createFramebuffer(),depthBuffer=gl.createRenderbuffer(),texture=gl.createTexture();
const res=Math.min(innerWidth<761?1024:1536,gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
gl.bindFramebuffer(gl.FRAMEBUFFER,surface);
gl.bindTexture(gl.TEXTURE_2D,texture);
for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);
for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,res,res,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
gl.bindRenderbuffer(gl.RENDERBUFFER,depthBuffer);
gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,res,res);
gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depthBuffer);
if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Shadow framebuffer');
const layer=()=>({buffer:gl.createBuffer(),count:0});
const city=layer(),sites=layer(),traffic=layer();
let mesh=[],seed=58;
function upload(b){
  gl.bindBuffer(gl.ARRAY_BUFFER,b.buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh),gl.STATIC_DRAW);
  b.count=mesh.length/7;mesh=[];
}
function paint(b){
  gl.bindBuffer(gl.ARRAY_BUFFER,b.buffer);
  attrs.forEach((a,i)=>gl.vertexAttribPointer(a,i===2?1:3,gl.FLOAT,false,28,i*12));
  gl.drawArrays(gl.TRIANGLES,0,b.count);
}
function sunlight(){
  gl.bindTexture(gl.TEXTURE_2D,null);
  gl.bindFramebuffer(gl.FRAMEBUFFER,surface);
  gl.viewport(0,0,res,res);
  gl.clearColor(1,1,1,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.uniform1f(uniforms.pass,1);
  paint(city);paint(sites);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.uniform1f(uniforms.pass,0);
}
function rand(){seed=seed*16807%2147483647;return seed/2147483647}
function pick(a){return a[Math.floor(rand()*a.length)]}
function face(a,b,c,col,k=1,m=0){
  const r=(col>>16)*k/255,g=(col>>8&255)*k/255,h=(col&255)*k/255;
  for(const p of [a,b,c])mesh.push(p[0],p[1],p[2],r,g,h,m);
}
function quad(a,b,c,d,col,k=1,m=0){
  face(a,b,c,col,k,m);face(c,d,a,col,k,m);
}
function box(x,y,z,w,h,d,col,n=4,t=1,m=0,dx=0,dz=0){
  const ring=(i,f,b)=>{
    const a=2*Math.PI*(i+.5)/n,r=n===4?Math.SQRT1_2:.5;
    return [x+Math.cos(a)*w*r*f+(b?dx:0),y+b,z+Math.sin(a)*d*r*f+(b?dz:0)];
  };
  for(let i=0;i<n;i++){
    const a=ring(i,1,0),b=ring(i+1,1,0),c=ring(i+1,t,h),e=ring(i,t,h);
    const k=.815+.17*Math.sin(2*Math.PI*(i+1)/n-1);
    quad(a,b,c,e,col,k,m);face(e,c,[x+dx,y+h,z+dz],col,1,m);
  }
}
function tile(x,y,z,w,d,c,m=0){
  const a=w/2,b=d/2;
  quad([x-a,y,z-b],[x+a,y,z-b],[x+a,y,z+b],[x-a,y,z+b],c,1,m);
}
const ivory=0xffefcf,glass=0x375364,clay=0xd46441,gold=0xffbd42;
function tree(x,z,h=.36,y=.035){
  const c=pick([0x66904b,0x88af45,0x427958,0x9dae40,0x4c9352]);
  const w=h*(rand()<.22 ? .28:.65);
  box(x,y,z,.034,h*.43,.034,0x785038);
  box(x,y+h*.27,z,w*.63,h*.36,w*.63,c,6,1.58);
  box(x,y+h*.63,z,w,h*.43,w,c,6,.24);
}
function apartment(x,z,w,d,f,detail,base=.055){
  const h=f*.123,c=pick([0xeab181,0xffe6bc,0xe89a6d,0xf5c982,0xfff0cc,0xf7dcb2]);
  const roof=pick([clay,0xc35334,0xe27949,0xb04631,0xc66841]);
  box(x,base,z,w,h,d,c);
  if(detail){
    for(let i=0;i<f;i++){
      const y=base+.052+i*.123;
      for(let j=-1;j<=1;j++){
        const a=x+j*w*.31,b=z+j*d*.31;
        const light=rand()<.38?2:0;
        for(const s of [-1,1]){
          const X=x+s*(w/2+.001),Z=z+s*(d/2+.001);
          quad([a-.026,y-.032,Z],[a+.026,y-.032,Z],[a+.026,y+.032,Z],[a-.026,y+.032,Z],glass,1,light);
          quad([X,y-.032,b-.026],[X,y-.032,b+.026],[X,y+.032,b+.026],[X,y+.032,b-.026],glass,1,light);
        }
      }
      if(i%2===1)box(x,y-.04,z,w+.023,.014,d+.023,ivory);
    }
    box(x,base+h,z,w+.035,.023,d+.035,ivory);
    box(x+.09,base+h+.058,z,.052,.095,.063,c);
  }
  box(x,base+h+(detail ? .023:0),z,w+.03,.085,d+.03,roof,4,.63);
}
function towers(x,z,index){
  const h=[1.78,2.4,1.99,2.18][index];
  box(x,.04,z,.53,h,.52,index%2?0x58849b:0x366179);
  for(let i=0;i<h-.07;i+=.102)box(x,.05+i,z,.545,.016,.535,0xc3e1da);
  for(const s of [-1,1])box(x+s*.247,.05,z,.05,h+.08,.55,0xd3dad1);
  box(x,h+.04,z,.52,.06,.52,ivory);
  box(x,h+.1,z,.29,.12,.32,glass);
}
function cathedral(x,z){
  box(x,.05,z,.92,.4,.69,0xf4cb99);
  box(x,.45,z,.97,.135,.74,clay,4,.65);
  for(const s of [-1,1]){
    const a=x+s*.36;
    box(a,.05,z+.29,.2,.65,.2,ivory);
    box(a,.7,z+.29,.24,.07,.24,0x556975);
    box(a,.77,z+.29,.2,.34,.2,0x466573,4,.06);
    box(a,.55,z+.394,.082,.107,.01,glass);
  }
  for(let j=-2;j<=2;j++)box(x+j*.105,.05,z+.395,.046,.37,.056,ivory);
  box(x,.43,z+.39,.56,.14,.12,ivory,4,.09);
  box(x,.55,z,.52,.2,.52,ivory,16);
  box(x,.75,z,.59,.22,.59,0x468478,16,.8);
  box(x,.97,z,.472,.14,.472,0x559988,16,.29);
  box(x,1.11,z,.13,.115,.13,ivory,8);
  box(x,1.225,z,.16,.17,.16,0x346458,8,.08);
  box(x,1.395,z,.026,.13,.026,gold);
}
const river=z=>.21*Math.sin(z*.84)-.09;
function bridge(z,arch){
  box(0,.01,z,2.62,.075,.29,0xe2c69a);
  tile(0,.087,z,2.62,.235,0x99938c);
  for(const s of [-1,1]){
    const Z=z+s*.139;
    box(0,.085,Z,2.58,.055,.03,ivory);
    for(let i=-6;i<=6;i++){
      const x=i*.137,h=arch ? .47*(1-(i/6)**2):.035;
      if(arch){
        box(x,.125,Z,.014,h+.028,.016,0xe7ede8);
        if(i<6)box(x,.125+h,Z,.046,.47*((i/6)**2-((i+1)/6)**2),.04,ivory,4,1,0,.137);
      }else if(i%3===0){
        box(x,-.1,Z,.075,.29,.07,0xd9b285);
        box(x,.19,Z,.065,.09,.065,ivory,6,.36,2);
      }
    }
  }
}
const plots=[[1.66,1.2],[-1.66,-1.2],[-2.86,0],[2.86,0],[-2.86,-2.4],[1.66,-2.4],[-1.66,2.4],[1.66,2.4],[2.86,-2.4]];
const id=i=>'synthetic-'+i;
const geo=new Map(plots.map((p,i)=>[id(i),{id:id(i),terrain:'urban',buildable:true}]));
const initial={...createSyntheticWorld(2026,plots.length),sourceSnapshotHash:'rio-diorama-v1'};
let world=initial,log=[],selected=0,choice=0;
function district(){
  for(const s of [-1,1]){
    tile(s*10,-.01,0,18,40,0x898680);
    for(let i=-65;i<65;i++){
      const z=i*.25;
      const strip=(a,b,y,c,m=0)=>{
        const pt=(Z,w)=>[w===1.06?s*w:river(Z)+s*w,y,Z];
        quad(pt(z,a),pt(z,b),pt(z+.25,b),pt(z+.25,a),c,1,m);
      };
      strip(0,.505,-.09,0x39afa9,1);
      strip(.505,.61,.018,0xf3d7ab);
      strip(.61,1.06,.02,0x9fbd63);
      const bank=Z=>river(Z)+s*.505;
      quad([bank(z),-.09,z],[bank(z),.018,z],[bank(z+.25),.018,z+.25],[bank(z+.25),-.09,z+.25],0xc8a67e);
      if(Math.abs(z)<8&&i%2===0){
        tree(river(z)+s*.716,z,.22+rand()*.23,.02);
        if(i%4===0){
          const X=river(z)+s*.55;
          box(X,.018,z,.012,.16,.012,0x405053);
          box(X,.178,z,.038,.057,.038,0xffdd85,6,1,2);
        }
      }
    }
    for(let j=-11;j<=11;j++){
      const z=j*1.2;
      for(let i=0;i<11;i++){
        const x=s*(1.66+i*1.2),near=Math.hypot(x,z)<5.9;
        const plot=plots.some(([a,b])=>Math.abs(a-x)<.01&&Math.abs(z-b)<.01);
        box(x,0,z,.991,.045,.991,0xe7d2af);
        if(near){
          box(x+.46,.045,z-.45,.012,.18,.012,0x405053);
          box(x+.46,.225,z-.45,.051,.035,.051,0xffda85,6,1,2);
          for(let k=-2;k<=2;k++)tile(x+s*.6,.001,z+k*.22,.009,.12,ivory);
          for(let k=-2;k<=2;k++)tile(x+k*.039,.002,z+.55,.02,.095,ivory);
        }
        if(plot)continue;
        if(j===-5&&i<=1){towers(x,z,i+(s>0?2:0));continue}
        if(j===0&&i===0&&s===1){cathedral(x,z);continue}
        if((j===1&&s<0&&i<2)||rand()<.14){
          tile(x,.046,z,.94,.94,0x9abd63);
          if(near){
            tile(x,.048,z,.097,.94,0xf3d2a4);
            for(let k=0;k<8;k++)tree(x+(k%2?1:-1)*(.13+.24*rand()),z+.73*rand()-.36,.26+.29*rand(),.05);
          }
          continue;
        }
        if(!near){
          apartment(x,z,.83,.8,2+Math.floor(rand()*5),false);
          continue;
        }
        for(const a of [-1,1]){
          apartment(x+a*.214,z-.17,.385,.43,2+Math.floor(rand()*4),true);
          apartment(x+a*.214,z+.225,.372,.304,1+Math.floor(rand()*3),true);
          tree(x+a*.32,z+.437,.22+rand()*.15,.049);
        }
      }
    }
  }
  for(let i=-4;i<=4;i++)bridge(i*3.6+.6,i===0);
  upload(city);
  for(const s of [-1,1])for(const x of [-3.46,-2.26,2.26,3.46])for(let i=0;i<7;i++){
    const z=i*2.28+rand()*1.23,X=x+s*.047,m=(s>0?20:60)+z;
    box(X,.008,z,.071,.047,.147,pick([0xfffaf0,0xdb4129,0x35526b,0xffb120]),4,1,m);
    box(X,.055,z,.063,.029,.083,0x435369,4,.86,m);
  }
  upload(traffic);
}
district();
function facility(x,z,k,ghost){
  const light=ghost?0x9fe5dc:ivory,dark=ghost?0x33988c:0x265679;
  if(k==='water_reuse'){
    for(const a of [-.206,.206]){
      box(x+a,.075,z+.105,.386,.174,.386,light,20);
      box(x+a,.249,z+.105,.329,.009,.329,0x33b8cb,20);
      box(x+a,.262,z+.105,.024,.016,.36,light);
      box(x+a,.264,z+.105,.06,.025,.06,dark,8);
    }
    box(x,.08,z-.22,.68,.26,.216,light);
    box(x,.34,z-.22,.71,.039,.234,dark);
    for(let i=-2;i<=2;i++)box(x+i*.118,.14,z-.107,.072,.135,.014,dark);
  }else if(k==='solar'){
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
      const X=x+a*.268,Z=z+b*.26;
      box(X,.08,Z,.04,.113,.048,light);
      for(let j=0;j<3;j++)for(let i=0;i<3;i++){
        const u=X-.12+i*.081,v=Z-.11+j*.074,y=.224-j*.023;
        quad([u,y,v],[u+.078,y,v],[u+.078,y-.022,v+.071],[u,y-.022,v+.071],dark,1+j*.08);
      }
    }
  }else if(ghost){
    for(const a of [-.21,.21]){
      box(x+a,.08,z,.343,.59,.56,light);
      for(let i=1;i<=5;i++)box(x+a,.08+i*.118,z,.348,.029,.565,dark);
    }
  }else{
    apartment(x-.205,z,.356,.58,5,true,.08);
    apartment(x+.205,z,.343,.57,4,true,.08);
  }
}
let layoutKey='';
function model(){
  // No mesh uploads or shadow pass for quarters with unchanged geometry.
  const layout=[selected,choice,status().phase,...plots.map((_,i)=>{
    const q=world.cells[id(i)];
    return q.improvement+q.constructionTurnsRemaining;
  })].join('|');
  if(layout===layoutKey){draw();return}
  layoutKey=layout;
  seed=237;
  plots.forEach(([x,z],i)=>{
    const cell=world.cells[id(i)],on=i===selected,free=cell.improvement==='none';
    tile(x,.053,z,.943,.943,on?gold:ivory,3);
    tile(x,.057,z,.858,.858,free?0xacc973:0xd9c490);
    if(free){
      for(let j=-1;j<=1;j++){
        tile(x+j*.21,.06,z,.009,.83,0xdee3a3);
        tile(x,.061,z+j*.21,.83,.009,0xdee3a3);
      }
      if(on&&status().phase==='playing')facility(x,z,projects[choice],true);
    }else if(cell.constructionTurnsRemaining){
      box(x,.058,z,.74,.116,.67,0xd3985f);
      for(let j=-1;j<=1;j++)for(const a of [-1,1])box(x+j*.307,.17,z+a*.28,.033,.229,.036,ivory);
      box(x-.281,.09,z-.24,.05,.79,.05,gold);
      box(x,.839,z-.24,.889,.055,.055,gold);
      box(x+.302,.461,z-.24,.012,.38,.012,glass);
      box(x+.302,.45,z-.24,.109,.055,.11,gold);
    }else facility(x,z,cell.improvement,false);
  });
  upload(sites);sunlight();draw();
}
let angle=.48,pitch=.74,zoom=1,tx=0,tz=0,night=false;
let moving=!matchMedia('(prefers-reduced-motion: reduce)').matches;
let last=0,time=0,view,signature='';
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
function draw(){
  const W=innerWidth,H=innerHeight,mobile=W<=760&&H>550;
  const w=touring?W:W-(mobile?0:W<800?217:295),h=touring?H:H-(mobile?300:175);
  const x=w*.51,y=touring?h*.53:h*.465+(mobile?95:92);
  const f=Math.max(.94*H,w*.88),D=f/Math.min(w/(mobile?8.7:9.55),h/5.86)/zoom;
  const c=Math.cos(angle),s=Math.sin(angle),a=Math.sin(pitch),b=Math.cos(pitch);
  const ratio=Math.min(devicePixelRatio,1.7,Math.sqrt(2350000/(W*H)));
  const key=[W,H,angle,pitch,zoom,tx,tz,night,selected,log.length,world.turn,choice,sites.count].join();
  if(canvas.width!==Math.round(W*ratio)||canvas.height!==Math.round(H*ratio)){
    canvas.width=Math.round(W*ratio);canvas.height=Math.round(H*ratio);
  }
  gl.viewport(0,0,canvas.width,canvas.height);
  gl.uniform3f(uniforms.rightV,c,0,-s);
  gl.uniform3f(uniforms.upV,-a*s,b,-a*c);
  gl.uniform3f(uniforms.eyeV,b*s,a,b*c);
  gl.uniform3f(uniforms.target,tx,0,tz);
  gl.uniform2f(uniforms.lens,2*f/W,2*f/H);
  gl.uniform2f(uniforms.offset,2*x/W-1,1-2*y/H);
  gl.uniform1f(uniforms.distanceV,D);
  gl.uniform1f(uniforms.tick,time);
  gl.uniform1f(uniforms.night,+night);
  gl.clearColor(...(night?[.16,.24,.39,1]:[1,.91,.77,1]));
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  paint(city);paint(sites);paint(traffic);
  if(touring||signature===key)return;
  signature=key;view={x,y,c,s,a,b,D,f};
  plots.forEach(([u,v],i)=>{
    const pin=$('p'+i),cell=world.cells[id(i)];
    const height=cell.constructionTurnsRemaining ? .99:({none:i===selected ? .52:.16,solar:.29,housing:.88,water_reuse:.46})[cell.improvement];
    const along=s*(u-tx)+c*(v-tz);
    const depth=D-b*along-a*height;
    const px=x+f*(c*(u-tx)-s*(v-tz))/depth,py=y+f*(a*along-b*height)/depth;
    pin.style.left=px+'px';pin.style.top=py+'px';
    pin.hidden=depth<=0||px<10||px>w+5||py<65||py>H-(mobile?213:77);
  });
}
let touring=false,orbitId=0;
function tour(){
  touring=!touring;
  document.body.classList.toggle('tour',touring);
  $('tour').textContent=touring?'返回建设':'巡游';
  if(!touring){
    cancelAnimationFrame(orbitId);
    $('home').click();
    return;
  }
  const start=performance.now();
  function orbit(now){
    if(!touring)return;
    const t=(now-start)*.00014;
    angle=.48+t;pitch=.6+.12*Math.cos(2*t);zoom=1.38+.27*Math.sin(t);
    tx=Math.sin(t)*.77;tz=Math.cos(t)*1.48;
    draw();
    orbitId=requestAnimationFrame(orbit);
  }
  orbitId=requestAnimationFrame(orbit);
}
$('tour').onclick=tour;
function frame(now){
  if(!moving)return;
  if(now-last>54){
    time+=Math.min(.1,(now-last)/1000);last=now;if(!touring)draw();
  }
  requestAnimationFrame(frame);
}
function animate(){
  $('motion').textContent=moving?'暂停车流':'启动车流';
  if(moving)requestAnimationFrame(frame);
}
$('motion').onclick=()=>{moving=!moving;animate()};
$('night').onclick=()=>{night=!night;$('night').textContent=night?'日景':'夜景';draw()};
function magnify(f){zoom=clamp(zoom*f,.78,3.8);draw()}
function focusSite(){
  [tx,tz]=plots[selected];pitch=.52;zoom=2.38;draw();
}
$('focus').onclick=focusSite;
$('home').onclick=()=>{angle=.48;pitch=.74;zoom=1;tx=tz=0;draw()};
$('left').onclick=()=>{angle-=.3;draw()};
$('right').onclick=()=>{angle+=.3;draw()};
$('plus').onclick=()=>magnify(1.23);
$('minus').onclick=()=>magnify(1/1.23);
canvas.onwheel=e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.0012))};
canvas.oncontextmenu=e=>e.preventDefault();
function select(i){
  selected=i;
  if(zoom>1.45||$('p'+i).hidden)[tx,tz]=plots[i];
  render();
}
// Invert the perspective camera at the height of the construction pad.
function hit(X,Y){
  const {x,y,c,s,a,b,D,f}=view;
  const v=(Y-y)/f,d=(a*D-.06)/(a+b*v);
  if(d<=0)return;
  const side=(X-x)/f*d,along=b*(D-d)+a*v*d;
  const u=tx+c*side+s*along,w=tz-s*side+c*along;
  const i=plots.findIndex(([px,pz])=>Math.abs(u-px)<.5&&Math.abs(w-pz)<.5);
  if(i>=0)select(i);
}
const pointers=new Map();
let tap=false;
function span(){
  const [a,b]=Array.from(pointers.values());
  return Math.hypot(a.x-b.x,a.y-b.y)||1;
}
canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  tap=pointers.size===1;
};
canvas.onpointermove=e=>{
  const p=pointers.get(e.pointerId);if(!p)return;
  const dx=e.clientX-p.x,dy=e.clientY-p.y;
  if(tap&&Math.hypot(dx,dy)<4)return;
  tap=false;
  const old=pointers.size===2?span():0;
  p.x=e.clientX;p.y=e.clientY;
  if(old)zoom=clamp(zoom*span()/old,.78,3.8);
  if(old||e.shiftKey||e.buttons===2){
    const {D,f,a,c,s}=view,k=D/f*(old ? .5:1);
    tx=clamp(tx-k*(dx*c+dy*s/a),-5,5);
    tz=clamp(tz-k*(-dx*s+dy*c/a),-5,5);
  }else{angle+=dx*.008;pitch=clamp(pitch+dy*.005,.42,1.36)}
  draw();
};
canvas.onpointerup=e=>{
  if(tap)hit(e.clientX,e.clientY);
  pointers.delete(e.pointerId);tap=false;
};
canvas.onpointercancel=e=>{pointers.delete(e.pointerId);tap=false};
addEventListener('resize',draw);
addEventListener('keydown',e=>{
  if(touring){if(e.key==="Escape")tour();return}
  if(dialog.open||e.altKey||e.ctrlKey||e.metaKey)return;
  if(/^[1-9]$/.test(e.key))select(+e.key-1);
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
    e.preventDefault();select((selected+(e.key==='ArrowRight'?1:8))%9);
  }
  if(e.key==='Home')$('home').click();
});
animate();
const projects=['water_reuse','solar','housing'];
const labels=['再生水厂','光伏电站','住宅街区'];
const nameOf=k=>labels[projects.indexOf(k)];
const status=()=>evaluateCampaign(world,rules);
const signed=n=>n>0?'+'+n:String(n);
const advance={kind:'ADVANCE_TURN'};
const command=()=>({kind:'BUILD_'+projects[choice].toUpperCase(),cellId:id(selected)});
const apply=(state,cmd)=>reduceWorldWithGeography(state,cmd,rules,geo);
const slot='CiviMadrid-rio-v1';
let storageOK=true;
function save(){
  try{localStorage.setItem(slot,JSON.stringify({seed:initial.seed,log,hash:canonicalStateHash(world)}));storageOK=true}
  catch{storageOK=false}
}
function verify(record){
  if(record.seed!==initial.seed||!Array.isArray(record.log)||record.log.length>21)throw Error();
  const restored=replayWithGeography(initial,record.log,rules,geo);
  if(canonicalStateHash(restored)!==record.hash)throw Error();
  return restored;
}
try{
  const data=JSON.parse(localStorage.getItem(slot));
  if(data){world=verify(data);log=data.log}
}catch{storageOK=false}
function play(cmd){
  const result=apply(world,cmd);
  if(!result.accepted){$('journal').textContent=result.message;return}
  world=result.state;log.push(cmd);save();
  if(cmd.kind!==advance.kind){
    const next=plots.findIndex((_,i)=>world.cells[id(i)].improvement==='none');
    if(next>=0){selected=next;if(zoom>1.45||$("p"+next).hidden)[tx,tz]=plots[next]}
  }
  render();
  if(status().phase!=='playing')report();
}
plots.forEach((_,i)=>{
  const pin=document.createElement('button');
  pin.id='p'+i;
  pin.onclick=()=>select(i);
  $('pins').append(pin);
});
projects.forEach((k,i)=>{
  const button=document.createElement('button');
  button.id='c'+i;
  button.innerHTML='<b>€'+rules.actionCostKeur[k]+'k</b>'+labels[i]+'<small>'+rules.buildTurns[k]+' 季 · '+['水+65 电−14','电 +95','60户 水电各−90'][i]+'</small>';
  button.onclick=()=>{choice=i;render()};
  $('choices').append(button);
});
// Optional spatial objectives, evaluated from completed buildings only.
// These never change the underlying simulation, victory conditions or replay.
function banks(){
  const built=plots.map(([x],i)=>{
    const q=world.cells[id(i)];
    return {side:Math.sign(x),type:q.constructionTurnsRemaining?'none':q.improvement};
  });
  const missing=side=>projects.filter(k=>!built.some(v=>v.side===side&&v.type===k)).map(nameOf);
  const west=missing(-1),east=missing(1);
  const earned=!west.length&&!east.length&&status().servicedHomes>=120&&world.treasuryKeur>=200&&status().phase==='won';
  return '<h3>双岸新城 · '+(earned?'已获得勋章':'可选挑战')+'</h3><p>通关时两岸各有三类设施，配套 120 户，结余至少 €200k。</p><p>西岸'+(west.length?'缺 '+west.join('、'):'齐备')+'<br>东岸'+(east.length?'缺 '+east.join('、'):'齐备')+'</p>';
}
function render(){
  const st=status(),cell=world.cells[id(selected)],active=st.phase==='playing';
  $('cash').textContent=world.treasuryKeur;
  for(const [key,n] of [['water',st.waterBalanceM3PerDay],['power',st.powerBalanceMWhPerDay]]){
    $(key).textContent=signed(n);$(key).className=n<0?'bad':'';
  }
  $('homes').textContent=st.servicedHomes+' / '+st.targetHomes;
  $('turn').textContent='季度 '+world.turn+' / 12';
  $('track').innerHTML=Array.from({length:12},(_,i)=>i<world.turn?'<i class="done"></i>':'<i></i>').join('');
  const pending=Object.values(world.cells).filter(c=>c.constructionTurnsRemaining);
  $('journal').className=st.shortageStreak?'bad':'';
  $('journal').textContent=!active?(st.phase==='won'?'河畔新城达标':'建设未达标'):st.shortageStreak?
    '水电短缺 '+st.shortageStreak+'/3 季，尽快补足':pending.length?
    pending.length+' 项施工中 · '+Math.min(...pending.map(c=>c.constructionTurnsRemaining))+' 季后交付首批':
    st.servicedHomes>=40?'基本达标 · 工程簿查看双岸挑战':'模拟 · 第 12 季为 40 户供足水电';
  $('advance').textContent=active?'下一季度 →':'查看结果';
  plots.forEach((_,i)=>{
    const p=$('p'+i),q=world.cells[id(i)];
    p.className='pin'+(selected===i?' on':'');
    p.textContent=q.constructionTurnsRemaining?'⚒':q.improvement==='none'?i+1:['水','电','宅'][projects.indexOf(q.improvement)];
    p.setAttribute('aria-label',(i+1)+' 号地 · '+(nameOf(q.improvement)||'空地'));
    p.setAttribute('aria-pressed',String(i===selected));
  });
  projects.forEach((_,i)=>{
    $('c'+i).className='choice'+(choice===i?' active':'');
    $('c'+i).setAttribute('aria-pressed',String(choice===i));
  });
  const free=cell.improvement==='none';
  $('district').textContent=(plots[selected][0]<0?'西岸 · 模拟':'东岸 · 模拟')+'   /   0'+(selected+1);
  $('queue').textContent=pending.length?'在建 '+pending.length:'工程簿';
  $('queue').onclick=()=>{
    const rows=Object.values(world.cells).map((q,i)=>q.improvement==='none'?'':'<p>0'+(i+1)+'　'+nameOf(q.improvement)+'　'+(q.constructionTurnsRemaining?'第 '+(world.turn+q.constructionTurnsRemaining)+' 季竣工':'已投用')+'</p>').join('');
    show('<h2>工程簿</h2>'+banks()+(rows||'<p>还没有开工。选中编号地块，比较各项工程竣工后的水电余量。</p>')+'<p>供水 / 需求　'+world.waterSupplyM3PerDay+' / '+world.waterDemandM3PerDay+' m³/日<br>供电 / 需求　'+world.powerSupplyMWhPerDay+' / '+world.powerDemandMWhPerDay+' MWh/日</p>',[['返回']]);
  };
  $('site').textContent='河畔 '+(selected+1)+' 号地 · '+(free?'方案预览':nameOf(cell.improvement));
  $('choices').hidden=!free||!active;
  $('choices').style.display=$('choices').hidden?'none':'grid';
  $('build').hidden=!free||!active;
  const preview=apply(world,command());
  $('build').disabled=!preview.accepted;
  $('build').textContent=preview.accepted?'开工 · 剩余 €'+preview.state.treasuryKeur+'k':'预算不足';
  let detail=cell.constructionTurnsRemaining?'施工中，剩余 '+cell.constructionTurnsRemaining+' 季':'已投用';
  if(free)detail='当前预算不足以建设该项目';
  if(preview.accepted){
    let future=preview.state;
    for(let i=0;i<rules.buildTurns[projects[choice]];i++){
      const r=apply(future,advance);if(!r.accepted)break;future=r.state;
    }
    const f=evaluateCampaign(future,rules);
    detail=future.cells[id(selected)].constructionTurnsRemaining?'本局结束前无法竣工':
      '预计第 '+future.turn+' 季 · 水 '+signed(f.waterBalanceM3PerDay)+'　电 '+signed(f.powerBalanceMWhPerDay)+'　配套 '+f.servicedHomes+' 户';
  }
  $('detail').textContent=active?detail:'本局已结束 · '+st.servicedHomes+' 户获得配套';
  signature='';model();
}
function show(html,buttons){
  dialog.innerHTML=html;
  for(const [label,fn] of buttons){
    const b=document.createElement('button');b.textContent=label;
    b.onclick=()=>{dialog.close();fn?.()};dialog.append(b);
  }
  dialog.showModal();
}
function restart(){
  show('<h3>重新建设河畔新城？</h3><p>将替换本机当前存档。</p>',[['取消'],['确认重开',()=>{world=initial;log=[];selected=choice=0;save();render()}]]);
}
function report(){
  const s=status();
  show('<h2>'+(s.phase==='won'?'河畔新城达标':s.shortageStreak>=3?'连续三季水电短缺':'期末目标未完成')+'</h2><p>第 '+world.turn+' 季 · 配套 '+s.servicedHomes+' 户 · 结余 €'+world.treasuryKeur+'k</p><p>水余量 '+signed(s.waterBalanceM3PerDay)+' m³/日，电余量 '+signed(s.powerBalanceMWhPerDay)+' MWh/日</p>'+banks(),[['查看街区'],['回放',review],['新一局',restart]]);
}
function review(){
  const commands=log.slice(),end=world;
  try{verify({seed:initial.seed,log:commands,hash:canonicalStateHash(end)})}
  catch{return show('回放校验失败',[['关闭']])}
  let i=0;
  const restore=()=>{world=end;dialog.oncancel=null;render()};
  function step(){
    world=replayWithGeography(initial,commands.slice(0,i),rules,geo);render();
    const cmd=commands[i-1];
    show('<h3>回放 '+i+' / '+commands.length+'</h3><p>'+(!cmd?'开局':cmd.kind===advance.kind?'季度结算':(Number(cmd.cellId.split('-')[1])+1)+' 号地开工 · '+nameOf(cmd.kind.slice(6).toLowerCase()))+'</p><small>校验通过 · '+canonicalStateHash(world)+'</small>',
      [['退出回放',restore],...(i?[['上一步',()=>{i--;step()}]]:[]),...(i<commands.length?[['下一步',()=>{i++;step()}]]:[])]);
    dialog.oncancel=restore;
  }
  step();
}
$('menu').onclick=()=>show(`<h2>CiviMadrid · 河畔新城</h2>
<p>第 12 季结束时，至少 40 户配套齐全，且水、电余量均不低于零。任一资源短缺连续出现三季就会提前失败。</p>
<p>点地块编号，再选择项目开工。同季可开工多项。预览包含已排队工程，假设此后不再开工。浅青色建筑为方案预览。拖动旋转，按住 Shift 拖动平移，双指缩放及平移。数字键或方向键选地，Home 复位。</p>
<p>模拟场景（synthetic） · 街区、预算、水电和住房均为虚构。仅编号空地可开发。模拟引擎 ${world.engineVersion}。</p>
<p>${storageOK?'本机自动保存 · 种子 '+world.seed:'本机存档不可用或校验失败'}</p>
<a href="./classic.html">原版与 Madrid Explore</a>`,[['继续'],['回放',review],['重新开始',restart]]);
$('build').onclick=()=>play(command());
$('advance').onclick=()=>status().phase==='playing'?play(advance):report();
render();
