import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { resolveForecastModel } from '../../api/forecastModels';
import { useEnsemble, useForecast } from '../../api/queries';
import type { EnsembleData } from '../../api/ensemble';
import { isInGermany } from '../../api/regions';
import { dailyBands, type MemberBand } from '../../domain/uncertainty';
import type { ForecastData, Place } from '../../domain/types';
import { DEFAULT_UNIT_SETTINGS } from '../../domain/types';
import { formatDate, formatDateTime, getDayKey } from '../../domain/time';
import {
  celsiusToFahrenheit,
  formatNumber,
  formatPrecip,
  formatTemperature,
  formatWind,
  windDirectionLabel,
} from '../../domain/units';
import { describeWeatherCode } from '../../domain/weatherCodes';
import { sharePlace, type ShareResult } from '../places/share';
import { usePlaces } from '../places/usePlaces';
import type { AppSettings } from '../settings/settingsStore';
import { useSettings } from '../settings/useSettings';
import { BottomSheet } from '../../components/BottomSheet';
import { OfflineBanner } from '../../components/OfflineBanner';
import { useOnline } from '../../pwa/useOnline';
import { DailyBandBar } from '../uncertainty/DailyBandBar';
import { UncertaintyPanel } from '../uncertainty/UncertaintyPanel';
import { AirQualitySection } from './AirQualitySection';
import { AlertsSection } from './AlertsSection';
import { DailyList } from './DailyList';
import { DetailsGrid } from './DetailsGrid';
import { Hero } from './Hero';
import { HourlySection } from './HourlySection';
import { Nowcast } from './Nowcast';

const DASH = '—';

function UncertaintyExplanation() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Was bedeutet das?
      </button>
      <BottomSheet open={open} onClose={() => setOpen(false)} title="Unsicherheit kurz erklärt">
        <p>
          Ein Ensemble besteht aus 51 Modellläufen mit leicht variierten Startbedingungen, die vom
          gleichen Wetterausgangspunkt aus rechnen. Die Bänder zeigen, in welchem Bereich die
          meisten Läufe liegen: 25–75 % umfassen die mittlere Hälfte und 10–90 % die meisten Läufe.
          Die Unsicherheit wächst mit dem Vorhersagezeitraum, und die Bänder sind keine Garantie
          dafür, dass der tatsächliche Wert im Band liegt.
        </p>
        <p>
          <a href="#/info/unsicherheit">Ausführlich erklärt</a>
        </p>
      </BottomSheet>
    </>
  );
}

const SHARE_MESSAGES: Record<ShareResult, string> = {
  shared: 'Link geteilt.',
  copied: 'Link in die Zwischenablage kopiert.',
  cancelled: 'Teilen abgebrochen.',
  failed: 'Teilen ist in diesem Browser nicht möglich.',
};

/** Teilen-Button mit Statusmeldung; während des Teilens nicht doppelt auslösbar. */
function ShareControl({ place }: { place: Pick<Place, 'id' | 'name'> }) {
  const [sharing, setSharing] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const handleShare = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      setStatus(SHARE_MESSAGES[await sharePlace(place)]);
    } finally {
      setSharing(false);
    }
  };

  return (
    <>
      <button type="button" onClick={() => void handleShare()} disabled={sharing}>
        Ort teilen
      </button>
      {status ? (
        <p role="status" aria-live="polite">
          {status}
        </p>
      ) : null}
    </>
  );
}

function formatVisibility(meters: number | null): string {
  if (meters === null) return DASH;
  if (meters >= 1000) {
    return `${formatNumber(meters / 1000, { maximumFractionDigits: 1 })} km`;
  }
  return `${formatNumber(meters, { maximumFractionDigits: 0 })} m`;
}

function formatPercent(value: number | null): string {
  return value === null ? DASH : `${value} %`;
}

