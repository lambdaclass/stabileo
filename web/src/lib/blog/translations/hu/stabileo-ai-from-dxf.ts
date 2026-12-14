import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Stabileo AI: az építészeti tervtől a tartószerkezeti modellig",
  "excerpt": "Előzetes a 2027 elején érkező MI-asszisztensről: megadja neki az építészeti tervet DXF-ben, az javaslatot tesz a vasbeton szerkezetre, Ön pedig ugyanabban a programban átnézi, módosítja és kiszámítja.",
  "blocks": [
    {
      "k": "p",
      "t": "Egy vasbeton épület modellezése szinte mindig ugyanúgy kezdődik: betölteni az építészeti tervet, eldönteni, hová kerülnek az oszlopok, gerendákkal összekötni őket, lezárni a födémeket, elhelyezni a lépcsőt és a liftet, és csak ezután számolni. Ez a leghosszabb lépés, és ebben van a legkevesebb statikai döntés, ezt kérjük a Stabileo AI-tól."
    },
    {
      "k": "video",
      "src": "blog/ai-dxf-building",
      "w": 1040,
      "h": 782,
      "alt": "Képernyőfelvétel a Stabileo PRO-ról: bekapcsolják a Stabileo AI-t, betöltik egy lakóépület DXF-tervét, az MI javaslatot tesz a vasbeton szerkezetre a terven, a javaslatot alkalmazzák, szintenként metszetnézetben ellenőrzik és kiszámítják, a födémnyomatékok színesen jelennek meg.",
      "caption": "A teljes folyamat egy földszint plusz háromemeletes lakóépületen. Az MI válasza előre elkészített; minden más maga az alkalmazás."
    },
    {
      "k": "h",
      "t": "Hogyan működik"
    },
    {
      "k": "ol",
      "items": [
        "Megnyitja a Stabileo PRO-t, és bekapcsolja a Stabileo AI-t.",
        "Betölti az építészeti tervet DXF-ben. Ez sablonként kerül a modell alá, méterben beolvasva.",
        "Az MI beolvassa a tervet, és javaslatot tesz a szerkezetre: oszlopháló, oszloptól oszlopig futó gerendák, mezőnként egy födém, a lépcső és a lift.",
        "A javaslatot a terven nézi át. Használja úgy, ahogy van, vagy módosítja a megszokott eszközökkel.",
        "Kiszámítja. Az eredmények ugyanabból a számítómagból jönnek, amelyet a Stabileo többi része használ."
      ]
    },
    {
      "k": "p",
      "t": "A modell mellett az MI elmagyarázza, hogyan értelmezte a tervet. A videóban például a terven nincs lift: az MI elhelyez egyet a közös folyosó mellett, ezt a válaszában jelzi, és javasolja az áthelyezését, ha az építész más helyet tervez."
    },
    {
      "k": "table",
      "caption": "Amit az MI a videóban szereplő lakóépületre javasol.",
      "head": [
        "Elem",
        "Darab"
      ],
      "rows": [
        [
          "Oszlopok",
          "40"
        ],
        [
          "Gerendák",
          "96"
        ],
        [
          "Födémmezők",
          "142"
        ],
        [
          "Falazott falak",
          "16"
        ],
        [
          "Lépcsők",
          "3"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Az MI javasol, a megoldó dönt"
    },
    {
      "k": "p",
      "t": "Az MI csak a modellt építi fel: nem számít igénybevételeket és nem ellenőriz keresztmetszeteket. Amit javasol, az közönséges oszlopokként, gerendákként és födémekként marad a modellben, egyenként ellenőrizhetően, a számítást pedig ugyanaz a számítómag végzi, mint mindig, amelyet publikált megoldásokkal és több ezer automatikus teszttel vetünk össze. A döntés és az aláírás továbbra is a mérnöké."
    },
    {
      "k": "h",
      "t": "Hol tart ma"
    },
    {
      "k": "p",
      "t": "A Stabileo AI fejlesztés alatt áll, és 2027 elején érkezik fizetős szolgáltatásként; a számítás ingyenes marad. Különböző épületek valós tervein teszteljük: lakóépületeken, irodákon, családi házakon és egy templomon."
    },
    {
      "k": "p",
      "t": "A videóban az MI válaszát előre elkészítettük ugyanarra a tervre, mert a funkció még nem jelent meg. Minden más maga az alkalmazás: a DXF betöltése, a sablon, a vázlat a terven, a födémek hálózása és a számítás."
    },
    {
      "k": "p",
      "t": "A DXF mellett azt is teszteljük, hogy alaprajzi képekből és egy beszélgetésből építse fel a szerkezetet. Ha a megjelenés előtt kipróbálná, írjon nekünk."
    },
    {
      "k": "link",
      "slug": "jaie-2026-talk",
      "t": "A mögötte álló gondolat, ahogy az argentin tartószerkezeti konferencián bemutattuk:"
    },
    {
      "k": "link",
      "slug": "the-determinism-boundary",
      "t": "Miért ne számoljon egy MI-ágens, egy kidolgozott példával:"
    }
  ]
};

export default body;
