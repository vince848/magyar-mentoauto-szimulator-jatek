# 104 – Mentőautó-szimulátor

Böngészőben futó 3D-s játék Three.js alapon, build lépés nélkül. Budapest valódi, 1:1 méretarányú úthálózatán (4900 km út, 9 Duna-híd) vagy egy kicsinyített Magyarország útjain kell a sérültekhez, majd egy távolabbi kórházba érni, közben a pénzre, az üzemanyagra és az autó tisztaságára is figyelni.

Ugyanezen a térképen fut egy másik játék is: a **112 – Rendőrautó-szimulátor** (`rendor.html`). Ott az **O** gombbal autós üldözést lehet indítani: a menekülő elé kell állni, és 15 másodpercig feltartani. Üldözés közben az **N** gombbal kérhető rendőrautó, motoros rendőr (lezárja az utakat) vagy szögesszár. A menekülő kézifékkel fordul, váratlanul lekanyarodik, oldalba lök és satufékez; hátulról vagy oldalról ki lehet perdíteni. A jó vezetésért (kilökés, rátapadás, hajszálon múló előzés, csúszás) pont jár.

## Rendőrös játék

Járőrautóval kell kiszúrni és megállítani a gyanús autókat. A menükből át lehet lépni egyik játékból a másikba; a pénz, a rang és a beállítások külön tárolódnak.

- **Gyanús autók:** gyorshajtó, piroson áthajtó, kacsázó, kivilágítatlan vagy körözött. Az előtted haladó autó rendszáma, sebessége és szabálytalansága a bal felső kártyán látszik, `I` a rendszám lekérdezése.
- **Megállítás:** `X`. Az autó félrehúzódik és megáll. Állj mögé, majd `X`: igazoltatás. `1` szonda, `2` csomagtartó, `3` elengeded, `4` bírság, `5` elfogás. A rossz döntés pontlevonás.
- **Üldözés:** aki menekül, azt követni kell, és beszorítani vagy összetörni az autóját. `N` először erősítést, utána szögesszárat kér. Ha 20 másodpercig messze jár, elszökik.
- **Riasztás:** `N` járőrözés közben (rablás, autólopás, cserbenhagyás, ittas vezető, verekedés, közúti baleset).
- **Előállítás:** az elfogottat a legközelebbi kapitányságra kell vinni, vagy `N`-nel átadható egy másik járőrnek.

## Indítás

ES modulokat használ, ezért helyi webszerver kell hozzá (fájlként megnyitva a böngésző letiltja):

```bash
npx serve .
```

vagy

```bash
python3 -m http.server 8000
```

Ezután nyisd meg a kiírt címet (Python esetén `http://localhost:8000`). A Three.js a jsDelivr CDN-ről töltődik, így internetkapcsolat is kell.

## Irányítás

| Billentyű | Funkció |
| --- | --- |
| `W A S D` / nyilak | gáz, fék és tolatás, kormány |
| `Szóköz` | kézifék |
| `N` | riasztás fogadása |
| `Q` `E` | bal és jobb irányjelző (kanyar után magától kikapcsol) |
| `X` | sérült felvétele, beteg átadása, tankolás, mosás |
| `F` / `B` | sziréna / kék fény külön |
| `G` | szirénahang váltása |
| `H` | duda |
| `L` / `R` | fényszóró / ablaktörlő |
| `C` | külső nézet vagy vezetőfülke |
| `M` / `Esc` | nagy térkép / menü |
| `K` / `J` | út a legközelebbi benzinkúthoz / autómosóhoz |
| `U` | garázs és rang |
| `V` / `T` | hangos navigáció / vissza az útra |

Minden kapcsoló egérrel is kattintható, érintőképernyőn külön pedálok és kormánygombok jelennek meg. Külső nézetben az egér húzásával körül lehet nézni. A fülkében elég az egeret balra vagy jobbra vinni: a fej arra fordul, de az út eleje a kép szélén mindig látszik.

## Jó tudni

