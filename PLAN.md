# WetterApp — Umsetzungsplan für eine installierbare Wetter-PWA

**Stand:** 22.12.2026 · **Planungsstand** · **Arbeitsverzeichnis:** `/Users/chr/Meine Ordner/WetterApp` (aktuell leer, noch kein Git-Repository)

**Arbeitstitel:** „Wetter“ (im Manifest und in der UI zentral änderbar)
**Zielplattformen:** Android (Chrome/Edge) und iPhone (Safari), installierbar als PWA
**Hosting:** GitHub Pages, ausschließlich statisch, kein eigener Server, keine API-Schlüssel im Client

---

## 1. Kurzfassung

Die App wird eine **installierbare Progressive Web App (PWA)**, die ohne Backend und ohne Benutzerkonto direkt auf GitHub Pages läuft. Sie bietet die Kernfunktionen sehr guter Wetter-Apps (aktuelle Lage, Nowcast, Stunden- und 10-Tage-Vorhersage, Details, Luftqualität, Warnungen, gespeicherte Orte) und ergänzt zwei profilbildende Funktionen:

1. **Unsicherheit der Prognose:** ein echtes Ensemble aus 51 ECMWF-Mitgliedern (Open-Meteo Ensemble API), dargestellt als Quantilsbänder und Wahrscheinlichkeiten für die nächsten 10 Tage – nicht als Scheingenauigkeit oder Ampel.
2. **Das „große Wetterbild“:** eine kontinentale Wetterkartenansicht (Europa im Fokus) mit DWD-WMS-Kartenlayern, Zeitleiste/Animation, Radar und Warnungen, abgestimmt auf das monochrome Design.

Das visuelle Leitbild ist ein **dezentes, monochromatisches Bauhaus-Design**: Papier und Tinte, klare Raster, geometrische Wetterzeichen, große Typografie, harte Kanten, keine Verläufe, keine dekorativen Schatten, keine Buntfarben. Funktion und Lesbarkeit stehen vor Ornament.

Der Plan ist so aufgebaut, dass er direkt als Arbeitsgrundlage für die Programmierung dient: Architektur, Datenverträge, Berechnungsregeln, Designsystem, Meilensteine mit Abnahmekriterien, Tests und Deployment.

---

## 2. Leitprinzipien

- **Statisch zuerst:** Alles läuft im Browser; GitHub Pages liefert nur Dateien aus. Kein Server, keine Datenbank, keine Geheimnisse.
- **Ehrliche Daten:** Modellwerte werden als Modellwerte benannt; Unsicherheit wird numerisch und visuell erklärt; fehlende Daten werden nie erfunden oder stillschweigend interpoliert.
- **Progressive Verbesserung:** Erst funktionierende Kernvorhersage, dann Unsicherheit, dann Karte, dann Komfort. Jede Zusatzquelle (Ensemble, Luftqualität, Warnungen, Karte) darf einzeln ausfallen, ohne die App unbrauchbar zu machen.
- **Form folgt Funktion:** Das Bauhaus-Design ist ein System aus Raster, Typografie, Kontrast und Geometrie – kein Retro-Poster-Schmuck.
- **Monochrom mit Bedeutung:** Unterscheidung erfolgt über Helligkeit, Muster, Strichstärke, Form und Text – nie allein über Farbe.
- **Mobil zuerst, Desktop vollwertig:** Ein Layoutsystem, das auf 360 px bis 1440+ px funktioniert; keine reine „geschrumpfte Desktop-App“.
- **Plattformgrenzen anerkennen:** Eine PWA ist installierbar, aber kein vollwertiger Ersatz für systemnahe Funktionen (Widgets, Hintergrund-Push, Watch-Apps, App-Store-Präsenz). Das wird im Produkt nicht vorgetäuscht (siehe § 4.3).

---

## 3. Funktionsumfang

### 3.1 Muss-Umfang (v1)

| Bereich | Funktionen | Datenquelle |
|---|---|---|
| **Ort & Einstieg** | Ortssuche (global, deutsche Namen), aktueller Standort per GPS, gespeicherte Orte (sortieren, löschen, wechseln), zuletzt geöffneter Ort, Deep-Links per Hash-URL | Open-Meteo Geocoding, Browser-Geolocation |
| **Aktuelle Lage** | Große Temperatur, Wetterzustand, „gefühlt wie“, Tageshoch/-tief, Niederschlag jetzt, Wind/Böen, Luftfeuchte, Druck, Wolken, Sicht, UV – als Hero und Detailraster | Open-Meteo Forecast |
| **Nowcast** | 15-Minuten-Niederschlag für die nächsten 2 Stunden, Balkenverlauf, Aussage „beginnt in ca. X Min.“ / „zieht in ca. X Min. ab“ nur bei erkennbarer Zustandsänderung; sonst „kein Niederschlag erwartet“ | Open-Meteo `minutely_15` |
| **Stundenverlauf** | 5 Tage (120 h) horizontal scrollbar bzw. als Chart; Temperatur, Niederschlagswahrscheinlichkeit/-menge, Wind/Böen, Wetterzeichen; Toggle Temperatur / Regen / Wind | Open-Meteo Forecast |
| **10-Tage-Vorhersage** | Tageszeilen mit Wetterzeichen, Niederschlagswahrscheinlichkeit, Min-/Max-Temperatur, Unsicherheitsband für Max-Temperatur; aufklappbare Tagesdetails (Morgen/Mittag/Abend/Nacht, Regenmenge, Wind, UV, Sonnenauf-/-untergang) | Open-Meteo Forecast + Ensemble |
| **Unsicherheit** | 10-Tage-Bänder (10–90 % und 25–75 %), Median, Vergleich mit deterministischer Prognose; Umschaltung Temperatur max/min und 24-h-Niederschlag inkl. Wahrscheinlichkeit „≥ 1 mm“; Erklärungsansicht | Open-Meteo Ensemble (`ecmwf_ifs025`, 51 Mitglieder) |
| **Details** | Windrose/Richtung, Böen, Drucktendenz (abgeleitet), Taupunkt, Luftfeuchte, Wolken, Sicht, UV mit WHO-Stufe, Sonnenaufgang/-untergang, Tageslänge, Sonnenscheindauer, Mondphase (lokal berechnet, optional) | Open-Meteo Forecast |
| **Luft & Pollen** | Europäischer Luftqualitätsindex, PM2,5, PM10, Ozon, NO₂; Pollenflug (nur Europa, saisonal) als separater, nachladbarer Abschnitt | Open-Meteo Air Quality (CAMS) |
| **Warnungen** | Amtliche DWD-Warnungen für den Ort (Deutschland): Titel, Schwere, Zeitraum, Beschreibung, Handlungsempfehlung; Warnpolygone auf der Karte | DWD WFS (`dwd:Warnungen_Gemeinden_vereinigt`) |
| **Großes Wetterbild** | Eigene Kartenansicht mit Layern: „Lage“ (Bodendruck-Isobaren + Niederschlag), „Temperatur“, „Wind“, „Regen“, „Radar“ (Deutschland), „Satellit“, „Warnungen“ (Deutschland); Zeitleiste + Abspielen; Legende; Standortmarkierung | DWD WMS + OpenFreeMap (MapLibre GL JS) |
| **PWA & Offline** | Installierbar auf Android und iPhone, App-Shell offline, zuletzt erfolgreiche Wetterdaten je Ort offline mit Zeitstempel, Update-Hinweis, Installationshilfe | Service Worker, IndexedDB |
| **Einstellungen** | Einheiten (°C/°F, km/h/m/s/mph, mm/inch), 12/24-h-Zeit, Theme (System/Hell/Dunkel), Daten & Cache leeren, Quellen & Lizenzhinweise, Version | lokal |
| **Transparenz** | Fußzeile/Info: Datenquellen mit Namensnennung, Abrufzeitpunkt, Modelllauf soweit verfügbar, Hinweis „Modellvorhersage, keine Messstation“ | – |

### 3.2 Soll-Umfang (direkt mitbauen, wenn geringer Zusatzaufwand)

- Teilen-Link je Ort über Web Share API mit Fallback Clipboard.
- „Als Startort“ / Schnellwechsel über eine Ortsleiste.
- Automatische Aktualisierung alle 10 Minuten bei sichtbarer App und beim Zurückkehren in den Vordergrund.
- Kleine Mondphasenanzeige (lokale Berechnung, keine zusätzliche API).
- Drucksichere/teilbare Datums- und Zahlenformatierung (`Intl`).

### 3.3 Bewusst nicht in v1 (und warum)

| Nicht in v1 | Grund / spätere Perspektive |
|---|---|
| Hintergrund-Push-Warnungen | Benötigt VAPID-Push-Server; GitHub Pages ist rein statisch. Später optional über kleinen Server/Cloud-Worker. In-App-Warnungen funktionieren ohne. |
| Homescreen-Widgets, Lockscreen, Watch | Von PWAs nicht plattformübergreifend unterstützt. Nur mit nativer Hülle (Capacitor/Store) möglich – widerspricht dem reinen Pages-Hosting. |
| Benutzerkonten & Sync | Ohne Backend nicht sicher umsetzbar; Orte bleiben lokal auf dem Gerät. |
| Globale Unwetterwarnungen | Zuverlässige, frei zugängliche und CORS-fähige Warnquellen sind regional sehr unterschiedlich. v1: DWD/Deutschland; später Meteoalarm-/Kap-Adapter. |
| Globale Radarabdeckung | DWD-Radar deckt Deutschland ab. Außerhalb zeigt die Karte Modellniederschlag. |
| Handgezeichnete Fronten (Warm-/Kaltfront) | DWD-WMS liefert Isobaren, Niederschlag, Wind, Temperatur, Satellit – keine analysierten Frontlinien als Layer. v1 zeigt die Wetterlage über Druck, Niederschlag und Wind; Fronten ggf. später als eigene Option. |
| Wetterbild-Export als Share-Grafik | Schöne Erweiterung, aber nachrangig; zuerst Karte und Unsicherheit sauber. |
| Native App Stores | Die PWA erfüllt den Anspruch „auf Android und iPhone laufen“; Store-Verteilung wäre ein eigenes Projekt. |
| Mehrsprachigkeit | v1 Deutsch; Texte werden als zentrale Strings organisiert, damit Englisch später leicht ergänzbar ist. |

### 3.4 Abgleich mit Google Wetter / Apple Wetter

**Abgedeckt:** aktuelle Bedingungen, „gefühlt“, Stunden- und 10-Tage-Vorhersage, Niederschlags-Nowcast, Warnungen (Deutschland), Luftqualität, UV, Sonnenauf-/-untergang, Wind/Böen, Druck, Sicht, gespeicherte Orte, GPS, Offline, Dark Mode, Installierbarkeit.

**Bewusst anders:** Unsicherheit ist ein eigener, zentraler Bestandteil statt einer versteckten Detailangabe; die Karte ist ein monochromes meteorologisches „Wetterbild“ statt einer bunten Straßenkarte; keine Werbung, kein Tracking, keine Konten.

**Nicht gleichwertig:** System-Widgets, Sprachassistenten, Hintergrund-Benachrichtigungen, Beobachtungsdichte proprietärer Anbieter. Die Datenqualität hängt von den offenen Modellen DWD/ECMWF/NOAA usw. über Open-Meteo ab.

