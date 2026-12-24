// Performance-Budget-Prüfung (§7.6) für den Build in dist/.
// Aufruf: BASE_PATH=/WetterApp/ npm run build && npm run budgets
// Optional: node scripts/check-budgets.mjs --dir <pfad-zum-dist>
// Nur Node-Standardbibliothek (zlib, fs, path).
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, resolve, dirname, basename } from 'node:path';
import { gzipSync } from 'node:zlib';

const BUDGETS = {
  initial: 204800, // 200 KB gzip
  map: 430080, // 420 KB gzip (MapLibre v6 + separater Worker + BigPictureMap)
  fonts: 61440, // 60 KB gzip
};

// --- Argumente -------------------------------------------------------------
let dir = 'dist';
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--dir') {
    if (!args[i + 1]) {
      console.error('Fehler: --dir benötigt einen Pfad.');
      process.exit(1);
    }
    dir = args[++i];
  } else {
    console.error(`Fehler: Unbekanntes Argument: ${args[i]}`);
    process.exit(1);
  }
}
const root = resolve(dir);

// --- Helfer ----------------------------------------------------------------
function fail(message) {
  console.error(`Fehler: ${message}`);
  process.exit(1);
}

function gzipSize(buffer) {
  return gzipSync(buffer, { level: 9 }).length;
}

function listFilesRecursive(absDir, predicate, acc = []) {
  if (!existsSync(absDir)) return acc;
  for (const entry of readdirSync(absDir, { withFileTypes: true })) {
    const full = join(absDir, entry.name);
    if (entry.isDirectory()) listFilesRecursive(full, predicate, acc);
    else if (predicate(entry.name)) acc.push(full);
  }
  return acc;
}