- **Idő és állapot:** bal felül fut a visszaszámláló, előbb a betegig, felvétel után újraindulva a kórházig. A beteg állapota végig romlik, de az idő bőven elég. Ha lejár, a sérült meghal.
- **Pénz:** egy fuvar a távolságtól függően 10 000–20 000 Ft, halálesetért 5 000 Ft levonás jár. Az egyenleg mínuszba is mehet, és a böngésző megjegyzi.
- **Garázs (`U`):** a pénzből öt dolog fejleszthető három-három fokozatban: fék, gumi, motor, üzemanyagtank és rugózott hordágy. Riasztás közben nem lehet szerelni.
- **Rangok:** a pontok gyűlnek, hét rang van a próbaidőstől a 104 legendájáig. Minden rang 500 Ft-tal emeli a fuvardíjat, a felsőbb fejlesztésekhez pedig rang kell.
- **Tank és kosz:** jobb felül látszik. Üres tankkal az autó megáll, ilyenkor kanna gázolaj kérhető. A TANK 24 kutaknál tankolni és mosatni lehet; a jobb felső mérőkre kattintva a navigáció odavezet.
- **Navigáció:** útra festett nyilak nincsenek, a felső kártya, a kistérkép és a beszélt hang vezet. Szól a dugóról, a lezárásról és a vasúti átjáróról is.
- **Kátyúk és fekvőrendőrök:** a kátyú megbillenti és megdobja az autót, nagy sebességnél jobban. Fekvőrendőr csak egyes kis utcákban van, előtte tábla jelzi.
- **Bóják és korlátok:** Budapesten a villamospályát bójasor kíséri, csak a kereszteződéseknél és átjáróknál lehet rajta áthajtani.
- **Lezárt szakaszok:** az országtérképen néhány villamosos úton bója zárja el a síneket, a jobb oldali kocsisor pedig csak lassan húzódik le.
- **Véletlen események:** útépítés sávlezárással, karambol rendőrautóval, teljes útlezárás (a navigáció kerülőutat tervez) és lerobbant járművek. Mindig máshol vannak.
- **Baleseti helyszínek:** az esethez illő jelenet: összetört autók, felborult kocsi, bicikli, motor, roller, létra, sérült, segítők, rendőrség.
- **Valódi kórházak:** a budapesti mentőállomás és 17 kórház a valódi alaprajzával, behajtóval és sürgősségi bejárattal.
- **Vezetőfülke:** a középső kijelző a navigáció, a kormány mögött a sebesség látszik, ezért nagy képernyőn ilyenkor eltűnik a kistérkép és a sebességmérő.
- **Hóban:** a kocsi lassabban indul el, a kipörgésgátló visszaveszi a gázt, és villog a lámpája a sebességmérőn meg a műszerfalon.
- **Óvatosan:** sok ütközés, túl gyors kanyar vagy megcsúszás után a játék figyelmeztet. A szalagkorlát, a táblák és a kerítések szilárdak.
- **Tükrök:** a fülkében a két külső és a belső tükör a valódi hátsó képet mutatja.
- **Szembejövők:** amíg a mentő a saját sávjában megy, zavartalanul haladnak tovább. Ha átlóg az ő sávjukba, előbb fékeznek, pár másodperc múlva lehúzódnak, és elengedik.
- **Dugó:** szirénára a legtöbben félrehúzódnak, páran a sávban maradnak. Mindig marad kerülőút: a sávok között, a villamossínen vagy a szembesávban.
- **Vasúti átjáró:** pirosnál csak a jobb oldali félsorompó zár, szlalomban kikerülhető. A vonat valódi, érdemes körülnézni.
- **Terület:** a menüben választható a Budapest, a Bp. + környék és az Országos. A távoli városokba (Debrecen, Miskolc, Balaton) ritkán jön hívás.

## Felépítés

