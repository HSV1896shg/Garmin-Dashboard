# Garmin Pulse auf GitHub Pages veröffentlichen
1. ZIP entpacken.
2. Auf github.com ein neues Repository `garmin-pulse` anlegen ("Public").
3. "uploading an existing file": den INHALT des Ordners `garmin-pulse` hineinziehen, einschließlich des Ordners `icons`. "Commit changes".
4. Settings > Pages > Source "Deploy from a branch", Branch `main`, `/ (root)`, Save.
5. Nach einigen Minuten: https://DEINNAME.github.io/garmin-pulse/

## Installieren
- iPhone: in Safari öffnen > Teilen > "Zum Home-Bildschirm"
- Android: in Chrome öffnen > Menü > "App installieren"

Die installierte App einmal mit Internet öffnen, danach geht sie auch offline.

## Aktualisieren
Alle Dateien erneut hochladen und in `service-worker.js` die Versionsnummer (`garmin-pulse-1.0`) erhöhen.

## Datenschutz
Nur Programmdateien hochladen, NIE Garmin-Exporte oder Sicherungsdateien. Importierte Daten liegen nur im Browser des jeweiligen Geräts.
