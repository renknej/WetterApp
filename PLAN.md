# Umbauplan: Wetter-App im Google-Wetter-Stil

## Ziel

Die bestehende statische PWA (GitHub Pages, kein Backend, keine Tracker/Cookies) wird
optisch und strukturell an den Google-Wetter-Stil angelehnt: weiche Material-3-Verläufe,
großzügig abgerundete Karten, farbige Wetter-Illustrationen, helle und dunkle Variante.
Auf dem iPhone-Bildschirm (Ziel 393 × 852 px) sollen alle relevanten Wetterdaten ohne
Scrollen sichtbar sein.

## Rahmenbedingungen

- Deutschsprachige Oberfläche, Qualitätsstandards bleiben: Typecheck, Lint, Unit-,
  Komponenten- und E2E-Tests, Performance-Budgets.
- Keine Secrets/API-Keys ausgeben, keine kostenpflichtigen APIs, keine Konten, kein Push,
  keine Widgets, keine Native-Apps.
- Commits, Push und Deploy nur auf ausdrückliche Anweisung.

## Datenquellen (danach)

| Zweck | Quelle |
| --- | --- |
| Vorhersage | Open-Meteo Forecast (nationales Modell je Land via `models`) |
| Unsicherheit | Open-Meteo Ensemble (ECMWF IFS 0,25°), **lazy** erst beim Öffnen des Unsicherheits-Sheets |
| Ortssuche | Open-Meteo Geocoding |
| Luftqualität / Pollen | Open-Meteo Air Quality |
| „Mein Standort“ | optional BigDataCloud Reverse-Geocoding (4-s-Timeout) |
| Basiskarte | OpenFreeMap (farbige Styles `liberty`/`bright`, dunkel `dark`), Daten © OpenStreetMap |
| Radar | RainViewer (`weather-maps.json` + Raster-Kacheln) |
| Amtliche Warnungen | **nicht integriert** (Hinweis in Quellen/Attributionen) |

Entfallen: DWD-Warnungen (`api/dwdWarnings.ts`, `domain/alerts.ts`, `AlertsSection`,
Schema/Typen/Query-Key/Cache-Art, MSW-Handler, Fixtures, DWD-Nennungen), alle DWD-WMS-Layer
(`maps.dwd.de` wird nicht mehr angefragt), `layers.ts`, WMS-Capabilities-Logik,
`LayerChips`, `Legend`, `MapFallback`, monochrome Stil-Umfärbung, Jost-Schrift.

## Design

- Material-3-Tokens in `src/styles/tokens.css`: Farbrollen, Verläufe je Wetterkategorie und
  Tageszeit, Radien 24–28 px, weiche Schatten, `system-ui` statt Jost.
- `WeatherGlyph` farbig (Sonne, Wolken, Regen, Schnee, Gewitter, Nebel; Tag/Nacht).
- App-Shell: zentrierte Spalte ca. 440–480 px auf Desktop; Navigation mit 3 Tabs
  **Wetter · Karte · Orte**; Einstellungen über Zahnrad in der Top-Bar.
- Route `#/karte/:layer` leitet auf `#/karte` um.

## Wetterseite (Ein-Seiten-Layout, 393 × 852 px)

1. Ortszeile + Aktionen
2. Hero mit Verlauf: Ort, große Temperatur, Zustand, „gefühlt“, Hoch/Tief
3. Optionaler Nowcast-Hinweis
4. 12-h-Stundenleiste
5. 6 Tage + „Alle 10 Tage ›“
6. 4 Kennzahlen-Chips: Wind, Luftfeuchte, UV, AQI

Bottom-Sheets (auf Basis von `BottomSheet` mit Fokusfalle/Escape/Fokus-Rückgabe):

- **Alle 10 Tage** mit Unsicherheitsbändern
- **Tagdetails**
- **Stunden-Chart** (5 Tage; Temperatur/Regen/Wind)
- **Details** (Messwerte, Luftqualität, Pollen)
- **Unsicherheit** (Ensemble wird erst hier geladen)

## Karte

- OpenFreeMap-Basiskarte farbig (hell/dunkel passend zum Theme), MapLibre weiterhin
  dynamisch nur auf `#/karte` (Worker per `?worker&url` + `setWorkerUrl`).
- RainViewer-Radar als Rasterquelle; Metadaten 5 min im Speicher cachen; nur gelieferte
  Frames anzeigen; kein Autoplay bei `prefers-reduced-motion`.
- Fehlerfall: Basiskarte ohne Radar + Hinweis „Radar derzeit nicht verfügbar“.

## Meilensteine

- **M1** DWD-Warnungen/DWD-Layer/Jost entfernen; RainViewer-Client (Zod-Schema, Timeout,
  5-min-Cache); OpenFreeMap farbig + Rasterquelle; `MapPage` vereinfachen.
- **M2** Tokens/Global/Components/Layout/Weather/Map-CSS; App-Shell mit 3 Tabs,
  Zahnrad in Top-Bar, Redirect `#/karte/:layer`.
- **M3** `WeatherPage` als Ein-Seiten-Layout; neues `Hero`; farbiges `WeatherGlyph`;
  `SummaryMetricChips`; Ensemble nicht mehr beim Mount; kompakte Lade-/Fehler-/Offline-Zustände.
- **M4** Sheets `DailySheet`, `HourlySheet`, `DetailsSheet`, `UncertaintySheet`.
- **M5** Tests anpassen/ergänzen (RainViewer, Sheets, kein Ensemble-Request beim Mount,
  keine Warnungen, E2E 393 × 852 ohne Überlauf, keine `maps.dwd.de`-Requests), Budgets
  neu messen und senken, README/ATTRIBUTIONS/`SourcesPage` aktualisieren.
- **M6** erst nach ausdrücklicher Freigabe: Commit, Push, Deploy und Live-Prüfung.
