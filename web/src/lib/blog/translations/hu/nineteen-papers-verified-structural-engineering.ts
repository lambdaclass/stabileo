import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "19 nyílt cikk: bizonyított tételek és valódi földrengés-felvételek",
  "excerpt": "19 szerkezetmechanikai kutatási cikket tettünk közzé CC BY 4.0 licenc alatt, 18 Lean 4 bizonyításkönyvtárral. Tíz alkalmazott matematika és formális verifikáció, kilenc tartószerkezeti, földrengésmérnöki és geotechnikai. Mit talált a két irány, és mi egyik sem: tervezőeszköz.",
  "blocks": [
    {
      "k": "p",
      "t": "December 5-én közzétettük szerkezetmechanikai kutatásaink v8.3.0-s kiadását: Federico Carrone, Bautista Chesta és Diego Kingston (FIUBA és Stabileo) 19 kéziratát, a bizonyításokkal, az ellenőrzőkkel és az adatokkal együtt. A Zenodón 20 rekord van, cikkenként egy, valamint a teljes archívum, mindegyik nyílt hozzáférésű, CC BY 4.0 licenc alatt. A teljes nyilvános pillanatképet a Zenodo őrzi, a Stabileo GitHub-tárolója pedig a kiadás tükrét tartalmazza, a belső, nem nyilvános fájlok nélkül."
    },
    {
      "k": "note",
      "t": "Kutatás, nem tervezőeszköz. Ezek előzetes közlemények: egyik sem ment még át folyóirati szakmai lektoráláson, és az alább megnevezett folyóiratok célpontok, nem elfogadások. A bennük foglaltak semmit sem változtatnak azon, ahogyan a Stabileo tervezési eredményt számít."
    },
    {
      "k": "table",
      "caption": "A v8.3.0-s kiadás számokban. Minden Lean-könyvtár egyetlen sorry nélkül fordul le, és csak a propext, Classical.choice és Quot.sound standard axiómákat használja.",
      "head": [
        "Megnevezés",
        "Darab"
      ],
      "rows": [
        ["Cikkek", "19"],
        ["Zenodo-rekordok (19 cikk és a teljes archívum)", "20"],
        ["Lean 4 könyvtárak", "18"],
        ["Lean-fájlok", "88"],
        ["Bizonyított deklarációk", "1 603"],
        ["ebből theorem", "844"],
        ["ebből lemma", "759"],
        ["Lean-kódsorok", "62 618"],
        ["sorry", "0"],
        ["Rögzített akcelerogramok a 04-es és a 19-es cikkben", "149"],
        ["Földrengések, amelyekből ezek a felvételek származnak", "21"],
        ["A fő vizsgálatsorozat Stabileo-futtatásai a 04-es cikkben", "99 028"],
        ["A 04-es cikk teljes kampánya, 54 finomított lépésközű futtatással", "99 082"],
        ["OpenSeesPy 3.8.0 időtörténet-számítások a 19-es cikkben", "1 341"],
        ["Hasítóértékkel rögzített fájlok az időbélyegzett jegyzékben", "1 244"]
      ]
    },
    {
      "k": "h",
      "t": "Kétféle cikk"
    },
    {
      "k": "p",
      "t": "A 19 cikket nem a téma választja ketté, hanem az, hogy mit állítanak, és hogyan ellenőrizzük az állítást. Tíz alkalmazott matematikai: azt kérdezik, mi igaz pontosan egy mechanikai modellről, és tétellel, éles állandóval, valamint kiválasztott véges dimenziós állításokra számítógéppel ellenőrzött bizonyítással felelnek. A legtöbbjük a SIAM folyóiratainak (SIAP, SICON), a JMPS-nek, a CMAME-nek és a Structural and Multidisciplinary Optimization-nek készül. Kilenc mérnöki: azt kérdezik, mi történik keretekkel, izolátorokkal, falazattal és talajjal rögzített földrengések vagy valós terhek alatt, és hol mondanak csődöt a gyakorlat szabályai. Rögzített talajmozgásokon végzett nemlineáris szimulációval, pontos tanúsítványokkal, ahol alkalmazható, egy független második megoldóval, valamint magukkal a szabványpontokkal felelnek. A legtöbbjük az Earthquake Engineering and Structural Dynamics (EESD), az International Journal of Solids and Structures, a Computers and Geotechnics és az Engineering Structures számára készül."
    },
    {
      "k": "p",
      "t": "A földrengések mindkét irányban megjelennek, és éppen ez a felosztás lényege. A 17-es cikk bizonyítja, milyen messzire mozdulhat el egymástól két lineáris épület közös válaszspektrum mellett; a 19-es cikk ugyanezt a kérdést megfolyó épületekre és 149 rögzített talajmozgásra viszi át, és megállapítja, hol szűnik meg érvényesnek lenni a lineáris válasz."
    },
    {
      "k": "h",
      "t": "1. irány: ami pontosan igaz"
    },
    {
      "k": "p",
      "t": "Az 1. irány cikkei egy tételt mondanak ki és bizonyítanak. Az eszközök az alkalmazott analízis eszközei: nagy eltérések elmélete, minimax irányítás, Radon-mértékek dualitása, szimplektikus átviteli mátrixok és inverz spektrálelmélet. A kiválasztott, az egyes cikkek Lean-könyvtárában rögzített véges dimenziós állításokat (algebra, mátrixok, energiaegyenlőtlenségek és racionális tanúk) Lean 4-ben is bebizonyítjuk, így ezeknek minden lépését a számítógép ellenőrzi. A zárt alakban fel nem írható számokat irányított kerekítésű intervallumaritmetikával zárjuk közre, vagy pontos racionális aritmetikával számítjuk ki. Minden cikk megadja, mely állításokat ellenőrzi gép, és melyeket bizonyítottunk kézzel."
    },
    {
      "k": "table",
      "caption": "1. irány: alkalmazott matematika, optimális irányítás és formális verifikáció.",
      "head": [
        "Cikk",
        "Kérdés",
        "Célfolyóirat"
      ],
      "rows": [
        ["01", "Mikor omlik össze egy gravitációs teherrel terhelt rugalmas-képlékeny oszcillátor gyenge véletlen gerjesztés alatt?", "JMPS / SIAP"],
        ["02", "Felcserélhető-e a gerjesztési energia minimalizálása a merev-képlékeny határátmenettel egy csillapított nyírórúdban?", "IJSS / JMPS"],
        ["08", "Tanúsíthatók-e a 3D végeselemek hibakorlátai pontosan, egy géppel ellenőrzött ellenőrzővel?", "CMAME"],
        ["09", "Mit lehet bizonyítani az összeomlás valószínűségéről egy determinisztikus energiagát felett?", "Structural Safety"],
        ["12", "Globálisan optimális-e egy Euler-kihajlást figyelembe vevő minimális tömegű rácsos tartó, és tanúsítható-e ez?", "SMO"],
        ["13", "Szuperstabil-e egy tenszegritás-szerkezet, és mekkora lehet a visszapattanás, ha egy kötélpár meglazul?", "IJSS / JSV"],
        ["14", "Hogyan hajlik ki egy véletlenszerű közökkel elhelyezett támaszokon fekvő szerkezeti elem?", "SIAP"],
        ["15", "Mit tanúsíthat egy teljes rezgési spektrum a statikus teherbírásról?", "SIAP"],
        ["16", "Mibe kerül egy lökethatárolt izolátornak, ha nem lát előre a földrengésbe?", "SICON"],
        ["17", "Milyen messzire mozdulhat el egymástól két lineáris épület közös válaszspektrum mellett?", "SIAP"]
      ]
    },
    {
      "k": "ul",
      "items": [
        "01-es cikk: egy gravitáció által destabilizált (P-Δ), gyenge fehér zajjal gerjesztett rugalmas-képlékeny oszcillátorban az első megfolyás indítja el az összeomlás óráját. Az első megfolyásig, az elszabadulási tartományba való belépésig és az összeomlási elmozdulás eléréséig eltelt várható idők egyetlen közös Freidlin–Wentzell-kitevőn osztoznak, S = c(1 − θ)·Fy·qy, amíg a keményedés a gravitációs merevségi arány alatt marad (α < θ). Bármely determinisztikus út az összeomlásig szigorúan többe kerül, θ = 0,2 mellett, keményedés nélkül legalább ötször annyiba. Amikor a kinematikus keményedés eléri a gravitációs merevségi arányt, a rátafüggvény ugrik: ez fázisátalakulás, saját skálázással. Kétszintes duális keretekben egyetlen átrendeződési szám dönti el, hogy a két összeomlási mechanizmus közül melyik következik be.",
        "14-es cikk: egy véletlenszerű hézagokkal elválasztott alátéteken fekvő gerenda olyan teher mellett hajlik ki, amelyet egyetlen, leghosszabb hézaga határoz meg, miután minden hézagot korrigáltunk a szomszédai engedékenységével. A bizonyítás 4×4-es szimplektikus átviteli mátrixokon és egy mátrix-Riccati-rekurzión át vezet, a centrált kihajlási hossz pedig ezzel az engedékenységgel eltolt Gumbel-féle szélsőérték-eloszlást követ.",
        "15-ös cikk: egy rugalmas–tökéletesen képlékeny nyírási épületmodellnél a sajátfrekvenciák teljes halmaza nem határozza meg a képlékeny tönkremeneteli terhet, a cikk pedig pontosan behatárolja ezt a többértelműséget. Az első és a legfelső szinten mért teljes modális adatok viszont skálázás erejéig minden merevségi és tömegarányt meghatároznak, a tömegekre vonatkozó előzetes feltevés nélkül. Az alapnál vagy a tetőn elhelyezett összefüggő érzékelősoroknak a műszerezett szintek számában kifejezett pontos küszöbértékeik vannak, ahol a merevségek rekonstrukciója lehetségesből lehetetlenné válik, ismert tömegek mellett: alapnál elhelyezett sornál a műszerezett szintek tömegei és a sor feletti teljes tömeg, tetőn elhelyezett sornál a műszerezett tetőszintek tömegei. Két mért rezgésalakkal és ismert tömegekkel a tönkremeneteli teher egy megadott feltétel mellett akkor is tanúsítható, ha a felső szintek merevségei nem nyerhetők vissza. Több esetet 55 jegyig vitt Krawczyk-féle intervallumbizonyítások döntenek el.",
        "16-os cikk: az előrelátás hiányának pontos minimax ára egy lökethatárolt izolátorban. Ha a talajmozgás későn válik láthatóvá, létezik egy éles lökethatár, amely alatt a legrosszabb esetre vonatkozó szabályozási erőfeszítés 1/δ szerint tart a végtelenbe. A cikk impulzusainak kontinuumán az állandó pontosan v²/4, a két szélső impulzusra vonatkozó érték kétszerese. Előrelátás nélkül és 0,25 m-es lökettel egy pontos racionális tanúsítvány mutatja, hogy a költség legalább 19,80 %-kal meghaladja a tisztán tehetetlenségi szélső párét. A tervezésnél félretett 83 rögzített talajmozgáson egy 2 másodperces előrelátás az erőfeszítési arányt körülbelül 8,6-ról körülbelül 1,5-re csökkenti; ez utóbbi érték numerikus és feltételes.",
        "17-es cikk: két lineáris oszcillátor legnagyobb relatív elmozdulása egyetlen válaszspektrum mellett Radon-mértékek feletti minimális mértékű feladat, amelyet pontosan megoldunk. A lassú burkoló határesetében két tartományban zárt alakja van, egy explicit ponttal, ahol átlépi a négyzetösszeg-gyök (SRSS) szabályt, az egyenlő sugarú szélsőérték pedig √2-szerese a határesetbeli spektrálkülönbség-szabálynak. Az ASCE 7-22 §12.12.2 és az EN 1998-1 §4.4.2.7 épülettávolságra vonatkozó előírásai éppen erről a kérdésről szólnak.",
        "08-as cikk: garantált hibakorlátok 3D másodfokú tetraéderes rugalmasságtani elemekre, pontosan kiszámítva. Egy nem megbízható megoldó Alfeld-felosztásokon egyensúlyozott feszültségmezőket állít elő, és minden egyensúlyi maradék pontosan nulla a racionális számok felett; egy Lean 4-ben bizonyított ellenőrző elfogadja vagy elutasítja őket. Legfeljebb 50 400 résztetraédert (245 889 szabadságfok) játszik vissza 33,9 s alatt, a Fichera-sarkon pedig az adaptív hálófinomítás a tanúsított relatív hibakorlátot 51,39 %-ról 21,38 %-ra csökkentette.",
        "12-es cikk: minimális tömegű rácsos tartók az Euler-kihajlás figyelembevételével. A képlékeny Michell-megoldásból átskálázott tervek akár 39,7 %-kal nehezebbek a tanúsítottan megvalósítható terveknél. A globális optimalitást elágazó Positivstellensatz-fákkal tanúsítjuk, rugalmas rácsos tartókban pedig az optimum egy elfajult ágon fekszik, amely leválik a tervezési tér belsejéről.",
        "02-es, 09-es és 13-as cikk: mikor felcserélhető a dinamikus merev-képlékeny határátmenet az energiaminimalizálással egy csillapított nyírórúdban, α = 0,3873 közelében trikritikus ponttal és egy sugárzási réssel, amely megtöri a felcserélhetőséget; ezt egy redukált stacionárius érintkezési modellre bizonyítjuk, a megfelelő kontinuum parciális differenciálegyenlet-eredmény pedig nyitott kérdés marad (02); nem aszimptotikus korlát az összeomlás valószínűségére egy determinisztikus energiagát felett, a Mathlib Gauss-mértékeiből felépítve (09); valamint tenszegritás-szerkezetek Connelly-féle szuperstabilitása pontos racionális aritmetikával ellenőrizve, visszapattanási korlátokkal egy meglazuló kötélpárra (13)."
      ]
    },
    {
      "k": "h",
      "t": "2. irány: mi történik valódi földrengések alatt"
    },
    {
      "k": "p",
      "t": "A 2. irány cikkei egy szerkezetből és egy, a mérnökök által használt szabályból indulnak ki. A modellek nemlineárisak: képlékeny csuklók, érintkezés, száraz súrlódás, billegés, nem asszociált folyás. A talajmozgások rögzítettek, nem szintetikusak: a 04-es és a 19-es cikk 21, 1999 és 2023 között bekövetkezett földrengés 149 felvételét használja. A 04-es és a 19-es cikk eredményeit egy független megoldóval, az OpenSeesPy 3.8.0-val vetjük össze, a 04-es cikk inkrementális dinamikus analízisei pedig a Stabileo saját nemlineáris megoldóján futnak, sávos faktorizációval és Woodbury-frissítésekkel. A 10-es és a 11-es cikk ehelyett pontos racionális tanúsítványokra és összeomlási tanúkra támaszkodik. A vizsgált szabályokat pontról pontra megnevezzük: ASCE 7-22, Eurocode 8, SRSS, Kasai-féle DDC, ekvivalens linearizálás, Davis-féle redukció. Ha egy szabály csődöt mond, a cikk megmondja, hol és mennyivel."
    },
    {
      "k": "table",
      "caption": "2. irány: tartószerkezet-tervezés, földrengésmérnökség és geotechnika.",
      "head": [
        "Cikk",
        "Kérdés",
        "Célfolyóirat"
      ],
      "rows": [
        ["03", "Reguláris-e a rugalmasból merevbe vezető merevségi határátmenet, ha a gerjesztés energiája korlátos?", "IJSS / JMPS"],
        ["04", "Megállíthatja-e egy nyírási burkoló az összeomlás felső szintekre lokalizálódását acél nyomatékbíró keretekben?", "EESD / Engineering Structures"],
        ["05", "Mikor becsüli rosszul az ekvivalens linearizálás a tönkremenetelhez szükséges szeizmikus energiát?", "EESD / Earthquake Spectra"],
        ["06", "Mekkora az a legkisebb Arias-intenzitás, amely felborít egy billegő tömböt?", "EESD / PRSA"],
        ["07", "Mekkora az a legkisebb Arias-intenzitás, amely egy súrlódásos ingás izolátort adott elmozdulásig mozdít ki?", "EESD / SIAP"],
        ["10", "Miért csökken a száraz illesztésű falazat biztonságos alsó korlátja, ha a súrlódás nő, és hogyan javítható ez?", "IJSS / CMAME"],
        ["11", "Mikor nem biztonságos a Davis-féle asszociált redukció talajra és kőzetre?", "Computers and Geotechnics"],
        ["18", "Energetikai alsó korlátok kéttengelyű megfolyásra és födémtárcsa-csavarodásra (munkaváltozat)", "Engineering Structures"],
        ["19", "Megbontja-e a megfolyás aszimmetriája a szomszédos épületek közötti távolságra vonatkozó szabályokat?", "EESD"]
      ]
    },
    {
      "k": "ul",
      "items": [
        "04-es cikk: az ASCE 7-22 helyettesítő oldalerő-eloszlásával méretezett idealizált, síkbeli, kitöltés nélküli acél nyomatékbíró keretek hajlamosak a felső szintjeiken összeomlani. Egy parabolikus merevségű nyírási kontinuum rezgésalakjai a páratlan Legendre-polinomok, ami zárt alakú erősítési tényezőt ad a felső szintekre. 4–20 szintes archetípusokon, 149 felvétellel és 99 028, a fő vizsgálatsorozatba tartozó Stabileo-futtatással, OpenSeesPy-jal ellenőrizve: a modális csillapítású 8 szintes keretben a nyíróerő átrendezése a felső fél összeomlás-lokalizációját 73,2 %-ról 3,4 %-ra csökkenti, 1,3 %-kal kevesebb acéllal és 24,4 %-kal nagyobb összeomlási intenzitással. A felső szinti burkoló 8 és 20 szint között megszünteti a mértékadó legfelső szinti összeomlásokat (149-ből 0). A Chao–Goel–Lee-eloszlást 8 és 12 szintnél egyértelműen felülmúlja; 20 szintnél az összehasonlítás eldöntetlen. Az archetípusok nem veszik figyelembe az ASCE 7-22 minimális alapnyíróerejét, és minden 20 szintes archetípus túllépi a stabilitási együttható határértékét, így ezek kutatási modellek, nem szabványnak megfelelő tervek.",
        "19-es cikk: két azonos lineáris épület sosem ütközik össze, és a 17-es cikk biztonságos tartományt ad az SRSS-nek, ha különböznek. A megfolyás aszimmetriája lerombolja ezt a kioltást. A cikk öt pontos tételt bizonyít, és négy hiszterézises modellel ellenőrzi őket: egy univerzális holtjáték-operátoros korlát 2 384 felvétel–konfiguráció páron 0 megsértéssel teljesül (egy második vizsgálatban 1 043-ból 0-val). Ha az egyik épület rugalmas, a másik 6-os szilárdságcsökkentési tényezőre van méretezve, és mindkettő periódusa 1,0 s, az elért csúcsértékek SRSS-ét a modelltől függően a felvételek 55,7–63,1 %-án lépik túl; az ekvivalens lineáris DDC mindig az SRSS alatt marad; és 1 341 OpenSeesPy-időtörténet megerősíti a tendenciát.",
        "06-os és 07-es cikk: az a legkisebb, Arias-intenzitásban mért talajmozgás-energia, amely az összes lehetséges gerjesztés közül felborít egy karcsú billegő tömböt, illetve egy súrlódásos ingás izolátort adott elmozdulásig mozdít ki. A tömbnél az infimum normált egységekben pontosan 2, ha a restitúciós tényező 0 < r ≤ 1/2, és véges idejű felborulással közelíthető meg, minden 1/2 feletti r esetén pedig egyetlen becsapódás alulmúlja: ez fázisátalakulás. Az izolátornál az irányváltások optimális száma a súrlódás csökkenésével elsőrendű átmenetek végtelen kaszkádján át nő; μ = 0,37315… felett a monoton tolás optimális, ahogy pedig a normált súrlódás nullához tart, a minimum 16μ/π-hez közelít, az ekvivalens lineáris (Den Hartog-féle) előrejelzés kétszereséhez.",
        "A 10-es és a 11-es cikk nem asszociált súrlódásos határteher-analízissel foglalkozik. Egy kéttömbös falazott pillérnél a szokásos konvex alsó korlát legalább 0,3685-dal csökken pontosan ott, ahol a súrlódás eléri az 1/√2-t, holott több súrlódás csak erősebbé teheti a pillért. Az ok egy tehermentes érintkezés, amely költség nélkül teszi lehetővé a megosztott csúszást; egy helyi előjelfeltétel ezt kiküszöböli, és pontos racionális tanúsítványok végponttól végpontig érvényes alsó korlátokat adnak. Talajra és kőzetre Davis 1968-as redukciója a dilatációs szögek egy egész tartományán nem biztonságosnak bizonyul: egy reprodukálható tömbegyüttesen közülük kettőnél 9,1 %-kal és 16,24 %-kal becsüli túl a valódi tönkremeneteli terhet, míg az asszociált képlékenység 24,3 %-kal becsüli túl.",
        "03-as és 05-ös cikk: korlátos energiájú gerjesztés mellett az alap merevvé válásának határátmenete szinguláris: az adott elmozdulás eléréséhez szükséges energia legalább egy tömegaránnyal ugrik meg, és a megjósolt összeomlási mechanizmus megfordulhat (03). A gyenge disszipáció határesetében az ekvivalens linearizálás a tönkremenetelhez szükséges energiát pontosan 2/(α + 1) tényezővel becsüli rosszul az α sebességkitevőjű csillapítókra: Coulomb-súrlódásnál és szublineáris folyadékcsillapítóknál a biztonság javára, csak lineáris viszkózus csillapításnál pontos, szuperlineáris közegellenállásnál a biztonság kárára téved (05).",
        "A 18-as cikk korai munkaváltozat. Még nem ment át belső vak auditunkon, eredményeit vázlatként kell olvasni."
      ]
    },
    {
      "k": "h",
      "t": "Miért tartozik össze a két irány"
    },
    {
      "k": "p",
      "t": "A szimuláció önmagában azt mutatja meg, hogy egy szabály csődöt mondott a lefuttatott eseteken. Egy tétel megmutatja, hol kell csődöt mondania és mennyivel, majd a valódi felvételeken végzett szimuláció megmutatja, milyen gyakran fordul ez elő a gyakorlatban. Az irányokat szándékosan párosítottuk: a 17-es cikk bizonyítja a lineáris épülettávolság-képet, a 19-es pedig megmutatja, hogy a megfolyás megbontja; a 05-ös cikk bizonyítja az ekvivalens linearizálás gyenge disszipációs érvényvesztési törvényét, a 07-es pedig azt találja, hogy a súrlódásos ingás izolátor minimuma az ekvivalens lineáris érték kétszereséhez közelít, ahogy a súrlódás nullához tart; a 10-es és a 11-es cikk bizonyítja, miért mond csődöt a Davis-féle redukció és a konvex relaxációk, és olyan tanúsított korlátokat ad, amelyek nem mondanak csődöt."
    },
    {
      "k": "p",
      "t": "A mérnöki munka a szoftvert is táplálja. A 04-es cikk a Stabileo nemlineáris dinamikai megoldóján fut, amely 48 orákulumesetből 47-ben egyezik az OpenSeesPy 3.8.0-val. Az egyetlen eltérés magának az OpenSeesnek egy hibájára vezethető vissza: az IMKBilin::revertToLastCommit() nem állítja vissza az érintőmerevségét, és egy kontrollkeret negyedik szintjének legnagyobb szintközi elmozdulási aránya 7,72 %-ról 10,03 %-ra ugrik. Hibajelentésként megírtuk az OpenSees számára."
    },
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/docs/errata/OPENSEES-3.8.0-IMKBilin-rollback-bug-report.md", "label": "OpenSees 3.8.0 IMKBilin hibajelentés", "t": "A hiba, a reprodukálás módja és az A/B keretek, amelyek kimutatják:"},
    {
      "k": "h",
      "t": "Mi bizonyított és mi nem"
    },
    {
      "k": "ul",
      "items": [
        "A Lean-könyvtárak kiválasztott, rögzített véges dimenziós állításokat ellenőriznek: algebrát, mátrixokat, energiaegyenlőtlenségeket, intervallum- és racionális tanúkat, véges dimenziós mértékelméletet. Az analitikus és sztochasztikus részeket, például a 01-es cikk Freidlin–Wentzell-becsléseit, a 14-es cikk jelölt Poisson-folyamatait és a 16-os cikk gyenge-* kompaktságát, a kéziratokban kézzel bizonyítjuk, és ezt jelöljük is.",
        "A modellek szándékosan idealizáltak: oszcillátorok, nyírási láncok, archetípus-keretek, merev tömbök. A rájuk bizonyított korlát nem tervezési érték egy valódi épületre, és semmi sem helyettesíti itt a szabvány szerinti ellenőrzést.",
        "A 04-es cikk nemlineáris dinamikai megoldója a #2740-es pull requestben van, és még nincs a main ágon. Az alkalmazás nem futtatja ezeket az analíziseket.",
        "A 18-as cikk munkaváltozat, a célfolyóiratok pedig célpontok."
      ]
    },
    {
      "k": "h",
      "t": "Hol található"
    },
    {
      "k": "p",
      "t": "Minden cikknek saját Zenodo-rekordja van a kézirattal, ahol van, a melléklettel, egy artefaktum-archívummal és SHA-256 ellenőrzőösszegekkel. A teljes archívum a hiánytalan nyilvános pillanatkép: a kéziratokat és forrásaikat, a Lean-könyvtárakat és az ellenőrző szkripteket. A Stabileo GitHub-tárolója a research/papers alatt a kiadás tükrét tartalmazza, a belső, nem nyilvános fájlok nélkül, és a 19 cikk „Javasolt” státusszal szerepel a stabileo.com/research katalógusában: ott hivatkozunk rájuk, de egyikük sem futtatható oldal még. A DOI-k listáját és egy minden közzétett fájlt hasítóértékkel rögzítő jegyzéket OpenTimestamps-szel időbélyegeztünk, négy független nyilvános naptárszerverhez beküldve, amelyek a Bitcoinba horgonyozzák őket."
    },
    {
      "k": "table",
      "caption": "A v8.3.0-s kiadás 20 Zenodo-rekordja. Minden DOI feloldható a doi.org oldalon.",
      "head": [
        "Cikk",
        "Irány",
        "DOI"
      ],
      "rows": [
        ["Teljes archívum", "Mindkettő", "10.5281/zenodo.24876554"],
        ["01", "Matematika", "10.5281/zenodo.24876304"],
        ["02", "Matematika", "10.5281/zenodo.24876314"],
        ["03", "Mérnöki", "10.5281/zenodo.24876316"],
        ["04", "Mérnöki", "10.5281/zenodo.24876324"],
        ["05", "Mérnöki", "10.5281/zenodo.24876333"],
        ["06", "Mérnöki", "10.5281/zenodo.24876337"],
        ["07", "Mérnöki", "10.5281/zenodo.24876341"],
        ["08", "Matematika", "10.5281/zenodo.24876344"],
        ["09", "Matematika", "10.5281/zenodo.24876348"],
        ["10", "Mérnöki", "10.5281/zenodo.24876353"],
        ["11", "Mérnöki", "10.5281/zenodo.24876355"],
        ["12", "Matematika", "10.5281/zenodo.24876358"],
        ["13", "Matematika", "10.5281/zenodo.24876360"],
        ["14", "Matematika", "10.5281/zenodo.24876362"],
        ["15", "Matematika", "10.5281/zenodo.24876365"],
        ["16", "Matematika", "10.5281/zenodo.24876369"],
        ["17", "Matematika", "10.5281/zenodo.24876375"],
        ["18", "Mérnöki", "10.5281/zenodo.24876377"],
        ["19", "Mérnöki", "10.5281/zenodo.24876385"]
      ]
    },
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/tree/main/research/papers", "label": "lambdaclass/stabileo/research/papers", "t": "A kiadás a Stabileo tárolójában, a Lean-könyvtárakkal és az ellenőrzőkkel:"},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/timestamps/README.md", "label": "Az időbélyegek ellenőrzése", "t": "Ellenőrizze maga az OpenTimestamps-bizonyításokat a Bitcoinnal szemben:"},
    {"k": "img", "base": "blog/research", "w": 1600, "h": 1000, "alt": "A Stabileo Research oldala, „Kutatás a tartószerkezet-tervezésben”, a „Kutatás, nem tervezőeszköz” megjegyzéssel és az első futtatható bejegyzéssel, a Lee-kerettel (1968), a megrajzolt egyensúlyi úttal.", "caption": "stabileo.com/research, ahol a 19 cikk csatlakozik a katalógushoz."},
    {"k": "link", "slug": "research-tools-and-checking-our-tests", "t": "Hogyan ellenőrzi a Stabileo Research az általa futtatott cikkeket és a saját tesztjeit:"}
  ]
};

export default body;
