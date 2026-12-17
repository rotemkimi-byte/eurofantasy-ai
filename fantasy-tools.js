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
  const teamPicker = root.querySelector('[data-ft-team]');
  const scopeControl = root.querySelector('[data-ft-scope]');
  const status = root.querySelector('[data-ft-weak-status]');
  const historyHost = root.querySelector('[data-ft-weak-history]');
  const retry = root.querySelector('[data-ft-weak-retry]');
  const rankTable = root.querySelector('[data-ft-rank-table]');
  const rankBody = root.querySelector('[data-ft-rank-rows]');
  const rankStatus = root.querySelector('[data-ft-rank-status]');
  const rankMore = root.querySelector('[data-ft-rank-more]');
  const rankRetry = root.querySelector('[data-ft-rank-retry]');
  const options = new Map();
  const byPlayer = new Map();
  const pageSize = 36;
  let displayed = 0;
  let ranking = [];
  let leagueData;
  let openingRank = false;
  let openingPicker = false;
  let pendingPlayer;
  let view = 'league';
  let range = 'all';
  const settings = history.settings();

  function appendRanking() {
    const start = displayed;
    displayed += pageSize;
    rankBody.insertAdjacentHTML('beforeend',ranking.slice(start,displayed).map((row,index) => {
      const [rawName,team,jerseyNumber] = leagueData.players[row.code];
      const player = {name:reorderCommaName(rawName),team:canonicalTeam(team),jerseyNumber};
      const bar = ranking[0].points > 0 ? 100 * row.points/ranking[0].points : 0;
      return '<tr><td class="ft-rank-number">'+(start+index+1)+'</td><th scope="row">'+
        '<button type="button" class="ft-ranked-player" data-ft-ranked-player="'+esc(row.code)+'">'+
        '<span class="ft-rank-kit" aria-hidden="true">'+squadJersey(player)+'</span>'+
        '<span><strong>'+nameText(player)+'</strong><small><bdi>'+esc(player.team)+'</bdi></small></span>'+
        '</button></th><td class="ft-rank-points"><strong>'+format(row.points)+'</strong>'+
        '<span class="ft-rank-meter" aria-hidden="true"><i style="--fill:'+bar+'%"></i></span></td>'+
        '<td class="ft-rank-sample"><bdi>'+row.verified+'/'+row.games+'</bdi>'+
        '<small>'+format(row.minutes)+' דק׳</small></td></tr>';
    }).join(''));
    rankMore.hidden = displayed >= ranking.length;
  }

  function renderRanking() {
    if (!leagueData) return;
    ranking = Array.from(byPlayer,([code,events]) => {
      const selected = range === 'all' ? events : events.slice(-Number(range));
      const verified = selected.filter(row => row.length===4);
      return {code,points:average(verified.map(row => row[1])),games:selected.length,
        verified:verified.length,minutes:average(verified.map(row => row[3]/60))};
    }).filter(row => row.verified && leagueData.players[row.code])
      .sort((a,b) => b.points-a.points || b.verified-a.verified ||
        leagueData.players[a.code][0].localeCompare(leagueData.players[b.code][0]));
    displayed = 0;
    rankBody.replaceChildren();
    rankTable.hidden = !ranking.length;
    rankStatus.textContent = ranking.length ? '' : 'אין מספיק דקות משותפות מאומתות בטווח שנבחר.';
    appendRanking();
  }

  async function openRanking() {
    if (leagueData || openingRank) return;
    openingRank = true;
    rankRetry.hidden = true;
    rankStatus.textContent = 'טוען את דירוג הליגה…';
    try {
      const data = await window.loadGameData('player-weakness.json');
      if (data.season!=='E2026' || data.version!==1) throw Error('Invalid ranking data');
      const games = Object.entries(data.games).sort(([ca,a],[cb,b]) => a[2]-b[2] || Number(ca)-Number(cb));
      for (const [,game] of games) {
        for (const row of game[1]) {
          if (!byPlayer.has(row[0])) byPlayer.set(row[0],[]);
          byPlayer.get(row[0]).push(row);
        }
      }
      leagueData = data;
      renderRanking();
    } catch {
      rankStatus.textContent = 'דירוג הליגה אינו זמין כרגע.';
      rankRetry.hidden = false;
    } finally {
      openingRank = false;
    }
  }

  function showPlayer(force = false) {
    const player = options.get(picker.value);
    if (!player || (!force && player.id === historyHost.dataset.player && range === historyHost.dataset.range)) return;
    historyHost.dataset.player = player.id;
    historyHost.dataset.range = range;
    status.textContent = '';
    const charts = document.createElement('div');
    charts.className = 'sgh-root';
    historyHost.replaceChildren(charts);
    settings.scope = scopeControl.value;
    settings.attack.range = settings.defense.range = range;
    settings.gamePage = 0;
    scopeControl.onchange = () => { settings.scope = scopeControl.value; };
    history.mount(charts,player,null,settings,{scopeControl,sharedRange:true});
  }

  function populatePicker(selected = picker.value) {
    const team = teamPicker.value;
    const eligible = [...options.values()].filter(player => !team || player.team===team);
    const byName = (a,b) => a.name.localeCompare(b.name);
    eligible.sort(team ? byName : (a,b) =>
      (Number(b.price)||0)-(Number(a.price)||0) || byName(a,b));
    picker.replaceChildren(...eligible.map(player =>
      new Option(player.name+(!team && player.team ? ' · '+player.team : ''),player.id)));
    picker.disabled = !eligible.length;
    if (eligible.some(player => player.id===selected)) picker.value = selected;
    showPlayer();
  }

  function selectPendingPlayer() {
    const selected = options.get(pendingPlayer);
    pendingPlayer = null;
    if (selected && teamPicker.value && selected.team!==teamPicker.value) {
      teamPicker.value = selected.team || '';
    }
    populatePicker(selected?.id || picker.value);
  }

  async function openPicker() {
    if (options.size) {
      selectPendingPlayer();
      return;
    }
    if (openingPicker) return;
    openingPicker = true;
    retry.hidden = true;
    status.textContent = 'טוען את רשימת השחקנים…';
    try {
      const [schedule,logs] = await Promise.all([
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
          const knownTeam = market?.team || window.PlayerIdentity.resolve(row.name)?.currentTeam;
          options.set(id,{id,name:market?.name || reorderCommaName(row.name),
            team:knownTeam ? canonicalTeam(knownTeam) : '',price:market?.price});
        }
      }
      if (!options.size) {
        status.textContent = 'אין שחקנים עם משחקים מתועדים בעונה.';
        return;
      }
      const clubs = [...new Set([...options.values()].map(player => player.team).filter(Boolean))].sort();
      teamPicker.append(...clubs.map(team => new Option(team,team)));
      teamPicker.disabled = !clubs.length;
      selectPendingPlayer();
    } catch {
      status.textContent = 'רשימת השחקנים אינה זמינה כרגע.';
      retry.hidden = false;
    } finally {
      openingPicker = false;
    }
  }

  function switchView(next) {
    view = next;
    root.querySelector('#ftWeakLeague').hidden = view !== 'league';
    root.querySelector('#ftWeakPlayer').hidden = view !== 'player';
    for (const button of root.querySelectorAll('[data-ft-view]')) {
      button.setAttribute('aria-pressed',String(button.dataset.ftView===view));
    }
    if (view==='league') void openRanking();
    else void openPicker();
  }

  for (const button of root.querySelectorAll('[data-ft-view]')) {
    button.onclick = () => switchView(button.dataset.ftView);
  }
  for (const button of root.querySelectorAll('[data-ft-range]')) {
    button.onclick = () => {
      range = button.dataset.ftRange;
      for (const b of root.querySelectorAll('[data-ft-range]')) {
        b.setAttribute('aria-pressed',String(b===button));
      }
      renderRanking();
      if (view==='player') showPlayer(true);
    };
  }
  rankBody.onclick = event => {
    const button = event.target.closest('[data-ft-ranked-player]');
    if (!button) return;
    pendingPlayer = window.PlayerIdentity.key(leagueData.players[button.dataset.ftRankedPlayer][0]);
    switchView('player');
    const playerView = root.querySelector('[data-ft-view="player"]');
    playerView.focus({preventScroll:true});
    playerView.scrollIntoView({block:'nearest'});
  };
  rankMore.onclick = appendRanking;
  rankRetry.onclick = openRanking;
  retry.onclick = openPicker;
  picker.onchange = () => showPlayer();
  teamPicker.onchange = () => populatePicker();
  document.querySelector('[data-tab="playerWeakness"]').addEventListener('click',() => switchView(view));
  if (root.classList.contains('active')) void openRanking();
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
