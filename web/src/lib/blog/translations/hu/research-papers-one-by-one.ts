import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "A Stabileo 19 kutatási cikke, egyenként elmagyarázva",
  "excerpt": "19 cikket publikáltunk szerkezetmechanikáról: több mint 500 oldalt, amelyet Lean 4 bizonyításokkal, 149 rögzített földrengéssel és egy esetben a Stabileo számítómagjával ellenőriztünk. Itt mindegyik néhány szóban szerepel, a teljes cikk linkjével.",
  "blocks": [
    {
      "k": "p",
      "t": "December 5-én publikáltuk azt a 19 cikket, amelyen Federico Carrone, Bautista Chesta és Diego Kingston dolgozott, a Buenos Aires-i Egyetem Mérnöki Karáról és a Stabileótól. Nyílt hozzáférésűek CC BY 4.0 licenccel, és mindegyiknek saját Zenodo-rekordja van a PDF-fel, a kóddal és az újraszámításhoz szükséges adatokkal. Ebben a bejegyzésben egyenként, néhány szóban mutatjuk be őket, hogy mindenki megtalálja azt, amelyik érdekli."
    },
    {
      "k": "img",
      "base": "blog/research-papers-one-by-one",
      "w": 1600,
      "h": 720,
      "alt": "Tizenkilenc kártya 01-től 19-ig számozva, két sorban, mindegyiken a cikke fő ábrájával; a 04-es kártya pirossal ki van emelve.",
      "caption": "A 19 cikk, mindegyik a fő ábrájával. A 04-es az, amelyik a Stabileo megoldóján futott."
    },
    {
      "k": "h",
      "t": "Mekkorák"
    },
    {
      "k": "p",
      "t": "A 19 cikk együtt 441 oldal kéziratot és 79 oldal mellékletet tesz ki. A leghosszabb, a keretek véletlenszerű rázás alatti összeomlásáról, 88 oldal; a legrövidebbek 6 oldalasak. Mindegyik a szerkezettervezés egy konkrét kérdéséből indul, és olyan válaszig viszi, amely bizonyítható és újra lefuttatható."
    },
    {
      "k": "h",
      "t": "Hogyan ellenőriztük őket"
    },
    {
      "k": "p",
      "t": "Matematikai ellenőrzés. A 19-ből 15-nek saját Lean 4 könyvtára van. A Lean olyan nyelv, amelyben a számítógép a bizonyítás minden lépését ellenőrzi. Összesen 18 könyvtár van, több mint 62 000 sorral, és egyik sem hagy bizonyítatlan lépést (nulla sorry). Amit nem formalizáltunk, azt a kézirat kézzel bizonyítja, és minden cikk megmondja, melyik rész melyik."
    },
    {
      "k": "p",
      "t": "Numerikus ellenőrzés. Az eredményeket független szkriptekkel újraszámoljuk, több esetben 80 jegyig vitt intervallum-aritmetikával. A földrengéses vizsgálatok többsége 21 földrengés 149 rögzített talajmozgását használja 1999 és 2023 között. A 04-es és a 19-es cikket emellett az OpenSees-szel is összevetjük, amely független, a kutatásban széles körben használt földrengésszámító program."
    },
    {
      "k": "p",
      "t": "A Stabileo számítómagjával. A 04-es cikk 99 028 nemlineáris dinamikai számítást futtatott a Stabileo megoldóján. Ez a megoldó 48 ellenőrző esetből 47-ben egyezett az OpenSees-szel, az egyetlen eltérésről pedig kiderült, hogy magának az OpenSees-nek a hibája, amelyet jeleztünk. A megoldó ma már a Stabileo számítómagjának része."
    },
    {
      "k": "table",
      "caption": "A 19 cikk számokban.",
      "head": [
        "Tétel",
        "Darab"
      ],
      "rows": [
        [
          "Cikkek",
          "19"
        ],
        [
          "Kéziratoldalak",
          "441"
        ],
        [
          "Mellékletoldalak",
          "79"
        ],
        [
          "Lean 4 könyvtárak",
          "18"
        ],
        [
          "Rögzített talajmozgások",
          "149"
        ],
        [
          "Földrengések, amelyekből származnak",
          "21"
        ],
        [
          "Nemlineáris számítások a Stabileo megoldóján (04-es cikk)",
          "99 028"
        ]
      ]
    },
    {
      "k": "note",
      "t": "Ezek preprintek: még nem mentek át folyóirat szakmai lektorálásán. Minden cikk megnevezi, melyik folyóiratnak szánjuk."
    },
    {
      "k": "h",
      "t": "A 19 cikk egyenként"
    },
    {
      "k": "p",
      "t": "Mindegyik néhány szóban. A link a stabileo.com-on lévő oldalára visz, a teljes magyarázattal, a fő ábrával és a cikk PDF-jével; 14-nek ezenkívül szimulátora is van, amellyel az eredmény a böngészőben kipróbálható."
    },
    {
      "k": "h",
      "t": "Földrengés és a keretek összeomlása"
    },
    {
      "k": "research",
      "paper": "01",
      "label": "Az első folyás indítja az összeomlás óráját",
      "t": "A nagy gravitációs terhet hordó keretnek kisebb a tartaléka, mint amit a duktilitásnak tulajdonítunk: gyenge, hosszú rázás alatt az összeomlás ugyanazon az időskálán jön, mint az első folyás."
    },
    {
      "k": "research",
      "paper": "03",
      "label": "A tökéletesen merev alap nem biztonságos egyszerűsítés rázás alatt",
      "t": "Ha a keret alapját tökéletesen merevnek tekintjük, az nem mindig van a biztonság oldalán: megváltoztatja az összeomláshoz szükséges energiát, és akár meg is fordíthatja a várt mechanizmust."
    },
    {
      "k": "research",
      "paper": "04",
      "label": "Hogyan ne omoljanak össze felül az acélkeretek",
      "t": "Az ASCE 7-22 erőeloszlásával tervezett acél nyomatékbíró keretek hajlamosak a felső szinteken összeomlani. A nyíróerő zárt alakú burkológörbével való átosztásával a felső felében bekövetkező összeomlások aránya 73,2%-ról 3,4%-ra csökken, 1,3%-kal kevesebb acéllal."
    },
    {
      "k": "research",
      "paper": "05",
      "label": "Mikor és milyen irányban téved az egyenértékű linearizálás a földrengés energiájában",
      "t": "Ha egy nemlineáris csillapítót a szokásos módon egyenértékű lineárissal helyettesítünk, az egy pontos szorzóval téved: súrlódásnál a biztonság oldalán, szuperlineáris csillapítóknál a nem biztonságos oldalon."
    },
    {
      "k": "research",
      "paper": "09",
      "label": "Bizonyítható felső korlát az összeomlás kockázatára az energiagát fölött",
      "t": "Egy bizonyos földrengésenergia alatt a szerkezet nem omolhat össze. E fölött a cikk korlátozza az összeomlás kockázatát, és megmutatja, hogy a szokásos sérülékenységi görbék rossz helyre teszik."
    },
    {
      "k": "h",
      "t": "Szomszédos épületek és csavarás"
    },
    {
      "k": "research",
      "paper": "17",
      "label": "Mennyire távolodhat el két épület ugyanazon tervezési spektrum alatt",
      "t": "Pontosan kiszámítja, mennyire távolodhat el egymástól két, ugyanazon talajon rázott szomszédos épület, és hol nem elég az ASCE 7-22 és az Eurocode 8 SRSS-szabálya a dilatációs hézagra."
    },
    {
      "k": "research",
      "paper": "19",
      "label": "Miért ütközhetnek egymásnak az azonos periódusú épületek is",
      "t": "Két egyforma, egymás melletti épület együtt mozog. De ha az egyik folyik, a másik nem, a vizsgált esetben a távolságuk 149 rögzített földrengés több mint felében meghaladja az SRSS-szabályt."
    },
    {
      "k": "research",
      "paper": "18",
      "label": "Kétirányú rázás és alaprajzi csavarás: korai munkavázlat",
      "t": "Korlátozza azt a földrengésenergiát, amely összeomlásba viszi a két irányban egyszerre folyó vagy alaprajzban elforduló épületeket. Korai vázlat, amely még nem ment át belső ellenőrzésünkön."
    },
    {
      "k": "h",
      "t": "Szeizmikus szigetelés és billegő tömbök"
    },
    {
      "k": "research",
      "paper": "06",
      "label": "Amikor az ide-oda billegés legyőzi az egyetlen lökést",
      "t": "Azt a talajmozgást keresi, amely a legkisebb energiával dönti fel az alapján billegő tömböt. Ha minden ütközés legalább a felét elveszi a sebességének, egyetlen lökés elég; ha nem, az ismétlődő billegés sokkal kevesebbel is feldönti."
    },
    {
      "k": "research",
      "paper": "07",
      "label": "A kétszeres szorzó, amelyet az egyenértékű csillapítás nem lát",
      "t": "A súrlódó ingás szigetelőnél a szokásos, egyenértékű csillapítással végzett becslés nagyjából a felét adja annak a földrengésenergiának, amely valóban szükséges a határelmozdulásig."
    },
    {
      "k": "research",
      "paper": "16",
      "label": "Mibe kerül egy szigetelőnek, ha későn látja a földrengést",
      "t": "Az aktív szeizmikus szigetelő, amely nem látja előre a földrengést, sokkal erősebben kénytelen fékezni, és bármilyen rövid késéssel megjelenik egy hézagszélesség, amely alatt a falnak ütközés elkerülhetetlen."
    },
    {
      "k": "h",
      "t": "Képlékenység, súrlódás és talajok"
    },
    {
      "k": "research",
      "paper": "02",
      "label": "Számít-e, hogy egy rudat a legrosszabb rázás keresése előtt vagy után teszünk merevvé?",
      "t": "Azt kérdezi, számít-e, hogy egy rudat a legkárosabb rázás keresése előtt vagy után tekintünk merev-képlékenynek. Bizonyítja, mikor egyezik a kettő, és talál egy mechanizmust, amely szétválasztja őket."
    },
    {
      "k": "research",
      "paper": "10",
      "label": "Amikor több súrlódás lecsökkent egy biztonságos korlátot",
      "t": "Száraz kőpilléreknél egy szokásos módszer olyan biztonságos teherbírást ad, amely a súrlódás növekedésével csökken, ami fizikailag lehetetlen. A cikk megtalálja az okát, és pontos tanúsítványokkal javítja."
    },
    {
      "k": "research",
      "paper": "11",
      "label": "Amikor egy megbízható talajmechanikai rövidítés veszélyessé válik",
      "t": "A Davis-féle (1968) csökkentést, amelyet széles körben használnak talajok és kőzetek ellenőrzésére, a biztonság oldalán lévőnek tartják. Egy kéttömbös rézsűn 16,24%-kal túlbecsülheti a teherbírást."
    },
    {
      "k": "h",
      "t": "Végeselemek, rácsos tartók és kábelek"
    },
    {
      "k": "research",
      "paper": "08",
      "label": "Végeselemes hibakorlát, amely nem kéri, hogy megbízz a megoldóban",
      "t": "Garantálja egy 3D végeselemes modell hibakorlátját anélkül, hogy meg kellene bízni az azt megoldó programban: egy Leanben bizonyított ellenőrző elfogadja vagy elveti az eredményt."
    },
    {
      "k": "research",
      "paper": "12",
      "label": "A legkönnyebb rácsos tartó, ha a rudak kihajolhatnak, tanúsítvánnyal",
      "t": "Ha a rudak kihajolhatnak, a klasszikus Michell-elrendezés már nem a legkönnyebb rácsos tartó. A cikk megtalálja az optimumot, és egy Leanben bizonyított ellenőrzővel tanúsítja."
    },
    {
      "k": "research",
      "paper": "13",
      "label": "Pontosan bizonyítani, hogy egy tensegrity stabil, és korlátozni a kábelek visszacsapódását",
      "t": "A tensegrity-szerkezet csak a kábelek előfeszítése miatt marad merev, és egy kerekítési hiba stabilnak nyilváníthatja akkor is, ha nem az. A cikk ezt pontos aritmetikával ellenőrzi, és korlátozza a visszacsapódást, amikor egy kábel meglazul."
    },
    {
      "k": "h",
      "t": "Kihajlás és monitorozás"
    },
    {
      "k": "research",
      "paper": "14",
      "label": "Hol hajlik ki egy szórtan megtámasztott gerenda",
      "t": "Egy véletlenszerű hézagokkal megtámasztott hosszú gerenda a leghosszabb hézagnál hajlik ki, miután minden hézagot a szomszédai merevségével korrigáltunk. Ha csak a nyers leghosszabb hézagot nézzük, rossz helyre juthatunk."
    },
    {
      "k": "research",
      "paper": "15",
      "label": "Mit bizonyíthatnak a rezgésvizsgálatok egy épület teherbírásáról",
      "t": "Egy épület összes sajátfrekvenciájának mérése nem elég ahhoz, hogy tudjuk, mekkora terhet bír az összeomlásig. A cikk bizonyítja, mely rezgésmérések tanúsítják ezt, hány érzékelő kell, és hová."
    },
    {
      "k": "h",
      "t": "Hol található minden"
    },
    {
      "k": "p",
      "t": "A Stabileo kutatási oldalán mind a 19 egy helyen van, a DOI-jukkal és kutatási irány szerinti szűrővel. A teljes archívum, a Lean könyvtárakkal és az ellenőrző szkriptekkel, a Zenodón és a Stabileo tárolójában érhető el. Néhány eredmény új ellenőrzésként a programba is bekerül a tervezők számára."
    },
    {
      "k": "research",
      "label": "A Stabileo saját kutatásai",
      "t": "A 19 cikk a kutatási oldalon:"
    },
    {
      "k": "link",
      "slug": "nineteen-papers-verified-structural-engineering",
      "t": "Az eredmények részletesen, a cikkek ábráival:"
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/tree/main/research/papers",
      "label": "lambdaclass/stabileo/research/papers",
      "t": "A források, a Lean-bizonyítások és az ellenőrzők:"
    },
    {
      "k": "link",
      "slug": "research-tools-and-checking-our-tests",
      "t": "Hogyan számoljuk újra a publikált cikkeket a kutatási oldalon:"
    }
  ]
};

export default body;
