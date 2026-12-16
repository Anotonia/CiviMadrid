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
const program=gl.createProgram();
function shader(type,source){
  const s=gl.createShader(type);
  gl.shaderSource(s,source);
  gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
  gl.attachShader(program,s);
}
shader(gl.VERTEX_SHADER,`
attribute vec3 point, tint;
uniform vec3 axisX,axisY,depth;
uniform vec2 offset;
varying vec3 color;
void main(){
 gl_Position=vec4(vec2(dot(point,axisX),dot(point,axisY))+offset,dot(point,depth),1.);
 color=tint;
}`);
shader(gl.FRAGMENT_SHADER,'precision mediump float; varying vec3 color; void main(){gl_FragColor=vec4(color,1.);}');
gl.linkProgram(program);
if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
gl.useProgram(program);
gl.enable(gl.DEPTH_TEST);
gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
for(const [i,name] of ['point','tint'].entries()){
  const a=gl.getAttribLocation(program,name);
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a,3,gl.FLOAT,false,24,i*12);
}
let mesh=[],count=0,seed=1;
function rand(){seed=seed*16807%2147483647;return seed/2147483647}
function face(a,b,c,col,k=1){
  for(const p of [a,b,c])mesh.push(...p,(col>>16)*k/255,(col>>8&255)*k/255,(col&255)*k/255);
}
// Extrude a polygon, with optional tapered upper ring.
function solid(x,y,z,w,h,d,col,n=4,t=1){
  const ring=(i,f,b)=>{
    const a=2*Math.PI*(i+.5)/n, r=n===4?Math.SQRT1_2:.5;
    return [x+Math.cos(a)*w*r*f,y+b,z+Math.sin(a)*d*r*f];
  };
  for(let i=0;i<n;i++){
    const a=ring(i,1,0),b=ring(i+1,1,0),c=ring(i+1,t,h),e=ring(i,t,h);
    const k=.82+.15*Math.sin(2*Math.PI*(i+1)/n-1);
    face(a,b,c,col,k);face(a,c,e,col,k);face(e,c,[x,y+h,z],col);
  }
}
function tree(x,z,h=.38){
  solid(x,.05,z,.044,h*.48,.044,0x855536);
  solid(x+.04,.063,z,.26,.004,.23,0x819f59,7);
  const c=[0x639f51,0x347756,0x92b948,0x41865b][Math.floor(rand()*4)];
  solid(x,.05+h*.28,z,.19,h*.43,.19,c,7,1.55);
  solid(x,.05+h*.71,z,.295,h*.46,.295,c,7,.34);
}
function house(x,z,w,d,f,tower=false){
  const h=f*.145,c=tower?0x73a8ad:[0xffe6ba,0xf2bb85,0xf8d997,0xfff1d7,0xeba17a][Math.floor(rand()*5)];
  solid(x+.08,.06,z+.05,w+.12,.006,d+.08,0xb7aa8c);
  solid(x,.07,z,w,h,d,c);
  for(let i=0;i<f;i++){
    const y=.12+i*.145;
    if(tower){solid(x,y,z,w+.012,.026,d+.012,0xd3e7df);continue}
    for(const s of [-1,1]){
      solid(x+s*w*.22,y,z,w*.14,.069,d+.01,0x426064);
      solid(x,y,z+s*d*.22,w+.01,.069,d*.15,0x426064);
    }
  }
  solid(x,.07+h,z,w+.04,.033,d+.04,0xffefd6);
  solid(x,.103+h,z,w+.03,.105,d+.03,tower?0x435f70:0xc9603c,4,tower?.94:.54);
  solid(x+w*.16,.16+h,z,.074,.105,.08,0xffdeb4);
}
const plots=[[0,1],[1,-1],[-2,0],[2,1],[-2,-2],[0,-2],[-2,2],[0,3],[3,-1]];
const id=i=>'synthetic-'+i;
const geo=new Map(plots.map((p,i)=>[id(i),{id:id(i),terrain:'urban',buildable:true}]));
const initial={...createSyntheticWorld(2026,plots.length),sourceSnapshotHash:'rio-diorama-v1'};
let world=initial,log=[],selected=0,choice=0;
function model(){
  mesh=[];seed=777;
  solid(0,-.52,0,9.12,.33,9.12,0xbd8560);
  solid(0,-.19,0,9.12,.17,9.12,0xecc88e);
  solid(0,-.02,0,9.08,.025,9.08,0x888b84);
  solid(-1,.006,0,.98,.014,9.1,0x44bcbc);
  for(let i=0;i<80;i++)solid(-1.32+rand()*.65,.021,rand()*9-4.5,.04,.003,.05+rand()*.25,0x95e7dc);
  for(let z=-4;z<=4;z++){
    for(let s of [-1,1]){
      solid(-1+s*.425,.018,z,.16,.04,1,0xe7d5ad);
      tree(-1+s*.43,z+.21);
    }
    if([-3,0,3].includes(z)){
      solid(-1,.035,z,1.29,.055,.32,0xc3b49b);
      for(const s of [-1,1]){
        solid(-1,.09,z+s*.147,1.29,.06,.035,0xf9e6c6);
        solid(-1+s*.29,.015,z,.08,.08,.36,0xdac6a0);
      }
    }
    for(let x=-4;x<=4;x++){
      if(x===-1)continue;
      const i=plots.findIndex(([a,b])=>a===x&&b===z);
      const park=x===-4||z===4||x===4&&z>0||x===2&&z===-2;
      solid(x,.005,z,.85,.05,.85,park?0xaac86b:0xead8b4);
      if(x!==-2&&x<4){
        for(let j=-1;j<=1;j++)solid(x+.5,.006,z+j*.28,.012,.002,.14,0xfff4cd);
        if(rand()<.43){
          solid(x+.464,.009,z,.065,.044,.14,rand()<.5?0xffde55:0xd54d30);
          solid(x+.464,.053,z,.061,.025,.073,0xfdf6e3);
        }
      }
      if(i>=0){
        solid(x,.055,z,.85,.025,.85,i===selected?0xffad25:0xfffce0);
        solid(x,.08,z,.76,.01,.76,0xbad175);
        const cell=world.cells[id(i)];
        if(cell.constructionTurnsRemaining){
          solid(x,.09,z,.7,.13,.65,0xd5a566);
          solid(x-.24,.09,z,.05,.78,.05,0xffb025);
          solid(x,.83,z,.81,.05,.05,0xffb025);
          solid(x+.29,.51,z,.015,.32,.015,0x484740);
        }else if(cell.improvement==='housing'){
          house(x-.16,z,.29,.58,5);house(x+.2,z,.24,.53,4);
        }else if(cell.improvement==='solar'){
          for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
            solid(x+a*.23,.09,z+b*.21,.21,.08,.18,0xe3e9e9);
            solid(x+a*.23,.17,z+b*.21,.2,.02,.17,0x305b92);
          }
        }else if(cell.improvement==='water_reuse'){
          for(let a of [-.175,.175]){
            solid(x+a,.09,z,.34,.24,.34,0xfff1d4,16);
            solid(x+a,.33,z,.29,.012,.29,0x32b4db,16);
          }
        }
      }else if(park){
        for(let j=0;j<6;j++)tree(x+rand()*.64-.32,z+rand()*.64-.32,.28+rand()*.32);
      }else if(z===-4&&x>=0&&x<=3){
        house(x,z,.44,.47,[10,13,9,12][x],true);
      }else if(x===1&&z===0){
        solid(x,.06,z,.71,.29,.53,0xffe3af);
        for(let j=-2;j<=2;j++)solid(x+j*.133,.07,z+.27,.05,.3,.06,0xfff4dc);
        solid(x,.37,z,.77,.13,.6,0xc95635,4,.65);
        solid(x,.5,z,.36,.25,.36,0xffe2b9,8);
        solid(x,.75,z,.42,.31,.42,0x468476,12,.18);
        solid(x,1.06,z,.04,.14,.04,0xffbe44);
      }else{
        for(let a of [-.18,.18])house(x+a,z,.32,.54,1+Math.floor(rand()*3));
        tree(x+.24,z+.34,.29);
      }
    }
  }
  count=mesh.length/6;
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh),gl.STATIC_DRAW);
  mesh=[];draw();
}
let angle=.52,pitch=.67,zoom=1,panX=0,panY=0;
function draw(){
  const W=innerWidth,H=innerHeight,mobile=W<=760,small=H<=550;
  const w=W-(mobile&&!small?0:mobile?205:275),h=H-(mobile&&!small?300:170);
  const x=w*.5+panX,y=h*.51+(mobile?85:94)+panY;
  const scale=Math.min(w/11.9,h/7.8)*zoom;
  const c=Math.cos(angle),s=Math.sin(angle),a=Math.sin(pitch),b=Math.cos(pitch);
  const ratio=Math.min(devicePixelRatio,2);
  if(canvas.width!==Math.round(W*ratio)||canvas.height!==Math.round(H*ratio)){
    canvas.width=Math.round(W*ratio);canvas.height=Math.round(H*ratio);
  }
  gl.viewport(0,0,canvas.width,canvas.height);
  const loc=n=>gl.getUniformLocation(program,n);
  gl.uniform3fv(loc('axisX'),[c,0,-s].map(v=>2*scale*v/W));
  gl.uniform3fv(loc('axisY'),[-a*s,b,-a*c].map(v=>2*scale*v/H));
  gl.uniform3fv(loc('depth'),[-b*s,-a,-b*c].map(v=>v/15));
  gl.uniform2f(loc('offset'),2*x/W-1,1-2*y/H);
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLES,0,count);
  plots.forEach(([u,v],i)=>{
    const pin=$('p'+i),cell=world.cells[id(i)];
    const height=cell.constructionTurnsRemaining ? .95:({none:.12,solar:.27,housing:1,water_reuse:.43})[cell.improvement];
    pin.style.left=x+scale*(c*u-s*v)+'px';
    pin.style.top=y+scale*(a*(s*u+c*v)-b*height)+'px';
  });
}
function magnify(f){zoom=Math.max(.65,Math.min(3,zoom*f));draw()}
$('home').onclick=()=>{angle=.52;pitch=.67;zoom=1;panX=panY=0;draw()};
$('left').onclick=()=>{angle-=.3;draw()};
$('right').onclick=()=>{angle+=.3;draw()};
$('plus').onclick=()=>magnify(1.2);
$('minus').onclick=()=>magnify(1/1.2);
canvas.onwheel=e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.001))};
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId);
  let x=e.clientX,y=e.clientY;
  canvas.onpointermove=m=>{
    const dx=m.clientX-x,dy=m.clientY-y;
    if(m.shiftKey||m.buttons===2){panX+=dx;panY+=dy}
    else{angle+=dx*.009;pitch=Math.min(1.35,Math.max(.32,pitch+dy*.006))}
    x=m.clientX;y=m.clientY;draw();
  };
};
canvas.onlostpointercapture=()=>canvas.onpointermove=null;
addEventListener('resize',draw);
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
    if(next>=0)selected=next;
  }
  render();
  if(status().phase!=='playing')report();
}
plots.forEach((_,i)=>{
  const pin=document.createElement('button');
  pin.id='p'+i;
  pin.onclick=()=>{selected=i;render()};
  $('pins').append(pin);
});
projects.forEach((k,i)=>{
  const button=document.createElement('button');
  button.id='c'+i;
  button.innerHTML='<b>€'+rules.actionCostKeur[k]+'k</b>'+labels[i]+'<small>'+rules.buildTurns[k]+' 季 · '+['水 +65　电 −14','电 +95','60 户　水 −90　电 −90'][i]+'</small>';
  button.onclick=()=>{choice=i;render()};
  $('choices').append(button);
});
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
    st.servicedHomes>=40?'配套达标，保持到第 12 季':'模拟 · 第 12 季为 40 户供足水电';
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
  $('site').textContent='河畔 '+(selected+1)+' 号地 · '+(free?'待开发':nameOf(cell.improvement));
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
  model();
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
  show('<h2>'+(s.phase==='won'?'河畔新城达标':s.shortageStreak>=3?'连续三季水电短缺':'期末目标未完成')+'</h2><p>第 '+world.turn+' 季 · 配套 '+s.servicedHomes+' 户 · 结余 €'+world.treasuryKeur+'k</p><p>水余量 '+signed(s.waterBalanceM3PerDay)+' m³/日，电余量 '+signed(s.powerBalanceMWhPerDay)+' MWh/日</p>',[['查看街区'],['回放',review],['新一局',restart]]);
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
<p>点地块编号，再选择项目开工。同季可开工多项。预览包含已排队工程，假设此后不再开工。拖动旋转，按住 Shift 拖动平移。</p>
<p>模拟场景（synthetic） · 街区、预算、水电和住房均为虚构。仅编号空地可开发。模拟引擎 ${world.engineVersion}。</p>
<p>${storageOK?'本机自动保存 · 种子 '+world.seed:'本机存档不可用或校验失败'}</p>
<a href="./">返回主界面 / Madrid Explore</a>`,[['继续'],['回放',review],['重新开始',restart]]);
$('build').onclick=()=>play(command());
$('advance').onclick=()=>status().phase==='playing'?play(advance):report();
render();
