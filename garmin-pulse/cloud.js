// Verbindung zu Supabase. Zugangsdaten gibst du in der App ein, nichts davon steht im Code.
'use strict';
let cloud = null, note = '', syncing = false;
try { cloud = JSON.parse(localStorage.getItem('gp-cloud')); } catch (e) {}
const saveCloud = () => localStorage.setItem('gp-cloud', JSON.stringify(cloud));

async function api(path, {method = 'GET', body, token} = {}) {
  let r;
  try {
    r = await fetch(cloud.url + path, {method, body: body && JSON.stringify(body),
      headers: {apikey: cloud.key, 'Content-Type': 'application/json', ...(token && {Authorization: 'Bearer ' + token})}});
  } catch (e) { throw Error('Keine Verbindung. Bist du online und stimmt die Project URL?'); }
  const data = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(Error(data?.fehler?.toString() || data?.msg || data?.error_description || data?.message || 'Serverfehler ' + r.status), {status: r.status});
  return data;
}
async function session(grant, body) {
  const s = await api('/auth/v1/token?grant_type=' + grant, {method: 'POST', body});
  cloud.refresh = s.refresh_token; saveCloud();
  return s.access_token;
}
const renew = () => session('refresh_token', {refresh_token: cloud.refresh}).catch(e => {
  if (e.status === 400 || e.status === 401) throw Error('Anmeldung abgelaufen. Bitte abmelden und neu verbinden.');
  throw e;
});
async function pages(query, token) {
  const all = [];
  for (let offset = 0; ; offset += 1000) {
    const part = await api(`/rest/v1/${query}&limit=1000&offset=${offset}`, {token});
    all.push(...part);
    if (part.length < 1000) return all;
  }
}
const sportName = k => /running/.test(k) ? 'Laufen' : /cycling|biking/.test(k) ? 'Radfahren' : /strength/.test(k) ? 'Kraft'
  : /swimming/.test(k) ? 'Schwimmen' : /walking|hiking/.test(k) ? 'Gehen' : (k || 'Sonstige').replaceAll('_', ' ');
const pos = x => typeof x === 'number' && x > 0 ? x : null;

async function pull(token) {
  const acts = await pages('activities?order=garmin_id&select=id:garmin_id,start:raw->>startTimeGMT,type:raw->activityType->>typeKey,title:raw->>activityName,sec:raw->duration,m:raw->distance,hr:raw->averageHR,load:raw->activityTrainingLoad', token);
  const rows = await pages('daily_data?order=day,kind&kind=in.(summary,sleep,hrv)&select=day,kind,s:raw->sleepTimeSeconds,hrv:raw->lastNightAvg,rhr:raw->heartRate->restingValue,bb:raw->bodyBattery->maxValue,stress:raw->stress->avgLevel', token);
  const state = (await api('/rest/v1/sync_state?select=last_success_at,last_error', {token}))[0] || {};
  cloud.last = state.last_success_at; cloud.error = state.last_error; saveCloud();
  const activities = acts.map(a => ({id: 'g-' + a.id, start: Date.parse(a.start.replace(' ', 'T') + 'Z'), sport: sportName(a.type),
    title: a.title || sportName(a.type), min: Math.round(a.sec / 60), km: pos(a.m) && a.m / 1000, hr: pos(a.hr) && Math.round(a.hr), load: pos(a.load)}))
    .filter(a => a.start && a.min > 0);
  const days = {};
  const set = (date, key, v) => { if (v != null) (days[date] ||= {date})[key] = v; };
  rows.forEach(r => {
    if (r.kind === 'sleep') set(r.day, 'sleep', pos(r.s) && r.s / 3600);
    if (r.kind === 'hrv') set(r.day, 'hrv', pos(r.hrv));
    if (r.kind === 'summary') { set(r.day, 'rhr', pos(r.rhr)); set(r.day, 'battery', pos(r.bb)); set(r.day, 'stress', pos(r.stress)); }
  });
  activities.forEach(a => { if (a.load) { const d = new Date(a.start).toLocaleDateString('sv-SE'); set(d, 'load', (days[d]?.load || 0) + Math.round(a.load)); } });
  const fingerprint = JSON.stringify([activities, days]);
  let hash = 0; for (const c of fingerprint) hash = (hash * 31 + c.charCodeAt(0)) | 0;
  if (cloud.hash === hash && REAL) return false;
  if (!activities.length && !Object.keys(days).length) return false;
  const old = await stored(), db = await database(), tx = db.transaction(['activities', 'days'], 'readwrite');
  const A = tx.objectStore('activities'), D = tx.objectStore('days'), known = Object.fromEntries(old.days.map(d => [d.date, d]));
  old.activities.forEach(a => { if (String(a.id).startsWith('g-') || activities.some(b => same(a, b))) A.delete(a.id); });
  activities.forEach(a => A.put(a));
  Object.values(days).forEach(d => D.put({...known[d.date], ...d}));
  await new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(Error('Speichern auf dem Gerät fehlgeschlagen')); });
  cloud.hash = hash; saveCloud();
  return true;
}
async function refresh(runSync) {
  if (!cloud?.refresh || syncing) return;
  syncing = true; note = runSync ? 'Synchronisiere mit Garmin …' : ''; render();
  try {
    const token = await renew();
    let problem = '';
    if (runSync) await api('/functions/v1/garmin-sync', {method: 'POST', body: {}, token}).catch(e => problem = e.message);
    const changed = await pull(token);
    note = problem ? 'Synchronisierung fehlgeschlagen: ' + problem : runSync ? 'Synchronisierung abgeschlossen.' : '';
    if (changed) { sessionStorage.setItem('gp-note', note); return location.reload(); }
  } catch (e) { note = e.message; }
  syncing = false; render();
}
const stampText = () => cloud?.last ? 'Letzte Synchronisierung: ' + new Date(cloud.last).toLocaleString('de-DE', {dateStyle: 'short', timeStyle: 'short'}) : 'Noch nicht synchronisiert';
const panel = () => !cloud?.refresh
  ? `<h2>Mit Supabase verbinden</h2><div class="card connect"><input id="c-url" type="url" placeholder="Project URL" aria-label="Project URL"><input id="c-key" placeholder="Publishable Key" aria-label="Publishable Key" autocomplete="off">
     <input id="c-mail" type="email" placeholder="E-Mail" aria-label="E-Mail" autocomplete="username"><input id="c-pass" type="password" placeholder="Passwort" aria-label="Passwort" autocomplete="current-password">
     <button class="btn" data-connect>Verbinden</button></div><p role="status">${esc(note)}</p>`
  : `<h2>Garmin-Synchronisierung</h2><p>${stampText()}</p>${cloud.error ? `<p class="bad">Letzter Lauf: ${esc(cloud.error)}</p>` : ''}
     <button class="btn" data-sync ${syncing ? 'disabled' : ''}>Jetzt synchronisieren</button> <button class="btn" data-logout>Abmelden</button><p role="status">${esc(note)}</p>`;
