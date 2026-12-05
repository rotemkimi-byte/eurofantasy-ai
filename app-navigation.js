/* Navigation adapts the existing tabs; their handlers and data loaders remain authoritative. */
(()=>{
'use strict';
const original=document.querySelector('nav.tabs'),main=document.querySelector('main');
if(!original||!main||document.getElementById('efNavigation'))return;
const groups=[
 {id:'home',title:'בית',description:'הסגל שלך, סנכרון וכל הכלים',tabs:['team'],icon:'M3 11 12 3l9 8M5 10v11h5v-7h4v7h5V10'},
 {id:'players',title:'שחקנים',description:'שוק שחקנים, ביצועים ומדדים',tabs:['market','playerRisk','playerDna','playerMatchups','pirGraph','playerBoxScore','usage','playerFreeThrows','playerNegative','playerShots','playerPlusMinus','playerLineups','defense','injuries'],icon:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-3a8 8 0 0 1 16 0v3'},
 {id:'clubs',title:'קבוצות',description:'סגלים, תוצאות ומאצ׳אפים',tabs:['clubMarket','teamDna','teamMetrics','teamFreeThrows','matchups','pirWeakness'],icon:'M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0M6 21v-3a6 6 0 0 1 12 0v3M3 8v6m18-6v6M2 21v-3m20 3v-3'},
 {id:'model',title:'אלגוריתם',description:'תחזיות, משקלים ובדיקה מול תוצאות',tabs:['algorithmForecast','learning','algorithm','data'],icon:'M12 4 3 20h18L12 4M12 4v10M3 20l9-6 9 6'},
 {id:'fantasy',title:'פנטזי',description:'בניית סגל, מציאות וקפטנים',tabs:['watchlist','popularity','negativeSurprises','pirCurve','absencePicks','optimizer','superSquad','bargains','captain','coach'],icon:'M7 3h10v7a5 5 0 0 1-10 0V3M7 5H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4M12 15v6m-5 0h10'}
];
const icon=g=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${g.icon}"/></svg>`;
const categoryIcons={
 players:'M4 4h16v16H4zM12 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4m-4 5c0-4 8-4 8 0',
 clubs:'M5 22V3m0 1c5-4 9 4 14 0v10c-5 4-9-4-14 0',
 model:'M4 6h4v4H4zm12 8h4v4h-4zm-6-9h4v4h-4zM6 10v6h10M12 9v4h6v1',
 fantasy:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM5.6 5.6l12.8 12.8M5.6 18.4 18.4 5.6M11 3a7 7 0 0 1 10 10M3 11a7 7 0 0 1 10 10'
};
const toolPaths={team:'M8 3l4 2 4-2 6 5-4 4-2-2v12H8V10l-2 2-4-4 6-5',data:'M4 20V12h3v8M11 20V7h3v13M18 20V3h3v17',market:'M12 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0M3 18v-2a6 6 0 0 1 9-5m1 2h4l5 5-4 4-5-5zm3 3h.1',pirGraph:'M3 18l6-7 5 3 7-10M3 21h18',usage:'M3 19a10 10 0 1 1 18 0M12 13l5-6M6 14h1m10 0h1M12 5v2',defense:'M12 3l8 3v7c0 5-8 9-8 9s-8-4-8-9V6l8-3',injuries:'M8 3l13 13-5 5L3 8zM16 3 3 16l5 5L21 8z',playerMatchups:'M3 3l18 18M3 7V3h4M21 3 3 21m14-18h4v4',clubMarket:'M12 3 2 8l10 5 10-5-10-5M2 13l10 5 10-5M2 18l10 5 10-5',teamMetrics:'M4 20V12h3v8M11 20V7h3v13M18 20V3h3v17',pirWeakness:'M20 12a8 8 0 1 1-8-8M16 12a4 4 0 1 1-4-4M12 12 22 2m-5 0h5v5'};
Object.assign(toolPaths,{
 playerShots:'M3 4h18v16H3zM8 4v6h8V4M6 4v3a6 6 0 0 0 12 0V4M7 15h.1m5-2h.1m5 4h.1',
 playerLineups:'M3 4h18v16H3zM12 4v16M7 8h.1m0 8h.1m10-8h.1m0 8h.1m-5-4h.1',
 playerDna:'M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6m-5 7a5 5 0 0 1 10 0M4 8V4h4m8 0h4v4m0 8v4h-4m-8 0H4v-4',
 teamDna:'M7 3c0 8 10 10 10 18M17 3c0 8-10 10-10 18M8 6h8m-8 12h8',
 teamFreeThrows:'M4 3h16v4H4zM7 7l2 9h6l2-9m-7 12h4',
 algorithm:'M4 6h16M4 12h16M4 18h16M9 4v4m6 2v4m-5 2v4',
 learning:'M6 3h8l4 4v14H6zM14 3v5h4m-9 6 2 2 4-4',
 matchups:'M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4',
 popularity:'M4 19V9m5 10v-5m5 5V5m5 14v-8',
 negativeSurprises:'M3 5l6 5 4-2 7 8m-5 0h5v-5',
 absencePicks:'M10 4h4v5h5v4h-5v5h-4v-5H5V9h5zM17 19h5m-2-2 2 2-2 2',
 optimizer:'M3 5h18v14H3zM8 5v14m8-14v14M3 12h18',
 superSquad:'M12 3l2.5 5.5 6 .7-4.4 4 1.2 5.8-5.3-3-5.3 3 1.2-5.8-4.4-4 6-.7z',
 bargains:'M3 5h8l9 9-6 6-9-9zM8 8h.1',
 captain:'M20 6v9l-8 5-8-5V6l8-3zM15 9h-5v5h5',
 coach:'M5 4h14v17H5zM9 4V2h6v2M8 8l4 4m0-4-4 4m6 5h2',
 watchlist:'M6 3h12v18l-6-4-6 4z',
 playerRisk:'M12 3l8 3v7c0 5-8 9-8 9s-8-4-8-9V6l8-3m0 4v5m0 3v.5',
 playerBoxScore:'M4 5h16v14H4zM4 10h16M10 10v9m5-9v9',
 playerFreeThrows:'M8 3h8v5H8zM12 8v4m-5 0h10m-9 0 2 8m6-8-2 8m-5-4h6',
 playerNegative:'M12 3 2 20h20L12 3zm0 6v4m0 3v.5',
 playerPlusMinus:'M3 8h8M7 4v8m6 5h8',
 pirCurve:'M3 17c4 0 4-10 9-10s5 9 9 9M3 21h18'
});
const toolIcon=(b,g)=>icon({icon:toolPaths[b.dataset.tab]||g.icon});
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const buttons=()=>Array.from(original.querySelectorAll('button[data-tab]'));
const forecastTab=document.createElement('button');
forecastTab.type='button';forecastTab.dataset.tab='algorithmForecast';forecastTab.textContent='תחזית למשחק הבא';
const forecastSection=document.createElement('section');
forecastSection.id='algorithmForecast';forecastSection.className='tab';
forecastSection.innerHTML=`<div class="card ef-model-shell">
 <label class="ef-model-player">שחקן<select data-forecast-player></select></label>
 <div data-algorithm-player aria-live="polite"></div>
 <details class="ef-model-detail"><summary>כל שקלולי התחזית</summary><div data-algorithm-factors></div></details>
 <div class="ef-model-detail">
  <button type="button" class="secondary" data-ef-tool="algorithm" data-ef-edit-weights>עריכת משקלים</button>
  <button type="button" class="secondary" data-ef-tool="algorithm" data-ef-tool-impact>השפעת הכלים במחזור</button>
 </div>
</div>`;
original.append(forecastTab);
main.append(forecastSection);
const forecastPicker=forecastSection.querySelector('[data-forecast-player]');
const forecastKey=p=>String(p.fantasy_id??p.name);
const modelNumber=n=>Number.isFinite(n)?n.toFixed(1):'—';
function drawAlgorithmForecast(){
 const roster=players.filter(p=>['G','F','C'].includes(p.pos)).sort((a,b)=>
  Number(!a.opponent||a.status==='out')-Number(!b.opponent||b.status==='out')||b.price-a.price||a.name.localeCompare(b.name));
 const previous=forecastPicker.value;
 const p=roster.find(candidate=>forecastKey(candidate)===previous)||roster[0];
 forecastPicker.replaceChildren(...roster.map(player=>new Option(player.name,forecastKey(player))));
 if(p)forecastPicker.value=forecastKey(p);
 forecastPicker.disabled=!p;
 const box=forecastSection.querySelector('[data-algorithm-player]');
 const factors=forecastSection.querySelector('[data-algorithm-factors]');
 const x=p&&window.__weightedForecastReady?model(p):null;
 if(!x){
  box.textContent=p?'טוען תחזית…':'אין שחקנים זמינים לתחזית.';
  factors.replaceChildren();
  return;
 }
 const opponent=window.PersonalForecast?.team(x.match?.opponent||p.opponent);
 const home=x.match?.home??p.home;
 const match=opponent?'מול <bdi>'+esc(opponent)+'</bdi>'+(home==null?'':home?' · בית':' · חוץ'):'יריבה טרם נקבעה';
 box.innerHTML=`<article class="ef-model-card">${window.PlayerAnalysis.profile(p,{meta:match})}
  <div class="ef-model-metrics"><div><span>PIR צפוי</span><b dir="ltr">${modelNumber(x.expected)}</b></div>
   <div><span>דקות צפויות</span><b dir="ltr">${modelNumber(x.minutes)}</b></div></div>
 </article>`;
 const C=window.WeightedForecast,frozen=x.weightedForecast,weights=x.matchupWeights;
 const impacts=frozen&&C.valid(weights)?C.definitions.map((item,i)=>({
  label:item.label,weight:weights[item.id],value:C.toolSignal(frozen,i)===null?null:x.expected-C.project(frozen,weights,i)
 })):null;
 factors.innerHTML=impacts?`<p>בסיס אישי <bdi>${modelNumber(frozen.base)} PIR</bdi></p>
  <ul class="ef-model-factors">${impacts.map(({label,weight,value})=>`<li>${esc(label)} <span>
   <bdi>${weight}%</bdi> · ${weight===0?'משקל אפס':value===null?'אין מדגם מתאים':`<bdi>${value>0?'+':''}${value.toFixed(3)} PIR</bdi>`}</span></li>`).join('')}</ul>`:
  '<p>שקלולי הכלים יופיעו כשהנתונים ייטענו.</p>';
}
forecastTab.onclick=()=>{
 document.querySelectorAll('.tabs button,.tab').forEach(element=>element.classList.remove('active'));
 forecastTab.classList.add('active');
 forecastSection.classList.add('active');
 drawAlgorithmForecast();
};
forecastPicker.onchange=drawAlgorithmForecast;
const refreshDashboard=()=>{if(forecastSection.classList.contains('active'))drawAlgorithmForecast();};
document.addEventListener('fantasy-live-updated',refreshDashboard);
window.addEventListener('player-dna-forecast-ready',()=>queueMicrotask(refreshDashboard));

const groupFor=id=>groups.find(g=>g.tabs.includes(id))||groups[0];
const performanceTabs=['pirGraph','playerBoxScore','usage','playerFreeThrows','playerNegative','playerPlusMinus','defense'];
const playerSections=[
 ['בחירה והשוואה',['market','playerRisk','playerMatchups','injuries']],
 ['ביצועים בפועל',performanceTabs],
 ['סגנון משחק',['playerDna','playerShots','playerLineups']]
];
let group='home',landing=true,filter='';
let currentTool=null;
const savedViews=new Map();
let entry=history.state?.efRoute;
let pendingScroll=null;
let scrollFrame=0;
const home=document.createElement('section');home.id='efHome';home.className='tab';
home.innerHTML='<div class="ef-intro"><p class="ef-kicker">EUROFANTASY AI</p><h2 tabindex="-1" id="efPageTitle">כל הכלים שלך</h2><p id="efPageDescription">כל הלשוניות, במקום מסודר אחד</p></div><article id="efRosterTools" class="ef-tool-card" aria-labelledby="efRosterTitle" hidden></article><label class="ef-search"><input id="efToolSearch" type="search" placeholder="מצא כלי" aria-label="מצא כלי" autocomplete="off"></label><div id="efToolGroups"></div><p id="efNoTools" hidden role="status">לא נמצאו כלים מתאימים. נסה חיפוש אחר.</p>';
original.after(home);
const toolbar=document.createElement('div');toolbar.id='efToolbar';toolbar.innerHTML='<button type="button" id="efBack" class="secondary" hidden><span aria-hidden="true">→</span> חזרה</button><button type="button" id="efAllTools" class="secondary">כל הכלים</button><span id="efToolCategoryLabel" hidden></span><h2 id="efCurrentSection"></h2><button type="button" id="efCategory" class="secondary">כלי האזור</button>';
original.before(toolbar);
const backButton=toolbar.querySelector('#efBack');
const search=home.querySelector('#efToolSearch');
const subnav=document.createElement('nav');subnav.id='efSectionNavigation';subnav.setAttribute('aria-label','כלים באזור הנבחר');toolbar.after(subnav);
const toolNav=document.createElement('div');
toolNav.id='efToolNav';
toolbar.before(toolNav);
toolNav.append(toolbar,subnav);
const toolCategoryLabel=toolbar.querySelector('#efToolCategoryLabel');
const bottom=document.createElement('nav');bottom.id='efNavigation';bottom.setAttribute('aria-label','ניווט ראשי');bottom.innerHTML=groups.map(g=>`<button type="button" data-ef-group="${g.id}">${icon(g)}<span>${g.title}</span></button>`).join('');document.body.appendChild(bottom);
// Keep the dock outside the scrolling content on touch-sized screens.
const pageScroll=document.createElement('div');
pageScroll.id='efPageScroll';
const pageParts=[...document.querySelectorAll('body > header, body > main, body > footer')];
document.body.insertBefore(pageScroll,pageParts[0]);
pageScroll.append(...pageParts);
const mobileLayout=matchMedia('(max-width:760px)');
history.scrollRestoration='manual';
const scrollTop=()=>mobileLayout.matches?pageScroll.scrollTop:window.scrollY;
const scrollTo=top=>(mobileLayout.matches?pageScroll:window).scrollTo({top,behavior:'instant'});
const scrollObserver=new ResizeObserver(applyScroll);
function cancelScrollRestore(){
 cancelAnimationFrame(scrollFrame);
 scrollObserver.disconnect();
 pendingScroll=null;
}
function applyScroll(){
 if(pendingScroll===null)return;
 scrollTo(pendingScroll);
 if(Math.abs(scrollTop()-pendingScroll)<1)cancelScrollRestore();
}
function restoreScroll(top){
 cancelScrollRestore();
 if(!top){scrollTo(0);return;}
 // A tool can initially be shorter while its data is loading.
 pendingScroll=top;
 scrollTo(top);
 scrollObserver.observe(main);
 scrollFrame=requestAnimationFrame(applyScroll);
}
for(const type of ['pointerdown','touchstart','wheel','keydown']){
 window.addEventListener(type,cancelScrollRestore,{passive:true,capture:true});
}
function rememberView(){
 if(!entry)return;
 savedViews.set(entry.key,{
  top:pendingScroll??Math.max(0,scrollTop()),
  search:landing?search.value:''
 });
}

function tools(g){
 const byId=new Map(buttons().map(b=>[b.dataset.tab,b]));
 return [...g.tabs,...(g.id==='home'?[...byId.keys()].filter(id=>!groups.some(group=>group.tabs.includes(id))):[])]
  .map(id=>byId.get(id)).filter(Boolean);
}
const aliases={data:'כלי פיתוח סנכרון יבוא ייבוא',watchlist:'מועדפים מעקב שחקנים',playerRisk:'סיכון קריסה תחזית PIR',playerDna:'סגנון שחקן מתפרצות',teamDna:'סגנון קבוצה קצב',playerBoxScore:'בוקס סקור סטטיסטיקה נקודות',usage:'יוסג שימוש פוזשנים',pirGraph:'PIR דקות קרדיט השוואה גרף משולב',optimizer:'אופטימייזר תקציב'};
const toolButton=(b,g)=>b.dataset.tab==='team'
 ?`<button type="button" data-ef-tool="team">${icon({icon:'M8 3a4 4 0 0 0 8 0l4 2v4c-2 0-3 3-2 5v7H6v-7c1-2 0-5-2-5V5l4-2'})}<span>${esc(b.textContent)}</span></button>`
 :`<button type="button" data-ef-tool="${esc(b.dataset.tab)}">${toolIcon(b,g)}<span>${esc(b.textContent)}</span></button>`;
const rosterTools=home.querySelector('#efRosterTools');
const rosterTab=buttons().find(b=>b.dataset.tab==='team');
if(rosterTab){
 rosterTools.innerHTML=`<h3 id="efRosterTitle">${icon({icon:toolPaths.team})}הסגל</h3><div class="ef-tool-grid"><button type="button" data-ef-tool="team">
  <svg class="ef-roster-jersey" viewBox="0 0 28 32" aria-hidden="true">
   <path fill="#10263e" stroke="#0b2036" stroke-width="1.6" stroke-linejoin="round" d="M2 4l7-3c.7 2.7 2.5 4.2 5 4.2S18.3 3.7 19 1l7 3c-2.7 5.6-2.9 8.8.5 11.2V30h-25V15.2C4.9 12.8 4.7 9.6 2 4Z"/>
   <path fill="none" stroke="#f18b26" stroke-width="1.8" stroke-linejoin="round" d="M4.1 4.6c2.6 6.1 2.7 9.2-.6 12v11.2h21V16.6c-3.3-2.8-3.2-5.9-.6-12M7.5 2.7C8.5 6 10.7 7.6 14 7.6s5.5-1.6 6.5-4.9"/>
  </svg>
  <span>${esc(rosterTab.textContent)}</span>
 </button></div>`;
}
function updateAddress(id,tool,replace=false){
 const hash=tool?'#tool='+encodeURIComponent(id):id==='home'?'':'#area='+encodeURIComponent(id);
 if(!replace&&location.hash===hash)return;
 rememberView();
 cancelScrollRestore();
 entry={key:crypto.randomUUID(),canGoBack:!replace};
 const state={...history.state,efRoute:entry};
 const url=location.pathname+location.search+hash;
 if(replace)history.replaceState(state,'',url);
 else history.pushState(state,'',url);
}
function renderLanding(){
 const selected=groups.find(g=>g.id===group)||groups[0];
 document.getElementById('efPageTitle').textContent=group==='home'?'כל הכלים שלך':selected.title;
 document.getElementById('efPageDescription').textContent=group==='home'?'כל הלשוניות, במקום מסודר אחד':selected.description;
 const showRoster=group==='home'&&!filter&&Boolean(rosterTab);
 rosterTools.hidden=!showRoster;
 const shown=filter?groups:group==='home'?groups:[selected];let count=0;
 document.getElementById('efToolGroups').innerHTML=shown.map(g=>{
  const list=tools(g).filter(b=>!(showRoster&&b===rosterTab)&&(!filter||(b.textContent+' '+g.title+(' '+(aliases[b.dataset.tab]||''))).toLocaleLowerCase().includes(filter)));
  count+=list.length;
  if(!list.length)return '';
  const grid=items=>`<div class="ef-tool-grid">${items.map(b=>toolButton(b,g)).join('')}</div>`;
  let content=grid(list);
  if(g.id==='players'&&!filter){
   const groupedIds=new Set(playerSections.flatMap(([,ids])=>ids));
   const other=list.filter(b=>!groupedIds.has(b.dataset.tab));
   content=playerSections.map(([title,ids])=>{
    const items=list.filter(b=>ids.includes(b.dataset.tab));
    return items.length?`<h4 class="ef-tool-subtitle">${title}</h4>${grid(items)}`:'';
   }).join('')+(other.length?grid(other):'');
  }
  if(g.id==='model'&&!filter){
   const data=list.find(b=>b.dataset.tab==='data');
   if(data)content=`${grid(list.filter(b=>b!==data))}<h4 class="ef-tool-subtitle">כלי פיתוח</h4>${grid([data])}`;
  }
  return `<article class="ef-tool-card" data-category="${g.id}"><h3>${icon({icon:categoryIcons[g.id]||g.icon})}${esc(g.title)}</h3>${content}</article>`;
 }).join('');document.getElementById('efNoTools').hidden=count>0;
}
function paint(){
 const selected=groups.find(g=>g.id===group)||groups[0];
 for(const b of bottom.querySelectorAll('button')){const on=b.dataset.efGroup===group;b.setAttribute('aria-current',on?'page':'false');}
 const active=original.querySelector('button.active');
 const modelDashboard=group==='model'&&['algorithmForecast','learning'].includes(active?.dataset.tab);
 toolNav.classList.toggle('ef-model-dashboard',modelDashboard);
 toolNav.classList.toggle('ef-active-tool-nav',!landing);
 toolNav.dataset.category=group;
 toolCategoryLabel.hidden=landing;
 toolCategoryLabel.textContent=landing?'':selected.title;
 document.getElementById('efCurrentSection').textContent=landing?selected.title:(modelDashboard?selected.title:active?.textContent||selected.title);
 backButton.hidden=landing;
 document.getElementById('efCategory').hidden=landing;
 subnav.hidden=landing;
 const toolTabs=modelDashboard?tools(selected).filter(b=>['algorithmForecast','learning'].includes(b.dataset.tab)):tools(selected);
 subnav.innerHTML=landing?'':toolTabs.map(b=>`<button type="button" data-ef-tool="${esc(b.dataset.tab)}" aria-current="${b===active?'page':'false'}">${modelDashboard?(b===forecastTab?'תחזית':'בדיקת מחזור'):esc(b.textContent)}</button>`).join('');
 const currentButton=!landing&&subnav.querySelector('[aria-current="page"]');
 if(currentButton){
  const tab=currentButton.getBoundingClientRect(),row=subnav.getBoundingClientRect();
  if(tab.left<row.left)subnav.scrollLeft+=tab.left-row.left;
  else if(tab.right>row.right)subnav.scrollLeft+=tab.right-row.right;
 }
 document.body.classList.toggle('ef-on-home',landing&&group==='home');
 document.body.classList.toggle('ef-in-tool',!landing);
 if(landing)renderLanding();
}
function showGroup(id,view){
 currentTool=null;
 group=id;landing=true;
 search.value=view?.search||'';
 filter=search.value.trim().toLocaleLowerCase();
 document.querySelectorAll('.tabs button,.tab').forEach(e=>e.classList.remove('active'));
 home.classList.add('active');
 paint();
 document.getElementById('efPageTitle').focus({preventScroll:true});
 restoreScroll(view?.top);
}
function openGroup(id,replace=false){
 if(landing&&group===id&&!replace)return;
 updateAddress(id,false,replace);
 showGroup(id);
}
// The existing click handlers activate each tool and run its data loader.
let restoringAddress=false;
original.addEventListener('click',e=>{
 const button=e.target.closest('button[data-tab]');
 if(button&&!restoringAddress&&currentTool!==button.dataset.tab){
  updateAddress(button.dataset.tab,true);
 }
},true);
function showTool(id,view){
 currentTool=id;landing=false;group=groupFor(id).id;
 paint();
 const section=document.getElementById(id);
 if(section){section.setAttribute('tabindex','-1');section.focus({preventScroll:true});}
 restoreScroll(view?.top);
}
for(const root of [main,subnav])root.addEventListener('click',e=>{
 const b=e.target.closest('[data-ef-tool]');
 if(!b||b.dataset.efTool===currentTool)return;
 const id=b.dataset.efTool;
 buttons().find(button=>button.dataset.tab===id)?.click();
 if(b.hasAttribute('data-ef-tool-impact'))document.querySelector('#algorithm [data-mode="report"]')?.click();
 if(b.hasAttribute('data-ef-edit-weights'))document.querySelector('#algorithm [data-mode="edit"]')?.click();
});
bottom.addEventListener('click',e=>{
 const b=e.target.closest('[data-ef-group]');
 if(!b)return;
 if(b.dataset.efGroup==='model'){
  if(currentTool!=='algorithmForecast')forecastTab.click();
 }else openGroup(b.dataset.efGroup);
});
backButton.onclick=()=>{
 if(entry?.canGoBack)history.back();
 else openGroup(group,true);
};
document.getElementById('efAllTools').onclick=()=>openGroup('home');
document.getElementById('efCategory').onclick=()=>openGroup(group);
search.addEventListener('input',()=>{filter=search.value.trim().toLocaleLowerCase();renderLanding();});
// Catch original/programmatic tab activation, including tabs inserted by asynchronous modules.
new MutationObserver(records=>{
 const active=original.querySelector('button.active');
 if(active&&currentTool!==active.dataset.tab){
  if(location.hash!=='#tool='+encodeURIComponent(active.dataset.tab))updateAddress(active.dataset.tab,true);
  showTool(active.dataset.tab);
 }else if(records.some(record=>record.type==='childList'))paint();
}).observe(original,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
document.documentElement.classList.add('ef-redesign');
original.setAttribute('aria-hidden','true');
function restoreAddress(state){
 entry=state?.efRoute;
 const view=entry&&savedViews.get(entry.key);
 const route=new URLSearchParams(location.hash.slice(1));
 const requested=route.get('tool'),area=route.get('area');
 const tool=requested==='componentForecast'?'algorithmForecast':requested;
 const button=buttons().find(b=>b.dataset.tab===tool);
 if(!entry){
  entry={key:crypto.randomUUID(),canGoBack:false};
  history.replaceState({...history.state,efRoute:entry},'');
 }
 if(button){
  restoringAddress=true;
  try{button.click();}finally{restoringAddress=false;}
  showTool(tool,view);
 }else{
  showGroup(groups.some(g=>g.id===area)?area:'home',view);
 }
}
window.addEventListener('popstate',event=>{
 rememberView();
 restoreAddress(event.state);
});
restoreAddress(history.state);
})();
