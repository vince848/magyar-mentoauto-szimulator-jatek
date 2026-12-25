#!/bin/sh
# teljes feldolgozás: mind.sh ADATMAPPA [python]   (a második kör a nem elférő felüljárókat szintbe hozza)
cd "$(dirname "$0")"; P=${2:-python3}; rm -f "$1/lapos.json"
for k in 1 2; do $P halozat.py "$1" && $P szintek.py "$1" || exit 1; done; $P ellenoriz.py "$1"; $P korhaz.py "$1"
for k in 1 2; do $P halozat.py "$1" && $P szintek.py "$1" || exit 1; done; $P ellenoriz.py "$1"; $P kiir.py "$1"
