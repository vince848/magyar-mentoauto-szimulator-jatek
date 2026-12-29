# Térképhibák: ellenőrzés és javítás

A lista a `tools/ellenorzes` programjával készült: minden csempe útfelületét, járdáját és falait végignézi, és koordinátával sorolja fel a hibás helyeket (x = kelet, z = dél, méter).

## Előtte és utána (hibás helyek száma)

| Hiba | Budapest előtte | utána | Ország előtte | utána |
|---|---:|---:|---:|---:|
| Láthatatlan (kifordított) lap | 103 229 | 18 | 2 927 | 0 |
| Hiányzó járda | 108 701 | 1 017 | 2 848 | 2 |
| Szabadon álló fal | 51 353 | 462 | 1 298 | 30 |
| Lyuk az úttesten | 5 055 | 4 | 334 | 0 |
| Fű az úton | 4 332 | 3 | 332 | 0 |
| Fű a járdán | 113 | 2 | 16 | 0 |
| Villódzó járda | 6 896 | 649 | 517 | 3 |
| Villódzó úttest | 6 186 | 108 | 181 | 0 |
| Lépcső az úton | 6 473 | 357 | 0 | 0 |
| Járda az úttesten | 2 683 | 34 | 16 | 0 |
| Más elem az úttesten | 1 005 | 488 | 1 | 0 |

## Mi okozta, és mi a javítás

1. Kereszteződések sarka: a járda és a szegély lapjai rossz körüljárással készültek, hegyes szögnél átfordultak. Új csomópontrajzoló (`js/world/csomopont.js`, `terulet.js`): az utak területét síkban egyesíti és kivonja, minden pontnak egy gazdája van.
2. Az út magassága és a csomópont lapos felülete eltért: `RoadNet.nodeHeight` a torkolatok magasságát követi.
3. Egymásra csúszó párhuzamos utak és járdák: a felületek egymásból kivágva, a magasságok az adatokban összehangolva (`tools/budapest/simit.mjs`).
4. A szervizutak a főútra kerültek: `tools/budapest/halozat.py`.
5. Benzinkutak: a telek széle a kanyarodó út szélét követi, a járda a telek szélén zárul (`js/world/lots.js`).
6. Hidak: magányos mellvédek, felhajtókat takaró domboldal (`csomopont.js`, `bpfold.js`).
7. Hosszában a lenti út fölé lógó járdák és vékony falcsonkok: kivágva (`csomopont.js`).
8. A foltok 2%-ánál a háromszögelés rossz lapot rajzolt az összeérő pontok miatt: `terulet.js` tisztítja a határt.
9. Kórházi behajtók visszahajló szakasza: `tools/budapest/korhaz.py`.
10. A kerekek alatti felszín a rajzolt felületet követi, egymás fölötti utaknál is (`World.ground`).
11. Szomszéd úton álló táblák, lámpák, fák, parkoló autók: mind a valódi úttesthez igazodik.

## Villamospályák, szigetek, bóják (második átnézés)

| Hiba | Ok | Javítás |
| --- | --- | --- |
| A sín szakaszosan eltűnt az úton | a sín a saját magasságán futott, az aszfalt pár centivel fölötte volt | a sín a ténylegesen kirajzolt útfelületre simul (`villamos.js`, `Drape`) |
| Hullámzó vagy besüllyedő villamospálya, megtört csatlakozások | vágányonként külön számolt magasság, a híd alatti út is beleszámított | közös végpontok, azonos szintű kereszteződések, a hídfőnél csak a hídhoz tartozó utak (`villamos.mjs`) |
| Barna fal vagy lépcső az úton két egymás melletti pálya közt | a két útfelület magassága eltért | magasság-összehangolás a pálya igazítása után (`simit.mjs --csak-magas`) |
| Horpadás a hidak közepén (Petőfi, Árpád, Rákóczi, Margit híd) | a felhajtók magassága lehúzta a pályát | a mélyedés kitöltve, az átvezető utak szabad magassága megmaradt |
| Hiányzó vagy rossz helyen álló bójasor | út menti pontonként rakott bóják | az úttest, a pálya és a szigetek valódi körvonala mentén számolt sorok (`szigetek.mjs`) |
| Sínen álló bódé vagy tető | a valódi alaprajz belelóg a vágányba | a kis épület elmarad (`valos.js`) |

