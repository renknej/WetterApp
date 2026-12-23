import type { HourlyPoint } from '../../domain/types';
import type { AppSettings } from '../settings/settingsStore';
import { HourlyChart } from './HourlyChart';
import { HourlyStrip } from './HourlyStrip';

export interface HourlySectionProps {
  hours: HourlyPoint[];
  timezone: string;
  settings: AppSettings;
}

export function HourlySection({ hours, timezone, settings }: HourlySectionProps) {
  return (
    <section aria-labelledby="stundenverlauf">
      <h2 id="stundenverlauf">Stundenverlauf</h2>
      <HourlyChart hours={hours} timezone={timezone} settings={settings} />
      <HourlyStrip hours={hours} timezone={timezone} settings={settings} />
    </section>
  );
}
