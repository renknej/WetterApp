# Wetter

Installierbare Wetter-PWA (Vite + React + TypeScript) für aktuelle
Wetterinformationen, Regenradar und Offline-Nutzung. Optisch an den
Google-Wetter-Stil angelehnt: weiche Material-3-Verläufe, großzügig
abgerundete Karten und farbige Wetter-Illustrationen. Kein Backend, keine
Tracker, keine Konten.

## Features

- **Ein-Seiten-Wetter (393 × 852 px):** Hero mit Verlauf (Ort, Temperatur,
  Zustand, „gefühlt“, Hoch/Tief), Nowcast-Hinweis, 12-Stunden-Leiste,
  6 Tage + „Alle 10 Tage ›“ und vier Kennzahlen-Chips (Wind, Luftfeuchte,
  UV, AQI).
- **Bottom-Sheets:** Alle 10 Tage (mit Unsicherheitsbändern), Stunden-Chart
  (5 Tage), Details (Messwerte, Luftqualität, Pollen) und Unsicherheit.
- **Unsicherheit:** ECMWF-Ensemble-Bänder; das Ensemble wird erst beim Öffnen
  des Unsicherheits-Sheets geladen (nicht beim Seiten-Mount).
- **Regenradar:** OpenFreeMap-Basiskarte (farbig, hell/dunkel) + RainViewer-
  Radar mit Zeitleiste. Kein Autoplay bei `prefers-reduced-motion`.
- **Orteverwaltung:** Suche (Geocoding), „Mein Standort“, Reihenfolge,
  entfernen, teilen (Web Share/Clipboard).
- **Einstellungen:** Einheiten, 12/24 h, dunkles Theme, Installationshinweis,
  Cache leeren, Quellen & Datenschutz (über Zahnrad in der Top-Bar).
- **PWA/Offline:** Installierbar, Service Worker, IndexedDB-Cache für letzte
  Daten, Offline-Banner.

### Bewusst nicht in v1

Hintergrund-Push, Homescreen-Widgets, Konten/Sync, amtliche Wetterwarnungen,
Frontlinien, Share-Grafik, native Store-Apps, Mehrsprachigkeit.

## Architektur & Projektstruktur

```
src/api/        API-Zugriffe, Zod-Schemas, React Query, IndexedDB-Cache
src/domain/     Reine Domänenlogik (Unsicherheit, Nowcast, Zeit, Einheiten)
src/features/   Seiten und Bereiche (weather, map, places, settings, uncertainty)
src/components/ Gemeinsame UI-Bausteine (WeatherGlyph, BottomSheet, NavTabs)
src/pwa/        Service-Worker-Registrierung, Online-Status, Installationshinweise
src/test/       MSW-Handler, Fixtures, Test-Setup
src/app/        App-Shell, Router (Hash-Routing)
src/styles/     Design-Tokens (Material-3), Layout, Komponenten
e2e/            Playwright-End-to-End-Tests
scripts/        Smoke-Test, Budget-Prüfung, Icon-Generierung
public/         Icons, .nojekyll
```

Datenfluss: API-Antworten werden mit Zod validiert, in die Domäne umgesetzt
und über React Query geladen; letzte Daten werden in IndexedDB gecacht. Orte
und Einstellungen liegen in `localStorage`. Die Karte (MapLibre GL JS) wird
erst bei Bedarf geladen (lazy Route).

## Datenquellen & Attributionen