Ellenőrzők: `bojak.mjs` (bója a sávban vagy a kanyarban), `sinek.mjs` (rejtett, lebegő sín, terep a sín fölött).

## Ami a listán maradt

- Hiányzó járda: ahol két út olyan közel fut egymáshoz, hogy a járdának nincs helye. Ez nem lyuk.
- Más elem az úttesten: a körforgalmak szigete, amelyen az út középvonala átmegy. Nem hiba.
- Villódzás: egy-egy mérési pont két felület közös határán.
- Szabadon álló fal: nagyrészt 20 cm alatti perem; a magasabbak hídfők és alagútkapuk.
- Lyuk és fű az úton: kórházi behajtók és egy szűk fordulóhely ívének külső szélén néhány centi, egy helyen 46 cm-es szint két egymásra futó út között (15153, -4248).
- Fizikai felszín: a szegély vonalán és két különböző magasságú járda találkozásánál tér el, úttesten legfeljebb két zsákutca végén.
- Lépcső az úton: valódi maradék. Meredek utcák és rámpák csatlakozásánál 15–40 cm, egy helyen 80 cm (3178, -2071).

A legsúlyosabb maradék helyek (méret@x,z, út vagy csomópont száma):

### Budapest

**fizikai felszín eltér 1823**

2.16@-775.2,-36.7 7808 road e7808 8 ×3; 2.15@-7903.4,-1661.6 422 road e422 8; 1.49@-734.4,-2536.8 7529 walk e7529 8 ×3; 1.47@-6383.5,9424.5 1524 walk e1524 8 ×3; 1.47@-1212.8,893.3 6414 walk e6414 8 ×3; 1.47@-4432,4109.2 2188 walk e2188 8 ×5; 1.47@-1281.9,713 6414 walk e6414 8 ×2; 1.45@-1033.3,-1657.2 7599 walk e7599 8 ×2; 1.45@-5738.2,1254.3 1648 walk e1648 8; 1.45@-1243.1,-2457.1 7552 walk e7552 8; 1.44@-4225,2865.9 2743 walk e2743 8 ×2; 1.44@3260.9,-5377 15382 walk e15382 8 ×4; 1.43@-4596.3,1661.1 2089 walk e2089 8 ×2; 1.43@-4569.2,4102.6 2188 walk e2188 8 ×2; 1.42@140.9,1844.9 10565 walk e10565 8 ×2

**hiányzó járda 351**

9@15090.1,8945.2 30689 ×7; 9@11301.3,5219.6 27452 ×6; 9@-2554.1,-469.3 5211 ×5; 9@119.6,1166.4 9302 ×5; 9@579.6,1236 11705 ×5; 9@-2657.9,-815.6 4126 ×5; 9@13.1,40.7 10467 ×5; 9@727.1,-1239.5 11512 ×5; 9@5210,11627.1 20208 ×5; 9@11288.6,1507.1 27373 ×5; 9@-1745.8,2140.6 6525 ×5; 9@2458.7,-11.5 13353 ×5; 9@3309.5,-5431.3 15382 ×5; 9@11006.8,1545.6 27363 ×5; 9@2532.4,66.9 13397 ×5

**villódzó úttest 94**

