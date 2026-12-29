import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  title: "Stabileo az MI-asszisztensében",
  metaTitle: "Stabileo MCP: szerkezetszámítás a Claude, a Codex és a Cursor programban",
  description: "Kérjen a Claude-tól, a Codextől vagy a Cursortól keretet, lemezt vagy csarnokot. A Stabileo nyílt motorja az Ön gépén számol, és kirajzolja az ábrákat.",
  eyebrow: "Stabileo MCP · béta",
  lead: "Írja le a szerkezetet úgy, ahogy egy kollégának mondaná el. Az asszisztens felépíti a modellt, a Stabileo motorja az Ön számítógépén kiszámítja, az ábrák pedig megjelennek a beszélgetésben. Egy hivatkozás ugyanezt a modellt megnyitja a Stabileóban, ahol tovább dolgozhat rajta.",
  action: {
    label: "Telepítés",
    to: "install",
  },
  blocks: [
    {
      k: "h",
      t: "Így kérdezze",
    },
    {
      k: "p",
      t: "Négy mindennapi kérdés, a Stabileo által adott értékekkel. Amit a kérés nem mond meg, például az acélminőséget vagy a merevítéseket, azt az asszisztens dönti el, és közli Önnel. Az Ön értékei kissé eltérhetnek.",
    },
    {
      k: "ask",
      t: "Acélcsarnok, 20 m széles, 30 m hosszú és 7 m magas: HEB 240 oszlopok, IPE 200 övrudak és UPN 140 szelemenek. A tetőn 0,3 kN/m² állandó és 0,5 kN/m² hasznos teher. Kombináld: 1,2D + 1,6L, és mutasd meg a normálerőket.",
      answer: "Egy 353 rudas modell rácsos tartókkal, oszlopokkal, szelemenekkel és merevítésekkel, kiszámítva és a beszélgetésben kirajzolva.",
      figures: [
        ["20,7 t", "acél"],
        ["−279,7 kN", "a legnagyobb normálerő, egy felső övben"],
        ["51,7 mm", "a legnagyobb függőleges elmozdulás 1,2D + 1,6L esetén"],
      ],
      shot: {
        base: "mcp-shed",
        w: 1600,
        h: 1371,
        alt: "A csarnok normálerőábrája a Stabileo által a beszélgetésben megnyitott nézetben",
      },
    },
    {
      k: "ask",
      t: "Keret, 6 m széles és 4 m magas, befogott HEB 200 oszlopokkal és IPE 300 gerendával, a gerendán 15 kN/m állandó teher, fent 10 kN szél. Az 1,2D + 1,6W kombinációra egy másik program 58,5 kN és 52 kN függőleges reakciót ad, a jobb oldali oszloptalpnál pedig 36,3 kN·m nyomatékot. Egyetértesz?",
      answer: "Minden érték külön ítéletet kap, a hozzá használt tűréssel együtt.",
      figures: [
        ["58,5 kN", "egyezik: a Stabileo 58,55 kN értéket ad"],
        ["36,3 kN·m", "azonos nagyság, ellentétes előjel: ellenőrizni kell az előjelszabályt"],
        ["52 kN", "eltér: a Stabileo 49,4 kN értéket ad"],
      ],
      shot: {
        base: "mcp-opinion",
        w: 1600,
        h: 1371,
        alt: "A keret nyomatéki ábrája 1,2D + 1,6W esetén a Stabileo által a beszélgetésben megnyitott nézetben",
      },
    },
    {
      k: "ask",
      t: "Egy 24 m-es párhuzamos övű rácsos tartó HEB 100 övrudakkal, amely az önsúlyán felül 4 kN/m terhet visel, övenként a felét. Hasonlíts össze 1,2 és 2,8 m közötti magasságokat. Melyik a legkisebb, amelynél a lehajlás L/500 alatt marad?",
      answer: "Kiszámítja az öt változatot, összeveti a lehajlásukat és az acéltömegüket, és a válasza 1,6 m: a határérték 48 mm.",
      figures: [
        ["1,2 m", "60,0 mm · 1,39 t"],
        ["1,6 m", "36,1 mm · 1,46 t"],
        ["2,0 m", "25,3 mm · 1,53 t"],
        ["2,4 m", "19,7 mm · 1,60 t"],
        ["2,8 m", "16,6 mm · 1,68 t"],
      ],
    },
    {
      k: "ask",
      t: "Egy 6 × 5 m-es, 16 cm vastag lemez 30 × 40 cm-es gerendákon, 1 × 2 m-es lépcsőnyílással, az önsúlyon felül 5 kN/m² teherrel. Mekkora a lehajlás, és mi történik a nyomatékkal a nyílás mellett?",
      answer: "Feleakkora hálóval a lehajlás nem változik, a nyílás sarkánál viszont tovább nő a nyomaték, mint minden végeselemes modellben. A Stabileo figyelmeztet erre: a méretezéshez egy sáv átlagát használja, a csúcsértéket hagyja figyelmen kívül.",
      figures: [
        ["4,8 mm", "lehajlás, 25 cm-es és 12,5 cm-es hálóval is"],
        ["11,4 kN·m/m", "mezőnyomaték, a nyílástól távol"],
        ["16,6 → 20,0 kN·m/m", "nyomaték a saroknál, az egyik hálóról a másikra"],
      ],
      shot: {
        base: "mcp-slab",
        w: 1600,
        h: 1371,
        alt: "A lemez hajlítónyomatékának színes térképe, a csúcsérték a nyílás egyik sarkánál",
      },
    },
    {
      k: "h",
      t: "Telepítés",
      id: "install",
    },
    {
      k: "p",
      t: "A béta alatt ingyenes, kereskedelmi használatra is. Nem kell hozzá Stabileo-fiók, sem MI-kulcs. A Claude Desktop mindent tartalmaz, ami szükséges; a többi asszisztenshez Node.js 20 vagy újabb kell.",
    },
    {
      k: "install",
      labels: {
        desktop: [
          "Töltse le a bővítményt.",
          "Nyissa meg a fájlt. Ha semmi sem történik, húzza a Claude Desktop Settings › Extensions oldalára.",
          "Válassza ki a modellek mappáját, és fogadja el.",
        ],
        download: "Letöltés a Claude Desktophoz",
        terminal: "Illessze be ezt egy terminálba:",
        cursor: "Hozzáadás a Cursorhoz",
        file: "Vagy írja be ezt a ~/.cursor/mcp.json fájlba:",
        copy: "Másolás",
        copied: "Másolva",
        check: "A működés ellenőrzéséhez:",
        other: "Más asszisztensek",
        otherText: "Minden program, amely helyi MCP-kiszolgálókat futtat, ezzel a paranccsal indíthatja el:",
      },
    },
    {
      k: "h",
      t: "Mit mond el minden értékről",
    },
    {
      k: "ul",
      items: [
        "Melyik teheresethez vagy kombinációhoz tartozik, és tartalmazza-e az önsúlyt.",
        "Bizonyított-e a motor hibakorlátot arra az értékre, vagy miért nem tudott.",
        "Konvergált-e az iteráció. A nem egyensúlyban lévő eredményt külön megjelöli.",
        "Hol van a maximum: melyik rúdon és annak melyik pontján, vagy a lemez melyik pontjában.",
      ],
    },
    {
      k: "h",
      t: "Mit tud még",
    },
    {
      k: "ul",
      items: [
        "Rezgésalakok, kihajlás, P-Delta és válaszspektrum, az Ön által megnevezett teheresetre vagy kombinációra.",
        "SAP2000, ETABS, STAAD.Pro, SAF és IFC modellek, oda és vissza. Egy SAP2000- vagy ETABS-modellt össze is hasonlít az adott program eredményeivel.",
        "Számítási jelentés PDF-ben, és egy fájl, amely azonos verzióval egy másik számítógépen bitre pontosan megismétli a számítást.",
        "OpenSees-szkript, hogy az eredményeket egy másik motorral is ellenőrizni lehessen.",
      ],
    },
    {
      k: "h",
      t: "Hová kerül a modellje",
    },
    {
      k: "p",
      t: "A számítás az Ön számítógépén fut. A kiszolgáló nem nyit internetkapcsolatot, nem küld használati adatokat, és csak az Ön által választott mappába ír.",
    },
    {
      k: "note",
      t: "Az asszisztens viszont elküldi a beszélgetést a szolgáltatójának: amit Ön ír, valamint a modellt és az eredményeket, amelyeket a Stabileótól kap. Ha egy projekt bizalmas, előbb olvassa el a szolgáltató feltételeit.",
    },
    {
      k: "h",
      t: "Ami Önnél marad",
    },
    {
      k: "p",
      t: "Nem ellenőriz rudakat, kapcsolatokat vagy alapokat szabvány szerint, és nem állít elő szél- vagy földrengésterhet. A szabványos ellenőrzések a Stabileo PRO-ban vannak, ugyanazon a modellen. A mérnöki ítélet és a tervért viselt felelősség továbbra is az Öné.",
    },
    {
      k: "ext",
      href: "https://github.com/lambdaclass/stabileo/tree/main/web/mcp",
      label: "Dokumentáció és forráskód",
      t: "Minden eszköz, a korlátai és az, amit kipróbáltunk:",
    },
    {
      k: "link",
      slug: "/integrations",
      t: "Ha az alkalmazásból szeretne modelleket cserélni más programokkal:",
    },
  ],
  faqTitle: "Gyakori kérdések",
  faq: [
    {
      q: "Mely asszisztensekkel működik?",
      a: "Azokkal, amelyek helyi MCP-kiszolgálókat futtatnak: többek között a Claude Desktop, a Claude Code, a Codex, a Cursor, a VS Code és a Gemini CLI. A böngészőben futó ChatGPT, Claude és Gemini nem tud programot indítani az Ön számítógépén, ezért nem tudja használni.",
    },
    {
      q: "Kerül valamibe?",
      a: "Nem. A béta alatt ingyenes, kereskedelmi használatra is, a kódja pedig az AGPL-3.0 licenc alatt nyílt. Az asszisztensnek saját előfizetése és saját korlátai vannak.",
    },
    {
      q: "Kell hozzá programozni tudni?",
      a: "Nem. A Claude Desktopban egyetlen fájlt kell megnyitni. A többi asszisztenshez egy parancs kell, amelyet erről az oldalról másolhat ki.",
    },
    {
      q: "Használhatom az eredményeket egy projektben?",
      a: "Úgy, mint bármely számítóprogram esetén: miután ellenőrizte a modellt. Nyissa meg a Stabileóban, nézze át a támaszokat, a keresztmetszeteket, a terheket és a kombinációkat, és a mértékadó eredményeket vesse össze kézi számítással.",
    },
  ],
};

export default body;
