import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Ingyenes, nyílt forráskódú alternatíva a STAAD.Próhoz, a saját példáin ellenőrizve",
  "description": "Négy STAAD.Pro-példa a Stabileóban újraépítve és mindkét programban kiszámítva, értékről értékre: mi egyezik, és honnan ered minden eltérés. Ingyenes.",
  "eyebrow": "STAAD.Pro-alternatíva",
  "lead": "A Stabileo ingyenes, nyílt forráskódú (AGPL-3.0) szerkezetszámító szoftver, amely a böngészőben fut, telepítés, licenckulcs és fiók nélkül. A STAAD.Próhoz mellékelt példák közül négyet csomópontról csomópontra újraépítettünk a Stabileóban, mindkét programban kiszámítottuk, és 229 866 értéket vetettünk össze. A támaszreakciók, a csomópontok eltolódásai, a normálerők, a nyomatékok és a csavarónyomatékok minden pontban egyeznek. A megmaradt kevés eltérés nyíróerőkben és elfordulásokban van, és lent megmutatjuk, honnan ered mindegyik: a mezőn belüli nyíróerőnél a Stabileo értéke a pontos. A modelleket erről az oldalról megnyithatja, és maga is összevetheti őket.",
  "blocks": [
    {
      "k": "h",
      "t": "Négy STAAD.Pro-példa, mindkét programban kiszámítva"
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
          "277 mezőn belüli nyíróerő, ahol a Stabileo értéke a pontos, a STAAD-é pedig legfeljebb 1,8%-kal eltér; 26 csomóponti elfordulás, amely 0,7 mikroradiánnál kevesebbel tér el"
        ],
        [
          "Cabled stayed Tower Example",
          "05-ös validáció: kikötött rácsos torony",
          "180 180",
          "179 604",
          "576 nyíróerő a csak húzásra dolgozó kikötésekben, ahol a STAAD nyíróerőt ad meg a hozzá tartozó nyomaték nélkül"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Az eltérések egyenként"
    },
    {
      "k": "ul",
      "items": [
        "Mezőn belüli nyíróerő (Area Loads Example): ha minden gerenda terhét kézzel integráljuk, a Stabileo nyíróereje mind a 277 pontban egyezik a pontos értékkel, a STAAD-é 0,5–1,8%-kal eltér. A 72-es gerendán például a kezdőcsomóponttól 5,96 m-re a pontos nyíróerő −16,33 kN, a Stabileo −16,33 kN-t, a STAAD −16,68 kN-t ad. A két program nyomatékai minden pontban egyeznek.",
        "Csomóponti elfordulások (Area Loads Example): 0,7 mikroradiánnál kevesebbel térnek el. A példa gerendáit nyírási alakváltozással számítjuk, és a Stabileo ezt a mezőterhek befogási erőiben is figyelembe veszi. Egy ugyanilyen terhű próbagerendán a Stabileo hat jegyre egyezik a pontos megoldással.",
        "Nyíróerő a kikötésekben (Cabled stayed Tower Example): a kikötések csak húzásra dolgoznak. Ha szél éri a kikötést, a STAAD a rúd mentén változó nyíróerőt, de nulla nyomatékot ad meg, holott egy ilyen nyíróerővel mindig nyomaték is jár. A Stabileo rácsrúdként, csak normálerővel kezeli őket, és ez a normálerő minden pontban egyezik a STAAD-éval."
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
      "t": "Mire terjed ki az összevetés"
    },
    {
      "k": "ul",
      "items": [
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
      "a": "Az általunk összevetett négy példában a támaszreakciók, a csomópontok eltolódásai, a normálerők, a nyomatékok és a csavarónyomatékok minden pontban egyeznek, erőkre 0,5%-on, elmozdulásokra 1%-on belül. A megmaradt eltérések néhány nyíróerőben és elfordulásban vannak, és az oldal elmagyarázza, honnan ered mindegyik."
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
