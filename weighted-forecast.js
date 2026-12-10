/* Player forecasts across the app use the saved weights on this device. */
(async()=>{
'use strict';
const C=window.WeightedForecast, P=window.PersonalForecast;
const nav=document.querySelector('nav.tabs'),main=document.querySelector('main');
if(!C||!P||!nav||!main)return;
const key='efa2_weighted_forecast_v1';
const money=new Intl.NumberFormat('he-IL',{maximumFractionDigits:1});
const exact=n=>Number.isFinite(n)?n.toFixed(4):'—';
const effect=new Intl.NumberFormat('he-IL',{minimumFractionDigits:2,maximumFractionDigits:3,signDisplay:'exceptZero'});
const fmt=n=>Number.isFinite(n)?money.format(n):'—';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let versions=[];
try{
 const saved=JSON.parse(localStorage.getItem(key)||'[]');
 if(Array.isArray(saved))versions=saved.filter(v=>C.valid(v?.weights)&&Number.isFinite(Date.parse(v.savedAt)))
  .sort((a,b)=>Date.parse(a.savedAt)-Date.parse(b.savedAt));
}catch{}
let weights=versions.at(-1)?.weights||C.defaults,draft={...weights};
let evidence=null,pregameEvidence=null,report=null,modelReady=false,loading=null,lastLoaded=0,lastError=false;
let reportLoading=null,reportError=false,auditLimit=5;
let signalCache=new WeakMap(),currentRoster=null;
const tab=document.createElement('button');
tab.type='button';tab.dataset.tab='algorithm';tab.textContent='משקלי האלגוריתם';
nav.append(tab);
const section=document.createElement('section');
section.id='algorithm';section.className='tab';
section.innerHTML=`<div class="card wf-shell">
 <header><span class="wf-kicker">EUROLEAGUE · 2026/27</span><h2>משקלי האלגוריתם</h2>
 <p>תחזית ה־PIR מחושבת מסכום פעולות המשחק הצפויות.</p></header>
 <div class="wf-switch" role="group" aria-label="תצוגת האלגוריתם">
  <button type="button" data-mode="weights" aria-pressed="true">משקלים</button>
  <button type="button" data-mode="report" aria-pressed="false">דוח מחזור</button>
  <button type="button" data-mode="edit" aria-pressed="false">שיפור ידני</button>
 </div>
 <div class="wf-venue"><b>בית / חוץ</b><span>השפעה קבועה של מיקום המשחק</span></div>
 <p class="wf-muted" data-source role="status">טוען נתוני תחזית…</p>
 <div data-panel="weights">
  <div class="wf-controls"><label>קבוצה<select data-team></select></label><label>שחקן · לפי מחיר<select data-player></select></label></div>
  <div data-preview></div>
  <div class="wf-list" data-list></div>
 </div>
 <div data-panel="report" hidden>
  <div class="player-picker-modes" role="group" aria-label="בחירת רשימת שחקנים">
   <button type="button" data-report-scope="price" aria-pressed="true">לפי מחיר</button>
   <button type="button" data-report-scope="team" aria-pressed="false">לפי קבוצה</button>
  </div>
  <div class="wf-controls">
   <label>מחזור<select data-round></select></label>
   <label hidden>קבוצה<select data-report-team data-control="selection"></select></label>
   <label>שחקן<select data-report-player dir="ltr"><option value="">כל השחקנים</option></select></label>
  </div>
  <div class="wf-audit audit-compact">
   <h3>דיוק התחזיות</h3>
   <div data-audit-summary aria-live="polite"></div>
   <div class="wf-controls" data-audit-controls hidden>
    <label>תוצאה<select data-audit-filter data-control="filter">
     <option value="all">כל התחזיות</option>
     <option value="hit">פגיעות</option>
     <option value="miss">פספוסים</option>
    </select></label>
   </div>
   <div data-audit-details hidden>
    <div data-audit-rows></div><button type="button" class="secondary" data-audit-more>הצג עוד</button>
   </div>
  </div>
  <h3>השפעת הכלים על הדיוק</h3>
  <div class="wf-controls"><label>משקלים לבדיקת ההשפעה<select data-report-mode><option value="site">ברירת המחדל של האתר</option><option value="device">המשקלים שנשמרו במכשיר לפני התחזית</option></select></label></div>
  <div data-report></div>
 </div>
 <div data-panel="edit" hidden>
  <p>המשקלים קובעים את חלקו של כל כלי בהתאמת התחזית. אם חסר נתון, החלק שלו נשאר ללא השפעה. בתחזית המאומנת שינוי מהמשקל הרגיל מעדכן את הפעולות או הדקות המתאימות.</p>
  <div class="wf-actions">
   <button type="button" data-save>שמור והחל</button><button type="button" class="secondary" data-balance>איזון ל־100%</button>
   <button type="button" class="secondary" data-reset>ברירת מחדל</button><strong data-total></strong>
  </div>
  <p class="wf-muted" role="status" data-feedback></p>
  <div class="wf-actions"><button type="button" class="secondary" data-export>ייצוא משקלים</button>
   <label>ייבוא משקלים <input type="file" accept=".json,application/json" data-import></label></div>
  <div class="wf-list">${C.definitions.map(d=>`<label class="wf-row"><span><b>${d.label}</b><small>${d.description}</small></span><span class="wf-input"><input type="number" min="0" max="100" step="1" inputmode="numeric" data-weight="${d.id}" value="${weights[d.id]}"><span>%</span></span></label>`).join('')}</div>
 </div>
 </div>`;
main.append(section);
const $=selector=>section.querySelector(selector),modeButtons=[...section.querySelectorAll('[data-mode]')];
const reportScopeButtons=[...section.querySelectorAll('[data-report-scope]')];
let reportScope='price';
const playerList=()=>typeof players!=='undefined'?players.filter(p=>['G','F','C'].includes(p.pos)):[];
function options(select,entries){
 const before=select.value;
 select.replaceChildren(...entries.map(([value,label])=>new Option(label,value)));
 if(entries.some(([value])=>value===before))select.value=before;
}
function rosterOptions(){
 const roster=playerList();
 const teams=[...new Set(roster.map(p=>P.team(p.team)))].filter(Boolean).sort();
 options($('[data-team]'),[['','כל הקבוצות'],...teams.map(t=>[t,t])]);
 const team=$('[data-team]').value;
 const rows=roster.filter(p=>!team||P.team(p.team)===team).sort((a,b)=>Number(b.price)-Number(a.price)||a.name.localeCompare(b.name));
 options($('[data-player]'),[['','בחר שחקן'],...rows.map(p=>[p.name,p.name+' · '+fmt(p.price)+' CR'])]);
}
const breakdownTab=document.createElement('button');
breakdownTab.type='button';
breakdownTab.dataset.tab='componentForecast';
breakdownTab.textContent='פירוק התחזית';
nav.append(breakdownTab);
const breakdown=document.createElement('section');
breakdown.id='componentForecast';
breakdown.className='tab';
breakdown.innerHTML=`<div class="card wf-shell"><h2>פירוק התחזית</h2>
 <div class="wf-controls"><label>קבוצה<select data-club></select></label>
 <label>שחקן · לפי מחיר<select data-pick></select></label></div>
 <div data-ledger aria-live="polite"></div></div>`;
main.append(breakdown);
const clubPicker=breakdown.querySelector('[data-club]'),picker=breakdown.querySelector('[data-pick]');
const ledger=breakdown.querySelector('[data-ledger]');
function drawBreakdown(){
 if(!breakdown.classList.contains('active'))return;
 const roster=playerList(),clubs=[...new Set(roster.map(p=>P.team(p.team)))].filter(Boolean).sort();
 options(clubPicker,[['','כל הקבוצות'],...clubs.map(c=>[c,c])]);
 const rows=roster.filter(p=>!clubPicker.value||P.team(p.team)===clubPicker.value)
  .sort((a,b)=>b.price-a.price||a.name.localeCompare(b.name));
 const playerId=p=>String(p.fantasy_id??(P.key(p)+'|'+P.team(p.team)));
 options(picker,rows.map(p=>[playerId(p),p.name+' · '+P.team(p.team)]));
 const p=rows.find(row=>playerId(row)===picker.value);
 if(!p||!modelReady||!evidence){
  ledger.textContent=lastError?'נתוני התחזית אינם זמינים כרגע.':'טוען נתוני תחזית…';return;
 }
 const x=model(p),action=x.weightedForecast?.action;
 ledger.innerHTML=`<article class="wf-preview"><b><bdi>${esc(p.name)}</bdi></b><strong dir="ltr">${fmt(x.expected)} PIR</strong></article>`;
 if(!action||!x.actionValues){
  ledger.insertAdjacentHTML('beforeend','<p>נתוני הפעולות אינם זמינים לשחקן הזה. מוצג אומדן גיבוי.</p>');return;
 }
 const items=C.actionLabels.map((label,i)=>[label,x.actionValues[i]]);
 const freeMade=x.actionValues[2],freeMissed=-x.actionValues[9];
 const freeAttempts=freeMade+freeMissed;
 const freeThrowLine=x.minutes>0&&Number.isFinite(freeAttempts)
  ?`<p class="wf-muted">עונשין צפוי · <bdi>${fmt(freeMade)} / ${fmt(freeAttempts)}</bdi> קליעות מתוך ניסיונות · <bdi>${effect.format(freeMade-freeMissed)} PIR</bdi></p>`
  :'';
 ledger.insertAdjacentHTML('beforeend',`<p class="wf-muted">${esc(action.origin)} · ${fmt(x.minutes)} דקות צפויות. תחזית ה־PIR היא סכום הפעולות המוצגות.</p>${freeThrowLine}
  <div class="wf-list">${items.map(([label,value])=>`<div class="wf-row"><span>${label}</span><b dir="ltr">${effect.format(value)}</b></div>`).join('')}</div>`);
}
clubPicker.onchange=picker.onchange=drawBreakdown;
breakdownTab.onclick=()=>{
 document.querySelectorAll('.tabs button,.tab').forEach(el=>el.classList.remove('active'));
 breakdownTab.classList.add('active');breakdown.classList.add('active');
 drawBreakdown();void refreshEvidence();
};
const coverage=f=>C.definitions.reduce((sum,d,i)=>sum+(Number.isFinite(f.signals[i])?weights[d.id]:0),0);
function drawWeights(){
 const p=playerList().find(p=>p.name===$('[data-player]').value);
 const x=p&&modelReady?model(p):null,f=x?.weightedForecast;
 $('[data-preview]').innerHTML=p&&x?`<article class="wf-preview"><div><b><bdi>${esc(p.name)}</bdi></b><small><bdi>${esc(P.team(x.match?.opponent||p.opponent))}</bdi> · ${x.match?.home===true?'בית':x.match?.home===false?'חוץ':'מיקום לא זמין'}</small></div><div><b dir="ltr">${fmt(x.expected)} PIR</b><small>${f?'בסיס '+fmt(f.base)+' PIR · כלים '+effect.format(x.expected-f.base)+' · כיסוי '+coverage(f)+'%':'תחזית בסיס עד לטעינת הנתונים'}</small></div></article>`:'';
 $('[data-list]').innerHTML=C.definitions.map((d,i)=>{
  const active=f&&C.toolSignal(f,i)!==null,delta=active?x.expected-C.project(f,weights,i):null;
  return `<article class="wf-row"><span><b>${d.label}</b><small>${d.description}</small></span><span class="wf-number"><b dir="ltr">${weights[d.id]}%</b>${f?`<small ${active?'dir="ltr"':''}>${active?effect.format(delta)+' PIR':'אין מדגם'}</small>`:''}</span></article>`;
 }).join('');
}
function drawAudit(round,sample){
 const host=$('[data-audit-summary]'),details=$('[data-audit-details]'),audit=window.AuditCompact;
 details.hidden=!sample.length||!audit;
 $('[data-audit-controls]').hidden=details.hidden;
 if(details.hidden){
  host.textContent=window.__learningReport===undefined?'טוען את בדיקת התחזיות…':
   window.__learningReport===null?'בדיקת התחזיות לא זמינה כרגע.':'אין תחזיות שנבדקו עבור הבחירה הזאת.';
  return;
 }
 const scope={round:String(round.round),source:'all',team:'',sort:'error'};
 const id=window.__learningModelId||window.__learningReport.modelId;
 const filter=$('[data-audit-filter]').value;
 const selected=audit.select(sample,{...scope,result:filter},id);
 const hitCount=audit.select(sample,{...scope,result:'hit'},id).length;
 const games=new Set(sample.map(r=>r.gameCode)).size;
 const threshold=audit.tolerance({round:round.round});
 host.innerHTML=`<p class="wf-muted">מחזור ${round.round} · ${games} משחקים בבחירה · פגיעה עד ±${threshold} PIR</p>
  <div class="ac-metrics">
   <div><b>${sample.length}</b><span>תחזיות שנבדקו</span></div>
   <div data-result="better"><b>${hitCount}</b><span>פגיעות</span></div>
   <div data-result="worse"><b>${sample.length-hitCount}</b><span>פספוסים</span></div>
  </div>`;
 $('[data-audit-rows]').innerHTML=selected.slice(0,auditLimit).map(r=>audit.card(r)).join('')||'<p>אין תוצאות במסנן הזה.</p>';
 $('[data-audit-more]').hidden=selected.length<=auditLimit;
}
function reportPlayerOptions(roundRows,games){
 const playerSelect=$('[data-report-player]'),teamSelect=$('[data-report-team]');
 const roster=new Map(playerList().map(p=>[P.key(p.name),p]));
 const records=new Map();
 for(const entry of [...roundRows,...games.flatMap(game=>game.players.map(row=>row[4]))]){
  if(!entry?.name)continue;
  const {name}=entry,player=roster.get(P.key(name));
  const record=records.get(name)||{name,price:Number(player?.price)||0,teams:new Set()};
  const team=P.team(entry.team||player?.team);
  if(team)record.teams.add(team);
  records.set(name,record);
 }
 teamSelect.closest('label').hidden=reportScope!=='team';
 let selectedTeam='';
 if(reportScope==='team'){
  const teams=[...new Set([...records.values()].flatMap(p=>[...p.teams]))].sort();
  const previousTeam=teamSelect.value;
  options(teamSelect,teams.map(team=>[team,team]));
  teamSelect.disabled=!teams.length;
  if(!teams.includes(previousTeam)){
   teamSelect.value=records.get(playerSelect.value)?.teams.values().next().value||teams[0]||'';
  }
  selectedTeam=teamSelect.value;
 }
 const choices=[...records.values()].filter(p=>!selectedTeam||p.teams.has(selectedTeam))
  .sort((a,b)=>b.price-a.price||a.name.localeCompare(b.name));
 options(playerSelect,[['','כל השחקנים'],...choices.map(p=>[p.name,[
  p.name,p.price>0?fmt(p.price)+' CR':'',reportScope==='price'?[...p.teams].join(' / '):''
 ].filter(Boolean).join(' · ')])]);
 playerSelect.disabled=!choices.length;
 return entry=>!selectedTeam||P.team(entry?.team||roster.get(P.key(entry?.name))?.team)===selectedTeam;
}
function drawReport(){
 const host=$('[data-report]'),select=$('[data-round]');
 const rows=window.__learningReport?.rows||[];
 const byRound=new Map((report?.rounds||[]).map(r=>[r.round,r]));
 for(const r of rows)if(!byRound.has(r.round))byRound.set(r.round,{round:r.round,games:[]});
 const rounds=[...byRound.values()].sort((a,b)=>b.round-a.round);
 const latest=rounds.find(r=>r.games.length||rows.some(row=>row.round===r.round));
 options(select,rounds.map(r=>[String(r.round),'מחזור '+r.round+(r.complete===false?' · פתוח':'')]));
 if(!$('[data-round]').dataset.chosen&&latest)select.value=String(latest.round);
 select.disabled=!rounds.length;
 const round=rounds.find(r=>String(r.round)===select.value);
 const roundRows=rows.filter(r=>Number(r.round)===round?.round);
 const matchesTeam=reportPlayerOptions(roundRows,round?.games||[]);
 const selectedName=$('[data-report-player]').value;
 const matches=entry=>matchesTeam(entry)&&(!selectedName||entry?.name===selectedName);
 const auditRows=roundRows.filter(matches);
 drawAudit(round,auditRows);
 const personal=$('[data-report-mode]').value==='device';
 const settings=game=>personal?versions.findLast(v=>Date.parse(v.savedAt)<=Date.parse(game.savedAt))?.weights:game.weights;
 const games=(round?.games||[]).map(game=>({...game,players:game.players.filter(row=>matches(row[4]))}))
  .filter(game=>game.players.length);
 if(selectedName){
  const gameCodes=new Set(games.map(game=>String(game.gameCode)));
  const history=auditRows.filter(r=>!gameCodes.has(String(r.gameCode)));
  host.innerHTML=games.flatMap(game=>game.players.map(row=>playerImpact(game,row,settings(game),personal))).join('')
   +history.map(r=>`<p><b>${esc(r.name)}</b> · משחק ${esc(r.gameCode)}
    <br>תחזית שנשמרה ${exact(r.servedPir)} · בפועל ${exact(r.actualPir)} · טעות מוחלטת ${exact(Math.abs(r.actualPir-r.servedPir))} PIR</p>
    <p class="wf-muted">פירוט הכלים לא נשמר בתחזית הזאת.</p>`).join('');
  if(!games.length&&!history.length)host.textContent='אין תחזית מוקדמת שנשמרה לשחקן במחזור הזה.';
  return;
 }
 if(!report){host.textContent=reportError?'דוח ההשפעה לא זמין כרגע.':'טוען את דוח ההשפעה…';return;}
 if(!games.length){host.textContent='אין עדיין משחקים במחזור הזה עם תוצאה וקלט שמור לבדיקת השפעת הכלים.';return;}
 host.innerHTML=roundImpact(games,settings,personal);
}
function playerImpact(game,row,chosen,personal){
 const [actual,base,scale,signals,info]=row,frozen={base,scale,signals,action:info?.action,position:info?.position};
 const recomputed=C.valid(chosen)?C.project(frozen,chosen):null;
 const saved=info?.expectedPir;
 const full=personal?recomputed:saved;
 const verified=Number.isFinite(full)&&Number.isFinite(recomputed)&&Math.abs(full-recomputed)<1e-8;
 const header=`<p><b>${esc(info?.name)}</b> · משחק ${esc(game.gameCode)}
 <br>${personal?'שחזור לפי משקלים אישיים':'תחזית שנשמרה לפני המשחק'} ${exact(full)} · בפועל ${exact(actual)} · טעות מוחלטת ${exact(Number.isFinite(full)?Math.abs(actual-full):null)} PIR
 ${personal&&Number.isFinite(saved)?`<br>תחזית האתר שנשמרה ${exact(saved)} PIR`:''}
 ${Number.isFinite(info?.actualMinutes)?`<br>דקות בפועל ${exact(info.actualMinutes)}${!personal?` · דקות צפויות ${exact(info.expectedMinutes)}`:''}`:''}</p>`;
 if(!verified)return header+'<p class="wf-muted">אין קלט ומשקלים שמורים שמאפשרים לאמת את פירוק התחזית.</p>';
 return header+`<p class="wf-muted">שינוי בדיוק הוא ההפרש בטעות המוחלטת בין התחזית המלאה לתחזית בהסרת הכלי.</p>
 ${info?.freeThrowsAttempted!=null?`<p>עונשין בפועל · ${info.freeThrowsMade} מתוך ${info.freeThrowsAttempted} · עבירות שסחט ${info.foulsReceived??'—'}</p>`:''}
 <div class="wf-list">${C.definitions.map((d,i)=>{
  const without=C.project(frozen,chosen,i),shift=full-without;
  const delta=Math.abs(actual-without)-Math.abs(actual-full);
  const signal=C.toolSignal(frozen,i),missing=signal===null,off=chosen[d.id]===0;
  const direction=off?'off':missing?'sample':delta>1e-9?'better':delta< -1e-9?'worse':'neutral';
  const label=off?'משקל אפס':missing?'חסר נתון שמור':direction==='better'?'שיפר דיוק':direction==='worse'?'הגדיל טעות':
   signal===0?'השפעה אפסית':scale===0?'אין בסיס להשפעה':Math.abs(shift)<1e-9?'תרומה אפס לאחר חישוב התחזית':'אותה טעות מוחלטת';
  return `<article class="wf-row"><span><b>${d.label}</b><small>משקל ${chosen[d.id]}% · ${missing&&!off?'אין קלט להערכת התרומה':`תרומה לתחזית ${exact(shift)} PIR<br>עם הכלי ${exact(full)} · בלי הכלי ${exact(without)}`}</small></span><span class="wf-number"><b class="wf-badge" data-result="${direction}">${label}</b>${!missing||off?`<small>שינוי בדיוק ${exact(delta)} PIR</small>`:''}</span></article>`;
 }).join('')}</div>`;
}
function roundImpact(games,settings,personal){
 const checked=personal?games:games.map(game=>({...game,players:game.players.filter(([,base,scale,signals,info])=>
  Number.isFinite(info?.expectedPir)&&C.valid(game.weights)&&Math.abs(C.project({base,scale,signals,action:info?.action,position:info?.position},game.weights)-info.expectedPir)<1e-8)}));
 const result=C.assess(checked,settings);
 if(!result.n)return '<p class="wf-muted">אין תחזיות עם משקלים שניתן לאמת בבחירה הזאת.</p>';
 return `<p class="wf-report-summary"><b>${result.games} משחקים · ${result.n} תחזיות שחקן</b>
 <span>MAE עם הכלים <b>${exact(result.fullMae)} PIR</b> · בסיס ${exact(result.baseMae)} PIR</span></p>
 <div class="wf-list">${result.rows.map(r=>{
  const direction=!r.enabled?'off':!r.available?'sample':r.delta>1e-9?'better':r.delta< -1e-9?'worse':'neutral';
  const label={off:'משקל אפס',sample:'אין קלט שמור',better:'שיפר דיוק',worse:'הגדיל טעות',neutral:'השפעה ממוצעת אפסית'}[direction];
  return `<article class="wf-row"><span><b>${r.label}</b><small>קלט שמור ב־${r.available} תחזיות · השפיע ב־${r.n} תחזיות</small></span><span class="wf-number"><b class="wf-badge" data-result="${direction}">${label}</b>${r.delta!==null?`<small dir="ltr">${exact(r.delta)} PIR</small>`:''}</span></article>`;
 }).join('')}</div>`;
}
function total(){
 const amount=Object.values(draft).reduce((s,v)=>s+(v||0),0);
 $('[data-total]').textContent=fmt(amount)+'% / 100%';
 $('[data-total]').dataset.valid=String(C.valid(draft));
 $('[data-save]').disabled=!C.valid(draft);
}
function syncInputs(){
 section.querySelectorAll('[data-weight]').forEach(el=>{el.value=draft[el.dataset.weight];});
 total();
}
function switchMode(mode){
 for(const b of modeButtons)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
 section.querySelectorAll('[data-panel]').forEach(el=>{el.hidden=el.dataset.panel!==mode;});
 if(mode==='weights'){rosterOptions();drawWeights();}
 if(mode==='report'){drawReport();void loadReport();}
 if(mode==='edit')syncInputs();
}
for(const b of modeButtons)b.onclick=()=>switchMode(b.dataset.mode);
section.addEventListener('input',e=>{
 const name=e.target.dataset.weight;if(!name)return;
 draft[name]=e.target.valueAsNumber;
 $('[data-feedback]').textContent='שינויים שטרם נשמרו.';total();
});
$('[data-balance]').onclick=()=>{draft=C.normalize(draft);syncInputs();};
$('[data-reset]').onclick=()=>{draft={...C.defaults};syncInputs();$('[data-feedback]').textContent='לחץ על שמור והחל כדי להפעיל את ברירת המחדל.';};
$('[data-save]').onclick=()=>{
 if(!C.valid(draft))return;
 weights={...draft};
 versions=[...versions,{weights,savedAt:new Date().toISOString()}];
 try{
  localStorage.setItem(key,JSON.stringify(versions));
  $('[data-feedback]').textContent='המשקלים נשמרו במכשיר והוחלו על התחזיות.';
 }catch{$('[data-feedback]').textContent='המשקלים הוחלו בדף הזה. הדפדפן חסם שמירה במכשיר.';}
 if(modelReady&&typeof renderAll==='function')renderAll();
 sourceText();drawWeights();drawReport();drawBreakdown();
 window.dispatchEvent(new Event('player-dna-forecast-ready'));
};
$('[data-export]').onclick=()=>{
 const url=URL.createObjectURL(new Blob([JSON.stringify(weights)],{type:'application/json'}));
 const link=document.createElement('a');link.href=url;link.download='eurofantasy-weights.json';link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$('[data-import]').onchange=async event=>{
 const file=event.target.files[0];if(!file)return;
 try{
  if(file.size>8192)throw Error('Invalid weights file');
  const imported=JSON.parse(await file.text());if(!C.valid(imported))throw Error('Invalid weights');
  draft=Object.fromEntries(C.definitions.map(d=>[d.id,imported[d.id]]));syncInputs();
  $('[data-feedback]').textContent='המשקלים נטענו. לחץ שמור והחל כדי להפעיל אותם.';
 }catch{$('[data-feedback]').textContent='לא ניתן לייבא את הקובץ. נדרש קובץ משקלים תקין.';}
 event.target.value='';
};
$('[data-team]').onchange=()=>{rosterOptions();drawWeights();};
$('[data-player]').onchange=drawWeights;
for(const button of reportScopeButtons)button.onclick=()=>{
 reportScope=button.dataset.reportScope;
 for(const choice of reportScopeButtons)choice.setAttribute('aria-pressed',String(choice===button));
 auditLimit=5;drawReport();
};
$('[data-round]').onchange=event=>{event.target.dataset.chosen='true';auditLimit=5;drawReport();};
$('[data-report-team]').onchange=()=>{auditLimit=5;drawReport();};
$('[data-report-player]').onchange=()=>{auditLimit=5;$('[data-audit-details]').open=true;drawReport();};
$('[data-audit-filter]').onchange=()=>{auditLimit=5;$('[data-audit-details]').open=true;drawReport();};
$('[data-audit-more]').onclick=()=>{auditLimit+=5;drawReport();};
$('[data-report-mode]').onchange=drawReport;
tab.onclick=()=>{
 document.querySelectorAll('.tabs button,.tab').forEach(el=>el.classList.remove('active'));
 tab.classList.add('active');section.classList.add('active');
 rosterOptions();drawWeights();void refreshEvidence();void loadReport();
};
async function json(path){
 if(window.loadGameData)return window.loadGameData(path);
 const r=await fetch('./data/'+path,{cache:'no-cache',signal:AbortSignal.timeout(16000)});
 if(!r.ok)throw Error('Missing '+path);
 return r.json();
}
async function loadReport(){
 if(reportLoading)return reportLoading;
 reportLoading=(async()=>{
  try{
   const data=await json('learning/tool-impacts.json');
   if(data.schema!=='weighted-rounds-v1'||data.season!=='E2026')throw Error('Invalid round report');
   report=data;reportError=false;
  }catch{reportError=true;}
 })();
 await reportLoading;
 reportLoading=null;
 drawReport();
}
function sourceText(){
 $('[data-source]').textContent=!modelReady?'טוען נתוני תחזית…':evidence?
  (lastError?'תחזית משוקללת · מוצגים נתוני המשחק האחרונים שנטענו.':'מנוע רכיבי PIR פעיל · עונת 2026/27.'):
  'נתוני הכלים עדיין לא זמינים. מוצגת התחזית הקודמת.';
 if(versions.length&&C.definitions.some(d=>weights[d.id]!==d.weight))
  $('[data-source]').textContent+=' · משקלים אישיים פעילים במכשיר זה.';
}
async function loadActionFixtures(){
 const response=await fetch('./data/component-forecast/live.json.gz',{cache:'no-cache',signal:AbortSignal.timeout(16000)});
 if(!response.ok)throw Error('Missing component predictions');
 const blob=await response.blob(),magic=new Uint8Array(await blob.slice(0,2).arrayBuffer());
 return magic[0]===31&&magic[1]===139
  ?new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).json():new Response(blob).json();
}
async function refreshEvidence(){
 if(loading)return loading;
 if(Date.now()-lastLoaded<10*60*1000)return;
 loading=(async()=>{
  lastLoaded=Date.now();
  try{
   const [official,advanced,fixtures]=await Promise.all([json('official-offense.json'),json('advanced-players.json').catch(()=>null),loadActionFixtures().catch(()=>null)]);
   if(official.season!=='E2026'||official.schema!=='official-offense-v1')throw Error('Wrong season');
   evidence=C.build(official,advanced,P);C.attachFixtures(evidence,fixtures);signalCache=new WeakMap();lastError=!advanced;
   const published=data=>Number.isFinite(Date.parse(data?.updated_at))&&Date.parse(data.updated_at)<=Date.now();
   pregameEvidence=published(official)?(published(advanced)?evidence:C.build(official,null,P)):null;
   if(modelReady){
    if(typeof renderAll==='function')renderAll();
    window.dispatchEvent(new Event('player-dna-forecast-ready'));
   }
  }catch{lastError=true;}
  sourceText();drawBreakdown();if(section.classList.contains('active'))drawWeights();
 })().finally(()=>{loading=null;});
 return loading;
}
total();const initial=refreshEvidence();
for(let i=0;i<700&&!window.__rollingReady;i++)await new Promise(resolve=>setTimeout(resolve,100));
if(!window.__rollingReady||typeof model!=='function'){
 $('[data-source]').textContent='מודל הבסיס עדיין לא זמין. נסה לרענן את האפליקציה.';
 window.__weightedForecastReady=true;return;
}
const previous=model;
model=function(p){
 const x=previous(p);
 if(!evidence||!['G','F','C'].includes(p.pos))return x;
 if(currentRoster!==players){currentRoster=players;signalCache=new WeakMap();}
 const signature=[p.price,p.status,p.team,x.match?.opponent||p.opponent,x.basePir,x.baseMin,x.injuryBoost,
  x.injuryUsagePct,x.positionMatchPct,x.positionMatchup?.sampleGames].join('|');
 let row=signalCache.get(p);
 if(row?.signature!==signature){
  row={signature,signals:C.signals(p,x,evidence,players)};
  signalCache.set(p,row);
 }
 const frozen=C.componentInput(p,x,evidence,players,row.signals);
 const result=C.apply(x,p,frozen,weights);
 result.positionDefense=evidence.positionDefense?.defense?.[P.team(x.match?.opponent||p.opponent)]?.[p.pos]||null;
 result.matchupWeights={...weights};
 result.weightedMatchupOpponent=P.team(x.match?.opponent||p.opponent);
 return result;
};
window.getPlayerDnaForecast = name => {
 if(!modelReady||!evidence)return null;
 const p=playerList().find(p=>P.key(p.name)===P.key(name));
 if(!p)return null;
 const x=model(p);
 const club=P.team(p.team);
 const rows=(pregameEvidence?.profiles.get(P.key(p.name))||[]).filter(g=>g.team===club);
 const profile=window.UnifiedForecast?.statProfile(rows);
 return {frozen:x.weightedForecast,opponent:P.team(x.match?.opponent||p.opponent),weights,profile};
};
window.getPregamePlayerDna = (record,fixtureCode) => pregameEvidence?.playerDna?.(record,fixtureCode)??null;
await initial;
modelReady=true;
window.__weightedForecastReady=true;
window.dispatchEvent(new Event('player-dna-forecast-ready'));
sourceText();drawWeights();drawReport();drawBreakdown();
if(typeof renderAll==='function')renderAll();
window.addEventListener('focus',()=>void refreshEvidence());
document.addEventListener('fantasy-live-updated',()=>{
 signalCache=new WeakMap();drawBreakdown();
 if(section.classList.contains('active')){
  rosterOptions();drawWeights();
  if(!$('[data-panel="report"]').hidden)drawReport();
 }
 void refreshEvidence();
});
})();
