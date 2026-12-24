import { describe, expect, it } from 'vitest';
import {
  ensembleResponseSchema,
  forecastResponseSchema,
  geocodingResponseSchema,
  rainViewerMapsSchema,
} from './schemas';
import {
  ensembleFixture,
  forecastFixture,
  geocodingFixture,
  rainViewerMapsFixture,
} from '../test/fixtures';

describe('Schemas', () => {
  it('akzeptiert gültige Fixtures und zusätzliche Felder', () => {
    const parsed = forecastResponseSchema.parse({
      ...forecastFixture,
      generationtime_ms: 1,
      unknown_field: 'wird behalten',
    });
    expect(parsed.current.temperature_2m).toBe(4.2);
    expect(ensembleResponseSchema.parse(ensembleFixture).hourly.time).toHaveLength(3);
    expect(geocodingResponseSchema.parse(geocodingFixture).results).toHaveLength(2);
  });

  it('lehnt fehlende Pflichtfelder ab', () => {
    const { current, ...withoutCurrent } = forecastFixture;
    void current;
    expect(() => forecastResponseSchema.parse(withoutCurrent)).toThrow();
    expect(() => forecastResponseSchema.parse({ ...forecastFixture, timezone: 42 })).toThrow();
    const { hourly, ...withoutHourly } = ensembleFixture;
    void hourly;
    expect(() => ensembleResponseSchema.parse(withoutHourly)).toThrow();
    expect(() =>
      geocodingResponseSchema.parse({ results: [{ name: 'Ohne Koordinaten' }] }),
    ).toThrow();
  });

  it('erlaubt fehlendes results beim Geocoding', () => {
    expect(geocodingResponseSchema.parse({}).results).toBeUndefined();
  });

  it('parst RainViewer-Metadaten mit Past- und Nowcast-Frames', () => {
    const parsed = rainViewerMapsSchema.parse(rainViewerMapsFixture);
    expect(parsed.host).toBe('https://tilecache.rainviewer.com');
    expect(parsed.radar.past).toHaveLength(3);
    expect(parsed.radar.nowcast).toEqual([]);
  });

  it('füllt fehlende RainViewer-Frame-Listen mit leerem Array', () => {
    const parsed = rainViewerMapsSchema.parse({ host: 'https://example.com', radar: {} });
    expect(parsed.radar.past).toEqual([]);
    expect(parsed.radar.nowcast).toEqual([]);
  });

  it('lehnt RainViewer-Antworten ohne host ab', () => {
    expect(() => rainViewerMapsSchema.parse({ radar: {} })).toThrow();
  });
});