const importView = views.more, startView = views.start;
views.more = () => panel() + importView().replace('Alles bleibt in diesem Browser, nichts wird übertragen.', 'Dateiimporte bleiben in diesem Browser.');
views.start = () => (cloud?.refresh ? `<p class="mute">${stampText()}</p><button class="btn" data-sync ${syncing ? 'disabled' : ''}>Synchronisieren</button><p role="status">${esc(note)}</p>` : '') + startView();

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-connect],[data-sync],[data-logout]');
  if (!t) return;
  if ('sync' in t.dataset) return refresh(true);
  if ('connect' in t.dataset) {
    const val = id => $('#c-' + id).value.trim(), url = val('url').replace(/\/+$/, ''), key = val('key'), email = val('mail'), password = $('#c-pass').value;
    let role = ''; try { role = JSON.parse(atob(key.split('.')[1])).role; } catch (x) {}
    const problem = !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) ? 'Die Project URL muss wie https://abc.supabase.co aussehen.'
      : key.startsWith('sb_secret_') || role === 'service_role' ? 'Das ist ein Secret Key. Bitte nur den Publishable Key verwenden.' : !key || !email || !password ? 'Bitte alle Felder ausfüllen.' : '';
    note = problem;
    if (!problem) {
      t.disabled = true; cloud = {url, key};
      try { await session('password', {email, password}); return refresh(false); }
      catch (x) { cloud = null; localStorage.removeItem('gp-cloud'); note = 'Verbindung fehlgeschlagen: ' + x.message; }
    }
    const msg = $('#view [role=status]'); msg.textContent = note; t.disabled = false; return;
  }
  if (!t.dataset.sure) { t.dataset.sure = 1; t.textContent = 'Abmelden und Daten auf diesem Gerät löschen?'; return; }
  const tx = (await database()).transaction(['activities', 'days'], 'readwrite');
  tx.objectStore('activities').clear(); tx.objectStore('days').clear();
  tx.oncomplete = () => { ['gp-cloud', 'gp-game-real', 'gp-coach-real'].forEach(k => localStorage.removeItem(k)); location.reload(); };
});
note = sessionStorage.getItem('gp-note') || ''; sessionStorage.removeItem('gp-note');
render();
if (cloud?.refresh && navigator.onLine) refresh(false);
