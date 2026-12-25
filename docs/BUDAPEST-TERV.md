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
| A beküldött várostérkép | – | csak ellenőrzéshez: mi hol van; a rajzát nem másoljuk |

Kötelező felirat a játékban: „© OpenStreetMap közreműködők, Overture Maps”.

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
| főút, körút, sugárút | 2×2 sáv; ahol villamos jár, középen sínnel |
| gyűjtőút, lakóutca | 1+1 sáv |
| egyirányú utca, felhajtó | egy irány, a forgalom és a navigáció is betartja |

A térképadatban a körutak két külön vonalként szerepelnek; ezeket **egy tengellyé** vonjuk össze, így egy kereszteződés egy csomópont lesz, nem négy.

## 6. Különleges csomópontok
- **Felüljáró, aluljáró:** az adat szintjeiből; ahol két út csomópont nélkül keresztezi egymást, ott a felsőnek legalább 6 m-rel magasabban kell mennie.
- **Alagút:** Budavári alagút a Várhegy alatt.
- **Körforgalom:** kis körforgalom egy csomópont, a nagy valódi körpálya.
- **Fel- és lehajtók:** egyirányú ágak; autópályáról nem lehet balra, a szembejövő sávon át kanyarodni.

## 7. Építés rétegenként
1. Duna, hidak, domborzat, főutak, szintek
2. Belső és külső kerületek utcái, menet közbeni betöltéssel
3. Csomópontok, irányok, sávok, forgalom, navigáció, kórházak a valódi helyükön
4. Hibajavítás és finomítás

## 8. Önellenőrzés (`tools/budapest/ellenoriz.py`)
Minden kör után lefut: szakadt vagy zsákba futó úthálózat · minden pont elérhető-e a forgalmi irányok szerint · valódi és játékbeli útvonalak hosszának eltérése · hiányzó főút-szakaszok · csomópont nélküli azonos szintű kereszteződés · felüljáró magassága · túl meredek út · hidak bekötése · egymásra csúszó utak.

## 9. Állapot
**Kész:** 32 900 útszakasz, 22 400 csomópont, 4 870 km út; minden hely elérhető a forgalmi irányok betartásával; 9 Duna-híd, Budavári alagút, 29 körforgalom, 616 lámpás csomópont, egyirányú utcák, 17 kórház és 42 benzinkút a valódi helyén. A környék menet közben, 320 m-es mezőnként töltődik be.

**Még pontatlan:**
- 11 rövid felüljáró földszinten halad (pl. Nyugati téri, Baross téri, Flórián téri, Kacsóh Pongrác úti).
- Néhány párhuzamos szervizút rácsúszik a főútra (pl. Ferihegyi repülőtérre vezető út mellett).
- A házak a valódi beépítés sűrűségét és jellegét követik, de nem egyenként a valódi épületek.
- MÁV- és HÉV-vonalak még nincsenek a budapesti térképen.

**Következő kör:** a hiányzó felüljárók, vasútvonalak, pontosabb sávok a nagy csomópontokban.
