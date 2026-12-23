#!/usr/bin/env bash
# =============================================================================
# pi-build.sh — WetterApp schrittweise mit pi und einem lokalen LLM bauen
# =============================================================================
#
# Was das Skript macht
#   Es liest PLAN.md und führt die Umsetzung als Kette kleiner, voneinander
#   unabhängiger `pi -p`-Läufe aus (M0 bis M6). Jeder Lauf bekommt:
#     - genau einen eng umrissenen Auftrag,
#     - nur die passenden PLAN.md-Abschnitte (nicht die ganze Datei),
#     - ein kurzes Protokoll der letzten erledigten Schritte,
#     - feste Arbeitsregeln, die große Tool-Ausgaben verbieten.
#   Jeder Lauf ist eine frische Sitzung (`--no-session`) und damit bei ~65k
#   Kontextfenster sicher: Der Prompt bleibt unter 40 KB (~10–13k Tokens),
#   der Rest des Fensters steht für Tool-Aufrufe und Antworten zur Verfügung.
#   Nach jedem Lauf prüft das Skript das Ergebnis (Dateien, Tests, Build).
#   Schlägt etwas fehl, folgt ein neuer Lauf mit der Fehlermeldung als Hinweis.
#
# Benutzung
#   ./pi-build.sh                 alle offenen Schritte der Reihe nach ausführen
#   ./pi-build.sh --list          Schritte und Status anzeigen
#   ./pi-build.sh --dry-run       Prompts erzeugen, aber pi nicht starten
#   ./pi-build.sh --prompt m1-01  Prompt eines Schritts auf stdout zeigen
#   ./pi-build.sh --only m1-04    genau einen Schritt ausführen
#   ./pi-build.sh --from m2-01    ab einem Schritt weiterarbeiten
#   ./pi-build.sh --force         erledigte Schritte erneut ausführen
#   ./pi-build.sh --reset         Fortschritt unter .pi-build/ löschen
#   ./pi-build.sh --help          Hilfe
#
# Umgebung
#   PI_MODEL          Modell, z. B. "llama-cpp/qwen4-local"; "default" nutzt
#                     das in pi konfigurierte Standardmodell. Ohne Angabe wird
#                     das erste llama-cpp-Modell mit 65,5K Kontext gewählt.
#   PI_THINKING       optional: off | low | medium | high (an pi weitergegeben)
#   PI_BIN            Pfad zu pi (Standard: pi)
#   PI_SERVER_URL     Health-Check des lokalen llama.cpp-Servers; Standard
#                     http://127.0.0.1:8080/v1/models. Leer setzen = überspringen.
#   PI_MAX_ATTEMPTS   Versuche pro Schritt (Standard: 2)
#   PI_RUN_TIMEOUT    Zeitlimit pro pi-Lauf in Sekunden (Standard: 3600)
#   PI_MAX_PROMPT_BYTES  Obergrenze für einen Prompt (Standard: 40000)
#   PI_BUILD_DIR      Arbeitsordner des Skripts (Standard: .pi-build)
#
# Voraussetzungen
#   - lokaler llama.cpp-Server mit geladenem Modell (Kontext 65k empfohlen)
#   - `pi` im PATH, Node.js + npm
#   - PLAN.md liegt neben diesem Skript
#
# Hinweise
#   - Das Skript committet nichts. Nach jedem erledigten Schritt kann man
#     selbst committen (empfohlen: ein Commit pro Schritt).
#   - Logs, Prompts und Kurzberichte landen in .pi-build/ (nicht im Git).
# =============================================================================

set -euo pipefail

# -----------------------------------------------------------------------------
# Pfade und Voreinstellungen
# -----------------------------------------------------------------------------
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

PI_BIN="${PI_BIN:-pi}"
PLAN_FILE="${PLAN_FILE:-$ROOT/PLAN.md}"
BUILD_DIR="${PI_BUILD_DIR:-$ROOT/.pi-build}"
PROMPTS_DIR="$BUILD_DIR/prompts"
LOGS_DIR="$BUILD_DIR/logs"
STATE_DIR="$BUILD_DIR/state"

PI_MODEL="${PI_MODEL:-}"
PI_THINKING="${PI_THINKING:-}"
PI_SERVER_URL="${PI_SERVER_URL-http://127.0.0.1:8080/v1/models}"
MAX_ATTEMPTS="${PI_MAX_ATTEMPTS:-2}"
PI_RUN_TIMEOUT="${PI_RUN_TIMEOUT:-3600}"
MAX_PROMPT_BYTES="${PI_MAX_PROMPT_BYTES:-40000}"
MODEL_LABEL="(wird ermittelt)"

# CLI-Zustand
SHOW_HELP=0
LIST_ONLY=0
DRY_RUN=0
FORCE=0
RESET=0
ASSUME_YES=0
FROM_STEP=""
ONLY_STEP=""
PROMPT_STEP=""
CLI_MODEL=""
CLI_ATTEMPTS=""

MODEL_ARGS=()
MATCH_INDEX=0

# Schritte (Index 1..STEP_COUNT; Index 0 bleibt leer, damit Bash 3.2 sicher ist)
STEP_COUNT=0
STEP_IDS=()
STEP_MS=()
STEP_REFS=()
STEP_TITLES=()
STEP_GOALS=()

# -----------------------------------------------------------------------------
# Kleine Helfer
# -----------------------------------------------------------------------------
say()  { printf '%s\n' "$*"; }
die()  { printf 'FEHLER: %s\n' "$*" >&2; exit 1; }

print_help() {
  cat <<'HELP'
pi-build.sh — WetterApp mit pi und lokalem LLM (Richtwert 65k Kontext) bauen

AUFRUF
  ./pi-build.sh                  alle offenen Schritte ausführen (resumierbar)
  ./pi-build.sh --list           Schritte, Meilensteine und Status anzeigen
  ./pi-build.sh --dry-run        Prompts erzeugen, pi aber nicht starten
  ./pi-build.sh --prompt <id>    gerenderten Prompt eines Schritts ausgeben
  ./pi-build.sh --only <id>      nur diesen Schritt ausführen
  ./pi-build.sh --from <id>      ab diesem Schritt ausführen
  ./pi-build.sh --force          erledigte Schritte im gewählten Bereich wiederholen
  ./pi-build.sh --reset          gespeicherten Fortschritt (.pi-build/) löschen
  ./pi-build.sh --model <name>   pi-Modell überschreiben (z. B. llama-cpp/qwen4-local)
  ./pi-build.sh --attempts <n>   Versuche pro Schritt (Standard: 2)
  ./pi-build.sh --yes            Rückfragen überspringen (für --reset)
  ./pi-build.sh --help           diese Hilfe

ABLAUF
  1. Voraussetzungen prüfen (PLAN.md, pi, Node, lokaler Server).
  2. Für jeden offenen Schritt einen isolierten Lauf `pi -p --no-session` starten.
     Der Prompt enthält nur Auftrag, passende Plan-Abschnitte, letzte
     Kurzberichte und ggf. den Fehler des vorherigen Versuchs.
  3. Danach die schritt eigenen Prüfungen ausführen (Dateien, Vitest, Typecheck,
     Lint, Build). Bei Fehlern: neuer Versuch mit Fehlerauszug (max. 2).
  4. Erfolgreiche Schritte werden unter .pi-build/state/<id>.done vermerkt.
     Ein erneuter Aufruf setzt automatisch am nächsten offenen Schritt fort.

UMGEBUNG
  PI_MODEL           pi-Modell; "default" = pi-Standard; leer = erstes
                     llama-cpp-Modell mit 65.5K Kontext aus `pi --list-models`
  PI_THINKING        optional: off | low | medium | high
  PI_SERVER_URL      Health-Check (Standard http://127.0.0.1:8080/v1/models);
                     leer setzen überspringt den Check
  PI_MAX_ATTEMPTS    Standard 2
  PI_RUN_TIMEOUT     Sekunden pro pi-Lauf (Standard 3600; leer = kein Limit)
  PI_MAX_PROMPT_BYTES Standard 40000 (Kontextschutz)
  PI_BUILD_DIR       Standard .pi-build im Projektordner

DATEIEN
  .pi-build/prompts/   erzeugte Prompts je Schritt und Versuch
  .pi-build/logs/      stdout/stderr der pi-Läufe und Prüfprotokolle
  .pi-build/state/     .done-Marker und Kurzberichte der Schritte
HELP
}

# Plan-Abschnitt per Referenz ausgeben.
#   "7" oder "11"   -> ganzer Abschnitt "## 7. ..." inkl. Unterabschnitte
#   "7.2"           -> nur "### 7.2 ..."
#   "M0"            -> Meilenstein "### M0 — ..."
extract_plan() {
  local ref="$1"
  awk -v ref="$ref" '
    BEGIN { printing = 0; level = 0 }
    {
      line = $0
      if (!printing) {
        if (ref ~ /^[0-9]+$/) {
          if (line ~ ("^## " ref "\\.")) { printing = 1; level = 2 }
        } else if (ref ~ /^[0-9]+\.[0-9]+$/) {
          if (line ~ ("^### " ref " ")) { printing = 1; level = 3 }
        } else if (ref ~ /^M[0-9]+$/) {
          if (line ~ ("^### " ref " ")) { printing = 1; level = 3 }
        }
        if (printing) print line
        next
      }
      if (level == 2 && line ~ /^## /) exit
      if (level == 3 && line ~ /^###? /) exit
      print line
    }
  ' "$PLAN_FILE"
}

add_step() {
  STEP_COUNT=$((STEP_COUNT + 1))
  STEP_IDS[$STEP_COUNT]="$1"
  STEP_MS[$STEP_COUNT]="$2"
  STEP_REFS[$STEP_COUNT]="$3"
  STEP_TITLES[$STEP_COUNT]="$4"
  STEP_GOALS[$STEP_COUNT]="$5"
}

resolve_step() {
  local wanted="$1" i=1
  while [ "$i" -le "$STEP_COUNT" ]; do
    if [ "${STEP_IDS[$i]}" = "$wanted" ]; then
      MATCH_INDEX="$i"
      return 0
    fi
    i=$((i + 1))
  done
  return 1
}

step_is_done() {
  [ -f "$STATE_DIR/$1.done" ]
}

# -----------------------------------------------------------------------------
# Prompt-Bau: jeder Lauf sieht nur seinen Auftrag, passende Plan-Teile und
# wenige Zeilen Übergabe. Das hält den Kontext klein und reproduzierbar.
# -----------------------------------------------------------------------------
build_prompt() {
  local idx="$1" id="$2" attempt="$3" fail_file="${4:-}"
  local refs="${STEP_REFS[$idx]}" ref i j first prev
  local summary_path

  printf '# Arbeitsschritt %s — %s\n\n' "$id" "${STEP_TITLES[$idx]}"
  printf 'Projekt: Wetter-PWA (Vite + React + TypeScript), Arbeitstitel "Wetter".\n'
  printf 'Fortschritt: Schritt %s von %s · Versuch %s von %s · Modell: %s\n' \
    "$idx" "$STEP_COUNT" "$attempt" "$MAX_ATTEMPTS" "$MODEL_LABEL"
  printf 'Arbeitsverzeichnis: aktueller Projektordner. Antworte auf Deutsch.\n\n'

  printf '## Auftrag\n%s\n\n' "${STEP_GOALS[$idx]}"

  printf '## Relevanter Auszug aus PLAN.md\n'
  printf '(Nur dieser Auszug ist nötig. Lies PLAN.md nicht selbst und gib ihn nicht aus.)\n\n'
  for ref in $refs; do
    extract_plan "$ref"
    printf '\n'
  done

  # Kurzberichte der vorherigen (maximal 5) Schritte, sofern vorhanden
  first=$((idx - 5)); [ "$first" -lt 1 ] && first=1
  prev=""
  i="$first"
  while [ "$i" -lt "$idx" ]; do
    summary_path="$STATE_DIR/${STEP_IDS[$i]}.summary.md"
    if [ -s "$summary_path" ]; then
      prev="yes"
    fi
    i=$((i + 1))
  done
  if [ -n "$prev" ]; then
    printf '## Kurzberichte vorheriger Schritte\n\n'
    i="$first"
    while [ "$i" -lt "$idx" ]; do
      summary_path="$STATE_DIR/${STEP_IDS[$i]}.summary.md"
      if [ -s "$summary_path" ]; then
        printf '### %s — %s\n' "${STEP_IDS[$i]}" "${STEP_TITLES[$i]}"
        tail -n 20 "$summary_path"
        printf '\n'
      fi
      i=$((i + 1))
    done
  fi

  if [ -n "$fail_file" ] && [ -s "$fail_file" ]; then
    printf '## Der letzte Versuch ist fehlgeschlagen\n'
    printf 'Behebe gezielt die folgenden Fehler. Wiederhole nicht unnötig, was schon funktioniert.\n\n'
    printf '```text\n'
    tail -n 50 "$fail_file"
    printf '\n```\n\n'
  fi

  cat <<'RULES'
## Arbeitsregeln (verbindlich)

- Arbeite nur im aktuellen Projektordner und nur an dem, was der Auftrag verlangt.
  Keine zusätzlichen Features, keine großen Umbauten, keine Dependency-Experimente.
- Lies PLAN.md nicht (die nötigen Auszüge stehen oben). Öffne nur Dateien, die du
  für den Auftrag wirklich brauchst.
- Halte Tool-Ausgaben klein: keine vollständigen großen Dateien oder Bundles ausgeben,
  keine `cat`-Ausgabe ganzer Dateien, keine `node_modules` durchsuchen, keine
  Endlos-Logs. Nutze gezielte Befehle und kürze Ausgaben (z. B. `head`, `tail`, `grep`).
- Führe nur die nötigen Befehle aus. `npm install` nur, wenn der Auftrag es verlangt
  oder eine Abhängigkeit fehlt; vorhandene `node_modules` nicht neu installieren.
- Öffentliche Schnittstellen (Dateipfade, exportierte Namen, Typen), die im Auftrag
  oder in vorhandenen Dateien festgelegt sind, exakt einhalten, damit spätere Schritte
  darauf aufbauen können. Vorhandene Schnittstellen nicht raten: Lies die betroffenen
  Dateien/Deklarationen kurz (gezielt, nicht komplett ausgeben) und baue darauf auf.
- Prüfe deine Arbeit selbst mit den passenden Befehlen (Typecheck, Tests, Lint, Build)
  und behebe Fehler, bevor du fertig bist. Erfinde nichts: Wenn etwas nicht geht,
  beschreibe es knapp unter "Offen".
- Keine Geheimnisse, API-Keys oder Tracker einbauen. Keine Buntfarben (Design ist
  monochrom: Papier, Tinte, neutrale Grautöne).

## Abschlussnachricht (letzte Antwort, kurz, höchstens 120 Wörter)

- Geändert: ...
- Geprüft: ...
- Offen: ... (oder "keine")
RULES
}

prompt_size_bytes() {
  wc -c < "$1" | tr -d ' '
}

# -----------------------------------------------------------------------------
# Prüf-Helfer (werden in run_checks verwendet)
# -----------------------------------------------------------------------------
need_file_any() {
  local f miss=0
  for f in "$@"; do
    if [ ! -e "$f" ]; then echo "FEHLT: $f"; miss=1; fi
  done
  return "$miss"
}

need_files() {
  local f miss=0
  for f in "$@"; do
    if [ ! -s "$f" ]; then echo "FEHLT oder leer: $f"; miss=1; fi
  done
  return "$miss"
}

need_grep() {
  local pattern="$1" file="$2"
  if [ ! -f "$file" ]; then echo "FEHLT: $file"; return 1; fi
  if grep -qiE -- "$pattern" "$file"; then
    return 0
  fi
  echo "MUSTER FEHLT: /$pattern/ in $file"
  return 1
}

need_png() {
  local f="$1" magic
  if [ ! -s "$f" ]; then echo "FEHLT oder leer: $f"; return 1; fi
  magic="$(od -An -tx1 -N4 "$f" | tr -d ' \n')"
  if [ "$magic" != "89504e47" ]; then
    echo "KEIN PNG: $f (Signatur: $magic)"
    return 1
  fi
  return 0
}

run_script() {
  local name="$1"
  shift
  if [ ! -f package.json ]; then echo "FEHLT: package.json"; return 1; fi
  if ! node -e 'const p=require("./package.json"); process.exit(p.scripts && p.scripts[process.argv[1]] ? 0 : 1)' "$name"; then
    echo "npm-Skript fehlt: $name"
    return 1
  fi
  if [ "$#" -gt 0 ]; then
    npm run --silent "$name" -- "$@"
  else
    npm run --silent "$name"
  fi
}

run_vitest() {
  if [ ! -x node_modules/.bin/vitest ]; then
    echo "FEHLT: node_modules/.bin/vitest"
    return 1
  fi
  node_modules/.bin/vitest run "$@"
}

# -----------------------------------------------------------------------------
# Voraussetzungen und Modell
# -----------------------------------------------------------------------------
preflight() {
  [ -f "$PLAN_FILE" ] || die "PLAN.md nicht gefunden: $PLAN_FILE"
  command -v "$PI_BIN" >/dev/null 2>&1 || die "pi nicht gefunden (PI_BIN=$PI_BIN)"
  command -v node >/dev/null 2>&1 || die "node nicht gefunden"
  command -v npm >/dev/null 2>&1 || die "npm nicht gefunden"
  if [ -n "$MAX_ATTEMPTS" ] && ! [ "$MAX_ATTEMPTS" -ge 1 ] 2>/dev/null; then
    die "PI_MAX_ATTEMPTS muss eine Zahl >= 1 sein"
  fi
  if [ -n "$MAX_PROMPT_BYTES" ] && ! [ "$MAX_PROMPT_BYTES" -ge 5000 ] 2>/dev/null; then
    die "PI_MAX_PROMPT_BYTES muss eine Zahl >= 5000 sein"
  fi
}

check_server() {
  if [ -n "$PI_SERVER_URL" ]; then
    if command -v curl >/dev/null 2>&1; then
      if ! curl -fsS --max-time 3 "$PI_SERVER_URL" >/dev/null 2>&1; then
        say "FEHLER: Kein lokaler Modellserver unter $PI_SERVER_URL erreichbar."
        say "        Starte zuerst deinen llama.cpp-Server mit geladenem Modell"
        say "        (Kontextfenster 65k) oder setze PI_SERVER_URL='' zum Überspringen."
        exit 1
      fi
    else
      say "Hinweis: curl nicht gefunden – Modellserver-Prüfung wird übersprungen."
    fi
  fi
}

resolve_model() {
  local detected=""
  if [ -n "$CLI_MODEL" ]; then PI_MODEL="$CLI_MODEL"; fi
  if [ -n "$PI_MODEL" ]; then
    if [ "$PI_MODEL" = "default" ]; then
      MODEL_ARGS=()
      MODEL_LABEL="(pi-Standardmodell)"
    else
      MODEL_ARGS=(--model "$PI_MODEL")
      MODEL_LABEL="$PI_MODEL"
    fi
    return 0
  fi
  # Erstes llama-cpp-Modell mit 65.5K-Kontext wählen, sonst pi-Standard.
  detected="$("$PI_BIN" --list-models 2>/dev/null | awk '$1 == "llama-cpp" && $3 == "65.5K" { print $1 "/" $2; exit }' || true)"
  if [ -n "$detected" ]; then
    PI_MODEL="$detected"
    MODEL_ARGS=(--model "$PI_MODEL")
    MODEL_LABEL="$PI_MODEL"
  else
    MODEL_ARGS=()
    MODEL_LABEL="(pi-Standardmodell)"
  fi
}

# -----------------------------------------------------------------------------
# pi-Aufruf
# -----------------------------------------------------------------------------
run_pi() {
  local prompt_file="$1" out_file="$2" err_file="$3"
  local args=()
  local a
  args+=(-p --no-session --no-extensions --no-skills --no-prompt-templates --no-themes --no-context-files --no-mcp --tools read,bash,edit,write)
  if [ "${#MODEL_ARGS[@]}" -gt 0 ]; then
    for a in "${MODEL_ARGS[@]}"; do args+=("$a"); done
  fi
  if [ -n "$PI_THINKING" ]; then
    args+=(--thinking "$PI_THINKING")
  fi
  if [ -n "$PI_RUN_TIMEOUT" ] && command -v timeout >/dev/null 2>&1; then
    timeout "$PI_RUN_TIMEOUT" "$PI_BIN" "${args[@]}" < "$prompt_file" > "$out_file" 2> "$err_file"
  else
    "$PI_BIN" "${args[@]}" < "$prompt_file" > "$out_file" 2> "$err_file"
  fi
}

ensure_dirs() {
  mkdir -p "$PROMPTS_DIR" "$LOGS_DIR" "$STATE_DIR"
}

# -----------------------------------------------------------------------------
# Ausführung eines Schritts mit Wiederholungen
# -----------------------------------------------------------------------------
run_step() {
  local idx="$1"
  local id="${STEP_IDS[$idx]}"
  local attempt=1
  local prompt_file out_file err_file checks_log fail_file done_file summary_file
  local prompt_bytes pi_rc=0 ok=0 last_checks=""

  while [ "$attempt" -le "$MAX_ATTEMPTS" ]; do
    prompt_file="$PROMPTS_DIR/${id}-attempt${attempt}.md"
    out_file="$LOGS_DIR/${id}-attempt${attempt}.out.log"
    err_file="$LOGS_DIR/${id}-attempt${attempt}.err.log"
    checks_log="$LOGS_DIR/${id}-checks-attempt${attempt}.log"
    fail_file="$LOGS_DIR/${id}-attempt${attempt}.fail.txt"

    rm -f "$fail_file" "$out_file" "$err_file" "$checks_log"

    local prev_fail=""
    if [ "$attempt" -gt 1 ]; then
      prev_fail="$LOGS_DIR/${id}-attempt$((attempt - 1)).fail.txt"
    fi

    build_prompt "$idx" "$id" "$attempt" "$prev_fail" > "$prompt_file"
    prompt_bytes="$(prompt_size_bytes "$prompt_file")"
    if [ "$prompt_bytes" -gt "$MAX_PROMPT_BYTES" ]; then
      echo "  Prompt zu groß (${prompt_bytes} Bytes > ${MAX_PROMPT_BYTES}). Bitte Plan-Referenzen in Schritt ${id} kürzen." >&2
      return 1
    fi

    say ""
    say "==> [${id}] ${STEP_TITLES[$idx]} (Versuch ${attempt}/${MAX_ATTEMPTS}, Prompt ${prompt_bytes} Bytes)"
    say "    pi arbeitet … (Modell: ${MODEL_LABEL})"

    pi_rc=0
    if run_pi "$prompt_file" "$out_file" "$err_file"; then
      pi_rc=0
    else
      pi_rc=$?
    fi

    if [ "$pi_rc" -ne 0 ]; then
      {
        echo "pi wurde mit Exit-Code ${pi_rc} beendet."
        if [ "$pi_rc" -eq 124 ]; then echo "Ursache: Zeitlimit von ${PI_RUN_TIMEOUT}s überschritten."; fi
        if [ -s "$err_file" ]; then echo "--- stderr (Ende) ---"; tail -n 30 "$err_file"; fi
        if [ -s "$out_file" ]; then echo "--- stdout (Ende) ---"; tail -n 15 "$out_file"; fi
      } > "$fail_file"
      say "    pi-Lauf fehlgeschlagen (Exit ${pi_rc}). Details: $err_file"
      attempt=$((attempt + 1))
      continue
    fi

    last_checks="$checks_log"
    if run_checks "$id" > "$checks_log" 2>&1; then
      ok=1
      done_file="$STATE_DIR/${id}.done"
      summary_file="$STATE_DIR/${id}.summary.md"
      {
        printf 'Erledigt: %s\n' "$(date '+%Y-%m-%d %H:%M:%S')"
        printf 'Modell: %s\n' "$MODEL_LABEL"
        printf 'Versuch: %s\n' "$attempt"
      } > "$done_file"
      if [ -s "$out_file" ]; then
        tail -n 25 "$out_file" > "$summary_file"
      elif [ -s "$err_file" ]; then
        tail -n 25 "$err_file" > "$summary_file"
      else
        printf 'Keine Abschlussnachricht erhalten.\n' > "$summary_file"
      fi
      say "    OK: Prüfungen bestanden."
      break
    else
      {
        echo "Die automatischen Prüfungen nach dem pi-Lauf sind fehlgeschlagen."
        echo "--- Prüfprotokoll (Ende) ---"
        tail -n 50 "$checks_log"
        if [ -s "$err_file" ]; then
          echo "--- pi stderr (Ende) ---"
          tail -n 15 "$err_file"
        fi
        if [ -s "$out_file" ]; then
          echo "--- letzte Antwort (Ende) ---"
          tail -n 15 "$out_file"
        fi
      } > "$fail_file"
      say "    Prüfungen fehlgeschlagen (siehe $checks_log)."
      attempt=$((attempt + 1))
    fi
  done

  if [ "$ok" -eq 1 ]; then
    say "    Schritt ${id} erledigt."
    return 0
  fi

  say ""
  say "FEHLER: Schritt ${id} (${STEP_TITLES[$idx]}) ist nach ${MAX_ATTEMPTS} Versuch(en) gescheitert."
  if [ -n "$last_checks" ] && [ -f "$last_checks" ]; then
    say "  Prüfprotokoll: ${last_checks}"
  fi
  say "  Logs: ${LOGS_DIR}/${id}-attempt*.out.log / .err.log / .fail.txt"
  say "  Nächster Versuch: ./pi-build.sh --only ${id} --force"
  return 1
}

# -----------------------------------------------------------------------------
# CLI
# -----------------------------------------------------------------------------
parse_args() {
  while [ "$#" -gt 0 ]; do
    case "$1" in
      -h|--help) SHOW_HELP=1; shift ;;
      --list) LIST_ONLY=1; shift ;;
      --dry-run) DRY_RUN=1; shift ;;
      --force) FORCE=1; shift ;;
      --reset) RESET=1; shift ;;
      --yes|-y) ASSUME_YES=1; shift ;;
      --from)
        [ "$#" -ge 2 ] || die "--from braucht eine Schritt-ID"
        FROM_STEP="$2"; shift 2 ;;
      --only)
        [ "$#" -ge 2 ] || die "--only braucht eine Schritt-ID"
        ONLY_STEP="$2"; shift 2 ;;
      --prompt)
        [ "$#" -ge 2 ] || die "--prompt braucht eine Schritt-ID"
        PROMPT_STEP="$2"; shift 2 ;;
      --model)
        [ "$#" -ge 2 ] || die "--model braucht einen Modellnamen"
        CLI_MODEL="$2"; shift 2 ;;
      --attempts)
        [ "$#" -ge 2 ] || die "--attempts braucht eine Zahl"
        CLI_ATTEMPTS="$2"; shift 2 ;;
      *) die "Unbekannte Option: $1 (siehe --help)" ;;
    esac
  done
  if [ -n "$CLI_ATTEMPTS" ]; then MAX_ATTEMPTS="$CLI_ATTEMPTS"; fi
  if [ -n "$FROM_STEP" ] && [ -n "$ONLY_STEP" ]; then
    die "--from und --only nicht kombinieren"
  fi
}

list_steps() {
  local i=1 id status
  printf '%-7s %-3s %-9s %s\n' "ID" "MS" "STATUS" "TITEL"
  while [ "$i" -le "$STEP_COUNT" ]; do
    id="${STEP_IDS[$i]}"
    if step_is_done "$id"; then status="erledigt"; else status="offen"; fi
    printf '%-7s %-3s %-9s %s\n' "$id" "${STEP_MS[$i]}" "$status" "${STEP_TITLES[$i]}"
    i=$((i + 1))
  done
}

reset_progress() {
  if [ "$ASSUME_YES" -ne 1 ]; then
    if [ ! -t 0 ]; then
      die "--reset braucht eine Bestätigung im Terminal oder --yes"
    fi
    printf 'Fortschritt, Logs und Prompts unter %s löschen? Projektdateien bleiben unberührt. [j/N] ' "$BUILD_DIR"
    read -r answer || answer=""
    case "$answer" in
      j|J|ja|Ja|JA) ;;
      *) say "Abgebrochen."; exit 0 ;;
    esac
  fi
  rm -rf "$BUILD_DIR"
  say "Fortschritt gelöscht: $BUILD_DIR"
}

