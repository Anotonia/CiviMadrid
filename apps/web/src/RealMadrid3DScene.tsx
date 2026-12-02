import { useEffect, useMemo, useRef, useState, type ElementRef } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { groundToMap, mapToGround, type Position } from './districtProjection';

/**
 * District topology is sourced from Madrid's audited administrative geometry.
 * Extrusion is a CONSTANT, ART-DIRECTION height used to make the polygon
 * boundaries legible in 3D. It is not building mass, roof elevation, DEM,
 * a legal parcel, or source-observed height.
 */
export type DistrictModel = {
  code:string;
  name:string;
  screenRings:[number,number][][];
};

const ART_HEIGHT=0.16;
const SELECTED_BASE=0.10;
const BEVEL_THICKNESS=0.025;
function DistrictExtrusion({
  district, selected, onSelect
}:{
  district:DistrictModel;
  selected:boolean;
  onSelect:(code:string,point:Position)=>void;
}){
  const [hovered,setHovered]=useState(false);
  const geometry=useMemo(()=>{
    const shapes=district.screenRings.map(ring=>{
      const shape=new THREE.Shape();
      for(let i=0;i<ring.length;i++){
        const [x,z]=mapToGround(ring[i]);
        const y=-z;
        if(i===0)shape.moveTo(x,y);else shape.lineTo(x,y);
      }
      shape.closePath();
      return shape;
    });
    return new THREE.ExtrudeGeometry(shapes,{
      depth:ART_HEIGHT,
      bevelEnabled:true,
      bevelThickness:BEVEL_THICKNESS,
      bevelSize:0.035,
      bevelSegments:1,
      steps:1,
      curveSegments:2
    });
  },[district.screenRings]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  const palette=['#75a4a0','#78a4ad','#96b293','#86a99f'];
  const color=selected?'#dfa960':hovered?'#b4d7c6':palette[Number(district.code)%palette.length];
  return <mesh
    name={'Madrid district '+district.code+' '+district.name}
    geometry={geometry}
    rotation={[-Math.PI/2,0,0]}
    position={[0,selected?SELECTED_BASE:0.015,0]}
    castShadow
    receiveShadow
    onClick={e=>{
      e.stopPropagation();
      if(e.delta<=2)onSelect(district.code,groundToMap(e.point.x,e.point.z));
    }}
    onPointerOver={e=>{e.stopPropagation();setHovered(true);document.body.style.cursor='pointer';}}
    onPointerOut={()=>{setHovered(false);document.body.style.cursor='';}}
  >
    <meshStandardMaterial
      color={color}
      roughness={0.86}
      metalness={0.02}
      emissive={selected?'#99642f':'#000000'}
      emissiveIntensity={selected?0.11:0}
      side={THREE.DoubleSide}
    />
  </mesh>;
}
type CameraRequest={mode:'overview'|'focus'|'top';districtCode?:string;revision:number};

/** Camera presets are presentation-only. District geometry and source semantics do not change. */
function DistrictCamera({districts,request}:{districts:DistrictModel[];request:CameraRequest}){
  const {camera}=useThree();
  const controls=useRef<ElementRef<typeof OrbitControls>>(null);
  useEffect(()=>{
    const orbit=controls.current;
    if(!orbit)return;
    let target:[number,number,number]=[0,0,0];
    let position:[number,number,number]=[25,30,32];
    if(request.mode==='top'){
      position=[0.01,43,9];
    }else if(request.mode==='focus'){
      const district=districts.find(d=>d.code===request.districtCode);
      const points=district?.screenRings.flat()??[];
      if(points.length){
        const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
        const minX=Math.min(...xs),maxX=Math.max(...xs);
        const minY=Math.min(...ys),maxY=Math.max(...ys);
        const [left,top]=mapToGround([minX,minY]);
        const [right,bottom]=mapToGround([maxX,maxY]);
        const x=(left+right)/2,z=(top+bottom)/2;
        const extent=Math.max(right-left,bottom-top);
        const distance=Math.max(9,Math.min(17,extent*1.6));
        target=[x,0,z];
        position=[x+distance*0.85,distance*1.25,z+distance*0.85];
      }
    }
    camera.position.set(...position);
    orbit.target.set(...target);
    orbit.update();
  },[camera,districts,request]);
  return <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.09}
    target={[0,0,0]} minDistance={12} maxDistance={88}
    minPolarAngle={Math.PI/16} maxPolarAngle={Math.PI/2.1}/>;
}

