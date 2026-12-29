#!/bin/sh
# teljes feldolgozás: mind.sh ADATMAPPA [python]    (THREE_DIR: a three csomag helye)
cd "$(dirname "$0")"; P=${2:-python3}; D=$1; rm -f "$D/lapos.json" "$D/vagany2.json"
$P halozat.py "$D" && $P szintek.py "$D" || exit 1; $P ellenoriz.py "$D"; $P korhaz.py "$D"; $P kiir.py "$D"; for k in 1 2 3; do node simit.mjs; done
$P villamos.py "$D"; node palya.mjs "$D" && node simit.mjs --csak-magas && node villamos.mjs "$D" || exit 1 # a vágány vagy az úton, vagy teljesen mellette
$P vasut.py "$D" && $P keresztezes.py "$D" && node vasut.mjs "$D" && node atjaro.mjs "$D" && node simit.mjs --csak-magas && node vasut.mjs "$D" && node atjaro.mjs "$D" --szintbeni && node villamos.mjs "$D" && node vasut.mjs "$D" || exit 1 # MÁV- és HÉV-vágányok, peronok; vasúti felül- és aluljárók a felmért szintek szerint
szigetek() { rm -f "$D"/sziget-[0-9]*.json; for k in 0 1 2 3; do node --max-old-space-size=3500 szigetek.mjs "$D" $k/4 & done; wait; }
szigetek; node folt.mjs "$D"; szigetek; node sziget_ossze.mjs "$D" # villamospálya, elválasztó sávok, terelőszigetek, bóják és korlátok
$P hazak.py "$D"
$P fak.py "$D"; $P targyak.py "$D"; $P talaj.py "$D" # fák, városi tárgyak, burkolatok