# -----------------------------------------------------------------------------
# Hauptablauf
# -----------------------------------------------------------------------------
main() {
  parse_args "$@"

  if [ "$SHOW_HELP" -eq 1 ]; then print_help; exit 0; fi
  if [ "$LIST_ONLY" -eq 1 ]; then list_steps; exit 0; fi

  if [ -n "$PROMPT_STEP" ]; then
    if ! resolve_step "$PROMPT_STEP"; then die "Unbekannter Schritt: $PROMPT_STEP"; fi
    preflight_light
    PI_MODEL="${CLI_MODEL:-$PI_MODEL}"
    MODEL_LABEL="${PI_MODEL:-pi-Standardmodell}"
    build_prompt "$MATCH_INDEX" "$PROMPT_STEP" 1 ""
    exit 0
  fi

  preflight

  if [ "$RESET" -eq 1 ]; then
    reset_progress
    exit 0
  fi

  local start_idx=1 only_idx=0 only_mode=0
  if [ -n "$FROM_STEP" ]; then
    resolve_step "$FROM_STEP" || die "Unbekannter Schritt: $FROM_STEP"
    start_idx="$MATCH_INDEX"
  fi
  if [ -n "$ONLY_STEP" ]; then
    resolve_step "$ONLY_STEP" || die "Unbekannter Schritt: $ONLY_STEP"
    only_idx="$MATCH_INDEX"
    only_mode=1
  fi

  if [ "$DRY_RUN" -ne 1 ]; then
    check_server
  fi

  resolve_model
  ensure_dirs

  say "WetterApp · pi-build"
  say "  Projekt:  $ROOT"
  say "  Modell:   $MODEL_LABEL"
  say "  Kontext:  Einzelläufe mit --no-session; Prompt-Limit ${MAX_PROMPT_BYTES} Bytes"
  say "  Versuche: ${MAX_ATTEMPTS} pro Schritt"

  local i=1 id ran_any=0 skipped=0
  while [ "$i" -le "$STEP_COUNT" ]; do
    id="${STEP_IDS[$i]}"
    if [ "$only_mode" -eq 1 ] && [ "$i" -ne "$only_idx" ]; then i=$((i + 1)); continue; fi
    if [ "$i" -lt "$start_idx" ]; then i=$((i + 1)); continue; fi

    if step_is_done "$id" && [ "$FORCE" -ne 1 ] && [ "$DRY_RUN" -ne 1 ]; then
      skipped=$((skipped + 1))
      i=$((i + 1)); continue
    fi

    if [ "$DRY_RUN" -eq 1 ]; then
      ensure_dirs
      local pf="$PROMPTS_DIR/${id}-attempt1.preview.md" bytes
      build_prompt "$i" "$id" 1 "" > "$pf"
      bytes="$(prompt_size_bytes "$pf")"
      if [ "$bytes" -gt "$MAX_PROMPT_BYTES" ]; then
        say "DRY-RUN: ${id}: Prompt ZU GROSS (${bytes} Bytes > ${MAX_PROMPT_BYTES}): $pf"
        exit 1
      fi
      say "DRY-RUN: ${id}: ${bytes} Bytes -> $pf"
      ran_any=1
      i=$((i + 1)); continue
    fi

    ran_any=1
    if ! run_step "$i"; then
      say ""
      say "Abbruch bei Schritt ${id}. Bereits erledigte Schritte bleiben gespeichert."
      say "Nach Behebung: ./pi-build.sh            (setzt hier fort)"
      say "Oder erneut:   ./pi-build.sh --only ${id} --force"
      exit 1
    fi
    i=$((i + 1))
  done

  if [ "$DRY_RUN" -eq 1 ]; then
    say ""
    say "Dry-Run beendet. Kein pi-Lauf, keine Prüfungen, keine Statusänderung."
    exit 0
  fi

  if [ "$ran_any" -eq 0 ]; then
    if [ "$skipped" -gt 0 ]; then
      say ""
      say "Alles erledigt – ${skipped} Schritt(e) waren bereits abgeschlossen."
      say "Einen Schritt wiederholen: ./pi-build.sh --only <id> --force   (Liste: --list)"
    else
      say ""
      say "Keine Schritte ausgewählt."
    fi
    exit 0
  fi

  say ""
  say "Fertig! Nächster Lauf setzt automatisch beim nächsten offenen Schritt fort."
}

# preflight ohne Server-/Node-Zwang (für --prompt)
preflight_light() {
  [ -f "$PLAN_FILE" ] || die "PLAN.md nicht gefunden: $PLAN_FILE"
  [ "$STEP_COUNT" -gt 0 ] || die "Keine Schritte definiert"
}

# =============================================================================
# SCHRITTE — M0 bis M6
# =============================================================================
# Hinweis: Jeder Auftrag ist absichtlich klein geschnitten. Die Prüfungen am
# Ende dieser Datei (run_checks) sind die objektiven Abnahmekriterien.

# -----------------------------------------------------------------------------
# M0 — Projektgerüst, CI, Pages, PWA-Grundlage
# -----------------------------------------------------------------------------
add_step "m0-01" "M0" "7.1 7.2 8.2" \
  "Projektgerüst: Vite, React, TypeScript, Abhängigkeiten" \
'Richte im aktuellen Projektordner das Grundgerüst ein (falls noch kein Git-Repo: `git init`, Branch main).

1. Lege package.json an (type: module, private: true, Version 0.1.0) und installiere:
   Laufzeit: react, react-dom, react-router-dom, @tanstack/react-query, zod, idb, d3-scale, d3-shape, d3-array, maplibre-gl, @fontsource-variable/jost
   Dev: vite, @vitejs/plugin-react, typescript, @types/react, @types/react-dom, @types/d3-scale, @types/d3-shape, @types/d3-array, vitest, jsdom, @testing-library/react, @testing-library/jest-dom, @testing-library/user-event, msw, eslint, @eslint/js, typescript-eslint, eslint-plugin-react-hooks, eslint-plugin-react-refresh, globals, prettier, vite-plugin-pwa, @playwright/test
   (npm install; falls ein Paketname abweicht, prüfe kurz mit npm view und wähle das passende Paket.)
2. Skripte in package.json: "dev": "vite", "build": "tsc --noEmit && vite build", "preview": "vite preview", "typecheck": "tsc --noEmit", "lint": "eslint .", "test": "vitest", "format": "prettier --write .".
3. Dateien anlegen: vite.config.ts (React-Plugin; base aus process.env.BASE_PATH, Standard "/", führenden und abschließenden Slash sicherstellen), tsconfig.json (strict, jsx react-jsx, moduleResolution bundler, noEmit, types ["vite/client"], include src), index.html (lang="de", Titel "Wetter", viewport width=device-width, initial-scale=1), src/main.tsx (React 19: createRoot, StrictMode, importiert src/app/App.tsx), src/app/App.tsx (minimale Komponente mit <main><h1>Wetter</h1></main>), src/vite-env.d.ts, .gitignore (node_modules, dist, .pi-build, coverage, playwright-report, test-results, .DS_Store), .nvmrc (24), README.md (kurzer Platzhalter mit npm-Skripten).
4. Keine weiteren Features, keine PWA-, Lint- oder Testkonfiguration in diesem Schritt (folgt in m0-02/m0-03).

Prüfe zum Schluss: npm run typecheck und npm run build müssen fehlerfrei durchlaufen.'

add_step "m0-02" "M0" "7.1 7.2 9.1" \
  "ESLint, Prettier, Vitest-Grundkonfiguration" \
'Ergänze Lint-, Format- und Testgrundlage:

1. eslint.config.js (Flat Config, ESM): @eslint/js recommended, typescript-eslint recommended, react-hooks, react-refresh; Ignorierungen: dist, node_modules, coverage, playwright-report, test-results, .pi-build, public. Lint soll für .ts/.tsx-Dateien funktionieren.
2. .prettierrc.json (singleQuote true, semi true, printWidth 100, trailingComma "all") und .prettierignore (dist, node_modules, coverage, package-lock.json, public/fonts, .pi-build).
3. Vitest-Konfiguration in vite.config.ts ergänzen: test.environment "jsdom", test.setupFiles "./src/test/setup.ts", test.css false, test.globals false, test.include ["src/**/*.test.{ts,tsx}"], test.exclude e2e/node_modules/dist. Kein globales MSW in diesem Schritt.
4. src/test/setup.ts: importiert "@testing-library/jest-dom/vitest" und führt afterEach cleanup aus (@testing-library/react).
5. Einfacher Test src/test/smoke.test.ts (importiert describe/it/expect aus "vitest", prüft 1+1).
6. Falls nötig tsconfig anpassen (z. B. vite.config.ts einbeziehen oder test-Dateien), sodass `npm run typecheck` alle Dateien prüft.

Am Ende müssen `npm run lint`, `npm run typecheck` und `npx vitest run` grün sein.'

add_step "m0-03" "M0" "7.5 8.2 8.3" \
  "PWA-Grundlage, Icons, GitHub-Pages-Workflow, README" \
'Mach das Projekt zur installierbaren PWA-Grundlage und deploymentfähig:

1. vite-plugin-pwa in vite.config.ts einbinden: registerType "prompt", injectRegister null, workbox mit globPatterns ["**/*.{js,css,html,svg,png,ico,woff2,webmanifest}"], navigateFallback "index.html", cleanupOutdatedCaches true; KEINE Runtime-Caching-Regeln für APIs, WMS oder Tiles. Manifest: name und short_name "Wetter", description deutsch, lang "de", start_url "./", scope "./", display "standalone", background_color und theme_color "#F3F0E8", icons icons/icon-192.png, icons/icon-512.png, icons/maskable-512.png (purpose "any maskable" bei letzterem), categories ["weather"]. Pfade relativ halten, damit base/build unter Unterpfad funktioniert.
2. Icons: public/icons/icon.svg (monochromes geometrisches Signet, Papier/Tinte), public/icons/icon-maskable.svg (mit Sicherheitsrand), Skript scripts/generate-icons.mjs (nutzt sharp als devDependency: npm install -D sharp) erzeugt icon-192.png, icon-512.png, maskable-512.png und apple-touch-icon.png (180 px). Führe das Skript aus. public/.nojekyll als leere Datei anlegen (Kopie nach dist erreicht man über public/).
3. Service-Worker-Registrierung: src/vite-env.d.ts um /// <reference types="vite-plugin-pwa/client" /> ergänzen; src/pwa/registerSW.ts exportiert initPWA(callbacks?) und nutzt registerSW aus "virtual:pwa-register" (immediate true, onNeedRefresh/onOfflineReady an Callbacks); src/main.tsx ruft initPWA() einmal auf. Noch keine Update-UI (folgt in M5).
4. .github/workflows/deploy.yml gemäß Plan: Trigger push auf main und workflow_dispatch; permissions contents read, pages write, id-token write; concurrency group pages, cancel-in-progress true; Job build: checkout, setup-node mit node-version-file .nvmrc und cache npm, npm ci, npm run lint, npm run typecheck, npm test -- --run, Build-Schritt setzt BASE_PATH (bei Repo-Namen auf .github.io: "/", sonst "/${{ github.event.repository.name }}/") und führt npm run build aus, configure-pages, upload-pages-artifact mit path dist; Job deploy (needs build, environment github-pages) mit deploy-pages. Keine Secrets.
5. README.md: kurze Beschreibung, lokale Befehle, GitHub-Pages-Einrichtung (Settings → Pages → Source: GitHub Actions; Unterpfad /repo/ wird automatisch gesetzt), Hinweis auf manuelle Prüfung nach Deployment.
6. Prüfe zusätzlich einen Build mit Unterpfad: BASE_PATH=/WetterApp/ npm run build. Danach müssen dist/index.html, dist/sw.js, dist/manifest.webmanifest, dist/.nojekyll und die Icons existieren.

Am Ende müssen lint, typecheck, vitest und build (mit Unterpfad) grün sein.'

# -----------------------------------------------------------------------------
# M1 — Datenkern, Orte, Caching
# -----------------------------------------------------------------------------
add_step "m1-01" "M1" "6.2 7.2 9.1" \
  "Domänentypen, Einheiten und Zeitzonen-Helfer mit Tests" \
'Lege die fachliche Basis an (noch ohne UI):

1. src/domain/types.ts: zentrale Typen u. a. Place (id, kind "search"|"current", name, admin1?, country?, countryCode?, latitude, longitude, timezone?, createdAt), UnitSettings und AppSettings (temperature "c"|"f", wind "kmh"|"ms"|"mph", precipitation "mm"|"in", hour12 boolean, theme "system"|"light"|"dark"), GeoResult, CurrentWeather, HourlyPoint, DailyPoint, MinutelyPoint, ForecastData (latitude, longitude, timezone, utcOffsetSeconds, current, hourly, minutely15, daily) und Platzhaltertypen für EnsembleData, AirQualityData, PollenData, WeatherAlert (dürfen in späteren Schritten erweitert werden).
2. src/domain/units.ts: Umrechnung °C↔°F, km/h↔m/s↔mph, mm↔inch; Formatierer formatTemperature(celsius, unit), formatWind(kmh, unit), formatPrecip(mm, unit), formatNumber (Intl "de-DE"); windDirectionLabel(deg) als 8-teilige deutsche Himmelsrichtung (N, NO, O, SO, S, SW, W, NW); windArrowRotation(deg) = (deg + 180) % 360 (Pfeilspitze zeigt, wohin der Wind weht). Negative Null ("-0 °C") vermeiden. Interne Werte bleiben metrisch.
3. src/domain/time.ts: alle Zeitfunktionen nutzen Epoch-Sekunden und IANA-Zeitzone über Intl.DateTimeFormat (formatToParts, hourCycle h23), niemals new Date("ISO-lokal") als Ortszeit. Funktionen: getZonedParts(epochSec, timeZone), getDayKey(epochSec, timeZone) als "YYYY-MM-DD", getHour(epochSec, timeZone), formatClock(epochSec, timeZone, hour12), formatDateTime(epochSec, timeZone, hour12), formatDate(epochSec, timeZone), formatDayLabel(epochSec, timeZone, nowSec) mit "Heute"/"Morgen"/Wochentag, groupByLocalDay(times, timeZone) und formatDuration(seconds) (z. B. "9 Std. 12 Min."). Keine festen Offsets hartkodieren.
4. Tests src/domain/units.test.ts und src/domain/time.test.ts gemäß Plan 9.1: Umrechnungen, Rundung, Windrichtung/Pfeil, Zeitzonen Europe/Berlin, UTC, America/New_York, Australia/Sydney inkl. Sommerzeitübergänge, 12/24-h-Format, Heute/Morgen, Gruppierung nach lokalem Tag.

Am Ende müssen beide Testdateien, typecheck und lint grün sein.'

add_step "m1-02" "M1" "6.2 9.1" \
  "WMO-Wettercodes, Nowcast-Logik, Drucktendenz und UV-Stufen" \
'Implementiere drei kleine Fachmodule mit Tests:

1. src/domain/weatherCodes.ts: WeatherIconCategory = "clear" | "partly-cloudy" | "cloudy" | "fog" | "drizzle" | "rain" | "freezing-rain" | "snow" | "showers" | "thunderstorm" | "unknown". describeWeatherCode(code, isDay=true) liefert { label, category } mit deutschen Bezeichnungen. Zuordnung: 0 klar; 1 überwiegend klar; 2 teils wolkig; 3 bedeckt; 45/48 Nebel; 51/53/55 Niesel; 56/57 gefrierender Niesel; 61/63/65 Regen; 66/67 gefrierender Regen; 71/73/75 Schneefall; 77 Schneegriesel; 80/81/82 Regenschauer; 85/86 Schneeschauer; 95 Gewitter; 96/99 Gewitter mit Hagel. Unbekannte Codes: { label: "Wetterlage", category: "unknown" }. Wetterzeichen-Kategorie ist unabhängig von Tag/Nacht (Tag/Nacht nur als isDay im Ergebnis mitführen).
2. src/domain/nowcast.ts: NOWCAST_THRESHOLD_MM = 0.1 und describeNowcast(points: {time:number; precipitation:number|null}[], threshold=0.1) -> NowcastResult mit exakt dieser Union:
   { kind: "dry" } | { kind: "starts"; startsInMinutes: number; stopsInMinutes?: number } | { kind: "stops"; stopsInMinutes: number } | { kind: "ongoing"; stopsInMinutes?: number }
   Regeln: Punkt 0 ist jetzt; Minuten = Math.round((time[i]-time[0])/60). Kein Punkt >= Schwelle: dry. Punkt 0 < Schwelle und später >= Schwelle: starts; gibt es danach wieder einen Punkt < Schwelle, zusätzlich stopsInMinutes. Punkt 0 >= Schwelle und später < Schwelle: stops. Alle Punkte >= Schwelle: ongoing. Null-Werte zählen als unter der Schwelle. Leere Liste: dry. Exakt 0.1 gilt als Niederschlag.
3. src/domain/trends.ts: pressureTrend(hourlyPressure: {time:number; pressure_msl:number|null}[], currentPressure: number, currentTime: number) sucht den Stundenwert am nächsten an currentTime - 3*3600 (Toleranz ±45 Min.) und liefert { delta, label } mit label "steigend" (delta > 0.3), "fallend" (delta < -0.3), sonst "stabil"; fehlender Vergleichswert -> { delta: null, label: "unbekannt" }. Außerdem uvCategory(index) mit deutschen WHO-Stufen: 0–2 niedrig, 3–5 mäßig, 6–7 hoch, 8–10 sehr hoch, ab 11 extrem.
4. Tests src/domain/weatherCodes.test.ts, src/domain/nowcast.test.ts, src/domain/trends.test.ts (alle gelisteten Codes, unbekannter Code; Übergänge trocken→Regen, Regen→trocken, durchgehend, exakt 0.1, leere Liste; Drucktendenz-Schwellen; UV-Stufen).

Am Ende müssen die drei Testdateien, typecheck und lint grün sein.'

add_step "m1-03" "M1" "6.6 9.1" \
  "Warnungs-Domäne und Mondphasen-Helfer mit Tests" \
'Implementiere zwei Fachmodule:

1. src/domain/alerts.ts: Typ WeatherAlert { id, event, headline, description, instruction, severity: "Extreme"|"Severe"|"Moderate"|"Minor"|"Unknown", urgency?, responseType?, onset: number|null, expires: number|null, state: "active"|"prepare"|"expired", severityRank: number, raw?: Record<string, unknown> }. Funktionen parseTimestamp(value) (akzeptiert ISO-Strings oder Epoch-Sekunden; ISO über Date.parse/1000; sonst null) und parseDwdAlert(properties, nowSec) bzw. parseDwdAlerts(features, nowSec). Die DWD-WFS-Properties heißen EVENT, SEVERITY, URGENCY, RESPONSETYPE, ONSET, EXPIRES, HEADLINE, DESCRIPTION, INSTRUCTION, EC_II, EC_GROUP, IDENTIFIER. Regeln: expires <= now -> "expired"; RESPONSETYPE "Prepare" -> "prepare"; sonst onset <= now (oder onset fehlt) -> "active"; onset > now ohne Prepare -> "prepare". severityRank: Extreme 4, Severe 3, Moderate 2, Minor 1, sonst 0. filterRelevantAlerts(alerts, nowSec) entfernt expired und sortiert absteigend nach severityRank, dann onset aufsteigend (fehlende Werte zuletzt). Helfer severityLabelDe(severity): Extrem/Schwer/Mäßig/Gering/Unbekannt. Fehlende Texte als leeren String normalisieren, keine Ausnahmen bei unbekannten Feldern.
2. src/domain/astro.ts: getMoonPhase(epochMs) -> { phase: number (0..1), name: string, illumination: number (0..1) }. Referenz-Neumond 2000-01-06T18:14:00Z, synodische Periode 29.530588853 Tage; illumination = (1 - cos(2*PI*phase)) / 2. Deutsche Namen: Neumond, zunehmende Sichel, Erstes Viertel, zunehmender Mond, Vollmond, abnehmender Mond, Letztes Viertel, abnehmende Sichel (8 gleich große Abschnitte).
3. Tests src/domain/alerts.test.ts (Gültigkeit, Prepare, abgelaufen, Sortierung, fehlende Felder, ISO-Zeiten wie "2026-12-23T08:00:00Z") und src/domain/astro.test.ts (Neumond-Referenz, Vollmond nach ca. 14,77 Tagen, Wertebereiche).

Am Ende müssen beide Testdateien, typecheck und lint grün sein.'

add_step "m1-04" "M1" "6.1 6.2 6.3 6.4 7.4 7.3" \
  "HTTP-Schicht, Endpunkte, Schemas und Clients für Forecast, Ensemble, Geocoding" \
'Baue die API-Grundschicht mit Zod-Validierung und MSW-Tests:

1. src/api/endpoints.ts: Basis-URLs zentral, überschreibbar per import.meta.env: VITE_FORECAST_BASE_URL (Standard https://api.open-meteo.com/v1/forecast), VITE_ENSEMBLE_BASE_URL (https://ensemble-api.open-meteo.com/v1/ensemble), VITE_GEOCODING_BASE_URL (https://geocoding-api.open-meteo.com/v1/search), VITE_AIR_QUALITY_BASE_URL (https://air-quality-api.open-meteo.com/v1/air-quality), VITE_DWD_WFS_URL (https://maps.dwd.de/geoserver/ows), VITE_DWD_WMS_URL (https://maps.dwd.de/geoserver/dwd/wms), VITE_MAP_STYLE_URL (https://tiles.openfreemap.org/styles/positron). Builder-Funktionen für die URLs (forecast, ensemble, geocoding, air quality, pollen, DWD-WFS-Warnungen, WMS GetMap/GetCapabilities). Koordinaten mit 4 Nachkommastellen in Query-URLs.
2. src/api/http.ts: Fehlerklassen NetworkError, HttpError (mit status und url), DataFormatError, TimeoutError (oder NetworkError mit Ursache Timeout); fetchJson<T>(url, schema, { signal?, timeoutMs? }) mit eigenem Timeout-AbortController, kombinierbar mit externem Signal; externer Abbruch wirft AbortError unverändert weiter; HTTP-Fehler -> HttpError; Zod-Fehler -> DataFormatError; Netzwerk-/Timeout-Fehler -> NetworkError.
3. src/api/schemas.ts: Zod-Schemas (tolerant gegenüber zusätzlichen Feldern via .passthrough(), Pflichtfelder streng) für Forecast, Ensemble, Geocoding. Forecast-Antwort: latitude, longitude, timezone, utc_offset_seconds, current (time, temperature_2m, relative_humidity_2m, apparent_temperature, is_day, precipitation, rain, showers, snowfall, weather_code, cloud_cover, pressure_msl, surface_pressure, wind_speed_10m, wind_direction_10m, wind_gusts_10m; nullable wo sinnvoll), hourly (time-Array plus die in 6.2 gelisteten Variablen), minutely_15 (time, precipitation, weather_code), daily (time, weather_code, temperature_2m_max, temperature_2m_min, apparent_temperature_max, apparent_temperature_min, sunrise, sunset, daylight_duration, sunshine_duration, uv_index_max, precipitation_sum, rain_sum, showers_sum, snowfall_sum, precipitation_hours, precipitation_probability_max, wind_speed_10m_max, wind_gusts_10m_max, wind_direction_10m_dominant). Ensemble: latitude, longitude, timezone, utc_offset_seconds, hourly als Record<string, Array<number|null>|number[]> (time numerisch, dynamische Member-Schlüssel erlaubt). Geocoding: results optional, sonst wie API (id, name, latitude, longitude, admin1, country, country_code, timezone, population, elevation).
4. src/api/openMeteo.ts: fetchForecast(lat, lon, signal?) mit exakt den Parametern aus 6.2 (timezone=auto, timeformat=unixtime, forecast_days=10, forecast_hours=120, forecast_minutely_15=8, current/hourly/minutely_15/daily wie im Plan), Timeout 15 s; normalisiert in ForecastData: current-Objekt, hourly/minutely15/daily als Arrays von Objekten je Zeitschritt (Reihenfolge aus time, fehlende Werte null).
5. src/api/ensemble.ts: fetchEnsemble(lat, lon, signal?) mit timezone=auto, timeformat=unixtime, models=ecmwf_ifs025, forecast_days=10, hourly=temperature_2m,precipitation,wind_gusts_10m, Timeout 25 s; normalisiert in EnsembleData { timezone, utcOffsetSeconds, time: number[], members: { temperature_2m: (number|null)[][], precipitation: (number|null)[][], wind_gusts_10m: (number|null)[][] } }. Reihen dynamisch sammeln: Schlüssel exakt gleich Variablenname oder passend zu /^<variable>_member\\d+$/; keine Mitgliederzahl hartkodieren.
6. src/api/geocoding.ts: searchPlaces(query, signal?) mit name, count=8, language=de, format=json; liefert GeoResult[] (results ?? []).
7. Testinfrastruktur: src/test/fixtures.ts (kompakte realistische Fixtures für Forecast, Ensemble mit mindestens 3 Mitgliedern, Geocoding), src/test/handlers.ts (MSW-Handler), src/test/server.ts (setupServer) und src/test/setup.ts erweitern (beforeAll listen mit onUnhandledRequest "error", afterEach resetHandlers, afterAll close).
8. Tests: src/api/http.test.ts (Erfolg, HttpError, DataFormatError, Timeout, externer Abbruch), src/api/openMeteo.test.ts (Query-Parameter und Normalisierung), src/api/ensemble.test.ts (dynamische Member, 3 Reihen im Fixture), src/api/geocoding.test.ts, src/api/schemas.test.ts (gültig, zusätzliche Felder erlaubt, fehlende Pflichtfelder -> Fehler).

Wichtig: Zeitstempel bleiben Epoch-Sekunden, Einheiten metrisch. Am Ende müssen die genannten Testdateien, typecheck und lint grün sein.'

add_step "m1-05" "M1" "6.5 6.6 7.4 9.1" \
  "Clients für Luftqualität, Pollen und DWD-Warnungen" \
'Ergänze die Datenquellen für Luftqualität, Pollen und amtliche Warnungen:

1. src/api/regions.ts: isInGermany(lat, lon) für lat 47.2–55.2 und lon 5.8–15.1; isInEurope(lat, lon) für lat 34–72 und lon -25–45. Diese Bounding-Boxen sind die einzige Quelle für Regionsprüfungen.
2. src/domain/types.ts erweitern: AirQualityData (aktueller Zeitstempel time und nullable Werte european_aqi, us_aqi, pm10, pm2_5, carbon_monoxide, nitrogen_dioxide, sulphur_dioxide, ozone), PollenData (time und nullable alder_pollen, birch_pollen, grass_pollen, mugwort_pollen, olive_pollen, ragweed_pollen), DwdWarningsResult ({ applicable: boolean; alerts: WeatherAlert[] }).
3. src/api/airQuality.ts:
   - fetchAirQuality(lat, lon, signal?): Parameter timezone=auto, timeformat=unixtime, forecast_days=2, current=european_aqi,us_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone; Timeout 15 s; normalisiert in AirQualityData; Zod-Schema in schemas.ts ergänzen.
   - fetchPollen(lat, lon, signal?): außerhalb Europas (isInEurope false) sofort null zurückgeben, ohne Netzabruf; sonst forecast_days=1, current mit den sechs Pollenwerten, Timeout 15 s; HTTP 400 oder alle Werte null -> null; andere Fehler dürfen geworfen werden; normalisiert in PollenData.
   - europeanAqiCategory(aqi: number|null): "gut" (0–20), "befriedigend" (>20–40), "mäßig" (>40–60), "schlecht" (>60–80), "sehr schlecht" (>80–100), "extrem schlecht" (>100), sonst "nicht verfügbar". pollenLevel(value: number|null): "niedrig" (<10), "mittel" (<50), "hoch" (>=50), sonst null.
4. src/api/dwdWarnings.ts: fetchDwdWarnings(lat, lon, signal?): außerhalb Deutschlands { applicable: false, alerts: [] } ohne Netzabruf; sonst WFS-GetFeature auf Basis-URL mit service=WFS, version=2.0.0, request=GetFeature, typeNames=dwd:Warnungen_Gemeinden_vereinigt, outputFormat=application/json, CQL_FILTER=INTERSECTS(THE_GEOM,POINT(<lon> <lat>)) (Länge zuerst, Punkt mit Leerzeichen); Timeout 15 s; JSON validieren (FeatureCollection mit features-Array, fehlende/null properties erlaubt); jede Property über parseDwdAlert in WeatherAlert umwandeln und mit filterRelevantAlerts filtern; Ergebnis { applicable: true, alerts }.
5. Fixtures/Handlers in src/test/fixtures.ts und handlers.ts ergänzen: airQualityFixture, pollenFixture, dwdWarningsFixture. Die Warnungs-Fixture enthält mindestens eine aktive Warnung und eine Vorabinformation (RESPONSETYPE "Prepare") mit Zeiten, die zu einem in Tests gesetzten Systemzeitpunkt passen (z. B. 2026-12-22T12:00:00Z); nutze dafür in Tests vi.useFakeTimers() + vi.setSystemTime(...) und danach vi.useRealTimers().
6. Tests src/api/airQuality.test.ts und src/api/dwdWarnings.test.ts: AQI-Kategorien, Pollen-Level, Air-Quality-Normalisierung, Pollen außerhalb Europas ohne Request, Pollen mit HTTP 400 -> null, DWD außerhalb Deutschlands ohne Request, DWD in Deutschland mit CQL-Parameterprüfung über new URL(url).searchParams, Warnungs-Parsing inkl. Prepare und Filterung.

Am Ende müssen beide Testdateien, typecheck und lint grün sein.'

add_step "m1-06" "M1" "6.4 7.3 7.5 9.1" \
  "IndexedDB-Cache, Orts- und Einstellungs-Store mit Tests" \
'Implementiere Persistenz ohne Backend:

1. src/api/cache.ts (idb; npm install -D fake-indexeddb für Tests):
   - DB "wetter-cache", Version 1, Store "entries" (keyPath "key").
   - CacheKind = "forecast" | "ensemble" | "air" | "pollen" | "alerts". CacheEnvelope<T> = { schemaVersion, fetchedAt (ms), timezone?, data }. CACHE_SCHEMA_VERSION = 1. Schlüssel: "<placeId>::<kind>".
   - readCache<T>(placeId, kind): liefert Envelope oder null; bei schemaVersion-Mismatch Eintrag löschen und null. Fehler abfangen und null liefern.
   - writeCache(placeId, kind, data, meta?: { timezone?: string }): schreibt Envelope mit fetchedAt = Date.now(); danach aufräumen: höchstens 8 verschiedene placeIds behalten (die mit neuestem fetchedAt); Schreibfehler (z. B. QuotaExceededError) abfangen und false zurückgeben, niemals werfen.
   - clearCache(): Store leeren. deletePlaceCache(placeId).
2. src/features/places/placesStore.ts + usePlaces.ts:
   - localStorage-Schlüssel "wetter.places.v1", Zustand { places: Place[]; activeId: string|null }. MAX_PLACES = 12. Defekte/fehlende Daten -> leerer Zustand.
   - addPlace(state, place): Dedupe über gleiche id ODER (normalisierter Name gleich und Entfernung < 1 km via Haversine); bei Limit 12 unverändert zurückgeben. removePlace(state, id): aktiver Ort entfernt -> erster verbleibender Ort wird aktiv, sonst null. movePlace(state, id, direction -1|1): Grenzen beachten. setActivePlace(state, id): nur existierende ids. loadPlacesState/savePlacesState; findPlace(state, id).
   - usePlaces.ts: React-Hook mit useSyncExternalStore (Subscribe auf eigenes Custom-Event "wetter:places-changed" und window storage-Event); liefert state plus Aktionen add/remove/move/setActive, die Persistenz und Event auslösen.
3. src/features/settings/settingsStore.ts + useSettings.ts:
   - localStorage-Schlüssel "wetter.settings.v1"; AppSettings flach: { temperature: "c"|"f", wind: "kmh"|"ms"|"mph", precipitation: "mm"|"in", hour12: boolean, theme: "system"|"light"|"dark" }. Standard: c, kmh, mm, false, system. loadSettings, saveSettings, updateSettings(partial), DEFAULT_SETTINGS. Ungültiges JSON oder fehlende Felder ->Standardwerte ergänzen. useSettings analog mit Custom-Event "wetter:settings-changed".
4. Tests src/api/cache.test.ts (mit import "fake-indexeddb/auto": Roundtrip, Schema-Mismatch, Aufräumen auf 8 Orte, clearCache, Quota-Fehler wird abgefangen), src/features/places/placesStore.test.ts (Dedupe über id und Nähe, Limit 12, Verschieben, Löschen des aktiven Orts, Persistenz), src/features/settings/settingsStore.test.ts (Standardwerte, Update + Persistenz, defektes JSON).

Am Ende müssen die drei Testdateien, typecheck und lint grün sein.'

add_step "m1-07" "M1" "7.3 7.4 6.1" \
  "Query-Client, Query-Hooks, Online-Manager und Cache-Hydrierung" \
'Verbinde Datenquellen, Cache und UI-Datenabruf:

1. src/pwa/useOnline.ts: subscribeOnline(callback) registriert window-Events "online" und "offline" und gibt eine Unsubscribe-Funktion zurück; useOnline() nutzt useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true). setupOnlineManager() (idempotent) verbindet @tanstack/react-query onlineManager mit subscribeOnline und setzt den Startwert. In src/main.tsx einmal aufrufen.
2. src/api/queries.ts:
   - roundCoord(n) auf 4 Nachkommastellen; queryKeys: forecast/ensemble/air/pollen/alerts als ["<art>", roundCoord(lat), roundCoord(lon)], geocode(q) als ["geocode", q], wmsCaps(name) als ["wms-caps", name].
   - shouldRetry(failureCount, error): false bei AbortError, DataFormatError und HttpError mit Status 400–499 außer 429; true bei NetworkError (inkl. Timeout) und HttpError 429 oder >= 500, solange failureCount < 2; sonst false. retryDelay(attemptIndex) = min(1000 * 2^attemptIndex, 8000) * (0.75 + Math.random()*0.5). createQueryClient(): Standard staleTime 10 min, gcTime 24 h, retry shouldRetry, retryDelay, refetchOnWindowFocus true, refetchOnReconnect true; mutations ohne Retry.
   - useCachedQuery<T>({ key, kind, placeId, enabled, staleTime, refetchInterval, queryFn }): useQuery mit queryFn, der die Daten nach Erfolg per writeCache(placeId, kind, data, { timezone? }) speichert; zusätzlich Hydrierung: useEffect liest beim Mount/Key-Wechsel readCache(placeId, kind) und schreibt den Stand per queryClient.setQueryData(key, data, { updatedAt: fetchedAt }) in den Cache, wenn im Query-Cache noch nichts Neueres liegt. Bei Offline/Fehler bleiben diese Daten sichtbar. queryFn erhält das signal von TanStack und reicht es an den Client weiter.
   - Hooks: useForecast(place) (staleTime 10 min, refetchInterval 10 min), useEnsemble(place, { enabled }), useAirQuality(place, { enabled }), usePollen(place, { enabled }), useDwdWarnings(place, { enabled }), useGeocode(query). staleTimes: Ensemble 6 h, Luft 3 h, Pollen 3 h, Warnungen 5 min, Geocoding 5 min (kein IndexedDB-Cache). Pollen nur aktiv, wenn enabled !== false und isInEurope; Warnungen nur, wenn enabled !== false und isInGermany. place ist Pick<Place, "id"|"latitude"|"longitude">. Geocoding: aktiv ab getrimmtem Query.length >= 2, Query-Key mit getrimmtem String, queryFn searchPlaces.