---

## 4. Informationsarchitektur & Nutzerflüsse

### 4.1 Routen (Hash-Routing wegen GitHub Pages)

Hash-Routing vermeidet 404-Fehler bei Reloads auf GitHub Pages und funktioniert unter jedem Unterpfad.

| Route | Inhalt |
|---|---|
| `#/` | Wetter des aktiven Orts (oder Einstieg, falls kein Ort gespeichert) |
| `#/ort/:placeId` | Wetter eines bestimmten Orts (teilbarer Link) |
| `#/karte` bzw. `#/karte/:layer` | Großes Wetterbild; Layer z. B. `lage`, `temperatur`, `wind`, `regen`, `radar`, `satellit`, `warnungen` |
| `#/orte` | Ortsverwaltung: Suche, Standort, gespeicherte Orte |
| `#/einstellungen` | Einheiten, Darstellung, Cache, Quellen, Version |
| `#/info/unsicherheit` | Ausführliche Erklärung der Ensembledarstellung (auch als Bottom-Sheet erreichbar) |

Navigation: mobil untere Tab-Leiste (Wetter, Karte, Orte, Einstellungen), Desktop linke Navigationsschiene. Auf der Wetterseite ist der Ortsname oben ein Button, der die Ortsverwaltung öffnet; Wischen zwischen gespeicherten Orten ist optional (nicht v1-Pflicht).

### 4.2 Kernflüsse

**Erster Start**
1. App-Shell erscheint sofort; falls kein Ort gespeichert ist: ruhiger Einstieg mit Suchfeld („Ort oder Postleitzahl suchen“), Button „Meinen Standort verwenden“ und 2–3 Beispielorten als Vorschläge.
2. Nutzer wählt Ort oder erteilt Standortfreigabe. Ort wird gespeichert und aktiv.
3. Vorhersage erscheint; Ensemble wird nach dem ersten Paint nachgeladen; Details wie Luftqualität/Warnungen folgen unabhängig.

**Ortssuche**
- Eingabe ab 2 Zeichen (besser 3, da die Geocoding-API erst dann Präfixsuche liefert), 300 ms Debounce, alte Anfragen werden abgebrochen.
- Trefferliste mit Name, Region/Land, ggf. Einwohnerzahl zur Unterscheidung; Auswahl speichert den Ort (Deduplizierung über Geo-ID bzw. Koordinatennähe).
- Keine Treffer / Fehler: klare Meldung, Eingabe bleibt erhalten.

**Standort**
- Nur auf ausdrückliche Aktion (Button), nicht automatisch beim ersten Laden – respektiert Privatsphäre und vermeidet unnötige Berechtigungsdialoge.
- Erfolg: Ort „Mein Standort“ mit Koordinaten; Label ohne Reverse-Geocoding-Zwang. Optionaler Versuch, einen Ortsnamen zu ermitteln, darf nie blockieren.
- Ablehnung/Timeout: verständliche Meldung, manuelle Suche bleibt verfügbar; Berechtigung kann in den Einstellungen erneut versucht werden.

**Alltag**
- Aktiver Ort wird aus URL → gespeicherten Orten → zuletzt verwendetem Ort aufgelöst.
- Beim Öffnen werden zuerst IndexedDB-Daten sofort angezeigt (mit Zeitstempel und ggf. „offline“), parallel wird im Hintergrund aktualisiert.
- Bei Offline: Daten bleiben lesbar; ein deutliches, aber nicht alarmierendes Band zeigt „Offline – Daten vom …“. Ohne jegliche Daten: Offline-Leerzustand mit Hinweis, sobald wieder Netz da ist.

**Karte**
- Einstieg über Tab „Karte“ oder Kachel/CTA „Großes Wetterbild“ auf der Wetterseite.
- Standard: „Lage“, Europa-Ausschnitt, aktueller Zeitschritt; Zeitleiste ±, Play/Pause; Layer-Chips; Legende; Schließen/Zurück.
- Standort des aktiven Orts als Markierung, wenn sichtbar; Layer mit regionaler Einschränkung (Radar, Warnungen) sind mit „Deutschland“ gekennzeichnet.

**Installation**
- Android: `beforeinstallprompt` abfangen und in den Einstellungen/Infos einen Installationsbutton anbieten, wenn verfügbar.
- iPhone: keine automatische Installationsaufforderung möglich; in den Einstellungen (und einmalig dezent nach dem zweiten Besuch) Hinweis „Teilen → Zum Home-Bildschirm“.

### 4.3 Betriebsmodi & Zustände

Jede Datenkachel kennt: `Laden (Skeleton)`, `Daten`, `Veraltet/Offline`, `Fehler (mit Retry)`, `Nicht verfügbar (z. B. Pollen außerhalb Europas)`. Fehler werden **pro Abschnitt** behandelt, nicht als globaler Absturz. Ein globaler Fehler-Boundary fängt unerwartete Renderfehler ab und bietet „Neu laden“ an.

---

## 5. Designsystem: Monochromes Bauhaus

### 5.1 Gestaltungshaltung

- **Fläche statt Karte:** Papierfarbe als Grundfläche, Sektionen durch Linien und Weißraum trennen; keine schwebenden Schatten, keine abgerundeten „Pillen“-Karten.
- **Asymmetrische Ordnung:** 12-Spalten-Raster auf Desktop, 4 Spalten mobil; der Hero mit riesiger Temperatur bricht bewusst aus dem Raster aus, die übrigen Blöcke bleiben streng ausgerichtet.
- **Geometrie:** Kreis, Quadrat, Dreieck, Linie, Halbkreis als wiederverwendbare Formelemente. Wetterzeichen werden aus einfachen Flächen gebaut (Sonne = Kreis, Wolke = überlappende Kreise/Rechteck, Regen = parallele Linien, Schnee = Punkte, Nebel = Balken, Gewitter = Blitzpolygon). Keine Emojis, keine farbigen 3D-Icons.
- **Kontrast durch Ton, nicht Farbe:** Tinte (`ink`), Graphit (`graphite`), Nebel (`fog`), Papier (`paper`). Abstufungen nur in neutralen, leicht warmen Grautönen.
- **Bewegung sparsam:** 120–240 ms Übergänge für Zustandswechsel, Ziffernwechsel und Zeitleisten; `prefers-reduced-motion` schaltet Animationen/Play-Autostart ab.
- **Kein Dark-Pattern:** Keine aufdringlichen Banner, keine Newsletter-/Cookie-Popups (es gibt keine Cookies/Tracker).

### 5.2 Farbtokens (Vorschlag, Kontraste bei Umsetzung prüfen)

| Token | Hell | Dunkel | Verwendung |
|---|---|---|---|
| `--paper` | `#F3F0E8` | `#11110F` | Seitenhintergrund |
| `--surface` | `#FAF8F2` | `#1A1A17` | erhabene Flächen (sparsam) |
| `--ink` | `#11100D` | `#F2EFE6` | Primärtext, Linien, Icons |
| `--graphite` | `#4C4A44` | `#B8B3A8` | Sekundärtext, Achsen |
| `--fog` | `#DAD5C9` | `#2C2B27` | Flächen, Raster, deaktivierte Zustände |
| `--line` | `#11100D` | `#F2EFE6` | Trennlinien (1–2 px) |
| `--muted-line` | `#A9A497` | `#5A574F` | Hilfslinien, Gitter |

Regeln: Text auf Papier/Fläche mindestens 4,5:1 (große Headlines ≥ 3:1). `fog` nie für Text auf Papier verwenden. Fokusindikator immer als deutlicher 2-px-Rahmen plus 2-px-Offset, nie nur Farbe. Auswahl = invertierter Block (Tinte auf Papier bzw. Papier auf Tinte). Warnstufe = eigenes geometrisches Symbol + Text + Strichmuster (z. B. gestrichelte Umrandung), nicht Farbe.

### 5.3 Typografie

- **Display/Überschriften/Zahlen:** `Jost` (variable, OFL), selbst gehostet als WOFF2; Futura-nahe geometrische Sans, passend zur Bauhaus-Idee. Nur benötigte Zeichen (Latein + Umlaute) subsetten.
- **Lauftext:** `system-ui`-Stack (keine zusätzliche Ladezeit).
- **Datenlabels (kleine Uhrzeiten, Achsen, Tabellenwerte):** System-Monospace-Stack mit `font-variant-numeric: tabular-nums`.
- Skala u. a.: Hero-Temperatur `clamp(5.5rem, 22vw, 13rem)`, Section-Titel `clamp(1.75rem, 4vw, 3rem)`, Labels 0.75 rem uppercase mit 0.08em Laufweite, Fließtext 1rem/1.55.
- Zeilenlänge max. ca. 68 Zeichen. Keine dekorativen Schriften, keine Font-Requests an Google.

### 5.4 Layout & Komponenten

**Mobil (≤ 767 px)**
```
┌──────────────────────────────┐
│ ☰/Ortsname        [Karte]    │  Top-Bar, safe-area-top
│                              │
│   18°        [Wetterzeichen] │  Hero: Riesenzahl + Ort + Zustand
│   Gefühlt 17° · H 21° / T 9° │
│ ──────────────────────────── │
│ Nowcast (2 h)   ▁▂▄▆▅▃▁      │
│ ──────────────────────────── │
│ Stunden  → horizontal scroll │
│ ──────────────────────────── │
│ Unsicherheit (Band-Vorschau) │
│ ──────────────────────────── │
│ 10 Tage (Liste)              │
│ ──────────────────────────── │
│ Details (2-spaltiges Raster) │
│ Luftqualität · Warnungen     │
│ ──────────────────────────── │
│ Wetterlage → Karte öffnen    │
├──────────────────────────────┤
│ Wetter   Karte   Orte   Mehr │  Bottom-Tabs, safe-area-bottom
└──────────────────────────────┘
```
**Desktop (≥ 1024 px):** linke Navigationsschiene (schmal, Tinte auf Papier, aktiver Punkt invertiert); Hauptbereich 12 Spalten: Hero/Nowcast oben (8 Spalten) + „Wetterlage“-Panel (4 Spalten), darunter Stundenverlauf, dann 10 Tage (7 Spalten) neben Unsicherheitspanel (5 Spalten), darunter Details als 4-spaltiges Raster. Maximale Breite ca. 1360 px, großzügiger Außenrand.

**Karten & Flächen:** `border-top: 2px solid var(--line)` statt Schatten; Innenabstand 16–28 px; Radius 0–2 px; Icon-Größen 24/32/48 px. Diagramme als SVG mit klaren Achsen, dünnen Hilfslinien und direkten Labels statt überladener Tooltips.

**Hero:** Temperatur dominiert; Wetterzeichen groß und geometrisch; Ort, „gefühlt“, Tagesbereich; kleiner Zustandstext. Kein Hintergrundbild, kein Verlauf. Optional ein dezentes geometrisches Orbit-/Halbkreis-Motiv, das die Tageszeit (hell/dunkel) aufgreift – rein dekorativ, nicht datentragend.

