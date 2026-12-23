export interface HourlyPressurePoint {
  time: number;
  pressure_msl: number | null;
}

export interface PressureTrend {
  delta: number | null;
  label: 'steigend' | 'fallend' | 'stabil' | 'unbekannt';
}

const THREE_HOURS_SECONDS = 3 * 3600;
const TOLERANCE_SECONDS = 45 * 60;
const PRESSURE_THRESHOLD_HPA = 0.3;

export function pressureTrend(
  hourlyPressure: HourlyPressurePoint[],
  currentPressure: number,
  currentTime: number,
): PressureTrend {
  const targetTime = currentTime - THREE_HOURS_SECONDS;

  let bestPressure: number | null = null;
  let bestDiff = Infinity;
  for (const point of hourlyPressure) {
    if (point.pressure_msl === null) {
      continue;
    }
    const diff = Math.abs(point.time - targetTime);
    if (diff <= TOLERANCE_SECONDS && diff < bestDiff) {
      bestPressure = point.pressure_msl;
      bestDiff = diff;
    }
  }

  if (bestPressure === null) {
    return { delta: null, label: 'unbekannt' };
  }

  const delta = currentPressure - bestPressure;
  if (delta > PRESSURE_THRESHOLD_HPA) {
    return { delta, label: 'steigend' };
  }
  if (delta < -PRESSURE_THRESHOLD_HPA) {
    return { delta, label: 'fallend' };
  }
  return { delta, label: 'stabil' };
}

export type UvCategory = 'niedrig' | 'mäßig' | 'hoch' | 'sehr hoch' | 'extrem';

export function uvCategory(index: number): UvCategory {
  if (index >= 11) {
    return 'extrem';
  }
  if (index >= 8) {
    return 'sehr hoch';
  }
  if (index >= 6) {
    return 'hoch';
  }
  if (index >= 3) {
    return 'mäßig';
  }
  return 'niedrig';
}