// Statische Importe/Exports: import ... from "./x.js", import "./x.js",
// export ... from "./x.js". Dynamische import("./x.js") zählt NICHT.
const STATIC_REF_RE = [
  /(?:import|export)\b[^'"\n]*?\bfrom\s*["'](\.[^"'\n]*?\.js)["']/g,
  /\bimport\s*["'](\.[^"'\n]*?\.js)["']/g,
];

function staticRefs(content) {
  const refs = new Set();
  for (const re of STATIC_REF_RE) {
    re.lastIndex = 0;
    for (const match of content.matchAll(re)) refs.add(match[1]);
  }
  return [...refs];
}

// src aus index.html (z. B. "/WetterApp/assets/index-xxx.js" oder
// "./assets/index-xxx.js") auf eine Datei unter root auflösen.
function resolveEntrySrc(src) {
  const candidates = [];
  const stripped = src.startsWith('/') ? src.slice(1) : src;
  candidates.push(join(root, stripped));
  // Unterpfad-Präfix (BASE_PATH) entfernen und erneut versuchen.
  const assetsIdx = stripped.indexOf('assets/');
  if (assetsIdx >= 0) candidates.push(join(root, stripped.slice(assetsIdx)));
  candidates.push(join(root, 'assets', basename(src)));
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return resolve(candidate);
  }
  return null;
}

// --- Initiales JS (BFS über statische Importe) -----------------------------
const indexHtmlPath = join(root, 'index.html');
if (!existsSync(indexHtmlPath)) {
  fail(
    `index.html nicht gefunden in ${root} – zuerst bauen (BASE_PATH=/WetterApp/ npm run build).`,
  );
}

const indexHtml = readFileSync(indexHtmlPath, 'utf8');
const entrySrcs = [
  ...indexHtml.matchAll(
    /<script\b[^>]*\btype\s*=\s*["']module["'][^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi,
  ),
]
  .map((m) => m[1])
  // Reihenfolge unabhängig von Attributen: auch src vor type erkennen.
  .concat(
    [
      ...indexHtml.matchAll(
        /<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*\btype\s*=\s*["']module["'][^>]*>/gi,
      ),
    ].map((m) => m[1]),
  );

const initialFiles = new Set();
const queue = [];
for (const src of [...new Set(entrySrcs)]) {
  const resolved = resolveEntrySrc(src);
  if (!resolved) fail(`Einstiegs-Skript nicht gefunden: ${src}`);
  if (!initialFiles.has(resolved)) {
    initialFiles.add(resolved);
    queue.push(resolved);
  }
}
if (initialFiles.size === 0) fail('Kein <script type="module" src="…"> in index.html gefunden.');

while (queue.length > 0) {
  const current = queue.shift();
  const content = readFileSync(current, 'utf8');
  for (const ref of staticRefs(content)) {
    const resolved = resolve(dirname(current), ref);
    if (existsSync(resolved) && statSync(resolved).isFile() && !initialFiles.has(resolved)) {
      initialFiles.add(resolved);
      queue.push(resolved);
    }
  }
}

// --- Karten-Chunk -----------------------------------------------------------
const allJsFiles = listFilesRecursive(join(root, 'assets'), (name) => name.endsWith('.js'));
const mapFiles = [];
let mapInInitial = false;
for (const file of allJsFiles) {
  const content = readFileSync(file, 'utf8');
  const isMapChunk =
    basename(file).startsWith('BigPictureMap') || content.toLowerCase().includes('maplibre');
  if (isMapChunk && initialFiles.has(resolve(file))) mapInInitial = true;
  if (isMapChunk && !initialFiles.has(resolve(file))) mapFiles.push(file);
}

// --- Messung ----------------------------------------------------------------
function measure(files) {
  let raw = 0;
  let gzip = 0;
  for (const file of files) {
    const buffer = readFileSync(file);
    raw += buffer.length;
    gzip += gzipSize(buffer);
  }
  return { files: files.length, raw, gzip };
}

const initial = measure([...initialFiles].sort());
const map = measure(mapFiles.sort());
const fontFiles = listFilesRecursive(root, (name) => name.endsWith('.woff2')).sort();
const fonts = measure(fontFiles);

// --- Ausgabe ----------------------------------------------------------------
const rows = [
  ['Initiales JS (gzip, ohne Karten-Chunk)', initial, BUDGETS.initial],
  ['Karten-Chunk (MapLibre + BigPictureMap)', map, BUDGETS.map],
  ['Fonts (*.woff2)', fonts, BUDGETS.fonts],
];

const header = ['Kategorie', 'Dateien', 'Raw-Bytes', 'Gzip-KB', 'Budget (KB)', 'Status'];
const body = rows.map(([name, m, budget]) => [
  name,
  String(m.files),
  String(m.raw),
  (m.gzip / 1024).toFixed(1),
  String(Math.round(budget / 1024)),
  m.gzip <= budget ? 'OK' : 'ÜBERSCHRITTEN',
]);
const widths = header.map((h, i) => Math.max(h.length, ...body.map((r) => r[i].length)));
const fmt = (r) =>
  r.map((c, i) => (i === 0 ? c.padEnd(widths[i]) : c.padStart(widths[i]))).join('  ');

console.log(`Performance-Budgets (§7.6) — Verzeichnis: ${root}`);
console.log(fmt(header));
console.log(widths.map((w) => '-'.repeat(w)).join('  '));
for (const row of body) console.log(fmt(row));

const failures = [];
if (mapInInitial) {
  failures.push('Karten-Chunk ist im Initial-Bundle!');
  console.error('Fehler: Karten-Chunk ist im Initial-Bundle! (MapLibre/BigPictureMap im Einstieg)');
}
for (const [name, m, budget] of rows) {
  if (m.gzip > budget) {
    failures.push(
      `${name}: ${m.gzip} Bytes gzip (Budget ${budget} Bytes) – um ${m.gzip - budget} Bytes überschritten.`,
    );
  }
}

if (failures.length > 0) {
  console.error(`\nBudget-Prüfung fehlgeschlagen (${failures.length} Fehler):`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log('\nAlle Budgets eingehalten.');
