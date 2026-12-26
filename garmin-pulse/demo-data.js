// NUR DEMODATEN (erfunden). Hier niemals echte Werte eintragen.
'use strict';
const wave = (base, amp, step) => Array.from({length: 90}, (_, i) =>
  Math.round((base + amp * Math.sin(i * step) + amp / 2 * Math.sin(i * 2.3)) * 10) / 10);
const DEMO = {
  metrics: {
    sleep:  {name: 'Schlaf', unit: 'h', color: '#4c9dff', values: wave(7.4, .7, .5)},
    hrv:    {name: 'HRV', unit: 'ms', color: '#2dd4bf', values: wave(58, 7, .31)},
    rhr:    {name: 'Ruhepuls', unit: 'bpm', color: '#82c99a', values: wave(54, 3, .27)},
    battery:{name: 'Body Battery', unit: '', color: '#2dd4bf', values: wave(68, 16, .7)},
    stress: {name: 'Stress', unit: '', color: '#4c9dff', values: wave(32, 9, .45)},
    load:   {name: 'Trainingsbelastung', unit: '', color: '#82c99a', values: wave(310, 70, .2)}
  },
  activities: [
    {day: 0, sport: 'Laufen', title: 'Lockerer Lauf', min: 38, km: 6.2, hr: 138},
    {day: 2, sport: 'Kraft', title: 'Ganzkörper', min: 45, km: 0, hr: 112},
    {day: 3, sport: 'Radfahren', title: 'Feierabendrunde', min: 72, km: 26.4, hr: 129},
    {day: 5, sport: 'Laufen', title: 'Waldlauf', min: 52, km: 8.5, hr: 144}
  ]
};
// Weitere erfundene Einheiten für die letzten 90 Tage
for (let d = 7; d < 90; d += 2 + d % 2) {
  const [sport, title, min, km, hr] = [['Laufen', 'Lockerer Lauf', 36, 6, 137], ['Radfahren', 'Radrunde', 65, 23, 128], ['Kraft', 'Ganzkörper', 45, 0, 110]][d % 3];
  DEMO.activities.push({day: d, sport, title, min: min + d % 7, km, hr});
}
