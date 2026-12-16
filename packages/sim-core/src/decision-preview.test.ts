import { describe, expect, it } from 'vitest';
import type { CellId, GeoCell, WorldState } from '../../world-schema/src/index';
import { canonicalStateHash, replay } from './index';
import { createSyntheticWorld, SYNTHETIC_PARAMS } from './fixtures';
import { previewBuildDecision } from './decision-preview';

const geography=new Map<CellId,GeoCell>();
for(let i=0;i<5;i++){
  geography.set('synthetic-'+i,{
    id:'synthetic-'+i,centerLat:40.42,centerLon:-3.7,
    terrain:i===4?'water':'urban',buildable:i!==4,
    provenance:{terrain:{kind:'synthetic',caveat:'Test fixture, not Madrid geography'}}
  });
}
function initial(seed=2026){return createSyntheticWorld(seed,5);}

describe('authoritative construction decision preview',()=>{
  it('compares solar to waiting without mutating state or event log',()=>{
    const world=initial();
    const before=canonicalStateHash(world);
    const preview=previewBuildDecision(world,{kind:'BUILD_SOLAR',cellId:'synthetic-0'},SYNTHETIC_PARAMS,geography);
    expect(preview.accepted).toBe(true);
    if(!preview.accepted)return;
    expect(preview.costKeur).toBe(80);
    expect(preview.buildTurns).toBe(1);
    expect(preview.completionReached).toBe(true);
    expect(preview.comparedAtTurn).toBe(1);
    expect(preview.impact.treasuryKeur).toBe(-80);
    expect(preview.impact.powerBalanceMWhPerDay).toBe(95);
    expect(preview.impact.waterBalanceM3PerDay).toBe(0);
    expect(preview.impact.servicedDwellings).toBe(0);
    expect(canonicalStateHash(world)).toBe(before);
    expect(world.eventLog).toHaveLength(0);
  });

  it('models two-quarter water recovery and its actual power cost',()=>{
    const preview=previewBuildDecision(initial(),{kind:'BUILD_WATER_REUSE',cellId:'synthetic-1'},SYNTHETIC_PARAMS,geography);
    expect(preview.accepted).toBe(true);
    if(!preview.accepted)return;
    expect(preview.comparedAtTurn).toBe(2);
    expect(preview.completionReached).toBe(true);
    expect(preview.impact.waterBalanceM3PerDay).toBe(65);
    expect(preview.impact.powerBalanceMWhPerDay).toBe(-14);
    expect(preview.impact.treasuryKeur).toBe(-100);
  });

  it('flags actual housing utility shortages and unsupplied homes',()=>{
    const preview=previewBuildDecision(initial(),{kind:'BUILD_HOUSING',cellId:'synthetic-2'},SYNTHETIC_PARAMS,geography);
    expect(preview.accepted).toBe(true);
    if(!preview.accepted)return;
    expect(preview.impact.dwellings).toBe(60);
    expect(preview.impact.servicedDwellings).toBeLessThan(60);
    expect(preview.proposal.waterBalanceM3PerDay).toBeLessThan(0);
    expect(preview.proposal.powerBalanceMWhPerDay).toBeLessThan(0);
    expect(preview.riskFlags).toContain('Some dwellings lack essential services');
    expect(preview.riskFlags).toContain('Water deficit at projected quarter');
  });

  it('rejects geo-locked tiles and insufficient funds without side effects',()=>{
    const world=initial();
    const hash=canonicalStateHash(world);
    const locked=previewBuildDecision(world,{kind:'BUILD_SOLAR',cellId:'synthetic-4'},SYNTHETIC_PARAMS,geography);
    expect(locked).toMatchObject({accepted:false,reasonCode:'UNBUILDABLE_GEO_CELL'});
    const poor:WorldState={...world,treasuryKeur:10};
    const rejected=previewBuildDecision(poor,{kind:'BUILD_HOUSING',cellId:'synthetic-0'},SYNTHETIC_PARAMS,geography);
    expect(rejected).toMatchObject({accepted:false,reasonCode:'INSUFFICIENT_FUNDS'});
    expect(canonicalStateHash(world)).toBe(hash);
    expect(poor.treasuryKeur).toBe(10);
  });

  it('reports an unfinished build rather than promising production beyond turn 12',()=>{
    const world=replay(initial(),Array.from({length:11},()=>({kind:'ADVANCE_TURN' as const})),SYNTHETIC_PARAMS);
    const preview=previewBuildDecision(world,{kind:'BUILD_WATER_REUSE',cellId:'synthetic-1'},SYNTHETIC_PARAMS,geography);
    expect(preview.accepted).toBe(true);
    if(!preview.accepted)return;
    expect(preview.completionReached).toBe(false);
    expect(preview.comparedAtTurn).toBe(12);
    expect(preview.completionTurn).toBe(13);
    expect(preview.impact.waterBalanceM3PerDay).toBe(0);
    expect(preview.impact.treasuryKeur).toBe(-100);
    expect(preview.riskFlags).toContain('Construction not complete within comparable forecast');
  });

  it('is deterministic for 100 seeds and does not change their canonical hashes',()=>{
    for(let seed=0;seed<100;seed++){
      const state=initial(seed);
      const before=canonicalStateHash(state);
      const first=previewBuildDecision(state,{kind:'BUILD_HOUSING',cellId:'synthetic-0'},SYNTHETIC_PARAMS,geography);
      const second=previewBuildDecision(state,{kind:'BUILD_HOUSING',cellId:'synthetic-0'},SYNTHETIC_PARAMS,geography);
      expect(first).toEqual(second);
      expect(canonicalStateHash(state)).toBe(before);
    }
  });
});
