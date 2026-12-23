import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "A Stabileo integrációi más statikai programokkal",
  "metaTitle": "Integrációk: Stabileo SAP2000, ETABS, STAAD.Pro, Revit, Tekla és IDEA StatiCa programokkal",
  "description": "Hogyan cserél modelleket a Stabileo más programokkal: fájlok oda-vissza, élő kapcsolat a Stabileo Connecttel és második vélemény az eredményekről.",
  "eyebrow": "Integrációk",
  "lead": "A Stabileo a csapata által már használt programok mellett dolgozik. Egy modell más programból érkezik, vagy oda tér vissza, fájllal vagy élőben, az eredményei pedig összevethetők a Stabileóéval. A PRO-ban, a Projekt › Kapcsolatok alatt találhatók.",
  "blocks": [
    {
      "k": "table",
      "text": true,
      "caption": "Programok és a kapcsolódás módja",
      "head": [
        "Program",
        "Fájllal",
        "Élőben",
        "Mi utazik"
      ],
      "rows": [
        [
          "SAP2000",
          ".s2k oda-vissza",
          "A Stabileo Connecttel",
          "A modell; a keresztmetszetek és a rúdvégi erők visszajönnek; eredmények a második véleményhez"
        ],
        [
          "ETABS",
          ".e2k oda-vissza",
          "A Stabileo Connecttel",
          "A modell a szintjeivel; eredmények a második véleményhez"
        ],
        [
          "STAAD.Pro",
          ".std oda-vissza",
          "A Stabileo Connecttel",
          "A modell; a keresztmetszetek és a rúdvégi erők visszajönnek"
        ],
        [
          "Revit",
          "A saját exportja",
          "Revit-bővítmény",
          "Az analitikus modell"
        ],
        [
          "Tekla Structures",
          "A saját exportja",
          "Tekla-híd",
          "Az analitikus modell"
        ],
        [
          "IDEA StatiCa",
          "Kapcsolatok az igénybevételeikkel",
          "—",
          "Visszajönnek a kapcsolatok ellenőrzései, elöl a nem megfelelők"
        ],
        [
          "RFEM, SCIA, FEM-Design, RISA-3D, Archicad",
          "SAF oda-vissza",
          "—",
          "A modell"
        ],
        [
          "IFC 4",
          "Szerkezetelemzési nézet",
          "—",
          "A modell"
        ],
        [
          "Excel",
          "Táblázatok oda-vissza",
          "—",
          "A modell és az eredmények"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Fájllal"
    },
    {
      "k": "p",
      "t": "Minden formátum egyetlen cseremodellen megy át, SI-egységekben, felfelé mutató Z tengellyel. Ami nem tud átjutni, azt listázza, mielőtt bármit lecserélne a modelljében. A födémek és falak hálózott héjakként érkeznek, a födémek felületi terhei frissítéskor megmaradnak."
    },
    {
      "k": "h",
      "t": "Élőben, a Stabileo Connecttel"
    },
    {
      "k": "p",
      "t": "A Stabileo Connect egy kis kiszolgáló, amely a Windows-os számítógépén fut, a program mellett és annak licencével. Párosítás után a csatolt modell csak a változásokkal frissül, a keresztmetszetek és a rúdvégi erők pedig visszajönnek. Semmi sem kapcsolódik, amíg meg nem nyitja a párbeszédablakát."
    },
    {
      "k": "h",
      "t": "Második vélemény"
    },
    {
      "k": "p",
      "t": "Számítson ki egy SAP2000-ből vagy ETABS-ből érkező modellt, és vesse össze a reakciókat, elmozdulásokat, rúderőket, periódusidőket és szintelmozdulásokat a program saját eredményeivel. Minden csoport egyezőnek (2 %-ig), közelinek (5 %-ig) vagy eltérőnek minősül, minden sor a csomópontjához vagy rúdjához vezet, az összevetés pedig CSV-ként letölthető."
    },
    {
      "k": "note",
      "t": "Az integrációk béta állapotban vannak. A Connectnek még nincs aláírt telepítője, az élő adaptereket pedig Windows alatt minden programmal ellenőrzik."
    }
  ],
  "faqTitle": "Gyakori kérdések",
  "faq": []
};

export default body;
