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

Für die deterministische Prognose wird über Open-Meteo gezielt das nationale Modell
des Landes angefragt, in dem der Ort liegt (`models=`), z. B. DWD ICON
(`icon_seamless`) in Deutschland, GeoSphere Austria, MeteoSwiss ICON,
Météo-France, UK Met Office, NOAA GFS, ECCC GEM, JMA, KNMI, DMI, MET Nordic,
CHMI Aladin, ItaliaMeteo ICON 2I und CMA GRAPES. Länder ohne angebundenes nationales
Modell bzw. ohne Ländercode fallen auf Open-Meteo Best Match zurück. Das
Unsicherheits-Ensemble nutzt weiterhin ECMWF IFS (`ecmwf_ifs025`).

### BigDataCloud (nur Standort-Reverse-Geocoding)

[Free Client-Side Reverse Geocoding API](https://www.bigdatacloud.com/docs/free-api/free-reverse-geocode-to-city-api)
von BigDataCloud. Wird ausschließlich nach ausdrücklicher Standortfreigabe mit den
aktuellen Gerätekoordinaten abgefragt, um Land und Region für die Wahl des nationalen
Prognosemodells zu bestimmen. Kein API-Key; Fehler werden still behandelt
(Best-Match-Fallback).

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
- Bei „Mein Standort“ werden die Koordinaten einmalig an BigDataCloud übermittelt,
  um Land und Region zu bestimmen (Reverse-Geocoding).
- Externe Verbindungen: Open-Meteo (Forecast, Ensemble, Geocoding, Air Quality), DWD
  (WFS, WMS), BigDataCloud (Reverse-Geocoding, nur Standort), OpenFreeMap
  (Style/Tiles). Keine Google-Fonts.

## Lizenz des App-Codes

Die Lizenz des App-Codes wird vom Betreiber festgelegt. Die Lizenzen der verwendeten
Abhängigkeiten sind vor einem öffentlichen Release zu prüfen.
