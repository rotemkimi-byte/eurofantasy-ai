(() => {
'use strict';

const C = window.SquadHistoryCore;
const resolved = new Map();
const boxes = new Map();
const timelines = new Map();
const pending = [];
let inFlight = 0;
const dateFormat = new Intl.DateTimeFormat('he-IL',{day:'numeric',month:'numeric',year:'2-digit',timeZone:'Asia/Jerusalem'});
const text = value => '<bdi>'+esc(value)+'</bdi>';
const value = v => v == null ? '—' : new Intl.NumberFormat('en',{maximumFractionDigits:1}).format(v);
const signed = v => v == null ? '—' : (v > 0 ? '+' : '')+value(v);
const playerKey = p => window.PlayerIdentity.key(typeof p === 'string' ? p : p.name);
const labels = {
  points:'נקודות', rebounds:'ריבאונדים', assists:'אסיסטים', blocks:'חסימות',
  steals:'חטיפות', drawn:'סחיטת עבירות', turnovers:'איבודים', fouls:'עבירות'
};

function limit(run) {
  return new Promise((resolve,reject) => {
    pending.push({run,resolve,reject});
    drain();
  });
}

function drain() {
  while (inFlight < 6 && pending.length) {
    const job = pending.shift();
    inFlight++;
    Promise.resolve().then(job.run).then(job.resolve,job.reject).finally(() => {
      inFlight--;
      drain();
    });
  }
}

async function official(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(),9000);
  try {
    const response = await fetch(url,{signal:controller.signal});
    if (!response.ok) throw Error('Data unavailable');
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

function boxPlayers(game) {
  if (!boxes.has(game.code)) {
    const local = './data/backtest/cache/E2026-'+game.code+'-stats.json';
    const api = 'https://api-live.euroleague.net/v3/competitions/E/seasons/E2026/games/'+game.code+'/stats';
    const parse = data => {
      const roster = C.boxPlayers(game,data,reorderCommaName);
      if (!roster.some(p=>p.home) || !roster.some(p=>!p.home)) throw Error('Incomplete box score');
      return roster;
    };
    const request = limit(() => lastThreeFetch(local).then(parse).catch(() => official(api).then(parse)))
      .catch(error => {boxes.delete(game.code);throw error;});
    boxes.set(game.code,request);
  }
  return boxes.get(game.code);
}

function gameTimeline(game) {
  if (!timelines.has(game.code)) {
    const url = 'https://live.euroleague.net/api/PlaybyPlay?gamecode='+game.code+'&seasoncode=E2026';
    const request = limit(() => official(url).then(feed => C.onCourt(game,game.roster,feed)))
      .catch(error => { timelines.delete(game.code); throw error; });
    timelines.set(game.code,request);
  }
  return timelines.get(game.code);
}

async function history(p, publish) {
  const key = playerKey(p);
  const [schedule, data] = await Promise.all([
    lastThreeFetch('./data/context/E2026-schedule.json'),
    lastThreeFetch('./data/euroleague-live-E2026.json')
  ]);
  const fixtures = C.scheduleGames(schedule,canonicalTeam);
  const logs = C.gameLogs(data,fixtures,playerKey);
  const season = logs.get(key) || [];
  const games = await Promise.all(season.map(async game => {
    try {
      const roster = await boxPlayers(game);
      const own = roster.find(player => playerKey(player.rawName) === key);
      if (own) return {...game, own, roster};
    } catch {}
    return game;
  }));
  const dataFor = matches => {
    const attack = [], defense = [];
    for (const {game,pair} of matches) {
      const {own} = game;
      const rival = pair?.rival;
      const side = own.home ? 'away' : 'home';
      const common = {code:game.code,date:game.date,round:game.round,home:own.home,
        opponent:game[side],abbr:game[side+'Abbr'],rival,overlap:pair?.overlap};
      attack.push({...common, pir:own.pir ?? game.pir, minutes:own.seconds/60, metrics:own.metrics,
        shared:pair?.ownStint});
      if (!rival) continue;
      defense.push({...common, pir:rival.pir, minutes:rival.seconds/60, metrics:rival.metrics,
        shared:pair.stint, ...C.prior(logs.get(playerKey(rival.rawName)),game)});
    }
    return {season,attack,defense,playerName:p.name,missing:games.length-matches.length};
  };
  const matches = games.filter(game => game.own).map(game => ({
    game, pair:C.matchOpponents(game.own,game.roster.filter(r => r.home !== game.own.home),null)
  }));
  publish(dataFor(matches), matches.some(({pair})=>pair.rival));
  const enriched = await Promise.all(matches.map(async match => {
    if (!match.pair.rival) return match;
    const {game} = match;
    try {
      const timeline = await gameTimeline(game);
      return {...match,pair:C.matchOpponents(game.own,game.roster.filter(r => r.home !== game.own.home),timeline)};
    } catch {
      return match;
    }
  }));
  publish(dataFor(enriched),false);
}

function historyRequest(p, listener) {
  const key = playerKey(p);
  let task = resolved.get(key);
  if (!task) {
    task = {listeners:new Set()};
    resolved.set(key,task);
    const publish = (data, loading) => {
      task.data = data;
      task.loading = loading;
      for (const notify of task.listeners) notify(data,loading);
      if (!loading) {
        task.listeners.clear();
        if (data.missing) resolved.delete(key);
      }
    };
    void history(p,publish).catch(() => {
      resolved.delete(key);
      publish(null,false);
    });
  }
  if (task.loading !== false) task.listeners.add(listener);
  if (task.data) listener(task.data,task.loading);
}

const filters = [
  ['mode','יחידת PIR',[['raw','PIR בפועל'],['rate','PIR ל־40 דק׳']]],
  ['range','טווח משחקים',[['all','כל העונה'],['5','5 אחרונים'],['3','3 אחרונים']]],
  ['venue','בית או חוץ',[['all','בית וחוץ'],['home','משחקי בית'],['away','משחקי חוץ']]]
];
const controls = (settings, team, sharedRange) => '<div class="sgh-controls">'+filters.filter(([key]) => (!team || key !== 'mode') && (!sharedRange || key !== 'range')).map(([key,label,options]) =>
  '<select aria-label="'+label+'" data-sgh-filter="'+key+'">'+options.map(([k,v]) =>
    '<option value="'+k+'"'+(settings[key]===k?' selected':'')+'>'+v+'</option>').join('')+
    '</select>').join('')+'</div>';
const kit = (point, number = '') => squadJersey({team:point.opponent,jerseyNumber:number});
const resultLabel = result => result === 'W' ? 'ניצחון' : 'הפסד';
const metric = (label,val) => '<div><strong>'+text(val)+'</strong><small>'+label+'</small></div>';
const set = (points, defense) => {
  if (defense) return points;
  const teams = new Map();
  for (const point of points) {
    if (!teams.has(point.opponent)) teams.set(point.opponent,[]);
    teams.get(point.opponent).push(point);
  }
  return [...teams.values()].sort((a,b) => a.at(-1).date-b.at(-1).date || a.at(-1).code-b.at(-1).code).flat();
};

function gameDetail(point, defense, mode) {
  const rival = point.rival;
  const title = defense ? rival.name : point.opponent;
  const sub = [defense ? point.opponent : (rival?.name ?? 'אין יריב מזוהה בעמדה'),
    dateFormat.format(point.date),point.round ? 'מחזור '+point.round : '',point.home?'בית':'חוץ'].filter(Boolean);
  return '<div class="sgh-detail-head">'+kit(point,rival?.jerseyNumber)+'<div><b>'+text(title)+'</b>'+
    '<small>'+sub.map(text).join(' · ')+'</small></div>'+
    '<button type="button" data-sgh-close aria-label="סגור פירוט">×</button></div>'+
    '<div class="sgh-detail-stats">'+metric(point.stint ? 'PIR בדקות המשותפות' : 'PIR במשחק המלא',value(point.pir))+
    metric(point.stint?'דקות משותפות':'דקות משחק',value(point.minutes))+
    (point.stint ? metric('PIR במשחק המלא',value(point.fullPir))+metric('דקות במשחק המלא',value(point.fullMinutes)) : '')+
    (mode === 'rate' ? metric('PIR ל־40 דק׳',value(point.value)) : '')+
    (defense ? metric('ממוצע אישי לפני המשחק',value(point.priorAverage)) : '')+
    (defense || point.stint ? metric(mode==='rate'?'בסיס ל־40 דק׳':'בסיס לאותן דקות',value(point.normal)) : '')+
    metric(defense || point.stint ? 'פער מהבסיס' : 'פער מהממוצע האישי',signed(point.delta))+
    Object.entries(labels).map(([k,l]) => metric(l,value(point.metrics[k]))).join('')+'</div>'+
    '<p class="sgh-source">'+(point.stint ? 'החישוב כולל את האירועים של השחקן כשהשניים היו יחד על המגרש.' :
      rival ? 'היריב בעמדה זוהה '+(point.overlap > 0 ? 'לפי מירב הדקות המשותפות.' : 'לפי החמישייה ודקות הרוטציה.') :
      'נתוני היריב בעמדה חסרים במשחק הזה.')+
    (defense && point.priorCount ? ' הבסיס חושב לפי '+point.priorCount+' משחקים קודמים העונה.' : '')+'</p>';
}

function teamGameDetail(point) {
  const sub = [dateFormat.format(point.date), 'מחזור '+point.round,point.home?'בית':'חוץ'];
  return '<div class="sgh-detail-head">'+kit(point)+'<div><b>'+text(point.opponent)+'</b>'+
    '<small>'+sub.map(text).join(' · ')+'</small></div>'+
    '<button type="button" data-sgh-close aria-label="סגור פירוט">×</button></div>'+
    '<div class="sgh-detail-stats">'+metric('תוצאה',point.result+' · '+resultLabel(point.result))+
    metric('תוצאה סופית',point.scored+'–'+point.allowed)+'</div>';
}

function grid(points, defense, upcoming, mode, team) {
  const bounds = [0,...points.map(p => p.value)];
  const lo = Math.min(...bounds), hi = Math.max(...bounds);
  const step = Math.max(1, Math.ceil((hi-lo || 4)/4));
  const min = Math.floor(lo/step)*step;
  const max = Math.max(min+step*4, Math.ceil(hi/step)*step);
  const y = v => team ? (v ? 0 : 100) : (max-v)/(max-min)*100;
  const lines = team ? [1,0] : Array.from({length:Math.round((max-min)/step)+1},(_,i) => max-i*step);
  const line = v => '<i class="sgh-gridline" style="--y:'+y(v)+'%"></i>';
  const axis = team?'תוצאה':mode==='rate'?'PIR / 40':'PIR';
  const alt = (p, marker) => (defense?p.rival.name:p.opponent)+' · '+dateFormat.format(p.date)+' · '+
    (team ? resultLabel(p.result) : axis+' '+value(p.value)+' · '+marker);
  return '<div class="sgh-chart'+(defense && !team?' sgh-chart-defense':'')+'" dir="ltr"><div class="sgh-axis"><strong>'+axis+'</strong><div>'+
    lines.map(v => '<span style="--y:'+y(v)+'%">'+(team ? (v ? 'W' : 'L') : value(v))+'</span>').join('')+'</div></div>'+
    '<div class="sgh-scroll" tabindex="0" aria-label="גרף הניתן לגלילה אופקית"><div class="sgh-plot" style="--columns:'+points.length+'">'+
    '<div class="sgh-grid" aria-hidden="true">'+lines.map(line).join('')+'</div>'+
    points.map((p,i) => {
      const marker = p.delta===null?'אין בסיס להשוואה':p.tone==='near'?'סביב הממוצע':p.delta>0?'מעל הממוצע':'מתחת לממוצע';
      const highlight = (team || !defense) && upcoming && p.opponent===upcoming;
      const groupStart = team || i===0 || points[i-1].opponent!==p.opponent;
      const pointData = team ? '' : ' data-method="'+(defense ? (p.stint?'overlap':'full') : 'offense')+
        '" data-baseline="'+(p.delta===null?'missing':'available')+'"';
      return '<div class="sgh-column'+(highlight?' sgh-upcoming':'')+'"'+(highlight?' title="'+(team?'הקבוצה של המאמן שלך':'היריבה הבאה')+'"':'')+'>'+
        '<div class="sgh-track"><button type="button" class="sgh-point" data-sgh-point="'+i+'" data-tone="'+p.tone+
        '" data-sgh-game="'+p.code+'"'+pointData+' style="--y:'+y(p.value)+
        '%" aria-label="'+esc(alt(p,marker))+'" aria-expanded="false">'+
        '<span class="sgh-point-id">'+kit(p,p.rival?.jerseyNumber)+(team?'':'<bdi>'+esc(p.rival?.short ?? '—')+'</bdi>')+'</span>'+
        '<span class="sgh-dot"></span><strong>'+(team?p.result:value(p.value))+'</strong></button></div>'+
        (defense && !team?'':'<span class="sgh-x" title="'+esc(p.opponent)+'">'+
          (groupStart?esc(p.abbr || p.opponent):'')+'</span>')+'</div>';
    }).join('')+'</div></div></div>';
}

function renderChart(el, data, upcomingTeam, defense, settings, loading, refresh = false, scope = 'full', gameWindow = null) {
  const priorScroll = refresh ? el.querySelector('.sgh-scroll')?.scrollLeft : null;
  const activePoint = refresh ? el.querySelector('[data-sgh-game][aria-expanded="true"]')?.dataset.sghGame : null;
  const team = data.team;
  const selectedRows = gameWindow
    ? C.select(data.attack.filter(row => gameWindow.has(row.code)),'all',settings.venue)
    : C.select(team ? data.season : data.attack,settings.range,settings.venue);
  const selectedGames = new Set(selectedRows.map(row=>row.code));
  const rows = defense ? data.defense.filter(row=>selectedGames.has(row.code)) : selectedRows;
  const shared = !team && scope === 'shared';
  const measuredRows = shared ? rows.flatMap(row => row.shared ? [{
    ...row, ...row.shared, minutes:row.overlap/60, stint:true, fullPir:row.pir, fullMinutes:row.minutes
  }] : []) : rows;
  const stats = team ? null : C.sample(measuredRows,data.season,settings.mode,defense);
  const points = team ? rows : gameWindow ? stats.points : set(stats.points,defense);
  const wins = team ? points.filter(p=>p.result==='W').length : 0;
  const summary = team ? [
    ['ניצחונות',wins],['הפסדים',points.length-wins]
  ] : defense ? [
    ['ממוצע PIR יריבים',value(stats.actual)],['ממוצע רגיל מתואם',value(stats.reference)],
    ['פער ממוצע',signed(stats.difference)],['מאצ׳אפים במדגם',points.length]
  ] : [
    [shared?'בסיס ממוצע לאותן דקות':'ממוצע PIR עונתי',value(stats.reference)],['מעל הממוצע',stats.above],
    ['מתחת לממוצע',stats.below],['משחקים במדגם',points.length]
  ];
  const optionsId = team?'sgh-results-options':defense?'sgh-defense-options':'sgh-attack-options';
  const optionsLabel = team?'סינון וסיכום תוצאות':defense?'סינון וסיכום הגנתיים':'סינון וסיכום התקפיים';
  const sliders = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14M7 3v4m6 1v4m-5 1v4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
  const title = team
    ? 'תוצאות היריבה'
    : (defense?'הגנה · PIR של השחקן שמולו':'התקפה · PIR של '+data.playerName);
  el.innerHTML = '<div class="sgh-heading"><h5>'+esc(title)+'</h5>'+
    '<button type="button" data-sgh-options aria-label="'+optionsLabel+'" aria-controls="'+optionsId+'" aria-expanded="'+Boolean(settings.options)+'">'+sliders+'</button></div>'+
    (points.length?grid(points,defense,upcomingTeam,settings.mode,team):
    '<p class="sgh-empty">'+(shared ?
      (loading?'בודק דקות משותפות בדוחות המשחק…':'אין דקות משותפות מאומתות למשחקים שנבחרו.') :
      data.season.length?'אין נתונים למדגם שנבחר.':'אין משחקים מתועדים בעונה זו.')+'</p>')+
    '<div class="sgh-options" id="'+optionsId+'"'+(settings.options?'':' hidden')+'>'+controls(settings,team,Boolean(gameWindow))+
    (team?'':'<div class="sgh-legend"><span data-tone="good"><i></i> '+(defense?'פחות מהרגיל':'מעל הממוצע')+'</span>'+
    '<span data-tone="near"><i></i> סביב הממוצע (עד 1)</span><span data-tone="bad"><i></i> '+(defense?'יותר מהרגיל':'מתחת לממוצע')+'</span></div>')+
    '<div class="sgh-summary">'+summary.map(([label,val]) => metric(label,val)).join('')+'</div>'+
    (shared && (loading || measuredRows.length < rows.length) ?
      '<p class="sgh-source">'+(loading?'בודק דקות משותפות בדוחות המשחק…':
        'אימות דקות משותפות זמין ל־'+measuredRows.length+' מתוך '+rows.length+' משחקים במדגם.')+'</p>' : '')+
    (!team && !defense && data.missing?'<p class="sgh-source">בוקס סקור חסר ל־'+data.missing+' משחקים.</p>':'')+
    '</div><div class="sgh-detail" hidden dir="rtl"></div>';
  const strip = el.querySelector('.sgh-scroll');
  if (strip) strip.scrollLeft = priorScroll ?? strip.scrollWidth;
  el.onchange = event => {
    const key = event.target.dataset.sghFilter;
    if (!key) return;
    settings[key] = event.target.value;
    renderChart(el,data,upcomingTeam,defense,settings,loading,false,scope,gameWindow);
    el.querySelector('[data-sgh-filter="'+key+'"]').focus({preventScroll:true});
  };
  let selected = null;
  const detail = el.querySelector('.sgh-detail');
  function close(restoreFocus) {
    selected?.setAttribute('aria-expanded','false');
    if (restoreFocus) selected?.focus({preventScroll:true});
    selected = null;
    detail.hidden = true;
  }
  function openDetail(button, focus) {
    close(false);
    selected = button;
    selected.setAttribute('aria-expanded','true');
    const point = points[Number(button.dataset.sghPoint)];
    detail.innerHTML = team ? teamGameDetail(point) : gameDetail(point,defense,settings.mode);
    detail.hidden = false;
    if (focus) detail.querySelector('[data-sgh-close]').focus({preventScroll:true});
  }
  el.onclick = event => {
    const toggle = event.target.closest('[data-sgh-options]');
    if (toggle) {
      settings.options = !settings.options;
      toggle.setAttribute('aria-expanded',String(settings.options));
      el.querySelector('.sgh-options').hidden = !settings.options;
      return;
    }
    const button = event.target.closest('[data-sgh-point]');
    if (event.target.closest('[data-sgh-close]') || (button && button===selected)) return close(true);
    if (button) openDetail(button,true);
  };
  const restore = activePoint && el.querySelector('[data-sgh-game="'+activePoint+'"]');
  if (restore) openDetail(restore,false);
  el.onkeydown = event => {
    if (event.key === 'Escape' && !detail.hidden) {
      event.stopPropagation();
      close(true);
    }
  };
}

function mount(root, player, upcomingTeam, settings, options = {}) {
  root.innerHTML = '<p class="sgh-loading" role="status">טוען משחקים מעונת 2026/27…</p>';
  historyRequest(player,(data,loading) => {
    if (!root.isConnected) return;
    if (!data) {
      root.innerHTML = '<p class="sgh-loading" role="status">נתוני המשחקים אינם זמינים כרגע.</p><button type="button" class="sgh-retry">נסה שוב</button>';
      root.querySelector('button').onclick = () => mount(root,player,upcomingTeam,settings,options);
      return;
    }
    renderCharts(root,data,upcomingTeam,settings,loading,options);
  });
}

function renderCharts(root,data,upcomingTeam,settings,loading = false,options = {}) {
  if (!root.querySelector('section')) {
    const controls = options.scopeControl ? '' : '<div class="sgh-controls">'+
      '<select aria-label="טווח דקות לשני הגרפים" data-sgh-scope>'+
      '<option value="shared">PIR בדקות המשותפות</option><option value="full">PIR במשחק המלא</option>'+
      '</select></div>';
    const navigation = options.sharedRange ? '<div class="ft-game-navigation" data-ft-game-navigation>'+
      '<button type="button" class="secondary" data-ft-newer>חדשים יותר</button>'+
      '<span data-ft-window role="status"></span>'+
      '<button type="button" class="secondary" data-ft-older>קודמים</button></div>'+
      '<p class="muted ft-scroll-note" data-ft-scroll-note hidden>אפשר לגלול את הגרפים הצידה למשחקים מוקדמים יותר.</p>' : '';
    root.innerHTML = controls+navigation+'<section class="sgh-card" aria-label="גרף התקפי"></section>'+
      '<section class="sgh-card" aria-label="גרף הגנתי"></section>';
  }
  const scope = options.scopeControl || root.querySelector('[data-sgh-scope]');
  scope.value = settings.scope;
  scope.onchange = () => {
    settings.scope = scope.value;
    renderCharts(root,data,upcomingTeam,settings,loading,options);
  };
  let gameWindow = null;
  if (options.sharedRange) {
    const total = data.season.length;
    const size = Number(settings.attack.range);
    const paged = Number.isFinite(size) && size > 0;
    const page = settings.gamePage || 0;
    const offset = paged ? page*size : 0;
    const end = total-offset;
    const start = paged ? Math.max(0,end-size) : 0;
    gameWindow = new Set(data.season.slice(start,end).map(game => game.code));
    const navigation = root.querySelector('[data-ft-game-navigation]');
    navigation.hidden = !paged || total<=size;
    root.querySelector('[data-ft-scroll-note]').hidden = paged || total<=5;
    if (!navigation.hidden) {
      const newer = navigation.querySelector('[data-ft-newer]');
      const older = navigation.querySelector('[data-ft-older]');
      navigation.querySelector('[data-ft-window]').textContent =
        'משחקים '+(offset+1)+'–'+(total-start)+' מתוך '+total;
      newer.disabled = page===0;
      older.disabled = start===0;
      const move = delta => {
        settings.gamePage = page+delta;
        renderCharts(root,data,upcomingTeam,settings,loading,options);
      };
      newer.onclick = () => move(-1);
      older.onclick = () => move(1);
    }
  }
  const [attack,defense] = root.querySelectorAll('.sgh-card');
  renderChart(attack,data,upcomingTeam,false,settings.attack,loading,attack.hasChildNodes(),settings.scope,gameWindow);
  renderChart(defense,data,upcomingTeam,true,settings.defense,loading,defense.hasChildNodes(),settings.scope,gameWindow);
}

function mountTeam(root,schedule,team,upcomingTeam,settings) {
  const season = [...C.scheduleGames(schedule,canonicalTeam).values()].flatMap(game => {
    if (game.homeScore === null || game.awayScore === null || game.homeScore === game.awayScore ||
        (game.home !== team && game.away !== team)) return [];
    const home = game.home === team;
    const scored = home ? game.homeScore : game.awayScore;
    const allowed = home ? game.awayScore : game.homeScore;
    const won = scored > allowed;
    return [{
      code:game.code, date:game.date, round:game.round, home,
      opponent:home?game.away:game.home, abbr:home?game.awayAbbr:game.homeAbbr,
      scored, allowed, result:won?'W':'L', value:won?1:0, tone:won?'good':'bad'
    }];
  }).sort((a,b) => a.date-b.date || a.code-b.code);
  root.innerHTML = '<section class="sgh-card sgh-results" aria-label="ניצחונות והפסדים של היריבה"></section>';
  renderChart(root.firstElementChild,{team,season},upcomingTeam,false,settings.attack,false);
}

window.SquadHistory = {mount,mountTeam,boxPlayers,settings:()=>({scope:'shared',attack:{mode:'raw',range:'all',venue:'all'},defense:{mode:'raw',range:'all',venue:'all'}})};
})();
