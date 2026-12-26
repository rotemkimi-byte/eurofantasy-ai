(function(root){
'use strict';
const version='rotation-e2026-v1';
const finite=Number.isFinite,clip=(x,a,b)=>Math.max(a,Math.min(x,b));
const sum=(rows,f)=>rows.reduce((s,r)=>s+f(r),0);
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
function roleMinutes(rotation,overrides){
 const {members,targets}=rotation.team;
 return allocate(members,targets,overrides).minutes[rotation.index];
}
root.PirRotation={roleMinutes,version};
})(globalThis);
