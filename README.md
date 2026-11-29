# Knuckle Chaos

Ein chaotischer Ego-Kneipenprügler im Klötzchen-Look: sechs Locations, Slapstick, Finisher, Hüte, Kronleuchter, Bierduschen und ein Boss, der Leute frisst. Solo oder zu zweit im **Multiplayer**.

## Herunterladen und spielen

1. Unter **[Releases](../../releases/latest)** die Datei `KnuckleChaos.exe` herunterladen.
2. Starten. Windows SmartScreen kann warnen, weil die EXE nicht signiert ist: „Weitere Informationen“ → „Trotzdem ausführen“.
3. Das Spiel sucht beim Start selbst nach Updates und installiert sie mit einem Klick.

## Multiplayer

Im Hauptmenü auf **Multiplayer**: Einer klickt **Spiel erstellen**, der andere wählt das Spiel aus der Liste und klickt **Beitreten**. Keine IP, kein Code, keine Portfreigabe.

## Steuerung (Auszug)

Linksklick Schlag · Rechtsklick Haken/Werfen · F Tritt · V Schelle · C Kopfnuss · Q Block · E Aufheben · G Packen · B Reinstopfen/Hut aufsetzen · X Finisher · R Rausch · F11 Vollbild

## Entwickeln

- `game/` enthält das Spiel (HTML + JavaScript, Three.js).
- `desktop/` enthält die Electron-Hülle. Gebaut wird mit `npm install` und dann `npm run dist` im Ordner `desktop`.
