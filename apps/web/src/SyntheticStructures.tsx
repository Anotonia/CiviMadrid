import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Presentation-only geometry for the SYNTHETIC campaign. No official Madrid
 * building footprint, elevation, utility capacity or construction permission
 * may be inferred from these procedural meshes.
 */
export type SyntheticStructure = {
  id:string;
  position:[number,number,number];
  kind:'water_reuse'|'solar'|'housing';
  turnsRemaining:number;
};

function ConstructionHalo(){
  const ring=useRef<THREE.Mesh>(null);
  useFrame(({clock})=>{
    if(ring.current){
      const size=1+0.065*Math.sin(clock.elapsedTime*3);
      ring.current.scale.set(size,size,1);
    }
  });
  return <mesh ref={ring} rotation={[-Math.PI/2,0,0]} position={[0,0.035,0]}>
    <ringGeometry args={[0.59,0.68,6]}/>
    <meshBasicMaterial color="#c67b37" side={THREE.DoubleSide} transparent opacity={0.88}/>
  </mesh>;
}

// These are visual stages of the synthetic water project. SimCore supplies
// the remaining quarters and applies the service effects at completion.
export function waterStage(quartersLeft:number){
  if(quartersLeft>1)return 'Groundworks';
  return quartersLeft>0?'Tank installation':'In service';
}

function RecoveryTank({operating}:{operating:boolean}){
  return <group>
    <mesh position={[0,0.27,0]} castShadow receiveShadow>
      <cylinderGeometry args={[0.36,0.39,0.50,20,1,true]}/>
      <meshStandardMaterial color="#70aaa1" roughness={0.66} metalness={0.22} side={THREE.DoubleSide}/>
    </mesh>
    <mesh position={[0,0.52,0]} rotation={[Math.PI/2,0,0]}>
      <torusGeometry args={[0.36,0.035,8,20]}/>
      <meshStandardMaterial color="#d1e4d8" roughness={0.4} metalness={0.34}/>
    </mesh>
    <mesh position={[0,operating?0.48:0.14,0]} rotation={[-Math.PI/2,0,0]}>
      <circleGeometry args={[operating?0.36:0.38,20]}/>
      <meshStandardMaterial color={operating?'#267caa':'#82755f'} roughness={operating?0.28:0.92}/>
    </mesh>
    {operating&&<mesh position={[0.41,0.18,0.08]} rotation={[0,0,Math.PI/2]}>
      <cylinderGeometry args={[0.065,0.065,0.40,8]}/>
      <meshStandardMaterial color="#779e9e" metalness={0.4} roughness={0.45}/>
    </mesh>}
  </group>;
}

function BuildingShell({kind}:{kind:SyntheticStructure['kind']}){
  if(kind==='housing')return <group>
    <mesh position={[-0.20,0.37,0]} castShadow receiveShadow>
      <boxGeometry args={[0.42,0.74,0.58]}/>
      <meshStandardMaterial color="#ddae8a" roughness={0.82}/>
    </mesh>
    <mesh position={[0.23,0.28,0.03]} castShadow receiveShadow>
      <boxGeometry args={[0.36,0.56,0.48]}/>
      <meshStandardMaterial color="#e8cdb5" roughness={0.82}/>
    </mesh>
    <mesh position={[-0.20,0.76,0]}>
      <boxGeometry args={[0.49,0.09,0.65]}/>
      <meshStandardMaterial color="#ad7057" roughness={0.88}/>
    </mesh>
    <mesh position={[0.23,0.60,0.03]}>
      <boxGeometry args={[0.43,0.08,0.55]}/>
      <meshStandardMaterial color="#bb7e5d" roughness={0.88}/>
    </mesh>
    {[-0.31,-0.09].map((x,i)=><mesh key={i} position={[x,0.44,0.298]}>
      <boxGeometry args={[0.095,0.16,0.018]}/>
      <meshStandardMaterial color="#46788b" roughness={0.35} metalness={0.2}/>
    </mesh>)}
  </group>;
  if(kind==='solar')return <group>
    <mesh position={[0,0.065,0]} receiveShadow>
      <boxGeometry args={[0.84,0.12,0.72]}/>
      <meshStandardMaterial color="#cfc8ad" roughness={0.95}/>
    </mesh>
    {[-0.22,0.22].map((x,i)=><group key={i} position={[x,0,0]}>
      <mesh position={[0,0.30,-0.03]} castShadow>
        <boxGeometry args={[0.05,0.46,0.05]}/>
        <meshStandardMaterial color="#8ba6a4" metalness={0.65} roughness={0.35}/>
      </mesh>
      <mesh position={[0,0.51,0]} rotation={[-0.30,0,0]} castShadow>
        <boxGeometry args={[0.38,0.035,0.59]}/>
        <meshStandardMaterial color="#245c78" metalness={0.32} roughness={0.28}/>
      </mesh>
      <mesh position={[0,0.535,0]} rotation={[-0.30,0,0]}>
        <boxGeometry args={[0.018,0.008,0.57]}/>
        <meshStandardMaterial color="#91c5ce" emissive="#376a7d" emissiveIntensity={0.12}/>
      </mesh>
    </group>)}
  </group>;
  return <RecoveryTank operating/>;
}

function Structure({item}:{item:SyntheticStructure}){
  const building=item.turnsRemaining>0;
  return <group name={`synthetic-${item.kind}-${item.id}`} position={item.position}>
    {building?<group>
      <mesh receiveShadow position={[0,0.065,0]}>
        <boxGeometry args={[0.76,0.13,0.65]}/>
        <meshStandardMaterial color="#c8aa77" roughness={0.9}/>
      </mesh>
      {[-0.34,0.34].flatMap(x=>[-0.27,0.27].map(z=>
        <mesh key={`${x}:${z}`} position={[x,0.34,z]} castShadow>
          <boxGeometry args={[0.055,0.68,0.055]}/>
          <meshStandardMaterial color="#ad7a47" roughness={0.9}/>
        </mesh>
      ))}
      {item.kind==='water_reuse'?<>
        {waterStage(item.turnsRemaining)==='Tank installation'&&<RecoveryTank operating={false}/>}
        {[-0.27,0.27].map(z=><mesh key={z} position={[0,0.67,z]} castShadow>
          <boxGeometry args={[0.82,0.05,0.05]}/>
          <meshStandardMaterial color="#d5aa60" roughness={0.85}/>
        </mesh>)}
      </>:item.kind==='solar'?<group>
        {[-0.22,0.22].map(x=><mesh key={x} position={[x,0.24,-0.03]} castShadow>
          <boxGeometry args={[0.05,0.36,0.05]}/>
          <meshStandardMaterial color="#8ba6a4" metalness={0.5} roughness={0.5}/>
        </mesh>)}
      </group>:<group>
        <mesh position={[-0.20,0.18,0]} castShadow receiveShadow>
          <boxGeometry args={[0.42,0.24,0.58]}/>
          <meshStandardMaterial color="#ddae8a" roughness={0.9}/>
        </mesh>
        <mesh position={[0.23,0.14,0.03]} castShadow receiveShadow>
          <boxGeometry args={[0.36,0.16,0.48]}/>
          <meshStandardMaterial color="#e8cdb5" roughness={0.9}/>
        </mesh>
      </group>}
      <ConstructionHalo/>
    </group>:<BuildingShell kind={item.kind}/>}
  </group>;
}

export function SyntheticStructures({items}:{items:SyntheticStructure[]}){
  return <group name="synthetic-campaign-structures">
    {items.map(item=><Structure key={item.id} item={item}/>)}
  </group>;
}
