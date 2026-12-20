#!/usr/bin/env bash
# Erzeugt alle 24 + 1 Level (mit Ruß-Varianten) neu, baut index.html und prüft alles.
set -euo pipefail
cd "$(dirname "$0")"
node tools/gen-levels.mjs
node tools/build.mjs
node tools/verify.mjs