1@-8440.8,14428.5 n22332 n18 ×4; 1@1468.1,-3432.1 e12133 e12092 ×3; 1@11815.4,5545.7 e29563 e28120 ×3; 1@1454.2,-3386.1 e12118 e12092 ×2; 1@2118.6,3382.5 n5302 n5316 ×2; 1@6201.7,5801.8 n7099 n7097 ×2; 1@2446.8,-48.9 e14561 e13399 ×2; 1@10251.6,4850.5 e29563 e26121 ×2; 1@10334.5,4880.5 e29563 e26121 ×2; 1@10394.8,4902.3 e29563 e26121 ×2; 1@-9015.9,8983.9 e52 e54; 1@-6060.3,-10859.9 e1239 e1238; 1@-5820.4,5340.9 e1515 e1514; 1@-4323.4,4601.3 e2821 n1985; 1@-4353.1,4534.8 n1984 n22374

**más elem az úttesten 38**

1.13@-1125.4,9527.7 8499 25n4155 ×3; 0.69@-1194,-3334.1 7454 25n12983 ×2; 0.5@-402.4,-4560.6 9020 25n12895 ×11; 0.5@-12.4,2864.6 10639 25n4899 ×6; 0.5@3590.8,9299 15855 25n6526 ×7; 0.5@4698.8,1073.3 18208 25n18228 ×12; 0.49@922.2,3572.3 11787 25n5092 ×5; 0.49@-2037.1,511.6 5272 25n14086 ×8; 0.49@1670.7,5722.3 12609 25n4624 ×4; 0.49@4105.7,-2409.4 16647 25n17585 ×6; 0.49@5417,-1028.2 19503 25n18557 ×4; 0.49@7314.2,-1054.2 22983 25n19009 ×6; 0.49@12972.8,10946.4 29750 25n10321 ×8; 0.49@865.2,2180.3 11737 25n5026 ×3; 0.49@2548.9,-2462.4 13205 25n17811 ×5

**járda az úttesten 23**

0.22@11028.8,-989.1 27312 ×4; 0.2@9643.5,7861.2 26298 ×4; 0.16@5021.9,-2742.8 17951 ×2; 0.16@15365.3,2457.6 30605; 0.16@4772.8,-2146.5 17963 ×2; 0.16@6142.5,-7536.6 20574; 0.16@9605.1,7808.6 25582; 0.16@9838.2,7739.9 26290 ×2; 0.16@-2055.4,6892.6 5640 ×2; 0.16@-1088.9,-5099.2 7323; 0.16@-554,582.7 7822 ×2; 0.15@12984.8,10905.9 29741; 0.14@-8734.3,-12588.5 85; 0.14@-911.7,2997.9 7982; 0.14@9217.3,-1399.6 25112

**lépcső az úton 158**

0.84@3178.1,-2071.2 14455 ×2; 0.56@-125.8,1878.9 9366 ×2; 0.5@19864.2,802.6 32751; 0.47@544.9,-1042.2 10398 ×3; 0.43@15150.3,-4245.8 30460 ×6; 0.43@-2746.1,4430 4470 ×2; 0.41@721.2,-1261.8 11513; 0.4@1797.2,313.6 12431 ×2; 0.4@-1769,-4099.3 5021 ×2; 0.38@131.4,1637.5 10557; 0.37@-1859.3,-3085.2 6176; 0.36@-1509.8,-877.7 6337; 0.35@-2950.8,-576.8 3286; 0.35@-2895.5,-702.2 3291 ×3; 0.34@-7550.4,-4863.5 715

**villódzó járda 611**

1@6667.1,5330.3 n7043 n7050 ×3; 1@-6471.2,-7462.3 e878 n11685 ×2; 1@-3641.4,-1169.4 e3274 n13708 ×2; 1@-3187.8,-1841 e3262 n13307 ×2; 1@-3082.4,5976.4 n3473 e3546 ×2; 1@-443.5,-9964.4 n12480 e8707 ×2; 1@13432.2,8139.7 e30132 n10278 ×2; 1@17053.4,346.8 n21867 n21870 ×2; 1@-7715.5,-7030.1 n11798 n11799 ×2; 1@-6840,-7118.2 e885 n11746 ×2; 1@-6935.6,12987 n145 n133 ×2; 1@-6199.2,-6796.6 n12237 n12232 ×2; 1@-4202.8,2557.8 e2710 n2211 ×2; 1@-3609.5,599.8 e3326 n13949 ×2; 1@-814.5,-5546.5 e7310 n12854 ×2