**Stundendarstellung:** mobil horizontale Scroll-Leiste mit Scroll-Snap, je Stunde Zeit, Icon, Temperatur, Niederschlagsprozent; plus umschaltbarer SVG-Chart für Temperatur/Regen/Wind. Desktop zeigt Chart und/oder kompakte Stundenleiste.

**Tageszeile:** links Wochentag/Datum, Mitte Wetterzeichen + Niederschlagsprozent, rechts Temperaturspanne als horizontale Linie auf gemeinsamer Skala mit Punkten für Min/Max und Unsicherheitsband; Werte rechtsbündig. Tippen/Klicken klappt Details auf (ARIA-expanded, Tastaturbedienung).

### 5.5 Monochrome Wetterkarte

- Basis: OpenFreeMap-Vektorstyle (z. B. „positron“), im Style auf Papier/Tinte reduziert (Landflächen hell, Gewässer/Fog, Grenzen dünne graue Linien, Labels Graphit). Attribution sichtbar.
- Wetter-Layer: DWD-WMS-Raster über MapLibre; `raster-saturation: -1` plus Kontrast-/Helligkeitsanpassung, damit auch die WMS-Bilder in die Graustufenskala überführt werden. Overlays transparent über der Basiskarte.
- Lesbarkeit: Isobaren und Windpfeile bleiben als Linien/Symbole erhalten; Flächenlayer mit angepasster Deckkraft (ca. 0,55–0,8). Für jeden Layer existiert eine eigene, im UI erklärte monochrome Legende (Klasse + Bedeutung + ggf. Muster). Wenn ein WMS-Layer in Graustufen nicht unterscheidbar ist (z. B. Radarintensität), wird auf Stufen-/Musterlegende plus Kontur-/Isobaren-Layer umgestellt oder der Layer als „nicht mono-tauglich“ deaktiviert – nicht heimlich bunt.
- Kein 3D, kein Terrain, kein Streetview; Karte ist ein meteorologisches Analysewerkzeug, keine Navigation.
- Karten-Chrome: Layer-Chips oben, Zeitleiste unten mit Play/Pause und Schritt-Buttons, „Jetzt“-Button, Legende ein-/ausklappbar, Quellen-/Zeitfenster-Hinweis („DWD ICON-EU, Lauf 12 UTC, gültig …“).

### 5.6 Barrierefreiheit

- Ziel: WCAG 2.2 AA. Semantische Landmarks (`header`, `nav`, `main`, `section` mit benannten Überschriften), Skip-Link, logische Fokusreihenfolge, sichtbarer Fokus.
- Alle interaktiven Elemente ≥ 44 × 44 px Touch-Ziel; keine Hover-only-Informationen.
- Diagramme: `role="img"` mit prägnanter textlicher Zusammenfassung plus ausklappbare Datentabelle; Unsicherheitsbänder auch textlich („25–75 %: 12 bis 15 °C“).
- Zeitleiste der Karte per Tastatur bedienbar (Pfeiltasten, Home/End, Leertaste für Play/Pause); Play startet nicht automatisch bei `prefers-reduced-motion`.
- Statusmeldungen (`aria-live="polite"`) für Aktualisierung, Offline-Wechsel, abgeschlossene Standortbestimmung; Fehler nicht nur über Farbe.
- Sprache Deutsch (`lang="de"`), Datums-/Zahlenformate über `Intl`.

---

## 6. Datenquellen & fachliche Spezifikation

### 6.1 Übersicht

| Zweck | Anbieter/Endpunkt | Auth | Aktualisierung/Cache | Ausfallverhalten |
|---|---|---|---|---|
| Vorhersage, Nowcast, Details | Open-Meteo Forecast `https://api.open-meteo.com/v1/forecast` | keine | Client: 10 min; IndexedDB | letzte Daten je Ort |
| Unsicherheit | Open-Meteo Ensemble `https://ensemble-api.open-meteo.com/v1/ensemble`, Modell `ecmwf_ifs025` | keine | 6 h; IndexedDB | Unsicherheits-UI zeigt „derzeit nicht verfügbar“, Kernprognose bleibt |
| Ortssuche | Open-Meteo Geocoding `https://geocoding-api.open-meteo.com/v1/search` | keine | kurzzeitig (5 min, Memory) | Suchfehler mit Retry, gespeicherte Orte bleiben |
| Luftqualität/Pollen | Open-Meteo Air Quality `https://air-quality-api.open-meteo.com/v1/air-quality` | keine | 3 h; IndexedDB | Abschnitt „nicht verfügbar“ |
| Warnungen | DWD WFS `https://maps.dwd.de/geoserver/ows` (Layer `dwd:Warnungen_Gemeinden_vereinigt`) | keine | 5–10 min; optional letzter Stand | Warnabschnitt nur für Deutschland; Fehler still mit Retry |
| Karte | DWD WMS `https://maps.dwd.de/geoserver/dwd/wms` bzw. Layer-Endpunkte | keine | Browser-Cache; Metadaten 30 min | Kartenfehler → Fallback/Hinweis, Wetterseite bleibt |
| Basiskarte | OpenFreeMap Styles/Tiles `https://tiles.openfreemap.org/...` | keine | Browser-Cache | Karte nicht verfügbar; Attribution bleibt sichtbar |
| Schrift | `Jost` selbst gehostet | – | precached | System-Fallback |
| Icons/Logo | eigene SVGs | – | precached | – |

> **Nicht verwendet:** Bright Sky für Warnungen (Antwort ohne `Access-Control-Allow-Origin`, daher direkt im Browser nicht nutzbar); `@openmeteo/weather-map-layer` (Paket noch als „nicht produktionsreif“ gekennzeichnet, benötigt teils COOP/COEP-Header, die GitHub Pages nicht setzen kann); Google/Apple-Wetter-APIs (nicht frei zugänglich).

### 6.2 Vorhersageabruf (empfohlener Aufruf)

Ein Aufruf liefert aktuelles Wetter, 120 Stundenwerte, 2 Stunden in 15-Minuten-Schritten und 10 Tageswerte. Am 22.12.2026 geprüft: Arrays kommen mit den erwarteten Längen (120 / 8 / 10) zurück.

```text
GET https://api.open-meteo.com/v1/forecast
  ?latitude={lat}&longitude={lon}
  &timezone=auto&timeformat=unixtime
  &forecast_days=10&forecast_hours=120&forecast_minutely_15=8
  &current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,
           precipitation,rain,showers,snowfall,weather_code,cloud_cover,
           pressure_msl,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m
  &hourly=temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,
          precipitation_probability,precipitation,rain,showers,snowfall,weather_code,
          pressure_msl,cloud_cover,visibility,wind_speed_10m,wind_direction_10m,
          wind_gusts_10m,uv_index,is_day
  &minutely_15=precipitation,weather_code
  &daily=weather_code,temperature_2m_max,temperature_2m_min,
         apparent_temperature_max,apparent_temperature_min,sunrise,sunset,
         daylight_duration,sunshine_duration,uv_index_max,precipitation_sum,
         rain_sum,showers_sum,snowfall_sum,precipitation_hours,
         precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,
         wind_direction_10m_dominant
```

Wichtige Regeln:
- **Zeit:** Immer `timeformat=unixtime` und `timezone=auto` anfordern. Zeitpunkte sind Epoch-Sekunden; die Anzeige erfolgt mit `Intl.DateTimeFormat` und der von der API gelieferten IANA-Zeitzone (`response.timezone`). So werden Sommerzeitwechsel korrekt behandelt. Niemals lokale API-Strings mit `new Date("2026-…")` als Ortszeit interpretieren.
- **Einheiten:** API-Standard (metrisch) speichern; (°F, mph, inch) werden nur in der Anzeige umgerechnet. Einheitenwechsel löst keinen Netzabruf aus.
- **Windrichtung:** meteorologisch (woher der Wind kommt) in Grad; Anzeige als Himmelsrichtung + Pfeil, der in die Windrichtung zeigt (Pfeilspitze dorthin, wohin der Wind weht – im UI erklären).
- **Drucktendenz:** Differenz `pressure_msl` jetzt minus Wert vor 3 h aus der Stundenreihe; Anzeige „steigend/fallend/stabil“ mit hPa-Wert (Schwellen z. B. ±0,3 hPa/3 h, zentral definiert).
- **Nowcast-Aussage:** 15-Minuten-Niederschlag; Schwelle für „Niederschlag“ = 0,1 mm pro 15 min. Übergang von < Schwelle zu ≥ Schwelle innerhalb des 2-h-Fensters → „beginnt in ca. X Min.“; umgekehrt → „zieht in ca. X Min. ab“; durchgehend Niederschlag → „hält noch etwa bis … an“; durchgehend trocken → „In den nächsten 2 Stunden kein Niederschlag erwartet.“ Immer als Modell-Nowcast kennzeichnen; außerhalb der hochauflösenden Modelle kann die 15-Minuten-Auflösung interpoliert sein.
- **Aktuelle Werte:** von Open-Meteo als modellbasierte „current conditions“ (15-Minuten-Modellschritt), nicht als Stationsmessung kennzeichnen (Info-Text).
- **Wettercodes (WMO):** zentrale Tabelle `weatherCodes.ts` mit deutschem Label, Tages-/Nacht-Icon und Kategorie (klar, bewölkt, Nebel, Niesel, Regen, Schnee, Schauer, Gewitter). Unbekannte Codes → neutrales Wolken-Icon + „Wetterlage“ statt Absturz.

### 6.3 Unsicherheit: Ensembledaten & Berechnung

**Abruf**

```text
GET https://ensemble-api.open-meteo.com/v1/ensemble
  ?latitude={lat}&longitude={lon}
  &timezone=auto&timeformat=unixtime
  &models=ecmwf_ifs025&forecast_days=10
  &hourly=temperature_2m,precipitation,wind_gusts_10m
```

Am 22.12.2026 geprüft: 51 Temperaturreihen (`temperature_2m` plus `temperature_2m_member01` … `member50`), 51 Niederschlags- und 51 Böenreihen, 240 Stundenschritte für 10 Tage, ca. 183 KB Antwort. `snowfall` kann ergänzt werden, wenn der Smoke-Test es bestätigt; für v1 sind die drei Variablen ausreichend.

**Warum ECMWF IFS 0,25° ENSEMBLE?**
- global verfügbar, 51 Mitglieder, bis 15 Tage, 3-stündliche Rohdaten (von der API auf Stundenwerte interpoliert), zuverlässige Abdeckung auch außerhalb Europas;
- ein Modell für alle Orte ⇒ konsistente Methodik, keine Modellwechsel-Sprünge in der Unsicherheitsgrafik;
- DWD ICON-EU EPS (40 Mitglieder, 5 Tage) und GFS ENS (31 Mitglieder, 10 Tage) sind als spätere Vergleichs-/Alternativmodelle im Provider-Adapter vorgesehen. Die Mitgliederzahl wird immer dynamisch aus den zurückgegebenen Reihen (`<variable>` plus `<variable>_memberNN`) ermittelt, nie hartkodiert.

**Berechnung (Client, `domain/uncertainty.ts`)**

