#!/bin/sh
# teljes feldolgozás: mind.sh ADATMAPPA [python]   
cd "$(dirname "$0")"; P=${2:-python3}; rm -f "$1/lapos.json"
$P halozat.py "$1" && $P szintek.py "$1" || exit 1; $P ellenoriz.py "$1"; $P korhaz.py "$1"; $P kiir.py "$1"; for k in 1 2 3; do node simit.mjs; done; $P villamos.py "$1"; node villamos.mjs "$1"
