import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "A Stabileo integrációi más statikai programokkal",
  "metaTitle": "Integrációk: Stabileo SAP2000, ETABS, STAAD.Pro, Revit, Tekla és IDEA StatiCa programokkal",
  "description": "Hogyan cserél modelleket a Stabileo más programokkal: fájlok oda-vissza, élő kapcsolat a Stabileo Connecttel és második vélemény az eredményekről.",
  "eyebrow": "Integrációk",
  "lead": "A Stabileo a csapata által már használt programok mellett dolgozik. Egy modell más programból érkezik, vagy oda tér vissza, fájllal vagy élőben, az eredményei pedig összevethetők a Stabileóéval. A PRO-ban, a Projekt › Kapcsolatok alatt találhatók.",
  "blocks": [
    {
      "k": "h",
      "t": "Ma elérhető"
    },
    {
      "k": "table",
      "text": true,
      "caption": "Mit cserél az egyes programokkal, fájllal és élőben",
      "head": [
        "Program",
        "Fájllal",
        "Élőben",
        "Mi utazik"
      ],
      "rows": [
        [
          "STAAD.Pro",
          ".std oda-vissza",
          "OpenSTAAD, a Stabileo Connecttel",
          "A modell; a keresztmetszetek és a rúdvégi erők visszajönnek"
        ],
        [
          "SAP2000",
          ".s2k és .$2k oda-vissza",
          "CSI API, a Stabileo Connecttel",
          "A modell; keresztmetszetek, rúdvégi erők és eredmények a második véleményhez"
        ],
        [
          "ETABS",
          ".e2k és .$et oda-vissza",
          "CSI API, a Stabileo Connecttel",
          "A modell a szintjeivel, tárcsáival és tömegforrásával; eredmények a második véleményhez"
        ],
        [
          "Revit 2024–2027",
          "A saját exportja, .json formátumban",
          "Revit-bővítmény",
          "Az analitikus modell; a keresztmetszetek és a rúdvégi erők visszajönnek"
        ],
        [
          "Tekla Structures 2024–2026",
          "A saját exportja, .json formátumban",
          "Tekla-híd",
          "Az analitikus modell; a keresztmetszetek és a rúdvégi erők visszajönnek"
        ],
        [
          "IDEA StatiCa",
          "—",
          "A Stabileo Connecttel",
          "A kapcsolatok az igénybevételeikkel mennek ki; a CBFEM-ellenőrzések visszajönnek, elöl a nem megfelelők"
        ],
        [
          "RFEM, SCIA, FEM-Design, RISA-3D, Archicad, IDEA Checkbot",
          "SAF (.xlsx) oda-vissza",
          "—",
          "A modell"
        ],
        [
          "IFC 4",
          "Szerkezetelemzési nézet, oda-vissza",
          "—",
          "A modell"
        ],
        [
          "Excel",
          "Táblázatok oda-vissza",
          "—",
          "A modell és az eredmények"
        ],
        [
          "DXF",
          "Alaprajzok és keretek, be",
          "—",
          "A geometria, amelyre modellezni lehet"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Hol találhatók"
    },
    {
      "k": "p",
      "t": "A PRO-ban nyissa meg a Projektet. Az Importálás/Exportálás alatti Kapcsolatok kártya felsorolja a programokat, csatolt projektnél pedig megnevezi a programot és a dokumentumot. Benne három csoport van: fájllal, élőben és az eredmények összevetése. Semmi sem fut, amíg meg nem nyom egy gombot."
    },
    {
      "k": "h",
      "t": "Fájllal"
    },
    {
      "k": "p",
      "t": "Minden formátum egyetlen cseremodellen megy át, SI-egységekben, felfelé mutató Z tengellyel. Ami nem tud átjutni, azt listázza, mielőtt bármit lecserélne, és a Ctrl+Z visszahozza a korábbi modellt. A födémek és falak hálózott héjakként érkeznek, a födémek felületi terhei pedig szintterhekké válnak, amelyek frissítéskor megmaradnak."
    },
    {
      "k": "h",
      "t": "Élőben, a Stabileo Connecttel"
    },
    {
      "k": "p",
      "t": "A Stabileo Connect egy kis Windows-program, amely a programjai mellett, azok licencével fut, és csak a saját számítógépén figyel. A böngésző egy hatjegyű, egyszer használható kóddal párosodik vele. A csatolt projekt megőrzi a másik program azonosítóit, a frissítés csak a kiválasztott változásokat alkalmazza egyetlen visszavonási lépésben, a keresztmetszetek és a rúdvégi erők pedig a változáslista elfogadása után mennek vissza. Minden adapter ellenőrzi magát és megmondja, mit kell javítani, a Connectet pedig csak a párbeszédablaka megnyitásakor keresi meg."
    },
    {
      "k": "h",
      "t": "Második vélemény"
    },
    {
      "k": "p",
      "t": "Számítson ki egy SAP2000-ből vagy ETABS-ből érkező modellt, és vesse össze a reakciókat, a talpponti reakciót, az elmozdulásokat, az ugyanazon pontokban vett igénybevételeket, a periódusidőket és a szintelmozdulásokat a program saját eredményeivel, amelyeket táblázatból, táblázatexportból, nyomtatott táblákból vagy élőben, a Connecten át olvas be. Minden csoport egyezőnek (2 %-ig), közelinek (5 %-ig) vagy eltérőnek minősül, minden sor a csomópontjához vagy rúdjához vezet, az összevetés pedig CSV-ként letölthető."
    },
    {
      "k": "h",
      "t": "Valós adatokkal ellenőrizve"
    },
    {
      "k": "ul",
      "items": [
        "A Bentley által közzétett hét STAAD.Pro-példa: az összegek megegyeznek a STAAD saját egyensúlyi ellenőrzésével, a reakciók 1 %-on belül vannak.",
        "Nyilvános SAP2000-exportok: minden konzisztens export 0,3 %-on belül egyezik a Stabileóval.",
        "Az előjelszabály a CSI-programok és a Stabileo között, mind a hat igénybevételre valós eredményekkel ellenőrizve."
      ]
    },
    {
      "k": "h",
      "t": "Tervezett"
    },
    {
      "k": "table",
      "text": true,
      "caption": "Ami következik, és mire van szükség hozzá",
      "head": [
        "Integráció",
        "Állapot",
        "Mire van szükség"
      ],
      "rows": [
        [
          "Stabileo Connect",
          "Előkészítés alatt",
          "Aláírt telepítő, letöltési oldal és kölcsönös hitelesítés a Connect és a böngésző között"
        ],
        [
          "Rhino (.3dm)",
          "Felülvizsgálat alatt",
          "Rhino-modellek megnyitása elemzendő geometriaként"
        ],
        [
          "RFEM",
          "Tervezett, élőben",
          "A Dlubal API-licence; ma az RFEM-modellek SAF-on keresztül jönnek"
        ],
        [
          "RAM Structural System",
          "Tervezett",
          "Csere az ISM-en keresztül"
        ],
        [
          "OpenSTAAD, CSI, Revit, Tekla, IDEA StatiCa",
          "Tesztelés alatt",
          "Minden élő adapter ellenőrzése a valódi programmal Windows alatt"
        ]
      ]
    },
    {
      "k": "note",
      "t": "Az integrációk béta állapotban vannak, és egyelőre ingyenesek."
    },
    {
      "k": "link",
      "slug": "/mcp",
      "t": "Ha a Claude, a Codex vagy a Cursor programból kérne számítást:"
    }
  ],
  "faqTitle": "Gyakori kérdések",
  "faq": []
};

export default body;
