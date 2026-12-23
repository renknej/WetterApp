import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { clearCache } from '../../api/cache';
import { version as appVersion } from '../../../package.json';
import { InstallHint } from './InstallHint';
import { useSettings } from './useSettings';
import { useTheme } from './useTheme';

interface RadioOption<T extends string> {
  value: T;
  label: string;
}

function RadioGroup<T extends string>({
  name,
  ariaLabel,
  value,
  options,
  onChange,
}: {
  name: string;
  ariaLabel: string;
  value: T;
  options: readonly RadioOption<T>[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={ariaLabel}>
      {options.map((option) => (
        <label key={option.value}>
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}

export function SettingsPage() {
  const { settings, updateSettings } = useSettings();
  const queryClient = useQueryClient();
  // Theme sofort anwenden, auch wenn die Seite ohne App-Shell gerendert wird.
  useTheme();
  const [cacheStatus, setCacheStatus] = useState('');

  const handleClearCache = async () => {
    try {
      await clearCache();
      queryClient.clear();
      setCacheStatus('Cache geleert.');
    } catch {
      setCacheStatus('Cache konnte nicht geleert werden.');
    }
  };

  return (
    <div>
      <h1>Einstellungen</h1>

      <section aria-labelledby="einheiten">
        <h2 id="einheiten">Einheiten</h2>
        <p>
          <label>Temperatur</label>
          <RadioGroup
            name="temperature"
            ariaLabel="Temperatur"
            value={settings.temperature}
            options={[
              { value: 'c', label: '°C' },
              { value: 'f', label: '°F' },
            ]}
            onChange={(temperature) => updateSettings({ temperature })}
          />
        </p>
        <p>
          <label>Wind</label>
          <RadioGroup
            name="wind"
            ariaLabel="Windgeschwindigkeit"
            value={settings.wind}
            options={[
              { value: 'kmh', label: 'km/h' },
              { value: 'ms', label: 'm/s' },
              { value: 'mph', label: 'mph' },
            ]}
            onChange={(wind) => updateSettings({ wind })}
          />
        </p>
        <p>
          <label>Niederschlag</label>
          <RadioGroup
            name="precipitation"
            ariaLabel="Niederschlag"
            value={settings.precipitation}
            options={[
              { value: 'mm', label: 'mm' },
              { value: 'in', label: 'in' },
            ]}
            onChange={(precipitation) => updateSettings({ precipitation })}
          />
        </p>
        <p>
          <label>
            <input
              type="checkbox"
              checked={settings.hour12}
              onChange={(event) => updateSettings({ hour12: event.target.checked })}
            />
            12-Stunden-Uhr
          </label>
          <br />
          <small>Zeiten im 12-Stunden-Format mit AM/PM anzeigen (statt 24-Stunden-Uhr).</small>
        </p>
      </section>

      <section aria-labelledby="darstellung">
        <h2 id="darstellung">Darstellung</h2>
        <RadioGroup
          name="theme"
          ariaLabel="Design"
          value={settings.theme}
          options={[
            { value: 'system', label: 'System' },
            { value: 'light', label: 'Hell' },
            { value: 'dark', label: 'Dunkel' },
          ]}
          onChange={(theme) => updateSettings({ theme })}
        />
      </section>

      <section aria-labelledby="daten-cache">
        <h2 id="daten-cache">Daten &amp; Cache</h2>
        <p>
          Leert den lokal zwischengespeicherten Wetterdaten-Cache. Gespeicherte Orte bleiben
          erhalten.
        </p>
        <button type="button" onClick={() => void handleClearCache()}>
          Cache leeren
        </button>
        {cacheStatus && (
          <p role="status" aria-live="polite">
            {cacheStatus}
          </p>
        )}
      </section>

      <InstallHint />

      <section aria-labelledby="ueber">
        <h2 id="ueber">Über</h2>
        <p>Version {appVersion}</p>
        <ul>
          <li>
            <a href="#/info/quellen">Quellen &amp; Datenschutz</a>
          </li>
          <li>
            <a href="#/info/unsicherheit">Unsicherheit erklärt</a>
          </li>
        </ul>
      </section>
    </div>
  );
}

export default SettingsPage;
