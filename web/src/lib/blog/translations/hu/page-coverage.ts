import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "A Stabileo a világban: nyelvek, szelvények és szabványok",
  "metaTitle": "A Stabileo nyelvei, acélszelvényei és szabványai országonként",
  "description": "Hány nyelv, szelvény, anyag, valamint teher-, földrengés-, beton-, acél-, fa- és hídszabvány érhető el a Stabileóban, mi van úton és mi tervezett.",
  "eyebrow": "Lefedettség",
  "lead": "Minden ország hozza a saját nyelvét, acélszelvényeit és szabványait. Ez a panel megszámolja, mi érhető el már a Stabileóban, mi van úton és mi tervezett. Az elérhetőket a webhely minden közzétételekor magának a programnak a kódjából számoljuk, így a panel magától naprakész marad.",
  "blocks": [
    {
      "k": "coverage",
      "labels": {
        "groups": {
          "language": "Nyelv",
          "catalogues": "Katalógusok",
          "loads": "Terhek",
          "design": "Méretezés"
        },
        "areas": {
          "languages": "Nyelvek",
          "sections": "Acélszelvények",
          "materials": "Anyagok",
          "loads": "Terhek és kombinációk",
          "wind": "Szél",
          "seismic": "Földrengés",
          "concrete": "Vasbeton",
          "steel": "Acél",
          "masonry": "Falazott szerkezetek",
          "timber": "Fa",
          "bridges": "Hidak"
        },
        "units": {
          "languages": {
            "one": "{n} nyelv",
            "other": "{n} nyelv"
          },
          "sections": {
            "one": "{n} szelvény",
            "other": "{n} szelvény"
          },
          "materials": {
            "one": "{n} minőség",
            "other": "{n} minőség"
          },
          "loads": {
            "one": "{n} szabvány",
            "other": "{n} szabvány"
          },
          "wind": {
            "one": "{n} szabvány",
            "other": "{n} szabvány"
          },
          "seismic": {
            "one": "{n} szabvány",
            "other": "{n} szabvány"
          },
          "concrete": {
            "one": "{n} szabvány",
            "other": "{n} szabvány"
          },
          "steel": {
            "one": "{n} szabvány",
            "other": "{n} szabvány"
          },
          "masonry": {
            "one": "{n} szabvány",
            "other": "{n} szabvány"
          },
          "timber": {
            "one": "{n} szabvány",
            "other": "{n} szabvány"
          },
          "bridges": {
            "one": "{n} szabvány",
            "other": "{n} szabvány"
          }
        },
        "available": "Elérhető",
        "review": "Úton",
        "planned": "Tervezett",
        "none": "Még nincs lefedve",
        "map": "Megtekintés a térképen",
        "mapNote": "Minden ország a meglévő tartalmai közül a legjobb állapotot kapja. Egy nyelv azokat az országokat színezi, ahol hivatalos. Az EN szabványokat az ajánlott értékekkel alkalmazzuk; a nemzeti mellékletek közül egyelőre csak az egyesült királyságbeli érhető el.",
        "verifiedShare": "Teljesen ellenőrizve: {n}",
        "states": {
          "verified": "Ellenőrzött",
          "partial": "Validálás folyamatban",
          "incomplete": "Részleges lefedettség",
          "outdated": "Korábbi kiadás"
        }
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
        "A szelvényeket egyenként számoljuk, az őket meghatározó szabvány országa vagy régiója szerint. Az anyagok az egyes régiók acél-, alumínium-, beton- és faanyag-minőségei.",
        "Az ellenőrzött azt jelenti, hogy a szabványt összevetettük a hivatalos szövegével és közzétett számpéldákkal; a \"validálás folyamatban\" azt, hogy be van építve és tesztelve van, de ez az összevetés még nem zárult le. A szelvényeknél és az anyagoknál a teljes ellenőrzés azokat számolja, amelyek visszaadják a forrásukat: minden szelvény a méreteiből újraépítve kiadja a táblázata szerinti keresztmetszeti területet és inerciákat, és minden minőséget a saját szabványában olvastunk el."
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
