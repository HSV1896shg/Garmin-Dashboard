// Gamification: XP zählt aktive Tage und Ausgewogenheit, nie Tempo, Puls oder Umfang
'use strict';
const gKey = REAL ? 'gp-game-real' : 'gp-game-demo';
let game = {active: {}, done: [], seen: null};
try { game = {...game, ...JSON.parse(localStorage.getItem(gKey))}; } catch (e) {}
const persist = () => { try { localStorage.setItem(gKey, JSON.stringify(game)); } catch (e) {} };
const iso = d => d.toLocaleDateString('sv-SE');
const noon = back => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - back); return d; };
const monday = d => { const m = new Date(d); m.setDate(m.getDate() - (m.getDay() + 6) % 7); return iso(m); };
const period = (kind, d) => kind === 'week' ? monday(d) : iso(d).slice(0, 7);
const acts = DEMO.activities.filter(a => a.min >= 10).map(a => ({...a, date: noon(a.day)})).sort((a, b) => a.date - b.date);
const de = d => new Date(d).toLocaleDateString('de-DE');
const CH = {
  'week-days': ['Wochen-Challenge: aktive Tage', 'week', [2, 3, 4, 5]],
  'week-sports': ['Wochen-Challenge: Abwechslung', 'week', [2, 3]],
  'month-days': ['Monats-Challenge: aktive Tage', 'month', [6, 8, 12, 16]],
  'month-sports': ['Monats-Challenge: Abwechslung', 'month', [2, 3]]
};
function progress(id, key) {
  const list = acts.filter(a => period(CH[id][1], a.date) === key);
  return new Set(list.map(a => id.endsWith('days') ? iso(a.date) : a.sport)).size;
}
const finish = (id, c) => { if (!game.done.some(d => d.id === id && d.key === c.key)) game.done.push({id, ...c, at: iso(noon(0))}); delete game.active[id]; };
// Abgelaufene Challenges: Erreichtes zählt, Verpasstes verschwindet ohne Nachteil
for (const [id, c] of Object.entries(game.active))
  if (c.key !== period(CH[id][1], noon(0))) { if (progress(id, c.key) >= c.target) finish(id, c); else delete game.active[id]; }

