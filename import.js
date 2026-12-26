// Import: CSV, FIT und ZIP. Alles wird nur im Browser verarbeitet.
'use strict';
let pending = null, message = '';
const COLUMNS = {
  date: ['datum', 'date'], sport: ['aktivitätstyp', 'activity type'], title: ['titel', 'title'], km: ['distanz', 'distance'],
  time: ['zeit', 'time', 'dauer'], hr: ['ø herzfrequenz', 'ø-herzfrequenz', 'durchschnittliche herzfrequenz', 'avg hr'],
  sleep: ['schlafdauer', 'sleep duration'], hrv: ['hrv', 'nächtliche hrv', 'overnight hrv'],
  rhr: ['ruheherzfrequenz', 'ruhepuls', 'resting heart rate'], battery: ['body battery'], stress: ['stress', 'stresslevel']
};
const LIMITS = {min: [1, 2880], km: [0, 1500], hr: [30, 240], sleep: [0.1, 24], hrv: [1, 300], rhr: [25, 150], battery: [0, 100], stress: [0, 100]};
function check(rec, key, x, out) {
  if (x == null) return;
  if (x >= LIMITS[key][0] && x <= LIMITS[key][1]) rec[key] = x; else out.warnings++;
}
function table(text) {
  text = text.replace(/^\uFEFF/, '');
  const head = text.split('\n')[0], sep = [';', '\t', ','].find(s => head.includes(s)) || ',';
  const rows = [[]]; let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === sep || c === '\n') { rows.at(-1).push(cell.trim()); cell = ''; if (c === '\n') rows.push([]); }
    else cell += c;
  }
  rows.at(-1).push(cell.trim());
  return rows.filter(r => r.some(x => x));
}
function csv(text, out, unit) {
  const [head, ...rows] = table(text), col = {};
  head.forEach((h, i) => { for (const [k, names] of Object.entries(COLUMNS)) if (names.includes(h.toLowerCase())) col[k] = i; });
  const german = head.some(h => ['datum', 'aktivitätstyp'].includes(h.toLowerCase()));
  const isActivity = col.time != null && col.sport != null;
  if (col.date == null || !(isActivity || ['sleep', 'hrv', 'rhr', 'battery', 'stress'].some(k => col[k] != null)))
    throw Error('Spalten nicht erkannt: ' + head.join(', '));
  const num = s => { if (!s || s === '--') return null;
    s = german || s.includes(',') && !/,\d{3}($|\.)/.test(s) ? s.replace(/\.(?=\d{3})/g, '').replace(',', '.') : s.replace(/,/g, '');
    const n = Number(s); return Number.isFinite(n) ? n : null; };
  for (const r of rows) {
    const get = k => r[col[k]] || '', raw = get('date'), g = raw.match(/^(\d\d?)\.(\d\d?)\.(\d{4})(.*)$/);
    const date = g ? `${g[3]}-${g[2].padStart(2, '0')}-${g[1].padStart(2, '0')}${g[4]}` : raw;
    const t = /^\d{4}-\d\d-\d\d/.test(date) ? new Date(date.length === 10 ? date + 'T12:00' : date.replace(' ', 'T')).getTime() : NaN;
    if (!(t < Date.now() + 864e5)) { out.invalid++; continue; }
    const parts = s => s.split(':').map(x => Number(x.replace(',', '.')));
    if (isActivity) {
      const p = parts(get('time')), min = p.length === 3 ? p[0] * 60 + p[1] + p[2] / 60 : p.length === 2 ? p[0] + p[1] / 60 : NaN;
      const a = {start: t, sport: get('sport') || 'Unbekannt', title: get('title') || get('sport') || 'Einheit'};
      check(a, 'min', Math.round(min) || null, out);
      if (!a.min) { out.invalid++; continue; }
      let km = num(get('km'));
      if (km != null) km = /schwimm|swim/i.test(a.sport) ? km / 1000 : unit === 'mi' ? km * 1.609344 : km;
      check(a, 'km', km, out); check(a, 'hr', num(get('hr')), out);
      out.activities.push(a);
    } else {
      const d = {date: date.slice(0, 10)}, s = get('sleep'), m = s.match(/^(\d+)\s*(?:h|:)\s*(\d+)/);
      check(d, 'sleep', m ? Number(m[1]) + m[2] / 60 : num(s), out);
      for (const k of ['hrv', 'rhr', 'battery', 'stress']) check(d, k, num(get(k).replace(/\s*(ms|bpm)$/i, '')), out);
      if (Object.keys(d).length > 1) out.days.push(d); else out.invalid++;
    }
  }
}
// FIT: liest nur die Zusammenfassung je Einheit (session, Nachricht 18)
function fit(buf, out) {
  const v = new DataView(buf); let p = v.getUint8(0); const end = p + v.getUint32(4, true), defs = {};
  if (end > v.byteLength) throw Error('FIT-Datei ist unvollständig');
  while (p < end) {
    const h = v.getUint8(p++), local = h & 128 ? (h >> 5) & 3 : h & 15;
    if (!(h & 128) && h & 64) {
      const little = v.getUint8(p + 1) === 0, global = v.getUint16(p + 2, little), count = v.getUint8(p + 4); p += 5;
      const fields = [];
      for (let i = 0; i < count; i++, p += 3) fields.push([v.getUint8(p), v.getUint8(p + 1)]);
      let extra = 0;
      if (h & 32) { const n = v.getUint8(p++); for (let i = 0; i < n; i++, p += 3) extra += v.getUint8(p + 1); }
      defs[local] = {little, global, fields, extra};
      continue;
    }
    const d = defs[local]; if (!d) throw Error('FIT-Datei ist beschädigt');
    const f = {};
    for (const [id, size] of d.fields) {
      if (d.global === 18) {
        const x = size === 4 ? v.getUint32(p, d.little) : size === 1 ? v.getUint8(p) : null;
        if (x !== null && x !== (size === 4 ? 0xFFFFFFFF : 255)) f[id] = x;
      }
      p += size;
    }
    p += d.extra;
    if (d.global !== 18) continue;
    if (f[2] == null || f[8] == null) { out.invalid++; continue; }
    const sport = {1: 'Laufen', 2: 'Radfahren', 5: 'Schwimmen', 10: 'Training', 11: 'Gehen', 17: 'Wandern'}[f[5]] || 'Sonstige';
    const a = {start: (f[2] + 631065600) * 1000, sport, title: sport};
    check(a, 'min', Math.round(f[8] / 60000), out);
    if (!a.min) continue;
    check(a, 'km', f[9] == null ? null : f[9] / 100000, out); check(a, 'hr', f[16] ?? null, out);
    out.activities.push(a);
  }
}
async function unzip(buf, out, unit, depth) {
  const v = new DataView(buf); let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw Error('ZIP ist beschädigt');
  const count = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true);
  if (count === 65535 || p === 0xFFFFFFFF) throw Error('ZIP ist zu groß, bitte entpacken');
  for (let i = 0; i < count; i++) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), n = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, n));
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    if (!/\.(csv|fit|zip)$/i.test(name)) { if (!name.endsWith('/')) out.skipped++; continue; }
    const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    let data = buf.slice(start, start + size);
    if (method === 8) data = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
    await read(name, data, out, unit, depth + 1);
  }
}
async function read(name, buf, out, unit, depth = 0) {
  try {
    const sign = (a, b) => new TextDecoder().decode(buf.slice(a, b));
    if (sign(8, 12) === '.FIT') fit(buf, out);
    else if (sign(0, 2) === 'PK' && depth < 3) await unzip(buf, out, unit, depth);
    else if (/\.csv$/i.test(name)) {
      let text = new TextDecoder().decode(buf);
      if (text.includes('\uFFFD')) text = new TextDecoder('windows-1252').decode(buf);
      csv(text, out, unit);
    } else throw Error('Format wird nicht unterstützt');
  } catch (e) { out.errors.push(esc(name + ': ' + e.message)); }
}
const same = (a, b) => Math.abs(a.start - b.start) < 120000 && Math.abs(a.min - b.min) <= 2;
async function prepare(files) {
  message = 'Dateien werden gelesen …'; pending = null; render();
  const out = {activities: [], days: [], warnings: 0, invalid: 0, skipped: 0, errors: []};
  const unit = $('#source-unit')?.value || 'km';
  for (const f of files) await read(f.name, await f.arrayBuffer(), out, unit);
  const old = await stored(), fresh = [], days = new Map(old.days.map(d => [d.date, d])), changed = new Map();
  let duplicates = 0, newValues = 0;
  for (const a of out.activities) {
    if ([...old.activities, ...fresh].some(b => same(a, b))) duplicates++;
    else fresh.push({...a, id: `${a.start}-${a.min}`});
  }
  for (const d of out.days) {
    const have = days.get(d.date) || {date: d.date};
    const add = Object.keys(d).filter(k => k !== 'date' && have[k] == null);
    if (!add.length) { duplicates++; continue; }
    add.forEach(k => have[k] = d[k]); newValues += add.length; days.set(d.date, have); changed.set(d.date, have);
  }
  pending = {...out, activities: fresh, days: [...changed.values()], duplicates, newValues};
  message = ''; render();
}
async function save() {
  const p = pending, db = await database(), tx = db.transaction(['activities', 'days'], 'readwrite');
  p.activities.forEach(a => tx.objectStore('activities').put(a));
  p.days.forEach(d => tx.objectStore('days').put(d));
  tx.oncomplete = () => { sessionStorage.setItem('gp-summary', `Import abgeschlossen: ${p.activities.length} Einheiten, ${p.newValues} Tageswerte, ${p.duplicates} Duplikate übersprungen.`); location.reload(); };
  tx.onerror = tx.onabort = () => { message = 'Speichern fehlgeschlagen. Es wurde nichts übernommen.'; render(); };
}
function preview() {
  const p = pending;
  return `<h2>Vorschau, noch nicht gespeichert</h2><p>${p.activities.length} neue Einheiten (Analyse: Training)<br>
    ${p.newValues} neue Tageswerte (Schlaf, HRV, Ruhepuls, Body Battery, Stress)<br>${p.duplicates} Duplikate, ${p.invalid} fehlerhafte Zeilen oder Einheiten, ${p.warnings} unplausible Werte verworfen, ${p.skipped} andere Dateien im ZIP übersprungen</p>
    ${p.errors.slice(0, 5).map(e => `<p class="demo err">${e}</p>`).join('')}<div class="list">` +
    p.activities.slice(0, 5).map(a => `<div class="item"><span>${esc(a.title)}<br><small>${new Date(a.start).toLocaleDateString('de-DE')}, ${esc(a.sport)}</small></span><span>${a.min} min<br><small>${a.km ? dist(a.km) : 'keine Distanz'}, ${a.hr ? a.hr + ' bpm' : 'kein Puls'}</small></span></div>`).join('') +
    p.days.slice(0, 5).map(d => `<div class="item"><span>${d.date}</span><small>${Object.keys(d).slice(1).map(k => DEMO.metrics[k].name + ': ' + value(k, d[k])).join('<br>')}</small></div>`).join('') +
    `</div><p></p>${p.activities.length + p.days.length ? '<button class="btn" data-save>Importieren</button> ' : ''}<button class="btn" data-cancel>Verwerfen</button>`;
}
const settings = views.more;
views.more = () => `<h2>Garmin-Daten importieren</h2>
  <label id="drop" class="card">Dateien hierher ziehen oder auswählen (CSV, FIT, ZIP)<br><input type="file" id="file" multiple accept=".csv,.fit,.zip"></label>
  <p class="mute">Distanzen in der CSV sind in <select id="source-unit"><option value="km">Kilometern</option><option value="mi">Meilen</option></select></p>
  <p role="status">${message || sessionStorage.getItem('gp-summary') || ''}</p>` + (pending ? preview() : '') +
  settings().replace(/<h2>Datenschutz<\/h2>.*$/s, '') +
  `<h2>Deine Daten</h2><p class="mute">${REAL ? 'Du siehst deine importierten Daten.' : 'Du siehst erfundene Demodaten.'} Alles bleibt in diesem Browser, nichts wird übertragen.</p>
  <button class="btn" data-export>Daten exportieren</button> <button class="btn" data-erase>Importierte Daten löschen</button>`;
document.addEventListener('change', e => { if (e.target.id === 'file') prepare([...e.target.files]); });
for (const type of ['dragover', 'drop']) document.addEventListener(type, e => {
  e.preventDefault();
  if (type === 'drop' && page === 'more') prepare([...e.dataTransfer.files]);
});
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-save],[data-cancel],[data-export],[data-erase]');
  if (!t) return;
  const s = t.dataset;
  if ('save' in s) { t.disabled = true; await save(); }
  if ('cancel' in s) { pending = null; render(); }
  if ('export' in s) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(await stored())], {type: 'application/json'}));
    a.download = 'garmin-pulse-daten.json'; a.click();
  }
  if ('erase' in s) {
    if (!s.sure) { s.sure = 1; t.textContent = 'Wirklich löschen? Nochmal tippen'; return; }
    const tx = (await database()).transaction(['activities', 'days'], 'readwrite');
    tx.objectStore('activities').clear(); tx.objectStore('days').clear();
    tx.oncomplete = () => { sessionStorage.removeItem('gp-summary'); localStorage.removeItem('gp-game-real'); localStorage.removeItem('gp-coach-real'); location.reload(); };
  }
});
render();