3. In src/main.tsx: setupOnlineManager() und createQueryClient() vorbereiten (App folgt in m1-09; hier reicht Export und Aufruf setupOnlineManager).
4. Tests src/api/queries.test.ts (roundCoord, Query-Keys, shouldRetry-Matrix inkl. failureCount 0/1/2, retryDelay-Grenzen mit gemocktem Math.random, createQueryClient-Defaults) und src/pwa/useOnline.test.tsx (subscribeOnline/useOnline mit online/offline-Events; navigator.onLine per vi.spyOn mocken). Ein Cache-Hydrierungs-Test mit MSW ist erwünscht, kann aber in m5-04 vertieft werden.

Am Ende müssen beide Testdateien, typecheck und lint grün sein.'

add_step "m1-08" "M1" "4.2 6.4 7.2 9.2" \
  "Ortssuche, Geolocation und Standort-Button (funktional)" \
'Baue die Ortsauswahl-Logik ohne aufwendiges Styling (Design folgt in M2):

1. src/features/places/geolocation.ts: GeolocationError-Klasse mit reason "denied"|"unavailable"|"timeout"|"unsupported" und deutscher message ("Standortfreigabe wurde abgelehnt.", "Standort ist derzeit nicht verfügbar.", "Standortbestimmung hat zu lange gedauert.", "Standortbestimmung wird von diesem Browser nicht unterstützt."). requestCurrentPosition(): Promise<{ latitude: number; longitude: number }> über navigator.geolocation.getCurrentPosition mit enableHighAccuracy true, timeout 12000, maximumAge 60000; Fehlercodes 1/2/3 entsprechend abbilden. placeFromPosition(pos): Place mit id "here", kind "current", name "Mein Standort", latitude, longitude, createdAt Date.now().
2. src/components/useDebouncedValue.ts: generischer Hook, der einen Wert nach delay ms verzögert nachführt und den Timer beim nächsten Wechsel/Unmount aufräumt.
3. src/features/places/PlaceSearch.tsx: Label "Ort oder Postleitzahl suchen", Eingabefeld, Hinweis "Mindestens 2 Zeichen eingeben". Eingabe mit useDebouncedValue (300 ms); useGeocode mit getrimmtem Wert (Anfragen erst ab 2 Zeichen); alte Anfragen werden durch den Query-Key-Wechsel bzw. AbortSignal abgebrochen. Zustände: Laden "Suche läuft …", Fehler "Suche fehlgeschlagen." + Button "Erneut versuchen", leer "Keine Orte gefunden.", Ergebnisliste als Buttons mit Name, admin1, country und ggf. Einwohnerzahl. Auswahl ruft onSelect(place) mit Place { id: "geo:<result.id>", kind: "search", name, admin1, country, countryCode, latitude, longitude, timezone, createdAt: Date.now() } auf. Statusmeldungen aria-live="polite".
4. src/features/places/LocationButton.tsx: Button "Meinen Standort verwenden", läuft nur nach Klick; währenddessen deaktiviert und Status "Standort wird bestimmt …"; bei Erfolg onLocated(placeFromPosition(pos)) und Status "Standort gefunden."; bei Fehler deutsche Fehlermeldung sichtbar (role="alert"), Button bleibt nutzbar.
5. Tests src/features/places/PlaceSearch.test.tsx (mit MSW: 1 Zeichen löst keine Anfrage aus bzw. zeigt keine Treffer; 3 Zeichen zeigt nach Debounce Treffer; Auswahl liefert Place mit id "geo:…"; leere Antwort -> "Keine Orte gefunden."; 500 -> Fehler + Retry) und src/features/places/LocationButton.test.tsx (Erfolg, Ablehnung, Klick löst keine automatische Abfrage beim Mount aus; navigator.geolocation mocken). Für den Debounce-Test reale Timer mit waitFor nutzen.

Am Ende müssen beide Testdateien, typecheck und lint grün sein.'

add_step "m1-09" "M1" "4.1 4.2 4.3 7.3" \
  "Hash-Routing, App-Shell, Ortsverwaltung und Erststart" \
'Baue Navigation und Ortsverwaltung (funktional, Styling folgt in M2):

1. src/app/ErrorBoundary.tsx: Klassenkomponente mit getDerivedStateFromError; Fallback mit Überschrift "Etwas ist schiefgelaufen", Text und Button "Neu laden" (window.location.reload()).
2. src/app/router.tsx: exportiert routes (RouteObject[]) und createAppRouter() mit createHashRouter(routes). Routen gemäß 4.1: "/" (HomeRedirect: bei vorhandenem aktivem Ort Navigate zu "/ort/<id>", sonst SetupScreen), "/ort/:placeId" (WeatherPage), "/karte" und "/karte/:layer" (Platzhalter MapPage mit Text "Das große Wetterbild folgt in Meilenstein M4."), "/orte" (PlacesPage), "/einstellungen" (Platzhalter SettingsPage mit Text "Einstellungen folgen in Meilenstein M5."), "/info/unsicherheit" (Platzhalter InfoPage mit Text "Erklärung folgt in Meilenstein M3."), "*" -> Navigate zu "/".
3. src/app/App.tsx: QueryClientProvider mit einmalig erzeugtem QueryClient (useState(() => createQueryClient())), ErrorBoundary und RouterProvider (createAppRouter einmalig). src/main.tsx rendert App und ruft setupOnlineManager() sowie initPWA() auf.
4. src/features/places/SetupScreen.tsx (Erststart): ruhiger Einstieg mit Überschrift "Wetter", kurzem Text, PlaceSearch (Auswahl speichert Ort, setzt ihn aktiv und navigiert zu /ort/<encoded id>), LocationButton (gleiches Verhalten), Beispielorten Berlin, Hamburg, München als statische Places (ids "example:berlin", "example:hamburg", "example:muenchen"; created via Date.now()).
5. src/features/places/PlacesPage.tsx: Überschrift "Orte"; PlaceSearch (Auswahl speichert Ort; wenn noch kein aktiver Ort, wird er aktiv; bei Erreichen des Limits erscheint der Hinweis "Maximal 12 Orte gespeichert. Entferne einen Ort, um einen neuen hinzuzufügen."); LocationButton (speichert Standort); Liste der gespeicherten Orte mit Name, Region/Land, Markierung "(aktiv)", Buttons "Anzeigen" (navigiert zu /ort/<id>), "Nach oben", "Nach unten" (an den Rändern disabled), "Entfernen". Zähler "x von 12 Orten". Leerzustand "Noch keine Orte gespeichert.".
6. src/features/weather/WeatherPage.tsx: vorläufige Seite, die placeId aus useParams auflöst; unbekannte id -> Navigate zu "/"; vorhandener Ort -> setActivePlace(id) per Effekt, Überschrift mit Ortsnamen und Hinweis "Wetterdaten folgen im nächsten Schritt." (wird in m1-10 ersetzt).
7. Tests: src/app/router.test.tsx (createMemoryRouter mit routes: unbekannter Ort leitet zum Einstieg um; "/karte" zeigt Platzhalter; "/orte" zeigt Ortsverwaltung) und src/features/places/PlacesPage.test.tsx (mit MemoryRouter und vorbereitetem localStorage: Liste anzeigen, Verschieben ändert Reihenfolge, Entfernen des aktiven Orts aktiviert den ersten verbleibenden, Limit-Hinweis bei 12 Orten). localStorage in beforeEach/afterEach leeren.

Am Ende müssen beide Testdateien, typecheck, lint und build grün sein.'

add_step "m1-10" "M1" "3.1 4.3 6.2 7.3" \
  "Funktionale Wetterseite: Aktuelle Lage, Nowcast, Stunden, 10 Tage" \
'Ersetze die vorläufige WeatherPage durch eine funktionale, noch schmucklose Wetterseite:

1. src/features/weather/WeatherPage.tsx:
   - placeId aus useParams; unbekannter Ort -> Navigate zu "/"; bei bekanntem Ort setActivePlace(id) per Effekt. Kopf: Ortsname, admin1/country (falls vorhanden), Links zu "#/orte" und "#/karte/lage".
   - useForecast(place). Zustände: Laden ohne Daten -> "Wetterdaten werden geladen …"; Fehler ohne Daten -> "Wetterdaten konnten nicht geladen werden." + Button "Erneut versuchen" (refetch); Fehler mit vorhandenen (Cache-)Daten -> Daten weiter anzeigen plus Hinweis "Aktualisierung fehlgeschlagen – Daten vom <Zeit>" + Retry. Letzte Aktualisierung aus dataUpdatedAt mit formatDateTime in der Ortszeitzone anzeigen.
   - Aktuelle Lage: große Temperatur (formatTemperature), "Gefühlt wie …", Tageshoch/-tief aus daily[0], Wetterzustand über describeWeatherCode(current.weather_code, is_day), Niederschlag jetzt, Wind/Böen, Luftfeuchte, Druck, Wolken, Sicht und UV (nächster Stundenwert zu current.time).
   - Nowcast: describeNowcast auf minutely15; deutschen Text je kind ausgeben (dry: "In den nächsten 2 Stunden kein Niederschlag erwartet."; starts: "Niederschlag beginnt in ca. X Min." ggf. "und zieht in ca. Y Min. wieder ab."; stops: "Niederschlag zieht in ca. X Min. ab."; ongoing: "Niederschlag hält in den nächsten 2 Stunden an." bzw. mit stopsInMinutes "... zieht in ca. Y Min. ab."). Dazu einfache Liste der 8 Werte.
   - Stundenverlauf: Tabelle/Liste aller 120 Stundenwerte aus hourly (Zeit mit formatClock, Temperatur, Niederschlagswahrscheinlichkeit in %, Niederschlag, Wind, Wettercode-Label).
   - 10-Tage-Vorhersage: je Tag aus daily formatDayLabel/formatDate, Wettercode-Label, Min/Max, Niederschlagswahrscheinlichkeit max, Niederschlagssumme, Sonnenauf-/-untergang, Wind max/Böen max, UV max. Für heute/morgen die Labels aus time.ts nutzen.
   - Einheiten zunächst mit den Standardwerten aus den Formatierern (Umstellung auf Einstellungen in M2/M5).
2. Tests src/features/weather/WeatherPage.test.tsx: Berlin-Place in localStorage legen, Route /ort/<id> mit MemoryRouter rendern, MSW-Handler für Forecast/Fixtures aktiv; prüfe Ortsname, Temperatur, Nowcast-Aussage, Überschriften "Stundenverlauf" und "10-Tage-Vorhersage". Fehlerfall: 500 für Forecast -> Fehlermeldung + Button "Erneut versuchen", danach Handler auf Erfolg umstellen und Klick -> Daten sichtbar.

Am Ende müssen Testdatei, typecheck, lint und build grün sein.'

add_step "m1-11" "M1" "3.1 6.2 6.5 6.6" \
  "Wetterseite: Details, Luftqualität/Pollen und DWD-Warnungen" \
'Erweitere die funktionale WeatherPage um Details und die optionalen Datenquellen:

1. Details-Abschnitt (Überschrift "Details"): Windgeschwindigkeit und Böen (formatWind), Windrichtung als Kompasslabel plus Pfeil mit CSS-Transform rotate(windArrowRotation(deg)) und zugänglichem Text "Wind aus <Richtung>, weht nach <Gegenrichtung>"; Luftdruck pressure_msl plus pressureTrend (Label und Delta in hPa); relative Luftfeuchte; Taupunkt, Sicht und UV-Index aus dem nächsten Stundenwert zu current.time; UV-Stufe über uvCategory; Sonnenaufgang/-untergang und Tageslänge/Sonnenscheindauer aus daily[0] (formatClock/formatDuration); Mondphase über getMoonPhase(Date.now()) mit Name und Beleuchtung in %.
2. Abschnitt "Luftqualität": useAirQuality(place). Eigene Zustände (Laden, Fehler mit Retry, keine Daten). EU-AQI als Zahl plus europeanAqiCategory; Schadstoffe PM2,5, PM10, Ozon, NO2, SO2, CO mit µg/m³. Hinweis: "CAMS (Copernicus) über Open-Meteo – anderes Modell als die Wettervorhersage." Pollen als eigener Unterabschnitt nur wenn usePollen(place) Daten liefert (nicht null): sechs Pollenarten mit Wert und pollenLevel; bei null oder Fehler Unterabschnitt still weglassen. Die Luftqualität darf nie die Kernprognose blockieren.
3. Abschnitt "Amtliche Warnungen": wenn !isInGermany(lat, lon) -> nur Text "Amtliche DWD-Warnungen sind nur für Deutschland verfügbar." (useDwdWarnings bleibt deaktiviert). In Deutschland: useDwdWarnings(place); Laden -> "Warnungen werden geladen …"; Fehler ohne Daten -> "Warnungen konnten nicht geladen werden." + "Erneut versuchen"; leer -> "Derzeit keine amtlichen Warnungen."; sonst Liste: Überschrift/Event, Schweregrad (severityLabelDe), bei state "prepare" die Markierung "Vorabinformation", Gültigkeitszeitraum mit formatDateTime, Beschreibung, Handlungsempfehlung (instruction, Zeilenumbrüche erhalten). Quellenhinweis "Quelle: Deutscher Wetterdienst (DWD), CC BY 4.0".
4. Tests src/features/weather/WeatherPageDetails.test.tsx (zusätzlich zu WeatherPage.test.tsx): Berlin mit Warnungs-Fixture (Systemzeit passend setzen) zeigt Luftqualitätskategorie, Schadstoffe und die Warnung inkl. "Vorabinformation"; Paris (kein Deutschland) zeigt den Deutschland-Hinweis und löst keinen WFS-Request aus (MSW onUnhandledRequest "error"); Pollen null -> kein Pollen-Unterabschnitt; Air-Quality-Fehler -> Fehlermeldung im Abschnitt, Wetterdaten bleiben sichtbar.

Am Ende müssen beide WeatherPage-Testdateien, typecheck, lint und build grün sein.'

# -----------------------------------------------------------------------------
# M2 — Gestaltungssystem & Kern-Wetter-UI
# -----------------------------------------------------------------------------
add_step "m2-01" "M2" "5.2 5.3 5.6 7.2" \
  "Design-Tokens, Typografie (Jost selbst gehostet), Reset und globale Stile" \
'Baue das Fundament des monochromen Bauhaus-Designs (noch ohne Komponenten-Umbau):

