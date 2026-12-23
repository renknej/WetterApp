import { useState, type ReactNode } from 'react';
import type { DailyPoint, HourlyPoint } from '../../domain/types';
import type { AppSettings } from '../settings/settingsStore';
import { formatDate, getDayKey } from '../../domain/time';
import { DayDetails } from './DayDetails';
import { DailyRow } from './DailyRow';

export interface DailyListProps {
  days: DailyPoint[];
  hours: HourlyPoint[];
  timezone: string;
  settings: AppSettings;
  nowSec?: number;
  bands?: Record<string, ReactNode>;
}

function globalScale(days: DailyPoint[]): { min: number; max: number } {
  const mins = days
    .map((day) => day.temperatureMinC)
    .filter((value): value is number => value !== null && Number.isFinite(value));
  const maxs = days
    .map((day) => day.temperatureMaxC)
    .filter((value): value is number => value !== null && Number.isFinite(value));
  const min = mins.length > 0 ? Math.min(...mins) : 0;
  const max = maxs.length > 0 ? Math.max(...maxs) : min + 1;
  return max > min ? { min, max } : { min, max: min + 1 };
}

export function DailyList({ days, hours, timezone, settings, nowSec, bands }: DailyListProps) {
  const [fallbackNowSec] = useState(() => Math.floor(Date.now() / 1000));
  const effectiveNowSec = nowSec ?? fallbackNowSec;
  const [expandedIndexes, setExpandedIndexes] = useState<ReadonlySet<number>>(new Set());
  const { min, max } = globalScale(days);

  const toggle = (index: number) => {
    setExpandedIndexes((previous) => {
      const next = new Set(previous);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  return (
    <ul role="list" aria-label="10-Tage-Vorhersage">
      {days.map((day, index) => {
        const detailsId = `daily-details-${index}`;
        const expanded = expandedIndexes.has(index);
        return (
          <li key={day.time} role="listitem">
            <DailyRow
              day={day}
              index={index}
              min={min}
              max={max}
              timezone={timezone}
              settings={settings}
              nowSec={effectiveNowSec}
              expanded={expanded}
              onToggle={() => toggle(index)}
              detailsId={detailsId}
              band={bands?.[getDayKey(day.time, timezone)]}
            />
            {expanded ? (
              <div
                id={detailsId}
                role="region"
                aria-label={`Details ${formatDate(day.time, timezone)}`}
              >
                <DayDetails day={day} hours={hours} timezone={timezone} settings={settings} />
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