```
index.html            felület, ikonok, importmap
css/style.css         áttetsző kezelőfelület, mobilnézet
rendor.html, css/rendor.css   a rendőrös játék oldala (az index.html-ből készült másolat) és stílusa
js/main.js            a mentős játék indítása
js/jatek.js           a két játék közös alapja: játékhurok, állapotok, beállítások
js/rendor/            rendőrös játék: járőrözés (jaror.js), menekülő és erősítő sofőrök (vezeto.js), motoros rendőrök útzárral (utzar.js), rendőrautó és belső tere (rendorauto.js, fulke.js), rendszámok, kezelőfelület
audio/rendor.mp3      a rádió beszélt hangja
js/config.js          időjárás, minőség, alapértékek
js/terkep.js          a választott térkép (Budapest 1:1 vagy ország)
data/                 Budapest úthálózata és domborzata, tömörítve
tools/budapest/       a térképadat előállítása és ellenőrzése (Python)
tools/ellenorzes/     a teljes térkép hibakeresője (Node): sh tools/ellenorzes/futtat.sh
docs/TERKEPHIBAK.md   a talált térképhibák, okuk és a maradék helyek listája
docs/BUDAPEST-TERV.md a budapesti térkép terve és állapota
js/core/              segédfüggvények, bemenet, kamera
js/world/             térképadatok, domborzat, úthálózat, vasút, épületek, lámpák, táblák, növényzet, kutak, időjárás
                      (houses.js: tízféle családi ház udvarral és kerítéssel, churches.js: templomok, pen.js: falak, ablakok, tetők,
                      buildings.js: városi házak és a telkek beépítése, treegen.js: fafajok, boltok.js: üzletek és cégérek,
                      utcakep.js: parkoló autók és utcabútorok, jarokelok.js: járókelők)
js/world/csomopont.js  kereszteződések, egymásba érő utak és járdák felülete (terulet.js: síkbeli területszámítás)
js/world/sziget.js     villamospálya, elválasztó sávok, terelőszigetek, bójasorok és korlátok
js/world/varos.js      felmért városi tárgyak: fák, lámpák, padok, megállók, kerítések (darab.js: csempénkénti adatbetöltés)
js/world/talaj.js, palyak.js   parkok, gyalogutak, burkolatok; sportpályák, játszóterek, lépcsők, parkolóhelyek
js/world/vasut.js      MÁV- és HÉV-vágányok, átjárók, vasúti hidak, peronok
js/world/valos.js, teto.js   valódi alaprajzú épületek és tetőik
js/world/uthiba.js     kátyúk és fekvőrendőrök
js/lib/clipper.js     sokszögek egyesítése és kivonása
js/core/ao.js         puha sarokárnyékok és tükröződés a nedves úton (Magas minőségtől)
js/core/hatas.js      gumifüst, féknyom, szikra, letört darabok, por, vízpermet, hófelhő
js/core/kep.js        a kép utolsó simítása: színek, élesség, tempóérzet a kép szélén (Közepes minőségtől)
js/vehicles/auto.js   személyautók mozgása: kúszási szög, súlyátterhelés, kicsúszás, kézifék
tools/feluletek/      a fényképes felületek összeállítása (Python)
tools/blender/        Blenderben készülő fák, fű, ablakok, ajtók, kapuk, tetőcserepek és az autók árnyékolása (Python, bpy)
                      → img/noveny*, fakep*, gyep*, epulet*, data/novenyek.js, js/vehicles/autoarnyek.js
js/vehicles/          mentőautó (külső, fülke, fények, törlő), 14 járműtípus, vonatok, fizika
                      (carbody.js: az autók karosszériája, carspecs.js: a 11 autótípus formája és méretei, cars.js: anyagok és kerekek,
                      cartypes.js: teherautók, buszok és a típuslista, fleet.js: fényezés, üveg, kerékforgás,
                      vanbody.js: a mentő karosszériája, livery.js: a mentő festése, cockpit.js: vezetőfülke)
js/game/helyszin.js, kellek.js, people.js   baleseti helyszínek, roncsok, emberek
js/traffic/esemenyek.js   véletlen lezárások és balesetek
js/traffic/           sávgráf, forgalom, dugók, lezárások, bunkó sofőrök, villamosok, vonatok, szövegbuborékok
js/game/              küldetések, navigáció, pénz, tankolás és mosás, szereplők, rangok és fejlesztések (palya.js)
js/audio/duda.js      a duda hangja
js/audio/             motor, sziréna, kürt, eső (Web Audio) és a navigáció beszélt hangja
audio/navi.mp3        a navigáció előre felvett mondatdarabjai
img/                  növények, talaj, burkolatok és falak képei
js/ui/                műszerek, kapcsolók, kistérkép, nagytérkép, a fülke navigációs kijelzője
```