1. Schrift: @fontsource-variable/jost ist installiert. Kopiere die lateinische Variable-WOFF2 aus node_modules/@fontsource-variable/jost/files/ (Dateiname enthält "latin" und "wght", z. B. jost-latin-wght-normal.woff2) nach src/assets/fonts/jost-latin-wght.woff2 (damit Vite sie unter jedem BASE_PATH korrekt ausliefert). Prüfe die Größe (Ziel ≤ 60 KB); falls die Datei größer ist, wähle ein kleineres Latein-Subset aus dem Paket. Kopiere die OFL-Lizenz des Pakets nach public/fonts/OFL-Jost.txt. Keine Google-Fonts-Requests.
2. src/styles/tokens.css: :root mit den hellen Werten exakt nach §5.2 (--paper #F3F0E8, --surface #FAF8F2, --ink #11100D, --graphite #4C4A44, --fog #DAD5C9, --line #11100D, --muted-line #A9A497) und den dunklen Werten (#11110F, #1A1A17, #F2EFE6, #B8B3A8, #2C2B27, #F2EFE6, #5A574F). Dunkel gilt für [data-theme="dark"] und für :root:not([data-theme="light"]) innerhalb von @media (prefers-color-scheme: dark). Zusätzlich Tokens: --font-display: "Jost Variable", "Jost", system-ui, sans-serif; --font-body: system-ui, -apple-system, "Segoe UI", sans-serif; --font-mono: ui-monospace, SFMono-Regular, Menlo, monospace; --text-hero: clamp(5.5rem, 22vw, 13rem); --text-section: clamp(1.75rem, 4vw, 3rem); --text-label: 0.75rem; --space-1..--space-8 (4px-Raster bis ca. 64px); --radius: 2px; --tap-target: 44px; --border-section: 2px solid var(--line); --focus-ring: 2px solid var(--line); --transition-fast: 120ms; --transition-mid: 240ms. In tokens.css stehen die EINZIGEN Hex-Farbwerte des Projekts.
3. @font-face in global.css für "Jost Variable" mit relativem URL-Pfad url("../assets/fonts/jost-latin-wght.woff2") (Vite verarbeitet und hashed die Datei), format("woff2"), font-weight 100 900, font-style normal, font-display swap. Prüfe im Build mit BASE_PATH=/WetterApp/, dass die Schrift-URL im CSS mit /WetterApp/ beginnt und die Datei in dist/assets/ landet.
4. src/styles/reset.css: box-sizing border-box überall, margin 0, html -webkit-text-size-adjust 100%, body min-height 100dvh, img/svg/picture max-width 100%, display block, button/input/select/textarea font inherit und Farbe inherit, ul/ol ohne Default-Style wo als Liste genutzt, [hidden] display none !important.
5. src/styles/global.css: body Papierfarbe --paper, Text --ink, font-family var(--font-body), line-height 1.55, font-size 1rem; Überschriften font-family var(--font-display), Zeilenlänge für Prosa max. 68ch; kleine Datenlabels/Kapitalchen-Klasse .label (0.75rem, uppercase, letter-spacing 0.08em); .mono (var(--font-mono), font-variant-numeric: tabular-nums); :focus-visible { outline: var(--focus-ring); outline-offset: 2px; }; @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; } }; body ohne horizontales Überlaufen.
6. src/main.tsx importiert reset.css, tokens.css, global.css in dieser Reihenfolge.
7. Test src/styles/tokens.test.ts (liest Dateien per node:fs relativ zu process.cwd(); falls @types/node noch nicht installiert ist: npm install -D @types/node und in tsconfig "types" um "node" ergänzen; ESLint-globals für Node entsprechend konfigurieren): tokens.css enthält alle hellen und dunklen Hex-Werte und die Tokens --paper, --ink, --fog, --line; global.css und reset.css enthalten KEINE Hex-Farbwerte (/#[0-9a-fA-F]{3,8}\b/ nur in tokens.css); global.css enthält "prefers-reduced-motion" und ":focus-visible".

Am Ende müssen Test, typecheck, lint und build (auch mit BASE_PATH=/WetterApp/) grün sein.'

add_step "m2-02" "M2" "4.1 5.4 5.6" \
  "App-Shell mit Navigation (Bottom-Tabs / Sidebar), Skip-Link und Theme-Umschaltung" \
'Baue das Layout-Gerüst und die Theme-Anwendung:

1. src/features/settings/useTheme.ts: exportiert applyThemePreference(theme) und useTheme(). applyThemePreference setzt document.documentElement.dataset.theme = "dark" | "light" und entfernt das Attribut bei "system". useTheme liest settings.theme über useSettings und wendet es per useEffect an (nutze die tatsächliche API von useSettings; falls sie nicht { settings, update } liefert, ergänze das in m1-06 und halte dessen Tests grün). In src/app/App.tsx useTheme() einmal aufrufen.
2. src/components/NavTabs.tsx: navigationsleiste mit vier Zielen: "Wetter" → "/", "Karte" → "/karte", "Orte" → "/orte", "Einstellungen" → "/einstellungen". Nutze NavLink von react-router-dom; für "/" nur end-Match aktiv (end prop). Jedes Ziel: kleines geometrisches Inline-SVG (aria-hidden) plus Textlabel, Touch-Ziel ≥ 44 px, aktiver Zustand invertiert (Tinte auf Papier / Papier auf Tinte) und aria-current. Mobil (≤ 1023 px) feste untere Tab-Leiste mit safe-area-inset-bottom; Desktop (≥ 1024 px) linke Navigationsschiene (schmal, vertikal). Über CSS in src/styles/layout.css (in main.tsx importieren).
3. src/app/AppLayout.tsx: Skip-Link "Zum Inhalt springen" (href "#hauptinhalt"), NavTabs (nav aria-label "Hauptnavigation"), <main id="hauptinhalt" tabIndex={-1}><Outlet /></main>. Router in src/app/router.tsx so umbauen, dass AppLayout Elternroute aller Seiten ist (Kinderrouten unverändert). Achte auf ausreichenden Abstand unten mobil (Tab-Leiste) bzw. links desktop.
4. Tests: src/features/settings/useTheme.test.tsx (renderHook: "dark" setzt data-theme="dark", "light" setzt "light", "system" entfernt das Attribut; localStorage vorher zurücksetzen) und src/app/AppLayout.test.tsx (MemoryRouter mit Routes/Outlet: Skip-Link vorhanden, vier Navigationslinks mit korrekten hrefs, Klick auf "Orte" rendert die Orte-Seite oder aktualisiert die aktive Route, aria-current nur am aktiven Link).

Am Ende müssen beide Testdateien, bestehende Tests, typecheck, lint und build grün sein.'

add_step "m2-03" "M2" "5.1 5.4 6.2" \
  "Geometrische Wetterzeichen als SVG-Komponente" \
'Ersetze die Wetterdarstellung durch ein eigenes monochromes geometrisches Icon-System:

1. src/components/WeatherGlyph.tsx: React-Komponente mit Props { category: WeatherIconCategory; isDay?: boolean; size?: number (Standard 32); title?: string; className?: string; decorative?: boolean }. Reines Inline-SVG viewBox "0 0 64 64" mit width/height = size, data-category={category}, data-time={isDay ? "day" : "night"}. Alle Formen bestehen nur aus Kreis, Rechteck, Linie, Dreieck/Polygon, Pfad mit currentColor bzw. var(--ink)/var(--paper)/var(--muted-line) – keine Emojis, keine Farben außer den Tokens, keine externen Bilder.
   Motive: clear = Sonne (Kreis + Strahlen) tagsüber, Mondsichel nachts; partly-cloudy = Sonne/Mond halb hinter Wolke; cloudy = aus überlappenden Kreisen/Rechteck gebildete Wolke; fog = 3 waagerechte Balken; drizzle = Wolke + 3 kurze senkrechte Striche; rain = Wolke + 3 lange senkrechte Linien; freezing-rain = Wolke + Linien mit kleinen Punkten; snow = Wolke + 3–5 Punkte/Kreise; showers = Wolke + schräge Linien; thunderstorm = Wolke + Blitzpolygon; unknown = neutrale Wolke (Fallback).
   Barrierefreiheit: Wenn decorative oder kein title: aria-hidden="true" und focusable="false". Sonst role="img" mit <title>{title}</title> als zugänglichem Namen.
2. Tests src/components/WeatherGlyph.test.tsx: rendert für alle 11 Kategorien ein <svg data-category=…>; clear/partly-cloudy unterscheiden sich zwischen Tag und Nacht (unterschiedliches Markup bzw. data-time); title wird als role="img" mit accessible name exponiert; ohne title ist das SVG aria-hidden.

Am Ende müssen Test, typecheck, lint und build grün sein.'

add_step "m2-04" "M2" "3.1 5.4 6.2" \
  "Hero und Nowcast-Komponenten mit Einheiten und Tests" \
'Gestalte die Kernaussagen der Wetterseite und ziehe sie in eigene Komponenten:

1. src/features/weather/Hero.tsx: Props { placeName: string; region?: string; current: CurrentWeather; today?: DailyPoint; timezone: string; settings: AppSettings }. Aufbau: Ort (h1), Region klein, große Temperatur (formatTemperature(current.temperature_2m, settings.temperature)) mit --text-hero, "Gefühlt wie …", Tageshoch/-tief aus today (formatTemperature), Wetterzustand über describeWeatherCode(current.weather_code, current.is_day === 1) als Text, WeatherGlyph category + isDay (Größe ca. 96). Tageszeit-Motiv rein dekorativ (CSS-Klasse day/night, kein Farbverlauf). Keine Farben außer Tokens.
2. src/features/weather/Nowcast.tsx: Props { points: MinutelyPoint[]; timezone: string; now?: number }. Nutzt describeNowcast(points) und zeigt: Aussage exakt nach §6.2/§3.1 (trocken: "In den nächsten 2 Stunden kein Niederschlag erwartet."; starts: "Niederschlag beginnt in ca. X Min." und falls stopsInMinutes "und zieht in ca. Y Min. wieder ab."; stops: "Niederschlag zieht in ca. X Min. ab."; ongoing: "Niederschlag hält in den nächsten 2 Stunden an." und falls stopsInMinutes "Niederschlag zieht in ca. Y Min. ab."). Dazu 8 Balken (role="list"/listitem oder SVG mit aria-hidden + Textalternative): Höhe relativ zum Maximum (min. 2px), Werte unter 0,1 mm als gestrichelte/leere Markierung, je Balken zugänglicher Text mit formatClock(time, timezone, settings.hour12) und mm-Wert. Kennzeichnung als "Nowcast (15-Minuten-Modell)".
3. src/features/weather/WeatherPage.tsx: Kopf/Hero-Bereich und den bisherigen Nowcast-Block durch diese Komponenten ersetzen; useSettings liefern die Einstellungen (API: { settings, update }). Überschriftenstruktur beibehalten (Abschnitt "Nowcast").
4. Tests: src/features/weather/Hero.test.tsx (zeigt Ort, Temperatur in °C, mit settings.temperature "f" in °F, "Gefühlt wie", Tageshoch/-tief, Wetterzustand-Label, Tag/Nacht-Glyph) und src/features/weather/Nowcast.test.tsx (alle vier Zustände inkl. starts mit anschließendem stops und ongoing mit stops; Balkenanzahl 8; kein "0,0 mm"-Rauschen in der Aussage). Bestehende WeatherPage-Tests müssen weiter grün sein.

Am Ende müssen alle genannten Tests, typecheck, lint und build grün sein.'

add_step "m2-05" "M2" "3.1 5.4 6.2" \
  "Stundenverlauf: Scroll-Leiste und SVG-Chart mit Umschalter" \
'Baue den Stundenverlauf als eigene Sektion mit zwei Darstellungen:

1. src/features/weather/HourlyStrip.tsx: Props { hours: HourlyPoint[]; timezone: string; settings: AppSettings }. Horizontale Scroll-Leiste (role="list", scroll-snap-type x mandatory, overflow-x auto, Tastatur/Scrollen möglich) mit allen 120 Stunden: Uhrzeit formatClock, WeatherGlyph (Kategorie aus weather_code + is_day), Temperatur formatTemperature, Niederschlagswahrscheinlichkeit in % (nur wenn nicht null). Feste Breite je Eintrag, keine abgeschnittenen Texte.
2. src/features/weather/HourlyChart.tsx: Props { hours: HourlyPoint[]; timezone: string; settings: AppSettings }. Umschalter als Feldgruppe (role="group" aria-label "Diagrammgröße") mit drei Buttons "Temperatur", "Niederschlag", "Wind" und aria-pressed. SVG-Diagramm mit d3-scale (scaleLinear/scaleTime oder Index-Skala) und d3-shape line/area: Temperatur als Linie (Einheit nach settings), Niederschlag als Balken der Wahrscheinlichkeit % plus Punkte/Linie der Menge in mm, Wind als Linie Windgeschwindigkeit plus dünnere Linie Böen. Klare Achsen mit formatClock-Beschriftung (ca. alle 12–24 h, nicht überlappend), dünne Hilfslinien (var(--muted-line)), Linien in var(--ink), Achsentext in var(--graphite), Hintergrund transparent/paper. SVG hat role="img" und aria-label mit einer prägnanten textlichen Zusammenfassung (z. B. Spannweite/Min/Max im gewählten Modus). Zusätzlich aufklappbare Datentabelle (<details><summary>Datentabelle</summary>…) mit Werten im 3-Stunden-Raster (20–40 Zeilen, formatClock, Temperatur, Regenwahrscheinlichkeit, Niederschlag, Wind, Böen). Keine NaN in SVG-Attributen (null-Werte überspringen, keine erfundenen Nullwerte).
3. src/features/weather/HourlySection.tsx: kombiniert Überschrift "Stundenverlauf" (h2), Modus-Umschalter des Charts und beide Darstellungen (Chart und Scroll-Leiste); auf schmalen Viewports bleibt beides nutzbar. In WeatherPage die bisherige rohe Stundenliste durch HourlySection ersetzen.
4. Tests src/features/weather/HourlySection.test.tsx: 120 Einträge in der Scroll-Leiste (role listitem), erster/letzter Zeitpunkt korrekt formatiert; Klick auf "Niederschlag" setzt aria-pressed und ändert das aria-label des Diagramms; Datentabelle lässt sich öffnen und enthält formatierte Werte; mit Stunden-Fixture inkl. null-Werten entstehen keine "NaN"-Strings im DOM.

Am Ende müssen Test, bestehende WeatherPage-Tests, typecheck, lint und build grün sein.'

add_step "m2-06" "M2" "3.1 5.4 6.2" \
  "10-Tage-Liste mit Tageszeilen-Band und aufklappbaren Tagesdetails" \
'Baue die 10-Tage-Vorhersage als interaktive Liste:

1. src/features/weather/DayDetails.tsx: Props { day: DailyPoint; hours: HourlyPoint[]; timezone: string; settings: AppSettings }. Zeigt Tagesdetails: vier Tageszeiten "Morgen" (06–11 Uhr), "Mittag" (12–14), "Abend" (15–20), "Nacht" (21–05) – aus den Stundenwerten desselben lokalen Kalendertags (getDayKey) passende Repräsentanten (Temperatur, Niederschlagswahrscheinlichkeit, Wind, Wetterzeichen) oder "keine Daten"; außerdem Regenmenge precipitation_sum, Wind max/Böen max, UV max, Sonnenaufgang/-untergang (formatClock) und Tageslänge (formatDuration). Nullwerte als "–" statt "null" oder "NaN".
2. src/features/weather/DailyRow.tsx: Props { day: DailyPoint; index: number; min: number; max: number; timezone: string; settings: AppSettings; nowSec: number; expanded: boolean; onToggle: () => void; detailsId: string; band?: React.ReactNode } (band ist ein optionaler Slot für spätere Unsicherheitsbänder). Kopf ist ein <button type="button" aria-expanded={expanded} aria-controls={detailsId}> mit: Tageslabel (formatDayLabel, für heute "Heute"/morgen "Morgen", sonst Wochentag; auf Deutsch), Datum (formatDate), WeatherGlyph, Niederschlagswahrscheinlichkeit max in %, Min/Max-Temperatur formatiert. Rechts eine Temperaturspanne als horizontale Linie auf gemeinsamer Skala min..max mit Punkten für Tagestief und Tageshoch (CSS/SVG, aria-hidden, da Werte im Text stehen). Wenn band übergeben ist, wird es innerhalb der Zeile gerendert. Enter/Leertaste werden durch den Button nativ unterstützt.
3. src/features/weather/DailyList.tsx: Props { days: DailyPoint[]; hours: HourlyPoint[]; timezone: string; settings: AppSettings; nowSec?: number; bands?: Record<string, React.ReactNode> } (bands optional, Schlüssel = getDayKey(day.time, timezone)). Rendert eine Liste (role="list") aller Tage mit DailyRow; Klick/Tastatur öffnet bzw. schließt die Details (aria-expanded, Region mit id=detailsId und role="region" aria-label "Details <Datum>"); mehrere Tage dürfen gleichzeitig offen sein. Gemeinsame Skala aus globalem Min/Max aller Tage. nowSec Standard: aktueller Tag aus days[0]? Nutze den übergebenen Wert oder Math.floor(Date.now()/1000) (für stabile Tests injizierbar).
4. In WeatherPage die bisherige Tagesliste durch DailyList ersetzen (Abschnitt "10-Tage-Vorhersage").
5. Tests src/features/weather/DailyList.test.tsx: 10 Zeilen; Klick auf erste Zeile öffnet Details (aria-expanded="true", Region sichtbar mit Regenmenge/Sonnenaufgang) und schließt beim zweiten Klick; Tastatur (focus + Enter) öffnet ebenfalls; "Heute"/"Morgen" erscheinen mit nowSec = Tagesbeginn des ersten Tages; kein "NaN"/"null" im DOM.

Am Ende müssen Test, bestehende Tests, typecheck, lint und build grün sein.'

add_step "m2-07" "M2" "3.1 5.4 6.2" \
  "Detailraster (Wind, Druck, Feuchte, Sicht, UV, Sonne, Mond) und Integration" \
'Ziehe die Detailwerte in ein eigenes Raster mit verständlichen Einheiten und zugänglichen Beschreibungen:

1. src/features/weather/DetailsGrid.tsx: Props { current: CurrentWeather; hourly: HourlyPoint[]; daily: DailyPoint[]; timezone: string; settings: AppSettings; nowMs?: number }. Sucht den nächsten Stundenwert zu current.time (Toleranz ±45 Min.) für Taupunkt, Sicht, UV-Index, Wolken (falls in current vorhanden, sonst Stundenwert) und zeigt:
   - Wind: aktueller Wind formatWind + Böen formatWind; Windrichtung als Label (windDirectionLabel) und Pfeil (Inline-SVG oder Zeichen) mit style transform: rotate(<windArrowRotation(deg)>deg), plus zugänglichem Text "Wind aus <Richtung>, weht nach <Gegenrichtung>" (Gegenrichtung = (deg + 180) % 360 über windDirectionLabel).
   - Luftdruck: pressure_msl in hPa plus pressureTrend(hourly pressure_msl, current pressure_msl, current.time) mit Label "steigend"/"fallend"/"stabil"/"unbekannt" und Delta (z. B. "+0,6 hPa in 3 h") falls vorhanden.
   - Relative Luftfeuchte in %; Taupunkt formatiert; Sicht in km (z. B. "12 km", null → "–"); UV-Index mit Stufe über uvCategory; Wolkenbedeckung in %.
   - Sonne: Sonnenaufgang/-untergang aus daily[0] (formatClock), Tageslänge daylight_duration und Sonnenscheindauer sunshine_duration mit formatDuration.
   - Mond: getMoonPhase(nowMs ?? Date.now()) mit deutschem Namen und Beleuchtung in % (gerundet).
   Jede Kachel ist ein semantischer Block (dl/dt/dd oder Liste) mit Label und Wert; keine Farbe als Bedeutungsträger.
2. In WeatherPage den bisherigen Detailbereich durch DetailsGrid ersetzen (Abschnitt "Details", h2). Die Abschnitte Luftqualität und Amtliche Warnungen bleiben vorerst funktional bestehen (Feinschliff in M5).
3. Settings: Einheitenwechsel (°C/°F, Wind, Niederschlag) muss die Werte im Hero und Detailraster sofort ändern, ohne Netzabruf (nur Anzeige).
4. Tests src/features/weather/DetailsGrid.test.tsx: mit Berlin-Fixture erscheinen die Labels Wind, Luftdruck, Luftfeuchte, Taupunkt, Sicht, UV-Index, Wolken, Sonnenaufgang, Sonnenuntergang, Tageslänge, Mondphase; Pfeil hat korrekte Rotation oder zugänglichen Text "Wind aus … weht nach …"; mit settings.temperature="f" erscheint Taupunkt in °F; fehlende Stundenwerte ergeben "–" statt "NaN"; UV-Stufe passend zum Index.

Am Ende müssen Test, bestehende WeatherPage-Tests, typecheck, lint und build grün sein.'

add_step "m2-08" "M2" "5.4 5.6" \
  "BottomSheet, Komponenten-Stile und Barrierefreiheits-Feinschliff" \
'Ergänze die gemeinsamen UI-Bausteine und die Barrierefreiheits-Grundlagen:

1. src/components/BottomSheet.tsx: Props { open: boolean; onClose: () => void; title: string; children: React.ReactNode }. Wenn open false: nichts rendern. Sonst Overlay + Panel (<div role="dialog" aria-modal="true" aria-labelledby={titleId}>), Titel als h2 mit id, Schließen-Button mit aria-label "Schließen". Escape schließt (onClose), Klick auf Overlay schließt, Fokus wandert beim Öffnen in das Panel (tabIndex -1 oder erster fokussierbarer), Tab bleibt im Panel gefangen (einfacher Fokus-Trap über keydown), beim Schließen kehrt der Fokus zum zuvor aktiven Element zurück. Kein Fokus-Leak, Hintergrund per CSS abgedunkelt (rgba mit Schwarz/Weiß bzw. Tokens, kein Farbton).
2. src/styles/components.css (in main.tsx nach global.css importieren): gemeinsame Stile für .btn/.btn-secondary (min-height/min-width 44px, 2px Rahmen, radius 0–2px, Invertierung bei hover/active, sichtbarer :focus-visible), .section (border-top: var(--border-section); padding-block), .label, .visually-hidden (nur für Screenreader), BottomSheet-Overlay/Panel (mobil von unten, Desktop zentriert, max-height 85dvh, overflow auto, safe-area-inset-bottom), reduzierte Bewegung respektieren. Keine Hex-Farben in components.css (nur var(--…), rgba(0,0,0,…), transparent, currentColor).
3. Prüfe alle interaktiven Elemente (NavTabs, Buttons, DailyRow-Button, HourlyChart-Umschalter) auf ≥ 44 px Touch-Ziel und sichtbaren Fokus; ergänze fehlende CSS-Regeln in layout.css/components.css.
4. Tests src/components/BottomSheet.test.tsx: geschlossen rendert nichts; offen zeigt role="dialog" mit accessible name = Titel; Escape ruft onClose; Klick auf Schließen-Button ruft onClose; Fokus liegt im Dialog; nach Schließen (rerender mit open=false) kehrt der Fokus auf den Auslöser-Button zurück.

Am Ende müssen Test, bestehende Tests, typecheck, lint und build grün sein.'

# -----------------------------------------------------------------------------
# M3 — Unsicherheit (ECMWF-Ensemble)
# -----------------------------------------------------------------------------
add_step "m3-01" "M3" "6.3 9.1" \
  "Ensemble-Domäne: Mitglieder sammeln, R-7-Quantile, Tagesaggregation, Regenwahrscheinlichkeit" \
'Implementiere die fachliche Berechnung der Prognoseunsicherheit ohne UI:

1. src/domain/uncertainty.ts (nutzt d3-array quantile oder eigene R-7-Implementierung; Ergebnisse müssen identisch zu d3-array quantile(sorted, p) sein):
   - collectMemberSeries(hourly, variable): sammelt alle Reihen, deren Schlüssel exakt variable oder variable + "_memberNN" ist (Reihenfolge: Basisreihe zuerst, dann numerisch nach Membernummer; keine anderen Schlüssel, "time" ignorieren). Rückgabe: (number | null)[][] mit den Originalwerten.
   - computeBand(values: number[]): MemberBand | null. MemberBand = { p10, p25, p50, p75, p90, n }. Filtert null/NaN/nicht-endliche Werte; leere Liste → null. Quantile p = 0.10, 0.25, 0.50, 0.75, 0.90 per linearer Interpolation (R-7: h = (n-1)*p, lo = floor(h), hi = ceil(h), Wert = sorted[lo] + (sorted[hi]-sorted[lo])*(h-lo)).
   - hourlyBands(series: (number|null)[][], times: number[]): Array<{ time: number; band: MemberBand | null }>: je Zeitindex gültige Werte über alle Mitglieder sammeln, computeBand.
   - aggregateDaily(times, memberSeries, timeZone, mode: "max"|"min"|"sum"): { days: string[]; members: (number|null)[][] }. Tagesgrenzen über getDayKey(time, timeZone) aus time.ts. days = sortierte eindeutige lokale Tage, die in times vorkommen. members[tagIndex][memberIndex]: für "max"/"min" das Maximum/Minimum der gültigen Werte dieses Mitglieds an diesem lokalen Tag; für "sum" die Summe der gültigen Werte (0 ist gültig, Regen bis 0,1 mm zählt). Keine gültigen Werte → null. Keine Division durch 0, keine erfundenen Werte.
   - dailyBands(times, memberSeries, timeZone, mode): Array<{ day: string; band: MemberBand | null }> über aggregateDaily + computeBand je Tag.
   - rainProbability(times, memberSeries, timeZone, thresholdMm = 1): Array<{ day: string; membersWithEvent: number; validMembers: number; probability: number | null }>: membersWithEvent = Mitglieder mit Tagessumme >= thresholdMm; validMembers = Mitglieder mit Tageswert != null (Nenner!), probability = relative Häufigkeit oder null bei validMembers 0. 0 mm ist ein gültiger Wert.
2. Tests src/domain/uncertainty.test.ts: bekannte kleine Reihen (z. B. [1,2,3,4,5] → p10 1.4, p25 2, p50 3, p75 4, p90 4.6; Abgleich mit d3-array quantile); null/NaN werden gefiltert und senken n; dynamische Mitgliederzahl (2, 3, 51 Reihen → n entsprechend, keine hartkodierte 51); alle null → null; 0 ist gültiger Niederschlagswert; Tagesaggregation max/min/sum über Europe/Berlin inkl. Sommerzeit-Übergangstag (23-h- bzw. 25-h-Tag) und über Australia/Sydney; Tagesgrenzen respektieren die Zeitzone (nicht UTC); rainProbability mit unterschiedlichem Nenner (z. B. 2 von 3 gültig, ein Mitglied null → validMembers 3, 1 Mitglied mit 0,4 → zählt nicht; Schwellenwert 1,0 exakt zählt); keine Division durch 0 (alle null → probability null); leere Eingaben.

Am Ende müssen Test, typecheck und lint grün sein.'

add_step "m3-02" "M3" "5.4 5.6 6.3" \
  "Unsicherheits-Diagramme: RangeChart und DailyBandBar (SVG, monochrom)" \
'Baue die Visualisierung der Quantilsbänder als reine SVG-Komponenten:

1. src/features/uncertainty/RangeChart.tsx: Props { points: Array<{ label: string; band: MemberBand | null; deterministic: number | null }>; unit: string; minLabel?: string; width?: number; height?: number; ariaLabel: string }. Zeichnet ein SVG (viewBox, responsive width 100%, role="img", aria-label, <title>):
   - helles Band p10–p90 (Fläche in var(--fog), ggf. Muster/Deckkraft),
   - dunkles Band p25–p75 (Fläche in var(--muted-line) oder Var-Tinte mit Muster),
   - Linie p50 (Median, var(--ink), durchgezogen),
   - gestrichelte Linie deterministischer Wert (var(--graphite), stroke-dasharray "3 3"),
   - x-Achse mit Tageslabels (nicht überlappend, ggf. jedes 2. Label), y-Achse mit 3–4 Gitterlinien und Werten mit Einheit, dünne Hilfslinien.
   Fehlende Bänder (band null) werden ausgelassen (Lücke, Linie unterbrochen) – niemals Nullwerte als 0 zeichnen. Keine NaN/Infinity in Attributen. Nutzt d3-scale für Skalen. Keine Farben außer var(--paper), var(--surface), var(--ink), var(--graphite), var(--fog), var(--muted-line), var(--line).
2. src/features/uncertainty/DailyBandBar.tsx: Props { band: MemberBand | null; min: number; max: number; unit: string; label: string }. Kompakte horizontale Leiste für eine Tageszeile: Skala min..max, dünner Ausläufer p10–p90, dunklerer Balken p25–p75, Punkt bei p50. role="img" mit aria-label, das die Werte textlich nennt (z. B. "25–75 %: 12 bis 15 °C · 10–90 %: 10 bis 17 °C"). band null → dezent "Unsicherheit nicht verfügbar" (oder leerer Platz mit aria-hidden), keine erfundenen Bänder.
3. Tests src/features/uncertainty/RangeChart.test.tsx: role="img" mit aria-label; enthält Pfade/Flächen für 10–90-%-Band, 25–75-%-Band, Median und gestrichelte deterministische Linie (z. B. via data-role oder stroke-dasharray); mit band null für einen Punkt entsteht kein "NaN"/"Infinity" und keine Fläche für diesen Punkt; deterministischer Wert null wird nicht als 0 gezeichnet; DailyBandBar zeigt Textalternative mit gerundeten Werten und bei band null keine Zahlenbänder.

Am Ende müssen Test, typecheck, lint und build grün sein.'

add_step "m3-03" "M3" "3.1 6.3 7.3" \
  "Unsicherheitspanel: Lazy-Abruf, Umschalter, Bänder in Tageszeilen und Fehlerzustände" \
'Integriere das Ensemble in die Wetterseite:

1. src/features/uncertainty/UncertaintyPanel.tsx: Props { place: Pick<Place, "id" | "latitude" | "longitude">; forecast: ForecastData; enabled: boolean; settings: AppSettings }. Nutzt useEnsemble(place, { enabled }) (vorhandener Hook; lies seine Signatur). Nachladen: Das Panel wird erst aktiviert, wenn enabled true ist (WeatherPage startet den Ensemble-Abruf nach dem ersten Paint verzögert per useEffect: requestIdleCallback mit Fallback setTimeout(…, 0); Timeout wird beim Unmount gecancelt). Solange es nicht aktiviert ist oder lädt: Skeleton mit fester Höhe und Text "Ensemble wird geladen …". Fehler ohne Daten: "Unsicherheit derzeit nicht verfügbar" + Button "Ensemble erneut versuchen" (refetch), Kernprognose bleibt. Daten alter als 12 h (aus dataUpdatedAt) → deutlicher Hinweis "Ensemble-Daten sind älter als 12 Stunden und möglicherweise veraltet." und Kennzeichnung als veraltet. Fehlende/null-Bänder → "Für diesen Zeitraum liegen keine Ensembledaten vor."
2. Inhalt bei Daten: Überschrift "Wie sicher ist die Vorhersage?"; Umschalter als Feldgruppe mit drei Optionen "Temperatur max", "Temperatur min", "Niederschlag 24 h" (aria-pressed). Berechne mit domain/uncertainty.ts aus denselben Mitgliederreihen und timezone:
   - Temperatur: Tagesbänder (mode max bzw. min) der nächsten 10 Tage; deterministischer Vergleich aus forecast.daily (temperature_2m_max/min). RangeChart mit Einheit (settings bzw. °C/°F: Achtung – Skalenwerte in °C, Anzeige-Umrechnung konsistent; am einfachsten Werte vor Übergabe in die Anzeigeeinheit umrechnen, aber achsenkonform) und „Tageszeile je Tag“: "25–75 %: a–b °C · 10–90 %: c–d °C".
   - Niederschlag 24 h: Tagessummen-Bänder (mode sum) plus je Tag "≥ 1 mm: x von n (y %)" aus rainProbability (x = membersWithEvent, n = validMembers, y gerundet; null → "–").
   - Textzeile/Hinweis: "<n> Mitglieder des ECMWF-Ensembles; Bänder sind Quantile der Mitglieder, keine garantierte Eintrittswahrscheinlichkeit. Unsicherheit wächst mit dem Vorhersagezeitraum." (n dynamisch aus den Daten, z. B. 3 bei der Test-Fixture, 51 live) und ein Link "Mehr zur Unsicherheit" zu "#/info/unsicherheit".
3. Bänder in den Tageszeilen: WeatherPage übergibt DailyList eine bands-Map (Schlüssel getDayKey(day.time, timezone)), die für jeden Tag eine DailyBandBar mit dem 25–75/10–90-Band der Tageshöchsttemperatur enthält, sobald Ensemble-Daten vorliegen. Ohne Daten keine Bänder.
4. In WeatherPage das Panel als Abschnitt "Unsicherheit" einbinden; Ensemble-Ausfall darf die Wetterseite nicht stören. Bestehende WeatherPage-Tests ggf. um den Ensemble-Handler/Abort-Verhalten anpassen, ohne Prüfaussagen zu entfernen.
5. Tests src/features/uncertainty/UncertaintyPanel.test.tsx: Berlin-Fixture + MSW (Forecast + Ensemble-Fixture mit 3 Mitgliedern); Panel zeigt nach Laden "<n> Mitglieder des ECMWF-Ensembles" mit n=3, Bänder (role img), Umschalten auf "Niederschlag 24 h" zeigt "≥ 1 mm: x von n (y %)", Umschalten auf "Temperatur min" ändert die Tageswerte; 500 auf Ensemble → "Unsicherheit derzeit nicht verfügbar" und Button; Klick auf Retry mit danach erfolgreichem Handler lädt Daten; Kernaussagen der Wetterseite (Hero/Nowcast) bleiben in allen Fällen sichtbar; bei Fehler keine erfundenen Bänder.

Am Ende müssen Test, bestehende Tests, typecheck, lint und build grün sein.'

add_step "m3-04" "M3" "3.1 6.3" \
  "Erklärungsseite #/info/unsicherheit und Bottom-Sheet-Kurzfassung" \
'Ersetze den Platzhalter für die Unsicherheits-Erklärung durch echte Inhalte:

1. src/features/uncertainty/InfoPage.tsx: eigenständige Seite mit h1 "Unsicherheit der Vorhersage verstehen", kurzer Einleitung und klar strukturierten Abschnitten (h2): "Was ist ein Ensemble?" (51 Mitglieder des ECMWF-IFS-Ensembles, gleiche Ausgangslage, leicht variierte Startbedingungen/Modellannahmen; Open-Meteo Ensemble API, Modell ecmwf_ifs025, 0,25°), "Was bedeuten 25–75 % und 10–90 %?" (50 % bzw. 80 % der Mitglieder liegen innerhalb des Bands; Beispiel in Worten), "Warum weichen die Linien voneinander ab?" (Unsicherheit wächst mit Vorhersagezeitraum; deterministische Linie kann ein anderes Modell/den Best-Match verwenden), "Warum steht beim Regen x von n?" (Anteil der gültigen Mitglieder mit Tagessumme ≥ 1 mm; Nenner ist die Zahl gültiger Mitglieder), "Was das Modell nicht abbildet" (lokale Gewitter, Modellfehler, gemeinsame systematische Fehler; Ensembles streuen oft zu wenig/Underdispersion; Quantile sind keine Garantien). Abschnitt "Grenzen" und Quellenangabe mit Link auf https://open-meteo.com/ (Open-Meteo, CC BY 4.0). Zurück-Link zu "#/" ("Zurück zum Wetter").
2. Kurzfassung als BottomSheet: In WeatherPage oder UncertaintyPanel ein Button "Was bedeutet das?" (bzw. "Unsicherheit kurz erklärt"), der das vorhandene BottomSheet mit einer kompakten Fassung (3–4 Sätze: Ensemble, Bänder, keine Garantie) und einem Link "Ausführlich erklärt" auf "#/info/unsicherheit" öffnet.
3. Router: Route "/info/unsicherheit" rendert InfoPage (bestehende Platzhalter-Zuordnung ersetzen).
4. Tests src/features/uncertainty/InfoPage.test.tsx: rendert InfoPage über MemoryRouter (oder direkt) und prüft alle Abschnittsüberschriften, zentrale Begriffe ("51", "25–75 %", "10–90 %", "x von n", "Underdispersion" oder "streuen oft zu wenig", "keine Garantie"), Quellenlink mit href="https://open-meteo.com/", Zurück-Link mit href="#/"; Route "/info/unsicherheit" rendert InfoPage (createMemoryRouter mit routes). Zusätzlich ein Test (z. B. in derselben Datei oder UncertaintyPanel.test.tsx), dass "Was bedeutet das?" das Dialog-Sheet mit Link auf "#/info/unsicherheit" öffnet und Escape es schließt.

Am Ende müssen Test, bestehende Tests, typecheck, lint und build grün sein.'

add_step "m3-05" "M3" "6.3 7.3 7.5 9.2" \
  "Ensemble-Persistenz, Offline-Verhalten und Ortswechsel-Tests" \
'Härte den Unsicherheitsbereich gegen Cache-, Offline- und Ortswechsel-Fälle:

1. Prüfe/ergänze die Ensemble-Anbindung: useEnsemble nutzt useCachedQuery mit kind "ensemble", Query-Key ["ensemble", lat, lon], enabled erst wenn true, staleTime 6 h, gcTime 24 h; erfolgreicher Abruf wird mit timezone in IndexedDB geschrieben (cache.ts), beim Mount wird der persistierte Stand hydriert (setQueryData mit updatedAt = fetchedAt). Schreibfehler dürfen die Anzeige nicht verhindern. Bei Ortswechsel (andere lat/lon/id) werden alte Anfragen abgebrochen (AbortSignal) und alte Daten nicht unter dem neuen Ort angezeigt.
2. Tests src/features/uncertainty/UncertaintyPanel.cache.test.tsx:
   a) Persistenz/Offline: writeCache("ort-1", "ensemble", ensembleFixture, { timezone: "Europe/Berlin" }) vor dem Rendern; Systemzeit per vi.spyOn(Date, "now") auf den Schreibzeitpunkt + 13 h setzen; MSW-Handler für Ensemble liefert 503 oder Netzwerkfehler; Panel zeigt trotzdem Bänder aus dem Cache und den Veraltet-Hinweis ("älter als 12 Stunden"). (Date.now-Spy danach zurücksetzen.)
   b) Frischer Cache: Schreibzeitpunkt + 1 h, Netzwerkfehler → Bänder sichtbar, KEIN Veraltet-Hinweis.
   c) Quota-/Schreibfehler: cache.ts Schreiben wirft (z. B. vi.spyOn auf IDBObjectStore.prototype.put oder Modul-Mock) → Panel zeigt Daten normal, kein Absturz.
   d) Ortswechsel: Zuerst Ort A mit Cache-Daten A rendern (Netzfehler), dann dieselbe Komponente mit Ort B und anderen Ensemble-Daten B rendern → sichtbar sind die B-Werte, keine A-Bänder; laufende Anfrage von A wird abgebrochen (AbortError wird nicht als Fehler angezeigt).
