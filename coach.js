// Recovery Intelligence und Smart Training Coach (keine medizinische Bewertung)
'use strict';
const cKey = REAL ? 'gp-coach-real' : 'gp-coach-demo';
let C = {tab: 'rec', next: false, aim: 'fit', days: 3, sports: ['Laufen', 'Kraft'], plan: {}, feel: {}};
try { C = {...C, ...JSON.parse(localStorage.getItem(cKey))}; } catch (e) {}
const keep = () => { try { localStorage.setItem(cKey, JSON.stringify(C)); } catch (e) {} };
const SPORTS = {Laufen: /lauf|run/i, Radfahren: /rad|cycl|bik/i, Kraft: /kraft|strength|^training/i, Schwimmen: /schwimm|swim/i, Gehen: /geh|walk|wander|hik/i};
const sum = a => a.reduce((s, x) => s + x, 0);

function analyse() {
  const rows = [['sleep', 1], ['hrv', 1], ['rhr', -1], ['stress', -1], ['battery', 1], ['load', -1]].map(([key, dir]) => {
    const v = DEMO.metrics[key].values, now = v.slice(-7).filter(x => x != null), base = v.slice(-35, -7).filter(x => x != null);
    const r = {key, name: DEMO.metrics[key].name, n: now.length, m: base.length};
    if (r.n < 4 || r.m < 10) return r;
    const a = sum(now) / r.n, b = sum(base) / r.m, sd = Math.sqrt(sum(base.map(x => (x - b) ** 2)) / r.m);
    const score = (a - b) / Math.max(sd, Math.abs(b) * .02, .1) * dir;
    return {...r, a: value(key, a), b: value(key, b), state: score < -.5 ? 'bad' : score > .5 ? 'good' : 'normal', up: a > b};
  });
  const mins = (from, to) => sum(DEMO.activities.filter(a => a.day >= from && a.day < to).map(a => a.min));
  const now = mins(0, 7), base = mins(7, 35) / 4, t = {name: 'Trainingsminuten pro Woche'};
  if (base > 0 && DEMO.activities.some(a => a.day < 14)) Object.assign(t, {a: Math.round(now) + ' min', b: Math.round(base) + ' min', up: now > base, state: now > base * 1.3 ? 'bad' : 'normal'});
  rows.push(t);
  const known = rows.filter(r => r.state), body = known.filter(r => r.key && r.key !== 'load').length, bad = known.filter(r => r.state === 'bad').length;
  const level = body < 2 ? -1 : bad >= 3 ? 2 : bad === 2 ? 1 : 0;
  return {rows, known: known.length, level};
}
function recovery() {
  const r = analyse(), text = {'-1': ['Zu wenig Daten für eine Einschätzung', 'Richte dich nach deinem Befinden.'], 0: ['Überwiegend im gewohnten Bereich', 'Wenn du dich gut fühlst, passt eine normale, lockere Woche.'],
    1: ['Aufmerksam beobachten', 'Halte die nächste Einheit eher locker.'], 2: ['Mehr Erholung wäre sinnvoll', 'Ein Ruhetag oder leichte Bewegung bietet sich an.']}[r.level];
  return `<div class="card"><strong>${text[0]}</strong><p>${text[1]}</p><small>Datenbasis: ${r.known} von ${r.rows.length} Werten</small></div>
    <h2>Wie fühlst du dich heute?</h2>` + chips('feel', [['fit', 'Fit'], ['tired', 'Müde']], C.feel[iso(noon(0))]) +
    '<h2>Letzte 7 Tage gegenüber den 28 davor</h2><div class="list">' + r.rows.map(x => `<div class="item"><span>${x.name}<br><small>${x.state ? 'davor ' + x.b : 'zu wenig Daten'}${x.n != null ? `, ${x.n}/7 und ${x.m}/28 Tage` : ''}</small></span>
      <span>${x.state ? x.a + `<br><small class="${x.state}">${x.state === 'normal' ? 'wie gewohnt' : (x.up ? 'höher' : 'niedriger') + (x.state === 'bad' ? ', ungünstiger' : ', günstiger')}</small>` : '–'}</span></div>`).join('') +
    '</div><p class="mute"><br>Schlafqualität liegt nicht vor. Veränderungen können mit Training, Schlaf oder Alltag zusammenhängen, belegen aber keine Ursache. Keine medizinische Diagnose. Bei Beschwerden pausiere und hole ärztlichen Rat ein.</p>';
}
const week = () => { const s = noon((noon(0).getDay() + 6) % 7); s.setDate(s.getDate() + (C.next ? 7 : 0));
  return Array.from({length: 7}, (_, i) => { const d = new Date(s); d.setDate(d.getDate() + i); return d; }); };
