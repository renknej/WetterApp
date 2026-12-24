import { describe, expect, it } from 'vitest';
import { DataFormatError } from '../../api/http';
import { parseWmsCapabilities } from './capabilities';

const FIXTURE = `<?xml version="1.0" encoding="UTF-8"?>
<WMS_Capabilities xmlns="http://www.opengis.net/wms" version="1.1.1">
  <Capability>
    <Layer>
      <Title>Übergeordnete Ebene</Title>
      <Layer>
        <Name>dwd:Icon-eu_reg00625_fd_sl_QFF</Name>
        <Title>Wetterlage QFF – übergrosses</Title>
        <Style>
          <Name>icon-eu_reg00625_fd_sl_qff_isolines</Name>
          <Title>Isolines</Title>
        </Style>
        <Style>
          <Name>icon-eu_reg00625_fd_sl_qff_shading</Name>
          <Title>Shading</Title>
        </Style>
        <Dimension name="time" units="ISO8601">2026-12-21T06:00:00.000Z,2026-12-21T09:00:00.000Z,2026-12-21T12:00:00.000Z</Dimension>
      </Layer>
      <Layer>
        <Name>dwd:Icon_reg025_fd_sl_T2M</Name>
        <Title>Temperatur 2 m – Überall</Title>
        <Style><Name>icon_reg025_fd_sl_t2m_wmc_isoarea</Name></Style>
        <Dimension name="time">2026-12-21T06:00:00.000Z/2026-12-21T12:00:00.000Z/PT1H</Dimension>
      </Layer>
    </Layer>
    <Layer>
      <Name>dwd:Niederschlagsradar</Name>
      <Title>Niederschlagsradar</Title>
      <Style><Name>niederschlagsradar</Name></Style>
      <Dimension name="time">2026-12-21T06:00:00.000Z/2026-12-21T06:30:00.000Z/PT5M</Dimension>
    </Layer>
    <Layer>
      <Name>dwd:Warnungen_Gemeinden_vereinigt</Name>
      <Title>Warnungen</Title>
      <Style><Name>Warnungen_Landkreise</Name></Style>
    </Layer>
    <Layer>
      <Name>dwd:OhneZeit</Name>
      <Title>Layer ohne Zeit</Title>
      <Dimension name="elevation">0</Dimension>
    </Layer>
  </Capability>
</WMS_Capabilities>`;

