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
const api={dayKey,fixtures,currentRound};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.HomeDashboardCore=api;
if(typeof document==='undefined')return;
const hero=document.querySelector('main>.hero');if(!hero)return;
// Keep the existing model's stat targets available without showing the old hero.
hero.hidden=true;
const panel=document.createElement('section');panel.id='efDashboard';
panel.innerHTML=`<section class="card hd-fixtures" aria-labelledby="hdTitle"><div class="hd-heading"><h2 id="hdTitle"><span class="hd-live-dot"></span>משחקי המחזור</h2><button id="hdToday" class="secondary" type="button">המחזור הנוכחי</button><button id="hdRefresh" class="secondary" type="button" aria-label="רענון משחקים וטבלה">↻</button></div><nav id="hdRounds" aria-label="בחירת מחזור בגלילה אופקית"></nav><p id="hdGamesStatus" class="hd-note" role="status" aria-live="polite">טוען לוח משחקים…</p><div id="hdPreview" tabindex="0" role="region" aria-label="כל משחקי המחזור, גלילה אופקית"></div></section>`;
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
 </dialog>`);

const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const scheduleDate=new Intl.DateTimeFormat('he-IL',{timeZone:zone,weekday:'long',day:'numeric',month:'numeric'});
const time=value=>new Date(value).toLocaleTimeString('he-IL',{timeZone:zone,hour:'2-digit',minute:'2-digit',hour12:false});
let games=[],leagueTeams=[],teamClubs=new Map(),busy=false,manual=false,selectedRound=null;
function club(c){return typeof canonicalTeam==='function'?canonicalTeam(c.name):c.abbreviatedName||c.name;}
function crest(c){
 const raw=c.images?.crest||c.crest||c.logo;
 const url=typeof raw==='string'&&/^https:\/\//i.test(raw)?raw:null;
 return url?`<img class="hd-crest" src="${esc(url)}" alt="" loading="lazy">`:`<span class="hd-club-mark" aria-hidden="true">${esc(c.code||c.abbreviatedName||c.name.slice(0,3))}</span>`;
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
     <div class="hd-schedule-tip">${g.played
      ?`<strong class="hd-schedule-score"><span>${g.local.score}</span><span aria-hidden="true">:</span><span>${g.road.score}</span></strong><small>הסתיים</small>`
      :g.confirmedHour===false?'<small>שעה טרם נקבעה</small>':`<time datetime="${esc(g.utcDate)}">${time(g.utcDate)}</time>`}</div>
     <div class="hd-schedule-team">${crest(g.road.club)}<span class="hd-schedule-name"><bdi>${esc(club(g.road.club))}</bdi><small>חוץ</small></span></div>
    </li>`).join('')}</ul>
  </section>`).join('')||'<p class="hd-empty">אין משחקים זמינים למחזור הזה.</p>';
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
 const rows=games.filter(g=>Number(g.round)===selectedRound),days=[...new Set(rows.map(g=>g.day))],today=dayKey(Date.now());
 $('hdGamesStatus').textContent=`מחזור ${selectedRound} · ${days.length} סיבובי משחקים · שעות ישראל · גללו לצדדים ↔`;
 renderSchedule(rows);
 $('hdPreview').innerHTML=rows.map(g=>{
  const turn=days.indexOf(g.day)+1,past=Date.parse(g.utcDate)<Date.now(),status=g.played?'הסתיים':past?'תוצאה טרם עודכנה':g.day===today?'היום':'טרם שוחק';
  const shortDate=new Date(g.utcDate).toLocaleDateString('he-IL',{timeZone:zone,weekday:'short',day:'numeric',month:'numeric'});
  return `<article class="hd-match ${g.played?'hd-finished':''}"><div class="hd-turn"><b>סיבוב ${turn}</b><span>${esc(shortDate)}</span></div><div class="hd-match-top"><time datetime="${esc(g.utcDate)}">${g.confirmedHour===false?'טרם נקבעה':time(g.utcDate)}</time><span>${status}</span></div><div class="hd-side"><b>${crest(g.local.club)}${esc(club(g.local.club))}</b><small>בית</small>${g.played?`<strong class="${g.local.score>g.road.score?'hd-winner':''}">${g.local.score}</strong>`:''}</div><span class="hd-vs" aria-hidden="true">VS</span><div class="hd-side"><b>${crest(g.road.club)}${esc(club(g.road.club))}</b><small>חוץ</small>${g.played?`<strong class="${g.road.score>g.local.score?'hd-winner':''}">${g.road.score}</strong>`:''}</div></article>`;
 }).join('')||'<p class="hd-note">אין משחקים זמינים למחזור הזה.</p>';
 for(const button of $('hdRounds').querySelectorAll('button'))button.setAttribute('aria-current',Number(button.dataset.round)===selectedRound?'true':'false');
 $('hdPreview').scrollLeft=0;
}
function selectRound(round){
 const roundChanged=selectedRound!==Number(round),preview=$('hdPreview'),previewOffset=preview.scrollLeft;
 selectedRound=Number(round);renderGames();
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
$('hdRefresh').onclick=()=>void load();
$('hdToggleSchedule').onclick=()=>{
 const schedule=$('hdSchedule');
 schedule.hidden=!schedule.hidden;
 $('hdToggleSchedule').setAttribute('aria-expanded',String(!schedule.hidden));
};
$('hdOpenLeague').onclick=()=>$('hdLeagueDialog').showModal();
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void load();});
setInterval(()=>{if(!document.hidden)void load();},300000);
void load();
})(typeof window!=='undefined'?window:globalThis);
