export const NOWCAST_THRESHOLD_MM = 0.1;

export interface NowcastPoint {
  time: number;
  precipitation: number | null;
}

export type NowcastResult =
  | { kind: 'dry' }
  | { kind: 'starts'; startsInMinutes: number; stopsInMinutes?: number }
  | { kind: 'stops'; stopsInMinutes: number }
  | { kind: 'ongoing'; stopsInMinutes?: number };

function isPrecipitation(point: NowcastPoint, threshold: number): boolean {
  return point.precipitation !== null && point.precipitation >= threshold;
}

function minutesFromFirst(points: NowcastPoint[], index: number): number {
  return Math.round((points[index].time - points[0].time) / 60);
}

export function describeNowcast(
  points: NowcastPoint[],
  threshold = NOWCAST_THRESHOLD_MM,
): NowcastResult {
  if (points.length === 0) {
    return { kind: 'dry' };
  }

  if (!points.some((point) => isPrecipitation(point, threshold))) {
    return { kind: 'dry' };
  }

  if (isPrecipitation(points[0], threshold)) {
    const firstDryIndex = points.findIndex(
      (point, index) => index > 0 && !isPrecipitation(point, threshold),
    );
    if (firstDryIndex === -1) {
      return { kind: 'ongoing' };
    }
    return { kind: 'stops', stopsInMinutes: minutesFromFirst(points, firstDryIndex) };
  }

  const startIndex = points.findIndex((point) => isPrecipitation(point, threshold));
  const result: Extract<NowcastResult, { kind: 'starts' }> = {
    kind: 'starts',
    startsInMinutes: minutesFromFirst(points, startIndex),
  };
  const stopIndex = points.findIndex(
    (point, index) => index > startIndex && !isPrecipitation(point, threshold),
  );
  if (stopIndex !== -1) {
    result.stopsInMinutes = minutesFromFirst(points, stopIndex);
  }
  return result;
}