export function WeatherPage() {
  const { placeId } = useParams<{ placeId: string }>();
  const { findPlace, setActivePlace, activeId } = usePlaces();
  const { settings } = useSettings();

  const place = placeId ? findPlace(placeId) : undefined;
  const forecastModel = resolveForecastModel(place?.countryCode);
  const headingRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    if (place && activeId !== place.id) {
      setActivePlace(place.id);
    }
  }, [place, activeId, setActivePlace]);

  const safePlace = place ?? { id: '', latitude: 0, longitude: 0 };
  // Ensemble-Abruf erst nach dem ersten Paint verzögert starten;
  // die Aktivierung gilt nur für den Ort, für den sie geplant wurde.
  const [activation, setActivation] = useState<{ id: string; enabled: boolean }>({
    id: '',
    enabled: false,
  });
  const ensembleEnabled = activation.id === placeId && activation.enabled;
  useEffect(() => {
    if (!placeId) return;
    let cancelled = false;
    let idleId: number | undefined;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const enable = () => {
      if (!cancelled) setActivation({ id: placeId, enabled: true });
    };
    if (typeof window.requestIdleCallback === 'function') {
      idleId = window.requestIdleCallback(enable, { timeout: 2000 });
    } else {
      timeoutId = setTimeout(enable, 0);
    }
    return () => {
      cancelled = true;
      if (idleId !== undefined && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId);
      }
      if (timeoutId !== undefined) clearTimeout(timeoutId);
    };
  }, [placeId]);
  const ensembleQuery = useEnsemble(safePlace, {
    enabled: ensembleEnabled && place !== undefined,
  });
  const query = useForecast(safePlace, { enabled: place !== undefined });
  const { data, isPending, isError, dataUpdatedAt, refetch } = query;
  const online = useOnline();

  // Beim Ortswechsel nach oben scrollen und die Ortsüberschrift fokussieren,
  // damit Screenreader den neuen Ort ansagen. Läuft erneut, wenn die
  // geladene Ansicht (Hero) die Überschrift ersetzt. Die Query-Keys
  // wechseln mit den Koordinaten, sodass keine Daten des alten Orts
  // unter dem neuen Ort erscheinen, solange dessen Query lädt.
  const hasData = data !== undefined;
  useEffect(() => {
    if (!place) return;
    window.scrollTo(0, 0);
    headingRef.current?.focus({ preventScroll: true });
  }, [place, hasData]);

  // Nach Wiederverbindung automatisch neu laden, solange die Seite sichtbar ist.
  useEffect(() => {
    const handleOnline = () => {
      if (!document.hidden) void refetch();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [refetch]);
  const inGermany = place ? isInGermany(place.latitude, place.longitude) : false;

  if (!place) {
    return <Navigate to="/" replace />;
  }

  const locationParts = [place.admin1, place.country].filter(Boolean).join(', ');

  return (
    <div>
      <OfflineBanner
        hasData={data !== undefined}
        dataUpdatedAt={dataUpdatedAt}
        timezone={data?.timezone ?? place.timezone ?? 'Europe/Berlin'}
        hour12={settings.hour12}
      />
      {data ? (
        <Hero
          placeName={place.name}
          region={locationParts || undefined}
          current={data.current}
          today={data.daily[0]}
          timezone={data.timezone}
          settings={settings}
          headingRef={headingRef}
          headerActions={<ShareControl place={place} />}
        />
      ) : (
        <header>
          <h1 ref={headingRef} tabIndex={-1}>
            {place.name}
          </h1>
          {locationParts ? <p>{locationParts}</p> : null}
          <ShareControl place={place} />
        </header>
      )}
      <nav>
        <Link to="/orte">Orte</Link> <Link to="/karte/lage">Karte: Lage</Link>
      </nav>

      {!data && !online ? (
        <section>
          <p>
            Du bist offline. Für diesen Ort sind noch keine gespeicherten Wetterdaten vorhanden.
            Sobald du wieder online bist, werden die Daten geladen.
          </p>
          <button type="button" onClick={() => void refetch()}>
            Erneut versuchen
          </button>
        </section>
      ) : isPending && !data ? (
        <p>Wetterdaten für {place.name} werden geladen …</p>
      ) : null}

      {isError && !data && online ? (
        <section>
          <p>Wetterdaten konnten nicht geladen werden.</p>
          <button type="button" onClick={() => void refetch()}>
            Erneut versuchen
          </button>
        </section>
      ) : null}

      {data ? (
        <>
          {isError ? (
            <p>
              Aktualisierung fehlgeschlagen – Daten vom{' '}
              {formatDateTime(Math.floor(dataUpdatedAt / 1000), data.timezone, settings.hour12)}{' '}
              <button type="button" onClick={() => void refetch()}>
                Erneut versuchen
              </button>
            </p>
          ) : (
            <p>
              Letzte Aktualisierung:{' '}
              {formatDateTime(Math.floor(dataUpdatedAt / 1000), data.timezone, settings.hour12)}
            </p>
          )}

          <CurrentConditions data={data} />
          <DetailsGrid
            current={data.current}
            hourly={data.hourly}
            daily={data.daily}
            timezone={data.timezone}
            settings={settings}
          />
          <Nowcast points={data.minutely15} timezone={data.timezone} settings={settings} />
          <HourlySection hours={data.hourly} timezone={data.timezone} settings={settings} />
          <DailyForecast
            data={data}
            settings={settings}
            bands={buildUncertaintyBands(ensembleQuery.data, data, settings)}
          />
          <section aria-labelledby="unsicherheit">
            <h2 id="unsicherheit">Unsicherheit</h2>
            <UncertaintyExplanation />
            <UncertaintyPanel
              place={safePlace}
              forecast={data}
              enabled={ensembleEnabled}
              settings={settings}
              showExplanation={false}
            />
          </section>
        </>
      ) : null}

      {place ? (
        <>
          <AirQualitySection place={place} settings={settings} />
          <AlertsSection place={place} settings={settings} />
        </>
      ) : null}
      <footer>
        {place ? (
          <p>
            Prognosemodell: {forecastModel.label} – {forecastModel.provider}
          </p>
        ) : null}
        <p>
          <Link to="/info/quellen">Quellen &amp; Datenschutz</Link>
        </p>
        <p>
          <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">
            Wetterdaten von Open-Meteo.com
          </a>
          {inGermany ? (
            <>
              {' '}
              ·{' '}
              <a
                href="https://www.dwd.de/DE/leistungen/opendata/opendata_node.html"
                target="_blank"
                rel="noopener noreferrer"
              >
                Deutscher Wetterdienst (DWD), CC BY 4.0
              </a>
            </>
          ) : null}
        </p>
      </footer>
    </div>
  );
}

function CurrentConditions({ data }: { data: ForecastData }) {
  const { current, daily, hourly } = data;
  const nextHourly = hourly.find((point) => point.time >= current.time) ?? hourly[0];
  const today = daily[0];

  const wind =
    current.windSpeedKmh === null
      ? DASH
      : `${formatWind(current.windSpeedKmh, DEFAULT_UNIT_SETTINGS.wind)}${
          current.windDirectionDeg !== null
            ? ` (${windDirectionLabel(current.windDirectionDeg)})`
            : ''
        }`;

  return (
    <section aria-labelledby="aktuelle-lage">
      <h2 id="aktuelle-lage">Aktuelle Lage</h2>
      <p>
        {current.temperatureC === null
          ? DASH
          : formatTemperature(current.temperatureC, DEFAULT_UNIT_SETTINGS.temperature)}
      </p>
      <p>
        Gefühlt wie{' '}
        {current.apparentTemperatureC === null
          ? DASH
          : formatTemperature(current.apparentTemperatureC, DEFAULT_UNIT_SETTINGS.temperature)}
      </p>
      <p>
        {current.weatherCode === null
          ? DASH
          : describeWeatherCode(current.weatherCode, current.isDay).label}
      </p>
      {today ? (
        <p>
          Heute: Tief{' '}
          {today.temperatureMinC === null
            ? DASH
            : formatTemperature(today.temperatureMinC, DEFAULT_UNIT_SETTINGS.temperature)}{' '}
          / Hoch{' '}
          {today.temperatureMaxC === null
            ? DASH
            : formatTemperature(today.temperatureMaxC, DEFAULT_UNIT_SETTINGS.temperature)}
        </p>
      ) : null}
      <dl>
        <dt>Niederschlag jetzt</dt>
        <dd>
          {current.precipitationMm === null
            ? DASH
            : formatPrecip(current.precipitationMm, DEFAULT_UNIT_SETTINGS.precipitation)}
        </dd>
        <dt>Wind</dt>
        <dd>{wind}</dd>
        <dt>Böen</dt>
        <dd>
          {current.windGustsKmh === null
            ? DASH
            : formatWind(current.windGustsKmh, DEFAULT_UNIT_SETTINGS.wind)}
        </dd>
        <dt>Luftfeuchtigkeit</dt>
        <dd>{formatPercent(current.relativeHumidity)}</dd>
        <dt>Druck</dt>
        <dd>
          {current.pressureMsl === null
            ? DASH
            : `${formatNumber(current.pressureMsl, { maximumFractionDigits: 1 })} hPa`}
        </dd>
        <dt>Wolken</dt>
        <dd>{formatPercent(current.cloudCover)}</dd>
        <dt>Sicht</dt>
        <dd>{formatVisibility(nextHourly?.visibilityM ?? null)}</dd>
        <dt>UV-Index</dt>
        <dd>
          {nextHourly?.uvIndex === null || nextHourly?.uvIndex === undefined
            ? DASH
            : formatNumber(nextHourly.uvIndex, {
                maximumFractionDigits: 1,
                minimumFractionDigits: 1,
              })}
        </dd>
      </dl>
    </section>
  );
}

function DailyForecast({
  data,
  settings,
  bands,
}: {
  data: ForecastData;
  settings: AppSettings;
  bands?: Record<string, ReactNode>;
}) {
  return (
    <section aria-labelledby="tagevorhersage">
      <h2 id="tagevorhersage">10-Tage-Vorhersage</h2>
      <DailyList
        days={data.daily}
        hours={data.hourly}
        timezone={data.timezone}
        settings={settings}
        bands={bands}
      />
    </section>
  );
}

/** Tagesbänder (25–75 % / 10–90 %) der Tageshöchsttemperatur je Tages-Schlüssel. */
function buildUncertaintyBands(
  ensemble: EnsembleData | undefined,
  forecast: ForecastData,
  settings: AppSettings,
): Record<string, ReactNode> | undefined {
  if (!ensemble || ensemble.time.length === 0) return undefined;
  const timeZone = ensemble.timezone || forecast.timezone;
  const mins = forecast.daily
    .map((day) => day.temperatureMinC)
    .filter((value): value is number => value !== null && Number.isFinite(value));
  const maxs = forecast.daily
    .map((day) => day.temperatureMaxC)
    .filter((value): value is number => value !== null && Number.isFinite(value));
  const min = mins.length > 0 ? Math.min(...mins) : 0;
  const max = maxs.length > 0 ? Math.max(...maxs) : min + 1;
  const unit = settings.temperature === 'f' ? '°F' : '°C';
  const convert = (band: MemberBand): MemberBand =>
    settings.temperature === 'f'
      ? {
          p10: celsiusToFahrenheit(band.p10),
          p25: celsiusToFahrenheit(band.p25),
          p50: celsiusToFahrenheit(band.p50),
          p75: celsiusToFahrenheit(band.p75),
          p90: celsiusToFahrenheit(band.p90),
          n: band.n,
        }
      : band;
  const bands: Record<string, ReactNode> = {};
  for (const entry of dailyBands(ensemble.time, ensemble.members.temperature_2m, timeZone, 'max')) {
    if (!entry.band) continue;
    const daily = forecast.daily.find(
      (day) => getDayKey(day.time, forecast.timezone) === entry.day,
    );
    bands[entry.day] = (
      <DailyBandBar
        key={entry.day}
        band={convert(entry.band)}
        min={min}
        max={max}
        unit={unit}
        label={`Tageshöchsttemperatur ${daily ? formatDate(daily.time, forecast.timezone) : entry.day}`}
      />
    );
  }
  return Object.keys(bands).length > 0 ? bands : undefined;
}