3. Falls die Umsetzung Abweichungen in queries.ts/cache.ts erfordert, ändere sie minimal und halte alle bestehenden Tests (insbesondere src/api/queries.test.ts, src/api/cache.test.ts) grün.

Am Ende müssen alle genannten Tests, typecheck, lint und build grün sein.'

# -----------------------------------------------------------------------------
# M4 — Großes Wetterbild (Karte)
# -----------------------------------------------------------------------------
add_step "m4-01" "M4" "6.7 5.5" \
  "Karten-Konfiguration: Layer-Katalog, WMS-URL-Helfer und Capabilities-Parser" \
'Baue die fachliche Grundlage der Kartenansicht ohne UI und ohne Netzabruf:

1. src/features/map/layers.ts: Typen MapLayerId = "lage" | "temperatur" | "wind" | "regen" | "radar" | "satellit" | "warnungen"; MapLayer { id: MapLayerId; title: string; description: string; region: "europa" | "deutschland"; wmsLayers: Array<{ layer: string; style: string }>; stepMinutes: number (0 = nur aktueller Stand/keine Zeitleiste); maxFrames: number (24); maxZoom: number; legend: Array<{ label: string; hint?: string; pattern: "solid" | "dashed" | "dots" | "stripes" }>; monoNote?: string }. Exportiere LAYER_ORDER: MapLayerId[] und LAYERS: Record<MapLayerId, MapLayer> mit dem Katalog aus der Tabelle in §6.7:
   - lage: "Wetterlage", region "europa", wmsLayers [{ layer: "dwd:Icon-eu_reg00625_fd_sl_QFF", style: "icon-eu_reg00625_fd_sl_qff_isolines" }, { layer: "dwd:Icon-eu_reg00625_fd_sl_TOTPREC03H", style: "icon-eu_reg00625_fd_sl_totprec03h_lawa" }], stepMinutes 180, maxFrames 24, Legende u. a. "Isobaren (Bodendruck, hPa)" Muster solid, "Niederschlag 3 h (mm)" Muster stripes; monoNote "Isobaren bleiben als Linien erhalten; Niederschlagsflächen in Graustufen mit Musterlegende."
   - temperatur: "Temperatur 2 m", "dwd:Icon_reg025_fd_sl_T2M"/"icon_reg025_fd_sl_t2m_wmc_isoarea", europa, stepMinutes 360.
   - wind: "Wind 10 m", "dwd:Icon_reg025_fd_sl_UV10M"/"icon_reg025_fd_sl_uv10m_wmc_windbarbs", europa, stepMinutes 360.
   - regen: "Niederschlag", "dwd:Icon-eu_reg00625_fd_sl_TOTPREC03H"/"icon-eu_reg00625_fd_sl_totprec03h_lawa", europa, stepMinutes 180.
   - radar: "Radar (Deutschland)", "dwd:Niederschlagsradar"/"niederschlagsradar", region "deutschland", stepMinutes 5.
   - satellit: "Satellit", "dwd:Satellite_meteosat_1km_euat_rgb_day_hrv_and_night_ir108_3h"/"raster", europa, stepMinutes 180, monoNote "RGB-Tag/Nacht-IR nur in Graustufen; nur so weit monochrom lesbar."
   - warnungen: "Warnungen (Deutschland)", "dwd:Warnungen_Gemeinden_vereinigt"/"Warnungen_Landkreise", region "deutschland", stepMinutes 0, maxFrames 1.
   maxZoom sinnvoll begrenzen (z. B. 7–8); jede Legende hat mindestens 2 Einträge mit deutschem Label; radar/warnungen sind erkennbar als Deutschland-Layer (region).
2. src/features/map/wms.ts: 
   - lonLatToWebMercator(lon, lat): [x, y] in EPSG:3857 (x = R * lon * PI/180, y = R * ln(tan(PI/4 + lat*PI/360)), R = 6378137; keine externen Libs).
   - buildWmsGetMapUrl({ wmsLayer, style, bbox3857: [minx, miny, maxx, maxy], width = 512, height = 512, timeSec }: { wmsLayer: string; style: string; bbox3857: [number, number, number, number]; width?: number; height?: number; timeSec?: number | null }): string. WMS 1.1.1 mit service=WMS, version=1.1.1, request=GetMap, layers, styles, format=image/png, transparent=true, srs=EPSG:3857, bbox=minx,miny,maxx,maxy (Reihenfolge, 6 Nachkommastellen), width, height, optional time als ISO-UTC (new Date(timeSec*1000).toISOString()). Basis-URL aus src/api/endpoints.ts (DWD-WMS, per VITE_DWD_WMS_URL überschreibbar); codiere die Query-Werte sauber.
   - buildWmsCapabilitiesUrl(): string (service=WMS, version=1.1.1, request=GetCapabilities auf derselben Basis).
   - europeBbox3857(): [number, number, number, number] für ca. lon -25..45, lat 34..72; germanyBbox3857 analog; projectBbox(lonMin, latMin, lonMax, latMax).
3. src/features/map/capabilities.ts: WmsLayerMeta { name: string; title: string; styles: string[]; times: number[] (UTC-Epoch-Sekunden, sortiert, dedupliziert) }. parseWmsCapabilities(xml: string): Map<string, WmsLayerMeta> (Schlüssel = Name exakt wie im XML, z. B. "dwd:Icon-eu_reg00625_fd_sl_QFF"). Nutze DOMParser("text/xml") (Browser/jsdom); namespace-unabhängig (localName bzw. getElementsByTagNameNS("*", …)). Für jedes Layer-Element (auch verschachtelte): direkte Kind-Elemente Name, Title, Style>Name, Dimension mit name="time" (case-insensitiv). Zeitwerte: entweder kommagetrennte ISO-Zeitstempel oder Bereich start/ende/schritt (z. B. "2026-12-21T06:00:00.000Z/2026-12-27T12:00:00.000Z/PT1H"); parse ISO-Dauern PnDTnHnMnS (mind. H/M/S und Tage) und erzeuge die Zeitpunkte inklusive Start und Ende; Sicherheitsgrenze max. 5000 Werte je Layer; ungültige/fehlende Dimension → times []. Parser-Fehler (kein capabilities/ExceptionReport) → leeres Map oder Fehler klar werfen (DataFormatError); keine endlosen Schleifen (Intervall 0 abbrechen).
4. Tests src/features/map/wms.test.ts (new URL(url).searchParams: request=GetMap, version=1.1.1, layers, styles, srs=EPSG:3857, bbox-Reihenfolge/Format, width/height=512, transparent, format=image/png, time als ISO wenn gesetzt und nicht wenn null; Capabilities-URL; Mercator: (0,0) → (0,0), lon 180 → ca. 20037508.34, lat 85.05 → ca. 20037508) und src/features/map/capabilities.test.ts (Fixture mit mehreren Layern, verschachtelten Layern und Namespaces; Bereichs-Dimension PT1H, PT3H, PT6H, PT5M über kleine Zeiträume exakt expandiert; Komma-Liste; Layer ohne time → times []; mehrere Styles; Titel mit Umlauten; ExceptionReport/ungültiges XML führt zu Fehler oder leerem Ergebnis ohne Exception).

Am Ende müssen beide Testdateien, typecheck und lint grün sein.'

add_step "m4-02" "M4" "6.7 7.3 7.4" \
  "Zeitleisten-Berechnung und Capabilities-Hook mit 30-Minuten-Cache" \
'Berechne verfügbare Zeitschritte und lade WMS-Metadaten:

1. src/features/map/timeline.ts:
   - snapToStep(timeSec: number, stepMinutes: number): number = Math.round(timeSec / (stepMinutes*60)) * (stepMinutes*60) für stepMinutes > 0, sonst timeSec.
   - nearestFrameIndex(times: number[], nowMs: number): number: Index des Werts mit kleinster Differenz zu nowMs/1000; bei Gleichstand der frühere; leere Liste → -1.
   - computeTimeline(metasPerLayer: WmsLayerMeta[][], stepMinutes: number, nowMs: number, maxFrames = 24): number[]: Für jede übergebene Layer-Metas-Liste die Zeiten sammeln (leere times ignorieren; Listen ohne Layer oder ganz ohne Zeiten → insgesamt []). Zeiten je Layer auf das Raster snapToStep snappen und deduplizieren; Schnittmenge über alle beteiligten Layer (nur Zeitschritte, die jeder Layer anbietet). Sortiert aufsteigen. Wenn mehr als maxFrames: Fenster um "jetzt" bilden: idx = nearestFrameIndex(alle, nowMs); start = min(max(0, idx - 1), len - maxFrames); return slice(start, start + maxFrames). So bleiben bei Radar (5-min-Raster, Vergangenheit) die letzten maxFrames Schritte (ca. 2 h) und bei Forecast-Layern ca. 24 Folgeschritte rund um jetzt. maxFrames < 1 → [].
   - findNearestIndex exportieren für die UI ("Jetzt"-Button).
2. src/features/map/useLayerCapabilities.ts: lokaler Cache (localStorage-Schlüssel "wetter.wmscaps.v1:<layerId>", Inhalt JSON { fetchedAt, metas } nur für die von layer.wmsLayers benötigten Layer; TTL 30 min = 1_800_000 ms). Hook useLayerCapabilities(layer: MapLayer) nutzt useQuery: queryKey ["wms-caps", layer.id], staleTime 30 min, gcTime 24 h, retry 1. queryFn: Wenn localStorage-Eintrag frisch (< 30 min) → direkt metas zurückgeben (kein Netz). Sonst fetch(buildWmsCapabilitiesUrl(), { signal }) mit eigenem 20-s-Timeout (AbortController; bei Timeout NetworkError/Timeout-Fehler werfen), HTTP-Fehler → HttpError aus src/api/http.ts, Text lesen, parseWmsCapabilities, benötigte Metas in Katalogreihenfolge von layer.wmsLayers extrahieren (fehlende Layer weglassen), in localStorage speichern (try/catch: Quota/Privacy-Fehler ignorieren), zurückgeben. Rückgabe: { metas: WmsLayerMeta[]; isLoading: boolean; error: unknown; refetch: () => void; isFetching: boolean }. Wenn metas leer nach erfolgreichem Laden → Aufrufer zeigt "Layer derzeit nicht verfügbar"; hier kein Crash.
3. Fixtures/Handlers: In src/test/fixtures.ts eine kleine Capabilities-XML (wmsCapabilitiesXml) mit den Layern dwd:Icon-eu_reg00625_fd_sl_QFF, dwd:Icon-eu_reg00625_fd_sl_TOTPREC03H, dwd:Niederschlagsradar und dwd:Warnungen_Gemeinden_vereinigt samt time-Dimensionen (z. B. 3-h-Raster über 2 Tage, Radar 5-min-Schritte) ergänzen; in src/test/handlers.ts einen MSW-Handler für die WMS-GetCapabilities-URL (Default: XML, HTTP 200, Content-Type application/xml; per Test überschreibbar).
4. Tests src/features/map/timeline.test.ts: Schnittmenge zweier Layer (nicht gemeinsame Zeiten fallen weg), Snapping (z. B. stündliche auf 3-h-Raster), Schnittmenge leer → [], Radar-Fenster: 40 5-min-Schritte, now am Ende → letzte 24; Vorhersage: 40 3-h-Schritte, now in der Mitte → start = idx-1, max. 24; nearestFrameIndex (exakt, davor/danach, Gleichstand, leere Liste → -1); maxFrames 0 → []. src/features/map/useLayerCapabilities.test.tsx: QueryClientProvider + MSW: lädt und parsed Metas für "lage" (2 Layer in Katalogreihenfolge), setzt localStorage; zweiter Mount innerhalb 30 min löst keinen weiteren Request aus (Handler-Zähler); HTTP 500 → error und refetch lädt erfolgreich nach; abgelaufener Cache (fetchedAt manipuliert) → neuer Request.

Am Ende müssen beide Testdateien, typecheck und lint grün sein.'

add_step "m4-03" "M4" "5.5 6.7 7.6" \
  "BigPictureMap mit MapLibre (dynamischer Import), monochromem Style und WMS-Rasterquellen" \
'Baue die eigentliche Kartenkomponente, aber noch ohne Seitenintegration:

1. src/features/map/webgl.ts: supportsWebGL2(): boolean – erzeugt ein Canvas und prüft getContext("webgl2") in try/catch; gibt bei Fehler false zurück. (In jsdom testbar per Mock.)
2. src/features/map/mapStyle.ts: 
   - recolorStyle(style: unbekanntes Style-JSON, dark: boolean): StyleSpecification (oder kompatibles Objekt): erzeugt eine tiefe Kopie (Original nicht mutieren) und färbt alle Layer monochrom ein: background → Papier; fill-Layer mit Wasser/hervorgehobenen Flächen (source-layer/ id enthält "water") → --fog; sonstige fills → --surface/--paper mit geringer Deckkraft; line-Layer → --graphite/--muted-line; symbol-Layer → text-color --ink, text-halo-color --paper; raster-Layer wie belassen. Nutze die dunklen Token-Werte, wenn dark true (die Hex-Werte dürfen hier als Konstanten aus §5.2 stehen, da Canvas-Styles keine CSS-Variablen lesen). Unbekannte Strukturen robust durchreichen (nur bekannte Felder anfassen, niemals werfen).
   - fetchBasemapStyle(dark: boolean, signal?: AbortSignal): Promise<StyleSpecification>: holt den OpenFreeMap-Style von endpoints.mapStyleUrl (VITE_MAP_STYLE_URL, Standard https://tiles.openfreemap.org/styles/positron) mit 15-s-Timeout; bei Fehler Rückfall auf einen minimalen eigenen Style (background paper + leerer sources/layers-Liste), damit die Karte mit WMS-Layern trotzdem nutzbar bleibt. Ergebnis mit recolorStyle monochromisieren.
3. src/features/map/BigPictureMap.tsx: default exportierte React-Komponente (für React.lazy). Props { layer: MapLayer; frameTimeSec: number | null; place: { name: string; latitude: number; longitude: number }; dark: boolean; onLayerError?: (message: string) => void; onReady?: () => void }. WICHTIG: MapLibre wird NUR hier dynamisch geladen: `const maplibregl = await import("maplibre-gl")` und `import "maplibre-gl/dist/maplibre-gl.css"` innerhalb dieses Moduls (statischer CSS-Import hier ist ok, da das Modul nur als Lazy-Chunk geladen wird). Initialisierung in useEffect (async, mit Abbruch-Flag bei Unmount): Style über fetchBasemapStyle; Karte in Container-div mit attributionControl: { compact: false } (Attribution "OpenFreeMap © OpenMapTiles · Data from OpenStreetMap" sichtbar; MapLibre-eigene Attribution nicht verstecken), center ca. [10.5, 50.5], zoom ca. 3.6 (Europa), attributionControl ergänzen. Für jeden Eintrag in layer.wmsLayers eine Rasterquelle (type "raster", tiles: [buildWmsGetMapUrl({ wmsLayer, style, bbox3857: [Platzhalter?] })]) – verwende die WMS-URL mit width=512,height=512 und time=frameTimeSec; da MapLibre bei Rasterquellen {bbox-epsg-3857} in tiles-URLs ersetzt, baue die URL mit bbox-Platzhalter (z. B. buildWmsGetMapUrl mit bbox3857 als String "{bbox-epsg-3857}") oder aktualisiere die tiles-URL bei jedem frameTimeSec per source.setTiles([...]). Wähle einen geradlinigen Weg, der auch bei Zeitwechsel funktioniert. Layer als raster mit paint { "raster-saturation": -1, "raster-contrast": 0.15, "raster-opacity": ca. 0.75 } hinzufügen (Reihenfolge: layering wie layer.wmsLayers). Standortmarkierung als Marker/HTML-Element (Kreis) an place-Koordinaten, wenn vorhanden. Fehler: map.on("error", …) → onLayerError("Layer derzeit nicht verfügbar") (nicht mehrfach spammen); wenn Initialisierung/WebGL wirft → onLayerError("Karte konnte nicht geladen werden.") und Komponente rendert einen Hinweis statt Crash. Aufräumen: map.remove() bei Unmount. frameTimeSec-Änderung: Quelle(n) mit neuer Zeit aktualisieren (setTiles oder URL-Update), ohne die Karte neu zu erzeugen. Container hat data-testid="big-picture-map" und feste Mindesthöhe (CSS), flexibel.
4. Tests: src/features/map/mapStyle.test.ts (recolorStyle liefert monochrome Farben für Hintergrund/Wasser/Linien/Symbole, Original unverändert, dunkle Variante nutzt dunkle Töne, fremde Layer-Typen bleiben erhalten ohne Exception) und src/features/map/BigPictureMap.test.tsx mit vi.mock("maplibre-gl", …) (Mock-Klasse mit addSource/addLayer/getSource/setTiles/on/remove/addControl/once und Map-Instanz; fetch für Style per vi.stubGlobal gemockt): Rendert Container; addSource wird für beide "lage"-Layer mit tiles-URLs aufgerufen, die request=GetMap, layers=dwd%3A…, styles=…, srs=EPSG:3857, time=<ISO> und width/height=512 enthalten; raster-Layer haben raster-saturation -1; Wechsel von frameTimeSec ruft setTiles mit neuer time auf, ohne neues Map-Objekt; Unmount ruft remove; ein "error"-Event ruft onLayerError; Fehler beim Style-Fetch ändert nichts am erfolgreichen Kartenbau (Fallback-Style); fehlgeschlagene Initialisierung zeigt Hinweis. Bestehende Tests dürfen MapLibre nicht importieren.

Am Ende müssen beide Testdateien, typecheck, lint und build grün sein.'

add_step "m4-04" "M4" "5.5 5.6 6.7" \
  "Karten-Bedienelemente: LayerChips, Zeitleiste und Legende" \
'Baue die barrierefreien Karten-Bedienelemente:

1. src/features/map/LayerChips.tsx: Props { current: MapLayerId; onSelect: (id: MapLayerId) => void }. <nav aria-label="Kartenlayer"> mit Buttons in LAYER_ORDER: Titel (LAYERS[id].title), aria-pressed={id === current}, min. 44 px Touch-Ziel, bei region "deutschland" zusätzlich sichtbarer Hinweis "Deutschland" (aria-hidden Badge oder Text im Button, damit der zugängliche Name ihn enthält). Keine Farbcodierung.
2. src/features/map/Timeline.tsx: Props { times: number[]; index: number; playing: boolean; reducedMotion: boolean; timezone: string; hour12: boolean; onIndexChange: (i: number) => void; onTogglePlay: () => void; onNow: () => void }. Enthält:
   - Zeitanzeige des aktuellen Schritts (formatDateTime(times[index], timezone, hour12)) mit aria-live="polite".
   - <input type="range" min=0 max={times.length-1} step=1 value={index} aria-label="Zeitschritt" aria-valuetext={formatierte Zeit} onChange> (Pfeiltasten/Home/End nativ, Touch-Ziel ausreichend groß).
   - Buttons "Vorheriger Zeitschritt" / "Nächster Zeitschritt" (aria-label, disabled an den Rändern), "Jetzt" (springt zum nächsten Schritt zu jetzt).
   - Play/Pause-Button: Label "Abspielen" bzw. "Pause", aria-pressed={playing}, disabled wenn reducedMotion true oder times.length < 2. Play startet nie automatisch (nur Klick).
   Bei times.length === 0 rendert die Komponente nichts.
3. src/features/map/Legend.tsx: Props { layer: MapLayer }. Button "Legende" mit aria-expanded/aria-controls; aufgeklappt Liste der layer.legend-Einträge: Musterfeld (CSS-Klasse für solid/dashed/dots/stripes, monochrom, aria-hidden) + Label + optionaler Hinweis. Zeigt layer.monoNote (falls vorhanden) und bei region "deutschland" den Hinweis "Nur für Deutschland verfügbar". Keine Farben außer Tokens.
4. src/features/map/map.css: Stile für Chips, Zeitleiste, Legendenmuster (repeating-linear-gradient / radial-gradient mit currentColor/var(--ink) auf transparent), Kartencontainer-Höhe (z. B. min-height 60dvh, mobil 55dvh), Rahmen, Fokus, Safe-Area; nur Tokens/currentColor/transparent.
5. Tests src/features/map/LayerChips.test.tsx (alle 7 Layer-Buttons, aria-pressed nur am aktiven, "Deutschland"-Hinweis bei radar/warnungen, Klick ruft onSelect mit id), src/features/map/Timeline.test.tsx (Range-Input mit aria-label "Zeitschritt" und aria-valuetext, Schritt-Buttons deaktiviert an den Rändern und rufen onIndexChange(…), "Jetzt" ruft onNow, Play-Button heißt "Abspielen"/"Pause", ist bei reducedMotion=true oder nur einem Zeitschritt deaktiviert, Klick ruft onTogglePlay; leere times → nichts gerendert) und src/features/map/Legend.test.tsx (Standard eingeklappt, Klick öffnet Einträge inkl. Muster-Klassen, monoNote und Deutschland-Hinweis bei radar).

Am Ende müssen die drei Testdateien, typecheck, lint und build grün sein.'

add_step "m4-05" "M4" "4.1 4.3 6.7 7.6" \
  "MapPage: Layer-/Zeitsteuerung, Play-Schleife, Lazy-Loading und Fehlerzustände" \
'Ersetze den Karten-Platzhalter durch die vollständige Seite und integriere sie lazy:

1. src/features/map/useReducedMotion.ts: Hook, der window.matchMedia("(prefers-reduced-motion: reduce)") auswertet (fehlendes matchMedia → false), auf Änderungen reagiert (addEventListener mit Fallback addListener) und boolean liefert.
2. src/features/map/MapPage.tsx (default export): 
   - Route-Parameter :layer (optional); unbekannter oder fehlender Wert → <Navigate to="/karte/lage" replace />. Aktiver Layer aus LAYERS. useNavigate für Layerwechsel (Klick auf LayerChip → navigate("/karte/" + id)).
   - useLayerCapabilities(layer) liefert metas; Zeitleiste per useMemo: computeTimeline(metas.map(m => [m]), layer.stepMinutes, Date.now(), layer.maxFrames); bei layer.stepMinutes === 0 keine Zeitleiste (frameTimeSec = null, Hinweis "Aktueller Stand"). Während capabilities laden: Text "Zeitschritte werden geladen …". Fehler: "Layer derzeit nicht verfügbar" + Button "Erneut versuchen" (refetch). Die Karte bleibt in diesem Fall mit Basiskarte nutzbar.
   - frameIndex-State; bei Layerwechsel oder neu geladenen metas auf nächsten Frame zu jetzt setzen (nearestFrameIndex(times, Date.now())); bei Layerwechsel außerdem playing=false.
   - Wiedergabe: solange playing && !reducedMotion && timeline.length > 1 läuft ein Intervall (z. B. 5-min-Radar 500 ms, sonst 1000 ms), das frameIndex um 1 erhöht und beim Erreichen des letzten Schritts stoppt (setPlaying(false)); maximal timeline.length Schritte (≤ maxFrames = 24) pro Durchlauf. Nächsten Frame vorladen: new Image().src = WMS-GetMap-URL des Folgeschritts (nur wenn vorhanden; Fehler ignorieren). Effekt-Cleanup stoppt Intervall bei Layer-/Zeitwechsel und Unmount. Bei reducedMotion wird nie automatisch gestartet.
   - Karte: React.lazy(() => import("./BigPictureMap")) mit <Suspense fallback={<p>Karte wird geladen …</p>}>. Vor dem ersten Mounten supportsWebGL2() prüfen (einmal im State); false oder onLayerError → Rückfall auf <MapFallback layer frameTimeSec />. BigPictureMap erhält layer, frameTimeSec (times[frameIndex] oder null), place des aktiven Orts (aus usePlaces; fehlender aktiver Ort → neutraler Platzhalter ohne Marker, z. B. Deutschland-Mitte), dark (useSettings/Theme: prefers-color-scheme bei "system" bzw. settings.theme === "dark"; einfach: settings.theme === "dark" || (settings.theme === "system" && matchMedia dunkel)), onLayerError → MapFallback.
   - Kopf: Link zurück ("Zurück zum Wetter" → "/"), h1 "Großes Wetterbild", LayerChips, Legende, Timeline (nur wenn timeline.length > 0, mit index, playing, reducedMotion, timezone des aktiven Orts oder "Europe/Berlin", hour12 aus settings, onIndexChange setzt frameIndex, onTogglePlay, onNow: nearestFrameIndex).
   - Quellen-/Zeitfensterzeile: "DWD ICON-EU · <layer.title> · <formatDateTime(frameTime, timezone, hour12)>" bzw. bei fehlender Zeit "Aktueller Stand"; Attributionszeile mit Links: "OpenFreeMap © OpenMapTiles · Data from OpenStreetMap" und "Kartendaten: Deutscher Wetterdienst (DWD), CC BY 4.0". Offline (useOnline false): Hinweis role="status" "Karte ist offline nicht verfügbar." ohne die Seite zu blockieren. Am Seitenende kurzer Hinweis, dass Kartenkacheln nicht offline gespeichert werden.
3. Router: In src/app/router.tsx MapPage per React.lazy laden und mit <Suspense fallback={<p>Karte wird geladen …</p>}> rendern (Platzhalter-Import entfernen). src/features/map/map.css in MapPage importieren. Prüfe, dass MapLibre nicht im Initial-Bundle landet (BASE_PATH=/WetterApp/ npm run build; suche in dist/assets nach Chunks, die "maplibre" enthalten: nur der lazy Karten-Chunk darf es enthalten, nicht das Entry-JS).
4. Tests src/features/map/MapPage.test.tsx: vi.mock("./BigPictureMap", …) mit einfachem Stub (zeigt data-testid="map-stub", data-layer, data-time), vi.mock("./webgl", …) für supportsWebGL2; WMS-Capabilities per MSW; MemoryRouter/Routes mit /karte/:layer? und QueryClientProvider. Fälle: /karte/lage zeigt Chips, Legende-Button, Zeitleiste (Range-Input), Quellen-/Zeitfensterzeile und Attributionslinks; Klick auf Chip "Radar (Deutschland)" (bzw. "Radar") wechselt Layer (aria-pressed, Stub data-layer="radar"), Deutschland-Hinweis; Capabilities 500 → "Layer derzeit nicht verfügbar" + "Erneut versuchen", Retry mit Erfolg lädt Zeitleiste; supportsWebGL2 false → img-Fallback der MapFallback (bzw. Text "ohne WebGL2" bei radar) und Chips bleiben; unbekannter Layer /karte/quatsch → Wetterlage; frameTimeSec im Stub entspricht einem Zeitschritt der Fixture.

Am Ende müssen Test, bestehende Tests, typecheck, lint und build grün sein.'

add_step "m4-06" "M4" "6.7 5.5" \
  "MapFallback: statische WMS-Ansicht ohne WebGL2" \
'Baue die Rückfallansicht für Geräte/Browser ohne WebGL2:

1. src/features/map/MapFallback.tsx: Props { layer: MapLayer; frameTimeSec: number | null }. 
   - region "deutschland" (radar, warnungen): kein Bild, sondern Hinweis "Dieser Layer ist in der vereinfachten Ansicht ohne WebGL2 nicht verfügbar." (role="note") und Empfehlung, einen Europa-Layer zu wählen.
   - region "europa": statisches <img> mit src = buildWmsGetMapUrl({ wmsLayer: layer.wmsLayers[0].layer, style: layer.wmsLayers[0].style, bbox3857: europeBbox3857(), width: 1024, height: 1024, timeSec: frameTimeSec }), alt="Wetterkarte: <layer.title>" (ohne aktuelle Zeit) bzw. mit Zeit im alt-Text wenn frameTimeSec gesetzt; CSS-Filter grayscale(1) contrast(1.08) (monochrom), feste Breite 100%/Höhe auto. Bei layer.lage oder anderen Layern mit mehreren wmsLayers: nur den ersten Layer zeigen und das im Hinweistext nennen ("Vereinfachte Ansicht: nur <erster Layer>").
   - frameTimeSec null → Zeitparameter weglassen (aktueller Stand).
   - onError des Bildes → Zustand mit Text "Kartenbild konnte nicht geladen werden." + Retry-Button (setzt src neu). Während Laden dezenter Text "Kartenbild wird geladen …".
   - Attribution sichtbar: "Kartendaten: Deutscher Wetterdienst (DWD), CC BY 4.0" mit Link https://www.dwd.de/DE/leistungen/opendata/opendata_node.html (target _blank, rel noopener noreferrer).
2. Tests src/features/map/MapFallback.test.tsx: für lage entsteht ein img mit src-Parametern request=GetMap, version=1.1.1, layers=dwd:Icon-eu_reg00625_fd_sl_QFF, styles=icon-eu_reg00625_fd_sl_qff_isolines, srs=EPSG:3857, bbox=minx,miny,maxx,maxy (Reihenfolge numerisch geprüft), width=1024, height=1024, time=<ISO>; frameTimeSec null → kein time-Parameter; Alt-Text enthält den Layertitel; radar → kein img und Hinweis "ohne WebGL2"; fireEvent.error(img) zeigt "Kartenbild konnte nicht geladen werden."; Attribution-Link vorhanden.

Am Ende müssen Test, bestehende Tests, typecheck, lint und build grün sein.'

# -----------------------------------------------------------------------------
# M5 — Einstellungen, Installation, Offline, Quellen, Feinschliff
# -----------------------------------------------------------------------------
add_step "m5-01" "M5" "3.1 4.1 7.3 9.2" \
  "Einstellungsseite: Einheiten, Darstellung, Cache leeren, Version" \
'Ersetze den Platzhalter der Einstellungen durch eine funktionale Seite:

1. src/features/settings/SettingsPage.tsx (default export): Abschnitte mit h2:
   - "Einheiten": drei Radiogruppen (role="radiogroup" mit aria-label), sichtbare Labels: Temperatur (°C / °F → settings.temperature "c"/"f"), Wind (km/h / m/s / mph), Niederschlag (mm / in); Checkbox oder Radiogruppe "12-Stunden-Uhr" für settings.hour12 (24 h = false, 12 h = true). Änderungen rufen updateSettings aus useSettings (bzw. passende Funktion; lies die vorhandene API) und wirken sofort.
   - "Darstellung": Theme-Auswahl (role="radiogroup" "Design"): System / Hell / Dunkel → settings.theme "system"/"light"/"dark"; useTheme wendet es auf <html data-theme> an.
   - "Daten & Cache": Button "Cache leeren" → clearCache() aus src/api/cache.ts und queryClient.clear() (useQueryClient). Gespeicherte Orte in localStorage bleiben ausdrücklich erhalten; Hinweistext dazu. Statusmeldung in role="status": "Cache geleert." bzw. bei Fehler "Cache konnte nicht geleert werden."
   - "Installation": hier wird in m5-02 die InstallHint-Komponente eingebunden (in diesem Schritt noch nicht nötig; Abschnitt ggf. in m5-02 ergänzen).
   - "Über": App-Version aus package.json (resolveJsonModule in tsconfig aktivieren, falls nötig; ggf. Import mit { version }), Links "Quellen & Datenschutz" → "#/info/quellen" und "Unsicherheit erklärt" → "#/info/unsicherheit" (Hash-Links bzw. Link to).
2. Router: Route "/einstellungen" rendert SettingsPage (Platzhalter entfernen).
3. Tests src/features/settings/SettingsPage.test.tsx (localStorage und Theme-Attribut vor jedem Test zurücksetzen):
   a) Einheitenwechsel ohne Netzabruf: Berlin als Ort in localStorage (placesStore), MSW-Handler für Forecast mit Zähler; App-Routen per createMemoryRouter(routes, { initialEntries: ["/ort/ort-1"] }) + QueryClientProvider (Standard-QueryClient) rendern; Wetter zeigt °C, Zahl der Forecast-Requests = 1; über Navigationslink zu "/einstellungen" wechseln, "°F" wählen; zurück zu Wetter: Anzeige in °F, Forecast-Request-Zähler unverändert.
   b) Theme: "Dunkel" wählen → document.documentElement.dataset.theme === "dark"; "System" entfernt das Attribut.
   c) Cache: writeCache("ort-1","forecast", Forecast-Fixture) vorbefüllen, Seite rendern, "Cache leeren" klicken → Statusmeldung "Cache geleert.", readCache liefert null, gespeicherte Orte weiterhin vorhanden.
   d) Version (nicht leer), Links mit href "#/info/quellen" und "#/info/unsicherheit" vorhanden; 12-Stunden-Umschaltung ändert die Uhrzeitanzeige (z. B. Auftreten von "AM"/"PM" oder 12-h-Format in Stundenverlauf/Nowcast; falls die Formatierung im Test schwer sichtbar ist, prüfe settings.hour12 über localStorage und einen gerenderten Zeitwert).

