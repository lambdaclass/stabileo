import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "A Stabileo a világban: nyelvek, szelvények és szabványok",
  "metaTitle": "A Stabileo nyelvei, acélszelvényei és szabványai országonként",
  "description": "Hány nyelv, acélszelvény, anyag, valamint vasbeton-, acél- és hídszabvány érhető el ma a Stabileóban, mi van úton és mi tervezett.",
  "eyebrow": "Lefedettség",
  "lead": "Minden ország hozza a saját nyelvét, acélszelvényeit és szabványait. Ez a panel megszámolja, mi érhető el már a Stabileóban, mi van úton és mi tervezett. Az elérhetőket a webhely minden közzétételekor magának a programnak a kódjából számoljuk, így a panel magától naprakész marad.",
  "blocks": [
    {
      "k": "coverage",
      "labels": {
        "areas": {
          "languages": "Nyelvek",
          "sections": "Acélszelvények",
          "materials": "Anyagok",
          "concrete": "Vasbeton",
          "steel": "Acél",
          "bridges": "Hidak"
        },
        "units": {
          "languages": "{n} nyelv",
          "sections": "{n} szelvény",
          "materials": "{n} minőség",
          "concrete": "{n} szabvány",
          "steel": "{n} szabvány",
          "bridges": "{n} szabvány"
        },
        "available": "Elérhető",
        "review": "Úton",
        "planned": "Tervezett",
        "none": "Még nincs lefedve",
        "map": "Megtekintés a térképen",
        "mapNote": "Minden ország a meglévő tartalmai közül a legjobb állapotot kapja. Egy nyelv azokat az országokat színezi, ahol hivatalos. Az EN szabványokat az ajánlott értékekkel alkalmazzuk; a nemzeti mellékletek közül egyelőre csak az egyesült királyságbeli érhető el."
      }
    },
    {
      "k": "h",
      "t": "Hogyan számolunk"
    },
    {
      "k": "ul",
      "items": [
        "Elérhető: ami már a stabileo.com-on van. Minden közzétételkor a program katalógusaiból és szabványlistáiból számoljuk.",
        "Úton: ami elkészült, és közzététel előtt átnézés alatt áll.",
        "Tervezett: ami az ütemtervben azonosított szabvánnyal dokumentált, de még nincs átnézés alatt álló változata.",
        "A szelvényeket egyenként számoljuk, az őket meghatározó szabvány országa vagy régiója szerint. Az anyagok az egyes régiók acél-, alumínium-, beton- és faanyag-minőségei."
      ]
    },
    {
      "k": "h",
      "t": "Mit jelent, hogy egy szabvány elérhető"
    },
    {
      "k": "p",
      "t": "Azt, hogy a Stabileo alkalmazza: a pontjai szerint ellenőriz, és az eredményekben mindegyiket megnevezi. Egy elérhető szabvány még kísérletiként lehet jelölve, amíg az ellenőrzése befejeződik, ahogy ma a CIRSOC 301. Minden elérhető nyelv teljes egészében le van fordítva: a program, a webhely, a blog és a kiadási megjegyzések."
    },
    {
      "k": "note",
      "t": "Hiányzik az Ön nyelve vagy az országa szabványa? Írjon nekünk a programból, a „Hozzászólás küldése” gombbal."
    }
  ],
  "faqTitle": "Gyakori kérdések",
  "faq": [
    {
      "q": "Milyen gyakran frissül a panel?",
      "a": "A webhely minden közzétételekor. Az elérhetőket a webhely összeállításakor a Stabileo kódjából számoljuk, így senkinek sem kell kézzel módosítania."
    },
    {
      "q": "Miért nem érhető még el egy tervezett szabvány?",
      "a": "Mert előbb össze kell vetni a hivatalos szövegével és független kidolgozott példákkal. Csak ezután készül el, kerül tesztelésre és átnézésre."
    }
  ]
};

export default body;