**szabadon álló fal 26**

4.84@-813.3,275.3 e9268; 4.19@11284,5209.7 e29563; 0.87@-75.7,1062.2 n14675; 0.59@-3880.6,1870.8 n2169; 0.59@5165.2,-4869.8 n20225; 0.5@-5950.6,-1431.7 e1609; 0.46@-96.8,-6130.2 n15787; 0.28@9701.2,7689.9 e26251; 0.27@-608.8,-1656.9 n14428; 0.27@104.3,-1490.8 e10246; 0.23@-7550.1,-4868.9 n11608; 0.23@-374.4,-4617.3 n22370; 0.22@-4330.7,4595.8 n1985; 0.22@7785.8,7764.1 n7553; 0.22@2334.6,-6495 n16764

**terep a járdán 0**

**kifordított lap 13**

8.18@11033.1,-991.2 e27312 ×2; 7.51@5019.1,-2748.1 e17951; 5.29@-1093.8,-5102.5 e7323; 3.03@4766.6,-2146.5 e17963; 2.46@9704.9,7694.3 e26251; 1.41@9761.4,7768 e26292; 1.2@-6361.1,-1996.8 e1068; 1.12@9600.4,7804.9 e25582; 1.03@16305.1,8193.9 e31376; 0.93@-1001.2,61.4 e7770; 0.84@769.4,4376.6 e10711; 0.7@-5192.7,1531.8 e1667; 0.52@10341.2,-1853.9 e26612

**lyuk az úttesten 4**

9@5015.9,-2750 17951; 9@6426.1,8379.5 21727; 9@1853.7,-3427.5 12136; 0.46@15153.3,-4248.5 30460

**terep az úton 3**

9@5015.9,-2750 17951; 9@6426.1,8379.5 21727; 9@1853.7,-3427.5 12136

### Ország

**fizikai felszín eltér 37**

0.6@-4497.2,3991.5 286 walk e776 26; 0.6@-2823.9,2371.9 241 walk e773 26; 0.6@-128.7,2124.5 656 walk e729 26; 0.3@-5377.3,-892.3 n563 road n563 25; 0.3@-1746.6,-1586 n542 road n542 25 ×2; 0.3@-1074.9,4164.3 n383 road n383 25 ×2; 0.3@4588.9,-1570.7 n483 road n483 25; 0.29@-3624.6,-396.9 n278 road n278 25; 0.29@-2789.3,2370.4 n291 road n291 25; 0.29@-1434.2,-1423.8 n541 road n541 25 ×3; 0.29@-1258.9,1008 n525 road n525 25 ×2; 0.29@2694.4,-1542.9 n236 road n236 25; 0.29@3129.4,1962.6 n501 road n501 25; 0.29@3534,-1555.1 n559 road n559 25 ×2; 0.29@5275.3,-2265.6 n473 road n473 25

**szabadon álló fal 4**

5@-1238.2,5964.1 e764; 0.22@406.2,-2005 n533; 0.22@4060.8,1646.1 n428; 0.21@6130.4,-69.4 n451

**villódzó járda 3**

1@-1453.2,-1691.5 e56 e58; 1@-552.1,2657.7 e139 e141; 1@906.1,1147.5 e624 e578

**hiányzó járda 2**

9@4118.1,6.5 416; 9@6635.9,-1537.5 450

### Az utolsó kör

