import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Integracje Stabileo z innymi programami do obliczeń konstrukcji",
  "metaTitle": "Integracje: Stabileo z SAP2000, ETABS, STAAD.Pro, Revit, Tekla i IDEA StatiCa",
  "description": "Jak Stabileo wymienia modele z innymi programami: pliki w obie strony, połączenie na żywo przez Stabileo Connect i druga opinia o wynikach.",
  "eyebrow": "Integracje",
  "lead": "Stabileo działa obok programów, których Twój zespół już używa. Model trafia z innego programu albo do niego wraca, przez plik lub na żywo, a jego wyniki można porównać z wynikami Stabileo. Znajdziesz je w PRO, w sekcji Projekt › Powiązania.",
  "blocks": [
    {
      "k": "table",
      "text": true,
      "caption": "Programy i sposób połączenia",
      "head": [
        "Program",
        "Przez plik",
        "Na żywo",
        "Co jest przesyłane"
      ],
      "rows": [
        [
          "SAP2000",
          ".s2k w obie strony",
          "Przez Stabileo Connect",
          "Model; przekroje i siły na końcach prętów wracają; wyniki do drugiej opinii"
        ],
        [
          "ETABS",
          ".e2k w obie strony",
          "Przez Stabileo Connect",
          "Model z kondygnacjami; wyniki do drugiej opinii"
        ],
        [
          "STAAD.Pro",
          ".std w obie strony",
          "Przez Stabileo Connect",
          "Model; przekroje i siły na końcach prętów wracają"
        ],
        [
          "Revit",
          "Jego eksport",
          "Dodatek do Revita",
          "Model analityczny"
        ],
        [
          "Tekla Structures",
          "Jego eksport",
          "Mostek do Tekli",
          "Model analityczny"
        ],
        [
          "IDEA StatiCa",
          "Połączenia z ich siłami",
          "—",
          "Wracają sprawdzenia połączeń, najpierw te niespełnione"
        ],
        [
          "RFEM, SCIA, FEM-Design, RISA-3D, Archicad",
          "SAF w obie strony",
          "—",
          "Model"
        ],
        [
          "IFC 4",
          "Widok analizy konstrukcji",
          "—",
          "Model"
        ],
        [
          "Excel",
          "Arkusze w obie strony",
          "—",
          "Model i wyniki"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Przez plik"
    },
    {
      "k": "p",
      "t": "Każdy format przechodzi przez jeden wspólny model wymiany, w jednostkach SI z osią Z w górę. To, czego nie da się przenieść, jest wypisywane, zanim cokolwiek w Twoim modelu zostanie zastąpione. Stropy i ściany trafiają jako siatkowane powłoki, a obciążenia powierzchniowe na stropach zostają zachowane przy aktualizacji."
    },
    {
      "k": "h",
      "t": "Na żywo, przez Stabileo Connect"
    },
    {
      "k": "p",
      "t": "Stabileo Connect to mały serwer działający na Twoim komputerze z Windows, obok programu i z jego licencją. Po sparowaniu powiązany model aktualizuje się tylko o to, co się zmieniło, a przekroje i siły na końcach prętów wracają. Nic się nie łączy, dopóki nie otworzysz jego okna."
    },
    {
      "k": "h",
      "t": "Druga opinia"
    },
    {
      "k": "p",
      "t": "Oblicz model pochodzący z SAP2000 lub ETABS i porównaj reakcje, przemieszczenia, siły w prętach, okresy i przemieszczenia międzykondygnacyjne z wynikami samego programu. Każda grupa jest oceniana jako zgodna (do 2 %), bliska (do 5 %) albo różna, każdy wiersz prowadzi do swojego węzła lub pręta, a porównanie można pobrać jako CSV."
    },
    {
      "k": "note",
      "t": "Integracje są w wersji beta. Connect nie ma jeszcze podpisanego instalatora, a adaptery na żywo są sprawdzane z każdym programem w systemie Windows."
    }
  ],
  "faqTitle": "Najczęstsze pytania",
  "faq": []
};

export default body;
