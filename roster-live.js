(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const paste = byId('refreshSquad'), manual = byId('squadOrigin');
  const note = byId('squadSyncStatus');
  const labelsHe = ['הדבק סגל','בנייה ידנית','הסגל נשמר בדפדפן הזה בלבד','הדבק שם מלא בכל שורה, כולל מאמן. אין להדביק סיסמאות או טוקנים.','זהה שמות','חמישייה','שישי','ספסל','מאמן','קפטן','החלף את הסגל ושמור','ביטול','בדוק שמות שלא זוהו או שחזרו פעמיים','בחר עשרה שחקנים שונים ומאמן','השמירה נכשלה. בדוק את הגדרות האחסון.','שחקן','לחץ על גופייה לפרטי השחקן.','שינוי בחירה מחליף מקומות בין שחקנים.'];
  const dialog = document.createElement('dialog');
  dialog.id = 'localRoster';
  dialog.innerHTML = `<style>
  #localRoster{box-sizing:border-box;width:min(95vw,480px);max-height:89dvh;overflow:auto;color:#f7f6ff;background:#1c1734;padding:18px;border:1px solid #8072bd;border-radius:20px}
  #localRoster::backdrop{background:#08041acc}
  #localRoster :is(select,textarea){box-sizing:border-box;width:100%;min-width:0;background:#302950;color:white;font:16px system-ui;border:1px solid #74649a;padding:9px;border-radius:9px}
  #localRoster label{display:grid;grid-template-columns:6em 1fr;align-items:center;gap:5px;margin:6px 0;font-size:14px}
  #localRoster button{min-height:42px;margin:4px;padding:8px 12px;background:#7652df;color:white;border-radius:10px;border:0}
  #localRoster [role=alert]{color:#ffd896;overflow-wrap:anywhere}
  </style><h3 id="editorTitle"></h3>
  <section><p></p><textarea maxlength="2500" rows="5" dir="auto"></textarea><button id="matchNames"></button></section>
  <p role="alert"></p><small></small><div id="editorFields"></div><button id="saveRoster"></button><button id="cancelRoster"></button>`;
  dialog.setAttribute('aria-labelledby','editorTitle');
  document.body.append(dialog);
  const input = dialog.querySelector('textarea'), warning = dialog.querySelector('[role=alert]');
  const fields = byId('editorFields');
  let importing, controls, pool, unmatched = [];
  const normalize = value => value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
    .replace(/['’.-]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const names = items => items.map(item => item.name);
  const t = i => window.EfaLocale?.translate(labelsHe[i]) ?? labelsHe[i];
  function labels() {
    const lang=window.EfaLocale?.code || 'he';
    dialog.lang = lang;
    dialog.dir = lang === 'he' ? 'rtl' : 'ltr';

    byId('editorTitle').textContent = t(importing ? 0 : 1);
    dialog.querySelector('section').hidden = !importing;
    dialog.querySelector('section p').textContent = t(3);
    input.setAttribute('aria-label',t(3));
    byId('matchNames').textContent = t(4);
    byId('saveRoster').textContent = t(10);
    byId('cancelRoster').textContent = t(11);
    dialog.querySelector('small').textContent = t(17);
    warning.textContent = unmatched.length ? t(12)+' — '+unmatched.join(', ') : '';
    controls.forEach((select,i) => {
      select.previousElementSibling.textContent = i<10 ? t(i<5?5:i===5?6:7)+' '+(i+1) : t(i===10?8:9);
    });
  }
  function captain(preferred) {
    const select = controls[11];
    select.replaceChildren(new Option('—',''));
    controls.slice(0,5).forEach(c => { if(c.value) select.add(new Option(c.value,c.value)); });
    select.value = preferred || '';
    if (select.selectedIndex<0) select.selectedIndex=0;
  }
  function fill(list, coach, cap) {
    controls.slice(0,10).forEach((c,i) => c.value = list[i] || '');
    controls[10].value = coach || '';
    captain(cap);
  }
  function open(mode) {
    importing = mode;
    pool = players.filter(p => ['G','F','C'].includes(p.pos)).sort((a,b)=>a.name.localeCompare(b.name));
    unmatched = [];
    fields.replaceChildren();
    controls = Array.from({length:12},(_,i)=>{
      const row = document.createElement('label'), select = document.createElement('select');
      row.append(document.createElement('span'),select);
      fields.append(row);
      select.add(new Option('—',''));
      for (const p of i===11?[]:i===10?COACHES:pool) select.add(new Option(p.name+' · '+(p.pos||'')+' '+p.team,p.name));
      if (i<10) select.onchange = () => {
        const other = controls.slice(0,10).find(c=>c!==select && select.value && c.value===select.value);
        if (other) other.value = select.dataset.before || '';
        controls.slice(0,10).forEach(c=>c.dataset.before=c.value);
        captain(controls[11].value);
      };
      return select;
    });
    if (!mode) {
      const {slots,bench} = squadArrangement(myTeam.map(n=>pool.find(p=>p.name===n)).filter(Boolean));
      fill([...slots,...bench].map(p=>p?.name),squadPreferences.coach,squadPreferences.captain);
      controls.forEach(c=>c.dataset.before=c.value);
    }
    labels();
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  byId('matchNames').onclick = () => {
    const list = [];
    let coach;
    unmatched = [];
    for(const line of input.value.split(/[\n,;]+/).map(x=>x.trim()).filter(Boolean)){
      const key = ' '+normalize(line)+' ';
      const matches = [...pool,...COACHES].filter(p=>{
        const n=normalize(p.name);
        return key.includes(' '+n+' ') || key.includes(' '+n.split(' ').reverse().join(' ')+' ');
      });
      if(matches.length!==1) { unmatched.push(line); continue; }
      const p=matches[0];
      if(COACHES.includes(p) && !coach) coach=p.name;
      else if(pool.includes(p) && list.length<10 && !list.includes(p.name)) list.push(p.name);
      else unmatched.push(line);
    }
    fill(list,coach);
    controls.forEach(c=>c.dataset.before=c.value);
    labels();
  };
  byId('saveRoster').onclick = () => {
    const list=controls.slice(0,10).map(c=>c.value);
    const coach=controls[10].value, cap=controls[11].value;
    if(list.some(n=>!n)||new Set(list).size!==10||!coach||!cap) {
      warning.textContent=t(13)+' · '+t(9);
      warning.scrollIntoView({block:'center'});
      return;
    }
    const prefs={slots:list.slice(0,6),positions:[...list.slice(0,5).map(n=>pool.find(p=>p.name===n).pos),'*'],captain:cap,coach};
    try {
      const old=localStorage.getItem(SQUAD_KEY);
      localStorage.setItem(SQUAD_KEY,JSON.stringify(prefs));
      try { localStorage.setItem(LS.team,JSON.stringify(list)); }
      catch(e) { if(old===null) localStorage.removeItem(SQUAD_KEY); else localStorage.setItem(SQUAD_KEY,old); throw e; }
    } catch { warning.textContent=t(14); warning.scrollIntoView(); return; }
    myTeam=list;
    squadPreferences=prefs;
    dialog.close();
    renderAll();
  };
  window.addEventListener('efa-language-change',()=>{if(dialog.open) labels();});
  byId('cancelRoster').onclick=()=>dialog.close();
  dialog.onclose=()=>{input.value=''; unmatched=[]; warning.textContent='';};
  paste.onclick=()=>open(true);
  manual.onclick=()=>open(false);
  byId('clearTeam').onclick=()=>{myTeam=[];squadPreferences={};squadSave();save();renderAll();};
  window.SquadRoster={
    current:()=>null,preview:()=>null,lineup:()=>null,coach:()=>squadPreferences.coach,
    refresh:async()=>false,resolveNames:values=>values.slice()
  };
})();