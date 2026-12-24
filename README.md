# Wetter

Installierbare Wetter-PWA (Vite + React + TypeScript) für aktuelle
Wetterinformationen, Karten und Offline-Nutzung. Monochromes Bauhaus-Design
(Papier, Tinte, neutrale Grautöne), Unsicherheit aus ECMWF-Ensemble und ein
großes Wetterbild auf der Wetterseite. Kein Backend, keine Tracker, keine
Konten.

## Features

- **Aktuelle Lage:** Hero mit Wetterbild, aktueller Zustand, Trends und
  Nowcast (15 Minuten).
- **Stundenverlauf:** Diagramm und Liste, 120 Stunden.
- **10 Tage:** Tagesliste mit Tagesdetails (Min/Max, Niederschlag,
  Wind, Sonnenauf-/untergang u. a.).
- **Details:** Erweiterte Werte wie Luftfeuchtigkeit, Druck, Sichtweite, UV.
- **Unsicherheit:** Ensemble-Bänder und Streuung aus dem
  Open-Meteo-Ensemble (ECMWF u. a.), mit Erklärung.
- **Luftqualität & Pollen:** CAMS/Copernicus über Open-Meteo.
- **DWD-Warnungen:** Amtliche Warnungen für Deutschland (WFS).
- **Karte:** Wetterlage, Niederschlag, Wind, Temperatur, UV, Radar und
  Satellit (DWD-WMS), Layer-Auswahl, Legende, Zeitleiste, Deutschland-
  und Europa-Ansichten. Die Karte wird lazy geladen.
- **Orteverwaltung:** Suche (Geocoding), „Mein Standort“, Reihenfolge,
  entfernen, teilen (Web Share/Clipboard).
- **Einstellungen:** Einheiten, 12/24 h, dunkles Theme, Installationshinweis,
  Cache leeren, Quellen & Datenschutz.
- **PWA/Offline:** Installierbar, Service Worker, IndexedDB-Cache für
  letzte Daten, Offline-Banner.

### Bewusst nicht in v1

Hintergrund-Push, Homescreen-Widgets, Konten/Sync, globale Warnungen und
Radare, Frontlinien, Share-Grafik, native Store-Apps, Mehrsprachigkeit.

## Architektur & Projektstruktur

```
src/api/        API-Zugriffe, Zod-Schemas, React Query, IndexedDB-Cache
src/domain/      Reine Domänenlogik (Unsicherheit, Nowcast, Alerts, Zeit, Einheiten)
src/features/   Seiten und Bereiche (weather, map, places, settings, uncertainty, info)
src/components/ Gemeinsame UI-Bausteine
src/pwa/        Service-Worker-Registrierung, Online-Status, Installationshinweise
src/test/       MSW-Handler, Fixtures, Test-Setup
src/app/        App-Shell, Router (Hash-Routing)
src/styles/     Tokens, Layout, Komponenten
e2e/            Playwright-End-to-End-Tests
scripts/        Smoke-Test, Budget-Prüfung, Icon-Generierung
public/         Icons, Schrift-Lizenztext, .nojekyll
```

Datenfluss: API-Antworten werden mit Zod validiert, in die Domäne
umgesetzt und über React Query geladen; letzte Daten werden in IndexedDB
gecacht. Orte und Einstellungen liegen in `localStorage`. Die Karte
(MapLibre GL JS) wird erst bei Bedarf geladen (lazy Route).

## Datenquellen & Attributionen

