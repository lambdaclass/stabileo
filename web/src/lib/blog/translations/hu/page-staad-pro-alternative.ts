import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Ingyenes, nyílt forráskódú alternatíva a STAAD.Próhoz, a saját példáin ellenőrizve",
  "description": "Hét STAAD.Pro-példa a Stabileóban újraépítve és mindkét programban kiszámítva: hol egyeznek, hol nem és miért. Ingyenes, a böngészőben.",
  "eyebrow": "STAAD.Pro-alternatíva",
  "lead": "A Stabileo ingyenes, nyílt forráskódú (AGPL-3.0) szerkezetszámító szoftver, amely a böngészőben fut, telepítés, licenckulcs és fiók nélkül. Fogtuk a STAAD.Próhoz mellékelt példamodelleket, mindegyiket csomópontról csomópontra újraépítettük a Stabileóban, mindkét programban kiszámítottuk, és minden eredményt összevetettünk. A négy rúdszerkezeti modellben az összevetett 229 866 érték 99,6%-a 0,5%-on belül egyezik, és minden kivétel az okával együtt lent szerepel. A modelleket erről az oldalról megnyithatja, és maga is összevetheti őket.",
  "blocks": [
    {
      "k": "h",
      "t": "Hét STAAD.Pro-példa, mindkét programban kiszámítva"
    },
    {
      "k": "p",
      "t": "Minden példát egy szkript épített fel a STAAD bemeneti fájljából (.std): ugyanaz a geometria és számozás, a támaszok, a csuklók, az egyes rudak excentricitása és iránya, az anyagok, a megadott jellemzőikkel definiált keresztmetszetek, a teheresetek, a terhek és a kombinációk. A STAAD által maga generált terhek, például a földrengési erők vagy a gerendákra már szétosztott felületi terhek, úgy kerülnek be, ahogy a STAAD alkalmazta őket. Ezután minden modellt mindkét program kiszámított, és egy második szkript minden értéket összevetett: a támaszreakciókat, minden csomópont elmozdulását és elfordulását, valamint a hat igénybevételt minden rúd 13 pontjában, minden teheresetre és minden kombinációra."
    },
    {
      "k": "table",
      "caption": "A Stabileo és a STAAD.Pro összevetése a STAAD.Pro példáin, mérve 2026. december 3-án. Tűrés: erőkre 0,5%, elmozdulásokra 1%, 0,01 kN, 0,05 kN·m, 0,01 mm és 10⁻⁷ rad alsó határral.",
      "head": [
        "STAAD.Pro-példa",
        "A Stabileóban",
        "Összevetett értékek",
        "Tűrésen belül",
        "A többi"
      ],
      "rows": [
        [
          "Analysis of a Frame Under Seismic Loads",
          "06-os validáció: síkbeli acélkeret, 5 szint",
          "2 076",
          "2 076",
          "Nincs"
        ],
        [
          "Steel Framed Warehouse Example",
          "02-es validáció: könnyű csarnok tetőrácsokkal",
          "28 962",
          "28 962",
          "Nincs"
        ],
        [
          "Area Loads Example",
          "07-es validáció: négyszintes vasbeton keret födémterhekkel",
          "18 648",
          "18 345",
          "284 ismert okkal, szinte mind mezőn belüli nyíróerő, ahol a két program másként osztja szét a födémterhet, a nyomatékok pedig mind a 13 pontban egyeznek; 19 csomóponti elfordulás, amely 0,7 mikroradiánnál kevesebbel tér el"
        ],
        [
          "Cabled stayed Tower Example",
          "05-ös validáció: kikötött rácsos torony",
          "180 180",
          "179 604",
          "576 nyíróerő a csak húzásra dolgozó kikötésekben: a STAAD az önsúlyukból adódó nyíróerőt adja meg, a Stabileo ezt a súlyt a csomópontokra viszi"
        ],
        [
          "Cloud Sample 4",
          "04-es validáció: darupályás acélcsarnok, 2 482 rúd",
          "—",
          "—",
          "Még nincs összevetve: lásd lent"
        ],
        [
          "Concrete Building Example és Storehouse with Walls Example",
          "01-es és 03-as validáció: héjként modellezett födémek és falak",
          "—",
          "—",
          "Nincs összevetve: a Stabileo egyelőre visszatartja ezeknek a hálóknak az eredményeit (ismert hiba: #798)"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Nyissa meg őket a Stabileo PRO-ban"
    },
    {
      "k": "p",
      "t": "Ezek a STAAD.Próhoz mellékelt alappéldák, egy az egyben modellezve. Minden hivatkozás új lapon megnyitja a modellt a Stabileo PRO-ban, és kiszámítja. Ha ugyanazt a fájlt megnyitja a STAAD.Próban, bármelyik csomópontot vagy rudat egymás mellett összevetheti: a számozás ugyanaz, Y helyett Z mutat felfelé, és SI-mértékegységek szerepelnek."
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-06",
      "label": "A 06-os validáció megnyitása a Stabileo PRO-ban",
      "t": "Analysis of a Frame Under Seismic Loads, kétmezős, ötszintes keret a STAAD által generált földrengési erőkkel:"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-02",
      "label": "A 02-es validáció megnyitása a Stabileo PRO-ban",
      "t": "Steel Framed Warehouse Example, három keret tetőrácsokkal, szelemenekkel és merevítésekkel:"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-07",
      "label": "A 07-es validáció megnyitása a Stabileo PRO-ban",
      "t": "Area Loads Example, szabálytalan szintekkel, merev födémtárcsákkal és födémterhekkel épült vasbeton épület:"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-05",
      "label": "A 05-ös validáció megnyitása a Stabileo PRO-ban",
      "t": "Cabled stayed Tower Example, 57,6 m-es torony tizennyolc, csak húzásra dolgozó kikötéssel:"
    },
    {
      "k": "h",
      "t": "Ahol az eredmények még eltérnek"
    },
    {
      "k": "ul",
      "items": [
        "Héjként hálózott födémek és falak: az ezeket használó két példa nincs a táblázatban. A Stabileo visszatartja a torzult négyszöghálók eredményeit, mert ezek a saját síkjukban hajlításra túl merevek lehetnek (ismert hiba: #798), és ezek a hálók ezt kiváltják.",
        "Másodrendű számítás: a legnagyobb példában, a darupályás csarnokban, a STAAD pontosan két P-Delta-iterációt végez, akár konvergált, akár nem, a Stabileo pedig a konvergenciáig iterál. A kombinációk többségében a Stabileo nem talál másodrendű egyensúlyt, és ezt jelzi igénybevételek helyett. Ezt a modellt még vizsgáljuk, ezért itt nincs összevetve.",
        "Szabvány szerinti méretezés: a példák a STAAD acél- és vasbeton-méretezését is lefuttatják. Ezt a részt nem reprodukáltuk; az összevetés a számításra terjed ki.",
        "STAAD-fájlok: a Stabileo még nem tud .std fájlokat megnyitni. Ezeket a példákat egy alkalmazáson kívüli szkript fordította át."
      ]
    },
    {
      "k": "h",
      "t": "Modellezőeszközök és eredménykimenet"
    },
    {
      "k": "p",
      "t": "A példák azokat az eszközöket használják, amelyekhez egy STAAD-felhasználó naponta nyúl, és az általuk használt eszközök megvannak a Stabileo PRO-ban. A kivétel az első példa kínai GB 50011 szabvány szerint generált földrengési ereje, amely itt alkalmazott teherként kerül be."
    },
    {
      "k": "ul",
      "items": [
        "Geometria: ismétlés egy vektor mentén vagy egy tengely körül, a másolatok közötti összekötő rudakkal; tükrözés; forgatás; rudak bontása a kereszteződésekben; egy egyenesbe eső rudak összevonása; újraszámozás hely szerint; nyílások kitöltése lemezekkel.",
        "Rudak: csuklók és félmerev végek, globális vagy helyi tengelyekben megadott végexcentricitások, a keresztmetszet elforgatási szöge, megadott jellemzőikkel definiált keresztmetszetek, valamint csak húzásra, csak nyomásra dolgozó vagy inaktív rudak.",
        "Modell: elnevezett csoportok, szintenkénti merev födémtárcsák, rugalmas támaszok, a gerendákra hatásterület szerint szétosztott felületi terhek és teheresetenkénti önsúly saját tényezővel és iránnyal.",
        "Számítás: teherkombinációk, kombinációnkénti P-Delta, kihajlás, modális és válaszspektrum-analízis.",
        "Eredmények: Excel projektmunkafüzet támaszreakciókkal, elmozdulásokkal, rúdvégi és rúd menti igénybevételekkel, lehajlásokkal, burkolókkal, szélsőértékekkel és egyensúlyi ellenőrzéssel minden teheresetre és kombinációra (ezeket a táblákat olvasta ez az összevetés), valamint egy statikai számítás."
      ]
    },
    {
      "k": "h",
      "t": "Mikor még nem"
    },
    {
      "k": "ul",
      "items": [
        "Ha egy bevált kereskedelmi program szabványválasztékára és évtizedes múltjára van szüksége: a szabvány szerinti méretezés a Stabileóban még fejlesztés alatt áll.",
        "Ha a cége megköveteli, hogy a szoftvert jogosultsággal rendelkező mérnök függetlenül átvizsgálja: ilyen átvizsgálás még nem történt."
      ]
    },
    {
      "k": "note",
      "t": "A STAAD.Pro a Bentley Systems védjegye. A Stabileo nem áll kapcsolatban a Bentleyvel, és a Bentley nem támogatja. A példákat azért nevezzük meg, hogy megtalálhatók legyenek; az oldalon szereplő modelleket mi készítettük."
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
      "q": "Meg tudja nyitni a Stabileo a STAAD.Pro fájljait?",
      "a": "Még nem. Az oldalon szereplő példákat egy alkalmazáson kívüli szkript fordította át a STAAD bemeneti fájljaiból. A Stabileo DXF- és IFC-rajzokat, saját fájljait és egy Excel-sablont nyit meg."
    },
    {
      "q": "Ugyanazt az eredményt adja a Stabileo és a STAAD.Pro?",
      "a": "Az általunk összevetett rúdszerkezeti példákban 229 866 érték 99,6%-a erőkre 0,5%-on, elmozdulásokra 1%-on belül egyezik, a többi pedig szinte mind abban tér el, hogyan adják meg a rúdon lévő terhet. A héjhálók és a másodrendű számítás még eltér; az oldal elmagyarázza, miért."
    },
    {
      "q": "Tényleg ingyenes a Stabileo?",
      "a": "Az alapprogram, amely a böngészőben végzi a szerkezetszámítást, nyílt forráskódú és mindenki számára ingyenes. Néhány speciális modul fizetős; az egyetemek ezeket a modulokat ingyen kapják. A Stabileo AI-t és a nagy felhőalapú számítási kapacitást mindenki fizeti, az egyetemek is, a költségeket fedező áron."
    },
    {
      "q": "Fut Macen vagy Linuxon?",
      "a": "Igen. Bármely modern böngészőben, bármely operációs rendszeren fut."
    }
  ]
};

export default body;
