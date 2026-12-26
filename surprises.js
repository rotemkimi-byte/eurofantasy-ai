/* Pregame PIR comparisons, the team PIR curve, and negative team surprises. */
(function(root){
'use strict';
const num=v=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?null:Number(v);
function validSnapshot(snapshot,report){
 return snapshot?.season==='E2026'&&Number(snapshot.round)===Number(report?.round)
  &&Date.parse(snapshot.created_at)<Date.parse(report?.start)&&Boolean(snapshot.predictions?.length);
}
function players(data,report,snapshot,identity){
 if(data?.season!=='E2026'||!validSnapshot(snapshot,report)||!identity)return [];
 const forecasts=new Map();
 for(const row of snapshot.predictions){
  const key=identity.resolve(row)?.key;
  if(!key||!['G','F','C'].includes(row.pos)||num(row.expectedPir)===null)continue;
  const matches=forecasts.get(key)||[];
  matches.push(row);
  forecasts.set(key,matches);
 }
 const rows=[];
 for(const profile of Object.values(data.players||{})){
  const person=identity.resolve(profile);
  const predictions=forecasts.get(person?.key);
  if(!predictions)continue;
  const games=(profile.games||[]).filter(game=>Number(game.round)===Number(report.round)&&num(game.minutes)>0&&num(game.stats?.valuation)!==null);
  for(const game of games){
   const matches=predictions.filter(row=>row.gameCode!=null?Number(row.gameCode)===Number(game.gameCode):games.length===1||row.opponent===game.opponent);
   if(matches.length!==1)continue;
   const forecast=matches[0],pir=num(game.stats.valuation),expectedPir=num(forecast.expectedPir),gap=pir-expectedPir;
   if(gap>=0)continue;
   rows.push({id:person.key,name:person.displayName||forecast.name,playerCode:profile.playerCode,pos:forecast.pos,team:game.team,
    gameCode:game.gameCode,opponent:game.opponent,home:game.home,pir,expectedPir,gap});
  }
 }
 return rows;
}
function averageRows(data,round,roundStart,identity){
 if(data?.season!=='E2026'||!Number.isFinite(roundStart))return [];
 const rows=[];
 for(const profile of Object.values(data.players||{})){
  const games=profile.games||[];
  const selected=games.filter(g=>Number(g.round)===round);
  if(!selected.length)continue;
  let sum=0,gamesBefore=0;
  const seen=new Set();
  for(const game of games){
   const pir=num(game.stats?.valuation),code=String(game.gameCode);
   if(!(Number(game.round)>0&&Number(game.round)<round&&Date.parse(game.date)<roundStart&&num(game.minutes)>0)
    ||pir===null||seen.has(code))continue;
   seen.add(code);
   sum+=pir;gamesBefore++;
  }
  seen.clear();
  const player=identity?.resolve(profile),averagePir=gamesBefore?sum/gamesBefore:null;
  for(const game of selected){
   const code=String(game.gameCode);
   if(seen.has(code))continue;
   seen.add(code);
   const played=num(game.minutes)>0,pir=played?num(game.stats?.valuation):null;
   rows.push({id:player?.key||profile.playerCode,name:player?.displayName||profile.name,playerCode:profile.playerCode,
    pos:({1:'G',2:'F',3:'C'})[game.position]||'',team:game.team,opponent:game.opponent,home:game.home,
    gameCode:game.gameCode,played,pir,averagePir,gamesBefore,gap:pir===null||averagePir===null?null:pir-averagePir});
  }
 }
 return rows;
}
function roundCutoff(data,report,round){
 const planned=Date.parse(report?.start);
 if(Number.isFinite(planned))return planned;
 const dates=(data?.teamResults||[]).filter(g=>Number(g.round)===round).map(g=>Date.parse(g.date)).filter(Number.isFinite);
 return dates.length?Math.min(...dates):NaN;
}
function sortPlayers(rows,sort='miss',basis='expectedPir'){
 return rows.slice().sort((a,b)=>(sort==='pir'?a.pir-b.pir:sort==='forecast'?b[basis]-a[basis]:a.gap-b.gap)
  ||a.gap-b.gap||a.name.localeCompare(b.name)||a.gameCode-b.gameCode);
}
// Bylaws Article 19. Unresolved ties share a rank; names never break ties.
function standings(games,names){
 const table=new Map(names.map(name=>[name,{team:name,wins:0,losses:0,played:0,for:0,against:0,ratio:0,valid:true}]));
 for(const g of games)for(const home of [true,false]){
  const t=table.get(home?g.home:g.away);if(!t)continue;
  const points=Number(home?g.homeScore:g.awayScore),against=Number(home?g.awayScore:g.homeScore);
  const scored=num(home?g.homeStandingsScore:g.awayStandingsScore),allowed=num(home?g.awayStandingsScore:g.homeStandingsScore);
  t.played++;if(points>against)t.wins++;else t.losses++;
  if(scored===null||allowed===null||scored+allowed<=0){t.valid=false;continue}
  t.for+=scored;t.against+=allowed;t.ratio+=allowed?scored/allowed:0;
 }
 function partition(rows,value){const groups=new Map();for(const r of rows){const k=value(r);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r)}return [...groups.entries()].sort((a,b)=>b[0]-a[0]).map(x=>x[1])}
 function overall(rows,criteria=0){
  if(rows.length<2||criteria>=3||rows.some(t=>!t.valid))return [rows];
  const values=[t=>t.for-t.against,t=>t.for,t=>Math.round(t.ratio*100000)];
  return partition(rows,values[criteria]).flatMap(g=>overall(g,criteria+1));
 }
 function tied(rows){
  if(rows.length<2)return [rows];
  const set=new Set(rows.map(t=>t.team)),meetings=games.filter(g=>set.has(g.home)&&set.has(g.away));
  const twice=rows.every(a=>rows.every(b=>a===b||meetings.some(g=>g.home===a.team&&g.away===b.team)&&meetings.some(g=>g.home===b.team&&g.away===a.team)));
  if(!twice)return overall(rows);
  const wins=new Map(rows.map(t=>[t.team,0])),diff=new Map(rows.map(t=>[t.team,0]));let valid=true;
  for(const g of meetings){const w=Number(g.homeScore)>Number(g.awayScore)?g.home:g.away;wins.set(w,wins.get(w)+1);const h=num(g.homeStandingsScore),a=num(g.awayStandingsScore);if(h===null||a===null||h+a<=0){valid=false;continue}diff.set(g.home,diff.get(g.home)+h-a);diff.set(g.away,diff.get(g.away)+a-h)}
  const winGroups=partition(rows,t=>wins.get(t.team));
  if(winGroups.length>1)return winGroups.flatMap(tied);
  if(!valid)return [rows];
  const diffGroups=partition(rows,t=>diff.get(t.team));
  if(diffGroups.length>1)return diffGroups.flatMap(tied);
  const groups=overall(rows);return groups.length>1?groups.flatMap(tied):groups;
 }
 const groups=partition([...table.values()],t=>t.wins).flatMap(g=>partition(g,t=>-t.played).flatMap(tied));
 let rank=1;for(const g of groups){for(const t of g){t.rank=rank;t.rankEnd=rank+g.length-1}rank+=g.length}
 return table;
}
const day=g=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(g.date));
function teams(data){
 const seen=new Set(),games=(data?.teamResults||[]).filter(g=>{
  if(!g.home||!g.away||g.home===g.away||!Number.isFinite(Date.parse(g.date))||Date.parse(g.date)>Date.now()||num(g.homeScore)===null||num(g.awayScore)===null||Number(g.homeScore)===Number(g.awayScore)||seen.has(String(g.gameCode)))return false;
  seen.add(String(g.gameCode));return true;
 }).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
 const names=[...new Set([...(data?.officialStandings?.rows||[]).map(r=>r.team),...games.flatMap(g=>[g.home,g.away])])],out=[];let uncertain=0;
 // End times are unavailable. Freeze before the Israeli match day, excluding all same-day results.
 for(let i=0;i<games.length;){let j=i;while(j<games.length&&day(games[j])===day(games[i]))j++;
  const table=standings(games.slice(0,i),names);
  for(const g of games.slice(i,j)){
   const winner=Number(g.homeScore)>Number(g.awayScore)?g.home:g.away,loser=winner===g.home?g.away:g.home,w=table.get(winner),l=table.get(loser);
   if(l.rankEnd<w.rank)out.push({...g,winner,loser,winnerBefore:{...w},loserBefore:{...l},rankBasis:'start-of-match-day'});
   else if(l.rank===w.rank)uncertain++;
  }
  i=j;
 }
 return {rows:out.reverse(),uncertain};
}
const api={players,averageRows,roundCutoff,teams,standings,sortPlayers,validSnapshot};if(typeof module!=='undefined'&&module.exports)module.exports=api;root.NegativeSurprisesCore=api;
if(typeof document==='undefined')return;
const nav=document.querySelector('nav.tabs'),main=document.querySelector('main');if(!nav||!main)return;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=v=>num(v)===null?'—':Number(v).toFixed(1),$=id=>document.getElementById(id);
nav.insertAdjacentHTML('beforeend','<button type="button" data-tab="negativeSurprises">הפתעות לרעה</button><button type="button" data-tab="pirCurve">עקומת PIR</button>');
main.insertAdjacentHTML('beforeend',`<section id="negativeSurprises" class="tab"><div class="card"><div class="sectionHead"><h3>הפתעות לרעה</h3><button id="nsReload" class="secondary" type="button">רענן</button></div><div class="filters"><label>מחזור<select id="nsRound"></select></label><label>מיון שחקנים<select id="nsSort"><option value="miss">הפער השלילי הגדול ביותר</option><option value="pir">PIR בפועל · מהנמוך לגבוה</option><option value="forecast">PIR צפוי · מהגבוה לנמוך</option></select></label></div><div id="nsBasis" class="nsBasis" role="group" aria-label="בסיס ההשוואה"><button type="button" data-ns-basis="forecast" aria-pressed="true">מול PIR צפוי</button><button type="button" data-ns-basis="average" aria-pressed="false">מול PIR ממוצע</button></div><details class="ef-help"><summary>הסבר</summary><div class="ef-help-body">משווים את ה־PIR בפועל לתחזית שנשמרה מראש או לממוצע העונתי של השחקן לפני המחזור. הפער הוא ה־PIR בפועל פחות הערך שנבחר. שחקן ללא הופעות קודמות לא נכלל בהשוואה לממוצע.<br>קבוצות: משחזרים את הטבלה בתחילת יום המשחק (שעון ישראל), לפני תוצאות אותו יום. הדירוג כולל ניצחונות, פחות משחקים ושוברי שוויון: הפרש סלים, נקודות זכות ויחס סלים; אחרי שני מפגשים בין כל הקבוצות השוות — תחילה המאזן וההפרש ביניהן. נקודות הארכה אינן נכללות בשוברי השוויון. מיקום משותף או נתוני שובר שוויון חסרים אינם מוכרעים באופן שרירותי. זהו דירוג משוחזר מתוצאות המשחקים; התאמות משמעת אינן כלולות. <a href="https://ftpserver.euroleague.net/general/2025_26_EuroLeague_Bylaws.pdf" target="_blank" rel="noopener">מקור הכללים: סעיף 19</a>. הנתונים מתייחסים לעונת 2026/27 בלבד.</div></details><p id="nsStatus" role="status" class="muted"></p><h4 id="nsPlayersTitle" class="nsTitle">שחקנים · PIR צפוי מול PIR בפועל</h4><p id="nsPlayersStatus" class="muted" role="status"></p><div id="nsPlayers" class="nsGrid"></div><h4 class="nsTitle">קבוצות · הפסד ליריבה נמוכה בטבלה</h4><p id="nsTeamsStatus" class="muted" role="status"></p><div id="nsTeams" class="nsGrid"></div></div></section>`);
main.insertAdjacentHTML('beforeend',`<section id="pirCurve" class="tab"><div class="card">
 <div class="sectionHead"><h3>עקומת PIR</h3><button id="pirCurveReload" class="secondary" type="button">רענן</button></div>
 <div class="pirCurveFilters"><label>קבוצה<select id="pirCurveTeam"></select></label><label>מחזור<select id="pirCurveRound"></select></label></div>
 <p id="pirCurveStatus" role="status" class="muted"></p>
 <div id="pirCurveList"></div>
</div></section>`);
const style=document.createElement('style');style.textContent=`.nsGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:12px}.nsCard{padding:15px;background:var(--card2);border:1px solid var(--line);border-inline-start:4px solid var(--bad);border-radius:14px;color:var(--text)}.nsCard h4{margin:0 0 8px;font-size:18px;line-height:1.5}.nsCard p{font-size:13px;line-height:1.6;margin:7px 0;color:var(--muted)}.nsMetrics{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:12px}.nsMetrics>div{background:var(--card);border:1px solid var(--line);border-radius:10px;text-align:center;padding:10px 3px}.nsMetrics b{display:block;font-size:24px;color:var(--text)}.nsMetrics small{font-size:11px}.nsMetrics>div:first-child b{color:var(--bad)}.nsTitle{margin:24px 0 12px;font-size:17px}.nsScore{font-size:25px;font-weight:800;direction:ltr;text-align:center;color:var(--text);padding:8px}.nsEmpty{font-size:14px;padding:15px;border:1px dashed var(--line);border-radius:12px}`;document.head.append(style);
let lab=null,results=null,loading=false,lastLoaded=0,basis='forecast';
const forecasts=new Map(),forecastPending=new Set(),averages=new Map();
function roundReport(round){return lab?.rounds?.find(x=>Number(x.round)===round);}
function comparisonRows(round){
 if(!averages.has(round))averages.set(round,averageRows(results,round,roundCutoff(results,roundReport(round),round),root.PlayerIdentity));
 return averages.get(round);
}
function renderSurprises(){
 const round=Number($('nsRound').value),report=roundReport(round),snapshot=forecasts.get(round);
 const average=basis==='average';
 if(!average&&report&&!forecasts.has(round)&&!forecastPending.has(round))void loadForecast(report);
 const base=average?'averagePir':'expectedPir';
 const label=average?'PIR ממוצע':'PIR צפוי';
 const gapLabel=average?'פער מהממוצע':'פער מהתחזית';
 const subject=average?'לממוצע':'לתחזית';
 const rows=average?comparisonRows(round).filter(p=>p.gap!==null&&p.gap<0):players(results,report,snapshot,root.PlayerIdentity);
 const ps=sortPlayers(rows,$('nsSort').value,base);
 const covered=snapshot?.coveredGames?.length;
 const partial=!average&&covered&&covered<report?.totalGames?` · תחזיות נשמרו ל־${covered} מתוך ${report.totalGames} משחקים`:'';
 $('nsPlayersTitle').textContent=`שחקנים · ${label} מול PIR בפועל`;
 $('nsSort').querySelector('[value="forecast"]').textContent=`${label} · מהגבוה לנמוך`;
 const available=average?Number.isFinite(roundCutoff(results,report,round)):Boolean(snapshot);
 $('nsPlayersStatus').textContent=!results?'תוצאות השחקנים לא נטענו.':!average&&forecastPending.has(round)?'טוען תחזיות שנשמרו לפני המחזור…':available?
  `${ps.length} תוצאות מתחת ${subject}${partial}`:average?'אין נתוני מחזור לחישוב ממוצע.':'לא נמצאו תחזיות שנשמרו לפני פתיחת המחזור.';
 $('nsPlayers').innerHTML=ps.map((p,i)=>`<article class="fc-player">${root.FantasyCompactUI.header(p,i+1)}${root.FantasyCompactUI.metrics([[`${label} לפני המחזור`,fmt(p[base])],['PIR בפועל',fmt(p.pir)],[gapLabel,p.gap>-.05?'−<0.1':fmt(p.gap),'fc-negative']])}<p class="fc-opponents">${p.home?'בית':'חוץ'} מול ${esc(p.opponent)}</p></article>`).join('')
  ||(results&&available?`<p class="nsEmpty">${average&&round===1?'במחזור הראשון עדיין אין ממוצע עונתי להשוואה.':`לא נמצאו שחקנים שסיימו מתחת ${subject} במחזור הזה.`}</p>`:'');
 const ts=teams(results).rows.filter(g=>Number(g.round)===round);
 $('nsTeamsStatus').textContent=results?`${ts.length} הפסדים בסינון · טבלה משוחזרת לתחילת יום המשחק`:'נתוני הקבוצות לא נטענו.';
 $('nsTeams').innerHTML=ts.map(g=>`<article class="nsCard"><h4><bdi>${esc(g.loser)}</bdi> הפסידה ל־<bdi>${esc(g.winner)}</bdi></h4><p>${new Date(g.date).toLocaleDateString('he-IL',{timeZone:'Asia/Jerusalem'})} · ${g.loser===g.home?'הפסד בית':'הפסד חוץ'}</p><div class="nsScore"><bdi>${esc(g.home)}</bdi> ${g.homeScore} – ${g.awayScore} <bdi>${esc(g.away)}</bdi></div><div class="nsMetrics"><div><b>${g.loserBefore.rank===g.loserBefore.rankEnd?g.loserBefore.rank:g.loserBefore.rank+"–"+g.loserBefore.rankEnd}</b><small>מיקום המפסידה</small></div><div><b>${g.winnerBefore.rank===g.winnerBefore.rankEnd?g.winnerBefore.rank:g.winnerBefore.rank+"–"+g.winnerBefore.rankEnd}</b><small>מיקום המנצחת</small></div><div><b>${g.winnerBefore.rank-g.loserBefore.rankEnd}</b><small>פער מיקומים לפחות</small></div></div><p>בתחילת יום המשחק: <bdi>${esc(g.loser)}</bdi> עם ${g.loserBefore.wins} ניצחונות ו־${g.loserBefore.losses} הפסדים; <bdi>${esc(g.winner)}</bdi> עם ${g.winnerBefore.wins} ניצחונות ו־${g.winnerBefore.losses} הפסדים.</p></article>`).join('')||(results?'<p class="nsEmpty">לא נמצאו הפסדים ליריבה נמוכה יותר בטבלה המשוחזרת במחזור הזה. שוויון שלא הוכרע אינו נכלל.</p>':'');
}
async function loadForecast(report){
 const round=Number(report.round);forecastPending.add(round);
 try{
  const suffix=`round-${String(round).padStart(2,'0')}.json`;
  async function read(prefix){
   try{
    const response=await fetch(`./data/backtest/${prefix}-${suffix}`,{cache:'no-cache',signal:AbortSignal.timeout(20000)});
    const snapshot=response.ok?await response.json():null;
    return validSnapshot(snapshot,report)?snapshot:null;
   }catch{return null;}
  }
  forecasts.set(round,await read('predictions')??await read('pre-round-predictions'));
 }
 finally{forecastPending.delete(round);if(basis==='forecast'&&$('negativeSurprises').classList.contains('active')&&Number($('nsRound').value)===round)renderSurprises();}
}
function renderCurve(){
 const round=Number($('pirCurveRound').value),team=$('pirCurveTeam').value;
 const rows=comparisonRows(round).filter(p=>p.team===team).sort((a,b)=>
  (b.gap??-Infinity)-(a.gap??-Infinity)||(b.pir??-Infinity)-(a.pir??-Infinity)||a.name.localeCompare(b.name));
 const values=rows.flatMap(p=>[p.pir,p.averagePir]).filter(v=>v!==null);
 const min=Math.min(0,...values),max=Math.max(0,...values),span=max-min||1;
 const position=v=>4+92*(v-min)/span;
 const repeats=new Map();
 for(const row of rows)repeats.set(row.id,(repeats.get(row.id)||0)+1);
 const report=roundReport(round);
 const playedGames=new Set((results?.teamResults||[]).filter(g=>Number(g.round)===round).map(g=>String(g.gameCode))).size;
 $('pirCurveStatus').textContent=!results?'נתוני המחזור לא נטענו.':!rows.length?'אין תוצאות לקבוצה במחזור הזה.':
  playedGames<report?.totalGames?`מחזור חלקי · ${playedGames}/${report.totalGames} משחקים`:'';
 $('pirCurveList').innerHTML=rows.map(p=>{
  const {pir,averagePir,gap}=p;
  const tone=gap>0?'higher':gap<0?'lower':'neutral';
  const arrow=gap>0?'↑':gap<0?'↓':'';
  const diff=gap===null?'':Math.abs(gap)>0&&Math.abs(gap)<.05?(gap>0?'+<0.1':'−<0.1'):(gap>0?'+':'')+fmt(gap);
  const baseline=averagePir===null?null:position(averagePir),actual=pir===null?null:position(pir);
  const range=gap===null?'':`<i class="pirCurveRange" style="left:${Math.min(baseline,actual)}%;width:${Math.abs(actual-baseline)}%"></i>`;
  const point=(type,x)=>x===null?'':`<i class="pirCurvePoint ${type}" style="left:${x}%"></i>`;
  return `<article class="pirCurveRow" data-tone="${tone}">
   <div class="pirCurveRowHead">${root.PlayerAnalysis.identity(p)}
    ${gap===null?'':`<span class="pirCurveDelta"><span aria-hidden="true">${arrow}</span> <bdi>${esc(diff)}</bdi></span>`}
   </div>
   <div class="pirCurveTrack" aria-hidden="true">${range}${point('pirCurveAverage',baseline)}${point('pirCurveActual',actual)}</div>
   <div class="pirCurveValues">
    <span>ממוצע לפני המחזור <bdi title="${p.gamesBefore} משחקים">${fmt(averagePir)}</bdi></span>
    <span>${p.played?`במחזור <bdi>${fmt(pir)}</bdi>`:'לא שיחק'}</span>
   </div>
   ${repeats.get(p.id)>1?`<small class="pirCurveOpponent">מול <bdi>${esc(p.opponent)}</bdi></small>`:''}
  </article>`;
 }).join('');
}
function setOptions(id,values,label){
 const select=$(id),previous=select.value;
 const options=values.map(value=>new Option(label(value),value));
 select.replaceChildren(...options);
 if(options.some(option=>option.value===previous))select.value=previous;
}
function activeTool(){
 if($('pirCurve').classList.contains('active'))return 'pirCurve';
 if($('negativeSurprises').classList.contains('active'))return 'negativeSurprises';
 return '';
}
function renderActive(){
 const active=activeTool();
 if(active==='pirCurve')renderCurve();
 if(active==='negativeSurprises')renderSurprises();
}
async function load(force=false){
 if(loading)return;
 loading=true;$('nsReload').disabled=$('pirCurveReload').disabled=true;
 $('nsStatus').textContent=$('pirCurveStatus').textContent='טוען תוצאות בפועל…';
 try{
  const fetched=await Promise.allSettled(['round-lab.json','official-offense.json'].map(path=>root.loadGameData(path,force)));
  const roundData=fetched[0].value,offense=fetched[1].value;
  if(roundData?.season==='E2026'&&Array.isArray(roundData.rounds))lab=roundData;
  if(offense?.season==='E2026'&&Array.isArray(offense.teamResults))results=offense;
  averages.clear();
  const games=results?.teamResults||[];
  const rounds=[...new Set([...(lab?.rounds||[]).map(r=>Number(r.round)),...games.map(g=>Number(g.round))])].filter(n=>Number.isFinite(n)&&n>0).sort((a,b)=>b-a);
  for(const id of ['nsRound','pirCurveRound'])setOptions(id,rounds,r=>'מחזור '+r);
  const clubs=[...new Set(games.flatMap(g=>[g.home,g.away]).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  setOptions('pirCurveTeam',clubs,club=>club);
  $('nsStatus').textContent=lab&&results?'עונת 2026/27 · תוצאות בפועל':lab||results?'חלק מהנתונים לא נטענו. אפשר לנסות לרענן.':'הנתונים לא נטענו. נסה לרענן.';
  lastLoaded=results?Date.now():0;
  renderActive();
 }finally{
  loading=false;$('nsReload').disabled=$('pirCurveReload').disabled=false;
 }
}
$('nsReload').onclick=()=>{forecasts.clear();void load(true);};
$('pirCurveReload').onclick=()=>void load(true);
$('nsRound').onchange=$('nsSort').onchange=renderSurprises;
$('pirCurveRound').onchange=$('pirCurveTeam').onchange=renderCurve;
$('nsBasis').onclick=event=>{
 const button=event.target.closest('[data-ns-basis]');
 if(!button||button.dataset.nsBasis===basis)return;
 basis=button.dataset.nsBasis;
 for(const option of $('nsBasis').querySelectorAll('button'))option.setAttribute('aria-pressed',String(option===button));
 if(!loading||results)renderSurprises();
};
document.addEventListener('fantasy-player-media-ready',()=>{if(results)renderActive();});
for(const id of ['negativeSurprises','pirCurve']){
 nav.querySelector(`[data-tab="${id}"]`).onclick=e=>{
  document.querySelectorAll('.tabs button,.tab').forEach(el=>el.classList.remove('active'));
  e.currentTarget.classList.add('active');$(id).classList.add('active');
  if(Date.now()-lastLoaded>60000)void load();
  else renderActive();
 };
}
})(typeof window==='undefined'?globalThis:window);
