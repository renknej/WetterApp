import type { ReactNode } from 'react';
import { version as appVersion } from '../../../package.json';

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

export function SourcesPage() {
  return (
    <div>
      <h1>Quellen, Lizenzen &amp; Datenschutz</h1>

      <section aria-labelledby="datenquellen-lizenzen">
        <h2 id="datenquellen-lizenzen">Datenquellen &amp; Lizenzen</h2>

        <h3>Open-Meteo</h3>
        <p>
          <ExternalLink href="https://open-meteo.com/">Wetterdaten von Open-Meteo.com</ExternalLink>
        </p>
        <p>Lizenz: CC BY 4.0.</p>
        <p>
          Open-Meteo bezieht seine Daten u. a. von DWD, ECMWF, NOAA, CMC, Météo-France, JMA, MET
          Norway, CMA, BOM, KNMI, DMI, UK Met Office (CC BY-SA 4.0), ItaliaMeteo und MeteoSwiss.
        </p>
        <p>
          Für die Vorhersage wird über Open-Meteo das nationale Modell des Landes verwendet, in dem
          der Ort liegt (z. B. DWD ICON in Deutschland, GeoSphere Austria, MeteoSwiss ICON,
          Météo-France, UK Met Office, NOAA GFS, ECCC GEM, JMA, KNMI, DMI, MET Nordic, CHMI Aladin,
          ItaliaMeteo ICON 2I, CMA GRAPES). Wo kein nationales Modell angebunden ist, wählt
          Open-Meteo Best Match automatisch ein passendes regionales oder globales Modell. Die
          Unsicherheitsbänder stammen vom ECMWF-Ensemble (ecmwf_ifs025).
        </p>

        <h3>Regenradar</h3>
        <p>
          <ExternalLink href="https://www.rainviewer.com/">Regenradar von RainViewer</ExternalLink>
        </p>
        <p>
          Die Radarkarte zeigt den Niederschlag der letzten Stunden. Es werden ausschließlich die
          von RainViewer gelieferten Frames angezeigt.
        </p>

        <p>Amtliche Wetterwarnungen sind derzeit nicht integriert.</p>

        <h3>BigDataCloud (nur Standort)</h3>
        <p>
          <ExternalLink href="https://www.bigdatacloud.com/docs/free-api/free-reverse-geocode-to-city-api">
            Free Client-Side Reverse Geocoding API von BigDataCloud
          </ExternalLink>
        </p>
        <p>
          Wird ausschließlich nach ausdrücklicher Standortfreigabe einmalig mit den aktuellen
          Gerätekoordinaten abgefragt, um Land und Region zu bestimmen und so das nationale
          Prognosemodell des Aufenthaltslands zu wählen. Fällt die Abfrage aus, nutzt die App
          Open-Meteo Best Match.
        </p>

        <h3>Luftqualität &amp; Pollen</h3>
        <p>
          Luftqualität und Pollen stammen von CAMS / Copernicus über Open-Meteo. Es handelt sich um
          ein anderes Modell und ein anderes Raster als die Wettervorhersage.
        </p>
        <p>
          Quellenhinweis gemäß Open-Meteo-Attributionsvorgabe: Daten von CAMS (Copernicus Atmosphere
          Monitoring Service) als ENSEMBLE-Datenprovider und Open-Meteo (
          <ExternalLink href="https://open-meteo.com/">Wetterdaten von Open-Meteo.com</ExternalLink>
          ).
        </p>

        <h3>Karte</h3>
        <p>
          <ExternalLink href="https://openfreemap.org/">
            OpenFreeMap © OpenMapTiles · Data from OpenStreetMap
          </ExternalLink>{' '}
          ·{' '}
          <ExternalLink href="https://www.openstreetmap.org/copyright">
            OpenStreetMap-Urheberrecht
          </ExternalLink>{' '}
          ·{' '}
          <ExternalLink href="https://www.rainviewer.com/">Regenradar: RainViewer</ExternalLink>
        </p>

        <h3>Schrift</h3>
        <p>
          Die App verwendet die Systemschrift (<code>system-ui</code>); es werden keine externen
          Schriften geladen.
        </p>
      </section>

      <section aria-labelledby="modellvorhersage">
        <h2 id="modellvorhersage">Modellvorhersage, keine Messung</h2>
        <p>
          Die angezeigten aktuellen Werte sind modellbasierte Bedingungen – keine Messung an einer
          Wetterstation. Der Nowcast ist ein 15-Minuten-Modell und kann außerhalb hochauflösender
          Modelle interpoliert sein. Ensembles können zu schmal streuen, also enger sein als die
          tatsächliche Unsicherheit.
        </p>
      </section>

      <section aria-labelledby="datenschutz-kurzform">
        <h2 id="datenschutz-kurzform">Datenschutz in Kurzform</h2>
        <p>
          Keine Konten, keine Cookies, kein Tracking, keine Werbung, keine Analytics. Der Standort
          wird nur nach ausdrücklicher Aktion gelesen und lokal gespeichert. Für Vorhersagen werden
          die Koordinaten an Open-Meteo übermittelt – das ist ein notwendiger Teil der Funktion. Bei
          „Mein Standort“ werden die Koordinaten außerdem einmalig an BigDataCloud übermittelt, um
          Land und Region zu ermitteln. Orte und Cache liegen ausschließlich auf dem Gerät und
          lassen sich in den Einstellungen löschen.
        </p>
        <p>Externe Verbindungen:</p>
        <ul>
          <li>Open-Meteo (Forecast, Ensemble, Geocoding, Air Quality)</li>
          <li>RainViewer (Regenradar)</li>
          <li>BigDataCloud (Reverse-Geocoding, nur bei „Mein Standort“)</li>
          <li>OpenFreeMap (Style/Tiles)</li>
        </ul>
        <p>Es werden keine Google-Fonts geladen.</p>
      </section>

      <section aria-labelledby="version">
        <h2 id="version">Version</h2>
        <p>Version {appVersion}</p>
      </section>
    </div>
  );
}

export default SourcesPage;
