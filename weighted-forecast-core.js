/* The same weight calculation serves live predictions and frozen round reports. */
(function(root){
'use strict';
const node=typeof module==='object'&&module.exports;
const R=node?require('./rotation-core.js'):root.PirRotation;
const identity=node?require('./player-identity-core.js'):root.PlayerIdentity;
const definitions=[
 ['market','שוק שחקנים',3,'מחיר השוק מול הצפי האישי ההיסטורי.'],
 ['playerMatchup','מאצ׳אפ שחקנים',8,'PIR לדקה במפגשים קודמים, או התאמה לפי נטיית השחקן לאיבודים ולזריקות שנחסמו מול הגנת היריבה.'],
 ['performance','גרפי ביצועים',16,'שינוי בנקודות מהשדה לניסיון קליעה בשלוש ההופעות האחרונות. דקות וזריקות נמדדות בנפרד.'],
 ['injuries','פציעות',8,'תוספת דקות ומעורבות שמקורה בחיסורי חברי סגל. סטטוס שחקן בחוץ נשמר בחישוב הבסיס.'],
 ['usage','מדד Usage',8,'שינוי ב־Usage מהבוקס־סקור הרשמי, לפי אירועים וחשיפה.'],
 ['defense','מדדי הגנה וריבאונד',5,'סיכויי ריבאונד לפי ההחטאות והריבאונד שהיריבה מאפשרת, ביחס לסגנון השחקן.'],
 ['freeThrows','עונשין · שחקנים',4,'שינוי בתפוקת העונשין לדקה, כולל מחיר ההחטאות ב־PIR.'],
 ['box','נתונים נקיים',8,'מגמת אסיסטים, ריבאונד הגנה, חטיפות וחסימות לדקה.'],
 ['negative','פעולות שליליות',4,'מגמת איבודים, עבירות, זריקות שנחסמו והחטאות מהשדה לדקה.'],
 ['shotMap','מפת זריקות',4,'דיוק שמאפשרת היריבה ליד הסל, מחצי מרחק ומחוץ לקשת, לפי תמהיל הזריקות.'],
 ['plusMinus','פלוס־מינוס',2,'שינוי בפלוס־מינוס ל־40 דקות. משקל נמוך בגלל השפעת ההרכב והיריבה.'],
 ['lineups','הרכבי קליעה',2,'קצב קליעה בהרכבים מאומתים שכל חבריהם זמינים, מול שאר הדקות המאומתות.'],
 ['playerDna','DNA שחקן',4,'שיעור נקודות במתפרצת, בהזדמנות שנייה ואחרי איבוד, מול מה שהיריבה מאפשרת.'],
 ['teamMarket','שוק קבוצות',2,'מגמת חלקו של השחקן בדקות הקבוצה.'],
 ['teamMatchup','מאצ׳אפ קבוצות',4,'קצב הפוזשנים של שתי הקבוצות לעומת הליגה.'],
 ['pirWeakness','חולשת PIR',7,'ה־PIR שהיריבה מאפשרת לעמדה, ביחס להגנה שלה בשאר העמדות ובהתחשב באיכות היריבים.'],
 ['teamMetrics','מדד קבוצות',2,'נקודות שהיריבה מאפשרת ל־100 פוזשנים לעומת הליגה.'],
 ['teamFreeThrows','עונשין · קבוצות',2,'עבירות שהיריבה מבצעת ל־100 פוזשנים, לפי הנטייה של השחקן לסחוט עבירות.'],
 ['teamDna','DNA קבוצתי',2,'התאמה בין סגנון המסירות של קבוצת השחקן, המסירות שהיריבה מאפשרת ותמהיל הקליעה שלו.'],
 ['absence','המלצות חיסורים',3,'שינוי בדקות בעבר כששחקן שחסר כעת נרשם ושיחק או נרשם וישב.'],
 ['bargains','מציאות',1,'תפוקת עבר של שחקן מתחת ל־10 קרדיט, ביחס לסף של PIR אחד לקרדיט.'],
 ['surprises','הפתעות לרעה',1,'תדירות הופעות של עד 10 PIR בקרב שחקנים שמחירם הנוכחי 13 קרדיט ומעלה.']
].map(([id,label,weight,description])=>({id,label,weight,description}));
const defaults=Object.fromEntries(definitions.map(d=>[d.id,d.weight]));
const num=value=>typeof value==='number'&&Number.isFinite(value)?value:null;
const clip=(n,low,high)=>Math.max(low,Math.min(high,n));
const divide=(a,b)=>num(a)!==null&&b>0?a/b:null;
const sum=(rows,read)=>rows.reduce((s,r)=>s+read(r),0);
function rate(rows,read,exposure=r=>r.minutes){
 const values=rows.map(r=>[read(r),exposure(r)]).filter(([a,b])=>num(a)!==null&&num(b)!==null&&b>0);
 return divide(sum(values,r=>r[0]),sum(values,r=>r[1]));
}
const stat=(...keys)=>r=>keys.every(k=>num(r.stats?.[k])!==null)?sum(keys,k=>r.stats[k]):null;
const difference=(a,b)=>num(a)===null||num(b)===null?null:a-b;
const compare=(a,b,scale)=>{const d=difference(a,b);return d===null?null:d/scale;};
const relative=(a,b,scale)=>b>0?compare(a,b,b*scale):null;
const strength=(v,n,k=4)=>num(v)===null?null:clip(v,-1,1)*n/(n+k);
const average=values=>{const a=values.filter(v=>num(v)!==null);return a.length?sum(a,v=>v)/a.length:null;};
function valid(weights){
 return definitions.every(({id})=>num(weights?.[id])!==null&&weights[id]>=0&&weights[id]<=100)
  &&Math.abs(sum(definitions,d=>weights[d.id])-100)<.00001;
}
function normalize(weights){
 const values=definitions.map(d=>clip(num(weights?.[d.id])??0,0,100));
 const total=sum(values,v=>v);
 if(!total)return {...defaults};
 const raw=values.map(v=>v/total*100),rounded=raw.map(Math.floor);
 raw.map((v,i)=>[i,v-rounded[i]]).sort((a,b)=>b[1]-a[1])
  .slice(0,100-sum(rounded,v=>v)).forEach(([i])=>rounded[i]++);
 return Object.fromEntries(definitions.map(({id},i)=>[id,rounded[i]]));
}
const shotZone=s=>s.type?.startsWith('3')?2:Math.hypot(s.x,s.y)<=200?0:1;
const attackKeys=['fastbreak','secondChance','offTurnover'];
function events(){
 return {zones:Array.from({length:3},()=>[0,0]),attacks:attackKeys.map(()=>[0,0]),contexts:Array.from({length:3},()=>Array.from({length:4},()=>[0,0])),games:0};
}
function addEvents(target,rows){
 let covered=false;
 for(const r of rows){
  if(!r.shotCoverage)continue;
  covered=true;
  for(const s of r.shots||[]){
   if(s.type?.startsWith('FT'))continue;
   if(num(s.x)!==null&&num(s.y)!==null){
    const zone=shotZone(s),made=Number(!!s.made);
    const z=target.zones[zone];z[0]+=made;z[1]++;
    if(attackKeys.every(k=>typeof s[k]==='boolean')){
     const tag=attackKeys.findIndex(k=>s[k])+1;
     const context=target.contexts[zone][tag];context[0]+=made;context[1]++;
    }
   }
  }
  for(const s of r.shots||[]){
   if(!s.made||!s.points)continue;
   attackKeys.forEach((key,i)=>{
    if(typeof s[key]!=='boolean')return;
    target.attacks[i][0]+=s[key]?s.points:0;
    target.attacks[i][1]+=s.points;
   });
  }
 }
 if(covered)target.games++;
}
function build(official,advanced,{key,team,asOf=Date.now()}){
 // Official results files contain completed box scores. This additional gate
 // also excludes the current fixture and protects replay from future rows.
 const before=date=>official?.season==='E2026'&&Date.parse(date)+4*3600000<=asOf;
 const profiles=new Map(),teams=new Map(),league=[],allowed=new Map(),leagueEvents=events(),byGame=new Map();
 for(const [code,g] of Object.entries(official?.teamGames||{})){
  if(!before(g.date)||!g.local?.stats||!g.road?.stats)continue;
  for(const [side,other] of [[g.local,g.road],[g.road,g.local]]){
   const own=side.stats,opp=other.stats;
   const possessions=s=>{
    const attempts=stat('fieldGoalsAttempted2','fieldGoalsAttempted3','turnovers')({stats:s});
    return attempts!==null&&num(s.freeThrowsAttempted)!==null&&num(s.offensiveRebounds)!==null
     ? attempts+.44*s.freeThrowsAttempted-s.offensiveRebounds:null;
   };
   const a=possessions(own),b=possessions(opp),pace=a>0&&b>0?(a+b)/2:null;
   const row={own,opp,pace,minutes:side.gameMinutes};
   const name=team(side.team);
   if(!teams.has(name))teams.set(name,[]);
   teams.get(name).push(row);
   byGame.set(code+'|'+name,row);league.push(row);
  }
 }
 const advancedGames=advanced?.season==='E2026'?advanced.games:{};
 const eventRows=new Map(),rosters=new Map();
 for(const [code,g] of Object.entries(advancedGames||{})){
  if(!before(g.date))continue;
  const byOpponent=new Map(),roster=new Map();
  for(const p of Object.values(g.players||{})){
   const name=key(p),club=team(p.team),opponent=team(p.opponent);
   eventRows.set(code+'|'+name+'|'+club,p);
   roster.set(name+'|'+club,p.minutes);
   if(!opponent)continue;
   if(!byOpponent.has(opponent))byOpponent.set(opponent,[]);
   byOpponent.get(opponent).push(p);
  }
  rosters.set(code,roster);
  for(const [opp,rows] of byOpponent){
   if(!allowed.has(opp))allowed.set(opp,events());
   addEvents(allowed.get(opp),rows);addEvents(leagueEvents,rows);
  }
 }
 for(const p of Object.values(official?.players||{})){
  const id=key(p);
  const rows=(p.games||[]).filter(g=>g.minutes>0&&before(g.date)).map(g=>{
   const club=team(g.team),code=String(g.gameCode),a=eventRows.get(code+'|'+id+'|'+club);
   return {...g,team:club,opponent:team(g.opponent),
    stats:{...a?.stats,...g.stats,blocksAgainst:a?.stats?.blocksAgainst},
    officialBlocksAgainst:g.stats?.blocksAgainst,
    teamMinutes:byGame.get(code+'|'+club)?.minutes,event:a,roster:rosters.get(code)};
  }).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
  if(rows.length)profiles.set(id,profiles.has(id)?null:rows);
 }
 const teamSummary=rows=>{
  const perPoss=read=>rate(rows,read,r=>r.pace);
  return {games:rows.length,pace:rate(rows,r=>r.pace,r=>r.minutes),allowed:perPoss(r=>r.opp.points),
   fouls:perPoss(r=>r.own.foulsCommited),misses:perPoss(r=>{
    const s=r.opp;
    const a=stat('fieldGoalsAttempted2','fieldGoalsAttempted3')({stats:s}),m=stat('fieldGoalsMade2','fieldGoalsMade3')({stats:s});
    return difference(a,m);
   }),oreb:rate(rows,r=>r.opp.offensiveRebounds,r=>{
    const a=r.opp.offensiveRebounds,b=r.own.defensiveRebounds;return num(a)!==null&&num(b)!==null?a+b:null;
   }),assists:rate(rows,r=>r.own.assistances,r=>stat('fieldGoalsMade2','fieldGoalsMade3')({stats:r.own})),
   allowedAssists:rate(rows,r=>r.opp.assistances,r=>stat('fieldGoalsMade2','fieldGoalsMade3')({stats:r.opp}))};
 };
 const all=teamSummary(league),clubs=new Map([...teams].map(([name,rows])=>[name,teamSummary(rows)]));
 const personalEvents=new Map();
 for(const [id,rows] of profiles){
  if(!rows)continue;
  const e=events();
  for(const row of rows)if(row.event)addEvents(e,[row.event]);
  personalEvents.set(id,e);
 }
 const dna=root.PlayerDnaMetrics||(typeof module==='object'&&module.exports?require('./dna-player-core.js'):null);
 const contexts=new Map();
 const playerDna=(record,fixtureCode=null)=>{
  if(!dna)return null;
  if(!contexts.has(fixtureCode))contexts.set(fixtureCode,dna.seasonContext(official,advanced,asOf,{pregame:true,fixtureCode}));
  return dna.features(record,contexts.get(fixtureCode));
 };
 const PD=root.PositionDefense||(typeof module==='object'&&module.exports?require('./position-defense-core.js'):null);
 const positionDefense=PD?.build(official,{key,team,asOf});
 return {key,team,profiles,clubs,all,allowed,leagueEvents,personalEvents,playerDna,positionDefense,
  completedCodes:[...new Set([...byGame.keys()].map(k=>k.split('|')[0]))]};
}
// Every opponent-dependent component, including positional PIR, is neutralized.
const matchupSignals = new Set(['pirWeakness','playerMatchup','defense','shotMap','playerDna',
 'teamMatchup','teamMetrics','teamFreeThrows','teamDna']);
// One order for the fitted and historical action vectors.
const actionLabels=['נקודות משתיים','נקודות משלוש','נקודות מהעונשין','ריבאונדים','אסיסטים','חטיפות','חסימות','עבירות שסחט','החטאות מהשדה','החטאות עונשין','איבודים','עבירות שביצע','חסימות שספג'];
function attachCalendar(data,schedule,meta,archive){
 data.calendar=new Map();
 const round=Number(meta?.matchday_number);
 const savedAt=Date.parse(archive?.created_at);
 for(const g of schedule?.data||[]){
  const start=Date.parse(g.utcDate);
  if(g.season?.code!=='E2026'||g.round!==round||!Number.isFinite(start))continue;
  const home=data.team(g.local?.club?.name),away=data.team(g.road?.club?.name);
  for(const [team,opponent] of [[home,away],[away,home]]){
   const before=archive?.season==='E2026'&&archive.round===round&&savedAt<start;
   const saved=new Map();
   if(before)for(const p of archive.predictions||[]){
    if(data.team(p.team)!==team||data.team(p.opponent)!==opponent||!Number.isFinite(p.expectedPir)||
       p.detail?.reason==='not-a-player')continue;
    saved.set(data.key(p.name),p);
   }
   data.calendar.set(team+'|'+opponent,{start,saved,savedAt:before?archive.created_at:null});
  }
 }
}
// Resolve a team as a unit. The saved inputs include its small allocation
// vector so replaying a personal change to minutes also rebalances teammates.
function prepareRotations(data,roster,rawPolicy,contextFor,now=Date.now()){
 const validPolicy=rawPolicy?.schema==='plans-v1'&&rawPolicy.season==='E2026'&&rawPolicy.version===R.version&&Date.parse(rawPolicy.generatedAt)<=now;
 const policy=validPolicy?rawPolicy:null;
 const teams=new Map(),rows=new Map();
 let expires=Infinity;
 for(const player of roster){
  if(!['G','F','C'].includes(player.pos))continue;
  const x=contextFor(player),team=data.team(player.team),opponent=data.team(x.match?.opponent||player.opponent);
  const game=data.calendar?.get(team+'|'+opponent);
  if(game?.start<=now){
   const saved=game.saved.get(data.key(player));
   rows.set(player,{closed:true,missingForecast:!saved,savedAt:saved?game.savedAt:null,base:saved?.expectedPir??0,
    minutes:saved?.expectedMinutes??0,scale:0,signals:definitions.map(()=>null)});
   continue;
  }
  if(game)expires=Math.min(expires,game.start);
  const result=policy?.teams?.[team]?.rows.find(r=>r.id===player.fantasy_id);
  if(!result||result.status!==player.status||result.opponent!==opponent)continue;
  const values=result.signals;
  if(!teams.has(team))teams.set(team,[]);
  teams.get(team).push({player,opponent,values,signals:[...roleTools].map(k=>values[indices[k]])});
 }
 for(const [team,group] of teams){
  const saved=policy?.teams?.[team];
  if(!saved)continue;
  const byId=new Map(group.map(x=>[x.player.fantasy_id,x]));
  const shared={targets:saved.targets,members:saved.rows.map(row=>({...row.member,signals:byId.get(row.id)?.signals||[]}))};
  saved.rows.forEach((row,index)=>{
   const item=byId.get(row.id);
   if(!item||item.opponent!==row.opponent)return;
   if(row.kickoff&&row.kickoff<=now)return;
   if(row.kickoff)expires=Math.min(expires,row.kickoff);
   const {player,values}=item;
   const r={...row.action.rotation,version:R.version,team:shared,index};
   const action={...row.action,rotation:r};
   action.origin=!r.supported?'אין נתוני משחק בקבוצה':r.prob===0?'לא צפוי לשחק':
    !r.eligible?'מדגם אישי מוגבל':action.fitted?'רכיבי משחק וממוצע אישי':'נתוני השחקן בקבוצה';
   const base=sum(action.actions,v=>v);
   rows.set(player,{base,minutes:action.minutes,scale:Math.min(5,Math.abs(base)*.3),signals:values,action});
  });
 }
 return {rows,expires,policy:validPolicy?policy:null};
}
// New forecasts apply personal changes relative to defaults. Removing a
// personal change restores its default. Old reports retain their exact math.
const actionGroups={performance:[0,1,8],shotMap:[0,1,8],freeThrows:[2,9],teamFreeThrows:[2,7,9],defense:[3,5,6],box:[3,4,5,6],negative:[8,9,10,11,12],teamDna:[0,1,4],playerDna:[0,1,5],teamMetrics:[0,1,2],lineups:[0,1,2],usage:[0,1,2,4,10]};
const roleTools=new Set(['teamMarket','injuries','absence']);
function actionProjection(frozen,weights,omit=-1){
 const a=frozen.action,w=valid(weights)?weights:defaults;
 const shifts=a.actions.map(()=>0);
 let role=0;
 const overrides=[];
 definitions.forEach(({id,weight},i)=>{
  const excluded=i===omit||(omit instanceof Set&&omit.has(id));
  const effective=a.rotation?(excluded?0:w[id]-weight):(excluded?0:w[id])-(a.fitted?weight:0);
  if(a.rotation&&roleTools.has(id))overrides[[...roleTools].indexOf(id)]=effective;
  const shift=.3*effective*(frozen.signals[i]??0)/100;
  if(roleTools.has(id))role+=shift;
  else for(let j=0;j<shifts.length;j++)if(!actionGroups[id]||actionGroups[id].includes(j))shifts[j]+=shift;
 });
 const minutes=a.rotation?(overrides.some(Boolean)?R.roleMinutes(a.rotation,overrides):a.minutes):clip(a.minutes*(1+role),0,40);
 const exposure=a.minutes>0?minutes/a.minutes:0;
 const values=a.actions.map((value,j)=>value*exposure*(1+Math.sign(value)*shifts[j]));
 const fix=a.correction,volume=sum(values,Math.abs);
 if(!fix||!(volume>0))return {minutes,values,expected:sum(values,v=>v)};
 // Spread the correction over the actions so the breakdown still adds up.
 const corrected=values.map(v=>v+fix.pir*Math.abs(v)/volume);
 return {minutes:clip(minutes+fix.minutes,0,40),values:corrected,expected:sum(corrected,v=>v)};
}
function legacyProject(frozen,weights=defaults,omit=-1){
 const w=valid(weights)?weights:defaults;
 return Math.max(0,frozen.base+frozen.scale*sum(definitions,({id})=>{
  const i=indices[id];return (i===omit||(omit instanceof Set&&omit.has(id)))?0:(frozen.signals[i]??0)*w[id]/100;
 }));
}
function project(frozen,weights=defaults,omit=-1){
 if(frozen.action)return actionProjection(frozen,weights,omit).expected;
 if(!frozen.position)return legacyProject(frozen,weights,omit);
 return positionProject(frozen,frozen.position.features,weights,frozen.position.coefficient,omit).expected;
}
function toolSignal(frozen,i){
 if(frozen.action||!frozen.position)return num(frozen.signals[i]);
 if(!matchupSignals.has(definitions[i].id))return num(frozen.signals[i]);
 const values=frozen.position.features.filter(f=>f.tool===definitions[i].id&&num(f.value)!==null);
 return values.length?sum(values,f=>f.value):null;
}
const indices=Object.fromEntries(definitions.map(({id},i)=>[id,i]));
function apply(x,p,frozen,weights){
 if(!frozen)return x;
 if(frozen.closed){
  const expected=frozen.base;
  return Object.assign(x,{expected,minutes:frozen.minutes,floor:expected,ceiling:expected,value:0,
   closed:true,weightedForecast:frozen,squadEligible:false,playProbability:null,ifPlayed:null,minutesIfPlayed:null,
   source:frozen.savedAt?'תחזית שנשמרה לפני המשחק':'המשחק כבר התחיל'});
 }
 const actionLine=frozen.action?actionProjection(frozen,weights):null;
 const expected=actionLine?.expected??project(frozen,weights),delta=expected-x.expected;
 x.weightedForecast=frozen;
 const w=valid(weights)?weights:defaults;
 x.weightedMatchupLedger=matchupLedger(frozen,w,actionLine);
 x.weightedMatchupBase=(!frozen.action&&frozen.position)||definitions.some(({id},i)=>matchupSignals.has(id)&&w[id]>0&&num(frozen.signals[i])!==null)
  ?x.weightedMatchupLedger.base:null;
 x.expected=expected;
 if(actionLine){
  x.minutes=actionLine.minutes;x.actionValues=actionLine.values;x.source=frozen.action.origin;
  const fix=frozen.action.correction;
  x.learning={basePir:frozen.base,baseMinutes:frozen.minutes,applied:!!fix,
   ...(fix?{pirChange:fix.pir,minutesChange:fix.minutes,sample:fix.sample}:{})};
 }else if(num(frozen.minutes)!==null){
  const minutesDelta=(frozen.signals[indices.teamMarket]??0)*w.teamMarket*.15
   +(frozen.signals[indices.injuries]??0)*w.injuries*.1
   +(frozen.signals[indices.absence]??0)*w.absence*.1;
  x.minutes=clip(frozen.minutes+minutesDelta*(p.status==='out'?0:p.status==='questionable'?.82:1),0,36);
  x.learning={basePir:frozen.base,baseMinutes:frozen.minutes,applied:false};
  x.source='בסיס אישי ותרומות לפי משקל';

 }
 if(Number.isFinite(x.floor))x.floor=Math.min(expected,Math.max(0,x.floor+delta));
 if(Number.isFinite(x.ceiling))x.ceiling=Math.max(expected,x.ceiling+delta);
 if(frozen.action?.interval&&x.minutes>0){
  x.floor=Math.min(expected,frozen.action.interval.low+expected-frozen.base);
  x.ceiling=Math.max(expected,frozen.action.interval.high+expected-frozen.base);
 }
 if(frozen.action&&x.minutes===0)x.floor=x.ceiling=0;
 const r=frozen.action?.rotation;
 if(r){
  x.playProbability=r.supported?r.prob:null;
  x.ifPlayed=r.prob>0?expected/r.prob:null;
  x.minutesIfPlayed=r.prob>0?x.minutes/r.prob:null;
  x.squadEligible=r.eligible;
  x.squadExpected=expected;
  // Conditional bands from a different target must not be shown as calibrated
  // lineup intervals. Keep a heuristic spread and include the DNP outcome.
  if(!r.supported||!r.prob){x.confidence=0;x.floor=x.ceiling=0;}
  else if(r.prob<.8)x.floor=Math.min(0,x.floor);
 }
 x.value=x.squadEligible===false?0:expected/Math.max(.1,Number(p.price)||0);
 return x;
}
function matchupLedger(frozen,weights=defaults,actionLine=null){
 const w=valid(weights)?weights:defaults;
 if(frozen.action){
  const a=frozen.action,line=actionLine||actionProjection(frozen,w),exposure=a.minutes>0?line.minutes/a.minutes:0;
  // Matchup tools modify event rates, so their exact effects at fixed minutes are additive.
  const rows=definitions.filter(d=>matchupSignals.has(d.id)).map(({id,label})=>{
   const signal=num(frozen.signals[indices[id]]),group=actionGroups[id];
   const volume=a.actions.reduce((v,n,i)=>v+(!group||group.includes(i)?Math.abs(n):0),0);
   return {id,label,weight:w[id],available:signal!==null,contribution:exposure*volume*.3*(signal??0)*(w[id]-(a.fitted||a.rotation?defaults[id]:0))/100};
  });
  if(a.rotation?.impact)rows.push({id:'opponentVolume',label:'נפח פעולות מול היריבה',available:true,
   contribution:a.rotation.impact*exposure});
  const total=sum(rows,r=>r.contribution);
  return {base:line.expected-total,expected:line.expected,total,clipped:false,rows};
 }
 if(!frozen.action&&frozen.position)return positionProject(frozen,frozen.position.features,w,frozen.position.coefficient);
 const base=project(frozen,w,matchupSignals),expected=project(frozen,w);
 const entries=definitions.filter(d=>matchupSignals.has(d.id)).map(d=>{
  const signal=num(frozen.signals[indices[d.id]]);
  return {id:d.id,label:d.label,weight:w[d.id],available:signal!==null,
   contribution:signal===null?0:frozen.scale*signal*w[d.id]/100};
 });
 const raw=sum(entries,r=>r.contribution),total=expected-base;
 // Allocate the zero-PIR floor proportionally; the ledger always reconciles.
 const scale=raw===0?0:total/raw;
 return {base,expected,total,clipped:Math.abs(raw-total)>1e-10,
  rows:entries.map(r=>({...r,contribution:r.contribution*scale}))};
}
function positionFeatures(p,x,data){
 const PD=root.PositionDefense||(typeof module==='object'&&module.exports?require('./position-defense-core.js'):null);
 const U=root.UnifiedForecast||(typeof module==='object'&&module.exports?require('./unified-forecast-core.js'):null);
 const rows=(data.profiles.get(data.key(p))||[]).filter(g=>g.team===data.team(p.team));
 const profile=U?.statProfile(rows);
 const position=data.positionDefense?.defense?.[data.team(x.match?.opponent||p.opponent)]?.[p.pos];
 return PD?.features(profile,position,x.minutes)||[];
}
function positionValidated(report){
 const a=report?.holdout?.baseline,b=report?.holdout?.candidate,old=report?.holdout?.legacy;
 return report?.schema==='position-defense-validation-v2'&&report.season==='E2026'&&report.activate===true&&
  report.protocol==='train-7-9-holdout-10-11-v2'&&report.cutoffSafe===true&&num(report.coefficient)!==null&&report.coefficient>0&&report.coefficient<=1&&
  report.train?.baseline?.n>=60&&report.train.baseline.games>=6&&
  b?.n>=60&&b?.games>=6&&a?.n===b.n&&old?.n===b.n&&b.mae<Math.min(a.mae,old.mae)*.98&&b.rmse<=Math.min(a.rmse,old.rmse)&&
  report.holdout.perRound?.length===2&&report.holdout.perRound.every(r=>r.candidate.mae<=Math.min(r.baseline.mae,r.legacy.mae));
}
function positionProject(frozen,features,weights=defaults,coefficient=0,omit=-1){
 const w=valid(weights)?weights:defaults;
 const excluded=omit instanceof Set?omit:new Set([definitions[omit]?.id]);
 const base=legacyProject(frozen,w,new Set([...matchupSignals,...excluded]));
 const contributions=features.map(f=>({id:f.id,label:f.label,tool:f.tool,weight:w[f.tool],available:num(f.value)!==null,
  contribution:excluded.has(f.tool)?0:(f.value??0)*coefficient*w[f.tool]/defaults[f.tool]}));
 const raw=sum(contributions,r=>r.contribution),expected=Math.max(0,base+raw),total=expected-base;
 const scale=raw===0?0:total/raw;
 return {base,expected,total,rows:contributions.map(r=>({...r,contribution:r.contribution*scale}))};
}
function assess(games,settingsFor=game=>game.weights||defaults){
 const totals=definitions.map(d=>({...d,n:0,delta:0,weightSum:0,enabled:0,available:0,games:0}));
 let n=0,baseError=0,fullError=0,coveredGames=0;
 for(const game of games){
  const weights=settingsFor(game);
  if(!valid(weights))continue;
  let used=false;
  const gameFactors=new Set();
  for(const [actual,base,scale,signals,metadata] of game.players){
   const row={base,scale,signals,action:metadata?.action,...(metadata?.position?{position:metadata.position}:{})},full=project(row,weights),error=Math.abs(actual-full);
   n++;used=true;fullError+=error;baseError+=Math.abs(actual-base);
   totals.forEach((item,i)=>{
    if(row.action?.rotation?weights[item.id]===defaults[item.id]:!weights[item.id])return;
    item.enabled++;
     const signal=toolSignal(row,i);
     if(signal===null)return;
    item.available++;
     if(!scale)return;
     const without=project(row,weights,i);
     if(Math.abs(without-full)<1e-10)return;
    item.n++;item.weightSum+=weights[item.id];gameFactors.add(item);
     item.delta+=Math.abs(actual-without)-error;
   });
  }
  if(used)coveredGames++;
  for(const item of gameFactors)item.games++;
 }
 return {n,games:coveredGames,baseMae:divide(baseError,n),fullMae:divide(fullError,n),
  rows:totals.map(({weightSum,delta,...r})=>({...r,weight:divide(weightSum,r.n),delta:divide(delta,r.n)}))};
}
const api={actionProjection,actionLabels,attachCalendar,prepareRotations,definitions,defaults,valid,normalize,build,project,toolSignal,apply,assess,matchupSignals,matchupLedger,positionFeatures,positionProject,positionValidated};
if(typeof module==='object'&&module.exports)module.exports=api;else root.WeightedForecast=api;
})(typeof globalThis!=='undefined'?globalThis:this);