1. Alle Reihen einer Variable sammeln, die mit `temperature_2m` beginnen (`temperature_2m` gilt als Mitglied 1). `null`/`NaN` je Zeitpunkt herausfiltern; Niederschlag `0` ist ein gültiger Wert. Anzahl gültiger Mitglieder `n` pro Zeitpunkt speichern.
2. Quantile per linearer Interpolation (R-7, wie `d3-array.quantile`): `q(p)` für `p = 0,10; 0,25; 0,50; 0,75; 0,90`.
3. Tageswerte je Mitglied nach **lokaler Kalendertagesgrenze** in der Ortszeitzone bilden (Tagespartitionierung über `Intl.DateTimeFormat` mit `timeZone`); daraus Tages-Quantile für `temperature_2m_max` und `temperature_2m_min` sowie die 24-h-Niederschlagssumme.
4. Regenwahrscheinlichkeit aus dem Ensemble: Anteil der gültigen Mitglieder mit Tagessumme ≥ 1,0 mm (und optional ≥ 5,0 mm); Anzeige als „x von n Läufen“ und Prozent. Denominator ist die Zahl gültiger Mitglieder, nicht pauschal 51.
5. Windböen-Tagesmaximum optional als Band im Detail; v1 zeigt Unsicherheit für Temperatur und Niederschlag.

**Darstellung & Bedeutung**

- **Tageszeile:** kompaktes Band für 25–75 % der Tageshöchsttemperatur (dunkler Balken) plus optional dünne 10–90-%-Ausläufer.
- **Unsicherheitspanel („Wie sicher ist die Vorhersage?“):**
  - Umschalter: `Temperatur max` · `Temperatur min` · `Niederschlag 24 h`.
  - Temperatur: helles Band 10–90 %, dunkles Band 25–75 %, Linie = Ensemble-Median, gestrichelte dünne Linie = deterministische Prognose. Beide Linien werden in der Legende benannt.
  - Niederschlag: Bänder für 10–90 % und 25–75 % der Tagessumme; darunter je Tag „≥ 1 mm: x/n (y %)“.
  - Textzeile je Tag: „25–75 %: 12–15 °C · 10–90 %: 10–17 °C“ – auch für Screenreader.
  - Hinweis: „51 Mitglieder des ECMWF-Ensembles; Bänder sind Quantile der Mitglieder, keine garantierte Eintrittswahrscheinlichkeit. Unsicherheit wächst mit dem Vorhersagezeitraum.“
- **Keine Ampel, keine erfundene Konfidenz:** Kein „Sicherheit 87 %“, keine grün/gelb/roten Zustände. Unsicherheit ist ein Qualitätsmerkmal der Prognose, kein Versprechen.
- **Erklärseite `#/info/unsicherheit`:** kurze, verständliche Abschnitte: Was ist ein Ensemble? Was bedeuten 25–75 % und 10–90 %? Warum weichen Linien voneinander ab? Warum ist Regen „x von n“? Was das Modell nicht abbildet (z. B. lokale Gewitter, Modellfehler, gemeinsame systematische Fehler).
- **Ladeverhalten:** Ensemble-Abruf wird nach dem ersten sichtbaren Rendern der Kernprognose gestartet (z. B. `requestIdleCallback`/`setTimeout 0`), eigener Query-Key, eigener Fehlerzustand. Solange keine Daten: Skeleton mit Text „Ensemble wird geladen …“ – keine Null-Bänder.
- **Konsistenz:** Bei Tageswechsel/Ortswechsel alte Ensemble-Antworten verwerfen (AbortController + Query-Key). Persistierte Ensembledaten max. 12 h als „veraltet“ anzeigen, danach nicht mehr als aktuell ausweisen.

**Grenzen (dokumentieren in Info + README):** Ensembles streuen oft zu wenig (Underdispersion) und decken systematische Modellfehler nicht vollständig ab; Quantile sind keine Garantien; die deterministische Open-Meteo-„best match“-Prognose und das ECMWF-Ensemble können unterschiedliche Modelle mischen – die Gegenüberstellung macht das sichtbar und wird deshalb erklärt.

### 6.4 Ortsdaten & Geocoding

- Suche: `GET https://geocoding-api.open-meteo.com/v1/search?name={query}&count=8&language=de&format=json`. Die API liefert u. a. `id`, `name`, `latitude`, `longitude`, `elevation`, `country_code`, `country`, `admin1`, `timezone`, `population`.
- Suchbegriffe erst ab 2 Zeichen senden (bessere Treffer ab 3), Query trimmen, max. 8 Treffer, Ergebnisliste mit Region/Land eindeutig beschriften.
- `Place`-Modell (persistiert):
  ```ts
  interface Place {
    id: string;              // "geo:<id>" | "here" | "geo:<lat>,<lon>" bei fehlender ID
    kind: "search" | "current";
    name: string;            // z. B. "Berlin" oder "Mein Standort"
    admin1?: string;
    country?: string;
    countryCode?: string;
    latitude: number;
    longitude: number;
    timezone?: string;       // bevorzugt aus API-Antwort
    createdAt: number;       // ms
  }
  ```
- Deduplizierung: gleiche `id` oder Abstand < 1 km bei gleichem Namen → nicht doppelt speichern. Max. 12 gespeicherte Orte (Limit im UI kommunizieren); Sortierung über Hoch/Runter-Buttons (barrierefrei) statt Drag-only.
- Standort: `navigator.geolocation.getCurrentPosition` mit `enableHighAccuracy: true`, Timeout ca. 12 s, `maximumAge: 60_000`. Fehlerfälle: Permission denied, Position unavailable, Timeout – jeweils eigene Meldung. Optionaler Ortsname: initial „Mein Standort“; kein Reverse-Geocoding als harte Abhängigkeit.
- Aktiver Ort wird über URL (`#/ort/:placeId`) bestimmt; unbekannte ID → Fallback auf ersten gespeicherten Ort, sonst Einstieg.

### 6.5 Luftqualität & Pollen

- Basisabruf (global): `GET https://air-quality-api.open-meteo.com/v1/air-quality?latitude=…&longitude=…&timezone=auto&timeformat=unixtime&forecast_days=2&current=european_aqi,us_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone`.
- Pollen separat und nur für Europa (Bounding-Box oder Land aus Place): `current=alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen` (saisonal; außerhalb der Saison/Region `null` → Abschnitt ausblenden). Fehler/HTTP 400 dieses Aufrufs nie als Fehler der ganzen Seite behandeln.
- Anzeige: EU-AQI als Zahl und Textkategorie (nach offiziellen Bereichen), Schadstoffe als Balken in Graustufen mit WHO-/EU-Einordnung als Text (keine Farbampel); Pollen als Intensitätsstufen (niedrig/mittel/hoch) mit Quelle CAMS. Immer Hinweis: anderes Modell/Raster als die Wettervorhersage.

### 6.6 Amtliche Warnungen (Deutschland)

- WFS-2.0-`GetFeature` auf `dwd:Warnungen_Gemeinden_vereinigt`, `outputFormat=application/json`, Filter:
  ```text
  CQL_FILTER=INTERSECTS(THE_GEOM,POINT(<longitude> <latitude>))
  ```
  (Reihenfolge Länge Breite; Geometriespalte `THE_GEOM` – am 22.12.2026 per Probeabfrage verifiziert: HTTP 200, GeoServer-CORS `*`, leere Feature-Liste bei Berlin ohne aktuelle Warnung.)
- Nur für Orte in Deutschland (z. B. `countryCode === "DE"` oder Koordinaten in Deutschland-Bounding-Box) abfragen und den Abschnitt anzeigen; außerhalb: „Amtliche DWD-Warnungen sind nur für Deutschland verfügbar.“
- Antwort parsen: `EVENT`, `SEVERITY`, `URGENCY`, `ONSET`, `EXPIRES`, `HEADLINE`, `DESCRIPTION`, `INSTRUCTION`, `EC_II`, `EC_GROUP`. Nur aktive/aktuell gültige Warnungen anzeigen (Zeitfenster prüfen), nach Schwere sortieren. Vorabinformationen (`RESPONSETYPE: Prepare`) klar von Warnungen unterscheiden. Lange Texte in einklappbaren Absätzen; “gültig bis“-Zeit lokal formatiert.
- CORS/Timeout: Abruf alle 5–10 min bzw. bei Fokus, max. 1 paralleler Request, Abort bei Ortswechsel. Bei Fehler: „Warnungen konnten nicht geladen werden“ mit Retry; keine Entwarnung daraus ableiten.
- Karten-Layer `dwd:Warnungen_Gemeinden_vereinigt` (WMS) zeigt Warnpolygone für Deutschland. Legende/Hinweis: nur Deutschland, DWD.

### 6.7 Karten- und Radardaten (DWD WMS + OpenFreeMap)

**Technischer Ansatz**
- MapLibre GL JS wird per dynamischem Import nur auf der Kartenroute geladen; kein MapLibre im Initial-Bundle.
- Basiskarte: OpenFreeMap-`positron`-Style (am 22.12.2026 erreichbar, CORS `*`), Style-Farben auf das monochrome Token-Schema abbilden (oder Style-JSON zur Buildzeit/Client einmalig anpassen). Attribution: „OpenFreeMap © OpenMapTiles Data from OpenStreetMap“.
- WMS-Layer als MapLibre-Rasterquellen mit `tiles`-URL im Format:
  ```text
  https://maps.dwd.de/geoserver/dwd/wms?service=WMS&version=1.1.1&request=GetMap
    &layers={layer}&styles={style}&format=image/png&transparent=true
    &srs=EPSG:3857&bbox={bbox-epsg-3857}&width=512&height=512&time={isoTime}
  ```
  WMS 1.1.1 verwenden (Bbox-Reihenfolge `minx,miny,maxx,maxy` in EPSG:3857; Achsentausch-Fallen von 1.3.0 vermeiden). `tileSize: 512`, `maxzoom` je Layer begrenzen und darüber overzoomen. Am 22.12.2026 geprüft: `dwd:Icon-eu_reg00625_fd_sl_QFF` mit Style `icon-eu_reg00625_fd_sl_qff_isolines` liefert in EPSG:3857 ein transparentes PNG, CORS `*`.
- WMS-Layer und Styles werden zentral in `features/map/layers.ts` konfiguriert (Name, Style, Zeitschritt, Zeitspanne, Zoomgrenzen, Legende, Einschränkung). Layer erst nach erfolgreichem Laden einblenden; Fehler pro Layer abfangen („Layer derzeit nicht verfügbar“).

**Layer-Katalog (Startkonfiguration, bei Umsetzung per Smoke-Test bestätigen)**

