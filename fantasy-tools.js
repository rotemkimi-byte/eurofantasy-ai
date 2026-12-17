(() => {
'use strict';

const history = window.SquadHistory;
const core = window.SquadHistoryCore;
const number = new Intl.NumberFormat('he-IL', {maximumFractionDigits:1});
const format = value => Number.isFinite(value) ? number.format(value) : '—';
const average = values => {
  const valid = values.filter(Number.isFinite);
  return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : null;
};
const profile = (player, body, className) => window.PlayerAnalysis.control({
  name:player.name, team:player.team, playerCode:player.code
}, body, className);
const nameText = player => '<bdi>'+esc(player.name)+'</bdi>';
const positions = {G:'גארד', F:'פורוורד', C:'סנטר'};
const metrics = {
  pir:'PIR', points:'נקודות', rebounds:'ריבאונדים', assists:'אסיסטים',
  steals:'חטיפות', blocks:'חסימות', made3:'שלשות', drawn:'עבירות שסחט'
};

function mountWeakness() {
  const root = document.getElementById('playerWeakness');
  const picker = root.querySelector('[data-ft-player]');
  const scopeControl = root.querySelector('[data-ft-scope]');
  const status = root.querySelector('[data-ft-weak-status]');
  const table = root.querySelector('[data-ft-weak-table]');
  const body = root.querySelector('[data-ft-weak-rows]');
  const scopeNote = root.querySelector('[data-ft-weak-scope]');
  const historyHost = root.querySelector('[data-ft-weak-history]');
  const retry = root.querySelector('[data-ft-weak-retry]');
  const options = new Map();
  let opening = false;

  function renderTable(data, loading, scope) {
    const shared = scope === 'shared';
    const attacks = new Map(data?.attack.map(row => [row.code,row]));
    const rivals = new Map();
    for (const row of data?.defense ?? []) {
      const against = shared ? row.shared : row;
      if (!Number.isFinite(against?.metrics.points)) continue;
      const attack = attacks.get(row.code);
      const own = shared ? attack?.shared : attack;
      const samples = rivals.get(row.rival.code) || [];
      samples.push({rival:row.rival, points:against.metrics.points, pir:against.pir,
        minutes:shared ? row.overlap / 60 : row.minutes, ownPoints:own?.metrics.points, ownPir:own?.pir});
      rivals.set(row.rival.code,samples);
    }
    const ranking = [...rivals.values()].map(samples => {
      const means = Object.fromEntries(['points','minutes','pir','ownPoints','ownPir'].map(key =>
        [key,average(samples.map(sample => sample[key]))]));
      return {...means, rival:samples.at(-1).rival, games:samples.length};
    }).sort((a,b) => b.points-a.points || b.games-a.games || a.rival.name.localeCompare(b.rival.name));
    table.hidden = !ranking.length;
    body.innerHTML = ranking.map(row => '<tr><th scope="row">'+
      profile(row.rival,nameText(row.rival),'ft-table-player')+'</th>'+
      [row.games,row.minutes,row.points,row.pir,row.ownPoints,row.ownPir].map(value =>
        '<td>'+format(value)+'</td>').join('')+'</tr>').join('');
    scopeNote.textContent = shared
      ? 'ממוצעים למשחק בדקות המשותפות עם היריב שזוהה בעמדה. סדר הטבלה לפי נקודות היריב.'
      : 'ממוצעים למשחק מלא מול היריב שזוהה בעמדה. עמודת הדקות מציגה את דקות היריב.';
    status.textContent = loading && shared ? 'בודק דקות משותפות בדוחות המשחק…' :
      !data ? '' : ranking.length ? '' : shared ? 'אין נתוני קליעה מאומתים בדקות משותפות לשחקן הזה.' :
        'אין מאצ׳אפים מתועדים לשחקן הזה.';
  }

  function showPlayer() {
    const player = options.get(picker.value);
    if (!player) return;
    if (player.id === historyHost.dataset.player) return;
    historyHost.dataset.player = player.id;
    table.hidden = true;
    status.textContent = '';
    const charts = document.createElement('div');
    charts.className = 'sgh-root';
    historyHost.replaceChildren(charts);
    const settings = history.settings();
    settings.scope = scopeControl.value;
    scopeControl.onchange = () => { settings.scope = scopeControl.value; };
    history.mount(charts,player,null,settings,{scopeControl,onUpdate:renderTable});
  }

  async function open() {
    if (options.size || opening) return;
    opening = true;
    retry.hidden = true;
    status.textContent = 'טוען את רשימת השחקנים…';
    try {
      const [schedule, logs] = await Promise.all([
        lastThreeFetch('./data/context/E2026-schedule.json'),
        lastThreeFetch('./data/euroleague-live-E2026.json')
      ]);
      const fixtures = core.scheduleGames(schedule,canonicalTeam);
      const played = core.gameLogs(logs,fixtures,window.PlayerIdentity.key);
      const pool = new Map(players.map(player => [window.PlayerIdentity.key(player.name),player]));
      for (const game of Object.values(logs.games || {})) {
        if (!fixtures.has(game.gameCode)) continue;
        for (const row of game.rows || []) {
          if (row.season !== 'E2026' || !row.name || !(Number(row.minutes)>0)) continue;
          const id = window.PlayerIdentity.key(row.name);
          if (!played.has(id) || options.has(id)) continue;
          const market = pool.get(id);
          options.set(id,{id,name:market?.name || reorderCommaName(row.name),team:market?.team,price:market?.price});
        }
      }
      const ordered = [...options.values()].sort((a,b) =>
        (Number(b.price)||0)-(Number(a.price)||0) || a.name.localeCompare(b.name));
      if (!ordered.length) {
        status.textContent = 'אין שחקנים עם משחקים מתועדים בעונה.';
        return;
      }
      picker.replaceChildren(...ordered.map(p => new Option(p.name+(p.team ? ' · '+p.team : ''),p.id)));
      picker.disabled = false;
      showPlayer();
    } catch {
      status.textContent = 'רשימת השחקנים אינה זמינה כרגע.';
      retry.hidden = false;
    } finally {
      opening = false;
    }
  }
  retry.onclick = open;
  picker.onchange = showPlayer;
  document.querySelector('[data-tab="playerWeakness"]').addEventListener('click',open);
  if (root.classList.contains('active')) void open();
}

function mountLeaders() {
  const root = document.getElementById('roundLeaders');
  const round = root.querySelector('[data-ft-round]');
  const position = root.querySelector('[data-ft-position]');
  const metric = root.querySelector('[data-ft-metric]');
  const list = root.querySelector('[data-ft-leaders]');
  const status = root.querySelector('[data-ft-round-status]');
  const retry = root.querySelector('[data-ft-round-retry]');
  let games = [];
  let scheduled = [];
  let rows = [];
  let request = 0;
  metric.replaceChildren(...Object.entries(metrics).map(([key,label]) => new Option(label,key)));

  function leaderboardCard(player, index, key, read) {
    const photo = playerCardImageUrl(player.photo) || playerCardImageUrl(playerCardProfile(player)?.photo);
    const image = photo ? '<img src="'+esc(photo)+'" alt="" loading="lazy" decoding="async">' : '';
    const identity = '<span class="ft-card-person"><strong>'+nameText(player)+'</strong><small><bdi>'+
      esc(player.team)+'</bdi>'+(positions[player.pos] ? ' · '+positions[player.pos] : '')+'</small></span>';
    return '<li class="ft-leader">'+profile(player,
      '<span class="ft-card-rank" aria-label="מקום '+(index+1)+'">'+(index+1)+'</span>'+
      '<span class="ft-card-portrait">'+image+(typeof squadJersey==='function' ? squadJersey({...player,photo:null}) : '')+'</span>'+
      identity,'ft-card-identity')+
      '<div class="ft-card-value"><strong>'+format(read(player))+'</strong><small>'+metrics[key]+'</small></div>'+
      '<div class="ft-card-meta">'+(key==='pir' ? format(player.metrics.points)+' נק׳' : 'PIR '+format(player.pir))+
      ' · '+format(player.seconds/60)+' דק׳</div></li>';
  }

  function render() {
    const key = metric.value;
    const read = player => key==='pir' ? player.pir : player.metrics[key];
    const top = rows.filter(player => (position.value==='all' || position.value===player.pos) && Number.isFinite(read(player)))
      .sort((a,b) => read(b)-read(a) || (b.pir??-Infinity)-(a.pir??-Infinity) || a.name.localeCompare(b.name))
      .slice(0,5);
    list.innerHTML = top.map((player,index) => leaderboardCard(player,index,key,read)).join('');
    if (rows.length && !top.length) list.innerHTML = '<li class="ft-empty">אין תוצאות בסינון שנבחר.</li>';
  }

  async function showRound() {
    const id = ++request;
    const selected = Number(round.value);
    const fixtures = games.filter(game => game.round===selected);
    const total = scheduled.filter(game => game.round===selected).length;
    rows = [];
    list.replaceChildren();
    retry.hidden = true;
    status.textContent = 'טוען נתוני מחזור '+selected+'…';
    const boxes = await Promise.allSettled(fixtures.map(game => history.boxPlayers(game)));
    if (id !== request) return;
    const available = boxes.flatMap(box => box.status==='fulfilled' ? [box.value] : []);
    rows = available.flat();
    if (!available.length) {
      status.textContent = 'נתוני המשחקים במחזור אינם זמינים כרגע.';
    } else {
      status.textContent = available.length===total ? '' :
        'הדירוג מבוסס על '+available.length+' מתוך '+total+' משחקים במחזור.';
    }
    retry.hidden = available.length===fixtures.length;
    render();
  }

  async function open() {
    retry.hidden = true;
    try {
      const schedule = await window.loadGameData('context/E2026-schedule.json');
      scheduled = [...new Map((schedule.data || []).filter(game =>
        game.season?.code==='E2026' && Number.isInteger(game.gameCode) && Number.isInteger(game.round))
        .map(game => [game.gameCode,game])).values()];
      games = [...core.scheduleGames(schedule,canonicalTeam).values()].filter(game =>
        Number.isInteger(game.round) && game.homeScore !== null && game.awayScore !== null &&
        game.homeScore !== game.awayScore);
      const rounds = [...new Set(games.map(game => game.round))].sort((a,b) => b-a);
      if (!rounds.length) {
        status.textContent = 'אין עדיין משחקים שהסתיימו.';
        return;
      }
      const saved = round.value;
      round.replaceChildren(...rounds.map(value => new Option('מחזור '+value,String(value))));
      if (rounds.includes(Number(saved))) round.value = saved;
      round.disabled = false;
      await showRound();
    } catch {
      status.textContent = 'לוח המשחקים אינו זמין כרגע.';
      retry.hidden = false;
    }
  }
  round.onchange = showRound;
  position.onchange = metric.onchange = render;
  retry.onclick = open;
  document.querySelector('[data-tab="roundLeaders"]').addEventListener('click',open);
  if (root.classList.contains('active')) void open();
}

mountWeakness();
mountLeaders();
})();
