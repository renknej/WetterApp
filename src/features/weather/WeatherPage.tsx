import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { resolveForecastModel } from '../../api/forecastModels';
import { useAirQuality, useForecast } from '../../api/queries';
import { describeNowcast } from '../../domain/nowcast';
import { formatDateTime } from '../../domain/time';
import type { MinutelyPoint, Place } from '../../domain/types';
import { formatNumber, formatWind } from '../../domain/units';
import { sharePlace, type ShareResult } from '../places/share';
import { usePlaces } from '../places/usePlaces';
import { useSettings } from '../settings/useSettings';
import { OfflineBanner } from '../../components/OfflineBanner';
import { useOnline } from '../../pwa/useOnline';
import { DailySheet } from './DailySheet';
import { DailyList } from './DailyList';
import { DetailsSheet } from './DetailsSheet';
import { Hero } from './Hero';
import { HourlySheet } from './HourlySheet';
import { HourlyStrip } from './HourlyStrip';
import { SummaryMetricChips } from './SummaryMetricChips';
import { UncertaintySheet } from './UncertaintySheet';

const DASH = '—';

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
      <button type="button" className="btn-secondary" onClick={() => void handleShare()} disabled={sharing}>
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

function nowcastHint(points: MinutelyPoint[]): string | null {
  if (points.length === 0) return null;
  const description = describeNowcast(
    points.map((point) => ({ time: point.time, precipitation: point.precipitationMm })),
  );
  switch (description.kind) {
    case 'dry':
      return 'In den nächsten 2 Stunden kein Niederschlag erwartet.';
    case 'starts':
      return description.stopsInMinutes !== undefined
        ? `Niederschlag beginnt in ca. ${description.startsInMinutes} Min. und zieht in ca. ${description.stopsInMinutes} Min. wieder ab.`
        : `Niederschlag beginnt in ca. ${description.startsInMinutes} Min.`;
    case 'stops':
      return `Niederschlag zieht in ca. ${description.stopsInMinutes} Min. ab.`;
    case 'ongoing':
      return description.stopsInMinutes !== undefined
        ? `Niederschlag zieht in ca. ${description.stopsInMinutes} Min. ab.`
        : 'Niederschlag hält in den nächsten 2 Stunden an.';
  }
}

type SheetKind = 'daily' | 'hourly' | 'details' | 'uncertainty' | null;

export function WeatherPage() {
  const { placeId } = useParams<{ placeId: string }>();
  const { findPlace, setActivePlace, activeId } = usePlaces();
  const { settings } = useSettings();

  const place = placeId ? findPlace(placeId) : undefined;
  const forecastModel = resolveForecastModel(place?.countryCode);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const [sheet, setSheet] = useState<SheetKind>(null);

  useEffect(() => {
    if (place && activeId !== place.id) {
      setActivePlace(place.id);
    }
  }, [place, activeId, setActivePlace]);

  const safePlace = place ?? { id: '', latitude: 0, longitude: 0 };
  const query = useForecast(safePlace, { enabled: place !== undefined });
  const airQuery = useAirQuality(safePlace, { enabled: place !== undefined });
  const { data, isPending, isError, dataUpdatedAt, refetch } = query;
  const online = useOnline();

  // Beim Ortswechsel nach oben scrollen und die Ortsüberschrift fokussieren.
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

  if (!place) {
    return <Navigate to="/" replace />;
  }

  const locationParts = [place.admin1, place.country].filter(Boolean).join(', ');

  const nowHour =
    data && data.hourly.length > 0
      ? (data.hourly.find((point) => point.time >= data.current.time) ??
        data.hourly[data.hourly.length - 1])
      : undefined;

  const chips =
    data === undefined
      ? []
      : [
          {
            value:
              data.current.windSpeedKmh === null
                ? DASH
                : formatWind(data.current.windSpeedKmh, settings.wind),
            label: 'Wind',
          },
          {
            value:
              data.current.relativeHumidity === null ? DASH : `${data.current.relativeHumidity} %`,
            label: 'Luftfeuchte',
          },
          {
            value:
              nowHour?.uvIndex === null || nowHour?.uvIndex === undefined
                ? DASH
                : formatNumber(nowHour.uvIndex, {
                    maximumFractionDigits: 1,
                    minimumFractionDigits: 1,
                  }),
            label: 'UV',
          },
          {
            value:
              airQuery.data?.european_aqi === null || airQuery.data?.european_aqi === undefined
                ? DASH
                : formatNumber(airQuery.data.european_aqi, { maximumFractionDigits: 0 }),
            label: 'AQI',
          },
        ];

  return (
    <div className="weather-page">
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

      {!data && !online ? (
        <section className="card">
          <p>
            Du bist offline. Für diesen Ort sind noch keine gespeicherten Wetterdaten vorhanden.
            Sobald du wieder online bist, werden die Daten geladen.
          </p>
          <button type="button" className="btn" onClick={() => void refetch()}>
            Erneut versuchen
          </button>
        </section>
      ) : isPending && !data ? (
        <p>Wetterdaten für {place.name} werden geladen …</p>
      ) : null}

      {isError && !data && online ? (
        <section className="card">
          <p>Wetterdaten konnten nicht geladen werden.</p>
          <button type="button" className="btn" onClick={() => void refetch()}>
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

          {nowcastHint(data.minutely15) ? (
            <p className="card">{nowcastHint(data.minutely15)}</p>
          ) : null}

          <section className="card">
            <div className="card-head">
              <h2>Stundenverlauf</h2>
              <button type="button" className="btn-secondary" onClick={() => setSheet('hourly')}>
                Diagramm ›
              </button>
            </div>
            <HourlyStrip
              hours={data.hourly.slice(0, 12)}
              timezone={data.timezone}
              settings={settings}
            />
          </section>

          <section className="card">
            <div className="card-head">
              <h2>10-Tage-Vorhersage</h2>
              <button type="button" className="btn-secondary" onClick={() => setSheet('daily')}>
                Alle 10 Tage ›
              </button>
            </div>
            <DailyList
              days={data.daily.slice(0, 6)}
              hours={data.hourly}
              timezone={data.timezone}
              settings={settings}
            />
          </section>

          <SummaryMetricChips chips={chips} onOpen={() => setSheet('details')} />

          <button
            type="button"
            className="btn-secondary"
            style={{ width: '100%', marginTop: 'var(--space-3)' }}
            onClick={() => setSheet('uncertainty')}
          >
            Unsicherheit ›
          </button>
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
        </p>
      </footer>

      {data ? (
        <>
          <DailySheet
            open={sheet === 'daily'}
            onClose={() => setSheet(null)}
            place={place}
            forecast={data}
            settings={settings}
          />
          <HourlySheet
            open={sheet === 'hourly'}
            onClose={() => setSheet(null)}
            hours={data.hourly}
            timezone={data.timezone}
            settings={settings}
          />
          <DetailsSheet
            open={sheet === 'details'}
            onClose={() => setSheet(null)}
            place={place}
            current={data.current}
            hourly={data.hourly}
            daily={data.daily}
            timezone={data.timezone}
            settings={settings}
          />
          <UncertaintySheet
            open={sheet === 'uncertainty'}
            onClose={() => setSheet(null)}
            place={place}
            forecast={data}
            settings={settings}
          />
        </>
      ) : null}
    </div>
  );
}