| ID | Titel | DWD-WMS-Layer / Style | Zeitfenster / Schritt | Hinweis |
|---|---|---|---|---|
| `lage` | Wetterlage | `dwd:Icon-eu_reg00625_fd_sl_QFF` / `icon-eu_reg00625_fd_sl_qff_isolines` **plus** `dwd:Icon-eu_reg00625_fd_sl_TOTPREC03H` / `icon-eu_reg00625_fd_sl_totprec03h_lawa` | ca. 5 Tage, 3-h/6-h-Raster (max. 24 Frames) | Europa; Isobaren + 3-h-Niederschlag; Kern des „großen Wetterbilds“; zwei Rasterquellen, Schnittmenge der verfügbaren Zeiten |
| `temperatur` | Temperatur 2 m | `dwd:Icon_reg025_fd_sl_T2M` / `icon_reg025_fd_sl_t2m_wmc_isoarea` | global, 6-h-Raster | gröber als ICON-EU, für Kontinentansicht |
| `wind` | Wind 10 m | `dwd:Icon_reg025_fd_sl_UV10M` / `icon_reg025_fd_sl_uv10m_wmc_windbarbs` | global, 6-h | Windpfeile; in Graustufen gut lesbar |
| `regen` | Niederschlag | `dwd:Icon-eu_reg00625_fd_sl_TOTPREC03H` / `icon-eu_reg00625_fd_sl_totprec03h_lawa` (alternativ 1-h-Layer) | ca. 5 Tage, 3-h | Europa |
| `radar` | Radar (Deutschland) | `dwd:Niederschlagsradar` / `niederschlagsradar` | letzte ca. 2 h, 5-min-Schritte (max. 24 Frames), optional kurzer Nowcast, nur wenn vorhanden | keine Zukunftsdaten erfinden; klar „Deutschland“ kennzeichnen |
| `satellit` | Satellit | `dwd:Satellite_meteosat_1km_euat_rgb_day_hrv_and_night_ir108_3h` / `raster` | verfügbare 3-h-Zeitschritte | RGB-Tag/Nacht-IR in Graustufen; nur soweit mono lesbar, sonst als Option kennzeichnen |
| `warnungen` | Warnungen (Deutschland) | `dwd:Warnungen_Gemeinden_vereinigt` / `Warnungen_Landkreise` bzw. `warnungen_icons` | aktuell | nur Deutschland; Details über WFS-Abschnitt |

**Zeitleiste & Metadaten**
- Verfügbare Zeiten und Modelllauf je Layer aus den WMS-`GetCapabilities` lesen (pro Layer oder gebündelt; Ergebnis 30 min im Speicher/IndexedDB cachen). Zeitzonen: WMS-Zeiten sind UTC (`…Z`), Anzeige lokal.
- Timeline-Zeiten = Schnittmenge der beteiligten Layer, auf das gewählte Raster (z. B. 3 h/6 h) gesnappt. Keine Zeiten außerhalb der verfügbaren Dimension erfinden.
- Play/Pause lädt Frames sequenziell vor (Preload nächster Frame), bricht bei Layer-/Zeitwechsel ab, maximal 24 Frames pro Durchlauf, um DWD nicht zu belasten; Standardstart „Jetzt“ (nächstliegender verfügbarer Zeitschritt). Bei `prefers-reduced-motion` bleibt Play aus.
- DWD verlangt, Abrufe nicht unter 5 Minuten zu wiederholen; unser Metadaten-Refresh (30 min) und Frame-Caching liegen deutlich darüber. Keine automatische Refresh-Schleife für Kacheln im Hintergrund.
- Falls Capabilities nicht lesbar/zu groß: Fallback auf „latest“-WMS ohne Zeitleiste (nur aktueller Layer), Karte bleibt nutzbar. Namespaces können sich ändern; Konfiguration + Smoke-Test + Fehler-UI statt Absturz.
- Kein Offline-Anspruch für Kartenkacheln in v1; offline erscheint ein Hinweis. Keine SW-Caches für fremde Karten-/WMS-Requests (Browser-HTTP-Cache genügt), um Quota und veraltete Bilder zu vermeiden.

**Fallback ohne WebGL2**
- Wenn MapLibre/WebGL nicht initialisiert werden kann: statische WMS-`GetMap`-Ansicht für Europa als `<img>` (monochrom gefiltert) mit Zeitleisten-Schrittbuttons und Layer-Auswahl für die Europa-tauglichen Layer; alle anderen Layer mit Hinweis deaktivieren. Kein weißer Bildschirm.

---

## 7. Technische Architektur

### 7.1 Stack-Entscheidungen

| Baustein | Wahl | Begründung |
|---|---|---|
| Build | Vite + TypeScript (strict) | Schnell, statischer Build, gutes PWA-Plugin |
| UI | React (aktuelle stabile Version) | Ökosystem, gute Testbarkeit; funktionale Komponenten |
| Routing | React Router (`createHashRouter`) | Hash-URLs = keine Server-Rewrites auf GitHub Pages nötig |
| Datenabruf | TanStack Query + native `fetch` + `AbortController` | Cache-/Retry-/Stale-Handling, parallele unabhängige Quellen |
| Validierung | Zod an API-Grenzen | Fehlertoleranz bei API-Änderungen, typisierte Daten |
| Persistenz | IndexedDB über kleine eigene Repository-Schicht (z. B. `idb`) | letzte Daten je Ort, offline; kein Service-Worker-API-Cache |
| Diagramme | eigenes SVG mit `d3-scale`/`d3-shape`/`d3-array` (modular) | volle Kontrolle über Monochrom, Bänder, Barrierefreiheit; kein schweres Chart-Paket |
| Karte | MapLibre GL JS (dynamischer Import) | offene Vektorkarte + WMS-Raster, kein Token |
| PWA | `vite-plugin-pwa` (Workbox) | Manifest, Precache, Update-Flow |
| Tests | Vitest + Testing Library + MSW; Playwright (Chromium + WebKit) | Unit-, Komponenten-, E2E- und Offline-Tests |
| Styling | CSS Modules + globale Design-Tokens (CSS Custom Properties) | kein Utility-Framework, präzise Bauhaus-Kontrolle |
| Lint/Format | ESLint (flat config) + Prettier | konsistenter Code |
| Hosting | GitHub Actions → GitHub Pages | statisch, kostenlos, versioniert |

Keine UI-Kit-Abhängigkeit, keine Google Fonts, keine Analytics-/Tracker-Skripte, keine Cookies. Versionen bei Projektstart pinnen und im Lockfile festhalten.

### 7.2 Projektstruktur (Zielbild)

```text
WetterApp/
├─ .github/workflows/deploy.yml
├─ .nvmrc / package.json / tsconfig.json / vite.config.ts / eslint.config.js
├─ index.html                     # Meta-Tags, Theme-Color, apple-touch-icon, lang="de"
├─ public/
│  ├─ icons/ (favicon.svg, icon-192.png, icon-512.png, maskable-512.png, apple-touch-icon.png)
│  ├─ fonts/jost-latin-wght.woff2
│  └─ .nojekyll
├─ src/
│  ├─ main.tsx / app/ (App, router, providers, error-boundary)
│  ├─ styles/ (tokens.css, reset.css, global.css)
│  ├─ api/
│  │  ├─ http.ts                  # fetch-Wrapper, Timeout, Fehlerklassen, Abbruch
│  │  ├─ schemas.ts               # Zod-Schemas (Forecast, Ensemble, Geocoding, Air, Alerts, WMS)
│  │  ├─ openMeteo.ts / ensemble.ts / airQuality.ts / geocoding.ts / dwdWarnings.ts
│  │  ├─ queries.ts               # Query-Keys, staleTimes, Hooks
│  │  └─ cache.ts                 # IndexedDB-Repository (Versionierung, Limits)
│  ├─ domain/
│  │  ├─ units.ts                 # Umrechnung, Formatierung
│  │  ├─ time.ts                  # Epochen, Zonen, Tagesgrenzen via Intl
│  │  ├─ weatherCodes.ts          # WMO → Label/Icon-Kategorie
│  │  ├─ uncertainty.ts           # Member sammeln, Quantile, Tagesaggregation, Regenwahrsch.
│  │  ├─ nowcast.ts               # Übergangserkennung
│  │  ├─ alerts.ts                # Filter/Sortierung
│  │  ├─ astro.ts                 # Mondphase (optional)
│  │  └─ types.ts
│  ├─ features/
│  │  ├─ weather/ (Hero, Nowcast, Hourly, DailyList, DayDetails, DetailsGrid, AirQuality, Alerts, SunMoon)
│  │  ├─ uncertainty/ (UncertaintyPanel, RangeChart, InfoPage)
│  │  ├─ map/ (MapPage, BigPictureMap, layers.ts, wms.ts, useLayerCapabilities.ts, Timeline, Legend, MapFallback)
│  │  ├─ places/ (PlaceSearch, PlacesPage, usePlaces.ts, LocationButton)
│  │  └─ settings/ (SettingsPage, InstallHint, SourcesPage)
│  ├─ components/ (Icon, GeometricWeatherGlyph, Chart primitives, Sheet, Button, Skeleton, ErrorState, OfflineBanner)
│  ├─ pwa/ (registerSW.ts, ReloadPrompt.tsx, useOnline.ts, install.ts)
│  └─ test/ (fixtures, msw handlers, render helpers)
├─ e2e/ (playwright.config.ts, specs)
├─ scripts/ (smoke-api.mjs, generate-icons.mjs)
├─ README.md
└─ ATTRIBUTIONS.md / LICENSES/
```

### 7.3 Datenfluss & Caching

- **Kanonische Daten:** Alle Antworten werden direkt nach dem Abruf mit Zod geparst und in ein normalisiertes Domänenmodell überführt (Epoch-Sekunden, Metrik, IANA-Zeitzone). UI-Komponenten erhalten nie Roh-JSON.
- **Query-Keys:** `['forecast', lat, lon]`, `['ensemble', lat, lon]`, `['air', lat, lon]`, `['pollen', lat, lon]`, `['alerts', lat, lon]`, `['geocode', query]`, `['wms-caps', layerId]`. Koordinaten auf 4 Nachkommastellen runden (ca. 11 m) für stabile Keys.
- **staleTimes:** Forecast 10 min (Refetch bei Fokus/Online/Intervall, solange sichtbar), Ensemble 6 h, Air 3 h, Alerts 5 min, WMS-Capabilities 30 min. Geocoding nicht automatisch aktualisieren.
- **Persistenz:** Nach erfolgreichem Abruf speichert `cache.ts` `{ schemaVersion, fetchedAt, timezone, data }` unter `placeId` + Datenart. Beim Mount wird zuerst der persistierte Stand als `initialData` gesetzt, dann im Hintergrund aktualisiert. Max. die letzten 8 Orte, je Datenart ein Eintrag; Schreibfehler (Quota) werden abgefangen und ignoriert (App bleibt online funktionsfähig). Schema-Version erhöhen bei Breaking Changes; alte Einträge werden verworfen.
- **Teilfehler:** Jede Datenart hat eigenen Status. Wenn Forecast neu, Ensemble aber alt/fehlend: Unsicherheitsbereich zeigt klaren Hinweis. Wenn ein Request 429/5xx liefert: exponentielles Backoff (max. 2 Wiederholungen, Jitter), danach Fehlerzustand mit manuellem Retry; alte Daten bleiben sichtbar.
- **Online/Offline:** `navigator.onLine` + `online`/`offline`-Events; TanStack Query `onlineManager`; Offline-Banner mit Zeitstempel; nach Reconnect automatischer Refetch sichtbarer Queries. `visibilitychange`: Aktualisierung, wenn App wieder sichtbar und Daten älter als 10 min.
- **Ort wechseln:** Alle laufenden Requests per `AbortController` abbrechen; UI scrollt nach oben; Fokus auf Ortsüberschrift für Screenreader-Ansage.

