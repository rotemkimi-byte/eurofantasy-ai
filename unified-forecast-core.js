/* Shadow player model. Live serving and historical replay freeze the same inputs. */
(function(root){
'use strict';
const version='unified-pir-v1';
const finite=Number.isFinite;
const clip=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const mean=values=>values.reduce((a,b)=>a+b,0)/values.length;
const fields=['fieldGoalsAttempted2','fieldGoalsMade2','fieldGoalsAttempted3','fieldGoalsMade3',
 'freeThrowsAttempted','freeThrowsMade','offensiveRebounds','defensiveRebounds','assistances',
 'steals','blocksFavour','foulsReceived','turnovers','foulsCommited','blocksAgainst'];
function components(s){
 if(!fields.every(k=>finite(s?.[k])&&s[k]>=0))return null;
 const {fieldGoalsAttempted2:a2,fieldGoalsMade2:m2,fieldGoalsAttempted3:a3,fieldGoalsMade3:m3,
  freeThrowsAttempted:ft,freeThrowsMade:mf}=s;
 if(m2>a2||m3>a3||mf>ft)return null;
 // A blocked attempt is a field-goal miss and has the separate blocks-against deduction.
 return {fieldScoring:2*m2+3*m3,fieldMisses:m2+m3-a2-a3,freeThrows:2*mf-ft,
  offensiveRebounds:s.offensiveRebounds,defensiveRebounds:s.defensiveRebounds,
  assists:s.assistances,steals:s.steals,blocks:s.blocksFavour,foulsDrawn:s.foulsReceived,
  turnovers:-s.turnovers,fouls:-s.foulsCommited,shotsBlocked:-s.blocksAgainst};
}
function statProfile(rows){
 const totals=Object.fromEntries(fields.map(k=>[k,0]));
 let minutes=0,games=0;
 for(const row of rows){
  const stats={...row.stats,blocksAgainst:row.officialBlocksAgainst??row.stats.blocksAgainst};
  if(!components(stats)||!(row.minutes>0))continue;
  for(const k of fields)totals[k]+=stats[k];
  minutes+=row.minutes;games++;
 }
 if(!minutes)return null;
 const rates=Object.fromEntries(fields.map(k=>[k,totals[k]/minutes]));
 const ledger=components(totals);
 return {games,minutes,rates,pirRate:Object.values(ledger).reduce((a,b)=>a+b,0)/minutes,
  componentRates:Object.fromEntries(Object.entries(ledger).map(([k,v])=>[k,v/minutes]))};
}
const api={version,components,statProfile};
if(typeof module==='object'&&module.exports)module.exports=api;else root.UnifiedForecast=api;
})(typeof globalThis!=='undefined'?globalThis:this);