- **Open-Meteo** (Forecast, Ensemble, Geocoding, Air Quality) –
  Wetterdaten von [Open-Meteo.com](https://open-meteo.com/), CC BY 4.0.
- **DWD** (WFS-Warnungen, WMS-Kartenlayer) – [Deutscher Wetterdienst
  (DWD), CC BY 4.0](https://www.dwd.de/DE/leistungen/opendata/opendata_node.html).
- **Prognosemodell je Staat:** Die Vorhersage wird über Open-Meteo mit dem
  nationalen Modell des Landes abgerufen, in dem der Ort liegt (`models=`;
  z. B. `icon_seamless` für DWD ICON in Deutschland, `meteofrance_seamless`,
  `ukmo_seamless`, `gfs_seamless`, `meteoswiss_icon_seamless` u. a.). Für
  Länder ohne angebundenes nationales Modell oder ohne bekannten Ländercode
  wählt Open-Meteo Best Match automatisch ein passendes Modell. Je nach
  nationalem Modell sind spätere Zeitschritte ggf. nicht verfügbar. Das
  Unsicherheits-Ensemble bleibt `ecmwf_ifs025`.
- **BigDataCloud** (Reverse-Geocoding, nur bei „Mein Standort“, nach
  Standortfreigabe) – bestimmt Land/Region für die Modellwahl.
- **CAMS/Copernicus** über Open-Meteo für Luftqualität und Pollen.
- **OpenFreeMap / OpenStreetMap** für die Basiskarte –
  „OpenFreeMap © OpenMapTiles · Data from OpenStreetMap“.
- **Jost** unter SIL Open Font License 1.1 (selbst gehostet).

Vollständige Attributionen, Lizenztexte und Quellenübersicht:
[ATTRIBUTIONS.md](ATTRIBUTIONS.md). Die Pflicht-Attributionen sind auch
in der App sichtbar (Quellen-Seite `#/info/quellen`, Fußzeile der
Wetterseite, Karte, Warnungen).

### Datenschutz in Kurzform

Keine Cookies, keine Tracker, keine Konten, keine Werbung, keine Analytics.
Der Standort wird nur nach ausdrücklicher Aktion gelesen und lokal
gespeichert. Für Vorhersagen werden Koordinaten an Open-Meteo bzw. DWD
übermittelt – notwendiger Teil der Funktion. Bei „Mein Standort“ werden die
Koordinaten einmalig an BigDataCloud zur Bestimmung von Land/Region
übermittelt. Orte und Cache liegen ausschließlich auf dem Gerät und lassen
sich in den Einstellungen löschen. Externe Verbindungen: Open-Meteo, DWD,
BigDataCloud (nur Standort-Reverse-Geocoding), OpenFreeMap. Keine
Google-Fonts. Eine vollständige Datenschutzerklärung ist vor öffentlichem
Launch zu ergänzen.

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
`.github/workflows/deploy.yml`. Ablauf: `npm ci`, Lint, Typecheck,
Tests (`npm test -- --run`), Build mit `BASE_PATH`, Performance-Budgets,
`configure-pages`, `upload-pages-artifact` (`dist`), `deploy-pages` im Job
`deploy` mit `environment: github-pages`. Es werden keine Secrets
benötigt; Permissions sind auf `contents: read`, `pages: write` und
`id-token: write` beschränkt. Der Workflow holt `BASE_PATH` aus dem
Repository-Namen: bei Projektseiten `/<repo>/`, bei `username.github.io`
wird `/` verwendet. `public/.nojekyll` wird mit ausgeliefert.

Nach dem Deploy prüfen:

- URL unter dem Projektpfad öffnen, z. B.
  `https://<benutzer>.github.io/<repo>/`.
- Hard-Reload auf `#/karte` testen (Hash-Routing, Service-Worker-Scope
  = Projektpfad, Manifest `start_url`/Icons laden).
- Installation auf Android/iPhone, Offline-Test, Lighthouse.

Falls die URL oder der Repository-Name abweicht, `BASE_PATH` im
Workflow korrigieren.

## Teststrategie

- **Unit-Tests (Vitest + jsdom):** Domänenlogik, API/Schemas, Stores,
  Komponenten. 66 Dateien, 511 Tests.
- **Komponenten-Tests mit MSW:** HTTP-APIs werden gemockt
  (`src/test/`); keine Live-Netzwerkzugriffe.
- **E2E (Playwright):** Chromium und WebKit gegen einen lokalen
  Produktions-Build unter `/WetterApp/`, mit gemockten APIs. 19 Tests
  bestanden, 1 übersprungen (Offline-Reload in WebKit, begründet).
- **Smoke-Test (`npm run smoke`, opt-in):** Prüft die Live-Quellen
  (Open-Meteo Forecast/Ensemble/Geocoding/Air Quality, DWD WFS/WMS,
  OpenFreeMap). Läuft nicht in CI.
- **Manuelle Abnahme:** Echte Geräte – iPhone (Safari + installierte PWA),
  Android (Chrome + installierte PWA) und Desktop (Tastaturbedienung,
  großer Viewport, reduzierte Bewegung). Nicht automatisierbar:
  Geolocation-Dialog, Standalone-Start, Installations-Buttons,
  WebGL-Verhalten auf Geräten.

## Performance-Budgets

Geprüft mit `npm run budgets` nach `BASE_PATH=/WetterApp/ npm run build`
(gzip, Karten-Chunk per dynamischem Import ausgeschlossen):

| Kategorie                                         | Gemessen       | Budget | Status |
| ------------------------------------------------- | -------------- | ------ | ------ |
| Initiales JS (ohne Karten-Chunk)                  | 177,6 KB gzip  | 200 KB | OK     |
| Karten-Chunk (MapLibre + Worker + BigPictureMap)  | 405,2 KB gzip  | 420 KB | OK     |
| Fonts (`*.woff2`)                                 | 26,0 KB gzip   | 60 KB  | OK     |

Das Karten-Budget wurde von 400 auf 420 KB angehoben, weil MapLibre GL JS v6
seinen Web-Worker als separate Datei benötigt (Fix für fehlgeschlagene
Worker-Initialisierung im Produktions-Build); ohne Worker lud die Karte nicht.

## Abnahmestand (§11, Stand m6-05)

Geprüft am 2026-07-10 gegen die Abnahmekriterien v1 (§11) und die Risiken
(§12). „Erfüllt“ heißt: automatisiert nachgewiesen (Testdatei/Befehl).
Echte Geräteprüfungen sind nicht automatisierbar und stehen in der
Offen-Liste unten – sie wurden **nicht** behauptet.

| Kriterium (§11) | Status | Nachweis |
| --- | --- | --- |
| Installierbar (Android/iPhone), Standalone | teilweise | Manifest + PWA-Build (`vite.config.ts`); echte Installation/Standalone offen |
| Ortssuche, GPS, max. 12 Orte, Sortieren, Löschen, Wechseln | erfüllt | `src/features/places/placesStore.test.ts`, `PlacesPage.test.tsx` |
| Deep-Links (Ort, Karte/Layer, Unsicherheit) | erfüllt | `src/app/router.test.tsx`, `src/features/map/MapPage.test.tsx` |
| Live-APIs: Nowcast, Stunden, 10 Tage, Tagesdetails, Ensemble 51 | erfüllt | MSW-Komponententests; Live-Smoke `npm run smoke` zuletzt m6-01: 9/9 |
| Luftqualität/Pollen & DWD-Warnungen unabhängig | erfüllt | `AirQualitySection.test.tsx`, `AlertsSection.test.tsx` |
| Karte: Layer, Timeline, Legende, Attribution, Fallback | erfüllt | `MapPage.test.tsx`, `Legend.test.tsx`, `MapFallback.test.tsx` |
| Offline-App-Shell + Zeitstempel | teilweise | `WeatherPage.offline.test.tsx`; echter Offline-Betrieb auf Geräten offen |
| Cache-Grenze 8 Orte, Quota-fest | erfüllt | `src/api/cache.test.ts` |
| 429/500/Offline-Fehlerpfade, Retry nur 429/5xx | erfüllt | `src/api/queries.test.ts` (`shouldRetry`), `UncertaintyPanel.test.tsx` |
| Alt-Daten-Hinweis Ensemble > 12 h | erfüllt | `src/features/uncertainty/UncertaintyPanel.cache.test.tsx` (13 h vs. 1 h) |
| Einheiten/Theme/12-24 h ohne Netzabruf | erfüllt | Query-Keys enthalten nur Koordinaten (`queries.test.ts`); m6-05: „Letzte Aktualisierung“ respektiert `hour12` |
| Deutschland-Beschränkung Warnungen/Radar | erfüllt | `AlertsSection` (`isInGermany`), `LayerChips.test.tsx`, `MapPage.test.tsx` |
| Monochrom, nur Tokens (keine Buntfarben/Hex außerhalb `tokens.css`/`mapStyle.ts`) | erfüllt | `src/styles/tokens.test.ts`; `grep` über `src/` (Treffer nur Tests/`mapStyle.ts`) |
| Sichtbarer Fokus, Touch-Ziele ≥ 44 px | erfüllt | `global.css`, `components.css` (`min-height: 44px`); CSS-Prüfung m6-05 |
| `prefers-reduced-motion` (inkl. Karten-Play) | erfüllt | `MapPage.tsx` (Play-Gate), `useReducedMotion.test.ts` |
| Diagramme: `role="img"` + Textalternative/Datentabelle | erfüllt | `HourlyChart.test.tsx`, `RangeChart.test.tsx` |
| `aria-live`, genau ein `h1` pro Seite | erfüllt | m6-05: doppelte `<main>`-Landmarks entfernt; `AppLayout.test.tsx` |
| Kontraste WCAG AA (Text) | erfüllt | Berechnet: Tinte/Papier 16,7, `graphite` 7,8, Dark-`muted` 9,0; `muted-line` nur Raster-/Linienfarbe |
| Dark Mode vollständig | teilweise | Dark-Tokens in `tokens.css`; visuelle Geräteprüfung offen |
| Kein Backend, keine Keys/Tracker/Cookies, keine externen Fonts | erfüllt | `grep` über `src/`, `index.html`, `public/`, `package.json` (m6-05, keine Treffer) |
| Performance-Budgets | erfüllt | `BASE_PATH=/WetterApp/ npm run build` + `npm run budgets`: 177,6 / 405,2 / 26,0 KB gzip (Karten-Budget 420 KB inkl. MapLibre-Worker) |
| CI (lint, typecheck, Tests, Build, Budgets) | erfüllt | `.github/workflows/deploy.yml` |
| Hash-Routing, SW-Scope unter Unterpfad | erfüllt | `src/app/router.tsx`, Build mit `BASE_PATH=/WetterApp/` |
| Lighthouse (mobil) | offen | Kein Chrome/Chromium im Arbeitsumfeld, keine Playwright-Browser installiert; kein Ergebnis erfunden. Nach Installation z. B. `npx lighthouse http://localhost:4173/WetterApp/ --preset=mobile --output=json --output-path=.pi-build/lighthouse.json` gegen `vite preview` |

### Nur auf echten Geräten prüfbar (offen)

- iPhone Safari: Installation über „Zum Home-Bildschirm“, Standalone-Start, Geolocation-Dialog, WebGL-Karte, Offline-Reload.
- Android Chrome: Installation, Standalone, Geolocation, WebGL-Karte, Offline-Verhalten.
- Echte Live-APIs unter Feldbedingungen: DWD-WMS/WFS-Verfügbarkeit, Open-Meteo-Limits (429), Kartenkacheln offline.
- Tastaturbedienung und Screenreader (NVDA/VoiceOver) im Browser.
- E2E (`npm run e2e`) – zuletzt erneut ausgeführt: 19 passed, 1 skipped (Offline-Reload WebKit); Browser-Binaries für Chromium und WebKit vorhanden.

## Bekannte Grenzen & Risiken

- DWD-Warnungen und Radar/Satellit sind nur für Deutschland bzw. das
  DWD-Abdeckungsgebiet verfügbar.
- Kartenkacheln werden nicht offline gespeichert; offline steht nur die
  App-Shell und der letzte Daten-Cache zur Verfügung.
- Ensembles können unterdispersiv sein (zu schmale Streuung); die
  angezeigten Werte sind Modellwerte, keine Messungen an Wetterstationen.
- Open-Meteo Free-Tier ist nicht-kommerziell; bei wachsender Nutzung
  sind Konditionen und Limits zu prüfen.
- WMS-Layer und -Styles können sich beim DWD ändern; die App lädt
  `GetCapabilities` und fällt bei fehlenden Layern auf eine vereinfachte
  Ansicht zurück.

## Mitwirkung & Lizenz

Der App-Code ist noch nicht lizenziert; die Lizenz wird vom Betreiber
festgelegt. Lizenzen von Daten, Karten, Schrift und Abhängigkeiten:
[ATTRIBUTIONS.md](ATTRIBUTIONS.md) und `LICENSES/`.
