// Analysebereich
'use strict';
let aKey = 'training', aRange = 30, aShift = 0, aPoint = null, aGroup = 'week';
const TRAINING = {name: 'Training', unit: 'min', color: '#2dd4bf',
  values: Array.from({length: DAYS}, (_, i) => DEMO.activities.filter(a => a.day === DAYS - 1 - i).reduce((s, a) => s + a.min, 0))};
const series = () => aKey === 'training' ? TRAINING : DEMO.metrics[aKey];
const show = x => aKey === 'training' ? Math.round(x) + ' min' : value(aKey, x);
const known = a => a.filter(x => x != null);
const mean = a => known(a).length ? known(a).reduce((s, x) => s + x, 0) / known(a).length : null;
const full = ago => { const d = new Date(); d.setDate(d.getDate() - ago); return d.toLocaleDateString('de-DE', {weekday: 'short', day: '2-digit', month: '2-digit'}); };

function graph(v, color) {
  if (!known(v).length) return '<p class="card">Für diesen Zeitraum sind keine Daten vorhanden.</p>';
  const bars = aKey === 'training' || aKey === 'load', step = 300 / v.length;
  const min = bars ? 0 : Math.min(...known(v)), max = Math.max(...known(v), min + 1), pad = bars ? 0 : (max - min) * .15;
  const y = x => 140 - (x - min + pad) / (max - min + 2 * pad) * 130;
  const x = i => i * step + step / 2;
  const shape = bars
    ? v.map((n, i) => `<rect x="${x(i) - step * .35}" y="${y(n)}" width="${step * .7}" height="${140 - y(n)}" fill="${color}"/>`).join('')
    : `<polyline fill="none" stroke="${color}" stroke-width="2" points="${v.map((n, i) => n == null ? '' : `${x(i)},${y(n)}`).join(' ')}"/>` + v.map((n, i) => n == null ? '' : `<circle cx="${x(i)}" cy="${y(n)}" r="1.5" fill="${color}"/>`).join('');
  const mark = aPoint === null ? '' : `<line x1="${x(aPoint)}" x2="${x(aPoint)}" y1="0" y2="140" stroke="#edf6f7" stroke-dasharray="3"/><circle cx="${x(aPoint)}" cy="${v[aPoint] == null ? -9 : y(v[aPoint])}" r="4" fill="#edf6f7"/>`;
  return `<small>Höchstwert ${show(max)}</small><svg class="bars" viewBox="0 0 300 140">${shape}${mark}` +
    v.map((n, i) => `<rect data-point="${i}" x="${i * step}" y="0" width="${step}" height="140" fill="transparent"><title>${full(aShift + v.length - 1 - i)}: ${show(n)}</title></rect>`).join('') +
    `</svg><small>Unterkante ${show(min - pad)}</small>`;
}

function groups() {
  const map = new Map();
  series().values.forEach((n, i) => {
    const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (DAYS - 1 - i));
    if (aGroup === 'week') d.setDate(d.getDate() - (d.getDay() + 6) % 7);
    const label = aGroup === 'week' ? 'Woche ab ' + d.toLocaleDateString('de-DE', {day: '2-digit', month: '2-digit'})
      : d.toLocaleDateString('de-DE', {month: 'long', year: 'numeric'});
    if (!map.has(label)) map.set(label, []);
    map.get(label).push(n);
  });
  return [...map].reverse().slice(0, aGroup === 'week' ? 6 : 4);
}

