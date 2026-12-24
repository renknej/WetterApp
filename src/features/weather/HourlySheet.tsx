import { BottomSheet } from '../../components/BottomSheet';
import type { HourlyPoint } from '../../domain/types';
import type { AppSettings } from '../settings/settingsStore';
import { HourlyChart } from './HourlyChart';

export interface HourlySheetProps {
  open: boolean;
  onClose: () => void;
  hours: HourlyPoint[];
  timezone: string;
  settings: AppSettings;
}

/** Stunden-Chart (5 Tage) mit Temperatur/Niederschlag/Wind. */
export function HourlySheet({ open, onClose, hours, timezone, settings }: HourlySheetProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title="Stundenverlauf (5 Tage)">
      <HourlyChart hours={hours} timezone={timezone} settings={settings} />
    </BottomSheet>
  );
}
