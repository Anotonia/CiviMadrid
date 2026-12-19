import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { SyntheticStructures, type SyntheticStructure } from './SyntheticStructures';
import { WorldBuildHud, type WorldBuildKind } from './WorldBuildHud';
import type { DecisionOption } from './DecisionPreview';
import type { WorldState } from '../../../packages/world-schema/src/index';

export type Terrain = 'urban' | 'forest' | 'water' | 'park' | 'other';
export interface PrototypeCell {
  id: string;
  q: number;
  r: number;
  x: number;
  z: number;
  y: number;
  terrain: Terrain;
  /** Synthetic grid: coordinates have not been joined to official Madrid data. */
  kind: 'synthetic';
}
const TERRAINS: Terrain[] = ['urban', 'forest', 'water', 'park', 'other'];
const colors: Record<Terrain, string> = {
  urban: '#d6cdbd',
  forest: '#82ae92',
  park: '#abd0ad',
  water: '#70b3c5',
  other: '#ccc4aa',
};

function cellTerrain(q: number, r: number): Terrain {
  const x = q - 8; const z = r - 7;
  const noise = ((q * 19 + r * 37 + q * r * 7) % 101) / 101;
  if (Math.abs(x + z * 0.65 + 1) < 0.65 && r > 3 && r < 13) return 'water';
  if (x * x + z * z < 22 || noise > 0.82) return 'urban';
  if (noise < 0.18) return 'forest';
  if (noise < 0.38) return 'park';
  return 'other';
}

export function syntheticCells(): PrototypeCell[] {
  const cells: PrototypeCell[] = [];
  for (let q = 0; q < 17; q++) {
    for (let r = 0; r < 15; r++) {
      const terrain = cellTerrain(q,r);
      cells.push({
        id: `syn-${q}-${r}`, q, r,
        x: (q - 8) * 1.78 + (r - 7) * 0.89,
        z: (r - 7) * 1.53,
        y: terrain === 'water' ? -0.3 : ((q * 5 + r * 3) % 5) * 0.055,
        terrain,
        kind: 'synthetic'
      });
    }
  }
  return cells;
}

interface LayerProps {
  cells: PrototypeCell[];
  terrain: Terrain;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}

function HexLayer({cells, terrain, onSelect, onHover}: LayerProps) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const items = useMemo(() => cells.filter(c => c.terrain === terrain), [cells,terrain]);
  useLayoutEffect(() => {
    const instanced = mesh.current;
    if (!instanced) return;
    const dummy = new THREE.Object3D();
    for(let i=0;i<items.length;i++){
      const c=items[i];
      dummy.position.set(c.x,c.y,c.z);
      dummy.scale.set(1, terrain === 'water' ? 0.55 : 1, 1);
      dummy.updateMatrix();
      instanced.setMatrixAt(i,dummy.matrix);
    }
    instanced.instanceMatrix.needsUpdate = true;
    instanced.computeBoundingSphere();
  },[items,terrain]);
  function selectedCell(e: ThreeEvent<MouseEvent>): PrototypeCell | null {
    if (e.instanceId === undefined) return null;
    return items[e.instanceId] ?? null;
  }
  return (
    <instancedMesh
      ref={mesh}
      args={[undefined,undefined,items.length]}
      castShadow={terrain!=='water'}
      receiveShadow
      onPointerOver={e=>{e.stopPropagation();onHover(selectedCell(e)?.id ?? null);}}
      onPointerOut={()=>onHover(null)}
      onClick={e=>{e.stopPropagation();const cell=selectedCell(e);if(cell)onSelect(cell.id);}}
    >
      <cylinderGeometry args={[1.0,1.0,0.32,6,1,false]}/>
      <meshStandardMaterial color={colors[terrain]} roughness={0.85} metalness={0.02} flatShading/>
    </instancedMesh>
  );
}

function Selection({cell}: {cell?: PrototypeCell}) {
  if(!cell) return null;
  return (
    <mesh position={[cell.x,cell.y+0.20,cell.z]} rotation={[0,0,0]}>
      <cylinderGeometry args={[1.034,1.034,0.035,6]}/>
      <meshStandardMaterial color="#f0c77c" emissive="#e8aa45" emissiveIntensity={0.8} transparent opacity={0.84}/>
    </mesh>
  );
}

function BuiltAssets({cells, world}: {cells:PrototypeCell[];world?:WorldState}) {
  if(!world)return null;
  const items:SyntheticStructure[]=cells.flatMap(cell=>{
    const state=world.cells[cell.id];
    if(!state||state.improvement==='none')return [];
    return [{
      id:cell.id,
      position:[cell.x,cell.y+0.38,cell.z] as [number,number,number],
      kind:state.improvement,
      turnsRemaining:state.constructionTurnsRemaining
    }];
  });
  return <SyntheticStructures items={items}/>;
}

export function WorldScene({
  selectedId, onSelect, onHover, world,
  decisionOptions=[],previewKind='solar',onPreviewKind=()=>{},
  onBuildInWorld=()=>{},campaignOver=false
}: {
  selectedId: string | null;
  onSelect:(id:string)=>void;
  onHover:(id:string|null)=>void;
  world?: WorldState;
  decisionOptions?: DecisionOption[];
  previewKind?: WorldBuildKind;
  onPreviewKind?:(kind:WorldBuildKind)=>void;
  onBuildInWorld?:(kind:WorldBuildKind)=>void;
  campaignOver?:boolean;
}) {
  const cells = useMemo(syntheticCells, []);
  const selected = cells.find(c=>c.id === selectedId);
  return (
    <Canvas
      shadows
      camera={{position:[18,24,27], fov:40, near:0.1, far:160}}
      dpr={[1,1.75]}
      gl={{antialias:true, alpha:false}}
      onPointerMissed={()=>onSelect('')}
    >
      <color attach="background" args={['#b8d4dd']}/>
      <fog attach="fog" args={['#d4e5e8',33,100]}/>
      <ambientLight intensity={1.06}/>
      <hemisphereLight args={['#fff9ee','#9aaea3',1.55]}/>
      <directionalLight position={[16,32,14]} intensity={3.25} castShadow shadow-mapSize={[1024,1024]}/>
      <group rotation={[0,Math.PI/6,0]}>
        {TERRAINS.map(terrain => <HexLayer key={terrain} terrain={terrain} cells={cells} onSelect={onSelect} onHover={onHover}/>)}
        <BuiltAssets cells={cells} world={world}/>
        <Selection cell={selected}/>
        {selected&&decisionOptions.length>0&&<WorldBuildHud
          position={[selected.x,selected.y+0.38,selected.z]}
          sectorLabel={`${selected.q+1}–${selected.r+1}`}
          terrain={selected.terrain} options={decisionOptions}
          selectedKind={previewKind} onSelectKind={onPreviewKind}
          onBuild={onBuildInWorld} occupation={world?.cells[selected.id]}
          campaignOver={campaignOver}
        />}
      </group>
      <OrbitControls
        makeDefault
        target={[0,0,0]}
        enableDamping
        minDistance={12}
        maxDistance={65}
        minPolarAngle={Math.PI/6}
        maxPolarAngle={Math.PI/2.5}
        maxAzimuthAngle={Infinity}
      />
    </Canvas>
  );
}