views.trends = () => {
  const m = series(), end = DAYS - aShift, v = m.values.slice(end - aRange, end);
  const before = end - 2 * aRange >= 0 ? m.values.slice(end - 2 * aRange, end - aRange) : null;
  const sum = a => a.reduce((s, x) => s + x, 0), training = aKey === 'training';
  const total = training ? sum : mean, now = total(v);
  let detail = '<p class="mute">Tippe in das Diagramm für die Details eines Tages.</p>';
  if (aPoint !== null) {
    const ago = aShift + v.length - 1 - aPoint, diff = v[aPoint] - mean(v);
    detail = `<div class="card"><small>${full(ago)}</small><br><strong>${show(v[aPoint])}</strong>
      <p class="mute">${v[aPoint] == null ? 'Kein Wert für diesen Tag' : Math.round(v[aPoint] * (aKey === 'sleep' ? 60 : 1)) === Math.round(mean(v) * (aKey === 'sleep' ? 60 : 1)) ? 'Entspricht' : show(Math.abs(diff)) + (diff > 0 ? ' über' : ' unter')} dem Tagesdurchschnitt des Zeitraums</p>
      ${DEMO.activities.filter(a => a.day === ago).map(a => `<p>${a.title}, ${a.min} min${a.km ? ', ' + dist(a.km) : ''}</p>`).join('') || '<p class="mute">Keine Einheit an diesem Tag.</p>'}</div>`;
  }
  let sports = '';
  if (training) {
    const list = DEMO.activities.filter(a => a.day >= aShift && a.day < aShift + aRange);
    sports = '<h2>Nach Sportart</h2><div class="list">' + [...new Set(list.map(a => a.sport))].map(s => {
      const own = list.filter(a => a.sport === s), km = sum(own.map(a => a.km));
      return `<div class="item"><span>${s}<br><small>${own.length} Einheiten</small></span><span>${sum(own.map(a => a.min))} min${km ? '<br><small>' + dist(km) + '</small>' : ''}</span></div>`;
    }).join('') + '</div>';
  }
  const note = {sleep: 'Die Demodaten enthalten nur die Schlafdauer, keine Schlafphasen oder Schlafqualität.',
    load: 'Die Belastungswerte sind eigenständige Demowerte und nicht aus den Einheiten berechnet.'}[aKey] && !REAL ? {sleep: 'Die Demodaten enthalten nur die Schlafdauer.', load: 'Die Belastung ist ein eigener Demowert.'}[aKey] || '' : '';
  return chips('akey', [['training', 'Training'], ['sleep', 'Schlaf'], ['hrv', 'HRV'], ['rhr', 'Ruhepuls'], ['battery', 'Body Battery'], ['stress', 'Stress'], ['load', 'Belastung']], aKey) +
    chips('arange', [[7, '7 Tage'], [30, '30 Tage'], [90, '90 Tage']], aRange) +
    `<div class="chips"><button class="btn" data-shift="1" ${end - aRange <= 0 ? 'disabled' : ''}>‹ Früher</button>
    <button class="btn" data-shift="-1" ${aShift === 0 ? 'disabled' : ''}>Später ›</button></div>
    <p id="span">${full(aShift + aRange - 1)} bis ${full(aShift)}${v.length < aRange ? ` (${v.length} Tage mit Daten)` : ''}</p>` +
    graph(v, m.color) + detail +
    `<h2>${training ? 'Gesamt' : 'Durchschnitt'}: ${show(now)}</h2><p class="mute">${before
      ? `Zeitraum davor: ${show(total(before))}` : 'Für den Zeitraum davor reichen die Daten nicht.'}<br>Niedrigster Tag ${show(known(v).length ? Math.min(...known(v)) : null)}, höchster ${show(known(v).length ? Math.max(...known(v)) : null)}. ${note}</p>` +
    sports + '<h2>Statistik</h2>' + chips('group', [['week', 'Wochen'], ['month', 'Monate']], aGroup) + '<div class="list" id="stats">' +
    groups().map(([label, a]) => `<div class="item"><span>${label}<br><small>${known(a).length} Tage mit Werten</small></span><span>${show(total(a))}<br><small>${training ? 'gesamt' : 'Ø pro Tag'}</small></span></div>`).join('') + '</div>';
};
document.addEventListener('click', e => {
  const t = e.target.closest('[data-akey],[data-arange],[data-shift],[data-point],[data-group]');
  if (!t) return;
  const s = t.dataset;
  if (s.akey) { aKey = s.akey; aPoint = null; }
  if (s.arange) { aRange = Number(s.arange); aShift = 0; aPoint = null; }
  if (s.shift) { aShift = Math.max(0, Math.min(DAYS - 1, aShift + s.shift * aRange)); aPoint = null; }
  if (s.point) aPoint = Number(s.point);
  if (s.group) aGroup = s.group;
  const top = scrollY; render(); scrollTo(0, top);
});
PAGES.trends[0] = 'Analyse';
route();
