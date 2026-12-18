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
 const rotationHistory=official?.season==='E2026'&&R?R.history(official,asOf):null;
 return {key,team,profiles,clubs,all,allowed,leagueEvents,personalEvents,playerDna,positionDefense,rotationHistory,
  completedCodes:[...new Set([...byGame.keys()].map(k=>k.split('|')[0]))]};
}
function signals(p,x,data,roster,{unified=false}={}){
 const {key,team,profiles,clubs,all,allowed,leagueEvents,personalEvents}=data;
 const id=key(p),club=team(p.team),opp=team(x.match?.opponent||p.opponent);
 const rows=profiles.get(id)||[],same=rows.filter(g=>g.team===club),recent=rows.slice(-3),prior=rows.slice(0,-3);
 const opposed=rows.filter(g=>g.opponent===opp),other=rows.filter(g=>g.opponent!==opp);
 const own=clubs.get(club),rival=clubs.get(opp),coverage=rival?.games>=3;
 const s=Object.fromEntries(definitions.map(d=>[d.id,null]));
 const set=(k,v,n,kappa)=>{s[k]=strength(v,n,kappa);};
 const pir=stat('valuation'),perf=group=>rate(group,pir);
 const trend=(read,scale,exposure)=>prior.length>=2?compare(rate(recent,read,exposure),rate(prior,read,exposure),scale):null;
 const price=num(p.price),base=num(x.basePir);
 if(price>0&&base>0)set('market',compare(price*.93,base,Math.max(4,base*.35)),5);
 if(opposed.length&&other.length>=3)set('playerMatchup',compare(perf(opposed),perf(other),.35),opposed.length,4);
 if(s.playerMatchup===null&&x.minutes>0){
  const style=positionFeatures(p,x,data).filter(f=>f.tool==='playerMatchup'&&num(f.value)!==null);
  if(style.length)s.playerMatchup=clip(sum(style,f=>f.value)/x.minutes/.14,-1,1);
 }
 const fieldPoints=g=>{
  const points=num(g.stats.points),free=num(g.stats.freeThrowsMade);
  return points===null||free===null?null:points-free;
 };
 set('performance',trend(fieldPoints,.40,stat('fieldGoalsAttempted2','fieldGoalsAttempted3')),prior.length);
 if(num(x.injuryBoost)!==null&&num(x.injuryUsagePct)!==null&&x.baseMin>0)
  set('injuries',(x.injuryBoost/x.baseMin+x.injuryUsagePct/100)/.18,6);
 set('usage',trend(g=>g.metrics?.usageEvents,.09,g=>g.metrics?.usageExposure),prior.length);
 const rebounds=rate(rows,stat('totalRebounds')),offRebounds=rate(rows,stat('offensiveRebounds'));
 if(coverage&&rebounds!==null&&offRebounds!==null){
  const off=compare(rival.oreb,all.oreb,.12),miss=relative(rival.misses,all.misses,.2);
  if(off!==null&&miss!==null)set('defense',off*clip(offRebounds/.10,0,1)+miss*clip((rebounds-offRebounds)/.18,0,1),rival.games);
 }
 const free=g=>{const a=g.stats.freeThrowsAttempted,m=g.stats.freeThrowsMade;return num(a)!==null&&num(m)!==null?2*m-a:null;};
 set('freeThrows',trend(free,.12),prior.length);
 set('box',trend(stat('assistances','defensiveRebounds','steals','blocksFavour'),.25),prior.length);
 const negative=g=>{
  const penalties=stat('turnovers','foulsCommited','blocksAgainst');
  if(unified)return penalties({...g,stats:{...g.stats,blocksAgainst:g.officialBlocksAgainst??g.stats.blocksAgainst}});
  const n=stat('turnovers','foulsCommited','blocksAgainst','fieldGoalsAttempted2','fieldGoalsAttempted3')(g);
  const m=stat('fieldGoalsMade2','fieldGoalsMade3')(g);
  return difference(n,m);
 };
 const negativeTrend=trend(negative,.20);
 if(negativeTrend!==null)set('negative',-negativeTrend,prior.length);
 set('plusMinus',trend(stat('plusMinus'),.55),prior.length);
 const playerEvents=personalEvents.get(id),against=allowed.get(opp);
 if(playerEvents&&against?.games>=3){
  let adjustment=0,pirAdjustment=0,attempts=0;
  against.zones.forEach(([made,n],i)=>{
   const [lm,ln]=leagueEvents.zones[i],taken=playerEvents.zones[i][1];
   if(n<20||ln<100||!taken)return;
   const difference=made/n-lm/ln;
   adjustment+=difference*taken;attempts+=taken;
   pirAdjustment+=difference*taken*(i===2?4:3)*n/(n+30);
  });
  if(attempts>=15)set('shotMap',adjustment/attempts/.09,against.games);
  const dna=against.attacks.map(([scored,n],i)=>{
   const [ownPoints,ownN]=playerEvents.attacks[i],[leaguePoints,leagueN]=leagueEvents.attacks[i];
   return n>=60&&ownN>=20&&leagueN>=100?((scored/n-leaguePoints/leagueN)/.1)*clip(ownPoints/ownN/.2,0,1):null;
  });
  set('playerDna',average(dna),against.games);
  if(unified){
   // One tag per attempt. Measure matchup efficiency within a zone, after removing
   // the zone-level effect used by the shot map. Tags never add extra points.
   let effect=0,exposure=0;
   against.contexts.forEach((group,zone)=>{
    const [zm,zn]=against.zones[zone],[lm,ln]=leagueEvents.zones[zone];
    if(zn<20||ln<100)return;
    group.forEach(([made,n],tag)=>{
     const [leagueMade,leagueN]=leagueEvents.contexts[zone][tag];
     const taken=playerEvents.contexts[zone][tag][1];
     if(n<10||leagueN<30||!taken)return;
     const residual=(made/n-leagueMade/leagueN)-(zm/zn-lm/ln);
     effect+=residual*taken*(zone===2?4:3)*n/(n+30);exposure+=taken;
    });
   });
   const playerMinutes=sum(rows.filter(r=>r.event?.shotCoverage),r=>r.minutes);
   s.shotMap=attempts>=15&&playerMinutes>0?24*pirAdjustment/playerMinutes:null;
   s.playerDna=exposure>=15&&playerMinutes>0?24*effect/playerMinutes:null;
  }
 }
 const mates=new Map(roster.filter(q=>team(q.team)===club).map(q=>[key(q),q.status]));
 const knownLineups=same.flatMap(g=>g.event?.lineupCoverage?g.event.lineups:[]).filter(r=>r.minutes>0);
 const lineRate=r=>rate(r,l=>l.points,l=>l.minutes);
 const available=knownLineups.filter(l=>l.teammates.every(t=>mates.get(key(t.name))==='active'));
 if(unified){
  const disrupted=knownLineups.filter(l=>l.teammates.some(t=>mates.get(key(t.name))==='out'));
  const activeMinutes=sum(available,l=>l.minutes),disruptedMinutes=sum(disrupted,l=>l.minutes);
  if(activeMinutes>=15&&disruptedMinutes>=15)
   set('lineups',compare(lineRate(available),lineRate(disrupted),.22),Math.min(activeMinutes,disruptedMinutes)/15);
 }else if(sum(available,l=>l.minutes)>=15&&sum(knownLineups,l=>l.minutes)>=35)
  set('lineups',compare(lineRate(available),lineRate(knownLineups),.22),same.length);
 if(same.length>=5)set('teamMarket',compare(rate(same.slice(-3),g=>g.minutes,g=>g.teamMinutes),
  rate(same.slice(0,-3),g=>g.minutes,g=>g.teamMinutes),.16),same.length);
 if(coverage&&own?.games>=3&&own.pace>0&&rival.pace>0)set('teamMatchup',relative((own.pace+rival.pace)/2,all.pace,.08),Math.min(own.games,rival.games));
 // Compare positions within the same opponent so team-wide defense is not counted again.
 s.pirWeakness=positionWeakness(data.positionDefense?.defense?.[opp],p.pos);
 if(coverage){
  set('teamMetrics',relative(rival.allowed,all.allowed,.13),rival.games);
  const fouls=relative(rival.fouls,all.fouls,.25),drawn=rate(rows,stat('foulsReceived'));
  if(fouls!==null&&drawn!==null)set('teamFreeThrows',fouls*clip(drawn/.14,0,1),rival.games);
  const assist=compare(rival.allowedAssists,all.allowedAssists,.14),style=compare(own?.assists,all.assists,.18);
  const three=rate(rows,stat('fieldGoalsAttempted3'),stat('fieldGoalsAttempted2','fieldGoalsAttempted3'));
  if(assist!==null&&style!==null&&three!==null)set('teamDna',(assist+style)*.5*clip(three*1.8,0,1),rival.games);
  if(unified){
   const creation=rate(same,stat('assistances'));
   const context=relative(rival.allowedAssists,all.allowedAssists,1);
   const teamStyle=relative(own?.assists,all.assists,1);
   s.teamDna=creation!==null&&context!==null&&teamStyle!==null?24*creation*(context+teamStyle)*.5*rival.games/(rival.games+4):null;
  }
 }
 const absence=[];
 for(const [mate,status] of mates){
  if(mate===id||status!=='out')continue;
  const withMate=same.filter(g=>(g.roster?.get(mate+'|'+club)??0)>0);
  const without=same.filter(g=>g.roster?.get(mate+'|'+club)===0);
  if(withMate.length>=2&&without.length>=2)
   absence.push(strength(compare(rate(without,g=>g.minutes,()=>1),rate(withMate,g=>g.minutes,()=>1),8),Math.min(withMate.length,without.length)));
 }
 set('absence',average(absence),absence.length,1);
 if(rows.length>=5&&price>0&&price<10)set('bargains',compare(divide(rate(rows,pir,()=>1),price),1,.7),rows.length);
 const rated=rows.map(pir).filter(v=>v!==null);
 if(price>=13&&rated.length>=5)
  set('surprises',-rated.filter(v=>v<=10).length/rated.length,rated.length);
 return definitions.map(({id})=>s[id]);
}
function positionWeakness(defense,pos){
 const samples=Object.entries(defense||{}).filter(([,d])=>d.sampleGames>=3&&d.coverage?.valuation>0&&num(d.factor)!==null&&d.expected?.valuation>0);
 const own=samples.find(([position])=>position===pos)?.[1];
 const others=samples.filter(([position])=>position!==pos);
 if(!own||!others.length)return null;
 const exposure=([,d])=>d.coverage.valuation;
 const reference=sum(others,row=>row[1].factor*exposure(row))/sum(others,exposure);
 return clip((own.factor-reference)/.12,-1,1);
}
function baseline(p,x,data){
 const rows=data.profiles.get(data.key(p))||[];
 const stable=rows.length>=5?rows.slice(0,-3):rows;
 const minutes=rate(stable,g=>g.minutes,()=>1)??num(x.personalPrior?.avgMinutes)??15;
 const observed=rate(stable,stat('valuation'));
 const prior=divide(num(x.personalPrior?.avgPir),num(x.personalPrior?.avgMinutes))??.5;
 const sample=observed===null?0:stable.length;
 const efficiency=((observed??0)*sample+prior*4)/(sample+4);
 const venue=x.match?.home??p.home;
 const venueFactor=1+((venue===true||venue===1)?1:venue===false||venue===0?-1:0)*1.5*.006*.6;
 const availability=p.status==='out'?0:p.status==='questionable'?.82:1;
 return {expected:Math.max(0,minutes*availability*efficiency*venueFactor),
  minutes:minutes*availability};
}
function input(p,x,values,data){
 if(data)x=baseline(p,x,data);
 if(!['G','F','C'].includes(p.pos)||num(x.expected)===null)return null;
 const base=x.expected;
 return {base,scale:p.status==='out'||!(x.minutes>0)?0:Math.min(5,Math.max(0,base)*.30),signals:values,...(data?{minutes:x.minutes}:{})};
}
// Every opponent-dependent component, including positional PIR, is neutralized.
const matchupSignals = new Set(['pirWeakness','playerMatchup','defense','shotMap','playerDna',
 'teamMatchup','teamMetrics','teamFreeThrows','teamDna']);
