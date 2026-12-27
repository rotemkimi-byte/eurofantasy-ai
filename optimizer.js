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

  let latestSquad;
  function showMessage(message, error = false) {
    latestSquad = null;
    output.innerHTML = `<p class="${error ? 'bad' : 'notice'}" role="${error ? 'alert' : 'status'}">${esc(message)}</p>`;
  }

  const ROLE_LABELS = { captain:'קפטן ×2', sixth:'שחקן שישי ×1', bench:'ספסל ×0.5' };
  function playerCard({ player, forecast, role }) {
    return squadCourtCard(player, [
      [clubNumber(forecast.expected), 'PIR לסגל'],
      [clubNumber(player.price), 'קרדיט']
    ], { role:ROLE_LABELS[role] || '', captain:role === 'captain' });
  }

  function renderSquad(result, candidates, coach, budgetCredits, coachCredits) {
    const selected = result.roster.map(({ id, role }) => ({ ...candidates.get(id), role }));
    const starters = selected.filter(({ role }) => role === 'captain' || role === 'starter');
    const cards = role => selected.filter(item => item.role === role).map(playerCard).join('');
    const total = Math.round(result.cost * 10) + coachCredits;

    output.innerHTML = `<div class="buildSquadSummary" role="status">
      <span>נקודות פנטזי צפויות <bdi>${clubNumber(result.score)}</bdi></span>
      <span>עלות כולל מאמן <bdi>${clubNumber(total / 10)} / ${clubNumber(budgetCredits / 10)}</bdi></span>
      <span>נשארו <bdi>${clubNumber((budgetCredits - total) / 10)}</bdi> קרדיט</span>
      <span title="גארדים–פורוורדים–סנטרים">מערך <bdi dir="ltr">${result.formation.join('–')}</bdi></span>
    </div>
    <p class="muted">הצפי משקלל את הסיכוי לשחק. נכללים רק שחקנים עם דקות מוכחות שמשחקם טרם התחיל.</p>
    <div class="squadCourt buildSquadCourt">
      <div class="squadCourtLines" aria-hidden="true"></div>
      <section class="buildSquadStarters">
        <h4>חמישייה</h4>
        ${squadCourtRows(starters, starters.map(({ player }) => player.pos), playerCard)}
      </section>
      <section class="buildSquadBench">
        <h4>ספסל</h4>
        <div class="buildSquadBenchGrid buildSquadBenchFour">${cards('bench')}</div>
      </section>
      <div class="superCourtSideline">
        <section><h4>שחקן שישי</h4>${cards('sixth')}</section>
        <section class="buildSquadCoach">
          <h4>מאמן</h4>
          ${squadCourtCard(coach, [[clubNumber(coach.price), 'קרדיט']], { coach:true })}
        </section>
      </div>
    </div>`;
  }

  let running = false;
  optimize = async function () {
    if (running) return;
    const budget = Number(budgetInput.value);
    if (!window.__weightedForecastReady || !players.some(p => p.pos === 'G' && model(p).weightedForecast)) {
      showMessage('נתוני הרוטציה עדיין לא זמינים. נסה שוב אחרי טעינת התחזיות.', true);
      return;
    }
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
        if (!forecast.squadEligible) return;
        const score = Number(forecast.squadExpected);
        const confidence = Number(forecast.confidence);
        if (!Number.isFinite(score) || !Number.isFinite(confidence) || confidence < threshold) return;
        pool.push({ id, position, cost, score, club: canonicalTeam(player.team) });
        candidates.set(id, { player, forecast });
      });
      if (!pool.length) {
        showMessage(players.some(p=>['G','F','C'].includes(p.pos)&&!model(p).closed)
          ?'אין שחקנים זמינים עם מספיק נתוני משחק שעוברים את המסננים.'
          :'כל משחקי המחזור כבר התחילו. בניית הסגל תתעדכן עם פתיחת המחזור הבא.', true);
        finish();
        return;
      }

      const response = await fetch('./optimizer-worker.js?v=2', { cache: 'no-store' });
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
            latestSquad = [result, candidates, coach, budgetCredits, coachCredits];
            renderSquad(...latestSquad);
          }
        } catch (error) {
          console.error('Could not display optimized squad', error);
          showMessage('לא ניתן להציג את הסגל. נסה שוב.', true);
        } finally {
          finish();
        }
      };
      worker.postMessage({ pool, budget: budgetCredits - coachCredits, coachClub: canonicalTeam(coach.team) });
    } catch (error) {
      console.error('Optimizer failed', error);
      showMessage('לא ניתן להפעיל את החישוב. רענן את האתר ונסה שוב.', true);
      finish();
    }
  };
  document.addEventListener('fantasy-player-media-ready', () => {
    if (latestSquad) renderSquad(...latestSquad);
  });
  button.onclick = optimize;
})();