Am Ende müssen Test, bestehende Tests, typecheck, lint und build grün sein.'

add_step "m5-02" "M5" "4.2 7.5 9.2" \
  "Installationshinweise (Android/iOS), Update-Prompt und einmaliger Offline-Hinweis" \
'Ergänze PWA-Installation und Update-Fluss:

1. src/pwa/install.ts: BeforeInstallPromptEvent-Typ (prompt(): Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }>); Modul-Zustand mit subscribeInstall(cb), getInstallSnapshot(), initInstallPrompt() (idempotent; registriert window-Listener "beforeinstallprompt" → event.preventDefault(), Event merken, Zustand canInstall=true; "appinstalled" → Event löschen, canInstall=false, installed=true; gibt Unsubscribe zurück). promptInstall(): Promise<"accepted" | "dismissed" | "unavailable">: ohne gemerktes Event "unavailable"; sonst prompt() aufrufen, userChoice abwarten, Event danach verbrauchen, Ergebnis zurückgeben (Fehler → "unavailable"). isStandalone(): matchMedia("(display-mode: standalone)").matches oder (navigator as …).standalone === true. isIOS(): User-Agent /iPhone|iPad|iPod/ oder (platform "MacIntel" und maxTouchPoints > 1). useInstall(): useSyncExternalStore-Hook um den Zustand. recordVisitOnce(): erhöht localStorage "wetter.visits.v1" höchstens einmal pro Seitenaufruf (Modul-Flag) und liefert den Stand; getVisitCount(). hasDismissedInstallHint()/dismissInstallHint() für "wetter.installHintDismissed.v1".
2. src/pwa/registerSW.ts erweitern: kleiner Zustands-Store { needRefresh: boolean; offlineReady: boolean } mit subscribePwaState, getPwaState; initPWA(callbacks?) registriert registerSW({ immediate: true, onNeedRefresh, onOfflineReady, onRegisteredSW, onRegisterError }) und merkt sich updateSW; exportiert notifyNeedRefresh(), notifyOfflineReady(), dismissOfflineReady(), applyUpdate(reload: boolean) (ruft updateSW(reload), setzt needRefresh false; updateSW fehlt → no-op). Bestehendes Verhalten (initPWA in main.tsx) erhalten.
3. src/pwa/ReloadPrompt.tsx: nutzt useSyncExternalStore um den Store. Bei needRefresh: <aside role="alert" aria-live="assertive"> "Neue Version verfügbar" + Buttons "Neu laden" (applyUpdate(true)) und "Später" (applyUpdate(false)); bei offlineReady und noch nicht in localStorage "wetter.offlineReadyShown.v1" gemerkt: <aside role="status" aria-live="polite"> "App ist jetzt offline verfügbar." + Button "Schließen" (merkt sich den Hinweis, dismissOfflineReady); Hinweis erscheint nur einmal. Komponente in App.tsx (innerhalb des Layouts/Providers, einmal) rendern.
4. src/features/settings/InstallHint.tsx: nutzt useInstall(). Wenn standalone oder installed → null. Sonst Abschnitt "App installieren": bei canInstall → Button "App installieren" (promptInstall; Status role="status": "Installationsdialog geöffnet." / "Installation abgebrochen." / "Installation nicht verfügbar."); ohne canInstall und isIOS() → Anleitung "In Safari: Teilen-Symbol antippen → Zum Home-Bildschirm → Hinzufügen."; sonst → "Über das Browsermenü installieren (z. B. App installieren oder Zum Startbildschirm hinzufügen)." In SettingsPage unter "Installation" einbinden.
5. src/features/settings/InstallTip.tsx: dezenter, einmaliger Hinweis nach dem zweiten Besuch: wenn getVisitCount() >= 2, nicht standalone, nicht dismissed und nicht installiert → <aside role="status"> "Tipp: Wetter lässt sich zum Home-Bildschirm hinzufügen – mehr in den Einstellungen." + Button "Ausblenden" (dismissInstallHint). In AppLayout einmal rendern. In App.tsx einmal recordVisitOnce() und initInstallPrompt() (main.tsx) aufrufen; Init idempotent halten.
6. Tests: src/pwa/install.test.ts (beforeinstallprompt-Event mit definierten prompt/userChoice-Properties per Object.defineProperty dispatchen; initInstallPrompt doppelt aufrufen → ein Listener; Zustand canInstall; promptInstall accepted/dismissed/unavailable; appinstalled setzt installed; isStandalone mit gemocktem matchMedia; isIOS mit gemocktem User-Agent; recordVisitOnce erhöht nur einmal), src/pwa/ReloadPrompt.test.tsx (vi.mock("virtual:pwa-register", …) falls nötig: notifyNeedRefresh → "Neue Version verfügbar"; "Später" blendet aus ohne Reload; erneut notifyNeedRefresh + "Neu laden" ruft updateSW(true); notifyOfflineReady → "App ist jetzt offline verfügbar." einmal, Schließen merkt sich das, erneutes notify zeigt nicht) und src/features/settings/InstallHint.test.tsx (standalone → nichts; iOS-UA → Home-Bildschirm-Anleitung; beforeinstallprompt-Event → Button "App installieren", Klick ruft prompt, Statusmeldung sichtbar; ohne Event und nicht iOS → Browsermenü-Hinweis).

Am Ende müssen die drei Testdateien, bestehende Tests, typecheck, lint und build grün sein.'

add_step "m5-03" "M5" "4.3 7.3 7.5 9.2" \
  "Offline-Banner, Offline-Leerzustand und Wiederverbinden auf der Wetterseite" \
'Behandle Offline-Zustände sichtbar und robust:

1. src/components/OfflineBanner.tsx: Props { hasData?: boolean; dataUpdatedAt?: number | null; timezone: string; hour12?: boolean; variant?: "data" | "plain"; className?: string }. Nutzt useOnline() aus src/pwa/useOnline.ts. Online → null. Offline:
   - variant "plain" (z. B. Orte-Seite): role="status" aria-live="polite" Text "Offline – Änderungen werden nur lokal gespeichert."
   - variant "data", hasData mit dataUpdatedAt: "Offline – Daten vom <formatDateTime(floor(dataUpdatedAt/1000), timezone, hour12)>"
   - variant "data", ohne Daten: "Offline – noch keine gespeicherten Daten für diesen Ort."
   Styling dezent über Tokens (z. B. oberer Rand, gestrichelte Linie), kein Alarmrot.
2. src/features/weather/WeatherPage.tsx: OfflineBanner oben in der Seite mit hasData={forecast data vorhanden}, dataUpdatedAt (aus dem Query-Ergebnis), timezone/h12 aus den Orts-/Setting-Daten. Wenn offline und keine Forecast-Daten (auch während Ladefehlers): eigener Leerzustand mit Text "Du bist offline. Für diesen Ort sind noch keine gespeicherten Wetterdaten vorhanden. Sobald du wieder online bist, werden die Daten geladen." und Button "Erneut versuchen". Mit vorhandenen (Cache-)Daten bleiben diese offline sichtbar; der bestehende Hinweis "Aktualisierung fehlgeschlagen – Daten vom …" erscheint auch bei Offline-Fehlern. Bei "online"-Event (onlineManager/React Query) wird automatisch neu geladen, sobald die Seite sichtbar ist.
3. src/features/places/PlacesPage.tsx: OfflineBanner variant "plain" oben einfügen; Ortsverwaltung bleibt offline nutzbar. MapPage behält ihren Offline-Hinweis.
4. Tests: src/components/OfflineBanner.test.tsx (navigator.onLine per vi.spyOn(navigator, "onLine", "get") mocken; offline-Event feuert; mit dataUpdatedAt erscheint formatierter Text "Offline – Daten vom"; ohne Daten Text; variant plain; online-Event → Komponente rendert nichts) und src/features/weather/WeatherPage.offline.test.tsx (Berlin-Place in localStorage, QueryClient mit retry false):
   a) writeCache("ort-1","forecast", Forecast-Fixture, { timezone: "Europe/Berlin" }) vorab; offline + MSW-Forecast-Handler liefert HttpResponse.error(); Seite rendern → gecachte Werte sichtbar, Banner "Offline – Daten vom", Seite stürzt nicht ab.
   b) Ohne Cache, offline, Forecast-Handler HttpResponse.error() → Offline-Leerzustand mit "noch keine gespeicherten Wetterdaten" und Button "Erneut versuchen".
   c) Wiederverbinden: nach Fall b navigator.onLine auf true mocken, Handler auf 200 mit Fixture umstellen, window online-Event dispatchen → Wetterdaten erscheinen, Offline-Hinweis verschwindet (waitFor).
   Hinweis: Icons/WeatherGlyph, Nowcast und ggf. lazy Ensemble müssen in Tests ohne Fehler rendern (MSW-Handler für Zusatzquellen aktiv lassen).

Am Ende müssen beide Testdateien, bestehende Tests, typecheck, lint und build grün sein.'

add_step "m5-04" "M5" "3.1 13.1 13.2 7.2" \
  "Quellen- und Datenschutzseite (#/info/quellen) sowie ATTRIBUTIONS.md" \
'Mach Datenquellen, Lizenzen und Datenschutz in der App und im Repository vollständig sichtbar:

1. src/features/settings/SourcesPage.tsx (default export): h1 "Quellen, Lizenzen & Datenschutz"; Abschnitt "Datenquellen & Lizenzen" mit:
   - Open-Meteo: "Wetterdaten von Open-Meteo.com" mit Link https://open-meteo.com/ (target _blank, rel noopener noreferrer); Lizenz CC BY 4.0; Hinweis, dass Open-Meteo Daten u. a. von DWD, ECMWF, NOAA, CMC, Météo-France, JMA, MET Norway, CMA, BOM, KNMI, DMI, UK Met Office (CC BY-SA 4.0), ItaliaMeteo und MeteoSwiss bezieht.
   - Deutscher Wetterdienst: "Deutscher Wetterdienst (DWD), CC BY 4.0" mit Link https://www.dwd.de/DE/leistungen/opendata/opendata_node.html; verwendet für Warnungen (WFS) und Kartenlayer (WMS).
   - Luftqualität & Pollen: CAMS/Copernicus über Open-Meteo (Hinweis, anderes Modell/Raster als die Wettervorhersage); Quellenhinweis gemäß Open-Meteo-Attributionsvorgabe (CAMS ENSEMBLE-Datenprovider + Open-Meteo).
   - OpenFreeMap / OpenStreetMap: "OpenFreeMap © OpenMapTiles · Data from OpenStreetMap" mit Links https://openfreemap.org/ und https://www.openstreetmap.org/copyright.
   - Schrift: Jost unter SIL Open Font License 1.1, selbst gehostet, Lizenztext unter public/fonts/OFL-Jost.txt.
   Abschnitt "Modellvorhersage, keine Messung": aktuelle Werte sind modellbasierte Bedingungen, Nowcast ist ein 15-Minuten-Modell (außerhalb hochauflösender Modelle ggf. interpoliert), Ensembles können zu schmal streuen.
   Abschnitt "Datenschutz in Kurzform": keine Konten, keine Cookies, kein Tracking, keine Werbung, keine Analytics; Standort nur nach ausdrücklicher Aktion und lokal gespeichert; für Vorhersagen werden Koordinaten an Open-Meteo bzw. DWD übermittelt (notwendiger Teil der Funktion); Orte und Cache liegen ausschließlich auf dem Gerät und lassen sich in den Einstellungen löschen. Liste der externen Verbindungen: Open-Meteo (Forecast, Ensemble, Geocoding, Air Quality), DWD (WFS, WMS), OpenFreeMap (Style/Tiles); keine Google-Fonts.
   Abschnitt "Version": App-Version aus package.json.