- Szent Gellért rakpart, Petőfi, Árpád, Rákóczi, Margit híd: a behorpadt útszakaszok kisimítva.
- Hungária körúti és Kacsóh Pongrác úti villamoshíd: a két párhuzamos vágány azonos magasságban fut.
- A villamospálya burkolata mindenhol a hozzá tartozó sín magasságát követi; a takart sín aránya 0,75 %-ról 0,08 %-ra csökkent.
- Lánchíd, pesti hídfő: a 2-es villamos az út szintjén megy át (a valóságban aluljáróban fut, de annak mélysége nincs meg a szabad adatokban).
- Fák, lámpák: egy sem áll házfalban, nem lóg felüljáróba vagy a villamos útjába (korábban az utcai fák mintegy 9 %-a).
- Sínek hidak lábánál és kereszteződésekben: a vágány végig az út vagy a saját pályája szintjén marad, a szintkülönbségnél támfal van; a Flórián téri villamoshíd valódi hídként áll.
- Nagy kereszteződések közepe: a közös burkolat a környező utak szintjét követi, a centis burkolatszilánkok és a lépcsők eltűntek (ezekbe tört bele a sín, és ezeken zökkent az autó).
- Jelzőlámpák: a kb. 10 700 lámpafej egyikének oszlopa sem áll házfalban; ami oda esne, az út mentén a legközelebbi szabad helyre kerül.
- Flórián tér: az 1-es villamos a felüljáró alatt, a földön megy át (korábban a felüljáró szintjén keresztezte).
- Sín az út szélénél: a pálya a kereszteződés előtt fokozatosan éri el az út szintjét; a 40 cm-nél nagyobb hirtelen lépések száma 80-ról 46-ra csökkent. A burkolatok közti keskeny résekben a sín folytonos.
- Véletlen baleset, útépítés és lerobbant autó csak olyan útra kerül, ahol mellette elfér a mentő (korábban a keskeny szervizutakat teljesen elzárhatta).
- Forgalom: a sor már a mentő érkezése előtt folyosót nyit; a mögötte jövők távolságot tartanak, és hátratolatnak, ha a mentő beszorult; a villamos távolabb áll meg előtte.

### Az egész játék átnézése

- Duna-part: a rakpart fogazott széle helyett sima, valódi partfal (`js/world/rakpart.js`); a Városligeti-tóban van víz.
- Nevezetességek valódi méretben és helyen, részletesen (`js/world/nevezetes.js`): Parlament, Bazilika, Vár, Mátyás-templom, Halászbástya, Citadella és Szabadság-szobor, Vajdahunyad vára, Hősök tere, Keleti, Nyugati, Puskás Aréna, MOL Campus. Éjjel díszkivilágítást kapnak.
- Burkolt terek (Hősök tere, Kossuth tér, Keleti, Nyugati), fák nélkül a burkolaton.
- A Dunán álló hajók hajónak néznek ki (korábban házként úsztak a vízen).
- Zsákutcák végén az úttestre lógó kisebb házak arrébb kerültek. Néhány nagy belvárosi ház sarka még legfeljebb 2,5 méterre a járda, illetve az út széle fölé ér.
- Hóban a lombos fák kopaszok, a fű nem lóg ki a hóból, a kék fény nem égeti ki a képet; éjjel a part fényei tükröződnek a Dunán.
- A járókelők nem mennek át egymáson és a baleseti helyszínen: megállnak nézni vagy visszafordulnak.
- Köd: a távoli táj színe pontosan az ég aljáéval egyezik.

### Vasút és út magassága

- A felmért szintek szerint mintegy 60 helyen (248 vágány–út keresztezésben) volt rossz a magasság: felüljárók (Ferdinánd híd, Kerepesi út, Gyáli út, Hungária körút, Jászberényi út) szintbeni átjárónak látszottak, vasúti hidak túl alacsonyan álltak az út fölött.
- Most a vasút fölötti utak valódi hídon mennek át, a vasúti hidak alatt elfér a mentő és a busz, a szintbeni átjárókban a sín az úttesttel egy szintben van.
- A felsővezeték a közúti hidak alatt lejjebb fut, oszlop nem áll a hídban.
- Maradt: a Csepeli átjárónál két névtelen összekötő út az adat szerint szintben keresztezné a vágányt, a játékban a felüljáróhoz csatlakozva fölötte megy át; az Eötvös útnál (fogaskerekű) és a Sólyom utcánál 35–47 cm eltérés van.