### 7.4 Fehlerbehandlung & Robustheit

- Zod-Schema `.passthrough()`/tolerant gegenüber zusätzlichen Feldern; Pflichtfelder streng. Parse-Fehler → `DataFormatError`, alte Cache-Daten werden weiter angezeigt (als veraltet markiert), Dev-Konsole mit Ursache, UI mit „Daten konnten nicht verarbeitet werden“.
- Alle API-Aufrufe mit Timeout (z. B. 15 s; Ensemble 25 s wegen Größe). `AbortError` wird nicht als Fehler angezeigt.
- Keine `any`-Kaskaden; `unknown` an Systemgrenzen; zentrale Fehlerklassen (`NetworkError`, `HttpError`, `DataFormatError`, `GeolocationError`).
- API-URLs zentral in `api/endpoints.ts`; Basis-URLs per optionaler Build-Env überschreibbar (`VITE_OPEN_METEO_BASE_URL` o. ä.) für einen späteren bezahlten/self-hosted Endpoint – ohne Codeänderung in den Features.
- Keine Geheimnisse im Repo; falls später ein kommerzieller Open-Meteo-Key nötig wird, ist ein Client-Key ohnehin sichtbar → dann Backend/Proxy oder self-hosted nötig (siehe Risiken).

### 7.5 PWA-Konfiguration

- **Manifest:** `name: "Wetter"`, `short_name: "Wetter"`, `description`, `lang: "de"`, `start_url: "./"`, `scope: "./"`, `display: "standalone"`, `background_color`/`theme_color` = Papierfarbe, Icons 192/512 + maskable, Kategorien `weather`. Bei Projektseiten später `base` korrekt berücksichtigen (relative Pfade).
- **Icons & Splash:** eigenes monochromes Signet (z. B. Kreis mit Halbkreis/„Wolkenkante“ + Temperaturbalken), als SVG Master, per Skript zu PNG exportieren; maskable Safe Zone beachten; `apple-touch-icon` 180 px; `favicon.svg`.
- **Service Worker (Workbox via `vite-plugin-pwa`):**
  - Precache: App-Shell (HTML, JS/CSS-Chunks, Font, Icons, Manifest). Kein Precache großer Kartendaten.
  - Navigationen: `navigateFallback` auf `index.html` (Hash-Routing; alle Routen liefern dieselbe Shell).
  - Laufzeit-Caching: **keine** eigenen API-Routinen im SW – Daten kommen aus IndexedDB; WMS-/Tile-Requests werden nicht vom SW gecacht (nur Browser-HTTP-Cache), um veraltete Karten und Quota-Probleme zu vermeiden.
  - Updates: `registerType: "prompt"`; neue Version wird erkannt, UI-Hinweis „Neue Version verfügbar – neu laden“; `cleanupOutdatedCaches`. Erster Offline-Hinweis („App ist jetzt offline verfügbar“) nur einmal dezent.
- **Installation:** Manifest + HTTPS + Service Worker erfüllen die Kriterien; Android-Installationsbutton nur zeigen, wenn `beforeinstallprompt` verfügbar ist; iOS-Hinweis manuell. `display-mode: standalone` erkennen und Installationshinweise dann ausblenden.
- **Safe Areas:** `viewport-fit=cover`, `env(safe-area-inset-top/bottom)` für Top-/Bottom-Bars; `100dvh` statt `100vh`; kein horizontales Überlaufen.
- **Storage-Eviction:** IndexedDB ist nur Komfort/Offline-Cache, nie einzige Quelle für Ortsliste? Ortsliste ist kritisch → zusätzlich in `localStorage` als JSON spiegeln (klein, robust), IndexedDB nur für Daten. Clear-Cache-Button leert beides gezielt (Orte bleiben oder werden mit bestätigtem Dialog entfernt).

### 7.6 Performance-Budgets

| Kennzahl | Ziel |
|---|---|
| Initiales JS (gzip, ohne Karten-Chunk) | ≤ 200 KB |
| Karten-Chunk (MapLibre + Map-Feature, gzip) | ≤ 400 KB, nur bei Bedarf geladen |
| Fonts | nur Jost, ≤ 60 KB |
| LCP mobil (simuliert/realistisch, mit warmem API-Cache) | ≤ 2,5 s |
| CLS | ≤ 0,1 (Skeletons mit festen Maßen) |
| INP | ≤ 200 ms |
| Lighthouse mobil | Performance ≥ 90, Accessibility ≥ 95, Best Practices ≥ 95, PWA installierbar |
| Karten-Interaktion | Layerwechsel < 300 ms sichtbar; Frames max. 24 pro Play-Durchlauf |

Maßnahmen: Route-basiertes Code-Splitting, MapLibre dynamisch, keine großen Icon-/Chart-Libs, SVG-Icons inline als Komponenten, Font-Preload, `content-visibility` sparsam, Bilder/SVGs mit fester Größe, `React.memo` nur wo messbar nötig, Query-Persistenz mit sofortigem Paint.

---

## 8. GitHub-Pages-Deployment

### 8.1 Voraussetzungen (einmalig durch den Nutzer)

1. GitHub-Repository anlegen und lokalen Stand pushen (Remote ist im leeren Arbeitsordner noch nicht konfiguriert).
2. Repository Settings → Pages → Source: **GitHub Actions**.
3. Repository public (oder GitHub-Plan mit Pages für private Repos); bei Projektseite lautet die URL `https://<user>.github.io/<repo>/`, bei `username.github.io` die Wurzel.

### 8.2 Workflow `.github/workflows/deploy.yml`

- Trigger: `push` auf `main`, optional `workflow_dispatch`.
- `permissions: { contents: read, pages: write, id-token: write }`, `concurrency: { group: pages, cancel-in-progress: true }`.
- Schritte: `actions/checkout` → Node LTS (`actions/setup-node`, `cache: npm`) → `npm ci` → `npm run lint` → `npm run typecheck` → `npm test -- --run` → `npm run build` → `actions/configure-pages` → `actions/upload-pages-artifact` (Ordner `dist`) → `actions/deploy-pages` im Job `deploy` mit `environment: github-pages`.
- **Base-Pfad:** Im Build `base` aus dem Repository-Namen ableiten (z. B. `BASE_PATH=/repo-name/` im Workflow, Vite `base`; lokale Entwicklung `base: "/"`). Bei User-/Custom-Domain `base: "/"`. Relative Pfade für Manifest/SW/Assets testen.
- Kein `404.html`-Redirect nötig (Hash-Routing). `.nojekyll` liegt in `dist`, damit GitHub Pages keine Dateien mit Unterstrich filtert.
- Build ist reproduzierbar (`npm ci`, Lockfile). Keine Secrets/API-Keys im Workflow.
- Optional: separater CI-Job nur für Pull Requests/Checks. Deployment ausschließlich von `main`.

### 8.3 Nach dem Deploy prüfen

- URL unter dem Projektpfad öffnen, Hard-Reload auf `#/karte`, Service Worker Scope = Projektpfad, Manifest `start_url`/Icons laden, Installation auf Android/iPhone, Offline-Test, Lighthouse.
- Falls Pages-URL/Repo-Name abweicht: `BASE_PATH` korrigieren; README dokumentiert die nötigen Schritte.

---

## 9. Teststrategie & Qualitätssicherung

### 9.1 Unit-Tests (Vitest)

- `units.ts`: °C/°F, km/h ↔ m/s ↔ mph, mm ↔ inch, Windrichtungs-Kompass, Beaufort (falls angezeigt), Rundungsregeln (keine „-0 °C“).
- `time.ts`: Tagesgrenzen via `Intl` in verschiedenen Zeitzonen (Europe/Berlin, UTC, America/New_York, Australia/Sydney), DST-Übergang, Formatierung 12/24 h, „heute/morgen“.
- `uncertainty.ts`: bekannte kleine Mitgliederreihen → erwartete Quantile (R-7), Filterung von `null`, dynamische Mitgliederzahl, Regenwahrscheinlichkeit `≥ 1 mm` mit unterschiedlichem Nenner, Tagesaggregation über Zeitzonen/DST, keine Division durch 0, alle `null` → Ergebnis `null`.
- `nowcast.ts`: Übergänge (trocken→Regen, Regen→trocken, durchgehend, Schwellenwert exakt 0,1 mm), leere Reihe.
- `weatherCodes.ts`: alle dokumentierten WMO-Codes, unbekannter Code → Fallback.
- `alerts.ts`: Sortierung Schwere, Filterung nach Gültigkeit/Vorabinformation, Zeitzonen.
- `schemas.ts`: Fixtures gültig/ungültig, zusätzliche Felder werden toleriert, fehlende Pflichtfelder führen zu `DataFormatError`.
- `cache.ts`: Speichern/Laden, Schema-Mismatch, Quota-Fehler wird abgefangen.

### 9.2 Komponenten-Tests (Testing Library + MSW)

- Hero mit Tages-/Nachtzustand, Tageszeile (Band + Textalternative), Unsicherheitspanel (Laden/Fehler/leer/Daten), Nowcast-Zustände, Warnungsliste, Offline-Banner, Fehlerzustände mit Retry.
- Tastaturbedienung von Tagesdetails, Sheets und Zeitleiste; Fokusmanagement beim Ortswechsel; `aria-live`-Meldungen.
- Einstellungen: Einheitenwechsel ändert Anzeige ohne Refetch; Theme-Umschaltung; Clear-Cache.
- Ortsverwaltung: Suche mit Debounce/Abort, Speichern/Dedupe/Limit, Sortieren, Löschen des aktiven Orts.

### 9.3 E2E-Tests (Playwright, Chromium + WebKit)

- Produktionsnaher Build (`vite preview`) unter einem Unterpfad (`/WetterApp/`) ausliefern, um Base-/Scope-Fehler früh zu finden.
- Flows: Erststart → Suche → Ort wählen → Daten sichtbar; Standort gemockt; zweiter Ort + Wechsel; Reload-Persistenz; Deep-Link `#/ort/:id`; Einheitenwechsel; Karte öffnen (WMS/Tiles gemockt oder Live-Opt-in), Zeitleiste, Layerwechsel; Offline (Service Worker aktiv, Netz aus, App neu laden → letzte Daten sichtbar); Update-Hinweis (simuliert); Fehlerantworten (500/429) → Retry.
- WebKit mit iPhone-Viewport/Touch-Emulation für Layout/Safe-Area; Chromium mit Pixel-Viewport für Android. Kein Ersatz für echte Geräte.
- Optional Lighthouse-CI (oder lokaler `npm run lighthouse`) gegen Preview-Build.

### 9.4 API-Smoke-Tests (nicht in jedem CI-Lauf, Opt-in)

Skript `scripts/smoke-api.mjs` prüft live:
- Forecast-Aufruf: HTTP 200, Längen 120/8/10, `timezone` vorhanden, aktuelle Werte endlich.
- Ensemble-Aufruf: HTTP 200, 51 Temperaturreihen (dynamisch zählen), 240 Zeitschritte, keine unerwartete Fehlerstruktur.
- Geocoding „Berlin“: Treffer mit Koordinaten.
- Air Quality: HTTP 200.
- DWD WFS: HTTP 200, JSON (Featureliste darf leer sein); DWD WMS: HTTP 200, `image/png`, CORS-Header `*` (im Browser-Kontext).
- OpenFreeMap-Style: HTTP 200.
- CORS lässt sich nicht sinnvoll mit Node prüfen → eigener Playwright-Live-Test oder manueller Browser-Smoke-Test vor Releases.

