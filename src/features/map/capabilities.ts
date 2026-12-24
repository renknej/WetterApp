/**
 * Parser für WMS-`GetCapabilities`-XML.
 *
 * Namespace-unabhängig über `localName`; für jedes (auch verschachteltes)
 * `Layer`-Element werden nur direkte Kind-Elemente `Name`, `Title`,
 * `Style`/`Name` und `Dimension` mit `name="time"` ausgewertet.
 * Zeitwerte werden in UTC-Epoch-Sekunden (sortiert, dedupliziert) geliefert.
 */

import { DataFormatError } from '../../api/http';

export interface WmsLayerMeta {
  name: string;
  title: string;
  styles: string[];
  /** UTC-Epoch-Sekunden, sortiert und dedupliziert. */
  times: number[];
}

const MAX_TIMES_PER_LAYER = 5000;

function localNameOf(node: Node): string {
  if (node instanceof Element) {
    return node.localName ?? node.tagName;
  }
  return '';
}

function isElement(node: Node): node is Element {
  return node.nodeType === Node.ELEMENT_NODE;
}

/** Direkte Kind-Elemente eines Elements mit dem angegebenen localName. */
function directChildren(element: Element, name: string): Element[] {
  const result: Element[] = [];
  for (const child of Array.from(element.childNodes)) {
    if (isElement(child) && localNameOf(child) === name) {
      result.push(child);
    }
  }
  return result;
}

function directChildText(element: Element, name: string): string {
  const child = directChildren(element, name)[0];
  return child?.textContent?.trim() ?? '';
}

/** Parst eine ISO-8601-Dauer (`PnDTnHnMnS`) in Sekunden; `null` bei ungültig. */
export function parseIsoDuration(value: string): number | null {
  const match =
    /^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:[.,]\d+)?)S)?)?$/.exec(
      value.trim(),
    );
  if (!match) return null;
  const [, years, months, days, hours, minutes, seconds] = match;
  if (
    years === undefined &&
    months === undefined &&
    days === undefined &&
    hours === undefined &&
    minutes === undefined &&
    seconds === undefined
  ) {
    return null;
  }
  const totalSeconds =
    (Number(years ?? 0) * 365 + Number(months ?? 0) * 30 + Number(days ?? 0)) * 86400 +
    Number(hours ?? 0) * 3600 +
    Number(minutes ?? 0) * 60 +
    Number((seconds ?? '0').replace(',', '.'));
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return null;
  return totalSeconds;
}

function parseIsoTime(value: string): number | null {
  const ms = Date.parse(value.trim());
  if (Number.isNaN(ms)) return null;
  return Math.floor(ms / 1000);
}

/** Expandiert einen einzelnen Dimension-Wert (Zeitstempel oder Bereich). */
function expandTimeValue(raw: string, out: number[]): void {
  const value = raw.trim();
  if (!value) return;

  if (!value.includes('/')) {
    const parsed = parseIsoTime(value);
    if (parsed !== null) out.push(parsed);
    return;
  }

  const parts = value.split('/').map((part) => part.trim());
  if (parts.length === 2) {
    const start = parseIsoTime(parts[0]);
    const end = parseIsoTime(parts[1]);
    if (start !== null) out.push(start);
    if (end !== null) out.push(end);
    return;
  }
  if (parts.length !== 3) return;

  const start = parseIsoTime(parts[0]);
  const end = parseIsoTime(parts[1]);
  const stepSec = parseIsoDuration(parts[2]);
  if (start === null || end === null || stepSec === null || stepSec <= 0 || start > end) {
    return;
  }
  // Sicherheitsgrenze: keine endlosen Schleifen, max. 5000 Werte je Layer.
  for (let t = start; t <= end && out.length < MAX_TIMES_PER_LAYER; t += stepSec) {
    out.push(Math.round(t));
  }
}

function expandDimensionText(text: string): number[] {
  const out: number[] = [];
  for (const token of text.split(',')) {
    if (out.length >= MAX_TIMES_PER_LAYER) break;
    expandTimeValue(token, out);
  }
  return out;
}

function hasParserError(doc: Document): boolean {
  const all = doc.getElementsByTagName('*');
  for (const element of Array.from(all)) {
    if (localNameOf(element) === 'parsererror') return true;
  }
  return false;
}

/** Parst WMS-`GetCapabilities`-XML in eine Map von Layer-Metadaten. */
export function parseWmsCapabilities(xml: string): Map<string, WmsLayerMeta> {
  if (!xml || !xml.trim()) {
    throw new DataFormatError('WMS-GetCapabilities: leeres XML');
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'text/xml');

  if (hasParserError(doc)) {
    throw new DataFormatError('WMS-GetCapabilities: ungültiges XML');
  }

  const root = doc.documentElement;
  const rootName = root ? localNameOf(root).toLowerCase() : '';
  if (rootName === 'exceptionreport') {
    throw new DataFormatError('WMS-GetCapabilities: ExceptionReport erhalten');
  }
  if (rootName !== 'capabilities' && rootName !== 'wms_capabilities') {
    throw new DataFormatError('WMS-GetCapabilities: kein Capabilities-Dokument');
  }

  const result = new Map<string, WmsLayerMeta>();
  const allElements = doc.getElementsByTagName('*');
  const layerElements: Element[] = [];
  for (const element of Array.from(allElements)) {
    if (localNameOf(element) === 'Layer') {
      layerElements.push(element);
    }
  }

  for (const layer of layerElements) {
    const name = directChildText(layer, 'Name');
    if (!name) continue;
    const title = directChildText(layer, 'Title');

    const styles: string[] = [];
    for (const style of directChildren(layer, 'Style')) {
      const styleName = directChildText(style, 'Name');
      if (styleName && !styles.includes(styleName)) styles.push(styleName);
    }

    // DWD liefert Zeitwerte teils in `<Dimension name="time">…</Dimension>`
    // (mit Text), teils in einem separaten `<Extent name="time">…</Extent>`
    // nach selbstschließendem `<Dimension …/>`. Beide Varianten auswerten.
    const times: number[] = [];
    for (const kind of ['Dimension', 'Extent'] as const) {
      for (const node of directChildren(layer, kind)) {
        if ((node.getAttribute('name') ?? '').toLowerCase() !== 'time') continue;
        times.push(...expandDimensionText(node.textContent ?? ''));
      }
    }

    const uniqueTimes = [...new Set(times)]
      .filter((value) => Number.isFinite(value))
      .sort((a, b) => a - b)
      .slice(0, MAX_TIMES_PER_LAYER);

    result.set(name, { name, title, styles, times: uniqueTimes });
  }

  return result;
}
