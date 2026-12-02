import { useState } from 'react';
import './decisionPreview.css';

export type PreviewCounters = {
  treasuryKeur:number;
  waterBalanceM3PerDay:number;
  powerBalanceMWhPerDay:number;
  dwellings:number;
  servicedDwellings:number;
};
export type DecisionResult =
 | {accepted:false;reasonCode:string;message:string}
 | {
   accepted:true;costKeur:number;buildTurns:number;completionTurn:number;
   comparedAtTurn:number;completionReached:boolean;comparisonNote:string;
   proposal:PreviewCounters;baseline:PreviewCounters;impact:PreviewCounters; riskFlags:string[];
 };
export type DecisionOption = {
  kind:'water_reuse'|'solar'|'housing';
  label:string;
  preview:DecisionResult;
};
type Props={
  options:DecisionOption[];
  sectorLabel:string;
  selectedKind?:DecisionOption['kind'];
  onSelectedKind?:(kind:DecisionOption['kind'])=>void;
};
const readable=(n:number,signed=false)=>new Intl.NumberFormat('en-GB',{
  maximumFractionDigits:0,signDisplay:signed?'always':'auto'
}).format(n);
const measures=[
  {field:'treasuryKeur',label:'Treasury',unit:'k€'},
  {field:'waterBalanceM3PerDay',label:'Water balance',unit:'m³/day'},
  {field:'powerBalanceMWhPerDay',label:'Power balance',unit:'MWh/day'},
  {field:'dwellings',label:'Homes',unit:'dwellings'},
  {field:'servicedDwellings',label:'Serviced homes',unit:'dwellings'}
] as const;

/**
 * Read-only comparisons. This component never dispatches, spends, alters a
 * command log or calculates resource effects; all numbers arrive from SimCore.
 */
export function DecisionPreview({options,sectorLabel,selectedKind,onSelectedKind}:Props){
  const [localPicked,setLocalPicked]=useState<DecisionOption['kind']>('solar');
  const picked=selectedKind??localPicked;
  const setPicked=(kind:DecisionOption['kind'])=>{setLocalPicked(kind);onSelectedKind?.(kind);};
  const selected=options.find(o=>o.kind===picked)??options[0];
  const result=selected?.preview;
  return <section className="decision-preview" aria-label="Construction decision preview" data-testid="decision-preview">
    <div className="decision-preview-heading">
      <span className="eyebrow">STRATEGY LAB · SYNTHETIC SCENARIO</span>
      <h3>Compare before building</h3>
      <p>Sector {sectorLabel} · Engine-derived outcomes versus taking no new construction action.</p>
    </div>
    <div className="decision-options" role="group" aria-label="Construction comparison choices">
      {options.map(option=>{
        const forecast=option.preview;
        return <button type="button" className={'decision-option'+(selected?.kind===option.kind?' selected':'')}
          aria-pressed={selected?.kind===option.kind}
          aria-label={'Preview '+option.label}
          key={option.kind} onClick={()=>setPicked(option.kind)}>
          <strong>{option.label}</strong>
          {forecast.accepted?<><span>{readable(forecast.costKeur)} k€ · {forecast.buildTurns} quarter{forecast.buildTurns===1?'':'s'}</span>
            <small>{forecast.completionReached?'Completes Q'+forecast.completionTurn:'Not complete by campaign horizon'}</small></>:
            <><span>Unavailable</span><small>{forecast.reasonCode}</small></>}
        </button>;
      })}
    </div>
    {selected&&result&&<div className="decision-details" aria-live="polite">
      {result.accepted?<>
        <div className="decision-detail-title">
          <strong>{selected.label} · projected Q{result.comparedAtTurn}</strong>
          <span>{result.completionReached?'ENGINE PROJECTION':'PARTIAL PROJECTION'}</span>
        </div>
        <p className="decision-basis">{result.comparisonNote}. Unchanged scenario and seed; no other new build.</p>
        <table className="decision-metrics">
          <caption>Projected comparison at the same quarter, synthetic values</caption>
          <thead><tr><th>Resource</th><th>No build</th><th>With build</th><th>Difference</th></tr></thead>
          <tbody>{measures.map(row=><tr key={row.field}>
            <th scope="row">{row.label}<small>{row.unit}</small></th>
            <td>{readable(result.baseline[row.field])}</td>
            <td>{readable(result.proposal[row.field])}</td>
            <td className={result.impact[row.field]<0?'decrease':'increase'}>
              {readable(result.impact[row.field],true)}
            </td>
          </tr>)}</tbody>
        </table>
        {result.riskFlags.length>0?<div className="decision-risks" role="note">
          <strong>Projected constraints</strong>
          <ul>{result.riskFlags.map(flag=><li key={flag}>{flag}</li>)}</ul>
        </div>:<p className="decision-no-risks">No additional resource warning flagged at this comparison horizon.</p>}
      </>:<div className="decision-unavailable" role="status">
        <strong>Cannot build {selected.label}</strong>
        <p>{result.reasonCode}: {result.message}</p>
      </div>}
      <p className="decision-disclaimer">PREVIEW ONLY · NO TREASURY SPENT · NOT AN OFFICIAL MADRID FORECAST. Use a Build action below to commit.</p>
    </div>}
  </section>;
}
