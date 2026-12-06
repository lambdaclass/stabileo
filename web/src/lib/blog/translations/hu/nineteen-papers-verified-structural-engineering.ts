import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Ahol a szerkezeti szabályok csődöt mondanak: 19 nyílt cikk, Lean-bizonyítások és 149 földrengés-felvétel",
  "excerpt": "Legendre-burkoló szerint átrendezett, 1,3 %-kal kevesebb acéllal egy 8 szintes keret felső felére eső összeomlások aránya 73,2 %-ról 3,4 %-ra esik. Több súrlódás csökkenti egy kőpillér szokásos korlátját. 19 nyílt cikk arról, hol mondanak csődöt a szerkezeti szabályok. Mindez nem tervezőeszköz.",
  "blocks": [
    {
      "k": "p",
      "t": "Vegyünk egy idealizált, 8 szintes acél nyomatékbíró keretet, amelyet az ASCE 7-22 helyettesítő oldalerő-eloszlásával méreteztünk, és rázzuk az összeomlásig 149 rögzített talajmozgással. Modális csillapítással a 149 felvételből 108-on a legfelső szinten dől el az összeomlás. Most rendezzük át a tervezési nyíróerőt egy Legendre-burkoló szerint; a végeredmény 1,3 %-kal kevesebb acél. A felső félben lokalizálódó összeomlások aránya 73,2 %-ról 3,4 %-ra esik, az összeomlási intenzitás pedig 24,4 %-kal nő: erősebb rázás kell ahhoz, hogy a keret összedőljön."
    },
    {
      "k": "p",
      "t": "Vegyünk egy két, szárazon illesztett kőtömbből álló pillért, és növeljük a tömbök közötti súrlódást. Több súrlódás csak erősebbé teheti a pillért. A tönkremeneteli teherre vonatkozó szokásos konvex alsó korlát mégis csökken, legalább 0,3685-dal, pontosan ott, ahol a súrlódási együttható eléri az 1/√2-t."
    },
    {
      "k": "p",
      "t": "Állítsunk egymás mellé két azonos épületet, mindkettő periódusa 1,0 s. A lineáris elmélet szerint együtt mozognak, és sosem érnek egymáshoz. Hagyjuk az egyiket rugalmasnak, a másikat méretezzük 6-os szilárdságcsökkentési tényezőre, hogy megfolyjon, és az épületek közötti távolság meghatározására használt négyzetösszeg-gyök (SRSS) kombinációt a hiszterézises modelltől függően a 149 rögzített talajmozgás 55,7–63,1 %-án lépik túl."
    },
    {
      "k": "p",
      "t": "Ezek az eredmények szerkezetmechanikai kutatásaink december 5-én közzétett v8.3.0-s kiadásából származnak: Federico Carrone, Bautista Chesta és Diego Kingston (FIUBA és Stabileo) 19 nyílt cikke, CC BY 4.0 licenc alatt, 18 egyetlen sorry nélkül leforduló Lean 4 könyvtárral (62 618 sor, 1 603 bizonyított deklaráció), és csak a 04-es cikk fő vizsgálatsorozatában 99 028 nemlineáris földrengés-futtatással 149 rögzített akcelerogramon. Tíz cikk alkalmazott matematika és formális verifikáció (1. irány); kilenc tartószerkezeti, földrengésmérnöki és geotechnikai (2. irány). A felosztás szándékos. Egy szimulációt önmagában le lehet legyinteni azzal, hogy csak a véletlenül lefuttatott esetekről szól, egy tételt pedig azzal, hogy csak egy idealizált modellről. Együtt a tétel megmondja, hol kell egy szabálynak csődöt mondania és mennyivel, a rögzített talajmozgások pedig azt, hogy ez milyen gyakran fordul elő."
    },
    {
      "k": "p",
      "t": "A Zenodón 20 rekord van, cikkenként egy, valamint a teljes archívum, mindegyik nyílt hozzáférésű. A teljes nyilvános pillanatképet a Zenodo őrzi, a Stabileo GitHub-tárolója pedig a kiadás tükrét tartalmazza, a belső, nem nyilvános fájlok nélkül."
    },
    {
      "k": "note",
      "t": "Kutatás, nem tervezőeszköz. Ezek előzetes közlemények: egyik sem ment még át folyóirati szakmai lektoráláson, és az alább megnevezett folyóiratok célpontok, nem elfogadások. A bennük foglaltak semmit sem változtatnak azon, ahogyan a Stabileo tervezési eredményt számít."
    },
    {
      "k": "h",
      "t": "Kevesebb acél, nincs összeomlás a legfelső szinten, és egy hiba az OpenSeesben"
    },
    {
      "k": "p",
      "t": "Az ASCE 7-22 helyettesítő oldalerő-eloszlásával méretezett idealizált, síkbeli, kitöltés nélküli acél nyomatékbíró keretek hajlamosak a felső szintjeiken összeomlani. A modális csillapítású 8 szintes archetípusban az összeomlások 73,2 %-a a felső félben lokalizálódik, és a 149 felvételből 108-on egyedül a legfelső szint a mértékadó. A 04-es cikk a klasszikus matematika egy darabjával magyarázza meg, miért."
    },
    {
      "k": "p",
      "t": "Modellezzük a keretet nyírási kontinuumként, amelynek merevsége a magassággal parabolikusan csökken, és rezgésalakjairól kiderül, hogy a páratlan Legendre-polinomok. A tető felé a második és a harmadik rezgésalak az első rezgésalak szintnyírási emelőhatásának 4-, illetve 8-szorosát hordozza. Ez zárt alakú erősítési tényezőt ad a felső szintekre, és egy burkolót, amelyhez méretezni lehet őket. A modális csillapítású 8 szintes keretben a nyíróerő e burkoló szerinti átrendezése a felső fél összeomlás-lokalizációját 73,2 %-ról 3,4 %-ra csökkenti, 1,3 %-kal kevesebb acéllal és 24,4 %-kal nagyobb összeomlási intenzitással."
    },
    {"k": "img", "base": "blog/papers-legendre-collapse", "w": 1600, "h": 494, "alt": "A 04-es cikk háromrészes ábrája: a tetőnél az első rezgésalak emelőhatásának 4- és 8-szorosáig emelkedő Legendre-rezgésalakok, egy oszlopdiagram, amelyen a 8. szinti összeomlások száma 149-ből 108-ról nullára esik, valamint a teherbírás-növekmények 4–20 szintes keretekre.", "caption": "04-es cikk. (a) Páratlan Legendre-féle emelőhatás a tetőn: a 2. és a 3. rezgésalak a tetőn az első rezgésalak szintnyírási emelőhatásának 4×, illetve 8× értékét éri el. (b) A mértékadó összeomlási szint a modális csillapítású 8 szintes keretben, 149 felvétel: az ASCE 7-22 eloszlásnál 108 a 8. szintre esik; a két Legendre-burkolónál, az 1,3 %-kal kevesebb acélt használónál és az acélt hozzáadónál, egy sem. (c) Teherbírás-növekmények 4-től 20 szintig, 95 %-os konfidenciaintervallumokkal."},
    {
      "k": "quote",
      "t": "Az acélt nem növelni kellett. Át kellett helyezni."
    },
    {
      "k": "p",
      "t": "A felső szinti burkoló 8 és 20 szint között megszünteti a mértékadó legfelső szinti összeomlásokat (149-ből 0). A Chao–Goel–Lee-eloszlást 8 és 12 szintnél egyértelműen felülmúlja; 20 szintnél az összehasonlítás eldöntetlen. Ezek ráadásul kutatási modellek, nem tervek: az archetípusok nem veszik figyelembe az ASCE 7-22 minimális alapnyíróerejét, és minden 20 szintes archetípus túllépi a stabilitási együttható határértékét."
    },
    {
      "k": "p",
      "t": "Ezek az inkrementális dinamikus analízisek a Stabileo saját nemlineáris dinamikai megoldóján futnak, sávos faktorizációval és Woodbury-frissítésekkel, ezért egy független megoldóval, az OpenSeesPy 3.8.0-val vetettük össze. 48 orákulumesetből 47-ben egyezett. Egy verifikációs tesztsorozatban az eltérés általában a vizsgált kód hibáját jelzi. Ez nem: magára az OpenSeesre vezetett vissza. Az IMKBilin::revertToLastCommit() nem állítja vissza az érintőmerevségét, és egy kontrollkeret negyedik szintjének legnagyobb szintközi elmozdulási aránya 7,72 %-ról 10,03 %-ra ugrik. Hibajelentésként megírtuk az OpenSees számára."
    },
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/docs/errata/OPENSEES-3.8.0-IMKBilin-rollback-bug-report.md", "label": "OpenSees 3.8.0 IMKBilin hibajelentés", "t": "A hiba, a reprodukálás módja és az A/B keretek, amelyek kimutatják:"},
    {
      "k": "p",
      "t": "A 03-as cikk egy olyan határesetet kérdőjelez meg, amelyet a keretmodellek magától értetődőnek vesznek: a merev alapot. Korlátos energiájú gerjesztés mellett az alap merevvé válásának határátmenete szinguláris. Az adott elmozdulás eléréséhez szükséges energia legalább egy tömegaránnyal ugrik meg, és a megjósolt összeomlási mechanizmus megfordulhat."
    },
    {
      "k": "h",
      "t": "Az első megfolyás elindítja az összeomlás óráját"
    },
    {
      "k": "p",
      "t": "A gravitáció annál gyengébbé teszi a keretet, minél jobban megdől: ez a P-Δ hatás. A 01-es cikk a problémát egyetlen, gravitáció által destabilizált rugalmas-képlékeny oszcillátorra csupaszítja le, és gyenge fehér zajjal gerjeszti. Minden megfolyáson túli kilengés képlékeny eltolódást hagy maga után, amelyet a gravitáció megtart, így az egyensúlyi helyzet eltolódik, és a következő kilengés távolabbról indul: egy kilincsmű. A cikk bebizonyítja, hogy amíg a keményedés a gravitációs merevségi arány alatt marad (α < θ), az első megfolyásig, az elszabadulási tartományba való belépésig és az összeomlási elmozdulás eléréséig eltelt várható idők egyetlen közös Freidlin–Wentzell-kitevőn osztoznak, S = c(1 − θ)·Fy·qy."
    },
    {
      "k": "quote",
      "t": "A ritka eseményeket meghatározó exponenciális skálán az első megfolyás elérése ugyanannyiba kerül, mint az összeomlás elérése."
    },
    {
      "k": "p",
      "t": "Bármely determinisztikus út az összeomlásig szigorúan többe kerül, θ = 0,2 mellett, keményedés nélkül legalább ötször annyiba. Amikor pedig a kinematikus keményedés eléri a gravitációs merevségi arányt, a rátafüggvény ugrik: ez fázisátalakulás, saját skálázással."
    },
    {"k": "img", "base": "blog/papers-first-yield-ratchet", "w": 1600, "h": 719, "alt": "A 01-es cikk kétrészes ábrája: egy bilineáris P-Δ erő–elmozdulás diagram, amely a megfolyás után felpuhul, és egy időtörténet, amelyben az elmozdulás és a képlékeny memória lépcsőzetesen nő az első megfolyástól az összeomlásig.", "caption": "01-es cikk. (a) Bilineáris P-Δ hiszterézis: a megfolyáson túl a visszatérítő erő a gravitációs elszabadulás felé puhul, és minden képlékeny kilengés eltolja a rugalmas ágat és annak egyensúlyi helyzetét. (b) Egy mintapálya gyenge zaj alatt: első megfolyás, belépés az elszabadulási tartományba és összeomlás, miközben a képlékeny memória kilincsműszerűen, lépcsőzetesen nő."},
    {
      "k": "p",
      "t": "Ugyanez a cikk megmutatja, hogy kétszintes duális keretekben egyetlen átrendeződési szám dönti el, hogy a két összeomlási mechanizmus közül melyik következik be. A 09-es cikk a kitevőket valószínűségekké alakítja: nem aszimptotikus korlátot ad az összeomlás valószínűségére egy determinisztikus energiagát felett, a Mathlib Gauss-mértékeiből felépítve."
    },
    {
      "k": "p",
      "t": "A 14-es cikk egy másik ritka eseményről szól: egy gerendáról, amely véletlenszerű hézagokkal elválasztott alátéteken fekszik. Olyan teher mellett hajlik ki, amelyet egyetlen, leghosszabb hézaga határoz meg, miután minden hézagot korrigáltunk a szomszédai engedékenységével. A bizonyítás 4×4-es szimplektikus átviteli mátrixokon és egy mátrix-Riccati-rekurzión át vezet, a centrált kihajlási hossz pedig ezzel az engedékenységgel eltolt Gumbel-féle szélsőérték-eloszlást követ."
    },
    {
      "k": "h",
      "t": "Amikor a „konzervatív” rossz irányba téved: súrlódás, talaj, billegés és izolátorok"
    },
    {
      "k": "p",
      "t": "Vissza a kőpillérhez. A 10-es és a 11-es cikk nem asszociált súrlódásos határteher-analízissel foglalkozik, azzal a fajtával, amely a száraz illesztésű falazatnál, a talajnál és a kőzetnél mértékadó. A kéttömbös pillérnél a szokásos konvex alsó korlát legalább 0,3685-dal csökken pontosan ott, ahol a súrlódás eléri az 1/√2-t, holott több súrlódás csak erősebbé teheti a pillért. Az ok egy tehermentes érintkezés, amely költség nélkül teszi lehetővé a megosztott csúszást. Egy helyi előjelfeltétel ezt kiküszöböli, és pontos racionális tanúsítványok végponttól végpontig érvényes alsó korlátokat adnak."
    },
    {"k": "img", "base": "blog/papers-friction-pier", "w": 1600, "h": 826, "alt": "A 10-es cikk kétrészes ábrája: két kőtömbből álló pillér oldalirányú teher alatt, és a tönkremeneteli teher a súrlódás függvényében, ahol a szokásos alsó korlát 1/√2 súrlódási együtthatónál hirtelen leesik.", "caption": "10-es cikk. (a) A kéttömbös, támasztott pillér. (b) A tönkremeneteli teher szorzója a súrlódás függvényében: a javított korlát követi a pontos értéket, az alap konvex korlát μ = 1/√2-nél ugrásszerűen leesik, az asszociált korlát pedig túllő egy nem biztonságos zónába. A zöld pontok Leanben ellenőrzött pontos racionális tanúsítványok."},
    {
      "k": "p",
      "t": "Talajra és kőzetre Davis 1968-as redukciója a dilatációs szögek egy egész tartományán nem biztonságosnak bizonyul. Egy reprodukálható tömbegyüttesen közülük kettőnél 9,1 %-kal és 16,24 %-kal becsüli túl a valódi tönkremeneteli terhet, míg az asszociált képlékenység 24,3 %-kal becsüli túl."
    },
    {
      "k": "quote",
      "t": "A „konzervatív” olyan állítás, amelynek érvényességi tartománya van. Ezek a cikkek megkeresik, hol ér véget ez a tartomány."
    },
    {
      "k": "p",
      "t": "A 06-os és a 07-es cikk azt a legkisebb, Arias-intenzitásban mért talajmozgás-energiát keresi az összes lehetséges gerjesztés közül, amely felborít egy karcsú billegő tömböt, illetve egy súrlódásos ingás izolátort adott elmozdulásig mozdít ki. A tömbnél az infimum normált egységekben pontosan 2, ha a restitúciós tényező 0 < r ≤ 1/2, és véges idejű felborulással közelíthető meg, minden 1/2 feletti r esetén pedig egyetlen becsapódás alulmúlja: ez fázisátalakulás."
    },
    {
      "k": "p",
      "t": "Az izolátornál az irányváltások optimális száma a súrlódás csökkenésével elsőrendű átmenetek végtelen kaszkádján át nő. μ = 0,37315… felett a monoton tolás optimális, és ahogy a normált súrlódás nullához tart, a minimum 16μ/π-hez közelít, az ekvivalens lineáris (Den Hartog-féle) előrejelzés kétszereséhez. A 05-ös cikk kimondja az általános törvényt: a gyenge disszipáció határesetében az ekvivalens linearizálás a tönkremenetelhez szükséges energiát pontosan 2/(α + 1) tényezővel becsüli rosszul az α sebességkitevőjű csillapítókra. Coulomb-súrlódásnál és szublineáris folyadékcsillapítóknál a biztonság javára téved, csak lineáris viszkózus csillapításnál pontos, szuperlineáris közegellenállásnál pedig a biztonság kárára téved."
    },
    {
      "k": "h",
      "t": "Két épület egymás mellett, és a figyelmeztetés hiányának ára"
    },
    {
      "k": "p",
      "t": "Itt kapcsolódik egymásba a két irány. A 17-es cikk azt kérdezi, milyen messzire mozdulhat el egymástól két lineáris oszcillátor egyetlen válaszspektrum mellett; ez a kérdés áll az ASCE 7-22 §12.12.2 és az EN 1998-1 §4.4.2.7 épülettávolságra vonatkozó előírásai mögött. Ez Radon-mértékek feletti minimális mértékű feladat, amelyet pontosan megoldunk. A lassú burkoló határesetében két tartományban zárt alakja van, egy explicit ponttal, ahol átlépi az SRSS-szabályt, az egyenlő sugarú szélsőérték pedig √2-szerese a határesetbeli spektrálkülönbség-szabálynak."
    },
    {
      "k": "p",
      "t": "A 19-es cikk ugyanebbe a párba megfolyási aszimmetriát visz. Két azonos lineáris épület sosem ütközik össze, és a 17-es cikk biztonságos tartományt ad az SRSS-nek, ha különböznek; a megfolyási aszimmetria lerombolja ezt a kioltást. A cikk öt pontos tételt bizonyít, és négy hiszterézises modellel ellenőrzi őket: egy univerzális holtjáték-operátoros korlát 2 384 felvétel–konfiguráció páron 0 megsértéssel teljesül, egy második vizsgálatban pedig 1 043-ból 0-val. Ha az egyik épület rugalmas, a másik 6-os szilárdságcsökkentési tényezőre van méretezve, és mindkettő periódusa 1,0 s, az elért csúcsértékek SRSS-ét a modelltől függően a felvételek 55,7–63,1 %-án lépik túl. Az ekvivalens lineáris DDC mindig az SRSS alatt marad, és 1 341 OpenSeesPy-időtörténet megerősíti a tendenciát."
    },
    {
      "k": "quote",
      "t": "A lineáris elmélet szerint az ikrek együtt mozognak. Engedjük az egyiket megfolyni, és a távolsági szabályt a felvételek többségén túllépik."
    },
    {
      "k": "p",
      "t": "A 16-os cikk magát a figyelmeztetést árazza be: mibe kerül egy lökethatárolt izolátornak, ha későn látja a talajmozgást. Létezik egy éles lökethatár, amely alatt a legrosszabb esetre vonatkozó szabályozási erőfeszítés 1/δ szerint tart a végtelenbe. A cikk impulzusainak kontinuumán az állandó pontosan v²/4, a két szélső impulzusra vonatkozó érték kétszerese. Előrelátás nélkül és 0,25 m-es lökettel egy pontos racionális tanúsítvány mutatja, hogy a költség legalább 19,80 %-kal meghaladja a tisztán tehetetlenségi szélső párét. A tervezésnél félretett 83 rögzített talajmozgáson egy 2 másodperces előrelátás az erőfeszítési arányt körülbelül 8,6-ról körülbelül 1,5-re csökkenti; ez utóbbi érték numerikus és feltételes, nem tétel."
    },
    {
      "k": "h",
      "t": "Számítógép, amely ellenőrzi a bizonyítást: hálók, rácsos tartók, kötelek és érzékelők"
    },
    {
      "k": "p",
      "t": "A 08-as cikk senkitől sem kéri, hogy megbízzon a végeselemes megoldóban. Egy nem megbízható megoldó 3D másodfokú tetraéderes rugalmasságtani feladatokra Alfeld-felosztásokon egyensúlyozott feszültségmezőket állít elő, és minden egyensúlyi maradék pontosan nulla a racionális számok felett; egy Lean 4-ben bizonyított ellenőrző elfogadja vagy elutasítja őket. Legfeljebb 50 400 résztetraédert (245 889 szabadságfok) játszik vissza 33,9 s alatt, a Fichera-sarkon pedig az adaptív hálófinomítás a tanúsított relatív hibakorlátot 51,39 %-ról 21,38 %-ra csökkentette."
    },
    {
      "k": "p",
      "t": "A 12-es cikk a minimális tömegű rácsos tartókkal foglalkozik, ha az Euler-kihajlást is figyelembe vesszük. A kézenfekvő rövidítés, a képlékeny Michell-megoldás átskálázása, akár 39,7 %-kal nehezebb terveket ad a tanúsítottan megvalósítható terveknél. A globális optimalitást elágazó Positivstellensatz-fákkal tanúsítjuk, rugalmas rácsos tartókban pedig az optimum egy elfajult ágon fekszik, amely leválik a tervezési tér belsejéről."
    },
    {
      "k": "p",
      "t": "A 13-as cikk pontos racionális aritmetikával ellenőrzi tenszegritás-szerkezetek Connelly-féle szuperstabilitását, visszapattanási korlátokkal egy meglazuló kötélpárra. A 15-ös cikk azt kérdezi, mit tanúsíthatnak a rezgésmérések. Egy rugalmas–tökéletesen képlékeny nyírási épületmodellnél a sajátfrekvenciák teljes halmaza nem határozza meg a képlékeny tönkremeneteli terhet, a cikk pedig pontosan behatárolja ezt a többértelműséget. Az első és a legfelső szinten mért teljes modális adatok viszont skálázás erejéig minden merevségi és tömegarányt meghatároznak, a tömegekre vonatkozó előzetes feltevés nélkül. Az alapnál vagy a tetőn elhelyezett összefüggő érzékelősoroknak a műszerezett szintek számában kifejezett pontos küszöbértékeik vannak, ahol a merevségek rekonstrukciója lehetségesből lehetetlenné válik, ismert tömegek mellett: alapnál elhelyezett sornál a műszerezett szintek tömegei és a sor feletti teljes tömeg, tetőn elhelyezett sornál a műszerezett tetőszintek tömegei. Két mért rezgésalakkal és ismert tömegekkel a tönkremeneteli teher egy megadott feltétel mellett akkor is tanúsítható, ha a felső szintek merevségei nem nyerhetők vissza. Több esetet 55 jegyig vitt Krawczyk-féle intervallumbizonyítások döntenek el."
    },
    {
      "k": "p",
      "t": "A 02-es cikk azt kérdezi, mikor felcserélhető a dinamikus merev-képlékeny határátmenet az energiaminimalizálással egy csillapított nyírórúdban. α = 0,3873 közelében trikritikus pontot talál, valamint egy sugárzási rést, amely megtöri a felcserélhetőséget; ezt egy redukált stacionárius érintkezési modellre bizonyítja, a megfelelő kontinuum parciális differenciálegyenlet-eredmény pedig nyitott kérdés marad. A 18-as cikk, amely a kéttengelyű megfolyás és a födémtárcsa-csavarodás energetikai alsó korlátairól szól, korai munkaváltozat: még nem ment át belső vak auditunkon, eredményeit vázlatként kell olvasni."
    },
    {
      "k": "h",
      "t": "A két irány egy pillantásra"
    },
    {
      "k": "p",
      "t": "Az 1. irány tételeket mond ki és bizonyít, az alkalmazott analízis eszközeivel: nagy eltérések elmélete, minimax irányítás, Radon-mértékek dualitása, szimplektikus átviteli mátrixok és inverz spektrálelmélet. A kiválasztott, az egyes cikkek Lean-könyvtárában rögzített véges dimenziós állításokat (algebra, mátrixok, energiaegyenlőtlenségek és racionális tanúk) Lean 4-ben is bebizonyítjuk, így ezeknek minden lépését a számítógép ellenőrzi. A zárt alakban fel nem írható számokat irányított kerekítésű intervallumaritmetikával zárjuk közre, vagy pontos racionális aritmetikával számítjuk ki. A cikkek többsége a SIAM folyóiratainak (SIAP, SICON), a JMPS-nek, a CMAME-nek és a Structural and Multidisciplinary Optimization-nek készül."
    },
    {
      "k": "p",
      "t": "A 2. irány egy szerkezetből és egy, a mérnökök által használt szabályból indul ki. A modellek nemlineárisak: képlékeny csuklók, érintkezés, száraz súrlódás, billegés, nem asszociált folyás. A talajmozgások rögzítettek, nem szintetikusak: a 04-es és a 19-es cikk 21, 1999 és 2023 között bekövetkezett földrengés 149 felvételét használja, és mindkettőt az OpenSeesPy 3.8.0-val vetjük össze, a 10-es és a 11-es cikk pedig pontos racionális tanúsítványokra és összeomlási tanúkra támaszkodik. A vizsgált szabályokat pontról pontra megnevezzük (ASCE 7-22, Eurocode 8, SRSS, Kasai-féle DDC, ekvivalens linearizálás, Davis-féle redukció), és ha egy szabály csődöt mond, a cikk megmondja, hol és mennyivel. A cikkek többsége az Earthquake Engineering and Structural Dynamics (EESD), az International Journal of Solids and Structures, a Computers and Geotechnics és az Engineering Structures számára készül."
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
      "k": "table",
      "caption": "1. irány: alkalmazott matematika, optimális irányítás és formális verifikáció. Minden DOI feloldható a doi.org oldalon.",
      "head": [
        "Cikk",
        "Kérdés",
        "Célfolyóirat",
        "DOI"
      ],
      "rows": [
        ["01", "Mikor omlik össze egy gravitációs teherrel terhelt rugalmas-képlékeny oszcillátor gyenge véletlen gerjesztés alatt?", "JMPS / SIAP", "10.5281/zenodo.24876304"],
        ["02", "Felcserélhető-e a gerjesztési energia minimalizálása a merev-képlékeny határátmenettel egy csillapított nyírórúdban?", "IJSS / JMPS", "10.5281/zenodo.24876314"],
        ["08", "Tanúsíthatók-e a 3D végeselemek hibakorlátai pontosan, egy géppel ellenőrzött ellenőrzővel?", "CMAME", "10.5281/zenodo.24876344"],
        ["09", "Mit lehet bizonyítani az összeomlás valószínűségéről egy determinisztikus energiagát felett?", "Structural Safety", "10.5281/zenodo.24876348"],
        ["12", "Globálisan optimális-e egy Euler-kihajlást figyelembe vevő minimális tömegű rácsos tartó, és tanúsítható-e ez?", "SMO", "10.5281/zenodo.24876358"],
        ["13", "Szuperstabil-e egy tenszegritás-szerkezet, és mekkora lehet a visszapattanás, ha egy kötélpár meglazul?", "IJSS / JSV", "10.5281/zenodo.24876360"],
        ["14", "Hogyan hajlik ki egy véletlenszerű közökkel elhelyezett támaszokon fekvő szerkezeti elem?", "SIAP", "10.5281/zenodo.24876362"],
        ["15", "Mit tanúsíthat egy teljes rezgési spektrum a statikus teherbírásról?", "SIAP", "10.5281/zenodo.24876365"],
        ["16", "Mibe kerül egy lökethatárolt izolátornak, ha nem lát előre a földrengésbe?", "SICON", "10.5281/zenodo.24876369"],
        ["17", "Milyen messzire mozdulhat el egymástól két lineáris épület közös válaszspektrum mellett?", "SIAP", "10.5281/zenodo.24876375"]
      ]
    },
    {
      "k": "table",
      "caption": "2. irány: tartószerkezet-tervezés, földrengésmérnökség és geotechnika, valamint a v8.3.0-s kiadás teljes archívuma. Minden DOI feloldható a doi.org oldalon.",
      "head": [
        "Cikk",
        "Kérdés",
        "Célfolyóirat",
        "DOI"
      ],
      "rows": [
        ["03", "Reguláris-e a rugalmasból merevbe vezető merevségi határátmenet, ha a gerjesztés energiája korlátos?", "IJSS / JMPS", "10.5281/zenodo.24876316"],
        ["04", "Megállíthatja-e egy nyírási burkoló az összeomlás felső szintekre lokalizálódását acél nyomatékbíró keretekben?", "EESD / Engineering Structures", "10.5281/zenodo.24876324"],
        ["05", "Mikor becsüli rosszul az ekvivalens linearizálás a tönkremenetelhez szükséges szeizmikus energiát?", "EESD / Earthquake Spectra", "10.5281/zenodo.24876333"],
        ["06", "Mekkora az a legkisebb Arias-intenzitás, amely felborít egy billegő tömböt?", "EESD / PRSA", "10.5281/zenodo.24876337"],
        ["07", "Mekkora az a legkisebb Arias-intenzitás, amely egy súrlódásos ingás izolátort adott elmozdulásig mozdít ki?", "EESD / SIAP", "10.5281/zenodo.24876341"],
        ["10", "Miért csökken a száraz illesztésű falazat biztonságos alsó korlátja, ha a súrlódás nő, és hogyan javítható ez?", "IJSS / CMAME", "10.5281/zenodo.24876353"],
        ["11", "Mikor nem biztonságos a Davis-féle asszociált redukció talajra és kőzetre?", "Computers and Geotechnics", "10.5281/zenodo.24876355"],
        ["18", "Energetikai alsó korlátok kéttengelyű megfolyásra és födémtárcsa-csavarodásra (munkaváltozat)", "Engineering Structures", "10.5281/zenodo.24876377"],
        ["19", "Megbontja-e a megfolyás aszimmetriája a szomszédos épületek közötti távolságra vonatkozó szabályokat?", "EESD", "10.5281/zenodo.24876385"],
        ["Teljes archívum", "A hiánytalan nyilvános pillanatkép: kéziratok és források, Lean-könyvtárak és ellenőrző szkriptek", "—", "10.5281/zenodo.24876554"]
      ]
    },
    {
      "k": "h",
      "t": "Mi bizonyított és mi nem"
    },
    {
      "k": "ul",
      "items": [
        "A Lean-könyvtárak kiválasztott, rögzített véges dimenziós állításokat ellenőriznek: algebrát, mátrixokat, energiaegyenlőtlenségeket, intervallum- és racionális tanúkat, véges dimenziós mértékelméletet. Az analitikus és sztochasztikus részeket, például a 01-es cikk Freidlin–Wentzell-becsléseit, a 14-es cikk jelölt Poisson-folyamatait és a 16-os cikk gyenge-* kompaktságát, a kéziratokban kézzel bizonyítjuk, és ezt jelöljük is.",
        "A modellek szándékosan idealizáltak: oszcillátorok, nyírási láncok, archetípus-keretek, merev tömbök. A rájuk bizonyított korlát nem tervezési érték egy valódi épületre, és semmi sem helyettesíti itt a szabvány szerinti ellenőrzést.",
        "A 04-es cikk nemlineáris dinamikai megoldója a #2740-es pull requestben fejlesztett kutatási megoldó; a tervezőalkalmazás nem futtatja ezeket az analíziseket.",
        "A 18-as cikk munkaváltozat, a célfolyóiratok pedig célpontok."
      ]
    },
    {
      "k": "h",
      "t": "Hol olvasható, ellenőrizhető és futtatható"
    },
    {
      "k": "p",
      "t": "Minden cikknek saját Zenodo-rekordja van a kézirattal, ahol van, a melléklettel, egy artefaktum-archívummal és SHA-256 ellenőrzőösszegekkel. A teljes archívum a hiánytalan nyilvános pillanatkép: a kéziratok és forrásaik, a Lean-könyvtárak és az ellenőrző szkriptek. A Stabileo GitHub-tárolója a research/papers alatt a kiadás tükrét tartalmazza, a belső, nem nyilvános fájlok nélkül. A stabileo.com/research oldalon a 19 cikknek saját szakasza van, „A Stabileo saját kutatásai”, a Zenodo DOI-jaikkal és irány szerinti szűrővel. Ott „Javasolt” státusszal szerepelnek: hivatkozunk rájuk, de egyikük sem futtatható oldal még."
    },
    {
      "k": "p",
      "t": "A kéziratokat még nem tettük fel az arXivra vagy más preprintszerverre, ezért hogy igazolható legyen, mikor léteztek, a kiadást a Zenodón tettük közzé, a kriptográfiai hasítóértékeket pedig a Bitcoin blokkláncához kötöttük. A DOI-k listáját, a ZENODO_DOIS.json fájlt, valamint egy jegyzéket, amely mind az 1 244 közzétett fájlt SHA-256 hasítóértékkel rögzíti, OpenTimestamps-szel időbélyegeztük, négy független nyilvános naptárszerverhez beküldve. Mindkét bizonyítás mára megerősítést nyert a Bitcoinban, a 978935, 978939 és 978951 számú blokkban: bárki ellenőrizheti, hogy pontosan ezek a fájlok legkésőbb ezeknek a blokkoknak az idején már létezett."
    },
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/tree/main/research/papers", "label": "lambdaclass/stabileo/research/papers", "t": "A kiadás a Stabileo tárolójában, a Lean-könyvtárakkal és az ellenőrzőkkel:"},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/timestamps/README.md", "label": "Az időbélyegek ellenőrzése", "t": "Ellenőrizze maga az OpenTimestamps-bizonyításokat a Bitcoinnal szemben:"},
    {"k": "img", "base": "blog/research", "w": 1600, "h": 1000, "alt": "A Stabileo Research oldala, „Kutatás a tartószerkezet-tervezésben”, a „Kutatás, nem tervezőeszköz” megjegyzéssel és az első futtatható bejegyzéssel, a Lee-kerettel (1968), a megrajzolt egyensúlyi úttal.", "caption": "stabileo.com/research, ahol a 19 cikknek saját szakasza van."},
    {"k": "link", "slug": "research-tools-and-checking-our-tests", "t": "Hogyan ellenőrzi a Stabileo Research az általa futtatott cikkeket és a saját tesztjeit:"}
  ]
};

export default body;
