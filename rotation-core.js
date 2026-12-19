/* Pure pregame calculations shared by the page, the Node scorer and walk-forward tests. */
(function(root){
'use strict';
const version='rotation-e2026-v1';
const finite=Number.isFinite,clip=(x,a,b)=>Math.max(a,Math.min(x,b));
const sum=(rows,f)=>rows.reduce((s,r)=>s+f(r),0);
const fields=['fieldGoalsAttempted2','fieldGoalsAttempted3','freeThrowsAttempted','foulsReceived'];
const positions={Guard:'G',Forward:'F',Center:'C'};
const empty=()=>({minutes:0,counts:[0,0,0,0]});
function history(official,cutoff,publications=null){
 const teams=new Map(),players=new Map(),defense=new Map();
 if(official?.season!=='E2026'||!finite(cutoff))throw Error('Missing E2026 history or cutoff');
 const gameTimes=new Map();
 for(const [code,g] of Object.entries(official.teamGames||{})){
  const time=Date.parse(g.date);
  if(!(time+14400000<=cutoff)||!g.local?.stats||!g.road?.stats)continue;
  if(publications&&!(publications.get(code)>0&&publications.get(code)<=cutoff))continue;
  gameTimes.set(code,time);
  for(const name of [g.local.team,g.road.team]){
   if(!teams.has(name))teams.set(name,[]);
   teams.get(name).push(code);
  }
 }
 for(const codes of teams.values())codes.sort((a,b)=>gameTimes.get(b)-gameTimes.get(a));
 for(const person of Object.values(official.players||{})){
  const id=String(person.playerCode||'').replace(/^P/,'');
  if(!id)continue;
  for(const g of person.games||[]){
   const code=String(g.gameCode),key=g.team+'|'+id;
   if(!gameTimes.has(code)||!teams.get(g.team)?.includes(code)||!(g.minutes>0)||!finite(g.stats?.valuation))continue;
   if(!players.has(key))players.set(key,[]);
   players.get(key).push(g);
   const pos=positions[g.positionName];
   if(!pos||!fields.every(k=>finite(g.stats[k])))continue;
   for(const k of [pos,g.opponent+'|'+pos]){
    if(!defense.has(k))defense.set(k,empty());
    const d=defense.get(k);d.minutes+=g.minutes;
    fields.forEach((f,i)=>{d.counts[i]+=g.stats[f];});
   }
  }
 }
 for(const games of players.values())games.sort((a,b)=>gameTimes.get(String(b.gameCode))-gameTimes.get(String(a.gameCode)));
 return {teams,players,defense};
}
// The exposure is all recent team fixtures since the first appearance, including
// games outside the twelve. A missing official identity cannot create a bargain.
function profile(h,p){
 const games=h.players.get(p.team+'|'+p.id)||[],codes=h.teams.get(p.team)||[];
 const last=games[0],pos=positions[last?.positionName]||p.pos;
 const total=sum(games,g=>g.minutes),n=games.length;
 const recent=codes.slice(0,Math.min(6,1+codes.indexOf(String(games.at(-1)?.gameCode))));
 const used=games.filter(g=>recent.includes(String(g.gameCode)));
 const starts=used.length,regular=n>=2&&total>=20;
 const minutes=n?total/n:0;
 const role=minutes>=21?'core':minutes>=12?'rotation':'bench';
 const key=[p.status,role,starts===recent.length?'all':starts>=3?'some':'few'].join('/');
 const inactive=['out','injured','suspended'].includes(p.status);
 const question=['questionable','doubtful'].includes(p.status);
 const reported=finite(p.probability_of_playing)?clip(p.probability_of_playing,0,1):null;
 const fallback=p.status==='doubtful' ? .25 : question ? .50 : 1;
 const status=inactive?0:(reported??fallback);
 const prior=minutes>=21 ? .98 : minutes>=12 ? .90 : .68;
 const historyRate=(starts+3*prior)/(recent.length+3);
 const prob=n&&status>0?status*historyRate:0;
 const opp=h.defense.get(p.opponent+'|'+pos),league=h.defense.get(pos);
 const relative=fields.map((_,i)=>{
  if(!(opp?.minutes>0&&league?.counts[i]>0))return 0;
  const rate=league.counts[i]/league.minutes;
  // Regularize by positional minutes and cap early-season outliers.
  return clip((opp.counts[i]-rate*opp.minutes)/(rate*(opp.minutes+350)),-.25,.25);
 });
 return {key,pos,regular,prob,status,question,n,starts,recent:recent.length,minutes,relative,
  season:n?sum(games,g=>g.stats.valuation)/n:null,games};
}
function probability(info,policy){
 if(!info.prob)return 0;
 const bucket=policy?.buckets?.[info.key];
 const reliability=bucket?.n>=12?Math.min(.6,bucket.n/(bucket.n+60)):0;
 // Calibrate participation conditional on availability, preserving the medical status prior.
 const adjusted=info.prob*(1-reliability)+reliability*(bucket?.rate??0)*info.status;
 return clip(adjusted,0,Math.min(info.status,info.regular?1:.65));
}
function fromLine(s){
 const two=s.twoAttempts*(s.twoAccuracy??0),three=s.threeAttempts*(s.threeAccuracy??0),ft=s.freeAttempts*(s.freeAccuracy??0);
 const missed=s.twoAttempts+s.threeAttempts-two-three;
 return [2*two,3*three,ft,s.offRebounds+s.defRebounds,s.assists,s.steals,s.blocks,s.drawn,-missed,ft-s.freeAttempts,-s.turnovers,-s.fouls,-Math.min(s.blocked,missed)];
}
// Signed PIR contributions, aligned with fromLine. Missing stats are not zero.
function observed(s){
 if(!s)return null;
 const line=[2*s.fieldGoalsMade2,3*s.fieldGoalsMade3,s.freeThrowsMade,s.totalRebounds,s.assistances,s.steals,s.blocksFavour,s.foulsReceived,
  s.fieldGoalsMade2+s.fieldGoalsMade3-s.fieldGoalsAttempted2-s.fieldGoalsAttempted3,s.freeThrowsMade-s.freeThrowsAttempted,-s.turnovers,-s.foulsCommited,-s.blocksAgainst];
 return line.every(finite)?line:null;
}
// Predict conditional errors. Scale down estimates from short appearances.
// Inputs are identical in the browser and in the pregame replay.
function predictors(p,info,line,j){
 const c=p.components;
 const usage=c.twoAttempts+c.threeAttempts+.44*c.freeAttempts+c.turnovers;
 const defense=info.relative[j===1?1:j===2||j===9?2:j===7?3:0]||0;
 const recent=info.games.slice(0,3);
 const form=sum(recent,g=>g.stats.valuation)/Math.max(1,recent.length)-info.season;
 return [1,line[j]/4,(info.minutes-20)/10,form/8,usage/12,
  c.assists/4,(c.offRebounds+c.defRebounds)/5,c.drawn/4,c.turnovers/2,
  ...info.relative.map(v=>v*5),defense*line[j]].map(x=>finite(x)?clip(x,-3,3):0);
}
function refine(actions,prob,p,info,model){
 if(!model?.active||model.schema!==1||!info.regular||!(prob>0)||!p.components||model.weights?.length!==13)return actions;
 const line=actions.map(x=>x/prob);
 const player=model.players?.[p.team+'|'+p.id],opp=model.opponents?.[p.opponent+'|'+info.pos];
 const shifts=line.map((x,j)=>{
  const features=predictors(p,info,line,j),w=model.weights[j];
  const delta=features.reduce((s,v,k)=>s+v*w[k],0)+(player?.[j]??0)+(opp?.[j]??0);
  return clip(delta,-.25*Math.abs(x),.25*Math.abs(x));
 });
 if(!shifts.every(finite))return actions;
 const scale=Math.min(1,2/Math.max(.001,Math.abs(sum(shifts,x=>x))));
 const out=actions.map((x,j)=>x+prob*scale*shifts[j]);
 out[12]=Math.max(out[12],out[8]);
 return out;
}
function seasonActions(info){
 const out=Array(13).fill(0);
 for(const g of info.games){
  const line=observed(g.stats);
  if(!line)return null;
  line.forEach((v,i)=>{out[i]+=v/info.n;});
 }
 return out;
}
// Preserve shot accounting: a volume change moves both makes and misses.
// Opponent residuals are learned on top of the frozen D line, never on its labels.
function adjust(s,info,policy){
 const row={...s},k=policy?.coeff||{};
 for(const [i,key] of ['twoAttempts','threeAttempts','freeAttempts','drawn'].entries()){
  const beta=k[key]??0;
  row[key]*=1+clip(beta,0,1)*info.relative[i];
 }
 const before=fromLine(s),after=fromLine(row);
 return {actions:after,volumeImpact:sum(after,v=>v)-sum(before,v=>v)};
}
function member(p,info,minutes,policy,signals=[]){
 const chance=probability(info,policy);
 const recent=info.games.slice(0,3),mean=recent.length?sum(recent,g=>g.minutes)/recent.length:0;
 const role=clip(minutes*.85+mean*.15,0,40);
 // Unproven players never receive a price-based 14 or 19 minute floor.
 const conditional=info.regular?role:Math.min(role,info.minutes,12);
 return {pos:info.pos,chance,conditional,cap:info.regular?40:Math.min(12,info.minutes),
  signals,eligible:!!(info.regular&&chance>0&&info.starts>0&&minutes>0),n:info.n};
}
// Soft position targets reflect the actual club's rotation. A capped proportional
// allocation redistributes only to eligible teammates, never beyond 40 minutes if active.
function budgets(h,team){
 const codes=(h.teams.get(team)||[]).slice(0,6),mins={G:0,F:0,C:0};
 for(const [key,games] of h.players)if(key.startsWith(team+'|'))for(const g of games){
  const pos=positions[g.positionName];
  if(pos&&codes.includes(String(g.gameCode)))mins[pos]+=g.minutes;
 }
 const total=Object.values(mins).reduce((a,b)=>a+b,0);
 if(!total)return {};
 return Object.fromEntries(Object.entries(mins).map(([pos,m])=>[pos,200*m/total]));
}
function allocate(members,targets={},overrides=[0,0,0]){
 const raw=members.map(m=>m.chance*m.conditional*(1+.003*sumIndexes(m.signals,overrides)));
 const groups={};
 members.forEach((m,i)=>{groups[m.pos]=(groups[m.pos]||0)+raw[i];});
 const weights=members.map((m,i)=>{
  const group=groups[m.pos],ratio=group&&targets[m.pos]?targets[m.pos]/group:1;
  return raw[i]*clip(1+.45*(ratio-1),.80,1.25);
 });
 const cap=members.map((m,i)=>weights[i]>0?m.chance*m.cap:0);
 const result=weights.map(()=>0);
 let left=200,active=weights.map((_,i)=>i).filter(i=>cap[i]>0);
 while(left>1e-9&&active.length){
  const total=sum(active,i=>weights[i]);
  if(!(total>0))break;
  const saturated=active.filter(i=>left*weights[i]/total>=cap[i]);
  if(!saturated.length){for(const i of active)result[i]=left*weights[i]/total;left=0;break;}
  for(const i of saturated){result[i]=cap[i];left-=cap[i];}
  active=active.filter(i=>!saturated.includes(i));
 }
 return {minutes:result,reserve:Math.max(0,left)};
}
function sumIndexes(signals,overrides){
 return overrides.reduce((n,w,i)=>n+w*(signals?.[i]||0),0);
}
// Use exactly this path for saved inputs, the Node scorer and the browser.
// Inputs are known before tipoff. Team minutes are expectations including DNP.
// A conditional PIR blends two per-appearance estimates, one of them stabilized
// by season totals. Status is applied once, after the conditional projection.
function projectTeam(rows,targets,policy={}){
 const members=rows.map(({info,p,signals})=>member(p,info,p.components?.minutes??info.minutes,policy,signals));
 const budget=allocate(members,targets);
 const team={members,targets};
 return rows.map(({p,info},index)=>{
  const m=members[index],minutes=budget.minutes[index],prob=m.chance;
  const ifMinutes=prob>0?minutes/prob:0;
  const c=p.components,base=info.n?seasonActions(info):null;
  const fitted=c?.minutes>0&&finite(p.D)&&fromLine(c).every(finite);
  const line=fitted?adjust(c,info,policy):null;
  const mix=fitted?(base?clip(policy.mix??.5,0,1):0):1;
  const supported=!!(info.n&&(line||base));
  const scale=ifMinutes>0&&fitted?ifMinutes/c.minutes:0;
  const actions=Array.from({length:13},(_,j)=>{
   if(!supported||!minutes)return 0;
   const regularized=(base?.[j]??0)*Math.min(1,ifMinutes/info.minutes||0);
   // For a verified rotation player the season branch estimates a typical
   // appearance. Limit a cameo's rate when only one short game is known.
   const seasonal=!fitted&&info.regular?(base?.[j]??0)*ifMinutes/info.minutes:
    info.regular?(base?.[j]??0):regularized;
   return prob*((1-mix)*(line?.actions[j]??0)*scale+mix*seasonal);
  });
  const impact=prob*(1-mix)*scale*(line?.volumeImpact??0);
  return {actions:fitted?refine(actions,prob,p,info,policy.residual):actions,minutes,fitted,rotation:{version,team,index,prob,ifMinutes,
   supported,eligible:supported&&m.eligible,starts:info.starts,recent:info.recent,
   reserve:budget.reserve,mix,impact},sample:info.n};
 });
}
function roleMinutes(rotation,overrides){
 const {members,targets}=rotation.team;
 return allocate(members,targets,overrides).minutes[rotation.index];
}
const api={observed,predictors,refine,projectTeam,roleMinutes,version,history,profile,probability,fromLine,seasonActions,adjust,member,budgets,allocate};
if(typeof module==='object'&&module.exports)module.exports=api;else root.PirRotation=api;
})(globalThis);
