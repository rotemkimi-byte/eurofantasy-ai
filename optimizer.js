(() => {
  const button = document.getElementById('optBtn');
  const output = document.getElementById('optResult');
  const budgetInput = document.getElementById('budget');
  const coachSelect = document.getElementById('optCoach');
  const confidenceInput = document.getElementById('optConf');
  const excludeSelect = document.getElementById('excludeQ');
  if (!button || !output || !coachSelect) return;

  const coaches = COACHES.filter(coach => Number(coach.price) > 0)
    .sort((a, b) => Number(b.price) - Number(a.price));
  coachSelect.replaceChildren(...coaches.map(coach =>
    new Option(`${coach.name} · ${clubNumber(coach.price)}`, coach.name)
  ));

  function showMessage(message, error = false) {
    output.innerHTML = `<p class="${error ? 'bad' : 'notice'}" role="${error ? 'alert' : 'status'}">${esc(message)}</p>`;
  }

  function playerCard({ player, forecast }, showSeason = false) {
    const form = forecast.recentForm;
    const season = form?.latestSeason === 'E2026' ? form.season : null;
    const metrics = showSeason
      ? `<span><bdi>${clubNumber(season?.avgPir)}</bdi> PIR עונתי</span>
         <span><bdi>${clubNumber(season?.avgMinutes)}</bdi> דק׳</span>`
      : `<span><bdi>${clubNumber(forecast.expected)}</bdi> PIR צפוי</span>
         <span><bdi>${clubNumber(player.price)}</bdi> קרדיט</span>`;
    return `<article class="buildSquadPlayer">
      ${squadJersey(player)}
      <div class="buildSquadIdentity">
        <bdi>${esc(player.name)}</bdi>
        <small><bdi>${esc(canonicalTeam(player.team))}</bdi></small>
        <div class="buildSquadMetrics">${metrics}</div>
      </div>
    </article>`;
  }

  function renderSquad(result, candidates, coach, budgetCredits, coachCredits) {
    const selected = result.selected.map(id => candidates.get(id))
      .sort((a, b) => b.forecast.expected - a.forecast.expected);
    const positions = SQUAD_SLOTS.slice(0, 5).map(([position]) => position);
    const bench = [...selected];
    const starters = positions.map(position =>
      bench.splice(bench.findIndex(({ player }) => player.pos === position), 1)[0]
    );
    const total = Math.round(result.cost * 10) + coachCredits;

    output.innerHTML = `<div class="buildSquadSummary" role="status">
      <span>עלות כולל מאמן <bdi>${clubNumber(total / 10)} / ${clubNumber(budgetCredits / 10)}</bdi></span>
      <span>נשארו <bdi>${clubNumber((budgetCredits - total) / 10)}</bdi> קרדיט</span>
      <span>PIR צפוי לשחקנים <bdi>${clubNumber(result.score)}</bdi></span>
    </div>
    <div class="squadCourt buildSquadCourt">
      <div class="squadCourtLines" aria-hidden="true"></div>
      <section class="buildSquadStarters">
        <h4>חמישייה</h4>
        ${squadCourtRows(starters, positions, item => playerCard(item))}
      </section>
      <section class="buildSquadBench">
        <h4>ספסל</h4>
        <div class="buildSquadBenchGrid">${bench.map(item => playerCard(item, true)).join('')}</div>
      </section>
      <section class="buildSquadCoach">
        <h4>מאמן</h4>
        <div class="buildSquadPlayer">
          ${squadJersey(coach, true)}
          <div class="buildSquadIdentity">
            <bdi>${esc(coach.name)}</bdi>
            <small><bdi>${esc(canonicalTeam(coach.team))}</bdi></small>
            <div class="buildSquadMetrics"><span><bdi>${clubNumber(coach.price)}</bdi> קרדיט</span></div>
          </div>
        </div>
      </section>
    </div>`;
  }

  let running = false;
  optimize = async function () {
    if (running) return;
    const budget = Number(budgetInput.value);
    const threshold = Number(confidenceInput.value);
    const exclude = excludeSelect.value === 'yes';
    const coach = coaches.find(item => item.name === coachSelect.value);
    if (!Number.isFinite(budget) || budget <= 0 || confidenceInput.value === '' ||
        !Number.isFinite(threshold) || threshold < 0 || threshold > 100) {
      showMessage('הזן תקציב חיובי וסף איכות בין 0 ל־100.', true);
      return;
    }
    if (!coach) {
      showMessage('בחר מאמן לסגל.', true);
      return;
    }
    const budgetCredits = Math.floor(budget * 10 + 1e-6);
    const coachCredits = Math.round(Number(coach.price) * 10);
    if (budgetCredits <= coachCredits) {
      showMessage('התקציב צריך להספיק למאמן ולעשרה שחקנים.', true);
      return;
    }

    const controls = [button, coachSelect, budgetInput, confidenceInput, excludeSelect];
    running = true;
    controls.forEach(control => { control.disabled = true; });
    button.textContent = 'מחשב סגל…';
    showMessage('מכין תחזיות ובודק תקציב…');
    let worker;
    let url;
    const finish = () => {
      worker?.terminate();
      if (url) URL.revokeObjectURL(url);
      running = false;
      controls.forEach(control => { control.disabled = false; });
      button.textContent = 'בנה סגל';
    };

    try {
      await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
      const pool = [];
      const candidates = new Map();
      players.forEach((player, id) => {
        const position = ['G', 'F', 'C'].indexOf(player.pos);
        const cost = Math.round(Number(player.price) * 10);
        if (position < 0 || !Number.isFinite(cost) || cost <= 0 ||
            player.status === 'out' || (exclude && player.status === 'questionable')) return;
        const forecast = model(player);
        const score = Number(forecast.expected);
        const confidence = Number(forecast.confidence);
        if (!Number.isFinite(score) || !Number.isFinite(confidence) || confidence < threshold) return;
        pool.push({ id, position, cost, score });
        candidates.set(id, { player, forecast });
      });
      if (!pool.length) {
        showMessage('אין שחקנים שעוברים את המסננים. נסה להוריד את סף איכות הנתונים.', true);
        finish();
        return;
      }

      const response = await fetch('./optimizer-worker.js?v=1', { cache: 'no-store' });
      if (!response.ok) throw new Error('Optimizer worker load failed');
      url = URL.createObjectURL(new Blob([await response.text()], { type: 'text/javascript' }));
      worker = new Worker(url);
      worker.onerror = () => {
        showMessage('החישוב נכשל. רענן את האתר ונסה שוב.', true);
        finish();
      };
      worker.onmessage = ({ data: message }) => {
        if (message.type === 'progress') {
          showMessage(`מחפש סגל מתוך ${pool.length} שחקנים… ${message.value}%`);
          return;
        }
        try {
          const result = message.result;
          if (message.type === 'error') {
            showMessage('החישוב נכשל. נסה שוב עם תקציב אחר.', true);
          } else if (result.error === 'budget') {
            showMessage(`הסגל הזול ביותר שעובר את המסננים עולה ${clubNumber(result.minimum + coachCredits / 10)} קרדיט כולל המאמן. הגדל את התקציב, בחר מאמן זול יותר או הורד את סף האיכות.`, true);
          } else if (result.error === 'positions') {
            const [guards, forwards, centers] = result.counts;
            showMessage(`המסננים השאירו ${guards} גארדים, ${forwards} פורוורדים ו־${centers} סנטרים. נדרשים 4, 4 ו־2 בהתאמה.`, true);
          } else if (result.error) {
            showMessage('לא נמצא סגל במסגרת הזאת. נסה לשנות את התקציב או את סף האיכות.', true);
          } else {
            renderSquad(result, candidates, coach, budgetCredits, coachCredits);
          }
        } catch (error) {
          console.error('Could not display optimized squad', error);
          showMessage('לא ניתן להציג את הסגל. נסה שוב.', true);
        } finally {
          finish();
        }
      };
      worker.postMessage({ pool, budget: budgetCredits - coachCredits });
    } catch (error) {
      console.error('Optimizer failed', error);
      showMessage('לא ניתן להפעיל את החישוב. רענן את האתר ונסה שוב.', true);
      finish();
    }
  };
  button.onclick = optimize;
})();
