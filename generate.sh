#!/usr/bin/env bash
# Erzeugt alle 1000 Level neu (2 Kerne, Zwischenstände in work/), baut index.html und prüft alles.
set -euo pipefail
cd "$(dirname "$0")"
gcc -O3 -march=native -Wall -o generator/gen generator/gen.c
mkdir -p work
./generator/gen 0 2 work & ./generator/gen 1 2 work & wait
node tools/build.mjs
node tools/verify.mjs
