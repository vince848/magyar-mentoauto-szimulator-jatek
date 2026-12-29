# Budapest 1:1 – megvalósítási terv

## 1. Mi van most?
- **Motor:** three.js, saját csempés világ (320 m-es csempék, menet közbeni betöltés), saját úthálózat (`roadnet.js`), forgalom, navigáció.
- **Mostani térkép:** kézzel rajzolt, „halszemes” Magyarország; benne Budapest kb. harmadára zsugorítva, szabályos ívekkel. Játszható, de nem valódi várostérkép.
- **Korlátok:** az utak mind kétirányúak; egy csomópont minden ága egy szinten van; a házak, a terep és a táblák az egész térképre induláskor készülnek el (30 km-es városnál ez túl sok).

## 2. Adatforrások
| Mi | Honnan | Mire |
|---|---|---|
| Utak, hidak, alagutak, szintek, egyirányúság, sebesség | Overture Maps (alapja az OpenStreetMap) | úthálózat |
| Vízfelületek | Overture Maps | Duna, szigetek, tavak |
| Domborzat | Terrain Tiles (AWS nyílt adat) | terepmagasság |
| Városhatár, kerületek, parkok, kórházak | Overture Maps | zónák, küldetések |
| Vasút, HÉV, peronok, kerítések, lámpák, padok, megállók, szobrok, parkok, gyalogutak, lépcsők, pályák | Overture Maps (OpenStreetMap) | `data/bp-vasut.js`, `data/var`, `data/talaj` |
| Fák helye és magassága | Meta/WRI Canopy Height Map v2 (CC BY 4.0) + OpenStreetMap | `data/var` |
| A beküldött várostérkép | – | csak ellenőrzéshez: mi hol van; a rajzát nem másoljuk |

**TerraPrinter** (terraprinter.com, megnézve 2026-12-29): a licence szabad felhasználást enged az adatforrások megjelölésével, tömeges automatikus letöltést viszont nem. A Budapest-modell azonban ugyanabból az OpenStreetMapből készül, mint a mi térképünk, csak 4 km széles területet fed le, sík talpra, textúra, járda, tábla és úthálózat nélkül; a kézzel készített nevezetességek között nincs budapesti. Ezért nem ezt a nyomtatható modellt, hanem az eredeti forrást használjuk, az egész városra.

Kötelező felirat a játékban: „© OpenStreetMap közreműködők, Overture Maps · fák: Meta/WRI (CC BY 4.0)”.

## 3. Koordináta és lépték
- 1 egység = 1 méter, **mindenütt ugyanaz a lépték**, nincs torzítás. Középpont: a Lánchíd pesti hídfője. x = kelet, z = dél.
- y = tengerszint feletti magasság mínusz 97 m (a Duna szintje 0).
- Budapest külön térkép; az országos térkép megmarad, a menüből lehet választani.

## 4. Duna és hidak
- A meder a valódi vízfelületből készül (part menti távolságmező), a Margit-szigettel, Óbudai-szigettel, Csepellel.
- Hidak: Megyeri, Árpád, Margit, Lánchíd, Erzsébet, Szabadság, Petőfi, Rákóczi, Deák Ferenc (M0). Mindegyiknél ellenőrizzük: megvan, átér, mindkét partra be van kötve.

## 5. Úthierarchia
| Valódi | A játékban |
|---|---|
| autópálya, gyorsforgalmi bevezető | osztott pálya, gyalogos nélkül |
| főút, körút, sugárút | irányonként külön pályatest, a valódi sávszámmal; ahol villamos jár, a valódi vágányával |
| gyűjtőút, lakóutca | 1+1 sáv |
| egyirányú utca, felhajtó | egy irány, a forgalom és a navigáció is betartja |

**Semmit nem vonunk össze:** minden pályatest, fel- és lehajtó, kanyarodó ág, felüljáró és körforgalom a saját, valódi vonalán fut, a valódi sávszámmal; a két irány között ott az elválasztó sáv vagy a villamospálya. Az összetartozó csomópontok közös lámpaprogramot kapnak, a navigáció pedig egy utasításba fogja össze őket.

## 6. Különleges csomópontok
- **Felüljáró, aluljáró:** az adat szintjeiből; ahol két út csomópont nélkül keresztezi egymást, ott a felsőnek legalább 6 m-rel magasabban kell mennie.
- **Alagút:** Budavári alagút a Várhegy alatt.
- **Körforgalom:** 14 m sugárig egy csomópont, fölötte valódi körpálya; csak az számít annak, ami tényleg kör alakú.
- **Villamos:** a vágányok a valódi helyükön (`villamos.py`, `villamos.mjs` → `data/bp-villamos.js`); 11 járat a saját útvonalán, megállókkal, lámpákkal, a felszín alatt alagútban.
- **Vasút és út:** 1635 felmért vasúti keresztezés (`keresztezes.py`) mondja meg, melyik van felül, vagy szintbeni-e; ehhez igazodik az út (`atjaro.mjs`) és a sín (`vasut.mjs`). Híd alatt az út fölött kb. 4,7 m, a sín fölött kb. 5 m szabad magasság marad. A térképadat nem ad magasságot, ezért a rámpák lejtése számított, nem mért.
- **Fel- és lehajtók:** egyirányú ágak; autópályáról nem lehet balra, a szembejövő sávon át kanyarodni.

## 7. Építés rétegenként
1. Duna, hidak, domborzat, főutak, szintek
2. Belső és külső kerületek utcái, menet közbeni betöltéssel
3. Csomópontok, irányok, sávok, forgalom, navigáció, kórházak a valódi helyükön
4. Hibajavítás és finomítás

## 8. Önellenőrzés (`tools/budapest/ellenoriz.py`)
Minden kör után lefut: szakadt vagy zsákba futó úthálózat · minden pont elérhető-e a forgalmi irányok szerint · valódi és játékbeli útvonalak hosszának eltérése · hiányzó főút-szakaszok · csomópont nélküli azonos szintű kereszteződés · felüljáró magassága · túl meredek út · hidak bekötése · egymásra csúszó utak.

## 9. Állapot
**Kész:** 39 200 útszakasz, 26 200 csomópont, 5 270 km úttest; a nagy csomópontok valódi szerkezettel (Árpád híd, Göncz Árpád városközpont, Flórián tér, Margit híd, Nyugati tér, BAH, Boráros tér, Kacsóh Pongrác út, Széll Kálmán tér); 9 Duna-híd, Budavári alagút, 163 körforgalom, 337 km villamosvágány saját pályával vagy az útba süllyesztve, a MÁV- és HÉV-vonalak vágányai, bójasorral és korláttal védett elválasztó sávok, terelő- és háromszögszigetek, kb. 420 ezer valódi alaprajzú épület, egyirányú utcák, 17 kórház és a benzinkutak a valódi helyükön.

**Még pontatlan:**
- Ahol a térképadat nem ismeri a sávszámot, ott az út rangja szerinti szokásos szélesség látszik.
- A házak alaprajza valódi, de a szintszám csak kb. 31 ezer épületnél ismert, a többinél becsült; a homlokzat stílusa a ház korához és fajtájához illő, nem a valódi fénykép.
- A bójasorok és korlátok helye számított: ott állnak, ahol a pálya vagy a sziget széle az úttesttel érintkezik.
- A házak ablakai, ajtói, tetőfedése modellezett minta, nem az adott ház valódi fényképe.
