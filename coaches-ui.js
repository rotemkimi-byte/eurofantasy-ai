(()=>{
  'use strict';
  const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const number=x=>x!==null&&x!==undefined&&x!==''&&Number.isFinite(Number(x))?Number(x):null;
  const probability=x=>{const n=number(x);return n===null?null:Math.max(0,Math.min(1,n));};
  const canonical=t=>typeof canonicalTeam==='function'?canonicalTeam(t):t;
  let histories=null;
  function history(team){
    const key=canonical(team);
    if(histories)return {games:histories[key]||[],complete:true};
    const context=window.__matchupContextData?.teams?.[key];
    return {games:(context?.recentHistory||[]).filter(g=>g.won===true||g.won===false).slice().sort((a,b)=>Date.parse(a.date)-Date.parse(b.date)),complete:false};
  }
  function buildHistories(raw,now=Date.now()){
    const list=Array.isArray(raw)?raw:(raw?.data||raw?.games||[]),out={},seen=new Set();
    if(!Array.isArray(list))throw Error('Invalid schedule');
    for(const g of list){
      const when=Date.parse(g.utcDate),hs=number(g.local?.score),as=number(g.road?.score);
      if(!g.played||!Number.isFinite(when)||when>=now||hs===null||as===null||hs===as)continue;
      const home=canonical(g.local?.club?.name),away=canonical(g.road?.club?.name);
      if(!home||!away)continue;
      const id=g.gameCode??`${when}:${home}:${away}`;if(seen.has(id))continue;seen.add(id);
      for(const [team,opponent,isHome,score,against] of [[home,away,true,hs,as],[away,home,false,as,hs]]){
        (out[team]??=[]).push({opponent,date:g.utcDate,home:isHome,won:score>against,margin:score-against,score,against});
      }
    }
    for(const games of Object.values(out))games.sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
    return out;
  }
  function streak(games,complete){
    if(!games.length)return 'אין תוצאות זמינות';
    const won=games[games.length-1].won;let count=0;
    for(let i=games.length-1;i>=0&&games[i].won===won;i--)count++;
    return `${count}${!complete&&count===games.length?'+':''} ${won?'ניצחונות':'הפסדים'} ברצף`;
  }
  function venue(home){return home===true?'בית':home===false?'חוץ':'מיקום לא זמין';}
  function resultHTML(g){
    const date=new Date(g.date),dateLabel=Number.isFinite(date.getTime())?date.toLocaleDateString('he-IL',{day:'numeric',month:'numeric',timeZone:'Asia/Jerusalem'}):'';
    const score=number(g.score)!==null&&number(g.against)!==null?`<span dir="ltr">${g.score}–${g.against}</span>`:number(g.margin)!==null?`הפרש <span dir="ltr">${g.margin>0?'+':''}${g.margin}</span>`:'תוצאה לא זמינה';
    return `<div class="coach-result ${g.won?'won':'lost'}"><b>${g.won?'ניצחון':'הפסד'}</b><strong>${score}</strong><span>${e(g.opponent)}</span><small>${venue(g.home)}${dateLabel?' · '+dateLabel:''}</small></div>`;
  }
  const percent=value=>value===null?'—':Math.round(value*100)+'%';
  const coachPhotos={
    'georgios-bartzokas':'georgios-bartzokas-olympiacos.webp',
    'zeljko-obradovic':'zeljko-obradovic-panathinaikos.webp',
    'pedro-martinez':'pedro-martinez-real-madrid.webp',
    'saras-jasikevicius':'sarunas-jasikevicius-fenerbahce.webp',
    'dimitris-itoudis':'dimitris-itoudis-hapoel-tel-aviv.webp',
    'aleksander-sekulic':'aleksander-sekulic-barcelona.webp',
    'xavi-pascual':'xavi-pascual-dubai.webp',
    'pablo-laso':'pablo-laso-anadolu-efes.webp',
    'tomas-masiulis':'tomas-masiulis-zalgiris.webp',
    'giuseppe-poeta':'giuseppe-poeta-milano.webp',
    'ibon-navarro':'ibon-navarro-crvena-zvezda.webp',
    'xavi-albert':'xavi-albert-valencia.webp',
    'joan-penarroya':'joan-penarroya-partizan.webp',
    'oded-kattash':'oded-kattash-maccabi-tel-aviv.webp',
    'dusan-alimpijevic':'dusan-alimpijevic-besiktas.webp',
    'tony-parker':'tony-parker-asvel.webp',
    'alex-mumbru':'alex-mumbru-virtus.webp',
    'anton-gavel':'anton-gavel-bayern.webp',
    'maxime-lefevre':'maxime-lefevre-paris.webp',
    'paolo-galbiati':'paolo-galbiati-baskonia.webp',
  };

  const historicalCoachPhotos={
    'velimir-perasovic':{
      url:'https://basketballsphere.com/en/wp-content/uploads/2026/10/velimir-perasovic-baskonia.webp',
      source:'https://basketballsphere.com/en/coaches/velimir-perasovic/'
    },
    'luca-banchi':{
      url:'https://www.virtus.it/wp-content/uploads/2023/09/welcome-banchi-400x500.jpg',
      source:'https://www.virtus.it/en/news/luca-banchi-is-the-new-virtus-segafredo-bologna-head-coach/'
    }
  };

  function portrait(name){
    const key=name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,'-');
    const slug=key==='xavier-albert'?'xavi-albert':key;
    if(Object.hasOwn(historicalCoachPhotos,slug))return historicalCoachPhotos[slug];
    if(!Object.hasOwn(coachPhotos,slug))return null;
    const base='https://basketballsphere.com/en/';
    return {url:base+'wp-content/uploads/2026/09/'+coachPhotos[slug],source:base+'coaches/'+slug+'/'};
  }

  function coachPhoto(name){
    const photo=portrait(name);
    const initials=name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('');
    const image=photo?`<a href="${e(photo.source)}" target="_blank" rel="noopener noreferrer" aria-label="מקור התמונה של ${e(name)}">
      <img src="${e(photo.url)}" alt="" width="192" height="192" loading="lazy" decoding="async" referrerpolicy="no-referrer">
    </a>`:'';
    return `<figure class="coach-portrait"><span aria-hidden="true">${e(initials)}</span>${image}</figure>`;
  }

  function fixtureClub(team, className = "coach-fixture-club"){
    const code=TEAM_KITS[canonical(team)]?.[0]||'';
    const crest=window.ChartGameCard?.crest(team)??`<span class="ef-game-crest" data-crest-team="${e(canonical(team))}" aria-hidden="true"><b>${e(code)}</b></span>`;
    return `<span class="${className}">${crest}<bdi>${e(team)}</bdi></span>`;
  }

  function fixtureHTML(match){
    const opponent=match?.opponent;
    if(!opponent)return '<div class="coach-fixture">יריבה לא זמינה</div>';
    const home=[true,1,'1'].includes(match.home);
    const away=[false,0,'0'].includes(match.home);
    const venueType=match.isNeutralVenue===true?'neutral':home?'home':away?'away':'unknown';
    const label={home:'משחק בית',away:'משחק חוץ',neutral:'מגרש ניטרלי',unknown:'מיקום לא זמין'}[venueType];
    return `<div class="coach-fixture" aria-label="המשחק הבא">
      <span class="coach-versus">מול</span>${fixtureClub(opponent)}
      <span class="coach-venue" data-venue="${venueType}">${label}</span>
    </div>`;
  }

  function oddsHTML(win,p11,p20){
    return `<div class="coach-probabilities">
      <div class="coach-win-panel">
        <div class="coach-win"><span>סיכוי לניצחון</span><strong dir="ltr">${percent(win)}</strong></div>
        ${win===null?'':`<div class="coach-track" aria-hidden="true"><i style="width:${win*100}%"></i></div>`}
      </div>
      <div class="coach-margins">
        <span>ניצחון בהפרש</span>
        <dl><div><dt dir="ltr">+11</dt><dd dir="ltr">${percent(p11)}</dd></div>
          <div><dt dir="ltr">+20</dt><dd dir="ltr">${percent(p20)}</dd></div></dl>
      </div>
    </div>`;
  }
  function rosterHTML(m,team,matchup=false){
    const audit=window.MatchupContext?.teamExplanation?.(m,window.__matchupContextData);
    const pct=p=>(p*100).toFixed(1)+'%',signed=n=>Math.abs(n)<.05?'0.0':(n>0?'+':'')+n.toFixed(1);
    const liveMissing=t=>typeof players==='undefined'?null:players.filter(p=>canonical(p.team)===t&&['G','F','C'].includes(p.pos)&&['out','questionable'].includes(p.status));
    const group=(name,missing)=>{
      const known=Array.isArray(missing),list=missing||[];
      return `<div class="coach-absence-team"><div class="coach-absence-heading"><b>${e(name)}</b><span>${known?(list.length===1?'חיסור אחד':list.length+' חיסורים'):'בהמתנה'}</span></div><div class="coach-absence-players">${list.map(p=>{
        const out=p.status==='out',initials=String(p.name).split(/\s+/).map(n=>n[0]).slice(0,2).join(''),minutes=number(p.avgMinutes);
        return `<div class="coach-absence-player ${out?'is-out':'is-doubtful'}"><span class="coach-absence-avatar" aria-hidden="true">${e(initials)}</span><span class="coach-absence-person"><b dir="auto">${e(p.name)}</b><small>${out?'בחוץ':'בספק'}${minutes!==null?' · '+Math.round(minutes)+' דק׳'+(p.sampleGames?' בממוצע':' משוערות'):''}</small></span><i class="coach-absence-dot" aria-hidden="true"></i></div>`;
      }).join('')||`<span class="coach-absence-empty">${known?'אין חיסורים מסומנים':'נתוני הזמינות טרם נטענו'}</span>`}</div></div>`;
    };
    const own=audit?.own?.missing||liveMissing(team),rival=audit?.opponent?.missing||liveMissing(m?.opponent);
    const updated=audit?new Date(audit.updated_at).toLocaleTimeString('he-IL',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Jerusalem'}):'';
    const changeClass=audit?.change<0?'negative':audit?.change>0?'positive':'neutral';
    const impact=audit?`<div class="matchup-impact">
      ${matchup?`<div class="matchup-impact-label">סיכויי ניצחון · <bdi>${e(team)}</bdi></div>`:""}
      <div class="matchup-impact-values">
        <div><strong dir="ltr">${pct(audit.before)}</strong><small>לפני חיסורים</small></div>
        <span class="matchup-impact-arrow" aria-hidden="true">←</span>
        <div class="matchup-impact-after"><strong dir="ltr">${pct(audit.after)}</strong><small>אחרי שקלול</small></div>
        <div class="matchup-impact-change ${changeClass}"><strong dir="ltr">${signed(audit.change*100)}</strong><small>נק׳ אחוז</small></div>
      </div>
    </div>`:'';
    return `<section class="coach-availability ${matchup?'matchup-availability ':''}${audit?'is-verified':'is-pending'}" aria-label="חיסורים והשפעתם על התחזית"><div class="coach-availability-title"><b>חיסורים וזמינות</b><span class="coach-auto-status"><i aria-hidden="true"></i>${audit?'משוקלל אוטומטית':'ממתין לשקלול עדכני'}</span></div>
    ${impact||'<p class="coach-roster-note">תחזית בסיס · שקלול החיסורים למשחק הזה אינו מאומת.</p>'}
    ${group(team,own)}${m?.opponent?group(m.opponent,rival):''}<p class="coach-availability-foot">${audit?'מחושב לפי זמינות, דקות ומחיר בשתי הקבוצות · '+e(updated):'השקלול יתעדכן אוטומטית כשיתקבלו נתונים תואמים למשחק.'}</p></section>`;
  }
  function render(){
    const target=document.getElementById('coachList');if(!target)return;
    const input=document.getElementById('coachBudget'),raw=number(input?.value),budget=raw===null?10:Math.max(0,raw);
    const order=document.getElementById('coachPriceOrder')?.value||'asc';
    const coaches=COACHES.filter(c=>number(c.price)!==null&&Number(c.price)<=budget).slice().sort((a,b)=>(order==='desc'?-1:1)*(a.price-b.price)||a.name.localeCompare(b.name));
    target.className='coach-grid';
    target.innerHTML=coaches.map(c=>{
      const team=canonical(c.team),m=MATCHUPS[team],h=history(team),recent=h.games.slice(-3).reverse();
      const win=probability(m?.winProb),p20=probability(m?.p20),mid=probability(m?.p11_20),p11=mid!==null&&p20!==null?mid+p20:null;
      const expected=m?number(coachExpected(team)):null;
      return `<article class="coach-card" dir="rtl">
      <header class="coach-card-head">${coachPhoto(c.name)}<div class="coach-identity">
        <h4><bdi>${e(c.name)}</bdi></h4>${fixtureClub(team,'coach-team')}
      </div><span class="coach-price"><bdi>${Number(c.price).toFixed(1)}</bdi> קרדיט</span></header>
      ${fixtureHTML(m)}
      ${oddsHTML(win,p11,p20)}
      ${rosterHTML(m,team)}
      <div class="coach-form-head"><b>שלושת המשחקים האחרונים</b><span>${streak(h.games,h.complete)}</span></div><div class="coach-results">${recent.map(resultHTML).join('')||'<p class="muted">אין תוצאות משחקים זמינות.</p>'}</div>
      ${recent.length&&recent.length<3?`<small class="coach-sample">זמינים ${recent.length} משחקים בעונה הנוכחית.</small>`:''}${!h.complete&&recent.length?'<small class="coach-sample">הרצף מבוסס על מדגם התוצאות הזמין.</small>':''}
      <footer><span>נקודות פנטזי צפויות</span><b dir="ltr">${expected===null?'—':expected.toFixed(1)}</b><small>ממוצע משוקלל של ניצחונות והפסדים, כולל ניקוד שלילי בהפסד.</small>
      </footer></article>`;
    }).join('')||'<p class="muted">אין מאמנים במחיר שמתאים לתקציב.</p>';
  }
  window.CoachesUI={buildHistories,streak,render,rosterHTML,portrait};
  if(typeof renderGames==='function')renderGames();
  const section=document.getElementById('coach'),head=section?.querySelector('.sectionHead');
  section?.addEventListener('error',event=>{
    if(event.target.matches?.('.coach-portrait img'))event.target.closest('a').remove();
  },true);
  document.addEventListener('fantasy-player-media-ready',()=>{
    if(section?.classList.contains('active'))render();
  });
  if(head){
    const title=head.querySelector('h3'),description=head.querySelector('p');
    if(title)title.textContent='מאמנים · מחיר, יריבה וכושר אחרון';
    if(description)description.textContent='סיכויי הניצחון הם תחזית למשחק הבא. ניצחון ב־20+ נכלל גם ב־11+; האחוזים אינם מתחברים.';
    const controls=document.createElement('div');controls.className='coach-controls';
    const budget=document.getElementById('coachBudget')?.closest('label');if(budget)controls.append(budget);
    controls.insertAdjacentHTML('beforeend','<label>מיון לפי מחיר<select id="coachPriceOrder"><option value="asc">מהזול ליקר</option><option value="desc">מהיקר לזול</option></select></label>');head.append(controls);
    const input=document.getElementById('coachBudget');if(input){input.removeEventListener('input',renderCoaches);input.addEventListener('input',render);}
    document.getElementById('coachPriceOrder').addEventListener('change',render);
  }
  renderCoaches=render;
  render();
  (async()=>{try{
    const response=await fetch('./data/context/E2026-schedule.json?t='+Date.now(),{cache:'no-store',...(typeof AbortSignal!=='undefined'&&AbortSignal.timeout?{signal:AbortSignal.timeout(10000)}:{})});
    if(!response.ok)throw Error('Schedule unavailable');
    const raw=await response.json();histories=buildHistories(raw);render();
  }catch(error){console.warn('Coach results use available context history',error);render();}})();
})();