- **Open-Meteo** (Forecast, Ensemble, Geocoding, Air Quality) –
  Wetterdaten von [Open-Meteo.com](https://open-meteo.com/), CC BY 4.0.
- **Prognosemodell je Staat:** Die Vorhersage wird über Open-Meteo mit dem
  nationalen Modell des Landes abgerufen (`models=`, z. B. `icon_seamless`
  für DWD ICON in Deutschland). Das Unsicherheits-Ensemble bleibt
  `ecmwf_ifs025`.
- **RainViewer** (Regenradar) – [rainviewer.com](https://www.rainviewer.com/).
- **BigDataCloud** (Reverse-Geocoding, nur bei „Mein Standort“, nach
  Standortfreigabe) – bestimmt Land/Region für die Modellwahl.
- **CAMS/Copernicus** über Open-Meteo für Luftqualität und Pollen.
- **OpenFreeMap / OpenStreetMap** für die Basiskarte –
  „OpenFreeMap © OpenMapTiles · Data from OpenStreetMap“.

Amtliche Wetterwarnungen sind derzeit nicht integriert. Es werden keine
externen Schriften geladen (Systemschrift `system-ui`).

Vollständige Attributionen, Lizenzen und Quellenübersicht:
[ATTRIBUTIONS.md](ATTRIBUTIONS.md). Die Pflicht-Attributionen sind auch in der
App sichtbar (Quellen-Seite `#/info/quellen`, Fußzeile der Wetterseite, Karte).

### Datenschutz in Kurzform

Keine Cookies, keine Tracker, keine Konten, keine Werbung, keine Analytics.
Der Standort wird nur nach ausdrücklicher Aktion gelesen und lokal
gespeichert. Für Vorhersagen werden Koordinaten an Open-Meteo übermittelt –
notwendiger Teil der Funktion. Bei „Mein Standort“ werden die Koordinaten
einmalig an BigDataCloud zur Bestimmung von Land/Region übermittelt. Orte und
Cache liegen ausschließlich auf dem Gerät und lassen sich in den Einstellungen
löschen. Externe Verbindungen: Open-Meteo, RainViewer, BigDataCloud (nur
Standort-Reverse-Geocoding), OpenFreeMap. Keine Google-Fonts.

## Lokale Entwicklung

Voraussetzung: Node.js 24 (siehe `.nvmrc`).

```sh
npm ci               # Abhängigkeiten installieren
npm run dev          # Entwicklungsserver
npm run lint         # ESLint
npm run typecheck    # TypeScript-Prüfung
npm test -- --run    # Unit- und Komponenten-Tests
npm run build        # Typecheck + Produktions-Build
npm run preview      # Produktions-Build lokal ansehen
```

Build unter einem Unterpfad (wie auf GitHub Pages), z. B.:

```sh
BASE_PATH=/WetterApp/ npm run build
BASE_PATH=/WetterApp/ npm run preview
```

Weitere Prüfungen:

```sh
npm run budgets       # Performance-Budgets gegen dist prüfen
npm run e2e           # Playwright-E2E (Chromium + WebKit)
npm run e2e:install   # Browser für Playwright installieren (einmalig)
npm run smoke        # Live-Test aller API-Quellen (opt-in, Netzwerk nötig)
```

## GitHub Pages Deployment

Einmalig:

1. GitHub-Repository anlegen und den lokalen Stand pushen.
2. Repository: **Settings → Pages → Source: GitHub Actions** wählen.
   Repository public (oder GitHub-Plan mit Pages für private Repos).

Danach veröffentlicht jeder Push auf `main` die App über
`.github/workflows/deploy.yml`. Ablauf: `npm ci`, Lint, Typecheck, Tests,
Build mit `BASE_PATH`, Performance-Budgets, `upload-pages-artifact` und
`deploy-pages`. Es werden keine Secrets benötigt.

Nach dem Deploy prüfen:

- URL unter dem Projektpfad öffnen, z. B.
  `https://<benutzer>.github.io/<repo>/`.
- Hard-Reload auf `#/karte` testen (Hash-Routing, Service-Worker-Scope).
- Installation auf Android/iPhone, Offline-Test, Lighthouse.

## Teststrategie

- **Unit-/Komponenten-Tests (Vitest + jsdom):** Domänenlogik, API/Schemas,
  Stores, Komponenten. 59 Dateien, 448 Tests.
- **Komponenten-Tests mit MSW:** HTTP-APIs werden gemockt (`src/test/`);
  keine Live-Netzwerkzugriffe.
- **E2E (Playwright):** Chromium und WebKit gegen einen lokalen
  Produktions-Build unter `/WetterApp/`, mit gemockten APIs. 21 Tests
  bestanden, 1 übersprungen (Offline-Reload in WebKit, begründet).
- **Smoke-Test (`npm run smoke`, opt-in):** Prüft die Live-Quellen
  (Open-Meteo Forecast/Ensemble/Geocoding/Air Quality, RainViewer,
  OpenFreeMap). Läuft nicht in CI.
- **Manuelle Abnahme:** Echte Geräte – iPhone (Safari + installierte PWA),
  Android (Chrome + installierte PWA) und Desktop (Tastaturbedienung,
  großer Viewport, reduzierte Bewegung).

## Performance-Budgets

Geprüft mit `npm run budgets` nach `BASE_PATH=/WetterApp/ npm run build`
(gzip, Karten-Chunk per dynamischem Import ausgeschlossen):

| Kategorie                                        | Gemessen       | Budget | Status |
| ------------------------------------------------ | -------------- | ------ | ------ |
| Initiales JS (ohne Karten-Chunk)                 | 175,4 KB gzip  | 200 KB | OK     |
| Karten-Chunk (MapLibre + Worker + BigPictureMap) | 404,7 KB gzip  | 420 KB | OK     |
| Fonts (`*.woff2`)                                | 0,0 KB gzip    | 60 KB  | OK     |

## Bekannte Grenzen & Risiken

- Kartenkacheln werden nicht offline gespeichert; offline stehen nur die
  App-Shell und der letzte Daten-Cache zur Verfügung.
- Das Radar zeigt nur die von RainViewer gelieferten Frames der letzten
  Stunden.
- Ensembles können unterdispersiv sein (zu schmale Streuung); die angezeigten
  Werte sind Modellwerte, keine Messungen an Wetterstationen.
- Open-Meteo Free-Tier ist nicht-kommerziell; bei wachsender Nutzung sind
  Konditionen und Limits zu prüfen.

## Mitwirkung & Lizenz

Der App-Code ist noch nicht lizenziert; die Lizenz wird vom Betreiber
festgelegt. Lizenzen von Daten, Karten und Abhängigkeiten:
[ATTRIBUTIONS.md](ATTRIBUTIONS.md) und `LICENSES/`.