export default function RealMadrid3DScene({
  districts,selected,onSelect,pickedPoint,onClearPoint
}:{
  districts:DistrictModel[];
  selected:string;
  onSelect:(code:string,point:Position)=>void;
  pickedPoint?:Position;
  onClearPoint:()=>void;
}){
  const [cameraRequest,setCameraRequest]=useState<CameraRequest>({mode:'overview',revision:0});
  const moveCamera=(mode:CameraRequest['mode'])=>
    setCameraRequest(previous=>({mode,districtCode:mode==='focus'?selected:undefined,revision:previous.revision+1}));
  const focusedName=districts.find(d=>d.code===cameraRequest.districtCode)?.name;
  const marker=pickedPoint && mapToGround(pickedPoint);
  return <div className="real-model-wrap" data-testid="real-madrid-3d" data-camera-mode={cameraRequest.mode}>
    <Canvas
      aria-label="Interactive 3D administrative district model of Madrid"
      shadows
      camera={{position:[25,30,32],fov:43,near:0.1,far:180}}
      dpr={[1,1.7]}
      gl={{antialias:true,alpha:false}}
      onPointerMissed={onClearPoint}
    >
      <color attach="background" args={['#bbd3dc']}/>
      <fog attach="fog" args={['#d7e5e8',66,145]}/>
      <ambientLight intensity={0.82}/>
      <hemisphereLight args={['#fff9ee','#92a9a0',1.2]}/>
      <directionalLight
        position={[16,28,12]} intensity={2.25} castShadow
        shadow-mapSize={[1024,1024]}
        shadow-camera-left={-14} shadow-camera-right={14}
        shadow-camera-top={14} shadow-camera-bottom={-14}
        shadow-camera-far={60} shadow-normalBias={0.035}
      />
      <mesh position={[0,-0.17,0]} rotation={[-Math.PI/2,0,0]} receiveShadow>
        <planeGeometry args={[53,44]}/>
        <meshStandardMaterial color="#dce6e2" roughness={1}/>
      </mesh>
      <gridHelper args={[48,48,'#b4c6c6','#cbdad6']} position={[0,-0.14,0]}/>
      {districts.map(d=><DistrictExtrusion
        key={d.code} district={d} selected={selected===d.code} onSelect={onSelect}
      />)}
      {marker&&<mesh position={[marker[0],SELECTED_BASE+ART_HEIGHT+BEVEL_THICKNESS+0.01,marker[1]]}
        rotation={[-Math.PI/2,0,0]}>
        <ringGeometry args={[0.10,0.22,32]}/>
        <meshBasicMaterial color="#213e4a"/>
      </mesh>}
      <DistrictCamera districts={districts} request={cameraRequest}/>
    </Canvas>
    <div className="real-model-truth" role="note">
      <b>3D DISTRICT RELIEF</b>
      <span>REAL PLAN GEOMETRY · SCHEMATIC EXTRUSION</span>
      <small>NO BUILDING MODELS OR OBSERVED HEIGHTS CONNECTED YET</small>
    </div>
    <div className="real-camera-actions" role="group" aria-label="3D camera presets">
      <button type="button" onClick={()=>moveCamera('focus')} aria-label="Focus selected district in 3D">FOCUS DISTRICT</button>
      <button type="button" onClick={()=>moveCamera('overview')} aria-label="Show entire Madrid in 3D">CITY OVERVIEW</button>
      <button type="button" onClick={()=>moveCamera('top')} aria-label="Show birds-eye Madrid in 3D">BIRD'S-EYE</button>
      <span data-testid="real-camera-status" role="status" aria-live="polite">
        {cameraRequest.mode==='focus'?'FOCUSED · '+(focusedName??'DISTRICT'):
         cameraRequest.mode==='top'?"BIRD'S-EYE VIEW":'CITY OVERVIEW'}
      </span>
    </div>
    <div className="real-model-help">DRAG · ORBIT / SCROLL · ZOOM / CLICK · SELECT DISTRICT</div>
  </div>;
}
