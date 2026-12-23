# Attributions

Diese Datei nennt alle verwendeten Datenquellen, Karten- und Schriftlizenzen sowie den
Datenschutz in Kurzform. Die Pflicht-Attributionen sind zusätzlich in der App sichtbar
(Quellen-Seite `#/info/quellen` und Fußzeile der Wetterseite).

Stand: App-Version 0.1.0 (siehe `package.json`).

## Datenquellen

### Open-Meteo

Wetterdaten von [Open-Meteo.com](https://open-meteo.com/) – Lizenz: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Open-Meteo bezieht seine Daten u. a. von:

- Deutscher Wetterdienst (DWD)
- ECMWF
- NOAA
- CMC (Environment and Climate Change Canada)
- Météo-France
- JMA (Japan Meteorological Agency)
- MET Norway
- CMA (China Meteorological Administration)
- BOM (Bureau of Meteorology, Australien)
- KNMI
- DMI
- UK Met Office (Daten unter CC BY-SA 4.0)
- ItaliaMeteo
- MeteoSwiss

sowie weiteren Anbietern. Die vollständige Quellenübersicht ist auf
<https://open-meteo.com/> dokumentiert. Verwendet werden die Forecast-, Ensemble-,
Geocoding- und Air-Quality-APIs von Open-Meteo.

### Deutscher Wetterdienst (DWD)

[Deutscher Wetterdienst (DWD), CC BY 4.0](https://www.dwd.de/DE/leistungen/opendata/opendata_node.html)
– Open Data, Lizenz: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Verwendet für amtliche Warnungen (WFS, `dwd:Warnungen_Gemeinden_vereinigt`) und
Kartenlayer (WMS, u. a. ICON-EU: Lage, Temperatur, Wind, Regen, Radar, Satellit).

### Luftqualität & Pollen (CAMS / Copernicus über Open-Meteo)

Luftqualität und Pollen stammen von CAMS (Copernicus Atmosphere Monitoring Service,
[atmosphere.copernicus.eu](https://atmosphere.copernicus.eu/)) über Open-Meteo. Quellenhinweis gemäß Open-Meteo-Attributionsvorgabe: CAMS als
ENSEMBLE-Datenprovider sowie [Open-Meteo](https://open-meteo.com/). Es handelt sich um
ein anderes Modell und ein anderes Raster als die Wettervorhersage.

### Karten: OpenFreeMap / OpenMapTiles / OpenStreetMap

OpenFreeMap © OpenMapTiles · Data from OpenStreetMap

- [OpenFreeMap](https://openfreemap.org/) – Kartensyles und Kacheln (MapLibre GL JS)
- [OpenStreetMap](https://www.openstreetmap.org/copyright) – zugrunde liegende
  Geodaten

## Schrift

Jost ([indestructible-type/Jost](https://github.com/indestructible-type/Jost)), lizenziert
unter der [SIL Open Font License 1.1](http://scripts.sil.org/OFL).
Die Schrift wird selbst gehostet (keine Google-Fonts). Lizenztexte:

- `public/fonts/OFL-Jost.txt`
- `LICENSES/Jost-OFL-1.1.txt`

## Modellvorhersage, keine Messung

Die angezeigten Werte sind modellbasierte Bedingungen, keine Messungen an einer
Wetterstation. Der Nowcast ist ein 15-Minuten-Modell und kann außerhalb hochauflösender
Modelle interpoliert sein. Ensembles können zu schmal streuen.

## Datenschutz in Kurzform

- Keine Konten, keine Cookies, kein Tracking, keine Werbung, keine Analytics.
- Der Standort wird nur nach ausdrücklicher Aktion gelesen und lokal gespeichert.
- Für Vorhersagen werden die Koordinaten an Open-Meteo bzw. DWD übermittelt – das ist
  ein notwendiger Teil der Funktion.
- Gespeicherte Orte und Cache liegen ausschließlich auf dem Gerät und lassen sich in
  den Einstellungen löschen.
- Externe Verbindungen: Open-Meteo (Forecast, Ensemble, Geocoding, Air Quality), DWD
  (WFS, WMS), OpenFreeMap (Style/Tiles). Keine Google-Fonts.

## Lizenz des App-Codes

Die Lizenz des App-Codes wird vom Betreiber festgelegt. Die Lizenzen der verwendeten
Abhängigkeiten sind vor einem öffentlichen Release zu prüfen.