describe('parseWmsCapabilities', () => {
  it('parst verschachtelte Layer und bewahrt Schlüssel und Umlaute', () => {
    const result = parseWmsCapabilities(FIXTURE);
    expect(result.get('dwd:Icon-eu_reg00625_fd_sl_QFF')?.title).toBe(
      'Wetterlage QFF – übergrosses',
    );
    expect(result.get('dwd:Icon-eu_reg00625_fd_sl_QFF')?.styles).toEqual([
      'icon-eu_reg00625_fd_sl_qff_isolines',
      'icon-eu_reg00625_fd_sl_qff_shading',
    ]);
    expect(result.get('dwd:Icon_reg025_fd_sl_T2M')?.title).toBe('Temperatur 2 m – Überall');
    expect(result.get('dwd:Icon-eu_reg00625_fd_sl_QFF')).toBeDefined();
  });

  it('expandiert Komma-Listen zu sortierten Epoch-Sekunden', () => {
    const result = parseWmsCapabilities(FIXTURE);
    expect(result.get('dwd:Icon-eu_reg00625_fd_sl_QFF')?.times).toEqual([
      Date.parse('2026-12-21T06:00:00.000Z') / 1000,
      Date.parse('2026-12-21T09:00:00.000Z') / 1000,
      Date.parse('2026-12-21T12:00:00.000Z') / 1000,
    ]);
  });

  it('expandiert PT1H-Bereiche inklusive Start und Ende', () => {
    const result = parseWmsCapabilities(FIXTURE);
    const times = result.get('dwd:Icon_reg025_fd_sl_T2M')?.times ?? [];
    expect(times).toHaveLength(7);
    expect(times[0]).toBe(Date.parse('2026-12-21T06:00:00.000Z') / 1000);
    expect(times[6]).toBe(Date.parse('2026-12-21T12:00:00.000Z') / 1000);
  });

  it('expandiert PT5M-Bereiche exakt', () => {
    const result = parseWmsCapabilities(FIXTURE);
    const times = result.get('dwd:Niederschlagsradar')?.times ?? [];
    expect(times).toHaveLength(7);
    expect(times).toEqual(
      Array.from({ length: 7 }, (_, i) => Date.parse('2026-12-21T06:00:00.000Z') / 1000 + i * 300),
    );
  });

  it('expandiert PT3H- und PT6H-Bereiche sowie Tage', () => {
    const xml = `<?xml version="1.0"?><WMS_Capabilities><Capability>
      <Layer><Name>dwd:PT3H</Name><Title>a</Title>
        <Dimension name="TIME">2026-12-21T00:00:00Z/2026-12-21T06:00:00Z/PT3H</Dimension></Layer>
      <Layer><Name>dwd:PT6H</Name><Title>b</Title>
        <Dimension name="time">2026-12-21T00:00:00Z/2026-12-22T00:00:00Z/PT6H</Dimension></Layer>
      <Layer><Name>dwd:P1D</Name><Title>c</Title>
        <Dimension name="time">2026-12-21T00:00:00Z/2026-12-23T00:00:00Z/P1D</Dimension></Layer>
    </Capability></WMS_Capabilities>`;
    const result = parseWmsCapabilities(xml);
    expect(result.get('dwd:PT3H')?.times).toHaveLength(3);
    expect(result.get('dwd:PT6H')?.times).toHaveLength(5);
    expect(result.get('dwd:P1D')?.times).toHaveLength(3);
  });

  it('liefert times [] für Layer ohne time-Dimension', () => {
    const result = parseWmsCapabilities(FIXTURE);
    expect(result.get('dwd:Warnungen_Gemeinden_vereinigt')?.times).toEqual([]);
    expect(result.get('dwd:OhneZeit')?.times).toEqual([]);
  });

  it('dedupliziert und sortiert Zeiten', () => {
    const xml = `<?xml version="1.0"?><WMS_Capabilities><Capability>
      <Layer><Name>dwd:X</Name><Title>t</Title>
        <Dimension name="time">2026-12-21T12:00:00Z,2026-12-21T06:00:00Z,2026-12-21T12:00:00Z</Dimension>
      </Layer></Capability></WMS_Capabilities>`;
    expect(parseWmsCapabilities(xml).get('dwd:X')?.times).toEqual([
      Date.parse('2026-12-21T06:00:00Z') / 1000,
      Date.parse('2026-12-21T12:00:00Z') / 1000,
    ]);
  });

  it('liest Zeitwerte auch aus Extent (DWD-Live-Format mit selbstschließendem Dimension)', () => {
    const xml = `<?xml version="1.0"?><WMS_Capabilities version="1.1.1"><Capability>
      <Layer><Name>Icon-eu_reg00625_fd_sl_QFF</Name><Title>QFF</Title>
        <Dimension name="time" units="ISO8601"/>
        <Extent name="time" default="current" nearestValue="0">2026-12-23T00:00:00.000Z/2026-12-23T05:00:00.000Z/PT1H</Extent>
        <Style><Name>icon-eu_reg00625_fd_sl_qff_isolines</Name></Style>
      </Layer></Capability></WMS_Capabilities>`;
    const result = parseWmsCapabilities(xml);
    const meta = result.get('Icon-eu_reg00625_fd_sl_QFF');
    expect(meta?.title).toBe('QFF');
    expect(meta?.styles).toEqual(['icon-eu_reg00625_fd_sl_qff_isolines']);
    expect(meta?.times).toHaveLength(6);
    expect(meta?.times[0]).toBe(Date.UTC(2026, 11, 23, 0, 0, 0) / 1000);
    expect(meta?.times[5]).toBe(Date.UTC(2026, 11, 23, 5, 0, 0) / 1000);
  });

  it('wirft DataFormatError bei ExceptionReport und ungültigem XML', () => {
    expect(() =>
      parseWmsCapabilities(
        '<ExceptionReport><Exception exceptionText="kaputt"/></ExceptionReport>',
      ),
    ).toThrow(DataFormatError);
    expect(() => parseWmsCapabilities('<WMS_Capabilities><Capability>')).toThrow(DataFormatError);
    expect(() => parseWmsCapabilities('kein xml')).toThrow(DataFormatError);
  });
});