function evaluate() {
  const days = new Set(), sports = new Set(), weeks = {}, got = {}, records = {}, timeline = [];
  const unlock = (k, d) => got[k] ||= d;
  let xp = 0;
  for (const a of acts) {
    const day = iso(a.date), week = weeks[monday(a.date)] ||= new Set();
    unlock('first', a.date);
    if (!days.has(day)) { days.add(day); week.add(day); xp += 50; }
    if (!sports.has(a.sport)) { if (sports.size) { xp += 50; unlock('sport', a.date); } sports.add(a.sport); }
    if (week.size >= 3) unlock('week', a.date);
    if (Object.values(weeks).filter(w => w.size >= 2).length >= 4) unlock('routine', a.date);
    const rec = (name, val, better, text) => {
      const old = records[name];
      if (old && !better(val, old.val)) return;
      records[name] = {val, text, date: a.date};
      if (old) { timeline.push({name, text, date: a.date}); if (name.startsWith('Weiteste')) unlock('record', a.date); }
    };
    if (a.km > 0) rec('Weiteste Einheit ' + a.sport, a.km, (n, o) => n > o, dist(a.km));
    const pace = a.min / a.km;
    if (a.sport === 'Laufen' && a.km >= 5 && pace > 2.5 && pace < 12) {
      const per = unit === 'mi' ? pace * 1.609344 : pace, s = Math.round(per * 60);
      rec('Beste Ø-Pace ab 5 km', pace, (n, o) => n < o, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min/${unit}`);
    }
  }
  // Wochenbonus nur mit mindestens zwei Ruhetagen
  const balanced = w => w && w.size >= 2 && w.size <= 5;
  xp += Object.values(weeks).filter(w => w.size >= 3 && w.size <= 5).length * 100 + game.done.length * 100;
  const count = from => [0, 1, 2, 3].filter(i => balanced(weeks[monday(noon((from + i) * 7))])).length;
  if (acts.length && acts[0].day >= 56 && count(1) > count(5)) unlock('steady', noon(0));
  if (game.done.length) unlock('goal', new Date(game.done[0].at));
  return {xp, got, records, timeline: timeline.reverse()};
}
const BADGES = {
  first: ['Erster Schritt', 'Die erste Einheit ist erfasst.', 'M5 12l5 5 9-10'],
  week: ['Erste Trainingswoche', 'Drei aktive Tage in einer Woche.', 'M4 6h16v14H4zM8 3v5M16 3v5'],
  record: ['Neue Distanz', 'Ein persönlicher Distanzrekord.', 'M12 4l3 6 6 1-5 4 1 6-5-3-5 3 1-6-5-4 6-1z'],
  sport: ['Neugierig', 'Eine weitere Sportart ausprobiert.', 'M12 3a9 9 0 100 18 9 9 0 000-18zM9 15l2-4 4-2-2 4z'],
  routine: ['Routine', 'Vier Wochen mit je zwei aktiven Tagen. Pausen sind erlaubt.', 'M20 12a8 8 0 11-3-6M17 2v5h5'],
  steady: ['Beständiger', 'Mehr ausgewogene Wochen als in den vier Wochen davor.', 'M3 17l6-6 4 4 8-8'],
  goal: ['Ziel erreicht', 'Eine selbst gestartete Challenge abgeschlossen.', 'M6 21V4h12l-3 4 3 4H6']
};
const icon = path => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
const TITLES = ['Einsteiger', 'Entdecker', 'Stetig', 'Ausgeglichen', 'Ausdauernd', 'Vorbild'];

views.game = () => {
  const g = evaluate(), level = Math.floor(g.xp / 300) + 1, in_ = g.xp % 300;
  const health = ['rhr', 'hrv'].map(k => {
    const avg = a => { const v = a.filter(x => x != null); return v.length >= 14 ? v.reduce((s, x) => s + x, 0) / v.length : null; };
    const v = DEMO.metrics[k].values;
    return `<div class="item"><span>${DEMO.metrics[k].name}<br><small>davor ${value(k, avg(v.slice(-60, -30)))}</small></span><span>${value(k, avg(v.slice(-30)))}</span></div>`;
  }).join('');
  return `<div class="card hero"><small>Level ${level}, ${TITLES[Math.min(5, Math.floor((level - 1) / 3))]}</small><b>${g.xp} XP</b>
    <progress max="300" value="${in_}"></progress><small>Noch ${300 - in_} XP bis Level ${level + 1}</small></div>
    <h2>Challenges</h2>` + Object.entries(CH).map(([id, [name, kind, targets]]) => {
      const c = game.active[id], key = period(kind, noon(0)), done = game.done.some(d => d.id === id && d.key === key);
      const now = c ? progress(id, key) : 0;
      return `<div class="card ch"><strong>${name}</strong>` + (done ? '<p class="mute">Abgeschlossen</p>'
        : c ? `<progress max="${c.target}" value="${Math.min(now, c.target)}"></progress><small>${Math.min(now, c.target)} von ${c.target}</small><br>
          ${now >= c.target ? `<button class="btn" data-finish="${id}">Abschließen</button> ` : ''}<button class="btn" data-stop="${id}">Beenden</button>`
        : `<p>Ziel <select id="t-${id}" aria-label="Ziel">${targets.map(n => `<option>${n}</option>`).join('')}</select> <button class="btn" data-start="${id}">Starten</button></p>`) + '</div>';
    }).join('') +
    `<h2>Achievements (${Object.keys(g.got).length} von ${Object.keys(BADGES).length})</h2><div class="badges">` +
    Object.entries(BADGES).map(([k, [name, , path]]) => `<button class="card${g.got[k] ? '' : ' locked'}" data-badge="${k}">${icon(path)}${name}<br><small>${g.got[k] ? 'Freigeschaltet' : 'Offen'}</small></button>`).join('') +
    '</div><h2>Persönliche Rekorde</h2><div class="list">' + (Object.entries(g.records).map(([n, r]) => `<div class="item"><span>${n}<br><small>${de(r.date)}</small></span><span>${r.text}</span></div>`).join('') || '<div class="item">Noch keine Daten.</div>') +
    '</div><h2>Meilensteine</h2><div class="list">' + (g.timeline.slice(0, 6).map(r => `<div class="item"><span>${r.name}<br><small>${de(r.date)}</small></span><span>${r.text}</span></div>`).join('') || '<div class="item">Noch keine neuen Bestwerte.</div>') +
    `</div><h2>Gesundheitstrends, 30 Tage</h2><p class="mute">Kein Wettbewerb und keine XP.</p><div class="list">${health}</div>
    <p class="mute"><br>XP: 50 je aktivem Tag (ab 10 Minuten), 50 je neuer Sportart, 100 je Woche mit 3 bis 5 aktiven Tagen, 100 je Challenge. Ruhetage gehören dazu.</p>`;
};
function celebrate() {
  const g = evaluate(), have = Object.keys(g.got), level = Math.floor(g.xp / 300) + 1;
  if (game.seen) {
    const fresh = have.filter(k => !game.seen.badges.includes(k)).map(k => BADGES[k][0]);
    if (level > game.seen.level) fresh.push('Level ' + level);
    if (Object.keys(g.records).some(n => game.seen.records[n] !== undefined && game.seen.records[n] !== g.records[n].val)) fresh.push('Neuer Rekord');
    if (fresh.length) { const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status');
      t.textContent = 'Erreicht: ' + fresh.join(', '); document.body.append(t); setTimeout(() => t.remove(), 4000); }
  }
  game.seen = {badges: have, level, records: Object.fromEntries(Object.entries(g.records).map(([n, r]) => [n, r.val]))};
  persist();
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-start],[data-stop],[data-finish],[data-badge]');
  if (!t) return;
  const {start, stop, finish: end, badge} = t.dataset;
  if (badge) { const [name, text] = BADGES[badge], d = evaluate().got[badge];
    return open(`<h2>${name}</h2><p>${text}</p><p class="mute">${d ? 'Freigeschaltet am ' + de(d) : 'Noch offen, ganz ohne Zeitdruck.'} (${SOURCE})</p>`); }
  if (start) game.active[start] = {target: Number($('#t-' + start).value), key: period(CH[start][1], noon(0))};
  if (stop) delete game.active[stop];
  if (end) finish(end, game.active[end]);
  const top = scrollY; celebrate(); render(); scrollTo(0, top);
});
PAGES.game = ['Erfolge', 'M7 4h10v5a5 5 0 01-10 0zM12 14v4M8 20h8M7 6H4a3 3 0 003 4M17 6h3a3 3 0 01-3 4'];
celebrate();
route();
const more = PAGES.more; delete PAGES.more; PAGES.more = more; route();