### 9.5 Manuelle Abnahme auf echten Geräten

- **iPhone (Safari + installierte PWA):** Add to Home Screen, Standalone-Start, Statusleisten-/Safe-Area, Scroll-Snap, Geolocation-Dialog, Offline nach einmaligem Laden, Update-Hinweis, Rotation aus, Dark Mode.
- **Android (Chrome + installierte PWA):** Installationsbutton, Standalone, Standort, Offline, Zurück-Taste mit Hash-Routen, Karten-WebGL, niedrige Speicherklasse.
- **Desktop:** Tastaturbedienung komplett, Karte mit Maus/Tastatur, großer Viewport, reduzierte Bewegung.

---

## 10. Arbeitspakete & Meilensteine

Reihenfolge ist verbindlich; jeder Meilenstein endet mit grünem Lint/Typecheck/Tests und einem kleinen, nachvollziehbaren Commit. `main` bleibt jederzeit deploybar.

### M0 — Projektgerüst, CI, Pages, PWA-Grundlage

**Liefern:** Git-Init, Vite/React/TS, ESLint/Prettier, Vitest, Grundordner, Design-Tokens als CSS-Variablen (leere Anwendung mit Typo-Muster), Manifest + Icons + minimaler Service Worker, Hash-Router mit Platzhalterseiten, GitHub-Actions-Workflow, `.nojekyll`, README mit lokalen Befehlen und Pages-Einrichtung.
**Fertig, wenn:** Build mit Unterpfad funktioniert; Workflow kann (sobald Remote/Pages existieren) deployen; Manifest und SW werden unter dem Unterpfad korrekt gefunden; `npm run lint`, `typecheck`, `test`, `build` grün.

### M1 — Datenkern, Orte, Caching

**Liefern:** API-Wrapper, Zod-Schemas, Domänenmodelle, Einheiten-/Zeitlogik, Geocoding, Geolocation, Ortsverwaltung (persistiert in localStorage + IndexedDB), Forecast-Query mit IndexedDB-Cache, Query-Hooks, MSW-Fixtures, API-Smoke-Skript. Erste funktionale (noch ungestylte) Wetterseite mit echten Werten.
**Fertig, wenn:** Ortssuche, Standort, Speichern/Wechseln, Reload-Persistenz, Online/Offline-Fallback der Kerndaten und Fehlermeldungen funktionieren; Unit-Tests für Zeit/Units/Schemas/Cache grün; ein Forecast-Abruf liefert alle drei Datenarten.

### M2 — Gestaltungssystem & Kern-Wetter-UI

**Liefern:** Tokens, Typografie, Raster, Buttons, Sheets, Skeleton/Error/Offline-Komponenten, geometrische Wetter-Icons (SVG), Hero, Nowcast, Stundenleiste + SVG-Chart, 10-Tage-Liste mit Tagesdetails, Detailraster, Sonne/Mond, responsive Bottom-Tabs/Sidebar, Dark Mode, Fokus-/A11y-Grundlagen.
**Fertig, wenn:** Wetterseite auf 360 px, 768 px, 1280 px und im Dark Mode vollständig nutzbar ist; Nowcast-Regeln und WMO-Mapping getestet; Tastaturbedienung und Screenreader-Texte vorhanden; keine Buntfarben außerhalb der Monochrom-Tokens; Offline-/Fehlerzustände gestaltet.

### M3 — Unsicherheit

**Liefern:** Ensemble-Client, `uncertainty.ts`, Tagesbänder, Unsicherheitspanel mit Umschalter und Chart, Erklärungsseite/Bottom-Sheet, Lazy-Loading und unabhängiger Fehlerzustand, Persistenz der Ensembledaten, Tests inkl. DST/Nullwerte/Nenner.
**Fertig, wenn:** 51 Mitglieder dynamisch verarbeitet werden; Bänder, Median und deterministische Linie korrekt beschriftet sind; keine Anzeige ohne Daten; Erklärungstext für Laien verständlich; Tageszeilen zeigen Bänder; Screenreader-Zusammenfassung und Datentabelle vorhanden.

### M4 — Großes Wetterbild (Karte)

**Liefern:** `layers.ts`-Katalog, WMS-Helfer, Capabilities-Parser mit Cache, MapLibre-Komponente (dynamischer Import), monochromer OpenFreeMap-Style, Layer `lage`, `temperatur`, `wind`, `regen`, `radar`, `satellit`, `warnungen`, Zeitleiste + Play/Pause + „Jetzt“, Legenden, Quellen-/Zeitfensteranzeige, Standortmarkierung, Lade-/Fehlerzustände je Layer, WebGL-Fallback, Karten-Tests mit gemockten WMS-Antworten.
**Fertig, wenn:** „Lage“ in Europa mit Isobaren + Niederschlag und Zeitleiste funktioniert; Layerwechsel und Zeitschnitt robust sind; Radar/Warnungen nur für Deutschland erscheinen und gekennzeichnet sind; Karte auf Mobil/Desktop bedienbar ist; kein MapLibre-Code im Initial-Bundle; Attribution sichtbar; DWD-Requestverhalten respektiert (Cache, max. 24 Frames, keine <5-min-Autorefreshs).

### M5 — Warnungen, Luftqualität, PWA & Offline-Feinschliff

**Liefern:** DWD-WFS-Warnungen (Deutschland), Air-Quality-/Pollen-Abschnitte, Installationshilfen (Android/iOS), Update-Prompt, Offline-Erkennung und -Banner, Cache-Limits/Clear-Cache, `sources`-/Info-Seite mit Attributionen, ggf. Teilen-Funktion, Feinschliff an Nowcast und Tagesdetails.
**Fertig, wenn:** alle Zusatzquellen unabhängig fehlen dürfen; Offline-Neustart nach einmaligem Laden die App + letzte Daten zeigt; Installation auf Android und iPhone in echt funktioniert; DWD-Warnungen für einen Testort mit Warnung korrekt erscheinen (Fixtures + falls verfügbar Live-Test); Luftqualität/Pollen außerhalb Europas sauber ausgeblendet werden.

### M6 — Härtung, Abnahme, Release

**Liefern:** vollständige E2E-Suite, Lighthouse-Lauf, Performance-Budget-Prüfung, manuelle Gerätematrix, Feinschliff an Kontrast/Fokus/Reduced-Motion, README (Features, Architektur, Datenquellen, lokale Entwicklung, Deployment, bekannte Grenzen), ATTRIBUTIONS, finale Prüfung der API-Verträge, Release-Tag.
**Fertig, wenn:** alle Abnahmekriterien (§ 11) erfüllt sind, CI grün ist und die Produktion unter der Pages-URL installierbar sowie offline nutzbar ist.

### M7 — Optionale Erweiterungen nach v1

Push-Warnungen über einen separaten kleinen Push-Dienst, weitere Warnquellen (z. B. Meteoalarm), Fronten-/Analysekarten, Share-Grafik, Homescreen-Widget via nativer Hülle, Englisch, weitere Ensemblemodelle im Vergleich. Nicht Teil der initialen Lieferung.

---

## 11. Abnahmekriterien für v1

**Funktion**
- [ ] Installierbar auf Android (Chrome) und iPhone (Safari/„Zum Home-Bildschirm“), Start im Standalone-Modus.
- [ ] Ortssuche (global, deutsch), GPS-Standort, bis zu 12 gespeicherte Orte inkl. Sortieren/Löschen/Wechseln, Deep-Links funktionieren.
- [ ] Aktuelle Lage, Nowcast (2 h), Stundenverlauf (5 Tage), 10-Tage-Vorhersage, Tagesdetails und Detailwerte werden aus Live-APIs korrekt angezeigt.
- [ ] Unsicherheit für 10 Tage aus dem 51-Mitglieder-Ensemble (Temperatur max/min, 24-h-Niederschlag inkl. ≥-1-mm-Anteil), verständlich erklärt, mit belastbarer Fehler-/Leerbehandlung.
- [ ] Luftqualität/Pollen (wo verfügbar) und DWD-Warnungen (Deutschland) funktionieren unabhängig voneinander.
- [ ] Karte: „Lage“ (Isobaren + Niederschlag), Temperatur, Wind, Regen, Radar, Satellit, Warnungen mit Zeitleiste, Legende, Quellenangabe, Fallback.
- [ ] Offline: App-Shell startet; zuletzt geladene Daten des aktiven Orts werden mit Zeitstempel angezeigt; Verhalten bei Ortswechsel offline ist definiert.
- [ ] Einheitenpräferenzen, Theme und 12/24-h-Anzeige bleiben nach Reload erhalten; Einheitenwechsel ohne Netzabruf.

**Design & Barrierefreiheit**
- [ ] Durchgehend monochrom (Papier/Tinte/neutrale Grautöne), keine Buntfarben, keine Verläufe/Schatten als Gestaltungsmittel; Bauhaus-Raster und geometrische Icons erkennbar.
- [ ] Dark Mode vollständig; Kontraste erfüllen WCAG AA (geprüft).
- [ ] Tastaturbedienung, Fokusführung, Screenreader-Zusammenfassungen für Charts/Karte, Touch-Ziele ≥ 44 px.
- [ ] `prefers-reduced-motion` respektiert; Karten-Play startet nicht automatisch.

**Technik & Betrieb**
- [ ] Kein Backend, keine API-Keys, keine Tracker/Cookies; alle Quellen mit Attribution in der App und in `ATTRIBUTIONS.md`.
- [ ] Initiales JS ≤ 200 KB gzip; Karten-Chunk lazy; Lighthouse-Ziele erreicht (oder dokumentierte begründete Abweichung).
- [ ] CI (Lint, Typecheck, Unit, Build) grün; Deployment auf GitHub Pages unter Unterpfad erfolgreich; Reload auf Hash-Routen und SW-Scope korrekt.
- [ ] API-Smoke-Tests dokumentiert; CORS im Browser für WMS/WFS/Forecast/Ensemble/OpenFreeMap bestätigt.

---

## 12. Risiken, Grenzen & Gegenmaßnahmen

