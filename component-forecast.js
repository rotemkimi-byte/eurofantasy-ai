/* Read-only experiment. The active forecasting and weight settings live elsewhere. */
(()=>{
'use strict';

const nav=document.querySelector('nav.tabs'),main=document.querySelector('main');
if(!nav||!main)return;
const tab=document.createElement('button');
tab.type='button';
tab.dataset.tab='componentForecast';
tab.textContent='מודל חדש';
nav.append(tab);
const section=document.createElement('section');
section.id='componentForecast';
section.className='tab';
section.innerHTML=`<div class="card cf-shell">
 <div class="cf-switch" role="group" aria-label="תצוגת מודל חדש">
  <button type="button" data-view="forecast" aria-pressed="true">תחזית</button>
  <button type="button" data-view="performance" aria-pressed="false">בדיקת תחזיות</button>
 </div>
 <p data-state role="status"></p>
 <div data-panel="forecast">
  <div class="cf-controls">
   <label>קבוצה<select data-team></select></label>
   <label>שחקן · לפי מחיר<select data-player></select></label>
  </div>
  <div data-forecast aria-live="polite"></div>
 </div>
 <div data-panel="performance" hidden>
  <div class="cf-controls">
   <label>מחזור<select data-round></select></label>
   <label>תוצאה<select data-result><option value="all">כל התחזיות</option><option value="hit">פגיעות</option><option value="miss">פספוסים</option></select></label>
   <label>קבוצה<select data-history-team></select></label>
   <label>שחקן<select data-history-player></select></label>
  </div>
  <div data-summary aria-live="polite"></div>
  <div data-history aria-live="polite"></div>
  <button type="button" class="secondary" data-more hidden>הצג עוד</button>
  <details>
   <summary>השוואת מודלים ומדגמי עבר</summary>
   <div class="cf-controls"><label>סוג בדיקה<select data-phase><option value="prospective">תחזיות שנשמרו לפני המשחק</option><option value="holdout">בדיקה היסטורית · מחזורים 9–12</option><option value="development">מדגם פיתוח · מחזורים 1–8</option></select></label></div>
   <div data-metrics aria-live="polite"></div>
   <details data-audit><summary>מדדי DNA ומקורות שנבדקו</summary><div data-feature-audit></div></details>
  </details>
 </div>
 </div>`;
main.append(section);
const $=selector=>section.querySelector(selector);
const n=(value,digits=1)=>Number.isFinite(value)?value.toFixed(digits):'—';
const card=(label,value,digits)=>`<div><strong dir="ltr">${n(value,digits)}</strong><span>${label}</span></div>`;
const sign=(value,digits=1)=>Number.isFinite(value)?(value>0?'+':'')+n(value,digits):'—';
const pct=value=>Number.isFinite(value)?n(100*value)+'%':'—';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const teamName=code=>window.PersonalForecast?.team(code)||code;
const date=value=>new Intl.DateTimeFormat('he-IL',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Jerusalem'}).format(new Date(value));
const names={
 minutes:'דקות',twoAttempts:'זריקות לשתיים',twoAccuracy:'דיוק לשתיים',threeAttempts:'זריקות לשלוש',threeAccuracy:'דיוק לשלוש',
 freeAttempts:'זריקות עונשין',freeAccuracy:'דיוק בעונשין',offRebounds:'ריבאונד התקפה',defRebounds:'ריבאונד הגנה',
 assists:'אסיסטים',steals:'חטיפות',blocks:'חסימות',turnovers:'איבודים',fouls:'עבירות שביצע',drawn:'עבירות שסחט',blocked:'זריקות שנחסמו'
};
const adjustment=(key,value)=>key.endsWith('Accuracy')?sign(100*value)+' נק׳ אחוז':sign(value);
const valueFor=(key,value)=>key.endsWith('Accuracy')?pct(value):n(value);
const roster=()=>typeof players!=='undefined'?players.filter(p=>['G','F','C'].includes(p.pos)):[];
let view='forecast',live=null,performance=null,limit=20;
const load=async kind=>{
 const r=await fetch('./data/component-forecast/'+kind+'.json.gz',{cache:'no-cache'});
 if(!r.ok)throw Error('Missing forecast '+kind);
 const bytes=new Uint8Array(await r.arrayBuffer());
 const blob=new Blob([bytes]);
 const d=bytes[0]===31&&bytes[1]===139
  ?await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).json()
  :JSON.parse(await blob.text());
 if(d.season!=='E2026')throw Error('Unexpected forecast season');
 return d;
};
let performanceLoad;
const getPerformance=()=>performance?Promise.resolve(performance):performanceLoad??=load('performance')
 .then(data=>performance=data).finally(()=>{performanceLoad=null;});
function options(select,entries){
 const prev=select.value;
 select.replaceChildren(...entries.map(([key,label])=>new Option(label,key)));
 if(entries.some(([key])=>String(key)===prev))select.value=prev;
}
function playerOptions(){
 const all=roster().filter(p=>p.fantasy_id!=null),clubs=[...new Set(all.map(p=>teamName(p.team)))].sort();
 options($('[data-team]'),[['','כל הקבוצות'],...clubs.map(team=>[team,team])]);
 const team=$('[data-team]').value;
 const rows=all.filter(p=>!team||teamName(p.team)===team).sort((a,b)=>b.price-a.price||a.name.localeCompare(b.name));
 options($('[data-player]'),rows.map(p=>[p.fantasy_id,p.name+' · '+n(p.price)+' CR']));
}
function effectDetails(factors){
 return factors.map(f=>`<details class="cf-factor"><summary><span>${esc(f.label)}</span><strong class="${f.impact>0?'cf-positive':'cf-negative'}" dir="ltr">${sign(f.impact,2)} PIR</strong></summary>
  <p>${esc(f.source)} · ${n(f.value,2)} ${esc(f.unit)}${f.games?' · '+f.games+' משחקים':''}</p>
  <ul>${f.components.map(([key,value])=>`<li>${names[key]} <bdi>${adjustment(key,value)}</bdi></li>`).join('')}</ul>
 </details>`).join('');
}
function riskDetails(risk){
 return risk?.length?`<details><summary>סיכון ופוטנציאל</summary><ul>${risk.map(note=>`<li>${esc(note.label)} <bdi>${n(note.value)} ${esc(note.unit)}</bdi></li>`).join('')}</ul></details>`:'';
}
function drawForecast(){
 const box=$('[data-forecast]');
 const p=roster().find(p=>String(p.fantasy_id)===$('[data-player]').value);
 if(!p||!live){box.replaceChildren();return;}
 const team=teamName(p.team),opponent=teamName(p.opponent);
 const match=live.predictions.find(r=>String(r.fantasyId)===String(p.fantasy_id)&&r.team===team&&r.opponent===opponent);
 const line=match&&Date.parse(match.kickoff)>Date.now()?match:null;
 const baseline=window.__weightedForecastReady&&typeof model==='function'?model(p).expected:null;
 const minutes=line?.components?.minutes;
 box.innerHTML=`<article class="pa-report">${window.PlayerAnalysis.profile(p,{
  stat:`<bdi class="pa-credit">${n(p.price)} CR</bdi>`,meta:`מול <bdi>${esc(opponent||'טרם נקבעה יריבה')}</bdi>`
 })}${window.PlayerAnalysis.metrics([['PIR · אלגוריתם קיים',n(baseline)],['PIR · מודל חדש',n(line?.D)]])}</article>
 ${line?.components?`<p class="cf-delta">הפרש <bdi>${sign(Number.isFinite(baseline)?line.D-baseline:null)} PIR</bdi>${line.interval?` · טווח היסטורי <bdi>${n(line.interval.low)}–${n(line.interval.high)}</bdi>`:''}</p>
 <p class="cf-muted">${line.samples} הופעות קודמות בקבוצה · עודכן ${date(live.generatedAt)}</p>
 <div class="cf-components">
  ${card('דקות',minutes)}${card('נקודות',line.points)}${card('ריבאונדים',line.rebounds)}${card('אסיסטים',line.components.assists)}
  ${card('חטיפות וחסימות',line.defense)}${card('הפחתות ל־PIR',-line.negatives)}
 </div>
 <details><summary>כל רכיבי התחזית</summary><dl class="cf-ledger">${Object.entries(names).map(([key,label])=>`<div><dt>${label}</dt><dd dir="ltr">${valueFor(key,line.components[key])}</dd></div>`).join('')}</dl></details>
 <h3>מה משפיע על התחזית?</h3>
 ${effectDetails(line.factors)||'<p>לא נמצאו התאמות משמעותיות לבסיס האישי.</p>'}
 ${riskDetails(line.risk)}`:`<p role="status">${line?.status==='out'?'השחקן מסומן בחוץ.':line?'אין כיסוי נתונים מספיק לתחזית הניסוי.':'תחזית הניסוי למשחק הבא עדיין אינה זמינה.'}</p>`}`;
}
const variants={A:'A · אלגוריתם קיים',B:'B · רכיבי PIR',C:'C · רכיבים ו־DNA שחקן',D:'D · מודל מלא'};
const headings=['מודל','MAE','RMSE','±3','±5','10+','הטיה','תחזיות','משחקים','שחקנים'];
const cell=(value,label)=>`<td data-label="${esc(label)}"><bdi>${value}</bdi></td>`;
function scoreTable(scores){
 return `<table class="cf-table cf-scores"><thead><tr>${headings.map(label=>`<th scope="col">${label}</th>`).join('')}</tr></thead>
 <tbody>${Object.entries(scores).map(([key,m])=>`<tr><th scope="row">${variants[key]}</th>${[n(m.mae,2),n(m.rmse,2),pct(m.within3),pct(m.within5),m.misses10,
  sign(m.bias,2),m.n,m.games,m.players].map((value,i)=>cell(value,headings[i+1])).join('')}</tr>`).join('')}</tbody></table>`;
}
function savedScores(rows){
 const sample=rows.filter(r=>savedBeforeGame(r)&&
  Object.keys(variants).every(key=>Number.isFinite(r[key])));
 const n=sample.length;
 if(!n)return null;
 const games=new Set(sample.map(r=>r.gameCode)).size,players=new Set(sample.map(r=>r.id)).size;
 return Object.fromEntries(Object.keys(variants).map(key=>{
  const errors=sample.map(r=>r[key]-r.actual),abs=errors.map(Math.abs);
  return [key,{
   n,games,players,mae:abs.reduce((sum,e)=>sum+e,0)/n,rmse:Math.sqrt(errors.reduce((sum,e)=>sum+e*e,0)/n),
   bias:errors.reduce((sum,e)=>sum+e,0)/n,within3:abs.filter(e=>e<=3).length/n,
   within5:abs.filter(e=>e<=5).length/n,misses10:abs.filter(e=>e>=10).length
  }];
 }));
}
const savedBeforeGame=r=>r.frozen&&Date.parse(r.cutoff)<Date.parse(r.kickoff);
const phaseRows=()=>performance.rows.filter(r=>r.phase===$('[data-phase]').value&&Number.isFinite(r.actual));
const expected=r=>r.phase!=='prospective'||savedBeforeGame(r)?r.D:null;
const gap=r=>Number.isFinite(expected(r))?r.actual-expected(r):null;
const hitTolerance=3;
const verdict=r=>gap(r)===null?'unavailable':Math.abs(gap(r))<=hitTolerance?'hit':'miss';
const verdictLabel={hit:'פגיעה',miss:'פספוס',unavailable:'אין תחזית לבדיקה'};
function drawMetrics(){
 const host=$('[data-metrics]'),phase=$('[data-phase]').value,round=$('[data-round]').value;
 const team=$('[data-history-team]').value,player=$('[data-history-player]').value;
 const benchmarks=phase==='holdout'&&round==='all'&&!team&&!player?performance.paired:null;
 const scores=benchmarks?.D.n?benchmarks:savedScores(historyRows());
 host.innerHTML=scores
  ?`<h3>השוואה על מדגם משותף</h3><p class="cf-muted">${scores.D.n} תחזיות באותם משחקים ושחקנים בכל ארבע הגרסאות. MAE הוא הפער המוחלט הממוצע ב־PIR.</p>${scoreTable(scores)}`
  :'<p class="cf-muted">אין תחזיות שאפשר להשוות בין ארבע הגרסאות בבחירה הזאת.</p>';
}
function historyOptions(){
 const rows=phaseRows(),roundPicker=$('[data-round]');
 const rounds=[...new Set(rows.map(r=>r.round))].sort((a,b)=>b-a);
 const previous=roundPicker.value;
 options(roundPicker,[...rounds.map(round=>[round,'מחזור '+round]),['all','כל המחזורים']]);
 if(previous==='all')roundPicker.value='all';
 roundPicker.disabled=!rounds.length;
 const round=roundPicker.value,roundRows=rows.filter(r=>round==='all'||String(r.round)===round);
 const clubs=[...new Set(roundRows.map(r=>r.team))].sort();
 options($('[data-history-team]'),[['','כל הקבוצות'],...clubs.map(team=>[team,team])]);
 const team=$('[data-history-team]').value;
 const people=[...new Map(roundRows.filter(r=>!team||r.team===team).map(r=>[r.id,r.name])).entries()].sort(([,a],[,b])=>a.localeCompare(b));
 options($('[data-history-player]'),[['','כל השחקנים'],...people]);
}
function historyRows(){
 const round=$('[data-round]').value,team=$('[data-history-team]').value,player=$('[data-history-player]').value;
 return phaseRows().filter(r=>(round==='all'||String(r.round)===round)&&(!team||r.team===team)&&(!player||String(r.id)===player));
}
function drawHistory(){
 const player=$('[data-history-player]').value;
 const filter=$('[data-result]').value,scope=historyRows();
 const hits=scope.filter(r=>verdict(r)==='hit').length;
 const misses=scope.filter(r=>verdict(r)==='miss').length;
 const count=hits+misses;
 const phase=$('[data-phase]').selectedOptions[0].textContent,unscored=scope.length-count;
 const summary=$('[data-summary]');
 summary.innerHTML=count?`<div class="cf-components">
  ${card('תחזיות שנבדקו',count,0)}${card('פגיעות',hits,0)}${card('פספוסים',misses,0)}
 </div><p class="cf-muted">${esc(phase)} · ${pct(hits/count)} פגיעה · עד ±${hitTolerance} PIR</p>`:
  `<p class="cf-muted">${esc(phase)}</p>`;
 if(unscored)summary.insertAdjacentHTML('beforeend',`<p class="cf-muted">${unscored} תוצאות של שחקנים ללא תחזית זמינה לבדיקה.</p>`);
 const rows=scope.filter(r=>filter==='all'||verdict(r)===filter).sort((a,b)=>
  Number(gap(a)===null)-Number(gap(b)===null)||(filter==='hit'?1:-1)*(Math.abs(gap(a))-Math.abs(gap(b)))||b.round-a.round);
 $('[data-more]').hidden=rows.length<=limit;
 const labels=['שחקן','PIR צפוי','PIR בפועל','פער ותוצאה'];
 $('[data-history]').innerHTML=rows.length?`<table class="cf-table cf-history pa-scored-table"><thead><tr>${labels.map(label=>`<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>
  ${rows.slice(0,limit).map(r=>{
   const result=verdict(r),tone=result==='hit'?'cf-positive':result==='miss'?'cf-negative':'cf-muted';
   return `<tr><th scope="row">${window.PlayerAnalysis.identity(r)}<small>מחזור ${esc(r.round)} · מול <bdi>${esc(r.opponent)}</bdi></small></th>
    ${cell(n(expected(r)),labels[1])}${cell(n(r.actual),labels[2])}
    <td data-label="${labels[3]}" class="${tone}"><b>${verdictLabel[result]}</b> ${result==='unavailable'?'':`<bdi>${sign(gap(r),2)}</bdi>`}</td></tr>`;
  }).join('')}
 </tbody></table>${player?rows.filter(r=>verdict(r)!=='unavailable'&&r.line&&r.actualLine).slice(0,limit).map(r=>`<details><summary>מחזור ${r.round} · ${esc(r.opponent)} · רכיבי התחזית</summary>
 <table class="cf-table"><thead><tr><th>רכיב</th><th>בסיס אישי</th><th>מודל חדש</th><th>בפועל</th></tr></thead><tbody>${Object.entries(names).map(([key,label])=>`<tr><th scope="row">${label}</th>${cell(valueFor(key,r.baseLine?.[key]),'בסיס אישי')}${cell(valueFor(key,r.line[key]),'מודל חדש')}${cell(valueFor(key,r.actualLine[key]),'בפועל')}</tr>`).join('')}</tbody></table>
 ${effectDetails(r.factors||[])}${riskDetails(r.risk)}</details>`).join(''):''}`:`<p>${filter!=='all'&&scope.length?'אין תוצאות במסנן הזה.':$('[data-phase]').value==='prospective'?'אין תחזיות שנשמרו לפני המשחק עם תוצאת PIR בבחירה הזאת.':'אין תוצאות בבחירה הזאת.'}</p>`;
}
async function activate(){
 const status=$('[data-state]');
 if(!(view==='forecast'?live:performance))status.textContent='טוען נתוני מודל…';
 try{
  if(view==='forecast'){
   live??=await load('live');
   if(view==='forecast'){playerOptions();drawForecast();}
  }else{
   await getPerformance();
   if(view==='performance'){historyOptions();drawMetrics();drawHistory();}
  }
  status.textContent='';
 }catch{status.textContent='נתוני המודל אינם זמינים כרגע. לחיצה על הלשונית תנסה לטעון שוב.';}
}
section.querySelectorAll('[data-view]').forEach(button=>button.onclick=()=>{
 view=button.dataset.view;
 section.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
 section.querySelectorAll('[data-panel]').forEach(p=>p.hidden=p.dataset.panel!==view);
 void activate();
});
const comparison=document.getElementById('efModelComparison');
comparison?.addEventListener('toggle',async()=>{
 const box=comparison.querySelector('[data-model-comparison]');
 if(!comparison.open||box.dataset.loaded)return;
 box.textContent='טוען השוואת מודלים…';
 try{
  const data=await getPerformance();
  const rows=data.rows.filter(r=>r.phase==='prospective'&&Number.isFinite(r.actual));
  const scores=savedScores(rows);
  box.innerHTML=scores?`<div class="ef-model-metrics">
   <div><span>האלגוריתם הקיים</span><b dir="ltr">${n(scores.A.mae,2)}</b></div>
   <div><span>המודל הניסיוני</span><b dir="ltr">${n(scores.D.mae,2)}</b></div>
  </div><p class="muted">טעות ממוצעת ב־PIR · ${scores.D.n} תחזיות משותפות</p>`:
  '<p>עדיין אין תחזיות משותפות שנבדקו.</p>';
  box.dataset.loaded='true';
 }catch{box.textContent='נתוני ההשוואה אינם זמינים כרגע.';}
});
for(const key of ['phase','round','history-team','history-player','result']){
 $('[data-'+key+']').onchange=()=>{
  if(!performance)return;
  limit=20;
  if(key==='phase'){
   $('[data-round]').value='';
   $('[data-result]').value='all';
  }
  if(key!=='result'){historyOptions();drawMetrics();}
  drawHistory();
 };
}
$('[data-more]').onclick=()=>{limit+=20;drawHistory();};
$('[data-team]').onchange=()=>{playerOptions();drawForecast();};
$('[data-player]').onchange=drawForecast;
$('[data-audit]').ontoggle=()=>{
 const target=$('[data-feature-audit]');
 if(!$('[data-audit]').open||!performance||target.children.length)return;
 target.innerHTML=`<p>${performance.metricsAudited} מדדי DNA. הכיסוי מציג שורות עם ערך זמין במדגם, לכל מדד בנפרד.</p><ul>${performance.features.map(f=>`<li><b>${esc(f.label)}</b> · ${esc(f.source)} · ${f.holdoutCoverage} שורות · ${esc(f.excluded||(f.selected.length?'נבחר: '+f.selected.map(x=>names[x.target]).join(', '):f.eligible.length?'נבדק וסונן':'כיסוי אימות נמוך'))}</li>`).join('')}</ul>`;
};
tab.onclick=()=>{
 document.querySelectorAll('.tabs button,.tab').forEach(el=>el.classList.remove('active'));
 tab.classList.add('active');section.classList.add('active');void activate();
};
const refreshed=()=>{if(tab.classList.contains('active')&&view==='forecast'&&live){playerOptions();drawForecast();}};
window.addEventListener('player-dna-forecast-ready',refreshed);
document.addEventListener('fantasy-live-updated',refreshed);
})();