## Biztonság

- A játéknak nincs szervere, belépése és adatgyűjtése; a pénz, a rang és a beállítások csak a saját böngésződben tárolódnak.
- Az oldal tartalombiztonsági szabálya (CSP) csak a saját fájlokat, a Three.js rögzített verzióját és a Google betűtípusát engedi betölteni.
- A Three.js fájljait ujjlenyomat (SRI) védi: ha a CDN mást küldene, a böngésző nem futtatja le. Verzióváltás vagy importmap-módosítás után: `node tools/sri.mjs THREE_CSOMAG_MAPPA`.

## Hol érdemes hangolni?

- `js/config.js`: tapadás, köd sűrűsége, látótávolság, forgalom mennyisége.
- `js/world/mapdata.js`: utak, hidak, alagutak, vasutak, városok, kórházak.
- `js/game/missions.js`: esetek szövege, időkorlát (`LEG`), pontozás.
- `js/game/palya.js`: rangok ponthatára, fejlesztések ára és hatása.
- `js/game/economy.js`: fuvardíj, levonás, üzemanyag és mosás ára.
- `js/traffic/traffic.js`: a sofőrök viselkedése, a dugók és a beszólások.

Ha akadozik, válaszd a menüben az „Alacsony” grafikát.

## Képstabilitás

- A vászon mérete menet közben nem változik; gyenge gépen a kép kisebb felbontásban készül, és ugyanabban a képkockában nagyítódik fel.
- Minden rajzolt elem egy közeli nullponthoz képest kerül a videokártyára (`js/world/origin.js`), így a térkép szélén sem remeg.
- Ha a böngésző túlterhelés miatt eldobja a 3D-s képet, a játék megáll, új képet hoz létre, és eggyel lejjebb veszi a grafikát.

## Források

- Fák, levelek, fű, nyílászárók, tetőfedések: saját modellek, [Blenderrel](https://www.blender.org) számolva (`tools/blender/`).
- Kéreg és talaj: [ez-tree](https://github.com/dgreenheck/ez-tree), MIT licenc, © 2024 Daniel Greenheck; a kéregképek eredetije texturecan.com és polyhaven.com.
- Burkolatok, téglák, vakolatok, tetők: [ambientCG](https://ambientcg.com), CC0.
- Navigációs hang: Piper „anna” magyar beszédmodell, CC0.
- Sokszögműveletek: [Clipper / clipper-lib 6.4.2](https://sourceforge.net/projects/jsclipper/), Boost licenc, © Angus Johnson, Timo.
- 3D-motor: [Three.js](https://threejs.org), MIT licenc.

## Térképadatok

Budapest úthálózata és épületei: © OpenStreetMap közreműködők (ODbL), Overture Maps Foundation. Domborzat: Terrain Tiles.

A fák helye és magassága: Meta és World Resources Institute, [Canopy Height Map v2](https://source.coop/), a Taylor Geospatial Engine Labs kiadásában, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Változtatás: a lombmagasság-képből koronánként egy-egy pontot számoltunk, az épületekre eső pontokat kihagytuk, és az OpenStreetMap felmért fáival egyesítettük.

Grafikai fokozatok: Alacsony, Közepes, Magas, Ultra. Az Ultra erős, külön videokártyához való.

Valódi adat: utak, épületek alaprajza, vágányok, peronok, parkok, gyalogutak, lépcsők, pályák, játszóterek, fák, kerítések, lámpák, padok, kukák, tűzcsapok, megállók, szobrok, szökőkutak, STOP-táblák. Számított, ahol a felmérésből hiányzik: a házak magassága és homlokzata, közvilágítási oszlopok, parkolóhelyek beosztása, vasúti felsővezeték-oszlopok, játszótéri játékok.
