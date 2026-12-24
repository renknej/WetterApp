import { BottomSheet } from '../../components/BottomSheet';
import type { CurrentWeather, DailyPoint, HourlyPoint, Place } from '../../domain/types';
import type { AppSettings } from '../settings/settingsStore';
import { AirQualitySection } from './AirQualitySection';
import { DetailsGrid } from './DetailsGrid';

export interface DetailsSheetProps {
  open: boolean;
  onClose: () => void;
  place: Pick<Place, 'id' | 'latitude' | 'longitude'>;
  current: CurrentWeather;
  hourly: HourlyPoint[];
  daily: DailyPoint[];
  timezone: string;
  settings: AppSettings;
}

/** Details: erweiterte Messwerte, Luftqualität und Pollen. */
export function DetailsSheet({
  open,
  onClose,
  place,
  current,
  hourly,
  daily,
  timezone,
  settings,
}: DetailsSheetProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title="Details">
      <DetailsGrid
        current={current}
        hourly={hourly}
        daily={daily}
        timezone={timezone}
        settings={settings}
      />
      <AirQualitySection place={place} settings={settings} />
    </BottomSheet>
  );
}
