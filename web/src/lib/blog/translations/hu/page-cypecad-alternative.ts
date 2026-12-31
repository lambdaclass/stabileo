import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Ingyenes, nyílt forráskódú alternatíva a CYPECAD-hez, az alaprajztól a vasalási tervekig",
  "description": "Egy teljes vasbeton épület a Stabileóban: építész alaprajz, szabvány szerinti terhek, eredmények, automatikus vasalás, valamint rajzok DXF és PDF formátumban.",
  "eyebrow": "CYPECAD-alternatíva",
  "lead": "A Stabileo ingyenes, nyílt forráskódú (AGPL-3.0) szerkezetszámító program, amely a böngészőben fut. Hogy megmutassuk, hogyan lehet vele dolgozni, elejétől a végéig kidolgoztunk egy vasbeton épületet: a DXF formátumú építész alaprajztól 27 szerkezeti és vasalási tervlapig, szabvány szerinti terhekkel, kézzel ellenőrzött eredményekkel és automatikus vasalással. A képernyőképek és a számok ebből az épületből származnak, azzal együtt, ami nem felelt meg. A vasbeton méretezés még tesztelés alatt áll, és a végén megírjuk, mikor marad a CYPECAD a jobb választás.",
  "blocks": [
    {
      "k": "h",
      "t": "Az épület"
    },
    {
      "k": "p",
      "t": "Négy, egyenként 15 × 9 m alapterületű szint Buenos Airesben, a földszinten üzletekkel, felette három lakószinttel: összesen 540 m². Az építész alaprajzot magunk rajzoltuk, falakkal, ajtókkal, ablakokkal és lépcsővel. Az argentin CIRSOC szabványokat, H-30 betont és ADN 420 acélt használtunk, földrengési hatás nélkül."
    },
    {
      "k": "img",
      "base": "blog/building-rebar",
      "w": 1600,
      "h": 1237,
      "alt": "Egy négyszintes épület vasalásának 3D nézete: födémhálók, gerendák és oszlopok a kengyeleikkel, tizenkét alaptest, a lépcsők pedig magenta színnel",
      "caption": "Az épület 9 522 betonacélja a 3D nézetben. Magentával a lépcsők acéljai: ezek nem feleltek meg, és az alkalmazás elkülöníti őket a többitől."
    },
    {
      "k": "table",
      "text": true,
      "caption": "A példa szerkezete.",
      "head": [
        "Elem",
        "Darabszám és méret"
      ],
      "rows": [
        [
          "Raszter",
          "6 + 3 + 6 m és 5 + 4 m, a szintek között 3,00 m"
        ],
        [
          "Oszlopok",
          "12 darab 30 × 30 cm, az alaptesttől a tetőig"
        ],
        [
          "Gerendák",
          "28 darab 20 × 50 cm, szintenként hét"
        ],
        [
          "Födémek",
          "21 tömör mező, 15 cm vastag"
        ],
        [
          "Lépcsők",
          "Három U alakú, szintenként egy, 16,7 × 30 cm-es fokokkal"
        ]
      ]
    },
    {
      "k": "h",
      "t": "1. Az építész alaprajztól a szerkezetig"
    },
    {
      "k": "p",
      "t": "A Modellezők › Épület részben lépésről lépésre haladunk: szintek, oszlopok és falak, gerendák, födémek, lépcsők és terhek. Az első lépés a szinteket és az alaprajzot kéri, DXF vagy DWG formátumban. A fájlunk két alaprajzot tartalmazott egymás mellett. Az alkalmazás szétválasztotta őket, mi pedig az egyiket a földszinthez, a másikat a három felső szinthez rendeltük, azonos origóval. Méretarányosan a háttérben maradnak, és rájuk lehet rajzolni."
    },
    {
      "k": "p",
      "t": "A falakat látva az oszlopokat a falak kereszteződéseibe, a gerendákat a tengelyekre tettük. Egy oszlopot egyszer kell megrajzolni, és a választott szintig felér, a Floor 1 szinten megrajzoltak pedig megismétlődnek az azonosnak jelölt szinteken. A lépcső számítása külön történik: már megadás közben mutatja a metszetét, ellenőrzi a fokok arányát, és átadja a reakcióit a gerendáknak."
    },
    {
      "k": "img",
      "base": "blog/building-columns-en",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo PRO az építész alaprajzzal a háttérben és a falak kereszteződéseibe rajzolt tizenkét, 30-szor 30-as oszloppal, az Épület panel mellett",
      "caption": "A tizenkét oszlop az építész földszinti alaprajzon. Jobbra a lépések és a megrajzolt elemek listája."
    },
    {
      "k": "p",
      "t": "Ugyanígy adhatók meg a gerendás, kazettás, üreges, öszvér és utófeszített födémek, a falak, valamint az acél- és faoszlopok. Minden, amit az alaprajzon megrajzolunk, egyszerre jelenik meg a 3D modellben."
    },
    {
      "k": "img",
      "base": "blog/building-model-en",
      "w": 1600,
      "h": 1152,
      "alt": "Az épület 3D modellje oszlopokkal, gerendákkal, födémekkel és lépcsőkkel, számozott tengelyekkel és a szintekkel a földszinttől a tetőig",
      "caption": "A kész modell az épület tengelyeivel és szintjeivel."
    },
    {
      "k": "link",
      "slug": "stabileo-ai-from-dxf",
      "t": "A Stabileo AI az alaprajz alapján is tud szerkezetet javasolni:"
    },
    {
      "k": "h",
      "t": "2. A terhek a szabvány szerint"
    },
    {
      "k": "p",
      "t": "A Terhek részben ki kell választani a szabványt, és megadni az épületre jellemző adatokat. 8 cm esztrichet, burkolatot és álmennyezetet (1,77 kN/m²), 2,00 kN/m² lakossági hasznos terhet és további 0,75-öt a könnyű válaszfalakra, valamint V = 45 m/s szelet és B kitettséget adtunk meg. A falak vonal menti teherként kerülnek a gerendákra: 6,5 kN/m a szinteken és 1,5 kN/m a tető mellvédjénél."
    },
    {
      "k": "p",
      "t": "Mielőtt a modellhez nyúlna, az alkalmazás megmutatja az előtte és utána állapotot. Itt 164 kombinációt állít elő, 98-at teherbírásra és 66-ot használhatóságra, 32 szélesettel, amelyek lefedik az irányokat, a belső nyomást és a csavarást. Felsorolja a feltételezéseket is, azt, amire az előállítás nem terjed ki, és minden érték kiszámítását a szabványponttal együtt. A kézzel megadott terhek megmaradnak."
    },
    {
      "k": "img",
      "base": "blog/building-loads-en",
      "w": 1600,
      "h": 1199,
      "alt": "A szabvány szerinti automatikus teher-előállítás ablaka az előtte és utána táblázattal, a figyelmet igénylő esetekkel, a feltételezésekkel és azzal, amire nem terjed ki",
      "caption": "A teherterv az alkalmazása előtt. Figyelmeztet, hogy olyan esetekhez adódik hozzá, amelyekben már van teher. Itt ez a cél, mert a falak és a lépcsők már szerepeltek bennük."
    },
    {
      "k": "p",
      "t": "Az előállítás a CIRSOC szabványokkal, a brit mellékletekkel vagy azok nélkül alkalmazott Eurocode-okkal, az ASCE 7-tel, valamint Brazília, Mexikó, Kolumbia, Peru, Chile, Ecuador, Bolívia, India, Törökország, Pakisztán, Banglades, Vietnám és Indonézia szabványaival működik."
    },
    {
      "k": "link",
      "slug": "/coverage",
      "t": "Az egyes szabványok állapota, országonként:"
    },
    {
      "k": "h",
      "t": "3. Az eredmények kézi számítással összevetve"
    },
    {
      "k": "p",
      "t": "A számítás háromdimenziós: a födémeket lemezként hálózzuk, és minden szint merev tárcsaként dolgozik. Először az egyensúlyt ellenőrizzük. Kézzel összeadtuk az épület súlyát, és összevetettük a tizenkét alaptest reakcióival."
    },
    {
      "k": "table",
      "caption": "A függőleges terhek kézzel összeadva, kN-ban. A program reakciói ugyanezt adják: 5 474,41 kN állandó és 1 534,40 kN hasznos teher.",
      "head": [
        "Teher",
        "Számítás",
        "Összesen"
      ],
      "rows": [
        [
          "Födémek",
          "504 m² × 0,15 m × 25 kN/m³",
          "1 890,00"
        ],
        [
          "Esztrich, burkolat és álmennyezet",
          "540 m² × 1,77 kN/m², a négy szinten",
          "955,80"
        ],
        [
          "Gerendák",
          "324 m × 0,20 m × 0,50 m × 25 kN/m³",
          "810,00"
        ],
        [
          "Oszlopok",
          "144 m × 0,30 m × 0,30 m × 25 kN/m³",
          "324,00"
        ],
        [
          "Falak és mellvéd",
          "198 m × 6,5 kN/m + 48 m × 1,5 kN/m",
          "1 359,00"
        ],
        [
          "Lépcsők",
          "A lépcsőkarok reakciói a gerendákon",
          "135,61"
        ],
        [
          "Állandó teher összesen",
          "",
          "5 474,41"
        ],
        [
          "Hasznos teher",
          "540 m² × 2,75 kN/m² + 49,40 kN a lépcsőkről",
          "1 534,40"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Két egyszerűsítés a biztonság javára szolgál: a lépcsőház nyílása a lépcsőn kívül egy födém terhét is viseli, a tető pedig egy lakószint hasznos terhét."
    },
    {
      "k": "p",
      "t": "Ezután az elmozdulásokat néztük meg: szélre 4,7 mm oldalirányú elmozdulás 12 m magasságon, és legfeljebb 8,1 mm födémlehajlás 1,2 D + 1,6 L teherre. Ezek rugalmas értékek, repedésmentes keresztmetszetekkel. Minden tehereset, minden kombináció és a burkoló megtekinthető 3D-ben és táblázatokban, és Excelbe exportálható."
    },
    {
      "k": "img",
      "base": "blog/building-moments-en",
      "w": 1600,
      "h": 1152,
      "alt": "Behálózott 3D modell a gerendák és oszlopok hajlítónyomatéki ábráival az 1,2 D plusz 1,6 L kombinációra",
      "caption": "Hajlítónyomatékok 1,2 D + 1,6 L teherre, a behálózott modellen."
    },
    {
      "k": "p",
      "t": "A födémek hálója 1 m-es. A számítást és a méretezést 0,5 m-rel megismételtük: az oszlopok és az alaptestek ugyanazt a vasalást kapták, a gerendáknál és a födémeknél pedig egy betonacél vagy egy kiosztási lépés volt a különbség. Mindkét hálóval ugyanazok az elemek felelnek meg."
    },
    {
      "k": "h",
      "t": "4. Az egész épület vasalása"
    },
    {
      "k": "p",
      "t": "A Betonlapok a 98 teherbírási kombináció alapján javasol vasalást a gerendákra, oszlopokra, födémekre, alaptestekre és lépcsőkre a választott szabvány szerint, itt a CIRSOC 201-2025 szerint. Minden sor mutatja a betonacélokat, a kengyeleket, az igénybevétel és az ellenállás arányát, valamint a mértékadó ellenőrzést. A javaslat csak akkor kerül be a projektbe, amikor Ön elfogadja."
    },
    {
      "k": "table",
      "text": true,
      "caption": "Amit az alkalmazás ehhez az épülethez javasolt.",
      "head": [
        "Elemek",
        "Megfelel",
        "Vasalás"
      ],
      "rows": [
        [
          "Gerendák",
          "28 / 28",
          "Végigfutó Ø10 és Ø12 betonacélok, pótvasak a támaszoknál és a mezőkben, Ø8 kengyelek 12,5–22,5 cm-enként"
        ],
        [
          "Oszlopok",
          "48 / 48",
          "8 Ø12, 1,00% vashányad, Ø6 kengyelek 17,5 cm-enként"
        ],
        [
          "Födémek",
          "21 / 21",
          "Ø8 15–17,5 cm-enként"
        ],
        [
          "Alaptestek",
          "12 / 12",
          "Ø16 20 cm-enként, 175 × 175 × 35 és 280 × 280 × 45 cm közötti alaptestekben"
        ],
        [
          "Lépcsőkarok",
          "0 / 6",
          "Ø8 10 cm-enként, de a lemez 5,7 cm-rel vékonyabb a szükségesnél"
        ]
      ]
    },
    {
      "k": "p",
      "t": "A lap mellett ugyanannak az épületnek legfeljebb három nézete nyitható meg: az alaprajz, a födémek vasalása és lehajlása, az alaptestek, egy tengely menti keret vagy a betonacélok 3D-ben. A nézetben egy elemre kattintva megnyílik a sora."
    },
    {
      "k": "img",
      "base": "blog/building-beams-en",
      "w": 1600,
      "h": 905,
      "alt": "Gerendalap az épület 28 gerendájával, azok betonacéljaival, kengyeleivel, kihasználtságával és megfelelő állapotával, mellette a 2-es tengely kerete a négy szint nyomatéki ábráival",
      "caption": "A gerendalap, mellette a 2-es tengely kerete a nyomatékokkal. Alul a számláló emlékeztet, hogy hat lépcsőkar még megoldásra vár."
    },
    {
      "k": "p",
      "t": "Minden elem megnyitható és szerkeszthető: végigfutó betonacélok, pótvasak támaszonként és mezőnként, kengyelek szakaszonként. Minden módosításkor a lap újrarajzolja a betonacélok kiosztását, és megismétli az ellenőrzéseket, a szabványponttal és a számítás lépéseivel együtt. Egy leolvasóvonal végigfut a gerendán, és bármely pontban megadja az értékeket: a V5 gerendában, a C10 oszloptól 2,00 m-re a nyomaték 42,5 kN·m, az ellenállás 57,4 kN·m. Ha semmilyen vasalás nem elég, az alkalmazás olyan keresztmetszetet vagy betont javasol, amely megfelel."
    },
    {
      "k": "img",
      "base": "blog/building-beam-detail-en",
      "w": 1600,
      "h": 1083,
      "alt": "A V5 gerenda részlete: nézet az A–E betonacélokkal és a kengyelekkel, nyomatéki és nyíróerőábrák az ellenálláshoz viszonyított értékekkel, valamint a leolvasás x = 2,00 m-nél",
      "caption": "A V5 gerenda. Felül a betonacélok a pozíciószámukkal és a hosszukkal. Alul a nyomatékok és a nyíróerők színesen, az ellenállás szaggatott vonallal és a leolvasás 2,00 m-nél."
    },
    {
      "k": "p",
      "t": "Az oszlopoknál minden kombináció egy pont a teherbírási ábrán, két síkban és 3D-ben. A földszinten a C6 a legkedvezőtlenebb kombinációban az ellenállása 42%-át éri el, és az alkalmazás jelzi, hogy ezekre az igénybevételekre 25 × 25 cm is megfelelne."
    },
    {
      "k": "img",
      "base": "blog/building-column-en",
      "w": 1600,
      "h": 862,
      "alt": "A C6 oszlop lapja az N–Mx, N–My és Mx–My teherbírási ábrákkal, a 3D felülettel, a teherbírási állapotú keresztmetszettel és mellette a vasszereléssel",
      "caption": "A C6 oszlop a földszinten: a kombinációk a teherbírási ábrán belül, a teherbírási állapotú keresztmetszet és mellette a betonacélok."
    },
    {
      "k": "p",
      "t": "A födémeknél az egyik nézet az összes betonacélt mutatja alaprajzon, egy másik a kihasználtságot. Az első szinten a leginkább igénybe vett pont a V2 gerenda feletti támasz, 94%-kal."
    },
    {
      "k": "img",
      "base": "blog/building-slab-plan-en",
      "w": 1600,
      "h": 1043,
      "alt": "Az első szint födémterve a megrajzolt alsó és felső betonacélokkal, mindegyiken pozíció, átmérő, kiosztás és hossz",
      "caption": "Az első szint födémei: alsó és felső betonacélok pozícióval, kiosztással és hosszal."
    },
    {
      "k": "p",
      "t": "Az Egységesítés összevonja a hasonló vasalásokat, és ellenőrzésképpen újraméretezi az egész szerkezetet. 10% megengedett többletköltséggel itt a különböző vasalások száma 19-ről 11-re, a pozícióké 133-ról 111-re csökkenne, 2,3% többletacéllal. Ennél a példánál megtartottuk az eredeti javaslatot."
    },
    {
      "k": "p",
      "t": "A lépcsők a tervezőre maradnak. A lap mindegyiket egészben rajzolja meg, és 3,70 m támaszközzel ellenőrzi, a pihenő széléig. Hajlításra elég az Ø8 10 cm-enként, de a karok 15 cm vastagok, a lehajlás számítása nélkül megengedett legkisebb vastagság pedig 20,7 cm. Lehet vastagabb lemezt választani, pihenőgerendát beépíteni, vagy a 15 cm-t lehajlásszámítással igazolni. Addig az alkalmazás minden lap alján számon tartja őket, a 3D-ben magentára színezi, és kihagyja a rajzokból."
    },
    {
      "k": "img",
      "base": "blog/building-stair-en",
      "w": 1600,
      "h": 1125,
      "alt": "A földszinti lépcső metszete: az első, kilencfokú kar a pihenővel, a támaszokkal, a méretekkel és a számozott Ø8 betonacélokkal, a második kar szürkén",
      "caption": "A földszinti lépcső: az első kar a pihenővel, a támaszokkal és a betonacélokkal, a második szürkén."
    },
    {
      "k": "p",
      "t": "Az alapozáshoz az alkalmazás öt megoldást hasonlít össze azonos megengedett talajfeszültséggel. 150 kPa-t adtunk meg, feltételezett értékként: a valódi a talajmechanikai szakvéleményből származik. A tizenkét különálló alaptest 21,6 m³ betonnal felel meg, a sávalapok 47,5 m³-rel. A lemezalapnak és a cölöpöknek az alapértelmezett adatokkal vannak nem megfelelő elemei."
    },
    {
      "k": "img",
      "base": "blog/building-footings-en",
      "w": 1600,
      "h": 939,
      "alt": "Alaplap a megengedett talajfeszültséggel, öt alapozási megoldás összevetésével és mellette az alaprajzzal, a tizenkét alaptest vashálóival",
      "caption": "Az öt alapozás egymás mellett, és a tizenkét alaptest vasalása alaprajzon. Az elfogadott megoldás bekerül a 3D nézetbe, a hajlítási jegyzékbe és a rajzokba."
    },
    {
      "k": "p",
      "t": "A CIRSOC 201 mellett az Egyesült Államok, az Európai Unió, az Egyesült Királyság, Spanyolország, Olaszország, Brazília, Mexikó, Kolumbia, Chile, Peru, India, Törökország, Banglades és Indonézia betonszabványai is elérhetők. A CIRSOC 201-et és az indiai IS 456-ot közzétett, kidolgozott példákkal vetettük össze. A többihez vannak tesztek, ez a lépés még hátravan."
    },
    {
      "k": "h",
      "t": "5. A szerkezeti és vasalási rajzok"
    },
    {
      "k": "p",
      "t": "A Rajzok A3, A1 vagy A0 méretű lapokat állít össze a kiválasztott szintekkel és elemfajtákkal, és egyetlen zip fájlban tölti le őket: laponként egy DXF-et és egy PDF-et az összes lappal. Ami ismétlődik, egyszer kerül megrajzolásra, a darabszámával: a 48 oszlopszakasz négy rajzon, a tizenkét alaptest hat rajzon elfér. Ebből az épületből 27 A1-es lap lett: 19 a gerendákról és a szerkezeti alaprajzokról, három az oszlopokról, három a födémekről és kettő az alaptestekről."
    },
    {
      "k": "p",
      "t": "Az első lap megadja az anyagokat, a betonfedéseket, valamint a lehorgonyzási és toldási hosszakat. A szerkezeti alaprajzokon minden gerenda mellett ott a vasalása, az alapozási terv pedig minden alaptest méretét és szintjét közli."
    },
    {
      "k": "img",
      "base": "blog/building-plan-sheet-en",
      "w": 1600,
      "h": 1125,
      "alt": "Exportált rajz: a Floor 1 szerkezeti alaprajza tengelyekkel, méretekkel és a gerendák mellé írt vasalással",
      "caption": "A Floor 1 szerkezeti alaprajza. Részlet az E-01 lapból, 1:50 léptékben."
    },
    {
      "k": "img",
      "base": "blog/building-foundation-sheet-en",
      "w": 1600,
      "h": 1160,
      "alt": "Exportált rajz: alapozási terv a tengelyekkel és a tizenkét alaptesttel, mindegyiken méret, szint és a tengelytől mért távolságok",
      "caption": "Alapozási terv, a tengelyektől méretezve. Részlet az E-26 lapból, 1:50 léptékben."
    },
    {
      "k": "p",
      "t": "A gerendalapok tartalmazzák a nézetet, a betonacélok kiosztását, a metszeteket és a vaskimutatást."
    },
    {
      "k": "img",
      "base": "blog/building-beam-sheet-en",
      "w": 1600,
      "h": 919,
      "alt": "Exportált rajz: a V5 gerenda nézete a kengyelekkel és az A–E betonacélok beméretezett kiosztásával",
      "caption": "A V5 gerenda nézete és vaskiosztása. Részlet az E-05 lapból, 1:20 léptékben."
    },
    {
      "k": "img",
      "base": "blog/building-bar-schedule-en",
      "w": 1600,
      "h": 778,
      "alt": "Exportált rajz: a V5 gerenda vaskimutatása pozícióval, átmérővel, vázlattal, darabszámmal, hosszakkal és tömeggel",
      "caption": "Ugyanennek a gerendának a vaskimutatása: 97,9 kg acél."
    },
    {
      "k": "p",
      "t": "Ami nem felel meg, kimarad. Exportáláskor az alkalmazás felsorolta a hat lépcsőkart, és nem rajzolta meg őket. Amíg a modul tesztelés alatt áll, minden lapon szerepel ez a figyelmeztetés a szövegmező mellett."
    },
    {
      "k": "p",
      "t": "A hajlítási jegyzék az egész épületet összefogja: 11 007 kg acél 9 337 szálban, a lépcsők nélkül, nagyjából 20 kg négyzetméterenként. 10% hulladékkal a rendelés 12 108 kg. CSV-be és BVBS-be exportálható, ez utóbbi a hajlítógépek által olvasott formátum."
    },
    {
      "k": "h",
      "t": "Próbálja ki egy hasonló épületen"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=pro-rc-four-storey",
      "label": "Az épület megnyitása a Stabileo PRO-ban",
      "t": "A Stabileo PRO könyvtárában van egy másik négyszintes vasbeton épület, már előállított terhekkel. Nyissa meg, kattintson a Számítás gombra, és folytassa a Betonlapokkal:"
    },
    {
      "k": "h",
      "t": "Mikor marad a CYPECAD a jobb választás"
    },
    {
      "k": "ul",
      "items": [
        "Ha az eredményeket más ellenőrzés nélkül használná fel. Egy belső felülvizsgálat hibákat talált az automatikus teher-előállításban és a vasbeton méretezésben, és a javítások még folynak. Az alkalmazás ezt jelzi, és független ellenőrzést kér.",
        "Ha évtizedek óta használt programra van szüksége, vagy olyanra, amelyet független, jogosult mérnök vizsgált felül. Ez a felülvizsgálat még nem történt meg.",
        "Ha tudnia kell, mennyire állnak közel a két program eredményei. Ezt az épületet nem számítottuk ki a CYPECAD-ben.",
        "Ha az irodája CYPECAD-fájlokat cserél másokkal. A Stabileo nem nyitja meg és nem írja őket.",
        "Ha az épület nagyon nagy. A számítás a böngésző memóriájában fut, és egy sűrű háló sok szélesettel kimerítheti."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/under-audit.md",
      "label": "Automatikus terhek és vasbeton méretezés vizsgálat alatt",
      "t": "A nyitott hibákat egyenként közzétesszük:"
    },
    {
      "k": "note",
      "t": "A CYPECAD a CYPE Ingenieros védjegye. A Stabileo nem áll kapcsolatban a CYPE-pal, és a CYPE nem támogatja. Az oldalon szereplő épületet és az építész alaprajzát mi készítettük."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Hogyan ellenőrizzük az eredményeket, és hol érnek véget az ellenőrzések:"
    }
  ],
  "faqTitle": "Gyakori kérdések",
  "faq": [
    {
      "q": "Megnyitja a Stabileo a CYPECAD-fájlokat?",
      "a": "Nem. DXF és DWG rajzokat, IFC modelleket, a saját fájljait és egy Excel-sablont nyit meg. Egy épület átviteléhez ugyanabból az építész alaprajzból lehet kiindulni."
    },
    {
      "q": "Ugyanazt az eredményt adja a Stabileo és a CYPECAD?",
      "a": "Ezt nem mértük meg. Az oldalon szereplő épületnél az egyensúlyt kézi számítással ellenőriztük, és a számítást sűrűbb hálóval megismételtük. A rúdmodelleket a STAAD.Pro-ról és a megbízhatóságról szóló oldalakon vetjük össze más programokkal."
    },
    {
      "q": "Mit végez el az alkalmazás magától, és miről döntök én?",
      "a": "Az alkalmazás előállítja a terheket, számol, vasalást javasol és összeállítja a rajzokat. Ön dönt az oszlopok és gerendák helyéről, a keresztmetszetekről, az épület adatairól és a talajfeszültségről, és Ön fogadja el vagy szerkeszti az egyes vasalásokat."
    },
    {
      "q": "Leadhatom a rajzokat úgy, ahogy elkészülnek?",
      "a": "Előbb nézze át őket, mint bármely programnál. Jelenleg azt a figyelmeztetést viselik, hogy a modul tesztelés alatt áll, és a felelősség azé a szakemberé, aki aláírja őket."
    },
    {
      "q": "Tényleg ingyenes a Stabileo?",
      "a": "Az alapprogram, amely a böngészőben végzi a szerkezetszámítást, nyílt forráskódú és mindenki számára ingyenes. A szabvány szerinti méretezési modulok ingyenesek az egyetemeknek és azoknak, akik segítenek tesztelni őket. A Stabileo AI mindenkinek fizetős, az egyetemeknek is, a Stabileo+ előfizetéssel. Ha egy AI-szolgáltató saját kulcsát használod, az a szolgáltató számláz neked, és nincs szükséged a Stabileo+ előfizetésre."
    },
    {
      "q": "Fut Macen vagy Linuxon?",
      "a": "Igen. Bármely modern böngészőben, bármely operációs rendszeren fut."
    }
  ]
};

export default body;
