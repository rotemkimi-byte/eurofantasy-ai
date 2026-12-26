(()=>{
'use strict';
const C=window.TeamMetricsCore;if(!C||document.getElementById('teamMetrics'))return;
const nav=document.querySelector('.tabs'),main=document.querySelector('main');if(!nav||!main)return;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=v=>C.num(v)===null?'—':Number(v).toFixed(1),integer=v=>C.num(v)===null?'—':String(Math.round(v)),signed=v=>C.num(v)===null?'—':(v>0?'+':'')+fmt(v);
const date=d=>new Date(d).toLocaleDateString('he-IL',{day:'numeric',month:'numeric',timeZone:'Asia/Jerusalem'});
const button=document.createElement('button');button.type='button';button.dataset.tab='teamMetrics';button.textContent='מדד קבוצות';nav.insertBefore(button,nav.querySelector('[data-tab="data"]'));
const section=document.createElement('section');section.id='teamMetrics';section.className='tab';
section.innerHTML=`<header class="tm-heading">
 <div><h3>מדד קבוצות</h3><p id="tmStatus" role="status" aria-live="polite">טוען נתוני קבוצות…</p></div>
 <button type="button" id="tmReload" class="secondary"><span aria-hidden="true">↻</span> רענן</button>
</header>
<div id="tmLeagueView">
 <h4 id="tmLeagueTitle">טבלת הליגה</h4><div id="tmLeagueTabs" class="tm-tabs" role="group" aria-label="נתונים בטבלת הליגה"></div><div id="tmStandings"></div><p id="tmRankNote" class="muted"></p>
</div>
<div id="tmDetail" hidden><button type="button" id="tmBack" data-control="back">→ חזרה לטבלת הליגה</button><div id="tmSummary" aria-live="polite"></div><div class="tm-controls"><label>קבוצה<select id="tmTeam"></select></label><label>משחק לבדיקה · מהחדש לישן<select id="tmGame"></select></label></div><div class="tm-chart-card"><div class="tm-section-heading"><h4>העונה במשחקים</h4><label id="tmRangeLabel">טווח<select id="tmRange"><option value="all">כל העונה</option><option value="5">5 אחרונים</option><option value="home">משחקי בית</option><option value="away">משחקי חוץ</option></select></label></div><div class="tm-chart-tabs tm-tabs" role="group" aria-label="נתוני הקבוצה"><button type="button" data-tm-metric="points" aria-pressed="true">זכות וחובה</button><button type="button" data-tm-metric="for" aria-pressed="false">נקודות זכות</button><button type="button" data-tm-metric="against" aria-pressed="false">נקודות חובה</button><button type="button" data-tm-metric="streak" aria-pressed="false">רצף</button><button type="button" data-tm-metric="recent" aria-pressed="false">5 אחרונים</button><button type="button" data-tm-metric="difference" aria-pressed="false">הפרש נקודות</button><button type="button" data-tm-metric="pir" aria-pressed="false">PIR מול היריבה</button></div><div id="tmChart"></div><p class="tm-note" id="tmChartNote">משמאל לימין לפי סדר המשחקים · לחץ על משחק בגרף לפירוט</p><div id="tmGameInsight" aria-live="polite"></div></div><details class="tm-comparison"><summary>נתוני המשחק המלאים · קליעות, ריבאונדים ו־PIR</summary><div id="tmComparison"></div></details><details class="tm-history"><summary>כל משחקי הקבוצה · נקודות ו־PIR מול היריבה</summary><div id="tmHistory"></div></details></div><details class="tm-method"><summary>מקור הנתונים והסבר</summary><p>עונת 2026/27 בלבד. נקודות זכות וחובה כוללות הארכות. מיקום ומאזן הם לכל העונה, גם כשמסננים את הגרף. PIR קבוצתי נלקח משורת הסיכום הרשמית בדוח המשחק; נתון חסר נשאר חסר ואינו מוצג כאפס.</p><p><a href="https://www.euroleaguebasketball.net/euroleague/standings/" target="_blank" rel="noopener">טבלת היורוליג</a> · <a href="https://mediagamecenter.euroleague.net/" target="_blank" rel="noopener">מקור נתוני המשחק</a></p></details>`;
main.appendChild(section);const $=id=>document.getElementById(id);let data=null,report=null,loading=null,loadedAt=0,metric='points',leagueMetric='recent';
const leagueMetrics={record:'מאזן',for:'נקודות זכות',against:'נקודות חובה',streak:'רצף',recent:'5 אחרונים',difference:'הפרש'};
function table(headers,rows,wide=false){return `<div class="tm-table-wrap"><table class="tm-table${wide?' tm-wide':''}"><thead><tr>${headers.map(h=>`<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;}
function teams(){const old=$('tmTeam').value;$('tmTeam').innerHTML=report.teams.map(t=>`<option value="${esc(t.team)}">${t.rank}. ${esc(t.team)}</option>`).join('');if(report.teams.some(t=>t.team===old))$('tmTeam').value=old;games(true);league();}
function selected(){return report?.teams.find(t=>t.team===$('tmTeam').value);}
function games(preserve=false){
 const t=selected(),old=preserve?$('tmGame').value:'';if(!t){$('tmSummary').innerHTML='';$('tmComparison').innerHTML='';return;}
 $('tmGame').innerHTML=t.games.map(g=>`<option value="${g.code}">${date(g.date)} · ${g.round?'מחזור '+esc(g.round)+' · ':''}${g.home?'בית':'חוץ'} מול ${esc(g.opponent)}</option>`).join('');if(t.games.some(g=>String(g.code)===old))$('tmGame').value=old;
 const s=t.summary;
 $('tmSummary').innerHTML=`<div class="tm-team-head"><div><small>עונת 2026/27 · מקום ${t.rank}</small><h4 tabindex="-1" id="tmTeamTitle">${esc(t.team)}</h4></div><span class="tm-record" dir="ltr">${t.wins} W − ${t.losses} L</span></div><div class="tm-kpis"><div><small>מאזן נקודות</small><b class="${t.difference>=0?'tm-positive':'tm-negative'}" dir="ltr">${signed(t.difference)}</b><small>הפרש מצטבר</small></div><div><small>נקודות זכות</small><b>${integer(s.for)}</b><small>${fmt(s.games?s.for/s.games:null)} למשחק</small></div><div><small>נקודות חובה</small><b>${integer(s.against)}</b><small>${fmt(s.games?s.against/s.games:null)} למשחק</small></div><div><small>ניצחונות</small><b>${t.played?Math.round(t.wins/t.played*100):0}%</b><small>${t.wins} מתוך ${t.played} משחקים</small></div></div>`;
 $('tmHistory').innerHTML=table(['משחק','נקודות','PIR קבוצה','PIR יריבה','פער PIR'],t.games.map(g=>[`<button type="button" class="tm-link" data-tm-game="${g.code}">${esc(g.opponent)}</button><small>${date(g.date)} · ${g.home?'בית':'חוץ'}</small>`,`<bdi>${integer(g.points)}–${integer(g.against)}</bdi>`,fmt(g.pir),fmt(g.opponentPir),signed(g.pir!==null&&g.opponentPir!==null?g.pir-g.opponentPir:null)]),true);
 chart();compare();
}
function league(){
 $('tmRankNote').textContent=report.official?'המיקום נלקח מהטבלה הרשמית של היורוליג. נקודות זכות וחובה כאן כוללות הארכות.':'דירוג מחושב מתוצאות העונה: ניצחונות, פחות משחקים, הפרש נקודות ונקודות זכות. כשאין טבלה רשמית זמינה ייתכנו פערים בשוברי שוויון.';
 if(!$('tmLeagueTabs').children.length){
  $('tmLeagueTabs').innerHTML=Object.entries(leagueMetrics).map(([key,label])=>`<button type="button" data-tm-league="${key}" aria-pressed="${key===leagueMetric}">${label}</button>`).join('');
 }
 const showForm=leagueMetric==='recent';
 const record=t=>`<bdi dir="ltr">${t.wins}–${t.losses}</bdi>`;
 const column={
  record,
  for:t=>`<b>${integer(t.for)}</b><small>${fmt(t.for/t.played)} למשחק</small>`,
  against:t=>`<b>${integer(t.against)}</b><small>${fmt(t.against/t.played)} למשחק</small>`,
  streak:t=>streak(t.games),
  recent:t=>`<div class="tm-form" dir="ltr">${t.games.slice(0,5).reverse().map(g=>resultBadge(g,true)).join('')||'—'}</div>`,
  difference:t=>`<bdi class="${t.difference>=0?'tm-positive':'tm-negative'}">${signed(t.difference)}</bdi>`
 }[leagueMetric];
 const rows=report.teams.map(t=>`
  <tr data-tm-team="${esc(t.team)}"${t.rank===7||t.rank===11?` data-tm-cutoff="${t.rank===7?'playoff':'playin'}"`: ''}>
   <td><span class="tm-rank" data-zone="${t.rank<=6?'playoff':t.rank<=10?'playin':'regular'}">${t.rank}</span></td>
   <th scope="row"><button type="button" class="tm-club" data-tm-team="${esc(t.team)}">${window.ChartGameCard.crest(t.team)}<bdi>${esc(t.team)}</bdi></button></th>
   ${showForm?`<td class="tm-league-value tm-league-record">${record(t)}</td>`:''}
   <td class="tm-league-value">${column(t)}</td>
   ${showForm?'':'<td class="tm-league-arrow" dir="ltr" aria-hidden="true">‹</td>'}
  </tr>`).join('');
 $('tmStandings').innerHTML=`
  <table class="tm-table tm-league-table${showForm?' tm-with-form':''}" aria-labelledby="tmLeagueTitle">
   <thead><tr><th scope="col">#</th><th scope="col">קבוצה</th>${showForm?'<th scope="col" class="tm-league-record">מאזן</th>':''}<th scope="col">${leagueMetrics[leagueMetric]}</th>${showForm?'':'<th aria-hidden="true"></th>'}</tr></thead>
   <tbody>${rows}</tbody>
  </table>`;
}
const won=g=>g.points>g.against;
function resultBadge(g,useEnglish=false){
 const win=won(g),label=`${win?'ניצחון':'הפסד'} מול ${g.opponent}`;
 return `<span class="${win?'tm-w':'tm-l'}" title="${esc(label)}" aria-label="${esc(label)}">${useEnglish?(win?'W':'L'):(win?'נ׳':'ה׳')}</span>`;
}
function streak(games){
 if(!games.length)return '—';
 const win=won(games[0]),end=games.findIndex(g=>won(g)!==win),count=end<0?games.length:end;
 return `<span class="${win?'tm-w':'tm-l'}">${count} ${win?'ניצחונות':'הפסדים'}</span>`;
}

function compare(){
 const t=selected(),g=t?.games.find(g=>String(g.code)===$('tmGame').value);if(!g){$('tmComparison').innerHTML='<p class="notice">אין משחקים שהסתיימו לקבוצה זו.</p>';return;}
 insight(t,g);
 const s=g.stats||{},o=g.opponentStats||{},pair=(made,attempts,stats)=>C.num(stats[made])!==null&&C.num(stats[attempts])!==null?`${integer(stats[made])} / ${integer(stats[attempts])}`:'—';
 const total=s=>C.add(s.fieldGoalsMade2,s.fieldGoalsMade3),attempts=s=>C.add(s.fieldGoalsAttempted2,s.fieldGoalsAttempted3);
 const field=s=>total(s)!==null&&attempts(s)!==null?`${integer(total(s))} / ${integer(attempts(s))}`:'—';
 $('tmComparison').innerHTML=`<h4>השוואת המשחק שנבחר</h4><p class="tm-note">${date(g.date)}${g.round?' · מחזור '+esc(g.round):''} · ${g.home?'משחק בית':'משחק חוץ'} · ניצחון ל־${esc(g.points>g.against?t.team:g.opponent)}</p>`+table(['מדד',t.team,g.opponent],[['נקודות במשחק',integer(g.points),integer(g.against)],['PIR קבוצתי',`<b>${fmt(g.pir)}</b>`,`<b>${fmt(g.opponentPir)}</b>`],['סלים מהשדה / ניסיונות',field(s),field(o)],['לשתיים · קליעות / ניסיונות',pair('fieldGoalsMade2','fieldGoalsAttempted2',s),pair('fieldGoalsMade2','fieldGoalsAttempted2',o)],['לשלוש · קליעות / ניסיונות',pair('fieldGoalsMade3','fieldGoalsAttempted3',s),pair('fieldGoalsMade3','fieldGoalsAttempted3',o)],['עונשין · קליעות / ניסיונות',pair('freeThrowsMade','freeThrowsAttempted',s),pair('freeThrowsMade','freeThrowsAttempted',o)],...['totalRebounds','assistances','turnovers','steals','blocksFavour'].map((k,i)=>[['ריבאונדים','אסיסטים','איבודים','חטיפות','חסימות'][i],integer(s[k]),integer(o[k])])])+`<p class="tm-gap">פער PIR לטובת ${esc(t.team)}: <b dir="ltr">${signed(g.pir!==null&&g.opponentPir!==null?g.pir-g.opponentPir:null)}</b></p><p class="tm-note"><a href="https://api-live.euroleague.net/v2/competitions/E/seasons/E2026/games/${g.code}/stats" target="_blank" rel="noopener">דוח המשחק הרשמי</a>${g.pir===null||g.opponentPir===null?' · אין דוח PIR מלא למשחק הזה.':''}</p>`;
}
function insight(t,g){
 const difference=g.points-g.against;
 const extra=metric==='difference'?['הפרש נקודות',signed(difference)]:
  metric==='against'?['נקודות חובה',integer(g.against)]:['נקודות זכות',integer(g.points)];
 const values=[['תוצאה',g.points+'–'+g.against],['PIR קבוצה',fmt(g.pir)],['PIR יריבה',fmt(g.opponentPir)]];
 if(metric!=='pir')values.push(extra);
 $('tmGameInsight').innerHTML=window.ChartGameCard.render({
  game:g,heading:t.team+' · '+(difference>0?'ניצחון':'הפסד'),values
 });
}
function chart(centerGame=false){
 const t=selected();if(!t)return;
 const results=metric==='recent'||metric==='streak';
 $('tmRangeLabel').hidden=results;
 $('tmChartNote').hidden=results;
 if(results){
  const list=metric==='recent'?t.games.slice(0,5):t.games;
  $('tmChart').innerHTML=`${metric==='streak'?'<p class="tm-current-streak">רצף נוכחי '+streak(t.games)+'</p>':''}<div class="tm-results">${list.map(g=>`<button type="button" data-tm-game="${g.code}" aria-pressed="${String(g.code)===$('tmGame').value}">${resultBadge(g)}<span>${esc(g.opponent)}<small>${date(g.date)} · ${g.home?'בית':'חוץ'}</small></span><bdi>${g.points}–${g.against}</bdi></button>`).join('')||'<p>אין משחקים שהסתיימו לקבוצה זו.</p>'}</div>`;
  return;
 }
 let list=[...t.games].reverse();const range=$('tmRange').value;
 if(range==='5')list=list.slice(-5);else if(range==='home'||range==='away')list=list.filter(g=>g.home===(range==='home'));
 if(!list.length){$('tmGameInsight').innerHTML='';$('tmChart').innerHTML='<p class="notice">אין משחקים שהסתיימו בטווח הזה.</p>';return;}
 // Keep the game inspector in the same range as the chart.
 if(!centerGame||!list.some(g=>String(g.code)===$('tmGame').value))$('tmGame').value=String(list.at(-1).code);
 const difference=metric==='difference',pir=metric==='pir';
 const single=metric==='for'||metric==='against',against=metric==='against';
 const own=g=>difference?g.points-g.against:pir?g.pir:against?g.against:g.points;
 const opp=g=>single?null:pir?g.opponentPir:g.against;
 const values=list.flatMap(g=>difference?[own(g)]:[own(g),opp(g)]).filter(v=>v!==null);
 if(!values.length){$('tmChart').innerHTML='<p class="notice">אין נתוני PIR זמינים למשחקים בטווח הזה. אפשר לעבור לגרף הנקודות.</p>';return;}
 const width=Math.max(620,list.length*76),height=285,left=48,right=28,top=28,bottom=64;
 let low=difference?Math.min(0,...values):Math.floor((Math.min(...values)-10)/10)*10,high=Math.max(...values);
 if(difference){const bound=Math.max(10,Math.ceil(Math.max(...values.map(Math.abs))/10)*10);low=-bound;high=bound;}else high=Math.ceil((high+10)/10)*10;
 if(high===low)high=low+10;
 const plotHeight=height-top-bottom,x=i=>left+(i+.5)*(width-left-right)/list.length,y=v=>top+(high-v)/(high-low)*plotHeight;
 let grid='';for(let i=0;i<=4;i++){const value=low+(high-low)*i/4,yy=y(value);grid+=`<line x1="${left}" x2="${width-right}" y1="${yy}" y2="${yy}" class="tm-grid"/><text x="${left-9}" y="${yy+4}" text-anchor="end" class="tm-axis">${Math.round(value)}</text>`;}
 if(difference)grid+=`<line x1="${left}" x2="${width-right}" y1="${y(0)}" y2="${y(0)}" class="tm-zero"/>`;
 const path=fn=>{let connected=false;return list.map((g,i)=>{const v=fn(g);if(v===null){connected=false;return '';}const out=`${connected?'L':'M'}${x(i)},${y(v)}`;connected=true;return out;}).join(' ');};
 let marks='';
 if(!difference)marks=`<path d="${path(own)}" class="tm-series tm-own"/><path d="${path(opp)}" class="tm-series tm-opponent"/>`;
 marks+=list.map((g,i)=>{const a=own(g),b=opp(g),active=String(g.code)===$('tmGame').value,delta=g.points-g.against;
 const label=`${g.round?'מחזור '+g.round+' · ':''}${g.opponent} · ${g.home?'בית':'חוץ'} · ${g.points} מול ${g.against}${pir?' · PIR '+fmt(g.pir)+' מול '+fmt(g.opponentPir):''}`;
 let shape='';if(difference){const yy=y(a),zero=y(0);shape=`<rect x="${x(i)-16}" y="${Math.min(yy,zero)}" width="32" height="${Math.max(2,Math.abs(yy-zero))}" rx="4" class="${a>=0?'tm-bar-positive':'tm-bar-negative'}"/><text x="${x(i)}" y="${a>=0?yy-9:yy+19}" text-anchor="middle" class="tm-value">${a>0?'+':''}${a}</text>`;}else{
 shape=(a===null?'':`<circle cx="${x(i)}" cy="${y(a)}" r="5" class="tm-dot-own"/><text x="${x(i)}" y="${y(a)-12}" text-anchor="middle" class="tm-value">${a}</text>`)+(b===null?'':`<circle cx="${x(i)}" cy="${y(b)}" r="5" class="tm-dot-opponent"/><text x="${x(i)}" y="${y(b)+(a!==null&&Math.abs(y(a)-y(b))<26?24:20)}" text-anchor="middle" class="tm-value tm-opponent-value">${b}</text>`);
 }
 return `<g role="button" tabindex="0" aria-pressed="${active}" aria-label="${esc(label)}" data-tm-game="${g.code}"><title>${esc(label)}</title><rect x="${x(i)-30}" y="${top-15}" width="60" height="${plotHeight+66}" rx="8" class="tm-hit${active?' tm-selected':''}"/>${shape}<text x="${x(i)}" y="${height-40}" text-anchor="middle" class="tm-axis">${g.round?'מח׳ '+esc(g.round):date(g.date)}</text><text x="${x(i)}" y="${height-22}" text-anchor="middle" class="tm-result-label ${delta>0?'tm-text-win':'tm-text-loss'}">${delta>0?'ניצחון':'הפסד'} · ${g.home?'בית':'חוץ'}</text><text x="${x(i)}" y="${height-6}" text-anchor="middle" class="tm-axis">${date(g.date)}</text></g>`;
 }).join('');
 $('tmChart').innerHTML=`<div class="tm-legend">${difference?'<span><i class="tm-key-positive"></i>הפרש חיובי</span><span><i class="tm-key-negative"></i>הפרש שלילי</span>':`<span><i class="tm-key-own"></i>${pir?'PIR קבוצה':against?'נקודות חובה':'נקודות זכות'}</span>${single?'':`<span><i class="tm-key-opponent"></i>${pir?'PIR יריבה':'נקודות חובה'}</span>`}`}<small>${list.length} משחקים</small></div><div class="tm-chart-scroll" dir="rtl"><svg dir="ltr" viewBox="0 0 ${width} ${height}" style="min-width:${width}px" role="group" aria-label="${difference?'הפרש נקודות':pir?'PIR קבוצה ויריבה':single?leagueMetrics[metric]:'נקודות זכות וחובה'} של ${esc(t.team)} לפי משחקים">${grid}${marks}</svg></div>`;
 if(centerGame){
  const scroll=$('tmChart').querySelector('.tm-chart-scroll'),point=scroll.querySelector('.tm-selected');
  if(point){
   const box=point.getBoundingClientRect(),outer=scroll.getBoundingClientRect();
   scroll.scrollLeft+=box.left+box.width/2-(outer.left+outer.width/2);
  }
 }
}

async function load(force=false){
 if(loading)return loading;$('tmReload').disabled=true;$('tmStatus').textContent='טוען טבלה, תוצאות ו־PIR קבוצתי…';
 loading=(async()=>{try{const next=await (window.loadGameData?window.loadGameData('official-offense.json',force):(async()=>{const r=await fetch('./data/official-offense.json?t='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('No team data');const next=await r.json();return next;})());if(next.season!=='E2026'||next.teamMetricsVersion!==1||!Array.isArray(next.teamResults))throw Error('Awaiting team data');const built=C.build(next);if(!built.teams.length)throw Error('No completed games');data=next;report=built;loadedAt=Date.now();teams();$('tmStatus').textContent=`עונת 2026/27 · ${report.teams.length} קבוצות · ${report.games} משחקים\nעודכן ${new Date(data.updated_at).toLocaleString('he-IL',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Jerusalem'})}`;}catch(error){$('tmStatus').textContent=data?'הרענון נכשל; מוצגים הנתונים הקודמים.':'נתוני הקבוצות עדיין לא זמינים. נסה לרענן לאחר הסנכרון.';}finally{$('tmReload').disabled=false;loading=null;}})();return loading;
}
button.onclick=()=>{document.querySelectorAll('.tabs button,.tab').forEach(el=>el.classList.remove('active'));button.classList.add('active');section.classList.add('active');if(!data||Date.now()-loadedAt>60000)void load();};
$('tmTeam').onchange=()=>games();$('tmGame').onchange=()=>{chart(true);compare();};$('tmRange').onchange=()=>{chart();compare();};$('tmBack').onclick=()=>{$('tmDetail').hidden=true;$('tmLeagueView').hidden=false;[...$('tmStandings').querySelectorAll('button')].find(b=>b.dataset.tmTeam===$('tmTeam').value)?.focus();};$('tmReload').onclick=()=>void load(true);
section.onclick=e=>{
 const tab=e.target.closest('[data-tm-league]');
 if(tab){
  leagueMetric=tab.dataset.tmLeague;
  $('tmLeagueTabs').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===tab)));
  league();
  return;
 }
 const t=e.target.closest('[data-tm-team]'),g=e.target.closest('[data-tm-game]'),m=e.target.closest('[data-tm-metric]');if(t){$('tmTeam').value=t.dataset.tmTeam;$('tmLeagueView').hidden=true;$('tmDetail').hidden=false;games();$('tmBack').focus();}if(g){$('tmGame').value=g.dataset.tmGame;chart(true);compare();if(g.matches('button')&&g.closest('.tm-results'))$('tmChart').querySelector(`button[data-tm-game="${g.dataset.tmGame}"]`)?.focus({preventScroll:true});}if(m){metric=m.dataset.tmMetric;section.querySelectorAll('[data-tm-metric]').forEach(b=>b.setAttribute('aria-pressed',String(b===m)));chart();compare();}};
section.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('g[data-tm-game]')){e.preventDefault();$('tmGame').value=e.target.dataset.tmGame;chart(true);compare();section.querySelector(`g[data-tm-game="${$('tmGame').value}"]`)?.focus({preventScroll:true});}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&section.classList.contains('active')&&Date.now()-loadedAt>60000)void load();});window.TeamMetricsUI={load};
})();
