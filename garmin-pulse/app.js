'use strict';
const $ = s => document.querySelector(s);
const PAGES = {
  start: ['Heute', 'M3 11l9-8 9 8M5 10v10h14V10'],
  training: ['Training', 'M3 12h4l3-8 4 16 3-8h4'],
  trends: ['Trends', 'M3 17l6-6 4 4 8-8M15 7h6v6'],
  coach: ['Coach', 'M5 4h14v16H5zM9 9h6M9 13h6'],
  more: ['Mehr', 'M5 12h.01M12 12h.01M19 12h.01']
};
let page, range = 30, sport = 'Alle', metric, unit = 'km';
try { unit = localStorage.getItem('gp-unit') || 'km'; } catch (e) {}

const fmt = n => n.toLocaleString('de-DE', {maximumFractionDigits: 1});
const value = (key, x) => {
  if (x == null) return '–';
  if (key === 'sleep') { const min = Math.round(x * 60); return `${Math.floor(min / 60)} h ${min % 60} min`; }
  return `${Math.round(x)} ${DEMO.metrics[key].unit}`.trim();
};
const dist = km => unit === 'km' ? fmt(km) + ' km' : fmt(km * 0.621371) + ' mi';
const day = ago => { const d = new Date(); d.setDate(d.getDate() - ago);
  return ago === 0 ? 'heute' : d.toLocaleDateString('de-DE', {day: '2-digit', month: '2-digit'}); };
const chips = (kind, list, active) => '<div class="chips">' + list.map(([v, t]) =>
  `<button data-${kind}="${v}" aria-pressed="${v == active}">${t}</button>`).join('') + '</div>';

function spark(m) {
  const v = m.values.slice(-14).filter(x => x != null);
  if (v.length < 2) return '';
  const min = Math.min(...v), span = Math.max(...v) - min || 1;
  const points = v.map((x, i) => `${i * 100 / (v.length - 1)},${36 - (x - min) / span * 32}`).join(' ');
  return `<svg class="spark" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><polyline points="${points}" fill="none" stroke="${m.color}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
}
function activities(list) {
  return '<div class="list">' + list.map(a => `<button class="item" data-activity="${DEMO.activities.indexOf(a)}">
    <span>${a.title}<br><small>${a.sport}, ${day(a.day)}</small></span>
    <span>${a.km ? dist(a.km) : a.min + ' min'}</span></button>`).join('') + '</div>';
}
const last = key => DEMO.metrics[key].values.findLast(x => x != null) ?? null;
const stamp = key => { const i = DEMO.metrics[key].values.findLastIndex(x => x != null); return i >= 0 && i < DAYS - 1 ? ', ' + day(DAYS - 1 - i) : ''; };
const card = (key, cls) => `<button class="card ${cls}" data-metric="${key}"><small>${DEMO.metrics[key].name}${stamp(key)}</small>
  <b>${value(key, last(key))}</b>${spark(DEMO.metrics[key])}</button>`;

const views = {
  start: () => card('battery', 'hero') + '<div class="pair">' + card('sleep', '') + card('hrv', '') + '</div>' +
    '<h2>Körper und Belastung</h2><div class="list">' + ['rhr', 'stress', 'load'].map(k =>
      `<button class="item" data-metric="${k}"><span>${DEMO.metrics[k].name}</span><span>${value(k, last(k))} ›</span></button>`).join('') +
    '</div><h2>Letzte Einheiten</h2>' + activities(DEMO.activities.slice(0, 3)),
  training: () => chips('sport', ['Alle', ...new Set(DEMO.activities.map(a => a.sport))].map(n => [n, n]), sport) +
    activities(DEMO.activities.filter(a => sport === 'Alle' || a.sport === sport)),
  trends: () => '<p class="mute">Die Trendanalyse folgt in einer späteren Phase.</p>',
  coach: () => '<p class="mute">Der Coach wird im nächsten Schritt in dieses Design übernommen.</p>',
  more: () => '<h2>Distanzen anzeigen in</h2>' + chips('unit', [['km', 'Kilometer'], ['mi', 'Meilen']], unit) +
    '<h2>Datenschutz</h2><p class="mute">Alle Werte sind erfundene Demodaten. Gespeichert wird nur deine Einheit, und zwar in diesem Browser.</p>'
};

function render() {
  $('#view').innerHTML = `<header><h1>${PAGES[page][0]}</h1><span class="demo">${SOURCE}</span></header>` + views[page]();
}
function route() {
  const hash = location.hash.slice(1);
  page = Object.hasOwn(PAGES, hash) ? hash : 'start';
  $('#nav').innerHTML = '<div class="brand">Garmin Pulse</div>' + Object.entries(PAGES).map(([k, [t, path]]) =>
    `<a href="#${k}" ${k === page ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>${t}</a>`).join('');
  if ($('#detail').open) $('#detail').close();
  render();
  scrollTo(0, 0);
}
function open(html) {
  const d = $('#detail');
  d.innerHTML = html + '<button class="btn" data-close>Schließen</button>';
  if (!d.open) d.showModal();
}
function showMetric() {
  const m = DEMO.metrics[metric], v = m.values.slice(-range), max = Math.max(1, ...v), w = 300 / v.length;
  open(`<h2>${m.name} <span class="demo">${SOURCE}</span></h2>` +
    chips('range', [[7, 'Woche'], [30, 'Monat'], [90, '3 Monate']], range) +
    `<svg class="bars" viewBox="0 0 300 140" role="img" aria-label="${m.name}">` + v.map((x, i) =>
      `<rect data-tip="${day(range - 1 - i)}: ${value(metric, x)}" x="${i * w}" y="${140 - x / max * 140}" width="${w * .65}" height="${x / max * 140}" rx="1" fill="${m.color}"/>`).join('') +
    `</svg><p class="mute" id="tip">Tippe auf einen Balken für den Tageswert.</p>
    <p>Durchschnitt: ${value(metric, v.filter(x => x != null).length ? v.reduce((s, x) => s + x, 0) / v.filter(x => x != null).length : null)}</p>`);
}
function showActivity(a) {
  open(`<h2>${a.title} <span class="demo">${SOURCE}</span></h2><p class="mute">${a.sport}, ${day(a.day)}</p>
    <p>Dauer: ${a.min} min<br>${a.km ? 'Distanz: ' + dist(a.km) + '<br>' : ''}Durchschnittspuls: ${a.hr ? a.hr + ' bpm' : 'nicht vorhanden'}</p>`);
}

document.addEventListener('click', e => {
  const t = e.target.closest('[data-metric],[data-activity],[data-range],[data-tip],[data-sport],[data-unit],[data-close]');
  if (!t) return;
  const s = t.dataset;
  if (s.metric) { metric = s.metric; showMetric(); }
  else if (s.activity) showActivity(DEMO.activities[s.activity]);
  else if (s.range) { range = Number(s.range); showMetric(); }
  else if (s.tip) $('#tip').textContent = s.tip;
  else if ('close' in s) $('#detail').close();
  else {
    if (s.sport) sport = s.sport;
    if (s.unit) { unit = s.unit; try { localStorage.setItem('gp-unit', unit); } catch (err) {} }
    render();
  }
});
addEventListener('hashchange', route);
route();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('service-worker.js');