const doneOn = k => DEMO.activities.filter(a => iso(noon(a.day)) === k);
const busy = d => { const k = iso(d), p = C.plan[k]; return doneOn(k).length > 0 || !!(p && p.min && p.state !== 'rejected'); };
const near = (d, off) => { const x = new Date(d); x.setDate(x.getDate() + off); return busy(x); };
// Dauer aus eigenem Verlauf (Median, 8 Wochen), gedeckelt auf 20 bis 45 Minuten
function duration(sport) {
  const v = DEMO.activities.filter(a => a.day < 56 && SPORTS[sport].test(a.sport)).map(a => a.min).sort((a, b) => a - b);
  return v.length ? Math.max(20, Math.min(45, Math.round(v[v.length >> 1] / 5) * 5)) : 30;
}
function suggest() {
  const today = iso(noon(0)), days = week();
  days.forEach(d => { if (C.plan[iso(d)]?.state === 'proposal') delete C.plan[iso(d)]; });
  let need = C.days - days.filter(busy).length, n = 0;
  let pool = C.sports;
  if (C.aim === 'endurance') { const e = pool.filter(s => s !== 'Kraft'); if (e.length) pool = e; }
  const recent = sp => DEMO.activities.filter(a => a.day < 28 && SPORTS[sp].test(a.sport)).length;
  if (C.aim === 'variety') pool = [...pool].sort((x, y) => recent(x) - recent(y));
  for (const d of days) {
    const k = iso(d);
    if (need < 1) break;
    if (k < today || C.plan[k] || busy(d) || near(d, -1) || near(d, 1)) continue;
    const type = pool[n % pool.length];
    C.plan[k] = {type, min: duration(type), state: 'proposal'}; need--; n++;
  }
  C.note = n ? `${n} Vorschläge erstellt.` : 'Keine neuen Vorschläge: Ziel erreicht, Ruhetage nötig oder keine passenden Tage mehr.';
}
function planner() {
  const today = iso(noon(0)), r = analyse(), tired = C.feel[today] === 'tired' || r.level === 2;
  return '<h2>Persönliches Ziel</h2>' + chips('aim', [['fit', 'Fit bleiben'], ['endurance', 'Ausdauer'], ['variety', 'Abwechslung']], C.aim) +
    '<h2>Aktive Tage pro Woche</h2>' + chips('cdays', [[2, '2'], [3, '3'], [4, '4']], C.days) +
    '<h2>Sportarten</h2><div class="chips">' + Object.keys(SPORTS).map(s => `<button data-csport="${s}" aria-pressed="${C.sports.includes(s)}">${s}</button>`).join('') +
    `</div>${r.level < 0 ? '<p class="mute">Erholungsdaten fehlen. Die Vorschläge beruhen nur auf Zielen und bisherigen Einheiten.</p>' : ''}
    <button class="btn" data-suggest>Woche vorschlagen</button><p role="status">${C.note || ''}</p>` +
    chips('week', [[0, 'Diese Woche'], [1, 'Nächste Woche']], C.next ? 1 : 0) + week().map(d => {
      const k = iso(d), p = C.plan[k], done = doneOn(k), past = k < today;
      const select = (attr, list, sel, suffix) => `<select data-${attr}="${k}" aria-label="${attr}">${list.map(x => `<option value="${x}" ${x == sel ? 'selected' : ''}>${x}${suffix}</option>`).join('')}</select>`;
      const adjust = tired && !C.next && !past && p?.min && p.state !== 'rejected' && !p.kept && p.type !== 'Mobilität';
      return `<div class="card ch"><strong>${d.toLocaleDateString('de-DE', {weekday: 'long', day: '2-digit', month: '2-digit'})}</strong>
        ${done.map(a => `<p class="good">Absolviert: ${a.title}, ${a.min} min</p>`).join('')}` + (past ? (done.length ? '' : '<p class="mute">Keine Einheit erfasst</p>') :
        `<div class="chips">${select('type', ['Ruhetag', ...Object.keys(SPORTS), 'Mobilität'], p?.min ? p.type : 'Ruhetag', '')}${p?.min ? select('min', [...new Set([15, 20, 30, 45, 60, p.min])].sort((a, b) => a - b), p.min, ' min') : ''}</div>
        ${p?.state === 'proposal' ? `<small>Vorschlag</small> <button class="btn" data-ok="${k}">Annehmen</button> <button class="btn" data-no="${k}">Ablehnen</button>`
          : p?.state === 'rejected' ? '<small>Vorschlag abgelehnt</small>' : ''}
        ${adjust ? `<p class="bad">Anpassung: 20 min Mobilität oder pausieren.</p><button class="btn" data-easy="${k}">Anpassen</button> <button class="btn" data-keepit="${k}">Ablehnen</button>` : ''}`) + '</div>';
    }).join('') + '<p class="mute">Allgemeine Anregungen, keine medizinische oder sportärztliche Beratung. Mindestens zwei Ruhetage pro Woche sind sinnvoll.</p>' +
    (week().filter(busy).length > 5 ? '<p class="bad">Diese Woche hat weniger als zwei Ruhetage.</p>' : '');
}
views.coach = () => chips('ctab', [['rec', 'Erholung'], ['plan', 'Wochenplan']], C.tab) + (C.tab === 'rec' ? recovery() : planner());
document.addEventListener('click', e => {
  const t = e.target.closest('[data-ctab],[data-feel],[data-aim],[data-cdays],[data-csport],[data-suggest],[data-week],[data-ok],[data-no],[data-easy],[data-keepit]');
  if (!t) return;
  const s = t.dataset;
  C.note = '';
  if (s.ctab) C.tab = s.ctab;
  if (s.feel) C.feel = {[iso(noon(0))]: s.feel};
  if (s.aim) C.aim = s.aim;
  if (s.cdays) C.days = Number(s.cdays);
  if (s.csport) { const has = C.sports.includes(s.csport);
    if (!has) C.sports.push(s.csport); else if (C.sports.length > 1) C.sports = C.sports.filter(x => x !== s.csport); }
  if ('suggest' in s) suggest();
  if (s.week) C.next = s.week === '1';
  if (s.ok) C.plan[s.ok].state = 'accepted';
  if (s.no) C.plan[s.no] = {type: 'Ruhetag', min: 0, state: 'rejected'};
  if (s.easy) C.plan[s.easy] = {type: 'Mobilität', min: 20, state: 'accepted'};
  if (s.keepit) C.plan[s.keepit].kept = true;
  keep(); const top = scrollY; render(); scrollTo(0, top);
});
document.addEventListener('change', e => {
  const {type, min} = e.target.dataset, k = type || min;
  if (!k) return;
  const p = C.plan[k] || {min: 0};
  C.plan[k] = type ? {type: e.target.value, min: e.target.value === 'Ruhetag' ? 0 : p.min || 30, state: 'accepted'} : {...p, min: Number(e.target.value), state: 'accepted'};
  keep(); const top = scrollY; render(); scrollTo(0, top);
});
route();
