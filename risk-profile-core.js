(function (root) {
'use strict';
const node = typeof module === 'object' && module.exports;
const M = node ? require('./dna-player-core.js') : root.PlayerDnaMetrics;
const D = node ? require('./dna-core.js') : root.DnaCore;
const T = node ? require('./team-metrics-core.js') : root.TeamMetricsCore;
const F = node ? require('./free-throws.js') : root.FreeThrowsCore;
const A = node ? require('./advanced-player-core.js') : root.AdvancedPlayerCore;
const U = node ? require('./usage-core.js') : root.UsageCore;
const season = 'E2026';
const version = 1;
const finite = Number.isFinite;
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
const clamp = (x, low, high) => Math.min(high, Math.max(low, x));
const difference = (a, b) => finite(a) && finite(b) ? a - b : null;
const positions = {G:'Guard', F:'Forward', C:'Center'};
const metrics = [...M.catalog, ...M.addedMetrics];
const spec = new Map(metrics.map(m => [m.id,m]));
const endpoints = ['low','miss5','miss10'];
const outcome = {
 low: (actual) => actual <= 10,
 miss5: (actual, expected) => actual <= expected - 5,
 miss10: (actual, expected) => actual <= expected - 10
};

const families = {
 stability: ['pirStability','pirVar','pirGap'],
 line: ['ftPoints','lineFit'],
 zones: ['threePoints','paintPoints','matchFit'],
 possession: ['missPct','tovPct'],
 position: ['pirWeakness','positionLow','peerLow','pace'],
 rotation: ['minuteGap','minVar','minutesDependence','usageTrend','absenceEffect','availability'],
 calendar: ['venueGap','daysOff','weekMinutes']
};
const featureIds = Object.values(families).flat();
const factorLabels = {
 pirGap:['ממוצע PIR לעומת התחזית','PIR'], minuteGap:['פער דקות ביחס לממוצע','דק׳'], lineFit:['התאמת הגעה לקו מול היריבה','נק׳ אחוז'],
 positionLow:['10 PIR ומטה מול היריבה','%'], peerLow:['10 PIR ומטה לפרופילים דומים','%'],
 usageTrend:['שינוי ב־Usage','נק׳ אחוז'], absenceEffect:['השפעת היעדרות חבר מרכזי','PIR ל־40 דק׳'],
 availability:['סטטוס שחקן',''], venueGap:['פער PIR בבית או בחוץ','PIR'],
 daysOff:['זמן מהמשחק האחרון','ימים'], weekMinutes:['דקות בשבעת הימים שלפני המשחק','דק׳'],
 fta:['ניסיונות עונשין למשחק',''], turnovers:['איבודים למשחק','']
};

function prepare(official, advanced, asOf, options = {}) {
 const context = M.seasonContext(official, advanced, asOf, options);
 // Use the core's verified fixtures as the common boundary for the team tools.
 const teamData = {...official, players:official?.players || {}, teamResults:[...context.games.values()]};
 const teamModel = D.build(teamData, context.events, T, asOf, options.teamEvents);
 const byName = new Map();
 for (const record of context.players.values()) {
  const key = D.key(record);
  if (!byName.has(key)) byName.set(key, []);
  byName.get(key).push(record);
 }
 const rivals = M.buildRivals(context);
 const foulRates = [...rivals.values()].map(r => r.rows)
  .filter(r => r.length && r.every(g => finite(g.own?.foulsCommited) && g.minutes > 0))
  .map(r => 40*r.reduce((s,g) => s+g.own.foulsCommited,0)/r.reduce((s,g) => s+g.minutes,0));
 return {context, teamModel, byName, rivals, leagueFouls:mean(foulRates), profiles:new Map(),
  peerProfiles:new Map(), venueRivals:new Map(), matchupBenchmarks:new Map(), positionProfiles:new Map()};
}

function reportFor(data, record, team, position) {
 const key = record.id + '|' + team + '|' + position;
 if (!data.profiles.has(key)) {
  data.profiles.set(key, M.summarize({...record, team, position}, data.context));
 }
 const report = data.profiles.get(key);
 return {...report, stats:{...report.stats}, position:positions[position] || report.position};
}

function describe(data, player, fixture, forecast) {
 const record = data.byName.get(D.key(player));
 const p = record?.length === 1 ? record[0] : {id:null};
 const report = reportFor(data, p, player.team, player.pos);
 const {games, stats} = report;
 const {opponent, home, neutral, start} = fixture;
 const venue = neutral || typeof home!=='boolean' ? 'all' : home ? 'away' : 'home';
 if (!data.venueRivals.has(venue)) data.venueRivals.set(venue, M.buildRivals(data.context,{venue}));
 M.opponentReport(report,data.context,data.rivals,opponent,player.team,data.teamModel);
 // Matchup features use the opponent's full season. The venue split stays
 // available as supporting evidence, with its own sample.
 const venueReport = {...report, stats:{...stats}};
 M.opponentReport(venueReport,data.context,data.venueRivals.get(venue),opponent,player.team,data.teamModel,{venue});
 const rows = {};
 const set = (id,value,count,unit,details = [], total = count) => {
  const [label, fallbackUnit] = factorLabels[id] || [spec.get(id)?.label,spec.get(id)?.unit];
  if (finite(value) && count > 0) rows[id] = {id,label,value,count,total,unit:unit ?? fallbackUnit,details};
 };
 for (const m of metrics) {
  const s = stats[m.id];
  if (s) set(m.id,s.value,s.count,m.unit,s.details || [],s.total);
  if (rows[m.id] && finite(s.rank)) rows[m.id].rank = s.rank;
 }
 const minutes = mean(games.map(g => g.minutes));
 const ft = F.summary(games), neg = A.negative(games);
 set('fta',ft.fta,ft.coverage[0],'');
 set('turnovers',neg.turnovers.mean,neg.turnovers.covered,'');
 const opponentRows = data.context.positional.get(opponent+'|'+report.position) || [];
 const regulars = opponentRows.filter(g => g.minutes >= 20);
 const cohort = (id,list,details) => {
  const low = list.filter(g => g.stats.valuation <= 10).length;
  if (list.length) set(id,100*low/list.length,list.length,'%',[[details,low+' מתוך '+list.length,'']]);
 };
 cohort('positionLow',regulars,'הופעות בעמדה ב־20 דקות ומעלה');
 if (rows.pirWeakness && finite(venueReport.stats.pirWeakness?.value) && !neutral) {
  rows.pirWeakness.details = [[home?'כשהיריבה שיחקה בחוץ':'כשהיריבה שיחקה בבית',
   venueReport.stats.pirWeakness.value,'PIR ל־40 דק׳'],['משחקי יריבה בפיצול',venueReport.stats.pirWeakness.count,'']];
 }
 // Compare players by position, minute role and scoring mix known at the cutoff.
 // Leave out their games versus this opponent when describing their style.
 if (games.length >= 3 && finite(stats.ftPoints?.value) && finite(stats.threePoints?.value)) {
  const nearest = [];
  for (const peer of data.context.players.values()) {
   if (peer.id === p.id) continue;
   const against = regulars.filter(g => peer.games.includes(g));
   if (!against.length) continue;
   const other = peer.games.filter(g => g.minutes > 0 && g.opponent !== opponent);
   if (other.length < 3) continue;
   const peerKey = peer.id+'|'+opponent;
   if (!data.peerProfiles.has(peerKey)) data.peerProfiles.set(peerKey,
    M.summarize({...peer,team:other[0].team},{...data.context,players:new Map([[peer.id,{...peer,games:other}]])}));
   const comparison = data.peerProfiles.get(peerKey);
   const ftShare = comparison.stats.ftPoints.value, threeShare = comparison.stats.threePoints.value;
   if (!finite(ftShare) || !finite(threeShare)) continue;
   const role = mean(comparison.games.map(g => g.minutes));
   const distance = Math.hypot((role-minutes)/10,(ftShare-stats.ftPoints.value)/20,
    (threeShare-stats.threePoints.value)/25);
   nearest.push({distance,against,id:peer.id});
  }
  nearest.sort((a,b) => a.distance-b.distance || a.id.localeCompare(b.id));
  cohort('peerLow',nearest.slice(0,5).flatMap(p => p.against),'עד חמישה דומים בעמדה, בדקות ובתמהיל קליעה');
 }
 const fouls = stats.allowedFouls, league = data.leagueFouls;
 if (fouls?.count && finite(stats.ftPoints?.value) && league > 0) {
  set('lineFit',stats.ftPoints.value*(fouls.value/league-1),fouls.count,
   'נק׳ אחוז',[['עבירות יריבה ל־40 דקות',fouls.value,''],['ממוצע קבוצות',league,'']]);
 }
 set('minuteGap',difference(forecast.minutes,minutes),games.length,'דק׳',[['ממוצע עונתי',minutes,'דק׳']]);
 if (games.length >= 6) {
  const recent = U.summarize(games.slice(0,3)).regular, prior = U.summarize(games.slice(3)).regular;
  if (recent.covered === 3 && prior.covered === games.length-3) {
   set('usageTrend',difference(recent.value,prior.value),games.length,'נק׳ אחוז',
    [['שלוש הופעות אחרונות',recent.value,'%'],['יתר ההופעות',prior.value,'%']]);
  }
 }
 const absent = forecast.missingStars || [];
 const mate = stats.teammateDependence;
 if (mate?.details?.length && absent.some(name => D.key(name) === D.key(mate.details[0][0].split(' · ')[0]))) {
  set('absenceEffect',mate.value,mate.count,'PIR ל־40 דק׳',mate.details);
 }
 if (['active','questionable','out'].includes(player.status)) {
  set('availability',player.status==='active'?0:1,1,'',
   [[player.status==='questionable'?'בספק':player.status==='out'?'בחוץ':'כשיר','עדכון סגל','']]);
 }
 const pirs = games.filter(g => finite(g.stats.valuation));
 const seasonPir = mean(pirs.map(g => g.stats.valuation));
 set('pirGap',difference(seasonPir,forecast.expected),pirs.length,'PIR',[['PIR ממוצע',seasonPir,'']]);
 const sameVenue = pirs.filter(g => !g.neutral && g.home === home);
 if (!neutral && sameVenue.length >= 2) {
  const inVenue = mean(sameVenue.map(g => g.stats.valuation));
  set('venueGap',difference(inVenue,seasonPir),sameVenue.length,'PIR',
   [[home?'ממוצע בית':'ממוצע חוץ',inVenue,'PIR']]);
 }
 if (games.length && finite(start)) {
  const day = 86400000;
  set('daysOff',(start-Date.parse(games[0].date))/day,1,'ימים');
  const week = games.filter(g => start-Date.parse(g.date) <= 7*day);
  set('weekMinutes',week.reduce((s,g) => s+g.minutes,0),games.length,'דק׳',
   [['הופעות בשבוע שלפני המשחק',week.length,'']]);
 }
 const values = Object.fromEntries(featureIds.map(id => [id,rows[id]?.value ?? null]));
 for (const id of ['positionLow','peerLow']) if ((rows[id]?.count || 0)<3) values[id]=null;
 return {rows,values,games:games.length,dna:stats,averageMinutes:minutes,seasonPir};
}

// Only indicators with a defined comparison and enough coverage earn a row.
const peerCopy = {
 ts:['shooting','הקליעה שלו יעילה ביחס לעמדה','יעילות הקליעה שלו נמוכה ביחס לעמדה'],
 efg:['shooting','הוא מייצר ערך גבוה מזריקות השדה','יעילות זריקות השדה שלו נמוכה ביחס לעמדה'],
 rimAccuracy:['shooting','הוא מסיים טוב ליד הסל ביחס לעמדה','הוא מתקשה לסיים ליד הסל ביחס לעמדה'],
 midAccuracy:['shooting','הוא מדייק מחצי מרחק ביחס לעמדה','הדיוק שלו מחצי מרחק נמוך ביחס לעמדה'],
 otherPaint:['shooting','הוא יעיל בזריקות בצבע מחוץ לאזור הטבעת','הוא מתקשה בזריקות בצבע מחוץ לאזור הטבעת'],
 astTo:['creation','הוא מוסר הרבה אסיסטים ביחס לאיבודים','הוא מאבד הרבה ביחס לאסיסטים שלו'],
 astVar:['creation','כמות האסיסטים שלו יציבה יחסית','כמות האסיסטים שלו משתנה מאוד ממשחק למשחק'],
 fastPct:['transition','הוא מסיים מתפרצות ביעילות ביחס לעמדה','הדיוק שלו במתפרצות נמוך ביחס לעמדה'],
 rebPir:['boards','הוא תורם הרבה בריבאונד ביחס לעמדה','התרומה שלו בריבאונד נמוכה ביחס לעמדה'],
 orbPct:['boards','הוא אוסף שיעור גבוה מריבאונדי ההתקפה','הוא אוסף שיעור נמוך מריבאונדי ההתקפה'],
 drbPct:['boards','הוא אוסף שיעור גבוה מריבאונדי ההגנה','הוא אוסף שיעור נמוך מריבאונדי ההגנה'],
 foulRatio:['line','הוא סוחט הרבה עבירות ביחס לאלו שהוא מבצע','הוא מבצע הרבה עבירות ביחס לאלו שהוא סוחט'],
 foulPir:['line','הוא מרוויח מעבירות יותר מרוב השחקנים בעמדה','התרומה שלו מעבירות נמוכה ביחס לעמדה'],
 tovPct:['possession','הוא שומר היטב על הכדור ביחס לעמדה','הוא מאבד כדור בתדירות גבוהה ביחס לעמדה'],
 blockedPct:['shooting','מעט מהזריקות שלו נחסמות ביחס לעמדה','הרבה מהזריקות שלו נחסמות ביחס לעמדה']
};

function matchupBenchmark(data, id, opponent) {
 if (!data.matchupBenchmarks.has(id)) {
  const metric = D.defense.find(([key]) => key===id);
  const values = new Map(data.teamModel.teams.map(t => [t.team,D.summarize(t.games,[metric])[id]]));
  data.matchupBenchmarks.set(id,{values,benchmark:D.benchmark([...values.values()],id)});
 }
 const {values,benchmark} = data.matchupBenchmarks.get(id);
 return {rank:benchmark.percentile(values.get(opponent)),mean:benchmark.mean,count:benchmark.count};
}

function positionProfiles(data, position) {
 if (!data.positionProfiles.has(position)) {
  const peers = [];
  for (const record of data.context.players.values()) {
   const game = record.games.find(g => g.minutes>0);
   if (game?.positionName===positions[position]) peers.push(reportFor(data,record,game.team,position).stats);
  }
  data.positionProfiles.set(position,peers);
 }
 return data.positionProfiles.get(position);
}

function matchupFactors(data, profile, player, fixture) {
 if (!fixture?.opponent) return [];
 const {rows} = profile;
 const candidates = [];
 const add = (group, id, title, tone, reason, priority, extra = [], minimum = 5) => {
  const row = rows[id];
  if (row?.count>=minimum && finite(row.value)) {
   candidates.push({...row,group,title,tone,reason,priority,details:[...row.details,...extra]});
  }
 };
 const availability = player.status==='out' ? 'השחקן מסומן כלא זמין' : 'השתתפות השחקן עדיין בספק';
 if (['out','questionable'].includes(player.status)) {
  add('availability','availability',availability,player.status==='out'?'risk':'watch',
   'הסטטוס מבוסס על עדכון הסגל האחרון במשחק הפנטזי.',100,[],1);
  if (player.status==='out') return candidates;
 }

 const ranked = (group,id,rank,good,bad,reason,priority,extra=[]) => {
  if (!finite(rank) || (rank>30 && rank<70)) return;
  const positive = rank>=70;
  const extreme = rank<=15 || rank>=85;
  add(group,id,positive?good:bad,positive?'support':extreme?'risk':'watch',reason,
   priority+(extreme?5:0),extra);
 };
 const posRank = rows.pirWeakness?.rank;
 const role = {G:'גארדים',F:'פורוורדים',C:'סנטרים'}[player.pos];
 if (role) ranked('position','pirWeakness',posRank,'היריבה מאפשרת תפוקה גבוהה ל'+role,
  'היריבה מגבילה את התפוקה של '+role,
  'השווינו מה כל קבוצת יורוליג מאפשרת לשחקנים בעמדה הזו, לפי דקות המשחק שלהם.',80,
  [['אחוזון תפוקה שהיריבה מאפשרת לעמדה',posRank,'מתוך 100']]);
 const fit = rows.matchFit?.value;
 ranked('shooting','matchFit',fit,'היריבה מאפשרת דיוק גבוה באזורי הזריקה שלו',
  'היריבה מקשה עליו באזורי הזריקה המועדפים',
  spec.get('matchFit').help,76);

 const teamRanked = (group,id,styleId,good,bad,explanation,priority) => {
  const style = rows[styleId];
  if (!style || style.count<5 || !finite(style.value)) return;
  const {rank,mean,count} = matchupBenchmark(data,id,fixture.opponent);
  ranked(group,id,rank,good,bad,explanation,priority,[
   [style.label,style.value,style.unit],['ממוצע קבוצות הליגה',mean,rows[id]?.unit],
   ['קבוצות בהשוואה',count,''],['אחוזון היריבה',rank,'מתוך 100']
  ]);
 };
 if (rows.threePoints?.value>=30) teamRanked('shooting','allowedThree','threePoints',
  'היריבה מאפשרת דיוק גבוה משלוש, מקור נקודות חשוב עבורו',
  'היריבה מקשה משלוש, מקור נקודות חשוב עבורו',
  'חלק ניכר מהנקודות שלו מגיע משלשות. השווינו את אחוז השלשות שהיריבה מאפשרת לממוצע הליגה.',75);
 if (rows.orbPct?.value>=7) teamRanked('boards','allowedRebound','orbPct',
  'יש לו הזדמנות לריבאונד התקפה מול היריבה',
  'היריבה מקשה לקחת ריבאונד התקפה',
  'השווינו את שיעור ריבאונד ההתקפה שהיריבה מאפשרת. השחקן עצמו אוסף חלק משמעותי מהכדורים החוזרים בהתקפה.',73);
 if (rows.tovPct?.count>=5 && rows.tovPct.value>=13) {
  const {rank,mean,count} = matchupBenchmark(data,'forced',fixture.opponent);
  ranked('possession','forced',finite(rank)?100-rank:null,'היריבה כופה מעט איבודים',
   'היריבה כופה הרבה איבודים, נקודת תורפה עבורו',
   'השחקן מאבד בחלק ניכר מהמהלכים שהוא מסיים. ההשוואה מבוססת על איבודי היריבות ל־100 פוזשנים משוערים.',74,
   [['שיעור איבודים של השחקן',rows.tovPct.value,'%'],['ממוצע הליגה',mean,'ל־100 פוז׳'],
    ['קבוצות בהשוואה',count,''],['אחוזון איבודים מול היריבה',rank,'מתוך 100']]);
 }
 const fromLine = rows.ftPoints, line = rows.lineFit?.value;
 if (fromLine?.count>=5 && fromLine.value>=22 && finite(line) && Math.abs(line)>=2) {
  add('line','allowedFouls',line>0?'היריבה מבצעת הרבה עבירות והוא מרוויח מהקו':
   'הוא נשען על העונשין והיריבה מבצעת מעט עבירות',
   line>0?'support':line<=-4?'risk':'watch',
   'בדקנו כמה מהנקודות שלו מגיעות מהקו וכמה עבירות היריבה מבצעת ביחס לממוצע הליגה.',
   77,[['חלק מהנקודות מהעונשין',fromLine.value,'%'],['עבירות ל־40 דקות בממוצע הליגה',data.leagueFouls,'']]);
 }

 const homeAway = fixture.home?'בבית':'בחוץ';
 const venueGap = rows.venueGap?.value;
 if (finite(venueGap) && Math.abs(venueGap)>=3) {
  add('venue','venueGap',venueGap>0?'התפוקה שלו גבוהה יותר '+homeAway:'התפוקה שלו נמוכה יותר '+homeAway,
   venueGap>0?'support':'watch','השווינו את משחקיו באותו סוג מגרש לממוצע העונתי שלו.',
   64,[['ממוצע עונתי',profile.seasonPir,'PIR']],3);
 }
 if (rows.absenceEffect && Math.abs(rows.absenceEffect.value)>=4) {
  const better = rows.absenceEffect.value>0;
  add('teammates','absenceEffect',better?'הוא תרם יותר כשחבר מרכזי היה חסר':
   'הוא תרם פחות כשחבר מרכזי היה חסר',better?'support':'watch',
   'השוואה בין הופעות עם חבר מרכזי להופעות בלעדיו. החבר מופיע בעדכון הסגל כבחוץ או בספק.',69,[],6);
 }
 const cold = rows.pirStability?.value;
 if (profile.dna?.pirMinute?.value>0 && finite(cold) && (cold<=75 || cold>=85)) {
  add('stability','pirStability',cold<=75?'התרומה שלו יורדת כשהקליעה נחלשת':
   'הוא ממשיך לתרום גם כשהקליעה נחלשת',cold>=85?'support':cold<=60?'risk':'watch',
   'השווינו את התרומה לדקה בשליש המשחקים שבהם הקליעה שלו הייתה החלשה ביותר, לממוצע שלו.',65,[],6);
 }
 const minutesSd = rows.minVar?.value;
 if (profile.averageMinutes>=18 && finite(minutesSd) && (minutesSd<=3.5 || minutesSd>=7)) {
  add('rotation','minVar',minutesSd<=3.5?'דקות המשחק שלו יציבות':'דקות המשחק שלו משתנות באופן ניכר',
   minutesSd<=3.5?'support':'watch','בדקנו בכמה דקות זמן המשחק משתנה סביב הממוצע שלו.',
   62,[['דקות למשחק בממוצע',profile.averageMinutes,'דק׳']],6);
 }
 const trends = [
  ['creation','astTrend','הוא מוסר יותר אסיסטים לאחרונה','הוא מוסר פחות אסיסטים לאחרונה',1.5],
  ['line','ftaTrend','הוא מגיע יותר לקו לאחרונה','הוא מגיע פחות לקו לאחרונה',1.5],
  ['possession','tovTrend','הוא מאבד פחות כדורים לאחרונה','הוא מאבד יותר כדורים לאחרונה',-1.5],
  ['rotation','usageTrend','הכדור נמצא אצלו יותר לאחרונה','הכדור נמצא אצלו פחות לאחרונה',4]
 ];
 for (const [group,id,good,bad,threshold] of trends) {
  const value = rows[id]?.value;
  if (!finite(value) || Math.abs(value)<Math.abs(threshold)) continue;
  const positive = value/threshold>0;
  add(group,id,positive?good:bad,positive?'support':'watch',
   'השווינו את שלוש ההופעות האחרונות להופעות הקודמות שלו העונה.',61,[],6);
 }

 const peers = profile.games>=5 && positions[player.pos] ? positionProfiles(data,player.pos) : [];
 for (const metric of metrics) {
  const copy = peerCopy[metric.id];
  if (!copy || !metric.direction || !peers.length) continue;
  const stat = profile.dna[metric.id];
  const cohort = peers.map(stats => stats[metric.id]).filter(s => s?.count>=5 && s.minutes>=60);
  const rawRank = M.rank(stat,metric.id,cohort);
  if (!finite(rawRank) || (rawRank>15 && rawRank<85)) continue;
  const rank = metric.direction>0?rawRank:100-rawRank;
  add(copy[0],metric.id,rank>=85?copy[1]:copy[2],rank>=85?'support':'watch',
   'השוואה לשחקני יורוליג באותה עמדה לפי הופעות העונה.',50+Math.abs(rank-50)/10,
   [['אחוזון הערך בעמדה',rawRank,'מתוך 100']]);
 }

 const ordered = candidates.sort((a,b) => b.priority-a.priority);
 const unique = ordered.filter((factor,i) => ordered.findIndex(other => other.group===factor.group)===i);
 const selected = unique.slice(0,4);
 // Include the strongest available factor of the other sign on a short card.
 if (selected.length===4 && selected.every(f => (f.tone==='support')===(selected[0].tone==='support'))) {
  const other = unique.find(f => (f.tone==='support')!==(selected[0].tone==='support'));
  if (other) selected[3]=other;
 }
 return selected;
}


function interpolate(points,x){
 if(!Number.isFinite(x))return 0;
 if(x<=points[0][0])return points[0][1];
 for(let i=1;i<points.length;i++){
  const [a,b]=points[i-1],[c,d]=points[i];
  if(x<=c)return b+(d-b)*(x-a)/(c-a);
 }
 return points.at(-1)[1];
}
function evaluate(profile,forecast,player,model,fixture){
 const row={expected:forecast.expected};
 const result=model?.players?.[player.fantasy_id];
 const valid=model?.version===version&&model.season===season&&profile.games>=3&&result&&
   result.code===fixture?.code&&result.opponent===fixture?.opponent&&player.status===result.status&&finite(row.expected);
 const risks=Object.fromEntries(endpoints.map(id=>{
   const band=valid&&result.bands[id];
   if(!band)return [id,null];
   const point=interpolate(band.pir,row.expected)+interpolate(band.minutes,forecast.minutes);
   const level=band.thresholds.filter(x=>point>x).length;
   const tile=model.tiers[id][level];
   return [id,tile?{...tile,probability:profile.games>=6?tile.probability:null}:null];
 }));
 // Independently calibrated endpoints must respect inclusion for this player.
 if (risks.miss10?.probability != null && risks.miss5?.probability != null &&
     risks.miss10.probability > risks.miss5.probability) {
  risks.miss5.probability = risks.miss10.probability = null;
 }
 if (risks.low?.probability != null) for (const [key,delta] of [['miss5',5],['miss10',10]]) {
  if (risks[key]?.probability != null &&
      (row.expected-delta <= 10 ? risks[key].probability > risks.low.probability :
       risks[key].probability < risks.low.probability)) risks[key].probability = risks.low.probability = null;
 }
 return {risks};
}
const api={season,version,metrics,endpoints,prepare,describe,evaluate,matchupFactors};
if (node) module.exports = api;
else root.PlayerRiskProfile = api;
})(globalThis);