2. Router: Route "/info/quellen" rendert SourcesPage. In SettingsPage unter "Über" den Link dorthin sicherstellen (falls in m5-01 schon vorhanden, nur prüfen). In WeatherPage einen Footer mit Links "Quellen & Datenschutz" (#/info/quellen) und dem Pflicht-Attributionshinweis "Wetterdaten von Open-Meteo.com" (Link https://open-meteo.com/) bzw. bei DWD-Abschnitten "Deutscher Wetterdienst (DWD), CC BY 4.0".
3. ATTRIBUTIONS.md im Projektroot: vollständige Attributionen mit Links und Lizenzangaben für Open-Meteo (inkl. Quellenübersicht und CC BY 4.0), DWD (CC BY 4.0), CAMS/Copernicus über Open-Meteo, OpenFreeMap/OpenMapTiles/OpenStreetMap, Jost (SIL OFL 1.1); Datenschutz-Kurzfassung; Hinweis, dass die Lizenz des App-Codes vom Betreiber festgelegt wird. Kopiere public/fonts/OFL-Jost.txt zusätzlich nach LICENSES/Jost-OFL-1.1.txt (Ordner anlegen; falls die Datei fehlt, aus node_modules/@fontsource-variable/jost kopieren).
4. Tests src/features/settings/SourcesPage.test.tsx: rendert alle Pflichtangaben ("Open-Meteo", "CC BY 4.0", "Deutscher Wetterdienst (DWD)", "CAMS", "OpenFreeMap © OpenMapTiles", "Data from OpenStreetMap", "SIL Open Font License", "keine Cookies", "kein Tracking"), prüft die externen Links (href, target _blank, rel enthält noopener), Route "/info/quellen" rendert die Seite (MemoryRouter mit Routes oder createMemoryRouter(routes) inkl. QueryClientProvider), und prüft, dass ATTRIBUTIONS.md existiert und die genannten Anbieter enthält (fs-Lesen).

Am Ende müssen Test, bestehende Tests, typecheck, lint und build grün sein.'

add_step "m5-05" "M5" "3.2 4.2 5.6 7.3" \
  "Ort teilen (Web Share/Clipboard) und Fokus-/Scroll-Verhalten beim Ortswechsel" \
'Baue zwei Komfortfunktionen sauber und getestet ein:

1. src/features/places/share.ts: buildShareUrl(placeId: string, origin?: string, pathname?: string): string = origin + pathname + "#/ort/" + encodeURIComponent(placeId) (Standard: window.location). sharePlace(place: Pick<Place, "id" | "name">): Promise<"shared" | "copied" | "cancelled" | "failed">: wenn navigator.share existiert → navigator.share({ title: "Wetter – " + place.name, url }) (AbortError/NotAllowedError bei Abbruch → "cancelled"; anderer Fehler → "failed"); sonst wenn navigator.clipboard?.writeText existiert → kopieren, Erfolg "copied", Fehler "failed"; sonst "failed".
2. In WeatherPage im Kopfbereich (nahe dem Ortsnamen) einen Button "Ort teilen", der sharePlace aufruft und das Ergebnis in einer role="status" aria-live="polite"-Meldung anzeigt: "Link geteilt." / "Link in die Zwischenablage kopiert." / "Teilen abgebrochen." / "Teilen ist in diesem Browser nicht möglich." Während des Teilens Button nicht doppelt auslösen.
3. Ortswechsel: In WeatherPage bei Wechsel der placeId (Route /ort/:placeId) → window.scrollTo(0, 0) aufrufen und die Ortsüberschrift (h1) fokussieren (tabIndex=-1, ref.focus({ preventScroll: true })), damit Screenreader den neuen Ort ansagen; außerdem dürfen Daten des alten Orts nicht unter dem neuen Ort erscheinen, solange dessen Query lädt (Ladezustand mit Ortsnamen anzeigen). Laufende alte Requests werden über die Query-Keys/AbortSignal beendet.
4. Tests: src/features/places/share.test.tsx (buildShareUrl kodiert Sonderzeichen; sharePlace nutzt navigator.share wenn vorhanden und liefert "shared"; AbortError → "cancelled"; ohne share aber mit clipboard → "copied"; ohne beides/Fehler → "failed"; navigator-Eigenschaften per vi.stubGlobal/vi.spyOn definieren und danach zurücksetzen) und src/features/weather/WeatherPage.navigation.test.tsx (zwei Orte A und B in placesStore; Route /ort/a mit Fixture A rendern, dann per MemoryRouter-Navigation zu /ort/b wechseln mit Fixture B: h1 trägt den Namen B und hat den Fokus (document.activeElement === h1), Temperatur von B sichtbar, Temperatur von A nicht mehr; window.scrollTo gemockt und aufgerufen; Klick auf "Ort teilen" zeigt passende Statusmeldung bei gemocktem navigator.share).

Am Ende müssen beide Testdateien, bestehende Tests, typecheck, lint und build grün sein.'

add_step "m5-06" "M5" "6.2 6.5 6.6 5.2 5.6" \
  "Feinschliff Luftqualität, Pollen, DWD-Warnungen und Nowcast-Darstellung" \
'Ziehe die Zusatzabschnitte in eigene Komponenten und gib ihnen eine monochrome, barrierefreie Darstellung:

1. src/features/weather/AirQualitySection.tsx: Props { place: Pick<Place, "id" | "latitude" | "longitude">; settings: AppSettings } (oder ausgelagert mit Daten als Props und Container-Hook). Nutzt useAirQuality(place) und usePollen(place). Zeigt h2 "Luftqualität": eigenständige Zustände (Laden "Luftqualität wird geladen …", Fehler mit "Erneut versuchen", keine Daten "Keine Luftqualitätsdaten verfügbar."); EU-AQI als große Zahl mit Kategorie (europeanAqiCategory) und Hinweis "Europäischer Luftqualitätsindex (CAMS)"; Schadstoffe PM2,5, PM10, Ozon, NO₂, SO₂ und CO jeweils mit Wert in µg/m³, horizontalem Balken in Graustufen (CSS var(--ink)/var(--fog)/Muster, kein Farbverlauf, keine Ampel) und role="img" mit aria-label wie "PM2,5: 12 µg/m³" plus ggf. textlicher Einordnung; Quellenhinweis "CAMS (Copernicus) über Open-Meteo – anderes Modell als die Wettervorhersage." Pollen nur als Unterabschnitt, wenn usePollen Daten (nicht null) liefert: sechs Arten (Erle, Birke, Gräser, Beifuß, Olive, Ambrosia) mit Wert und pollenLevel (niedrig/mittel/hoch) als Text + Muster-Symbol; bei null oder Fehler still ausblenden.
2. src/features/weather/AlertsSection.tsx: Props analog (place, settings). Zeigt h2 "Amtliche Warnungen": außerhalb Deutschlands (isInGermany false) nur Text "Amtliche DWD-Warnungen sind nur für Deutschland verfügbar." ohne Abfrage; in Deutschland useDwdWarnings: Laden "Warnungen werden geladen …" (role="status"), Fehler ohne Daten "Warnungen konnten nicht geladen werden." + "Erneut versuchen", leer "Derzeit keine amtlichen Warnungen.", sonst Liste von Warnungen mit: Ereignis (h3), Schweregrad (severityLabelDe) plus geometrischem Muster/Strichart je Schwere (CSS-Klasse severity-extreme/severe/moderate/minor, z. B. doppelte Umrandung, gestrichelt, gepunktet – zusätzlich zum Text), Markierung "Vorabinformation" bei state "prepare", Gültigkeitszeitraum mit formatDateTime, Beschreibung, Handlungsempfehlung (white-space: pre-line, Zeilenumbrüche erhalten). Lange Texte (Beschreibung > 280 Zeichen oder Handlungsempfehlung) in einklappbaren <details><summary>Beschreibung</summary>… bzw. "Handlungsempfehlung" – Inhalt bleibt im DOM. Quellenhinweis "Quelle: Deutscher Wetterdienst (DWD), CC BY 4.0" mit Link. aria-live für Lade-/Fehlerwechsel.
3. src/features/weather/Nowcast.tsx Feinschliff: Balken mit gemeinsamer Grundlinie und dünnen Trennlinien, unter-Schwelle-Balken klar als leer/gestrichelt erkennbar, Spitzenwert textlich (max. mm/15 min) in der Zusammenfassung, keine übertriebene Animation; prefers-reduced-motion beachten.
4. WeatherPage: die bisherigen Inline-Blöcke für Luftqualität und Warnungen durch AirQualitySection und AlertsSection ersetzen. Bestehende Tests (WeatherPage.test.tsx, WeatherPageDetails.test.tsx) dürfen angepasst werden, ihre inhaltlichen Prüfaussagen (Warnung inkl. Vorabinformation, Deutschland-Hinweis für Paris ohne WFS-Request, Luftqualitätskategorie, Schadstoffe, Pollen-Ausblendung bei null, Air-Fehler blockiert Kernprognose nicht) müssen erhalten bleiben.
5. Tests src/features/weather/AirQualitySection.test.tsx (AQI-Zahl + Kategorie, Schadstoffbalken mit aria-label, Quellenhinweis, Pollen-Unterabschnitt mit Stufe bei Daten, kein Pollen-Bereich bei null, Fehlerzustand mit Retry lädt danach erfolgreich) und src/features/weather/AlertsSection.test.tsx (aktive Warnung mit Schwere-Musterklasse, Vorabinformation, <details>-Handlungsempfehlung, Gültigkeitszeitraum formatiert, Quellenhinweis, leere Liste, Fehler + Retry, außerhalb Deutschlands kein Request – MSW onUnhandledRequest error). Stile in src/styles/components.css oder src/features/weather/weather.css (nur Tokens, keine Hex-Werte).

Am Ende müssen die genannten Tests, bestehende Tests, typecheck, lint und build grün sein.'

# -----------------------------------------------------------------------------
# M6 — Härtung, Abnahme, Release
# -----------------------------------------------------------------------------
add_step "m6-01" "M6" "9.4 14" \
  "API-Smoke-Test-Skript für alle Live-Quellen" \
'Schreibe ein opt-in Smoke-Test-Skript für die echten Endpunkte:

1. scripts/smoke-api.mjs (ESM, Node ≥ 20 mit globalem fetch, keine zusätzlichen Abhängigkeiten): prüft nacheinander mit Timeout je Request (AbortSignal.timeout(30000)) und sammelt Ergebnisse als Liste { name, ok, detail } – ein Fehler bricht nicht ab, alle Prüfungen laufen durch; am Ende übersichtliche Tabelle (OK/FEHLER + Detail) und Exit-Code 1, wenn mindestens eine Prüfung fehlschlägt. Farben vermeiden oder nur bei TTY.
   Prüfungen (Berlin 52.52, 13.41):
   - Forecast: HTTP 200, JSON, timezone vorhanden (z. B. Europe/Berlin), Arrays hourly.time Länge 120, minutely_15.time Länge 8, daily.time Länge 10, current.time vorhanden, aktuelle Temperatur endlich (typeof number, Number.isFinite), timeformat=unixtime (hourly.time[0] ist Zahl).
   - Ensemble: models=ecmwf_ifs025, forecast_days=10, hourly=temperature_2m,precipitation,wind_gusts_10m; HTTP 200, Anzahl der Temperaturreihen (Schlüssel temperature_2m oder temperature_2m_memberNN) dynamisch zählen und ausgeben (erwartet ≥ 2, live 51; Zahl nicht als Fehler werten, wenn sie abweicht, aber ausgeben), Länge hourly.time = 240.
   - Geocoding: name=Berlin, count=8, language=de, format=json → HTTP 200, results-Array nicht leer, erster Treffer hat latitude/longitude als Zahlen.
   - Air Quality: forecast_days=2, current=european_aqi,us_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone, timezone=auto, timeformat=unixtime → HTTP 200, current.time vorhanden.
   - Pollen: gleiche Air-Quality-Basis mit current=alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen → HTTP 200 (Werte dürfen null sein).
   - DWD WFS Warnungen: GetFeature, version=2.0.0, typeNames=dwd:Warnungen_Gemeinden_vereinigt, outputFormat=application/json, CQL_FILTER=INTERSECTS(THE_GEOM,POINT(13.41 52.52)) → HTTP 200, JSON mit type FeatureCollection und features-Array (darf leer sein). Zugangs-Header Access-Control-Allow-Origin ausgeben (CORS-Hinweis), nicht als harten Fehler im Node-Lauf werten.
   - DWD WMS GetMap: layer dwd:Icon-eu_reg00625_fd_sl_QFF, style icon-eu_reg00625_fd_sl_qff_isolines, service=WMS, version=1.1.1, request=GetMap, format=image/png, transparent=true, srs=EPSG:3857, bbox=1113194.91,6072152.09,6679169.45,11801006.71, width=512, height=512 → HTTP 200, content-type beginnt mit image/png, AC-AO-Header ausgeben. Zusätzlich WMS GetCapabilities: HTTP 200 und Body enthält "Warnungen_Gemeinden_vereinigt" oder "Icon-eu_reg00625_fd_sl_QFF" (nur Existenz prüfen, nicht ausgeben).
   - OpenFreeMap-Style https://tiles.openfreemap.org/styles/positron → HTTP 200, JSON mit version und layers-Array.
   - CORS-Hinweis am Ende ausgeben: CORS lässt sich in Node nicht vollständig prüfen; im Browser (DevTools/Playwright) bestätigen.
2. package.json: Skript "smoke": "node scripts/smoke-api.mjs". README später (m6-04) um Nutzung ergänzen (opt-in, nicht Teil von CI).
3. Prüfe das Skript statisch: `node --check scripts/smoke-api.mjs`; führe `npm run smoke` einmal aus und notiere das Ergebnis für die Abschlussmeldung (einzelne Live-Fehler dürfen nur dann toleriert werden, wenn der Endpunkt nachweislich nicht erreichbar ist – Skript muss korrekt berichten).

Am Ende müssen typecheck und lint grün sein (Skript lint-konform).'

add_step "m6-02" "M6" "9.3 9.5" \
  "Playwright-E2E-Suite (Chromium + WebKit) mit gemockten APIs und Offline-Flow" \
'Richte die End-to-End-Test-Suite ein und bringe sie zum Laufen:

1. playwright.config.ts im Projektroot: testDir "./e2e", timeout 60_000, expect.timeout 10_000, fullyParallel false, forbidOnly in CI, retries in CI 1, reporter list, use { baseURL: "http://127.0.0.1:4173/WetterApp/", trace: "retain-on-failure", screenshot: "only-on-failure" }. webServer: command "BASE_PATH=/WetterApp/ npm run build && npm run preview -- --port 4173 --strictPort", url "http://127.0.0.1:4173/WetterApp/", reuseExistingServer: !process.env.CI, timeout 180_000. Projekte: "chromium" (browserName chromium, viewport 412x915, hasTouch true, isMobile true) und "webkit" (browserName webkit, viewport 390x844, hasTouch true, isMobile true, deviceScaleFactor 2). Hinweis: Der Preview-Server muss mit dem Unterpfad /WetterApp/ laufen – prüfe, dass `BASE_PATH=/WetterApp/ npm run build` die index.html unter /WetterApp/ ausliefert.
2. e2e/fixtures.ts + e2e/helpers.ts: deterministische Roh-API-Fixtures (Form wie src/test/fixtures.ts, Zeitstempel als Epoch-Sekunden; Forecast mit 120 Stunden-/8 Minutely-/10 Tageswerten, Ensemble mit temperature_2m + _member01 + _member02, Geocoding für "Berlin"/"Hamburg", Air Quality, Pollen, DWD-Warnungen mit aktiver Warnung + Prepare-Warnung relativ zu einem festen "jetzt" – Achtung: UI filtert nach echter Systemzeit; nutze daher Zeiten weit in der Zukunft, z. B. um das Jahr 2030, oder setze page.clock, damit Warnungen sicher aktiv sind). mockApis(page): registriert page.route für alle externen Quellen und erfüllt sie aus den Fixtures: forecast (api.open-meteo.com/v1/forecast), ensemble (ensemble-api.open-meteo.com/v1/ensemble), geocoding (geocoding-api.open-meteo.com/v1/search), air-quality (air-quality-api.open-meteo.com/v1/air-quality), DWD WFS (maps.dwd.de/geoserver/ows mit request=GetFeature → JSON; request=GetCapabilities → XML), DWD WMS (maps.dwd.de/geoserver/dwd/wms: GetCapabilities → XML-Fixture mit den benötigten Layern; GetMap → 1x1-PNG-Buffer, content-type image/png), OpenFreeMap (tiles.openfreemap.org/styles/positron → minimaler monochromer Style { version: 8, sources: {}, layers: [{ id: "background", type: "background", paint: { "background-color": "#F3F0E8" } }] }; alle übrigen tiles.openfreemap.org-Requests → 204/leer). Unbekannte externe (https) Requests abfangen, protokollieren und mit Fehler abbrechen (z. B. route -> abort, damit nichts Echtes geladen wird). Zähle Forecast-Requests in einer Variablen, die Tests auslesen können. Helfer zum Seeden der Orte in localStorage (Struktur aus src/features/places/placesStore.ts) via page.addInitScript.
3. e2e-Specs (jede Spec deckt die Punkte aus §9.3 ab, die in Klammern stehen):
   - e2e/first-start.spec.ts: Erststart ohne Orte → Einstieg mit Suchfeld und "Meinen Standort verwenden"; Eingabe "Ber" → nach Debounce Treffer "Berlin" → Auswahl → URL enthält "#/ort/" und Wetterseite zeigt Berlin + Temperatur; Reload → Ort bleibt, Daten erscheinen (Persistenz, Deep-Link); Standortfluss mit gemockter Geolocation (context.grantPermissions(["geolocation"]), context.setGeolocation) → "Mein Standort" wird gespeichert und angezeigt.
   - e2e/places.spec.ts: Berlin geseedet; über Navigation "Orte": Suche "Hamburg" → speichern; zwei Orte in der Liste; Wechsel per "Anzeigen" zu Hamburg (URL + Überschrift); Zurück zu Berlin; Verschieben (Nach oben/unten) ändert Reihenfolge; Entfernen eines Orts; Reload → Zustand bleibt.
   - e2e/settings.spec.ts: Berlin geseedet; Wetter zeigt °C, Forecast-Request-Zähler notieren; zu Einstellungen, "°F" wählen und Theme "Dunkel"; zurück zum Wetter: keine neue Forecast-Anfrage (Zähler unverändert), Temperatur in °F, html[data-theme="dark"]; Reload → °F und dunkel bleiben; "Cache leeren" zeigt Statusmeldung.
   - e2e/map.spec.ts: Berlin geseedet; über Tab "Karte" zu "#/karte/lage"; Überschrift "Großes Wetterbild", Layer-Chips, Legende-Button (öffnen → Einträge sichtbar), Attributionszeilen "OpenFreeMap" und "Deutscher Wetterdienst (DWD), CC BY 4.0"; entweder Karten-Canvas/Container oder sichtbares Fallback-<img> ist vorhanden; Wechsel auf "Radar (Deutschland)" ändert URL auf "#/karte/radar" und zeigt Deutschland-Hinweis; "Jetzt"-Button vorhanden, Play-Button (falls aktiviert) startet nicht automatisch.
   - e2e/offline-errors.spec.ts: (a) Fehlerpfad: Forecast-Route beim ersten Aufruf 500, danach 200 → Seite zeigt Fehlermeldung mit "Erneut versuchen"; Klick → Daten sichtbar. (b) Zusatzquellen dürfen ausfallen: Air Quality und DWD-Warnungen liefern 500, Forecast 200 → Kernwetter (Hero, Nowcast, 10 Tage) bleibt sichtbar; Fehlertexte in den Abschnitten, kein Absturz. (c) Offline: Berlin laden, warten bis navigator.serviceWorker.ready und Daten in IndexedDB geschrieben sind; context.setOffline(true); page.reload(); App-Shell startet (Überschrift/Navigation sichtbar) und die zuletzt geladenen Wetterdaten des Orts sind sichtbar (aus IndexedDB). Falls WebKit in dieser Umgebung das Offline-Neuladen mit Service Worker nicht zuverlässig unterstützt, darf dieser eine Test für webkit mit test.fixme plus kurzer Begründung markiert werden – für Chromium muss er bestehen.
4. package.json: Skripte "e2e": "playwright test", "e2e:install": "playwright install chromium webkit". Installiere die Browser (npx playwright install chromium webkit; auf macOS keine Systemabhängigkeiten nötig) und führe `npm run e2e` aus, bis beide Projekte grün sind. Läuft der Build im webServer mit BASE_PATH=/WetterApp/ korrekt? Achte auf Service-Worker-Scope unter /WetterApp/.
5. Halte `npm run lint` und `npm run typecheck` grün (e2e-Dateien und playwright.config.ts ggf. in tsconfig/eslint einbeziehen oder ausnehmen; Node-Globals für Prozess/console konfigurieren).

Am Ende müssen `npm run e2e` (Chromium + WebKit), Tests, typecheck, lint und build grün sein.'

add_step "m6-03" "M6" "7.6 11" \
  "Performance-Budget-Prüfung als Skript und Einbindung in den Deploy-Workflow" \
'Automatisiere die Prüfung der Performance-Budgets aus §7.6:

1. scripts/check-budgets.mjs (ESM, nur Node-Standardbibliothek zlib/fs/path): liest dist/index.html und dist/assets/ (Aufruf nach `BASE_PATH=/WetterApp/ npm run build`; optionales Argument --dir <pfad>).
   - Initiales JS: Einstiegs-Skript(e) aus index.html (<script type="module" src="…">) plus alle von dort statisch importierten JS-Chunks (BFS über statische `import ... from "./x.js"` / `import"./x.js"` / `export ... from "./x.js"`-Referenzen in den JS-Dateien; dynamische import()-Chunks zählen NICHT dazu). Gzip-Größe je Datei mit zlib.gzipSync(Buffer, { level: 9 }) berechnen und summieren. Budget: ≤ 200 KB gzip (204800 Bytes) – "Initiales JS (gzip, ohne Karten-Chunk)".
   - Karten-Chunk: alle JS-Dateien, die nicht zum Initial-JS gehören und deren Inhalt (case-insensitiv) "maplibre" enthält oder deren Dateiname mit "BigPictureMap" beginnt; Gzip-Summe ≤ 400 KB (409600 Bytes). Zusätzlich prüfen: KEIN MapLibre-/BigPictureMap-Chunk ist im Initial-JS enthalten (sonst Fehler "Karten-Chunk ist im Initial-Bundle!").
   - Fonts: alle dist/**/*.woff2 (raw + gzip), Summe ≤ 60 KB (61440 Bytes).
   - Ausgabe: übersichtliche Tabelle mit Kategorie, Dateien, Raw-Bytes, Gzip-KB, Budget, Status OK/ÜBERSCHRITTEN. Exit 1 bei Überschreitung mit klarer Meldung, sonst 0.
2. package.json: Skript "budgets": "node scripts/check-budgets.mjs". Deploy-Workflow .github/workflows/deploy.yml: nach dem Build-Schritt `npm run budgets` ergänzen.
3. Prüfe: `BASE_PATH=/WetterApp/ npm run build && npm run budgets`. Falls ein Budget überschritten ist, optimiere gezielt und ohne Feature-Verlust (z. B. Font-Subset, überflüssige Imports, Route-/Komponenten-Splitting, manuelle Chunks in vite.config.ts, damit MapLibre+BigPictureMap in einem lazy Chunk bleiben, d3 nur modular importieren, keine unnötigen Polyfills). Ist ein Budget nachweislich nicht erreichbar, darf es NICHT still erhöht werden – dokumentiere die Abweichung in README (m6-04) und melde sie als "Offen"; der Check muss dann mit einem dokumentierten, eng begrenzten Wert arbeiten. Ziel: alle Budgets werden eingehalten.
4. Ergänze einen kurzen Test oder npm-Skript-Hinweis nicht nötig; stelle sicher, dass das Skript unter lint/typecheck nicht stört (ESLint-Node-Globals für scripts/).

Am Ende müssen `npm run budgets` nach Build mit Unterpfad, lint, typecheck und Tests grün sein.'

add_step "m6-04" "M6" "8.1 8.3 9.5 13.1 13.2" \
  "README, ATTRIBUTIONS und Lizenzhinweise vollständig und abnahmefest machen" \
'Aktualisiere die Projektdokumentation auf den finalen Stand:

1. README.md vollständig neu strukturieren (Deutsch, präzise, ohne Werbefloskeln) mit Abschnitten:
   - Titel + Kurzbeschreibung (installierbare Wetter-PWA, monochromes Bauhaus-Design, Unsicherheit aus ECMWF-Ensemble, großes Wetterbild; kein Backend, keine Tracker).
   - Features (aktuelle Lage, Nowcast, Stundenverlauf, 10 Tage inkl. Tagesdetails, Details, Unsicherheit, Luftqualität/Pollen, DWD-Warnungen, Karte mit Layern, Orteverwaltung, Einstellungen, PWA/Offline; ehrlicher Abschnitt "Bewusst nicht in v1": Hintergrund-Push, Homescreen-Widgets, Konten/Sync, globale Warnungen/Radare, Frontlinien, Share-Grafik, native Stores, Mehrsprachigkeit).
   - Architektur & Projektstruktur (Kurzüberblick mit Pfaden aus §7.2: src/api, src/domain, src/features, src/components, src/pwa, src/test, e2e, scripts; Datenfluss: Zod → Domäne → React Query → IndexedDB-Cache localStorage; Karte lazy).
   - Datenquellen & Attributionen (Open-Meteo Forecast/Ensemble/Geocoding/Air Quality, DWD WFS/WMS, OpenFreeMap/OSM, Jost OFL; Pflichttexte; Verweis auf ATTRIBUTIONS.md). Datenschutz-Kurzfassung (keine Cookies/Tracker/Konten, Standort nur nach Aktion, Koordinaten an Open-Meteo/DWD, lokale Speicherung, Cache löschen).
   - Lokale Entwicklung (Node 24 laut .nvmrc; npm ci; npm run dev; lint, typecheck, test, build; Unterpfad-Build BASE_PATH=/WetterApp/ npm run build + preview; npm run budgets; npm run e2e inkl. e2e:install; npm run smoke als opt-in Live-Test).
   - GitHub Pages Deployment (Repository anlegen, Settings → Pages → Source: GitHub Actions; Push auf main; Workflow deploy.yml Ablauf inkl. Budgets; BASE_PATH wird für Projektseiten automatisch aus dem Repo-Namen abgeleitet, bei username.github.io "/"; .nojekyll; Hinweis auf Hash-Routing und Service-Worker-Scope; keine Secrets).
   - Teststrategie (Unit, Komponenten/MSW, E2E Chromium+WebKit, Smoke opt-in, manuelle Gerätematrix; was automatisiert ist und was nicht).
   - Performance-Budgets mit den tatsächlich gemessenen Werten aus `npm run budgets` und deren Status; Abweichungen begründet.
   - Bekannte Grenzen & Risiken (DWD nur Deutschland, Kartenkacheln nicht offline, Ensembles unterdispersiv, Modellwerte keine Messungen, Open-Meteo Free-Tier nicht-kommerziell, WMS-Layer können sich ändern).
   - Mitwirkung/Lizenz: App-Code-Lizenz vom Betreiber festzulegen; Drittlizenzen siehe ATTRIBUTIONS.md und LICENSES/.
2. ATTRIBUTIONS.md final gegen §13.1 abgleichen: Open-Meteo.com (CC BY 4.0, Quellenübersicht), DWD (CC BY 4.0, WFS/WMS/Radar), CAMS/Copernicus über Open-Meteo, OpenFreeMap/OpenMapTiles/OpenStreetMap, Jost (SIL OFL 1.1, Lizenztext in LICENSES/Jost-OFL-1.1.txt und public/fonts/OFL-Jost.txt). Vollständige URLs und Stand/Version.
3. Prüfe, dass die App selbst (WeatherPage-Footer, SourcesPage, AlertsSection, Karte) dieselben Pflicht-Attributionen zeigt; ergänze fehlende Hinweise minimal (nur Text/Links).
4. .github/workflows/deploy.yml prüfen: Node aus .nvmrc, npm ci, lint, typecheck, test -- --run, build mit BASE_PATH, budgets, configure-pages, upload-pages-artifact (dist), deploy-pages im Job deploy mit environment github-pages; minimale Permissions; keine Secrets.
5. Keine Code-Änderungen außer ggf. Attributions-Texten/Links und Doku.

Am Ende müssen lint, typecheck, Tests und build grün sein.'

add_step "m6-05" "M6" "11 12 9.5" \
  "Abnahme gegen §11: Lücken schließen, Lighthouse versuchen, Abnahmeprotokoll" \
'Gehe die Abnahmekriterien aus §11 und die Risiken aus §12 systematisch durch und schließe echte Lücken – ohne neue Features zu erfinden:

1. Funktions- und Fehlerpfade prüfen (Code lesen, gezielt Tests ergänzen): Einheiten-/Theme-/Uhrzeitwechsel ohne Netzabruf; Cache-Grenzen (8 Orte), Verhalten bei 429/500/Offline/Quota; Alt-Daten-Hinweise (Ensemble > 12 h); Orteverwaltung (12 Limit, Dedupe, Sortieren, Löschen des aktiven Orts); Deep-Links; Deutschland-Beschränkung von Warnungen und Radar-Layer.
2. Barrierefreiheit & Design prüfen: nur monochrome Tokens (keine Buntfarben, keine Hex-Werte außerhalb src/styles/tokens.css und der Karten-Style-Konstanten in mapStyle.ts), sichtbarer Fokus überall, Touch-Ziele ≥ 44 px, prefers-reduced-motion (auch Karten-Play), Diagramme mit role="img" + Textalternative/Datentabelle, aria-live-Meldungen, semantische Überschriftenhierarchie (genau ein h1 pro Seite), Dark Mode vollständig. Behebe gefundene Mängel klein und gezielt.
3. Sicherheit/Transparenz: keine Tracker-/Analytics-/Cookie-Bibliotheken, keine API-Keys/Secrets, keine externen Font-Requests, keine Google-Fonts; alle Quellen-Attributionen sichtbar. Prüfe per grep über src/, index.html, public/ und package.json.
4. Performance: `BASE_PATH=/WetterApp/ npm run build && npm run budgets` muss bestehen; initiales JS ≤ 200 KB gzip, Karten-Chunk lazy und ≤ 400 KB gzip, Fonts ≤ 60 KB. Bei Überschreitung gezielt optimieren (Lazy-Loading, Imports).
5. Lighthouse (optional, nur wenn in dieser Umgebung ein Chrome/Chromium verfügbar ist): Preview-Build mit Unterpfad starten und mobilen Lighthouse-Lauf versuchen (`npx --yes lighthouse@12 <url> --only-categories=performance,accessibility,best-practices,pwa --chrome-flags="--headless=new --no-sandbox" --output=json --output-path=.pi-build/lighthouse.json --quiet`, ggf. mit gemockten APIs nicht aussagekräftig – dann als eingeschränkt kennzeichnen). Ergebnisse (oder den Grund, warum kein Lauf möglich war) in README unter "Abnahmestand" ehrlich dokumentieren. Keine Lighthouse-Abhängigkeit ins Projekt aufnehmen.
6. README-Abschnitt "Abnahmestand" ergänzen: Checkliste der Kriterien aus §11 mit Status (erfüllt / teilweise / offen), Verweis auf den Nachweis (Testdatei oder Befehl) und einer ehrlichen Liste dessen, was nur manuell auf echten Geräten geprüft werden kann (iPhone Safari, Android Chrome, Installation, Standalone, Offline auf Gerät, echte Live-APIs). Keine erfundenen Testergebnisse.
7. Abschlussprüfung ausführen und Fehler beheben: `npm run lint`, `npm run typecheck`, `npm test -- --run`, `BASE_PATH=/WetterApp/ npm run build`, `npm run budgets`; `npm run e2e` erneut, falls Änderungen E2E-relevantes berührt haben. Committe nichts.

Am Ende müssen alle genannten Befehle grün sein und der Abnahmestand dokumentiert sein.'

# =============================================================================
# PRÜFUNGEN je Schritt (objektive Abnahmekriterien nach jedem pi-Lauf)
# =============================================================================
check_core() {
  local fail=0
  echo "== typecheck =="
  npm run --silent typecheck || { echo "TYPECHECK FEHLGESCHLAGEN"; fail=1; }
  echo "== lint =="
  npm run --silent lint || { echo "LINT FEHLGESCHLAGEN"; fail=1; }
  return "$fail"
}

check_build() {
  local base="${1:-/}"
  echo "== build (BASE_PATH=$base) =="
  if BASE_PATH="$base" npm run --silent build; then
    return 0
  fi
  echo "BUILD FEHLGESCHLAGEN (BASE_PATH=$base)"
  return 1
}

run_vitest_files() {
  local f fail=0
  for f in "$@"; do
    if [ ! -f "$f" ]; then echo "FEHLT: $f"; fail=1; fi
  done
  [ "$fail" -eq 0 ] || return 1
  echo "== vitest: $* =="
  if node_modules/.bin/vitest run "$@"; then
    return 0
  fi
  echo "VITEST FEHLGESCHLAGEN: $*"
  return 1
}

check_dist_pwa() {
  local f fail=0 magic
  for f in dist/index.html dist/sw.js dist/icons/icon-192.png dist/icons/icon-512.png dist/icons/maskable-512.png dist/icons/apple-touch-icon.png; do
    [ -s "$f" ] || { echo "FEHLT/leer in dist: $f"; fail=1; }
  done
  if [ ! -s dist/manifest.webmanifest ] && [ ! -s dist/manifest.json ]; then
    echo "FEHLT in dist: manifest.webmanifest (oder manifest.json)"
    fail=1
  fi
  [ -e dist/.nojekyll ] || { echo "FEHLT in dist: .nojekyll"; fail=1; }
  if [ -d dist/assets ]; then
    if ! ls dist/assets/jost*.woff2 >/dev/null 2>&1; then
      echo "FEHLT: Font-Asset dist/assets/jost*.woff2"
      fail=1
    fi
  else
    echo "FEHLT: dist/assets"
    fail=1
  fi
  for f in dist/icons/icon-192.png dist/icons/icon-512.png dist/icons/maskable-512.png dist/icons/apple-touch-icon.png; do
    [ -s "$f" ] || continue
    magic="$(od -An -tx1 -N4 "$f" | tr -d ' \n')"
    if [ "$magic" != "89504e47" ]; then
      echo "KEIN PNG: $f (Signatur: $magic)"
      fail=1
    fi
  done
  return "$fail"
}

run_e2e() {
  if [ ! -x node_modules/.bin/playwright ]; then
    echo "FEHLT: node_modules/.bin/playwright"
    return 1
  fi
  echo "== playwright test =="
  if command -v timeout >/dev/null 2>&1; then
    timeout 1500 node_modules/.bin/playwright test
  else
    node_modules/.bin/playwright test
  fi
}

run_checks() {
  local id="$1" fail=0 sz badhex hits

  case "$id" in
    # ------------------------------------------------------------------ M0
    m0-01)
      need_files package.json vite.config.ts tsconfig.json index.html src/main.tsx src/app/App.tsx src/vite-env.d.ts README.md .gitignore || fail=1
      need_file_any .git || fail=1
      [ -x node_modules/.bin/vitest ] || { echo "FEHLT: node_modules (npm install)"; fail=1; }
      need_grep '"type"[[:space:]]*:[[:space:]]*"module"' package.json || fail=1
      need_grep 'react-router-dom' package.json || fail=1
      need_grep 'vitest' package.json || fail=1
      need_grep 'maplibre-gl' package.json || fail=1
      need_grep 'vite-plugin-pwa' package.json || fail=1
      echo "== typecheck =="
      npm run --silent typecheck || { echo "TYPECHECK FEHLGESCHLAGEN"; fail=1; }
      check_build / || fail=1
      ;;
    m0-02)
      need_files eslint.config.js .prettierrc.json src/test/setup.ts src/test/smoke.test.ts || fail=1
      run_vitest_files src/test/smoke.test.ts || fail=1
      check_core || fail=1
      check_build / || fail=1
      ;;
    m0-03)
      need_files .github/workflows/deploy.yml public/icons/icon.svg public/icons/icon-maskable.svg scripts/generate-icons.mjs public/icons/icon-192.png public/icons/icon-512.png public/icons/maskable-512.png public/icons/apple-touch-icon.png src/pwa/registerSW.ts || fail=1
      need_file_any public/.nojekyll || fail=1
      need_grep 'deploy-pages' .github/workflows/deploy.yml || fail=1
      need_grep 'upload-pages-artifact' .github/workflows/deploy.yml || fail=1
      need_grep 'BASE_PATH' .github/workflows/deploy.yml || fail=1
      need_grep 'vite-plugin-pwa' vite.config.ts || fail=1
      need_grep 'registerSW' src/main.tsx || fail=1
      need_grep 'manifest' vite.config.ts || fail=1
      check_core || fail=1
      check_build /WetterApp/ || fail=1
      check_dist_pwa || fail=1
      ;;

    # ------------------------------------------------------------------ M1
    m1-01)
      need_files src/domain/types.ts src/domain/units.ts src/domain/time.ts src/domain/units.test.ts src/domain/time.test.ts || fail=1
      need_grep 'formatTemperature' src/domain/units.ts || fail=1
      need_grep 'windArrowRotation' src/domain/units.ts || fail=1
      need_grep 'groupByLocalDay|formatDayLabel' src/domain/time.ts || fail=1
      run_vitest_files src/domain/units.test.ts src/domain/time.test.ts || fail=1
      check_core || fail=1
      ;;
    m1-02)
      need_files src/domain/weatherCodes.ts src/domain/nowcast.ts src/domain/trends.ts src/domain/weatherCodes.test.ts src/domain/nowcast.test.ts src/domain/trends.test.ts || fail=1
      need_grep 'NOWCAST_THRESHOLD_MM|0.1' src/domain/nowcast.ts || fail=1
      need_grep 'pressureTrend' src/domain/trends.ts || fail=1
      run_vitest_files src/domain/weatherCodes.test.ts src/domain/nowcast.test.ts src/domain/trends.test.ts || fail=1
      check_core || fail=1
      ;;
    m1-03)
      need_files src/domain/alerts.ts src/domain/astro.ts src/domain/alerts.test.ts src/domain/astro.test.ts || fail=1
      need_grep 'parseDwdAlert|filterRelevantAlerts' src/domain/alerts.ts || fail=1
      need_grep 'getMoonPhase' src/domain/astro.ts || fail=1
      run_vitest_files src/domain/alerts.test.ts src/domain/astro.test.ts || fail=1
      check_core || fail=1
      ;;
    m1-04)
      need_files src/api/endpoints.ts src/api/http.ts src/api/schemas.ts src/api/openMeteo.ts src/api/ensemble.ts src/api/geocoding.ts src/test/fixtures.ts src/test/handlers.ts src/test/server.ts src/test/setup.ts || fail=1
      need_files src/api/http.test.ts src/api/openMeteo.test.ts src/api/ensemble.test.ts src/api/geocoding.test.ts src/api/schemas.test.ts || fail=1
      need_grep 'DataFormatError' src/api/http.ts || fail=1
      need_grep 'HttpError' src/api/http.ts || fail=1
      need_grep 'passthrough' src/api/schemas.ts || fail=1
      need_grep 'ecmwf_ifs025' src/api/ensemble.ts || fail=1
      run_vitest_files src/api/http.test.ts src/api/openMeteo.test.ts src/api/ensemble.test.ts src/api/geocoding.test.ts src/api/schemas.test.ts || fail=1
      check_core || fail=1
      ;;
    m1-05)
      need_files src/api/regions.ts src/api/airQuality.ts src/api/dwdWarnings.ts src/api/airQuality.test.ts src/api/dwdWarnings.test.ts || fail=1
      need_grep 'Warnungen_Gemeinden_vereinigt' src/api/dwdWarnings.ts || fail=1
      need_grep 'INTERSECTS' src/api/dwdWarnings.ts || fail=1
      need_grep 'isInGermany' src/api/regions.ts || fail=1
      need_grep 'fetchPollen' src/api/airQuality.ts || fail=1
      run_vitest_files src/api/airQuality.test.ts src/api/dwdWarnings.test.ts || fail=1
      check_core || fail=1
      ;;
    m1-06)
      need_files src/api/cache.ts src/features/places/placesStore.ts src/features/places/usePlaces.ts src/features/settings/settingsStore.ts src/features/settings/useSettings.ts src/api/cache.test.ts src/features/places/placesStore.test.ts src/features/settings/settingsStore.test.ts || fail=1
      need_grep 'fake-indexeddb' package.json || fail=1
      need_grep 'MAX_PLACES' src/features/places/placesStore.ts || fail=1
      need_grep 'schemaVersion' src/api/cache.ts || fail=1
      run_vitest_files src/api/cache.test.ts src/features/places/placesStore.test.ts src/features/settings/settingsStore.test.ts || fail=1
      check_core || fail=1
      ;;
    m1-07)
      need_files src/pwa/useOnline.ts src/api/queries.ts src/api/queries.test.ts src/pwa/useOnline.test.tsx || fail=1
      need_grep 'useCachedQuery' src/api/queries.ts || fail=1
      need_grep 'shouldRetry' src/api/queries.ts || fail=1
      need_grep 'createQueryClient' src/api/queries.ts || fail=1
      need_grep 'readCache' src/api/queries.ts || fail=1
      run_vitest_files src/api/queries.test.ts src/pwa/useOnline.test.tsx || fail=1
      check_core || fail=1
      ;;
    m1-08)
      need_files src/features/places/geolocation.ts src/components/useDebouncedValue.ts src/features/places/PlaceSearch.tsx src/features/places/LocationButton.tsx src/features/places/PlaceSearch.test.tsx src/features/places/LocationButton.test.tsx || fail=1
      need_grep 'enableHighAccuracy' src/features/places/geolocation.ts || fail=1
      need_grep 'getCurrentPosition' src/features/places/geolocation.ts || fail=1
      run_vitest_files src/features/places/PlaceSearch.test.tsx src/features/places/LocationButton.test.tsx || fail=1
      check_core || fail=1
      ;;
    m1-09)
      need_files src/app/ErrorBoundary.tsx src/app/router.tsx src/app/App.tsx src/features/places/SetupScreen.tsx src/features/places/PlacesPage.tsx src/features/weather/WeatherPage.tsx src/app/router.test.tsx src/features/places/PlacesPage.test.tsx || fail=1
      need_grep 'createHashRouter' src/app/router.tsx || fail=1
      need_grep 'ErrorBoundary' src/app/App.tsx || fail=1
      run_vitest_files src/app/router.test.tsx src/features/places/PlacesPage.test.tsx || fail=1
      check_core || fail=1
      check_build / || fail=1
      ;;
    m1-10)
      need_files src/features/weather/WeatherPage.tsx src/features/weather/WeatherPage.test.tsx || fail=1
      need_grep 'useForecast' src/features/weather/WeatherPage.tsx || fail=1
      need_grep 'describeNowcast|Nowcast' src/features/weather/WeatherPage.tsx || fail=1
      run_vitest_files src/features/weather/WeatherPage.test.tsx || fail=1
      check_core || fail=1
      check_build / || fail=1
      ;;
    m1-11)
      need_files src/features/weather/WeatherPageDetails.test.tsx src/features/weather/WeatherPage.test.tsx || fail=1
      need_grep 'useAirQuality' src/features/weather/WeatherPage.tsx || fail=1
      need_grep 'useDwdWarnings' src/features/weather/WeatherPage.tsx || fail=1
      need_grep 'Vorabinformation' src/features/weather/WeatherPage.tsx || fail=1
      run_vitest_files src/features/weather/WeatherPage.test.tsx src/features/weather/WeatherPageDetails.test.tsx || fail=1
      check_core || fail=1
      check_build / || fail=1
      ;;

    # ------------------------------------------------------------------ M2
    m2-01)
      need_files src/styles/tokens.css src/styles/reset.css src/styles/global.css src/assets/fonts/jost-latin-wght.woff2 src/styles/tokens.test.ts public/fonts/OFL-Jost.txt || fail=1
      if [ -f src/assets/fonts/jost-latin-wght.woff2 ]; then
        sz="$(wc -c < src/assets/fonts/jost-latin-wght.woff2 | tr -d ' ')"
        if [ "$sz" -gt 61440 ]; then echo "FONT ZU GROSS: ${sz} Bytes (> 61440)"; fail=1; fi
      fi
      need_grep '\-\-paper' src/styles/tokens.css || fail=1
      need_grep '\-\-ink' src/styles/tokens.css || fail=1
      need_grep 'prefers-color-scheme' src/styles/tokens.css || fail=1
      need_grep 'prefers-reduced-motion' src/styles/global.css || fail=1
      need_grep 'focus-visible' src/styles/global.css || fail=1
      need_grep 'jost-latin-wght' src/styles/global.css || fail=1
      run_vitest_files src/styles/tokens.test.ts || fail=1
      check_core || fail=1
      check_build /WetterApp/ || fail=1
      ;;
    m2-02)
      need_files src/features/settings/useTheme.ts src/components/NavTabs.tsx src/app/AppLayout.tsx src/styles/layout.css src/features/settings/useTheme.test.tsx src/app/AppLayout.test.tsx || fail=1
      need_grep 'Zum Inhalt springen' src/app/AppLayout.tsx || fail=1
      need_grep 'data-theme' src/features/settings/useTheme.ts || fail=1
      run_vitest_files src/features/settings/useTheme.test.tsx src/app/AppLayout.test.tsx || fail=1
      check_core || fail=1
      check_build / || fail=1
      ;;
    m2-03)
      need_files src/components/WeatherGlyph.tsx src/components/WeatherGlyph.test.tsx || fail=1
      need_grep 'data-category' src/components/WeatherGlyph.tsx || fail=1
      run_vitest_files src/components/WeatherGlyph.test.tsx || fail=1
      check_core || fail=1
      ;;
    m2-04)
      need_files src/features/weather/Hero.tsx src/features/weather/Nowcast.tsx src/features/weather/Hero.test.tsx src/features/weather/Nowcast.test.tsx || fail=1
      need_grep 'WeatherGlyph' src/features/weather/Hero.tsx || fail=1
      need_grep 'describeNowcast' src/features/weather/Nowcast.tsx || fail=1
      need_grep 'Hero' src/features/weather/WeatherPage.tsx || fail=1
      run_vitest_files src/features/weather/Hero.test.tsx src/features/weather/Nowcast.test.tsx src/features/weather/WeatherPage.test.tsx || fail=1
      check_core || fail=1
      check_build / || fail=1
      ;;
    m2-05)
      need_files src/features/weather/HourlyStrip.tsx src/features/weather/HourlyChart.tsx src/features/weather/HourlySection.tsx src/features/weather/HourlySection.test.tsx || fail=1
      need_grep 'role="img"' src/features/weather/HourlyChart.tsx || fail=1
      need_grep 'Datentabelle' src/features/weather/HourlyChart.tsx || fail=1
      need_grep 'HourlySection' src/features/weather/WeatherPage.tsx || fail=1
      run_vitest_files src/features/weather/HourlySection.test.tsx src/features/weather/WeatherPage.test.tsx || fail=1
      check_core || fail=1
      check_build / || fail=1
      ;;
    m2-06)
      need_files src/features/weather/DailyList.tsx src/features/weather/DailyRow.tsx src/features/weather/DayDetails.tsx src/features/weather/DailyList.test.tsx || fail=1
      need_grep 'aria-expanded' src/features/weather/DailyRow.tsx || fail=1
      need_grep 'DailyList' src/features/weather/WeatherPage.tsx || fail=1
      run_vitest_files src/features/weather/DailyList.test.tsx src/features/weather/WeatherPage.test.tsx || fail=1
      check_core || fail=1
      check_build / || fail=1
      ;;
    m2-07)
      need_files src/features/weather/DetailsGrid.tsx src/features/weather/DetailsGrid.test.tsx || fail=1
      need_grep 'pressureTrend' src/features/weather/DetailsGrid.tsx || fail=1
      need_grep 'getMoonPhase' src/features/weather/DetailsGrid.tsx || fail=1
      need_grep 'windArrowRotation' src/features/weather/DetailsGrid.tsx || fail=1
      need_grep 'DetailsGrid' src/features/weather/WeatherPage.tsx || fail=1
      run_vitest_files src/features/weather/DetailsGrid.test.tsx src/features/weather/WeatherPage.test.tsx || fail=1
      check_core || fail=1
      check_build / || fail=1
      ;;
    m2-08)
      need_files src/components/BottomSheet.tsx src/styles/components.css src/components/BottomSheet.test.tsx || fail=1
      need_grep 'role="dialog"' src/components/BottomSheet.tsx || fail=1
      need_grep 'aria-modal' src/components/BottomSheet.tsx || fail=1
      need_grep 'prefers-reduced-motion' src/styles/components.css || fail=1
      need_grep '44px' src/styles/components.css || fail=1
      run_vitest_files src/components/BottomSheet.test.tsx || fail=1
      check_core || fail=1
      check_build / || fail=1
      ;;

    # ------------------------------------------------------------------ M3
    m3-01)
      need_files src/domain/uncertainty.ts src/domain/uncertainty.test.ts || fail=1
      need_grep 'computeBand' src/domain/uncertainty.ts || fail=1
      need_grep 'aggregateDaily' src/domain/uncertainty.ts || fail=1
      need_grep 'rainProbability' src/domain/uncertainty.ts || fail=1
      run_vitest_files src/domain/uncertainty.test.ts || fail=1
      check_core || fail=1
      ;;
    m3-02)
      need_files src/features/uncertainty/RangeChart.tsx src/features/uncertainty/DailyBandBar.tsx src/features/uncertainty/RangeChart.test.tsx || fail=1
      need_grep 'role="img"' src/features/uncertainty/RangeChart.tsx || fail=1
      need_grep 'stroke-dasharray' src/features/uncertainty/RangeChart.tsx || fail=1
      need_grep 'role="img"' src/features/uncertainty/DailyBandBar.tsx || fail=1
      run_vitest_files src/features/uncertainty/RangeChart.test.tsx || fail=1
      check_core || fail=1
      ;;
    m3-03)
      need_files src/features/uncertainty/UncertaintyPanel.tsx src/features/uncertainty/UncertaintyPanel.test.tsx || fail=1
      need_grep 'Ensemble wird geladen' src/features/uncertainty/UncertaintyPanel.tsx || fail=1
      need_grep 'UncertaintyPanel' src/features/weather/WeatherPage.tsx || fail=1
      need_grep 'DailyBandBar' src/features/weather/WeatherPage.tsx || fail=1
      run_vitest_files src/features/uncertainty/UncertaintyPanel.test.tsx src/features/weather/WeatherPage.test.tsx src/features/weather/DailyList.test.tsx || fail=1
      check_core || fail=1
      check_build / || fail=1
      ;;
    m3-04)
      need_files src/features/uncertainty/InfoPage.tsx src/features/uncertainty/InfoPage.test.tsx || fail=1
      need_grep 'Was ist ein Ensemble' src/features/uncertainty/InfoPage.tsx || fail=1
      need_grep 'Was bedeuten 25' src/features/uncertainty/InfoPage.tsx || fail=1
      need_grep 'BottomSheet|Was bedeutet das' src/features/weather/WeatherPage.tsx || fail=1
      run_vitest_files src/features/uncertainty/InfoPage.test.tsx || fail=1
      check_core || fail=1
      check_build / || fail=1
      ;;
    m3-05)
      need_files src/features/uncertainty/UncertaintyPanel.cache.test.tsx || fail=1
      need_grep 'writeCache|readCache' src/features/uncertainty/UncertaintyPanel.cache.test.tsx || fail=1
      run_vitest_files src/features/uncertainty/UncertaintyPanel.cache.test.tsx src/features/uncertainty/UncertaintyPanel.test.tsx || fail=1
      check_core || fail=1
      ;;

    # ------------------------------------------------------------------ M4
    m4-01)
      need_files src/features/map/layers.ts src/features/map/wms.ts src/features/map/capabilities.ts src/features/map/wms.test.ts src/features/map/capabilities.test.ts || fail=1
      need_grep 'Warnungen_Gemeinden_vereinigt' src/features/map/layers.ts || fail=1
      need_grep 'Niederschlagsradar' src/features/map/layers.ts || fail=1
      need_grep 'Icon-eu_reg00625_fd_sl_QFF' src/features/map/layers.ts || fail=1
      need_grep 'EPSG:3857' src/features/map/wms.ts || fail=1
      need_grep 'parseWmsCapabilities' src/features/map/capabilities.ts || fail=1
      run_vitest_files src/features/map/wms.test.ts src/features/map/capabilities.test.ts || fail=1
      check_core || fail=1
      ;;
    m4-02)
      need_files src/features/map/timeline.ts src/features/map/useLayerCapabilities.ts src/features/map/timeline.test.ts src/features/map/useLayerCapabilities.test.tsx || fail=1
      need_grep 'computeTimeline' src/features/map/timeline.ts || fail=1
      need_grep 'wms-caps' src/features/map/useLayerCapabilities.ts || fail=1
      need_grep 'wmscaps' src/features/map/useLayerCapabilities.ts || fail=1
      run_vitest_files src/features/map/timeline.test.ts src/features/map/useLayerCapabilities.test.tsx || fail=1
      check_core || fail=1
      ;;
    m4-03)
      need_files src/features/map/webgl.ts src/features/map/mapStyle.ts src/features/map/BigPictureMap.tsx src/features/map/mapStyle.test.ts src/features/map/BigPictureMap.test.tsx || fail=1
      need_grep 'import\("maplibre-gl"\)' src/features/map/BigPictureMap.tsx || fail=1
      need_grep 'raster-saturation' src/features/map/BigPictureMap.tsx || fail=1
      need_grep 'attributionControl' src/features/map/BigPictureMap.tsx || fail=1
      run_vitest_files src/features/map/mapStyle.test.ts src/features/map/BigPictureMap.test.tsx || fail=1
      check_core || fail=1
      check_build /WetterApp/ || fail=1
      ;;
    m4-04)
      need_files src/features/map/LayerChips.tsx src/features/map/Timeline.tsx src/features/map/Legend.tsx src/features/map/map.css src/features/map/LayerChips.test.tsx src/features/map/Timeline.test.tsx src/features/map/Legend.test.tsx || fail=1
      need_grep 'aria-pressed' src/features/map/LayerChips.tsx || fail=1
      need_grep 'aria-valuetext' src/features/map/Timeline.tsx || fail=1
      need_grep 'aria-expanded' src/features/map/Legend.tsx || fail=1
      run_vitest_files src/features/map/LayerChips.test.tsx src/features/map/Timeline.test.tsx src/features/map/Legend.test.tsx || fail=1
      check_core || fail=1
      ;;
    m4-05)
      need_files src/features/map/useReducedMotion.ts src/features/map/MapPage.tsx src/features/map/MapPage.test.tsx || fail=1
      need_grep 'lazy\(' src/features/map/MapPage.tsx || fail=1
      need_grep 'computeTimeline' src/features/map/MapPage.tsx || fail=1
      need_grep 'Suspense' src/features/map/MapPage.tsx || fail=1
      need_grep 'lazy' src/app/router.tsx || fail=1
      need_grep 'OpenFreeMap' src/features/map/MapPage.tsx || fail=1
      run_vitest_files src/features/map/MapPage.test.tsx || fail=1
      check_core || fail=1
      check_build /WetterApp/ || fail=1
      ;;
    m4-06)
      need_files src/features/map/MapFallback.tsx src/features/map/MapFallback.test.tsx || fail=1
      need_grep 'ohne WebGL2' src/features/map/MapFallback.tsx || fail=1
      need_grep 'europeBbox3857' src/features/map/MapFallback.tsx || fail=1
      run_vitest_files src/features/map/MapFallback.test.tsx src/features/map/MapPage.test.tsx || fail=1
      check_core || fail=1
      check_build /WetterApp/ || fail=1
      ;;

    # ------------------------------------------------------------------ M5
    m5-01)
      need_files src/features/settings/SettingsPage.tsx src/features/settings/SettingsPage.test.tsx || fail=1
      need_grep 'Cache leeren' src/features/settings/SettingsPage.tsx || fail=1
      need_grep 'clearCache' src/features/settings/SettingsPage.tsx || fail=1
      need_grep 'SettingsPage' src/app/router.tsx || fail=1
      run_vitest_files src/features/settings/SettingsPage.test.tsx || fail=1
      check_core || fail=1
      check_build / || fail=1
      ;;
    m5-02)
      need_files src/pwa/install.ts src/pwa/ReloadPrompt.tsx src/features/settings/InstallHint.tsx src/features/settings/InstallTip.tsx src/pwa/install.test.ts src/pwa/ReloadPrompt.test.tsx src/features/settings/InstallHint.test.tsx || fail=1
      need_grep 'beforeinstallprompt' src/pwa/install.ts || fail=1
      need_grep 'Neue Version verfügbar' src/pwa/ReloadPrompt.tsx || fail=1
      need_grep 'ReloadPrompt' src/app/App.tsx || fail=1
      need_grep 'InstallHint' src/features/settings/SettingsPage.tsx || fail=1
      run_vitest_files src/pwa/install.test.ts src/pwa/ReloadPrompt.test.tsx src/features/settings/InstallHint.test.tsx src/features/settings/SettingsPage.test.tsx || fail=1
      check_core || fail=1
      check_build / || fail=1
      ;;
    m5-03)
      need_files src/components/OfflineBanner.tsx src/components/OfflineBanner.test.tsx src/features/weather/WeatherPage.offline.test.tsx || fail=1
      need_grep 'Offline – Daten vom' src/components/OfflineBanner.tsx || fail=1
      need_grep 'OfflineBanner' src/features/weather/WeatherPage.tsx || fail=1
      need_grep 'noch keine gespeicherten Wetterdaten' src/features/weather/WeatherPage.tsx || fail=1
      need_grep 'OfflineBanner' src/features/places/PlacesPage.tsx || fail=1
      run_vitest_files src/components/OfflineBanner.test.tsx src/features/weather/WeatherPage.offline.test.tsx src/features/weather/WeatherPage.test.tsx || fail=1
      check_core || fail=1
      check_build / || fail=1
      ;;
    m5-04)
      need_files src/features/settings/SourcesPage.tsx ATTRIBUTIONS.md LICENSES/Jost-OFL-1.1.txt src/features/settings/SourcesPage.test.tsx || fail=1
      need_grep 'Open-Meteo' ATTRIBUTIONS.md || fail=1
      need_grep 'CC BY 4.0' ATTRIBUTIONS.md || fail=1
      need_grep 'Deutscher Wetterdienst' ATTRIBUTIONS.md || fail=1
      need_grep 'CAMS' ATTRIBUTIONS.md || fail=1
      need_grep 'OpenFreeMap' ATTRIBUTIONS.md || fail=1
      need_grep 'OpenStreetMap' ATTRIBUTIONS.md || fail=1
      need_grep 'SIL Open Font License' ATTRIBUTIONS.md || fail=1
      need_grep 'info/quellen' src/app/router.tsx || fail=1
      run_vitest_files src/features/settings/SourcesPage.test.tsx || fail=1
      check_core || fail=1
      check_build / || fail=1
      ;;
    m5-05)
      need_files src/features/places/share.ts src/features/places/share.test.tsx src/features/weather/WeatherPage.navigation.test.tsx || fail=1
      need_grep 'navigator.share' src/features/places/share.ts || fail=1
      need_grep 'Ort teilen' src/features/weather/WeatherPage.tsx || fail=1
      need_grep 'focus\(' src/features/weather/WeatherPage.tsx || fail=1
      run_vitest_files src/features/places/share.test.tsx src/features/weather/WeatherPage.navigation.test.tsx || fail=1
      check_core || fail=1
      check_build / || fail=1
      ;;
    m5-06)
      need_files src/features/weather/AirQualitySection.tsx src/features/weather/AlertsSection.tsx src/features/weather/AirQualitySection.test.tsx src/features/weather/AlertsSection.test.tsx || fail=1
      need_grep 'AirQualitySection' src/features/weather/WeatherPage.tsx || fail=1
      need_grep 'AlertsSection' src/features/weather/WeatherPage.tsx || fail=1
      need_grep 'Vorabinformation' src/features/weather/AlertsSection.tsx || fail=1
      need_grep 'role="img"' src/features/weather/AirQualitySection.tsx || fail=1
      run_vitest_files src/features/weather/AirQualitySection.test.tsx src/features/weather/AlertsSection.test.tsx src/features/weather/WeatherPageDetails.test.tsx src/features/weather/WeatherPage.test.tsx || fail=1
      check_core || fail=1
      check_build / || fail=1
      ;;

    # ------------------------------------------------------------------ M6
    m6-01)
      need_files scripts/smoke-api.mjs || fail=1
      node --check scripts/smoke-api.mjs || fail=1
      need_grep '"smoke"' package.json || fail=1
      need_grep 'api.open-meteo.com' scripts/smoke-api.mjs || fail=1
      need_grep 'ensemble-api.open-meteo.com' scripts/smoke-api.mjs || fail=1
      need_grep 'Warnungen_Gemeinden_vereinigt' scripts/smoke-api.mjs || fail=1
      need_grep 'openfreemap' scripts/smoke-api.mjs || fail=1
      need_grep 'Icon-eu_reg00625_fd_sl_QFF' scripts/smoke-api.mjs || fail=1
      check_core || fail=1
      ;;
    m6-02)
      need_files playwright.config.ts e2e/first-start.spec.ts e2e/places.spec.ts e2e/settings.spec.ts e2e/map.spec.ts e2e/offline-errors.spec.ts || fail=1
      need_grep '"e2e"' package.json || fail=1
      need_grep 'WetterApp' playwright.config.ts || fail=1
      need_grep 'webkit' playwright.config.ts || fail=1
      need_grep 'serviceWorker' e2e/offline-errors.spec.ts || fail=1
      if [ -x node_modules/.bin/playwright ]; then
        echo "== playwright --list =="
        node_modules/.bin/playwright test --list || fail=1
      else
        echo "FEHLT: node_modules/.bin/playwright"
        fail=1
      fi
      run_e2e || fail=1
      check_core || fail=1
      ;;
    m6-03)
      need_files scripts/check-budgets.mjs || fail=1
      node --check scripts/check-budgets.mjs || fail=1
      need_grep '"budgets"' package.json || fail=1
      need_grep 'npm run budgets' .github/workflows/deploy.yml || fail=1
      check_build /WetterApp/ || fail=1
      echo "== budgets =="
      npm run --silent budgets || { echo "PERFORMANCE-BUDGETS ÜBERSCHRITTEN"; fail=1; }
      check_core || fail=1
      ;;
    m6-04)
      need_files README.md ATTRIBUTIONS.md LICENSES/Jost-OFL-1.1.txt || fail=1
      need_grep 'GitHub Pages' README.md || fail=1
      need_grep 'BASE_PATH' README.md || fail=1
      need_grep 'npm run e2e' README.md || fail=1
      need_grep 'npm run smoke' README.md || fail=1
      need_grep 'npm run budgets' README.md || fail=1
      need_grep 'Bekannte Grenzen|Grenzen' README.md || fail=1
      need_grep 'Open-Meteo' ATTRIBUTIONS.md || fail=1
      need_grep 'Deutscher Wetterdienst' ATTRIBUTIONS.md || fail=1
      need_grep 'OpenFreeMap' ATTRIBUTIONS.md || fail=1
      need_grep 'CAMS' ATTRIBUTIONS.md || fail=1
      need_grep 'SIL Open Font License' ATTRIBUTIONS.md || fail=1
      need_grep 'npm run budgets' .github/workflows/deploy.yml || fail=1
      check_core || fail=1
      ;;
    m6-05)
      need_files README.md ATTRIBUTIONS.md LICENSES/Jost-OFL-1.1.txt scripts/smoke-api.mjs scripts/check-budgets.mjs playwright.config.ts || fail=1
      need_grep 'Abnahmestand' README.md || fail=1
      check_core || fail=1
      echo "== vollständige Vitest-Suite =="
      node_modules/.bin/vitest run || { echo "VITEST FEHLGESCHLAGEN"; fail=1; }
      check_build /WetterApp/ || fail=1
      check_dist_pwa || fail=1
      echo "== budgets =="
      npm run --silent budgets || { echo "PERFORMANCE-BUDGETS ÜBERSCHRITTEN"; fail=1; }
      # Monochrom-Prüfung: keine Hex-Farben außerhalb tokens.css
      badhex="$(grep -rInE '#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?\b' src --include='*.css' 2>/dev/null | grep -v '^src/styles/tokens.css:' || true)"
      if [ -n "$badhex" ]; then
        echo "HEX-FARBEN außerhalb src/styles/tokens.css:"
        echo "$badhex"
        fail=1
      fi
      # Keine Tracker/Analytics in Produktionscode
      hits="$(find src public -type f ! -path 'src/test/*' ! -name '*.test.*' -print 2>/dev/null | xargs grep -IlE 'google-analytics|googletagmanager|plausible\.io|matomo|hotjar|facebook\.net|mixpanel' 2>/dev/null || true; grep -IlE 'google-analytics|googletagmanager|plausible\.io|matomo|hotjar|facebook\.net|mixpanel' index.html package.json 2>/dev/null || true)"
      if [ -n "$hits" ]; then
        echo "VERDÄCHTIGE TRACKER-REFERENZEN:"
        echo "$hits"
        fail=1
      fi
      # Aktive Pflicht-Attributionen in der App
      need_grep 'Open-Meteo' src/features/weather/WeatherPage.tsx || fail=1
      need_grep 'OpenFreeMap' src/features/map/MapPage.tsx || fail=1
      need_grep 'Deutscher Wetterdienst' src/features/map/MapPage.tsx || fail=1
      need_grep 'Deutscher Wetterdienst' src/features/weather/AlertsSection.tsx || fail=1
      need_grep 'CAMS' src/features/weather/AirQualitySection.tsx || fail=1
      ;;
    *)
      echo "Für Schritt $id sind keine Prüfungen definiert."
      return 1
      ;;
  esac

  return "$fail"
}

# =============================================================================
# Start
# =============================================================================
main "$@"
