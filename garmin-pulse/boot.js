// Lädt lokale Daten (IndexedDB) und startet danach die App
'use strict';
let DAYS = 90, REAL = false, SOURCE = 'Demodaten';
const request = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
function database() {
  const r = indexedDB.open('garmin-pulse', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('activities', {keyPath: 'id'}); r.result.createObjectStore('days', {keyPath: 'date'}); };
  return request(r);
}
async function stored() {
  const db = await database(), get = n => request(db.transaction(n).objectStore(n).getAll());
  return {activities: await get('activities'), days: await get('days')};
}
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ago = t => { const a = new Date(t), b = new Date(); a.setHours(12, 0, 0, 0); b.setHours(12, 0, 0, 0); return Math.round((b - a) / 864e5); };
(async () => {
  try {
    const {activities, days} = await stored();
    if (activities.length || days.length) {
      REAL = true; SOURCE = 'Eigene Daten';
      DEMO.activities = activities.sort((a, b) => b.start - a.start).map(a => ({...a, title: esc(a.title), sport: esc(a.sport), day: ago(a.start)}));
      const all = [...DEMO.activities.map(a => a.day), ...days.map(d => ago(d.date + 'T12:00'))];
      DAYS = Math.min(1095, all.reduce((m, x) => Math.max(m, x + 1), 90));
      for (const [key, m] of Object.entries(DEMO.metrics)) {
        m.values = Array(DAYS).fill(null);
        days.forEach(d => { const i = DAYS - 1 - ago(d.date + 'T12:00'); if (i >= 0 && d[key] != null) m.values[i] = d[key]; });
      }
    }
  } catch (e) { SOURCE = 'Demodaten (Speicher nicht verfügbar)'; }
  for (const src of ['app.js', 'analysis.js', 'import.js', 'game.js', 'coach.js', 'cloud.js']) {
    const s = document.createElement('script'); s.src = src; s.async = false; document.body.append(s);
  }
})();
