import type { CellId, Command, ConstructionKind, GeoCell, ScenarioParams, WorldState } from '../../world-schema/src/index';
import { evaluateCampaign } from './campaign';
import { reduceWorldWithGeography } from './geography';

export type PreviewMetrics = {
  treasuryKeur:number;
  waterBalanceM3PerDay:number;
  powerBalanceMWhPerDay:number;
  dwellings:number;
  servicedDwellings:number;
};
export type PreviewImpact = PreviewMetrics;

/** UI-facing model projection, intentionally not a World Contract change. */
export type BuildDecisionPreview =
  | {accepted:false; reasonCode:string; message:string}
  | {
      accepted:true;
      kind:ConstructionKind;
      costKeur:number;
      buildTurns:number;
      completionTurn:number;
      comparedAtTurn:number;
      completionReached:boolean;
      comparisonNote:string;
      baseline:PreviewMetrics;
      proposal:PreviewMetrics;
      impact:PreviewImpact;
      riskFlags:string[];
    };

function metrics(state:WorldState):PreviewMetrics {
  const values=Object.values(state.cells);
  return {
    treasuryKeur:state.treasuryKeur,
    waterBalanceM3PerDay:state.waterSupplyM3PerDay-state.waterDemandM3PerDay,
    powerBalanceMWhPerDay:state.powerSupplyMWhPerDay-state.powerDemandMWhPerDay,
    dwellings:values.reduce((sum,c)=>sum+c.dwellings,0),
    servicedDwellings:values.reduce((sum,c)=>sum+c.servicedDwellings,0)
  };
}

function difference(left:PreviewMetrics,right:PreviewMetrics):PreviewImpact {
  return {
    treasuryKeur:left.treasuryKeur-right.treasuryKeur,
    waterBalanceM3PerDay:left.waterBalanceM3PerDay-right.waterBalanceM3PerDay,
    powerBalanceMWhPerDay:left.powerBalanceMWhPerDay-right.powerBalanceMWhPerDay,
    dwellings:left.dwellings-right.dwellings,
    servicedDwellings:left.servicedDwellings-right.servicedDwellings
  };
}

/**
 * Counterfactual forecast using only the authoritative geography-aware reducer.
 * Both paths advance the same number of quarters; the ONLY difference is the
 * proposed build command. No UI-side "economics", timestamps or random draws.
 * All values remain SYNTHETIC scenario outputs, not Madrid observations.
 *
 * The function never mutates the input WorldState or adds to the live replay log.
 * When a path terminates or the campaign ends before completion, the returned
 * comparison is explicitly partial rather than a fictitious completed building.
 */
export function previewBuildDecision(
  state:WorldState,
  command:Extract<Command,{kind:'BUILD_WATER_REUSE'|'BUILD_SOLAR'|'BUILD_HOUSING'}>,
  params:ScenarioParams,
  geography:ReadonlyMap<CellId,GeoCell>
):BuildDecisionPreview {
  const accepted=reduceWorldWithGeography(state,command,params,geography);
  if(!accepted.accepted){
    return {accepted:false,reasonCode:accepted.reasonCode,message:accepted.message};
  }
  const kind:ConstructionKind=command.kind==='BUILD_WATER_REUSE'?'water_reuse':
    command.kind==='BUILD_SOLAR'?'solar':'housing';
  const buildTurns=accepted.state.cells[command.cellId].constructionTurnsRemaining;
  const costKeur=state.treasuryKeur-accepted.state.treasuryKeur;
  const completionTurn=state.turn+buildTurns;
  let proposal=accepted.state;
  let baseline=state;
  let advanced=0;
  let interruption:string|undefined;
  const available=Math.max(0,params.maxTurns-state.turn);
  const target=Math.min(buildTurns,available);
  for(let i=0;i<target;i++){
    const without=reduceWorldWithGeography(baseline,{kind:'ADVANCE_TURN'},params,geography);
    const withBuild=reduceWorldWithGeography(proposal,{kind:'ADVANCE_TURN'},params,geography);
    if(!without.accepted||!withBuild.accepted){
      interruption='A scenario path reached a terminal condition before construction finished.';
      break;
    }
    baseline=without.state;
    proposal=withBuild.state;
    advanced++;
  }
  const completionReached=proposal.cells[command.cellId].constructionTurnsRemaining===0;
  const baselineMetrics=metrics(baseline);
  const proposedMetrics=metrics(proposal);
  const status=evaluateCampaign(proposal,params);
  const riskFlags:string[]=[];
  if(proposedMetrics.waterBalanceM3PerDay<0)riskFlags.push('Water deficit at projected quarter');
  if(proposedMetrics.powerBalanceMWhPerDay<0)riskFlags.push('Power deficit at projected quarter');
  if(proposedMetrics.servicedDwellings<proposedMetrics.dwellings)
    riskFlags.push('Some dwellings lack essential services');
  if(status.phase==='lost')riskFlags.push('Projected path ends in campaign loss');
  if(!completionReached)riskFlags.push('Construction not complete within comparable forecast');
  return {
    accepted:true,kind,costKeur,buildTurns,completionTurn,
    comparedAtTurn:state.turn+advanced,completionReached,
    comparisonNote:completionReached?'Compared with no new build over identical quarters':
      interruption??'Campaign ends before this building can complete',
    baseline:baselineMetrics,proposal:proposedMetrics,
    impact:difference(proposedMetrics,baselineMetrics),riskFlags
  };
}
