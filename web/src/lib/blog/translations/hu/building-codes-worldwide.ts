import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Szabványok a világ minden tájáról, azokkal ellenőrizve, akik használják őket",
  "excerpt": "Ahhoz, hogy a Stabileo más országokban is számolhasson, minden ország szabványára szükség van. Elmondjuk, hogyan építjük be őket, hogyan ellenőrzünk minden értéket, és miért szeretnénk, hogy a végső ellenőrzést az adott ország tanszékei és mérnökei végezzék.",
  "blocks": [
    {
      "k": "p",
      "t": "A Stabileo a projekt szabványa szerint állítja elő a terheket és végzi a méretezési ellenőrzéseket. Ma ez a szabvány a CIRSOC: állandó és hasznos terhek, szél, hó, földrengés és hőmérséklet, valamint a méretezés a CIRSOC 201 és 301 szerint. Ahhoz, hogy egy mexikói, törökországi vagy indonéziai mérnök ugyanígy használhassa, az ő szabványára van szükség, és ezen dolgozunk."
    },
    {
      "k": "h",
      "t": "A legtöbb szabványnak van egy anyaszabványa"
    },
    {
      "k": "p",
      "t": "Mielőtt kódot írtunk volna, felmértük, melyik szabvány van érvényben az egyes országokban, és honnan származik. A legtöbb néhány anyaszabványból ered: terhekre az ASCE 7, vasbetonra az ACI 318, acélra az AISC 360, valamint az Eurocode-ok. A CIRSOC 201-2025 az ACI 318-19-et, a CIRSOC 101 és 102 az ASCE 7-22-t, a CIRSOC 301 pedig az AISC 360-at követi."
    },
    {
      "k": "p",
      "t": "Ez sorrendet ad a munkának. Ha a számítómag már kezeli az anyaszabványt, minden leszármazott szabvány főként egy adatprofil: az eltérő tényezők, táblázatok és eljárások. Ahol egy szabvány hallgat, a program az anyaszabványból egészíti ki, és jelzi, honnan származik az egyes érték."
    },
    {
      "k": "img",
      "base": "blog/codes-lineage",
      "w": 1600,
      "h": 720,
      "alt": "Ábra öt anyaszabvánnyal a bal oldalon (ASCE/SEI 7-22, ACI 318-19, AISC 360-16, EN 1990–1998 és EN 1992-1-1), mindegyik jobb oldalán a belőle származó nemzeti szabványokkal és az országkóddal, köztük az argentin CIRSOC-szabványokkal.",
      "caption": "Néhány nemzeti szabvány és az anyaszabvány, amelyből egészben vagy részben származik. Az argentinok kékkel."
    },
    {
      "k": "h",
      "t": "Minden érték a szakaszával és három forrással"
    },
    {
      "k": "p",
      "t": "A Stabileo minden tényezője hordozza a szakaszt, amelyből származik, és három forrásban igazoljuk, amelyek egyike a hivatalos szöveg vagy a hatályba léptető jogszabály. Minden képletnek van a szövegből írt tesztje, a nevében a szakasz számával. Ha két forrás eltér, az érték ideiglenesként jelölve marad, amíg az eltérést nem tisztázzuk."
    },
    {
      "k": "p",
      "t": "Ez a felülvizsgálat váratlan dolgokat hozott elő. A CIRSOC 101, 102, 201 és 301 2005-ös kiadásai ingyen letölthetők az INTI honlapjáról. Más országok több szabványa is új kiadásra váltott az elmúlt két évben, például a chilei szélszabvány (NCh 432:2025) vagy a Dominikai Köztársaság előírása, amely 2026 óta az ASCE 7-22-t követi."
    },
    {
      "k": "h",
      "t": "Hol tartunk"
    },
    {
      "k": "table",
      "caption": "Az egyes családok szabványai és állapotuk.",
      "head": [
        "Család",
        "Szabványok",
        "Állapot"
      ],
      "rows": [
        [
          "Argentína",
          "CIRSOC 101, 102, 104, 201 és 301, INPRES-CIRSOC 103",
          "Ma a Stabileóban"
        ],
        [
          "Egyesült Államok",
          "ASCE/SEI 7-22, ACI 318-19, AISC 360-16",
          "Fejlesztés alatt"
        ],
        [
          "Európa és az Egyesült Királyság",
          "EN 1990, 1991, 1992, 1993 és 1998, a brit nemzeti mellékletekkel",
          "Fejlesztés alatt"
        ],
        [
          "Törökország",
          "TS 500, TS 498, TBDY 2018",
          "Fejlesztés alatt"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Dokumentáltuk azt is, mi érvényes Latin-Amerika többi részén, Ázsiában, a Közel-Keleten, Afrikában, Kanadában és Óceániában: melyik szabvány van hatályban, melyik anyaszabványból ered, és mi kell a megvalósításához. A fejlesztés alatt álló szabványok akkor kerülnek be a Stabileóba, amikor ugyanazokat a teszteket teljesítik, mint a CIRSOC."
    },
    {
      "k": "h",
      "t": "Az ellenőrzést másoknak kell elvégezniük"
    },
    {
      "k": "p",
      "t": "Azt, hogy egy szabvány helyesen van-e megvalósítva, olyasvalakinek kell megerősítenie, aki nem ő írta. Ezért minden szabványhoz ugyanazt a referenciaeset-sort állítottuk össze: egy irodaszint, szél egy alacsony épületen, hó egy tetőn, egy háromszintes vasbeton keret földrengésre, egy vasbeton gerenda és oszlop, acélrudak és két kapcsolat."
    },
    {
      "k": "p",
      "t": "Egy eset akkor számít ellenőrzöttnek, ha két, különböző szervezethez tartozó közreműködő reprodukálja. Egy tényezőnek vagy táblázati értéknek pontosan egyeznie kell; minden másra a táblázat tűrései vonatkoznak. Ha az eltérés nagyobb, az okát a bemenetben, a képletben, a mintapéldában vagy a szabvány szövegében keressük, a tűrés bővítése helyett."
    },
    {
      "k": "table",
      "caption": "Tűrések, amelyeken belül egy eset ellenőrzöttnek számít.",
      "head": [
        "Mennyiség",
        "Tűrés, %"
      ],
      "rows": [
        [
          "Egy teher, egy igénybevétel vagy egy ellenállás",
          "0,5"
        ],
        [
          "A teljes szerkezet egy eredménye",
          "1"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Mindenekelőtt olyan egyetemi tanszékeket keresünk, amelyek országuk szabványát tanítják, mert vannak kidolgozott példáik és hallgatóik, akik megismételhetik a számításokat. Emellett tervezőirodákat, amelyek naponta használják, és a szabványt kidolgozó testületeket. Minden együttműködést rögzítünk az eset tesztjében, forrásként a szervezettel."
    },
    {
      "k": "p",
      "t": "Ha Ön ezen szabványok valamelyikével tanít vagy tervez, és szívesen részt venne, írjon nekünk."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Hogyan ellenőrizzük a megoldó eredményeit:"
    },
    {
      "k": "link",
      "slug": "verificacion-flexion-cirsoc-201",
      "t": "Egy kidolgozott CIRSOC 201 szerinti ellenőrzés:"
    }
  ]
};

export default body;