| Risiko | Auswirkung | Gegenmaßnahme |
|---|---|---|
| Open-Meteo Free-Tier: nur nicht-kommerziell, 10.000 Calls/Tag, 5.000/h, 600/min, keine Verfügbarkeitsgarantie | Bei kommerzieller Nutzung oder hoher Belastung Sperre/Ausfall | v1 als nicht-kommerzielles Projekt; Caching/Refetch-Disziplin; Provider-Adapter mit überschreibbaren Basis-URLs; später bezahlter Tarif oder self-hosted Open-Meteo (AGPL beachten) – kommerzielle Nutzung erfordert dann einen anderen Endpoint/Proxy. |
| DWD-WMS-Layer/Styles/Zeitdimensionen ändern sich | Kartenlayer fehlen oder zeigen Fehler | Konfiguration zentral, Smoke-Tests, Capabilities-Parsing mit Fallback, Fehler pro Layer, Karte bleibt mit Basiskarte nutzbar. |
| WMS-Karten in Graustufen schlecht unterscheidbar | Radar/Niederschlag schwer lesbar | Isobaren/Windpfeile als Linien behalten; Deckkraft/Filtersatz testen; im Zweifel Layer mit klarem Hinweis deaktivieren oder auf Kontur-/Musterdarstellung wechseln; Legende mit Zahlen. |
| OpenFreeMap-Ausfall/Policy | Keine Basiskarte | Karte zeigt Fehler; optional später eigener schlanker Natural-Earth-Style als Offline-Fallback; Attribution bleibt. |
| Ensembles sind unterdispersiv / systematische Fehler | Unsicherheit wirkt zu schmal | Explizit erklären; Bänder 10–90 % zeigen; nicht als Garantie formulieren; später Verifikation/Modellvergleich möglich. |
| Open-Meteo-„current“ sind Modellwerte, keine Messungen | Nutzer erwartet Stationsgenauigkeit | Kennzeichnung in Info; ggf. später Stationsdaten für ausgewählte Regionen ergänzen. |
| GitHub Pages kann keine Header setzen | Kein COOP/COEP, kein CSP-Header, kein Redirect | Hash-Routing, kein SharedArrayBuffer/`.om`-Layer; CSP optional per `<meta>` (vorsichtig testen); SW-Scope über Unterpfad korrekt konfigurieren. |
| iOS-Safari-Eigenheiten (Speicher-Eviction, Installationsdialog, PWA-Push) | Offline-Daten verloren, kein automatischer Install-Prompt | Ortsliste zusätzlich in localStorage; Offline-Daten nur als Cache behandeln; manuelle Installationsanleitung; echte Geräte-Tests. |
| Free-API-Rate-Limits durch viele gespeicherte Orte | 429-Fehler | Nur aktiven Ort aktiv beobachten; andere Orte nur bei Bedarf/lazy; kein Polling im Hintergrund; Backoff + Cache. |
| Kartendarstellung auf Low-End-Geräten | Ruckeln/Speicher | MapLibre nur auf Kartenroute, max. Zoom, Rasterkacheln 512 px, Frames begrenzen, Fallback ohne WebGL. |
| Rechts-/Datenschutzthemen (Impressum, Datenschutzerklärung, Lizenzen) | Abmahnung/Compliance | Keine Tracker; kurze Datenschutzerklärung (Standort lokal, Anfragen an genannte Dienste, keine Konten); Quellen/Lizenzen vollständig; Anbieterkennzeichnung vor öffentlichem Launch prüfen (keine Rechtsberatung). |

### Offene Punkte, die den Start nicht blockieren (Default in Klammern)

1. **Produktname und Domain:** Arbeitstitel „Wetter“ (später zentral änderbar; Pages-Unterpfad wird automatisch aus dem Repo-Namen abgeleitet).
2. **Genaues Erscheinungsjahr der Zielgruppe/Sprache:** Deutsch (Strings zentral, i18n-fähig strukturiert).
3. **Fronten-Darstellung:** nicht in v1 (DWD-WMS liefert keine Frontlinien); zuerst Isobaren + Niederschlag + Wind. Bei zwingendem Wunsch ist das ein eigenes Datenpaket (z. B. analysierte Wetterkarte) und muss vor M4 entschieden werden.
4. **Warnungen außerhalb Deutschlands / globale Radardaten:** nicht in v1; Architektur erlaubt weitere Adapter.
5. **Kommerzielle Nutzung:** Falls geplant, muss der Datenendpunkt vor Launch auf einen kommerziell lizenzierten Tarif oder Self-Hosting umgestellt werden; der Client bleibt gleich, ein sichtbarer API-Key im Browser wäre aber unsicher → Proxy nötig.

---

## 13. Quellen, Lizenzen & Datenschutz

### 13.1 Pflicht-Attributionen (in der App sichtbar, mit Links)

- **Open-Meteo:** „Wetterdaten von Open-Meteo.com“ mit Link auf `https://open-meteo.com/` direkt bei den Daten (z. B. Footer der Wetterseite + Quellen-Seite). Daten unter CC BY 4.0; Quellenübersicht: DWD, ECMWF, NOAA, CMC, Météo-France, JMA, MET Norway, CMA, BOM, KNMI, DMI, UK Met Office (CC BY-SA!), ItaliaMeteo, MeteoSwiss u. a.
- **DWD:** „Deutscher Wetterdienst (DWD), CC BY 4.0“ bei Karten-, Warn- und Radardaten; Hinweis auf Open Data.
- **CAMS/Copernicus:** bei Luftqualitäts-/Pollendaten Quellenhinweis gemäß Open-Meteo-Attributionsvorgabe (CAMS ENSEMBLE-Datenprovider + Open-Meteo).
- **OpenFreeMap / OpenStreetMap:** „OpenFreeMap © OpenMapTiles · Data from OpenStreetMap“ auf der Karte und in den Quellen.
- **Jost:** SIL Open Font License 1.1, Lizenztext unter `public/fonts/` bzw. `LICENSES/`.
- **App-Code:** Lizenzwahl durch den Nutzer (nicht Teil dieses Plans); Abhängigkeiten-Lizenzen vor Release prüfen.

Details und vollständige Texte in `ATTRIBUTIONS.md`.

### 13.2 Datenschutz in Kurzform

- Keine Konten, keine Cookies, kein Tracking, keine Werbung.
- Standort wird nur nach ausdrücklicher Aktion gelesen und zusammen mit den Ortsdaten lokal gespeichert; für Vorhersagen werden Koordinaten an Open-Meteo bzw. DWD übermittelt (notwendiger Teil der Funktion). Kein Reverse-Geocoding-Zwang.
- Gespeicherte Orte und Cache liegen ausschließlich auf dem Gerät; „Daten & Cache leeren“ entfernt sie.
- Externe Verbindungen im Überblick auf der Quellen-Seite auflisten (Open-Meteo, DWD, OpenFreeMap); keine Google-Fonts, keine Analytics.
- Vor öffentlichem Launch: kurze Datenschutzerklärung und ggf. Anbieterkennzeichnung ergänzen (rechtliche Prüfung durch den Betreiber).

---

## 14. Anhang: Verifizierte technische Proben (Stand 22.12.2026)

Diese Fakten wurden bei der Planerstellung per HTTP-Abfragen geprüft; sie sind Ausgangspunkt, kein Ersatz für die Smoke-Tests bei der Umsetzung.

| Prüfung | Ergebnis |
|---|---|
| Open-Meteo Forecast (Berlin) mit `forecast_days=10`, `forecast_hours=120`, `forecast_minutely_15=8`, `current`/`hourly`/`minutely_15`/`daily`, `timeformat=unixtime` | HTTP 200, `timezone: Europe/Berlin`; Längen: hourly 120, minutely_15 8, daily 10; Current-Zeitstempel vorhanden |
| Open-Meteo Ensemble `models=ecmwf_ifs025`, `forecast_days=10`, `hourly=temperature_2m,precipitation,wind_gusts_10m` | HTTP 200, je 51 Reihen, 240 Zeitschritte, ca. 183 KB; Reihennamen `temperature_2m` + `temperature_2m_member01…50` |
| Ensemble-Modellnamen | `ecmwf_ifs025` (51), `dwd_icon_eu_eps` (40), `dwd_icon_seamless_eps` (40), `dwd_icon_global_eps` (40), `gfs025` (31) funktionieren; `dwd_icon_eps_eu` und `gfs_ensemble` sind ungültige Namen |
| DWD WMS `dwd:Icon-eu_reg00625_fd_sl_QFF`, Style `icon-eu_reg00625_fd_sl_qff_isolines`, EPSG:3857, transparent PNG | HTTP 200, `image/png`, `Access-Control-Allow-Origin: *` |
| DWD WMS-Capabilities | Erreichbar (ca. 1 MB); Zeitdimensionen z. B. QFF 6 Tage stündlich, TOTPREC03H 3-stündlich, Radar 5-minütlich, METEOSAT 3-stündlich; Layer `Warnungen_Gemeinden_vereinigt` vorhanden |
| DWD WFS `GetFeature` `dwd:Warnungen_Gemeinden_vereinigt`, `outputFormat=application/json`, `CQL_FILTER=INTERSECTS(THE_GEOM,POINT(13.41 52.52))` | HTTP 200, JSON-FeatureCollection (zum Testzeitpunkt 0 Features für Berlin); CORS `*`; Geometriefeld heißt `THE_GEOM` |
| Bright Sky Alerts | Antwort ohne CORS-Header → nicht als direkter Browserabruf verwendet |
| OpenFreeMap Style `https://tiles.openfreemap.org/styles/positron` | HTTP 200, JSON, `Access-Control-Allow-Origin: *` |
| GitHub Pages | Keine benutzerdefinierten Response-Header/Redirects; Hash-Routing und statische Assets erforderlich |

**Nützliche Referenz-URLs für die Umsetzung**
- Open-Meteo Forecast: `https://open-meteo.com/en/docs`
- Open-Meteo Ensemble: `https://open-meteo.com/en/docs/ensemble-api`
- Open-Meteo Geocoding: `https://open-meteo.com/en/docs/geocoding-api`
- Open-Meteo Air Quality: `https://open-meteo.com/en/docs/air-quality-api`
- Open-Meteo Lizenz/Pricing: `https://open-meteo.com/en/licence`, `https://open-meteo.com/en/pricing`
- DWD Geodienste: `https://www.dwd.de/DE/leistungen/opendata/opendata_node.html` bzw. GeoServer-Layer-Preview `https://maps.dwd.de/geoserver/web/`
- OpenFreeMap: `https://openfreemap.org/`
- MapLibre GL JS: `https://maplibre.org/maplibre-gl-js/docs/`
- vite-plugin-pwa: `https://vite-pwa-org.netlify.app/`

---

## 15. Startpunkt für die Programmierung

1. Git-Repository im Arbeitsordner initialisieren und M0 aufsetzen (Stack, CI, Pages-Workflow, PWA-Basis, Tokens).
2. Parallel die API-Smoke-Tests aus § 14 als Skript sichern, damit Änderungen an Endpunkten früh auffallen.
3. Danach M1 (Datenkern/Orte/Cache) umsetzen; erst wenn echte Daten zuverlässig fließen, mit dem visuellen Ausbau (M2) beginnen.
4. Unsicherheit (M3) und Karte (M4) sind die beiden differenzierenden Module und werden getrennt voneinander gebaut und getestet, damit ein Ausfall des einen das andere nicht blockiert.
5. Vor jedem Meilenstein-Abschluss: Lint, Typecheck, Tests, Build mit Unterpfad; am Ende M6 die Gerätematrix und Lighthouse-Prüfung.

**Erwartetes Endergebnis:** Eine unter GitHub Pages gehostete, auf Android und iPhone installierbare, offline-fähige Wetter-PWA mit ruhigem monochromem Bauhaus-Erscheinungsbild, vollständiger Wetterprognose, ehrlich dargestellter Ensemble-Unsicherheit und einem kontinentalen „großen Wetterbild“.
