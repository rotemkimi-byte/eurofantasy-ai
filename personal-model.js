(()=>{
const I=window.PlayerIdentity;
let rows=new Map(),forms=new Map(),coaches={};
window.setForecastResults=(policy,official)=>{
 const next=new Map();
 for(const [team,group] of Object.entries(policy.teams))for(const row of group.rows){
   if(!row.forecast||!Array.isArray(row.signals))throw Error('Missing published forecast');
   next.set(row.id,{team,row});
 }
 rows=next;coaches=policy.coaches||{};
 const provided=new Map(Object.entries(window.__recentFormData?.players||{}).map(([k,v])=>[I.key(k),v]));
 forms=new Map(players.map(p=>[I.key(p),I.recentFromOfficial(I.lookup(official.players,p),provided.get(I.key(p)))]));
};
window.readForecastResult=p=>{
 const entry=rows.get(p.fantasy_id),match=matchup(p);
 if(p.pos==='H'&&coaches[p.fantasy_id])return {...coaches[p.fantasy_id],livePrice:p.price,match};
 const valid=entry&&entry.team===PersonalForecast.team(p.team)&&entry.row.opponent===PersonalForecast.team(match.opponent||p.opponent)&&entry.row.status===p.status;
 const result=valid?entry.row.forecast:{expected:0,minutes:0,matchPct:0,injuryBoost:0,injuryUsagePct:0,missingStars:[],basePir:0,baseMin:0,confidence:0,floor:0,ceiling:0,value:0,squadEligible:false,source:'pending',dataQuality:{partial:true}};
 return {...result,match,livePrice:Number(p.price),recentForm:forms.get(I.key(p))||null,positionMatchup:window.__positionDefense?.[PersonalForecast.team(match.opponent)]?.[p.pos]||null};
};
window.__personalModelReady=true;
})();