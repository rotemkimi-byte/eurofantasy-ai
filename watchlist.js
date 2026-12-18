(() => {
  'use strict';
  const key = 'efa2_watchlist_E2026';
  const root = document.getElementById('watchlistRows');
  const section = root.closest('section');
  function updateProfile() {
    document.querySelector('[data-watch-toggle]')?.dispatchEvent(new Event('watchlist-change'));
  }
  const stableKey = p => window.PlayerIdentity.key(p.name);
  const records = () => {
    const stored = cachedValue(key, []);
    return Array.isArray(stored) ? stored : [];
  };
  const find = (entry, pool) => entry && pool.find(p => stableKey(p) === entry.id || p.name === entry.name);
  const has = player => records().some(entry => find(entry, [player]));
  const number = v => v == null || v === '' || !Number.isFinite(Number(v)) ? '—' : Number(v).toFixed(1);
  const stat = (label, value, primary = false) =>
    `<div${primary ? ' class="watchlistPir"' : ''}><dt>${label}</dt><dd><bdi>${number(value)}</bdi></dd></div>`;
  const image = url => url
    ? `<img src="${esc(url)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
    : '';

  function playerIdentity(player, team, i) {
    const name = reorderCommaName(player.name);
    const photo = playerCardImageUrl(playerCardProfile(player)?.photo);
    const crest = playerCardCrests.get(team);
    return `<button type="button" class="watchlistPlayer" data-watch-profile="${i}" aria-label="פרופיל ${esc(name)}">
      <span class="watchlistPortrait" aria-hidden="true">${squadJersey(player)}${image(photo)}</span>
      <span class="watchlistIdentity">
        <b class="watchlistName"><bdi>${esc(name)}</bdi></b>
        <span class="watchlistClub">${image(crest)}<bdi>${esc(team || 'קבוצה לא זמינה')}</bdi></span>
        <span class="watchlistMeta">
          ${player.pos ? `<bdi class="watchlistPosition">${esc(player.pos)}</bdi>` : ''}
          <span class="watchlistStatus" data-status="${esc(player.status)}">${esc(statusText(player.status))}</span>
        </span>
      </span>
    </button>`;
  }

  function render() {
    const saved = records();
    root.innerHTML = saved.length ? saved.map((entry, i) => {
      const player = find(entry, players);
      const x = player ? model(player) : null;
      const team = player ? canonicalTeam(player.team) : '';
      const [, color, ink] = TEAM_KITS[team] || ['', '#64748b', '#ffffff'];
      const accent = color === '#fff' || color === '#ffffff' || color === '#f7f7f7' ? ink : color;
      return `<article class="watchlistRow" style="--watch-club:${color};--watch-accent:${accent}">
        ${player ? playerIdentity(player, team, i) : `<div class="watchlistUnavailable">
          <b class="watchlistName"><bdi>${esc(entry.name)}</bdi></b><small>כרגע מחוץ לשוק</small>
        </div>`}
        <button type="button" class="secondary watchlistRemove" data-watch-remove="${i}"
          aria-label="הסר את ${esc(player?.name || entry.name)} מהשמורים" title="הסר מהשמורים">
          <span aria-hidden="true">×</span>
        </button>
        <dl class="watchlistMetrics">${stat('PIR לסגל', x?.playProbability==null?null:x.squadExpected, true)}${stat('קרדיט', player?.price)}${stat('דקות צפויות', x?.minutes)}</dl>
      </article>`;
    }).join('') : '<p class="muted">אפשר לשמור שחקנים למעקב מתוך פרופיל השחקן.</p>';
  }

  function save(saved) {
    if (!cacheValue(key, JSON.stringify(saved))) return false;
    render();
    updateProfile();
    return true;
  }

  window.FantasyWatchlist = {
    has,
    toggle(player) {
      const saved = records();
      return save(has(player) ? saved.filter(entry => !find(entry, [player])) :
        [{id:stableKey(player), name:player.name}, ...saved]);
    }
  };
  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const saved = records();
    if (button.dataset.watchProfile !== undefined) {
      const player = find(saved[Number(button.dataset.watchProfile)], players);
      if (player) window.PlayerAnalysis.open(player);
    } else if (button.dataset.watchRemove !== undefined) {
      const index = Number(button.dataset.watchRemove);
      if (save(saved.filter((_, i) => i !== index))) {
        (root.querySelectorAll('[data-watch-remove]')[Math.min(index, saved.length - 2)] || section).focus();
      }
    }
  });
  root.addEventListener('error', event => {
    if (event.target.matches('.watchlistPortrait img,.watchlistClub img')) event.target.remove();
  }, true);
  document.querySelector('[data-tab="watchlist"]').addEventListener('click', render);
  for (const event of ['fantasy-live-updated', 'fantasy-player-media-ready']) {
    document.addEventListener(event, () => { if (section.classList.contains('active')) render(); });
  }
  window.addEventListener('storage', event => {
    if (event.key !== key) return;
    render();
    updateProfile();
  });
  render();
})();
