/* Home fixtures use official UTC timestamps, displayed in Israel time. */
(function(root){
'use strict';
const zone='Asia/Jerusalem';
const dayKey=value=>new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
function fixtures(payload,results=null){
 const score=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=0;
 const finals=new Map((results?.season==='E2026'?results.teamResults||[]:[]).filter(r=>score(r.homeScore)&&score(r.awayScore)&&Number(r.homeScore)+Number(r.awayScore)>0).map(r=>[Number(r.gameCode),r]));
 return (payload?.data||[]).filter(g=>g.season?.code==='E2026'&&g.phaseType?.code==='RS'&&Number.isFinite(Date.parse(g.utcDate))&&g.local?.club&&g.road?.club)
  .map(g=>{
   const final=finals.get(Number(g.gameCode));
   const completed=!!final||(g.played===true&&score(g.local.score)&&score(g.road.score)&&Number(g.local.score)+Number(g.road.score)>0);
   return {...g,played:completed,day:dayKey(g.utcDate),local:{...g.local,score:final?Number(final.homeScore):g.local.score},road:{...g.road,score:final?Number(final.awayScore):g.road.score}};
  }).sort((a,b)=>Date.parse(a.utcDate)-Date.parse(b.utcDate));
}
function currentRound(games,now=Date.now()){
 const today=dayKey(now);return games.find(g=>g.day>=today)?.round||games.at(-1)?.round||null;
}
const season='E2026';
const liveInterval=15000;
const liveWindow=6*60*60*1000;
const clean=value=>String(value??'').trim();
const number=value=>clean(value)!==''&&Number.isFinite(Number(value))?Number(value):null;
function clockSeconds(value){
 const match=/^(\d+):([0-5]\d)$/.exec(clean(value));
 return match?Number(match[1])*60+Number(match[2]):null;
}
function readHeader(game,data){
 if(typeof data?.Live!=='boolean'||clean(data.CompetitionReducedName)!==season)throw Error('Invalid game status');
 const codes=[clean(data.CodeTeamA),clean(data.CodeTeamB)];
 const home=codes.indexOf(game.local.club.code),away=codes.indexOf(game.road.club.code);
 const scores=[number(data.ScoreA),number(data.ScoreB)];
 if(home===-1||away===-1||home===away||scores.some(score=>score!==null&&(!Number.isInteger(score)||score<0)))throw Error('Invalid game scores');
 const elapsed=clockSeconds(data.GameTime),quarter=clean(data.Quarter),clock=clean(data.RemainingPartialTime);
 const final=!data.Live&&elapsed>=2400&&!quarter&&clock==='00:00'&&scores.every(score=>score!==null)&&scores[0]!==scores[1];
 return {state:final?'final':data.Live?'live':'scheduled',home:scores[home],away:scores[away],elapsed,quarter,clock};
}
function readBoxScore(game,data){
 if(!Array.isArray(data?.Stats)||data.Stats.length!==2)throw Error('Missing box score');
 const totals=new Map(), roster=[];
 for(const team of data.Stats){
  const players=Array.isArray(team.PlayersStats)?team.PlayersStats:[];
  const codes=new Set(players.map(player=>clean(player.Team)).filter(Boolean));
  if(codes.size!==1)throw Error('Invalid team box score');
  const [code]=codes;
  totals.set(code,team.totr??null);
  roster.push(...players);
 }
 if(!totals.has(game.local.club.code)||!totals.has(game.road.club.code))throw Error('Invalid box score');
 const players=roster.filter(player=>{
  const minutes=clockSeconds(player.Minutes);
  return clean(player.Player)&&number(player.Valuation)!==null&&minutes!==null&&(minutes>0||player.IsPlaying===1);
 }).sort((a,b)=>Number(b.Valuation)-Number(a.Valuation)||Number(b.Points)-Number(a.Points));
 return {players,totals};
}
const api={dayKey,fixtures,currentRound,readHeader,readBoxScore,readPlayers:(game,data)=>readBoxScore(game,data).players};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.HomeDashboardCore=api;
if(typeof document==='undefined')return;
const hero=document.querySelector('main>.hero');if(!hero)return;
// Keep the existing model's stat targets available without showing the old hero.
hero.hidden=true;
const panel=document.createElement('section');panel.id='efDashboard';
const credit='<a class="efaGameCredit" translate="no" dir="ltr" href="https://www.euroleague.net/" target="_blank" rel="noopener noreferrer">Euroleague Basketball · www.euroleague.net ↗</a>';
panel.innerHTML=`<section class="card hd-fixtures" aria-labelledby="hdTitle"><div class="hd-heading"><h2 id="hdTitle"><span class="hd-live-dot"></span>משחקי המחזור</h2><button id="hdToday" class="secondary" type="button">המחזור הנוכחי</button><button id="hdRefresh" class="secondary" type="button" aria-label="רענון משחקים וטבלה">↻</button></div><nav id="hdRounds" aria-label="בחירת מחזור בגלילה אופקית"></nav><p id="hdGamesStatus" class="hd-note" role="status" aria-live="polite">טוען לוח משחקים…</p><div id="hdPreview" tabindex="0" role="region" aria-label="כל משחקי המחזור, גלילה אופקית"></div>${credit}</section>`;
hero.before(panel);
const calendarIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2"/></svg>';
panel.insertAdjacentHTML('beforeend',`
 <div class="hd-summary">
  <button id="hdToggleSchedule" type="button" aria-expanded="false" aria-controls="hdSchedule">
   <span class="hd-calendar-icon">${calendarIcon}</span>
   <strong>משחקי המחזור</strong>
   <small id="hdScheduleLabel">לוח משחקים</small>
   <span class="hd-chevron" aria-hidden="true"></span>
  </button>
  <section id="efCompactLeague" aria-labelledby="hdLeagueTitle">
   <h3 id="hdLeagueTitle">טבלת הליגה</h3>
   <ol id="hdLeaders"><li class="hd-empty">טוען דירוג…</li></ol>
   <button id="hdOpenLeague" class="secondary" type="button" aria-haspopup="dialog">לטבלה המלאה <span aria-hidden="true">‹</span></button>
  </section>
 </div>
 <section id="hdSchedule" aria-labelledby="hdToggleSchedule" hidden><p class="hd-empty">טוען לוח משחקים…</p></section>
 <dialog id="hdLeagueDialog" aria-labelledby="hdFullLeagueTitle">
  <div class="hd-dialog-header"><h3 id="hdFullLeagueTitle" tabindex="-1" autofocus>טבלת הליגה</h3><form method="dialog"><button type="submit" class="secondary"><span aria-hidden="true">→</span> חזרה</button></form></div>
  <p id="hdTableStatus" role="status">טוען דירוג…</p>
  <div id="hdStandings"></div>
 </dialog>
 <dialog id="hdGameDialog" aria-labelledby="hdGameTitle">
  <div class="hd-dialog-header"><h3 id="hdGameTitle" tabindex="-1" autofocus>סטטיסטיקת משחק</h3><form method="dialog"><button type="submit" class="secondary">חזרה</button></form></div>
  <div class="hd-game-details">
   <div id="hdGameScore"></div>
   ${credit}
   <p id="hdGameStatus" role="status"></p>
   <p id="hdGameEmpty" class="hd-empty" hidden>עדיין אין נתוני שחקנים למשחק.</p>
   <div id="hdGameBox" hidden>
    <div id="hdTeamPicker" role="group" aria-label="בחירת קבוצה"></div>
    <div class="hd-box-controls">
    </div>
    <div class="hd-box-scroll" tabindex="0" role="region" aria-label="סטטיסטיקת שחקנים">
     <table id="hdBoxTable" class="hd-box-table"><thead id="hdBoxHead"></thead><tbody id="hdBoxRows"></tbody></table>
    </div>
   </div>
   <a id="hdGameSource" target="_blank" rel="noopener noreferrer">מקור הנתונים · EuroLeague ↗</a>
  </div>
 </dialog>`);

const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const scheduleDate=new Intl.DateTimeFormat('he-IL',{timeZone:zone,weekday:'long',day:'numeric',month:'numeric'});
const time=value=>new Date(value).toLocaleTimeString('he-IL',{timeZone:zone,hour:'2-digit',minute:'2-digit',hour12:false});
let games=[],leagueTeams=[],teamClubs=new Map(),busy=false,manual=false,selectedRound=null;
const liveGames=new Map(),liveRequests=new Set(),boxScores=new Map();
let activeGame=null, displayedPlayers=null, selectedClub='';
const playerRows=new Map();
const tv='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="3"/><path d="m8 3 4 4 4-4m-6 8 5 2.5-5 2.5z"/></svg>';
function club(c){return typeof canonicalTeam==='function'?canonicalTeam(c.name):c.abbreviatedName||c.name;}
function crest(c){
 const raw=c.images?.crest||c.crest||c.logo;
 const url=typeof raw==='string'&&/^https:\/\//i.test(raw)?raw:null;
 return url?`<img class="hd-crest" src="${esc(url)}" alt="" loading="lazy">`:`<span class="hd-club-mark" aria-hidden="true">${esc(c.code||c.abbreviatedName||c.name.slice(0,3))}</span>`;
}
function gameStatus(game){
 const latest=liveGames.get(game.gameCode);
 if(game.played&&latest?.state!=='final')return {state:'final',home:game.local.score,away:game.road.score};
 return latest||{state:'scheduled'};
}
function statusText(status){
 if(status.state==='final')return 'הסתיים';
 if(status.stale)return 'עדכון מתעכב';
 const quarter=number(status.quarter);
 if(status.state==='live'&&!status.quarter&&status.elapsed===1200)return 'מחצית';
 if(!quarter)return 'לייב';
 const period=quarter<=4?`רבע ${quarter}`:`הארכה ${quarter-4}`;
 return clockSeconds(status.clock)!==null?`${period} · ${status.clock}`:period;
}
function gameSlot(game,preview=false){
 const status=gameStatus(game);
 if(status.state==='scheduled'){
  const tip=game.confirmedHour===false?'טרם נקבעה':time(game.utcDate);
  const label=Date.parse(game.utcDate)<Date.now()?'ממתין לעדכון':game.day===dayKey(Date.now())?'היום':'טרם שוחק';
  return `<time datetime="${esc(game.utcDate)}">${tip}</time>${preview?`<span>${label}</span>`:''}`;
 }
 const heading=status.state==='live'?'לייב':'הסתיים';
 const label=`${heading} · סטטיסטיקת משחק · ${club(game.local.club)} – ${club(game.road.club)}`;
 return `<button type="button" class="hd-game-button" data-hd-open="${game.gameCode}" data-state="${status.state}" aria-haspopup="dialog" aria-label="${esc(label)}">
  <span class="hd-game-indicator">${status.state==='live'?tv:''}${scoreLine(status)}</span><small>${esc(statusText(status))}</small>
 </button>`;
}
function scoreLine(status){
 if(status.home==null||status.away==null)return '';
 return `<strong class="hd-schedule-score" aria-label="בית ${Number(status.home)}, חוץ ${Number(status.away)}"><span>${Number(status.home)}</span><span aria-hidden="true">:</span><span>${Number(status.away)}</span></strong>`;
}
function paintGame(game){
 for(const slot of panel.querySelectorAll(`[data-hd-game="${game.gameCode}"]`)){
  const html=gameSlot(game,slot.classList.contains('hd-match-top'));
  if(slot.dataset.rendered===html)continue;
  slot.dataset.rendered=html;
  const button=slot.querySelector('button');
  if(button){
   const template=document.createElement('template');
   template.innerHTML=html;
   const next=template.content.firstElementChild;
   if(next.tagName!=='BUTTON')continue;
   button.dataset.state=next.dataset.state;
   button.setAttribute('aria-label',next.getAttribute('aria-label'));
   button.replaceChildren(...next.childNodes);
  }else{
   slot.innerHTML=html;
  }
 }
}
async function liveFeed(resource,game){
 // Share each short-lived URL across viewers so the league CDN can coalesce requests.
 const snapshot=Math.floor(Date.now()/liveInterval);
 const url=`https://live.euroleague.net/api/${resource}?gamecode=${game.gameCode}&seasoncode=${season}&snapshot=${snapshot}`;
 const response=await fetch(url,{signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw Error('EuroLeague feed unavailable');
 return response.json();
}
async function refreshGame(game){
 if(liveRequests.has(game.gameCode))return;
 liveRequests.add(game.gameCode);
 try{
  const next=readHeader(game,await liveFeed('Header',game));
  const previous=liveGames.get(game.gameCode);
  if(next.state==='scheduled'&&previous?.state==='live')throw Error('Missing live status');
  liveGames.set(game.gameCode,next);
 }catch{
  const previous=liveGames.get(game.gameCode);
  if(previous?.state==='live')liveGames.set(game.gameCode,{...previous,stale:true});
 }finally{
  liveRequests.delete(game.gameCode);
  paintGame(game);
  if(activeGame?.gameCode===game.gameCode){
   paintGameDetails(activeGame);
   void refreshBox(activeGame);
  }
 }
}
function refreshScores(){
 if(document.hidden)return;
 const now=Date.now();
 for(const game of games){
  const start=Date.parse(game.utcDate),state=gameStatus(game).state;
  if((state==='live'||(state!=='final'&&game.round===selectedRound))&&start<=now&&start>=now-liveWindow)void refreshGame(game);
 }
 if(activeGame)void refreshBox(activeGame);
}
const stats=[
 ['PIR','Valuation'],['דק׳','Minutes'],['נק׳','Points'],['ריב׳','TotalRebounds'],['אס׳','Assistances'],
 ['2 נק׳','FieldGoalsMade2','FieldGoalsAttempted2'],['3 נק׳','FieldGoalsMade3','FieldGoalsAttempted3'],['עונשין','FreeThrowsMade','FreeThrowsAttempted'],
 ['חטיפות','Steals'],['חסימות','BlocksFavour'],['איבודים','Turnovers'],['עבירות','FoulsCommited'],
 ['עבירות שסחט','FoulsReceived'],['נחסם','BlocksAgainst'],['ריב׳ התקפה','OffensiveRebounds']
];
const statCells=()=>stats.map(()=>'<td dir="ltr"></td>').join('');
$('hdBoxHead').innerHTML=`<tr><th scope="col">שחקן</th><th scope="col" aria-sort="descending">PIR</th>${stats.slice(1).map(([label])=>`<th scope="col">${label}</th>`).join('')}</tr><tr id="hdTeamTotal" hidden><th scope="row">סה״כ קבוצה</th>${statCells()}</tr>`;
// Native touch scrolling would move this wide table diagonally. The browser keeps
// vertical swipes (touch-action: pan-y); sideways swipes are followed here.
const boxScroll=$('hdGameBox').querySelector('.hd-box-scroll');
let swipe=null,glide=0;
const stopGlide=()=>{cancelAnimationFrame(glide);glide=0;};
boxScroll.addEventListener('touchstart',event=>{
 stopGlide();
 const touch=event.touches[0];
 swipe=event.touches.length===1?{x:touch.clientX,y:touch.clientY,axis:null,samples:[{x:touch.clientX,t:event.timeStamp}]}:null;
},{passive:true});
boxScroll.addEventListener('touchmove',event=>{
 if(!swipe||event.touches.length!==1){swipe=null;return;}
 const {clientX:x,clientY:y}=event.touches[0];
 if(!swipe.axis){
  const across=Math.abs(x-swipe.x),down=Math.abs(y-swipe.y);
  if(Math.max(across,down)<6)return;
  swipe.axis=across>down?'x':'y';
 }
 if(swipe.axis!=='x')return;
 if(event.cancelable)event.preventDefault();
 boxScroll.scrollLeft-=x-swipe.x;
 swipe.x=x;
 swipe.samples=[...swipe.samples.filter(sample=>event.timeStamp-sample.t<150),{x,t:event.timeStamp}];
},{passive:false});
boxScroll.addEventListener('touchcancel',()=>{swipe=null;});
boxScroll.addEventListener('touchend',event=>{
 const samples=swipe?.axis==='x'?swipe.samples:[];
 swipe=null;
 // Holding still before letting go means the table should stay where it is.
 if(samples.length<2||event.timeStamp-samples.at(-1).t>100||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const first=samples[0],last=samples.at(-1);
 let speed=(last.x-first.x)/Math.max(1,last.t-first.t),previous=performance.now(),position=boxScroll.scrollLeft;
 const step=now=>{
  const elapsed=Math.min(40,Math.max(0,now-previous));
  previous=now;
  position-=speed*elapsed;
  boxScroll.scrollLeft=position;
  speed*=Math.exp(-elapsed/325);
  // The browser clamps the offset, so a difference means the edge was reached.
  glide=Math.abs(speed)>.03&&Math.abs(boxScroll.scrollLeft-position)<2?requestAnimationFrame(step):0;
 };
 glide=requestAnimationFrame(step);
});
function setText(element,value){
 if(element.textContent!==value)element.textContent=value;
}
function paintStatCells(row,values){
 stats.forEach(([,field,attempts],index)=>{
  const value=values[field]??'–';
  setText(row.cells[index+1],attempts?`${value}/${values[attempts]??'–'}`:String(value));
 });
}
function paintTeamSelection(box){
 const totals=box?.totals?.get(selectedClub);
 const totalRow=$('hdTeamTotal');
 totalRow.hidden=!totals;
 if(totals)paintStatCells(totalRow,totals);
 for(const row of playerRows.values())row.hidden=Boolean(selectedClub&&row.dataset.club!==selectedClub);
}
$('hdTeamPicker').onclick=event=>{
 const button=event.target.closest('[data-hd-club]');
 if(!button||!activeGame||selectedClub===button.dataset.hdClub)return;
 selectedClub=button.dataset.hdClub;
 for(const item of $('hdTeamPicker').children)item.setAttribute('aria-pressed',String(item===button));
 paintTeamSelection(boxScores.get(activeGame.gameCode));
 boxScroll.scrollTop=0;
};
function paintGameDetails(game){
 const status=gameStatus(game);
 const score=scoreLine(status),scoreElement=$('hdGameScore');
 if(scoreElement.dataset.score!==score){
  scoreElement.dataset.score=score;
  scoreElement.innerHTML=score;
 }
 const box=boxScores.get(game.gameCode);
 const message=box?.error?(box.players?'עדכון הסטטיסטיקה מתעכב · מוצגים הנתונים האחרונים':'הסטטיסטיקה עדיין לא זמינה · ננסה שוב')
  :!box?.players?'טוען סטטיסטיקה…':`${statusText(status)} · התקבל ב־${time(box.received)}`;
 setText($('hdGameStatus'),message);
 const players=box?.players;
 if(players===displayedPlayers)return;
 displayedPlayers=players;
 $('hdGameBox').hidden=!players?.length;
 $('hdGameEmpty').hidden=!players||players.length>0;
 if(!players?.length)return;
 const teamName=player=>club(clean(player.Team)===game.local.club.code?game.local.club:game.road.club);
 const body=$('hdBoxRows');
 const latest=new Set();
 for(const player of players){
  const key=`${clean(player.Team)}:${clean(player.Player_ID)||player.Player}`;
  let row=playerRows.get(key);
  if(!row){
   row=body.insertRow();
   row.dataset.club=clean(player.Team);
   row.innerHTML=`<th scope="row"><bdi>${esc(player.Player)}</bdi><small><bdi>${esc(teamName(player))}</bdi></small></th>${statCells()}`;
   playerRows.set(key,row);
  }
  paintStatCells(row,player);
  latest.add(row);
 }
 for(const [key,row] of playerRows){
  if(latest.has(row))continue;
  row.remove();
  playerRows.delete(key);
 }
 // Follow the current PIR ranking and move only rows that are out of order.
 let nextRow=body.firstElementChild;
 for(const row of latest){
  if(row===nextRow)nextRow=nextRow.nextElementSibling;
  else body.insertBefore(row,nextRow);
 }
 paintTeamSelection(box);
}
async function refreshBox(game){
 const previous=boxScores.get(game.gameCode);
 const final=gameStatus(game).state==='final';
 if(previous?.busy||previous?.final||(!final&&Date.now()-(previous?.started||0)<liveInterval))return;
 const started=Date.now();
 if(final&&previous?.requestedFinal&&started-previous.started<liveInterval)return;
 boxScores.set(game.gameCode,{...previous,busy:true,started});
 try{
  const data=await liveFeed('Boxscore',game);
  const {players,totals}=readBoxScore(game,data);
  if(!players.length&&previous?.players?.length)throw Error('Empty box score');
  boxScores.set(game.gameCode,{players,totals,received:Date.now(),started,requestedFinal:final,final:final&&data.Live===false&&players.length>0});
 }catch{
  boxScores.set(game.gameCode,{...previous,started,busy:false,error:true,requestedFinal:final});
 }
 if(activeGame?.gameCode===game.gameCode)paintGameDetails(activeGame);
}
function openGame(game){
 activeGame=game;
 selectedClub='';
 $('hdTeamPicker').innerHTML=`<button type="button" class="secondary" data-hd-club="" aria-pressed="true">שתי הקבוצות</button>${[game.local.club,game.road.club].map(team=>`<button type="button" class="secondary" data-hd-club="${esc(team.code)}" aria-pressed="false"><bdi>${esc(club(team))}</bdi></button>`).join('')}`;
 displayedPlayers=null;
 playerRows.clear();
 $('hdBoxRows').replaceChildren();
 stopGlide();
 boxScroll.scrollTo(0,0);
 const gameTitle=$('hdGameTitle');
 gameTitle.textContent=`${club(game.local.club)} – ${club(game.road.club)}`;
 $('hdGameSource').href=`https://live.euroleague.net/api/Boxscore?gamecode=${game.gameCode}&seasoncode=${season}`;
 paintGameDetails(game);
 $('hdGameDialog').showModal();
 if(gameStatus(game).state==='live')void refreshGame(game);
 void refreshBox(game);
}
function renderSchedule(rows){
 $('hdScheduleLabel').textContent=`מחזור ${selectedRound} · ${rows.length} משחקים`;
 const groups=new Map();
 for(const game of rows){
  if(!groups.has(game.day))groups.set(game.day,[]);
  groups.get(game.day).push(game);
 }
 $('hdSchedule').innerHTML=[...groups.values()].map((matches,index)=>`
  <section class="hd-schedule-day">
   <h3>סיבוב ${index+1} <span>${esc(scheduleDate.format(new Date(matches[0].utcDate)))}</span></h3>
   <ul>${matches.map(g=>`
    <li class="hd-schedule-game">
     <div class="hd-schedule-team">${crest(g.local.club)}<span class="hd-schedule-name"><bdi>${esc(club(g.local.club))}</bdi><small class="hd-home-label">בית</small></span></div>
     <div class="hd-schedule-tip" data-hd-game="${g.gameCode}">${gameSlot(g)}</div>
     <div class="hd-schedule-team">${crest(g.road.club)}<span class="hd-schedule-name"><bdi>${esc(club(g.road.club))}</bdi><small>חוץ</small></span></div>
    </li>`).join('')}</ul>
  </section>`).join('')||'<p class="hd-empty">אין משחקים זמינים למחזור הזה.</p>';
 $('hdSchedule').insertAdjacentHTML('afterbegin',credit);
}
function teamCrest(team){
 const info=teamClubs.get(team);
 return info?crest(info):'';
}
function renderStandings(){
 $('hdLeaders').innerHTML=leagueTeams.slice(0,3).map(t=>`
  <li><span class="hd-rank">${t.rank}</span>${teamCrest(t.team)}<bdi>${esc(t.team)}</bdi></li>`).join('');
 $('hdStandings').innerHTML=`<table class="hd-standings-table">
  <thead><tr><th scope="col">מקום</th><th scope="col">קבוצה</th><th scope="col">מאזן</th></tr></thead>
  <tbody>${leagueTeams.map(t=>{
   const winShare=t.played?Math.round(100*t.wins/t.played):0;
   return `<tr>
    <td><span class="hd-rank">${t.rank}</span></td>
    <th scope="row"><span class="hd-standing-team">${teamCrest(t.team)}<span><bdi>${esc(t.team)}</bdi><small>${t.played} משחקים</small></span></span></th>
    <td><span class="hd-record" aria-label="${t.wins} ניצחונות, ${t.losses} הפסדים" dir="ltr"><b>${t.wins}</b><span aria-hidden="true">–</span><b>${t.losses}</b></span>
    <span class="hd-record-track" aria-hidden="true" style="--hd-win-share:${winShare}%"></span></td>
   </tr>`;
  }).join('')}</tbody>
 </table>`;
}
function renderGames(){
 const rows=games.filter(g=>Number(g.round)===selectedRound),days=[...new Set(rows.map(g=>g.day))];
 $('hdGamesStatus').textContent=`מחזור ${selectedRound} · ${days.length} סיבובי משחקים · שעות ישראל · גללו לצדדים ↔`;
 renderSchedule(rows);
 $('hdPreview').innerHTML=rows.map(g=>{
  const turn=days.indexOf(g.day)+1;
  const shortDate=new Date(g.utcDate).toLocaleDateString('he-IL',{timeZone:zone,weekday:'short',day:'numeric',month:'numeric'});
  return `<article class="hd-match"><div class="hd-turn"><b>סיבוב ${turn}</b><span>${esc(shortDate)}</span></div><div class="hd-match-top" data-hd-game="${g.gameCode}">${gameSlot(g,true)}</div><div class="hd-side"><b>${crest(g.local.club)}${esc(club(g.local.club))}</b><small>בית</small></div><span class="hd-vs" aria-hidden="true">VS</span><div class="hd-side"><b>${crest(g.road.club)}${esc(club(g.road.club))}</b><small>חוץ</small></div></article>`;
 }).join('')||'<p class="hd-note">אין משחקים זמינים למחזור הזה.</p>';
 for(const button of $('hdRounds').querySelectorAll('button'))button.setAttribute('aria-current',Number(button.dataset.round)===selectedRound?'true':'false');
 $('hdPreview').scrollLeft=0;
}
function selectRound(round){
 const roundChanged=selectedRound!==Number(round),preview=$('hdPreview'),previewOffset=preview.scrollLeft;
 selectedRound=Number(round);renderGames();
 refreshScores();
 if(!roundChanged)preview.scrollLeft=previewOffset;
 const picker=$('hdRounds'),button=picker.querySelector('[aria-current="true"]');
 if(button){
  const bounds=picker.getBoundingClientRect(),chip=button.getBoundingClientRect();
  picker.scrollLeft+=(chip.left+chip.width/2)-(bounds.left+bounds.width/2);
 }
}
async function json(path){const r=await fetch(path+'?t='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('Data unavailable');return r.json();}
async function loadGames(resultPromise){
 try{
  const [schedule,results]=await Promise.all([json('./data/context/E2026-schedule.json'),resultPromise.catch(()=>null)]);
  const next=fixtures(schedule,results);if(!next.length)throw Error('No fixtures');
  const old=selectedRound;games=next;
  teamClubs=new Map(games.flatMap(g=>[g.local.club,g.road.club]).map(c=>[club(c),c]));
  if(leagueTeams.length)renderStandings();
  const rounds=[...new Set(games.map(g=>g.round))].sort((a,b)=>a-b);
  $('hdRounds').innerHTML=rounds.map(r=>`<button class="secondary" type="button" data-round="${r}" aria-current="false">מחזור ${r}</button>`).join('');
  selectRound(manual&&rounds.includes(old)?old:currentRound(games));
 }catch{
  const message='לוח המשחקים לא נטען. לחץ על רענון.';
  $('hdGamesStatus').textContent=games.length?'הרענון נכשל · מוצג הלוח הקודם':message;
  if(!games.length)$('hdSchedule').innerHTML=`<p class="hd-empty">${message}</p>`;
 }
}
async function loadTable(resultPromise){
 try{
  const data=await resultPromise;if(data.season!=='E2026')throw Error('Wrong season');
  const report=root.TeamMetricsCore.build(data);if(!report.teams.length)throw Error('No standings');
  leagueTeams=report.teams;
  renderStandings();
  $('hdTableStatus').textContent=`${report.official?'דירוג רשמי':'דירוג מחושב לפי מאזן והפרש נקודות'} · עודכן ${new Date(data.updated_at).toLocaleString('he-IL',{timeZone:zone,day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})}`;
 }catch{
  $('hdTableStatus').textContent=leagueTeams.length?'הרענון נכשל · מוצגת הטבלה הקודמת':'טבלת הדירוג לא נטענה. לחץ על רענון.';
  if(!leagueTeams.length)$('hdLeaders').innerHTML='<li class="hd-empty">הדירוג לא נטען</li>';
 }
}
async function load(){if(busy)return;busy=true;$('hdRefresh').disabled=true;const resultPromise=json('./data/official-offense.json');await Promise.allSettled([loadGames(resultPromise),loadTable(resultPromise)]);busy=false;$('hdRefresh').disabled=false;}
$('hdRounds').onclick=e=>{const button=e.target.closest('[data-round]');if(button){manual=true;selectRound(button.dataset.round);}};
$('hdToday').onclick=()=>{manual=false;if(games.length)selectRound(currentRound(games));};
$('hdRefresh').onclick=()=>{void load();refreshScores();};
$('hdToggleSchedule').onclick=()=>{
 const schedule=$('hdSchedule');
 schedule.hidden=!schedule.hidden;
 $('hdToggleSchedule').setAttribute('aria-expanded',String(!schedule.hidden));
};
$('hdOpenLeague').onclick=()=>$('hdLeagueDialog').showModal();
panel.addEventListener('click',event=>{
 const button=event.target.closest('[data-hd-open]');
 if(!button)return;
 const game=games.find(item=>item.gameCode===Number(button.dataset.hdOpen));
 if(game)openGame(game);
});
$('hdGameDialog').addEventListener('close',()=>{activeGame=null;});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){void load();refreshScores();}});
setInterval(refreshScores,liveInterval);
setInterval(()=>{if(!document.hidden)void load();},300000);
void load();
})(typeof window!=='undefined'?window:globalThis);