// One order for the fitted and historical action vectors.
const actionLabels=['נקודות משתיים','נקודות משלוש','נקודות מהעונשין','ריבאונדים','אסיסטים','חטיפות','חסימות','עבירות שסחט','החטאות מהשדה','החטאות עונשין','איבודים','עבירות שביצע','חסימות שספג'];
function attachFixtures(data,feed,now=Date.now()){
 data.fixtures=new Map();
 if(feed?.season!=='E2026'||!Array.isArray(feed.predictions))return;
 for(const r of feed.predictions){
  if(!r.components||!Number.isFinite(r.D))continue;
  const key=[r.fantasyId,data.team(r.team),data.team(r.opponent)].join('|');
  const start=Date.parse(r.kickoff);
  if(!(start>now&&Date.parse(feed.generatedAt)<=now&&Date.parse(feed.generatedAt)<start))continue;
  const previous=data.fixtures.get(key);
  if(!previous||start<Date.parse(previous.kickoff))data.fixtures.set(key,r);
 }
}
// A round can span several days. Once a game starts, do not recalculate
// that team against a box that may already include the game itself.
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
       p.detail?.reason==='ממוצע פעולות לעמדה'||p.detail?.reason==='אין נתוני משחק בקבוצה')continue;
    saved.set(data.key(p.name),p);
   }
   data.calendar.set(team+'|'+opponent,{start,saved,savedAt:before?archive.created_at:null});
  }
 }
}
// Resolve a team as a unit. The saved inputs include its small allocation
// vector so replaying a personal change to minutes also rebalances teammates.
function prepareRotations(data,roster,rawPolicy,contextFor,now=Date.now()){
 const h=data.rotationHistory;
 const validPolicy=rawPolicy?.season==='E2026'&&rawPolicy.version===R.version&&
  Date.parse(rawPolicy.generatedAt)<=now&&Number.isFinite(rawPolicy.mix);
 const policy=validPolicy?{...rawPolicy,coeff:rawPolicy.active===true?rawPolicy.coeff:{}}:{};
 const teams=new Map(),rows=new Map();
 let expires=Infinity;
 for(const player of roster){
  if(!['G','F','C'].includes(player.pos))continue;
  const x=contextFor(player),team=data.team(player.team),opponent=data.team(x.match?.opponent||player.opponent);
  const game=data.calendar?.get(team+'|'+opponent);
  if(game?.start<=now){
   const saved=game.saved.get(data.key(player));
   rows.set(player,{closed:true,savedAt:saved?game.savedAt:null,base:saved?.expectedPir??0,
    minutes:saved?.expectedMinutes??0,scale:0,signals:definitions.map(()=>null)});
   continue;
  }
  if(game)expires=Math.min(expires,game.start);
  const id=identity.resolve(player)?.euroleagueId;
  const fixture=data.fixtures?.get([player.fantasy_id,team,opponent].join('|'));
  const future=fixture&&String(fixture.id)===id&&Date.parse(fixture.kickoff)>now;
  if(future)expires=Math.min(expires,Date.parse(fixture.kickoff));
  const p={...player,id,team,opponent,components:future?fixture.components:null,D:future?fixture.D:null};
  const values=signals(player,x,data,roster);
  if(!teams.has(team))teams.set(team,[]);
  teams.get(team).push({p,player,values,info:R.profile(h,p),signals:[...roleTools].map(k=>values[indices[k]])});
 }
 for(const [team,group] of teams){
  const plans=R.projectTeam(group,R.budgets(h,team),policy);
  group.forEach(({p,player,values},i)=>{
   const action=plans[i],r=action.rotation;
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
 return {minutes,values,expected:sum(values,v=>v)};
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
  x.learning={basePir:frozen.base,baseMinutes:frozen.minutes,applied:false};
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
const api={actionProjection,actionLabels,attachFixtures,attachCalendar,prepareRotations,definitions,defaults,valid,normalize,build,signals,input,project,toolSignal,apply,assess,matchupSignals,matchupLedger,positionFeatures,positionProject,positionValidated};
if(typeof module==='object'&&module.exports)module.exports=api;else root.WeightedForecast=api;
})(typeof globalThis!=='undefined'?globalThis:this);
