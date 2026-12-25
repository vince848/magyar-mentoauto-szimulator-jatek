#!/bin/sh
# A teljes térkép ellenőrzése: sh futtat.sh [lépték] [címke] – lépték 1: minden csempe (kb. 4 perc), 6: minden hatodik
# Előtte egyszer, ebben a mappában: npm install --no-save three@0.187.0
cd "$(dirname "$0")" || exit 1
STEP=${1:-1}; TAG=${2:-eredmeny}; rm -f "$TAG"_*.json "$TAG"o_*.json
for i in 0 1 2 3; do node --max-old-space-size=3500 ellenor.mjs $i/4 "$STEP" "$TAG" & done; wait
TERKEP=orszag node ellenor.mjs 0/1 "$STEP" "${TAG}o"
echo; echo "== BUDAPEST"; node osszegzes.mjs "$TAG" 4; node lista.mjs "$TAG" 12
echo; echo "== ORSZÁG"; node osszegzes.mjs "${TAG}o" 4; node lista.mjs "${TAG}o" 12
