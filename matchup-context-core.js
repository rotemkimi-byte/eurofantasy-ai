/* Pure, bounded context extension shared by browser and snapshots. */
(function(root){
'use strict';
const num=v=>v==null||v===''||!Number.isFinite(Number(v))?null:Number(v);
const clip=(v,a,b)=>Math.max(a,Math.min(b,v));
const identity=typeof module!=='undefined'&&module.exports?require('./player-identity-core.js'):root.PlayerIdentity;
  const key = value => identity.key(value);
function valid(data,now=Date.now()){
 const time=Date.parse(data?.updated_at);return data?.schema==='matchup-context-v1'&&data.season==='E2026'&&Number.isFinite(time)&&time<=now+300000&&now-time<36*3600000;
}
function rosterMatches(info, roster, team){
 if(!Array.isArray(roster))return true;
 const rows=roster.filter(p=>p.team===team&&['G','F','C'].includes(p.pos));
 if(!rows.length)return false;
 const missing=rows.filter(p=>['out','questionable'].includes(p.status));
 const saved=info?.availability?.missing;
 if(!Array.isArray(saved)||missing.length!==saved.length)return false;
 return missing.every(p=>saved.some(m=>key(m.name)===key(p)&&m.status===p.status&&
  Math.abs((num(m.missingProbability)??0)-(p.status==='out'?1:1-clip(num(p.probability_of_playing)??.5,0,1)))<.001));
}
const matchFields=['margin','winProb','teamPoints','p20','p11_20','p1_10','l1_10','l11_20','l20','source'];
function applyTeams(matches,data,roster){
 // Restore the raw forecast first: repeated calls never compound adjustments.
 for(const m of Object.values(matches)){
  if(m.contextBase)Object.assign(m,m.contextBase);
  delete m.context;delete m.contextBase;
 }
 if(!valid(data))return false;
 for(const [t,info] of Object.entries(data.teams||{})){
  const m=matches[t],rival=data.teams?.[info.opponent];
  if(!m||m.opponent!==info.opponent||!!m.home!==info.home||num(info.margin)==null||num(info.winProb)==null)continue;
  if(num(info.baseMargin)!=null&&Math.abs(info.baseMargin-m.margin)>.02)continue;
  if(!rosterMatches(info,roster,t)||!rosterMatches(rival,roster,info.opponent))continue;
  m.contextBase=Object.fromEntries(matchFields.map(k=>[k,m[k]]));
  if(!info.display)continue;
  Object.assign(m,info.display);
  m.context=info;m.source='EuroLeague model + available roster + opponent strength';
 }
 return true;
}
function teamExplanation(m,data){
 const info=m?.context;
 if(!valid(data)||!info||!Object.values(data.teams||{}).includes(info)||m.opponent!==info.opponent||m.home!==info.home)return null;
 if(!info.availability||num(info.rosterDelta)==null)return null;
 const before=info.before;
 if(!Number.isFinite(before))return null;
 return {before,after:m.winProb,change:m.winProb-before,marginDelta:info.rosterDelta,
  own:info.availability,opponent:data.teams?.[info.opponent]?.availability,updated_at:data.updated_at};
}
const api={applyTeams,valid,key,rosterMatches,teamExplanation};if(typeof module!=='undefined'&&module.exports)module.exports=api;root.MatchupContext=api;
})(typeof window!=='undefined'?window:globalThis);
