import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { DecisionOption } from './DecisionPreview';
import { waterStage } from './SyntheticStructures';
import './worldBuildHud.css';

export type WorldBuildKind=DecisionOption['kind'];
export type WorldBuildStatus={
  improvement:'none'|WorldBuildKind;
  constructionTurnsRemaining:number;
};
export type WorldBuildHudProps={
  position:[number,number,number];
  sectorLabel:string;
  terrain:string;
  options:DecisionOption[];
  selectedKind:WorldBuildKind;
  onSelectKind:(kind:WorldBuildKind)=>void;
  onBuild:(kind:WorldBuildKind)=>void;
  occupation?:WorldBuildStatus;
  campaignOver?:boolean;
};
const format=(n:number)=>new Intl.NumberFormat('en-GB',{maximumFractionDigits:0,signDisplay:'always'}).format(n);

/** A visual ghost, not a pending world mutation or observed Madrid building. */
function ProjectGhost({kind,warning}:{kind:WorldBuildKind;warning:boolean}){
  const color=warning?'#da9a56':kind==='solar'?'#477e9e':kind==='housing'?'#bd876a':'#5b9e97';
  return <group name="synthetic-building-ghost" position={[0,0.2,0]}>
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,-0.13,0]}>
      <ringGeometry args={[0.65,0.77,6]}/>
      <meshBasicMaterial color={warning?'#ca7a42':'#4d9882'} transparent opacity={0.9} side={THREE.DoubleSide}/>
    </mesh>
    {kind==='housing'?<mesh position={[0,0.38,0]}>
      <boxGeometry args={[0.54,0.76,0.53]}/>
      <meshStandardMaterial color={color} transparent opacity={0.52} depthWrite={false}/>
    </mesh>:kind==='solar'?<group>
      <mesh rotation={[-0.3,0,0]} position={[0,0.37,0]}>
        <boxGeometry args={[0.79,0.07,0.63]}/>
        <meshStandardMaterial color={color} transparent opacity={0.62} depthWrite={false}/>
      </mesh>
      <mesh position={[0,0.16,0]}><boxGeometry args={[0.08,0.32,0.08]}/><meshStandardMaterial color="#a6b0a7" transparent opacity={0.6}/></mesh>
    </group>:<mesh position={[0,0.25,0]}>
      <cylinderGeometry args={[0.32,0.37,0.5,12]}/>
      <meshStandardMaterial color={color} transparent opacity={0.55} depthWrite={false}/>
    </mesh>}
  </group>;
}

/**
 * The in-world strategy console is attached to the selected synthetic hex.
 * Values are supplied by SimCore's counterfactual preview; no local economy,
 * city-state mutation, new buildability rule, or empirical claim is introduced.
 */
export function WorldBuildHud({
  position,sectorLabel,terrain,options,selectedKind,onSelectKind,onBuild,occupation,campaignOver=false
}:WorldBuildHudProps){
  const option=options.find(x=>x.kind===selectedKind)??options[0];
  const result=option?.preview;
  const occupied=occupation?.improvement!=='none'&&occupation!==undefined;
  const underConstruction=occupied&&(occupation?.constructionTurnsRemaining??0)>0;
  const risk=!!(result?.accepted&&result.riskFlags.length);
  const canCommit=!campaignOver&&!occupied&&!!result?.accepted;
  const stateLabel=campaignOver?'CAMPAIGN ENDED':underConstruction?'UNDER CONSTRUCTION':occupied?'COMPLETED FACILITY':'PLAN & BUILD';
  return <group name="selected-synthetic-world-plan" position={position}>
    {canCommit&&option&&<ProjectGhost kind={option.kind} warning={risk}/>}
    <Html center position={[0,1.58,0]} zIndexRange={[25,1]}>
      <div className="world-build-card" data-testid="world-build-card"
        onPointerDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()}
        data-plan-kind={option?.kind??'none'} data-site-state={occupied?(underConstruction?'building':'complete'):'available'}>
        <div className="world-build-heading">
          <span>SECTOR {sectorLabel} · {terrain.toUpperCase()}</span>
          <strong>{stateLabel}</strong>
          <small>SYNTHETIC SCENARIO · 3D DECISION</small>
        </div>
        {!occupied&&!campaignOver&&<div className="world-build-options" role="group" aria-label="In-world building plans">
          {options.map(candidate=><button type="button" key={candidate.kind}
            aria-label={'3D preview '+candidate.label}
            aria-pressed={option?.kind===candidate.kind}
            onClick={()=>onSelectKind(candidate.kind)}>{candidate.label}</button>)}
        </div>}
        {occupied?<div className="world-build-occupied" role="status">
          <strong>{occupation?.improvement.replace('_',' ').toUpperCase()}</strong>
          {occupation?.improvement==='water_reuse'&&<b>{waterStage(occupation.constructionTurnsRemaining)}</b>}
          <span>{underConstruction?`${occupation?.constructionTurnsRemaining} quarter(s) to completion`:'Finished construction · effects modeled by the engine'}</span>
        </div>:option&&result?.accepted?<div className="world-build-outcome" aria-live="polite">
          <div className="world-build-cost"><b>{result.costKeur} k€</b><span>{result.buildTurns}Q BUILD · {result.completionReached?'READY Q'+result.completionTurn:'UNFINISHED BY Q12'}</span></div>
          <div className="world-build-deltas">
            <span>WATER <b>{format(result.impact.waterBalanceM3PerDay)} m³/d</b></span>
            <span>POWER <b>{format(result.impact.powerBalanceMWhPerDay)} MWh/d</b></span>
            <span>SERVED HOMES <b>{format(result.impact.servicedDwellings)}</b></span>
          </div>
          {risk&&<p className="world-build-risk" role="note">{result.riskFlags.join(' · ')}</p>}
          <button type="button" className="world-build-confirm" disabled={!canCommit}
            aria-label={'3D confirm '+option?.label+' construction'}
            onClick={()=>onBuild(option.kind)}>CONFIRM BUILD IN WORLD</button>
        </div>:<p className="world-build-blocked" role="status">{result&&!result.accepted?result.reasonCode+': '+result.message:'No available build plan'}</p>}
        {!occupied&&<span className="world-build-caption">PREVIEW IS READ-ONLY · ACTUAL BUILD USES SIMCORE</span>}
      </div>
    </Html>
  </group>;
}
