import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Integracje Stabileo z innymi programami do obliczeń konstrukcji",
  "metaTitle": "Integracje: Stabileo z SAP2000, ETABS, STAAD.Pro, Revit, Tekla i IDEA StatiCa",
  "description": "Jak Stabileo wymienia modele z innymi programami: pliki w obie strony, połączenie na żywo przez Stabileo Connect i druga opinia o wynikach.",
  "eyebrow": "Integracje",
  "lead": "Stabileo działa obok programów, których Twój zespół już używa. Model trafia z innego programu albo do niego wraca, przez plik lub na żywo, a jego wyniki można porównać z wynikami Stabileo. Znajdziesz je w PRO, w sekcji Projekt › Powiązania.",
  "blocks": [
    {
      "k": "h",
      "t": "Dostępne dziś"
    },
    {
      "k": "table",
      "text": true,
      "caption": "Co wymienia każdy program, przez plik i na żywo",
      "head": [
        "Program",
        "Przez plik",
        "Na żywo",
        "Co jest przesyłane"
      ],
      "rows": [
        [
          "STAAD.Pro",
          ".std w obie strony",
          "OpenSTAAD, przez Stabileo Connect",
          "Model; przekroje i siły na końcach prętów wracają"
        ],
        [
          "SAP2000",
          ".s2k i .$2k w obie strony",
          "API CSI, przez Stabileo Connect",
          "Model; przekroje, siły na końcach prętów i wyniki do drugiej opinii"
        ],
        [
          "ETABS",
          ".e2k i .$et w obie strony",
          "API CSI, przez Stabileo Connect",
          "Model z kondygnacjami, tarczami i źródłem mas; wyniki do drugiej opinii"
        ],
        [
          "Revit 2024–2027",
          "Jego eksport, jako .json",
          "Dodatek do Revita",
          "Model analityczny; przekroje i siły na końcach prętów wracają"
        ],
        [
          "Tekla Structures 2024–2026",
          "Jego eksport, jako .json",
          "Mostek do Tekli",
          "Model analityczny; przekroje i siły na końcach prętów wracają"
        ],
        [
          "IDEA StatiCa",
          "—",
          "Przez Stabileo Connect",
          "Połączenia wychodzą z siłami; sprawdzenia CBFEM wracają, najpierw niespełnione"
        ],
        [
          "RFEM, SCIA, FEM-Design, RISA-3D, Archicad, IDEA Checkbot",
          "SAF (.xlsx) w obie strony",
          "—",
          "Model"
        ],
        [
          "IFC 4",
          "Widok analizy konstrukcji, w obie strony",
          "—",
          "Model"
        ],
        [
          "Excel",
          "Arkusze w obie strony",
          "—",
          "Model i wyniki"
        ],
        [
          "DXF",
          "Rzuty i ramy, wczytywane",
          "—",
          "Geometria, na której się modeluje"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Gdzie je znaleźć"
    },
    {
      "k": "p",
      "t": "W PRO otwórz Projekt. Karta Powiązania, pod Importem/Eksportem, wymienia programy, a gdy projekt jest powiązany, podaje program i dokument. W środku są trzy grupy: przez plik, na żywo i porównanie wyników. Nic się nie uruchamia, dopóki nie naciśniesz przycisku."
    },
    {
      "k": "h",
      "t": "Przez plik"
    },
    {
      "k": "p",
      "t": "Każdy format przechodzi przez jeden wspólny model wymiany, w jednostkach SI z osią Z w górę. To, czego nie da się przenieść, jest wypisywane, zanim cokolwiek zostanie zastąpione, a Ctrl+Z przywraca poprzedni model. Stropy i ściany trafiają jako siatkowane powłoki, a obciążenia powierzchniowe na stropach stają się obciążeniami kondygnacji, zachowywanymi przy aktualizacji modelu."
    },
    {
      "k": "h",
      "t": "Na żywo, przez Stabileo Connect"
    },
    {
      "k": "p",
      "t": "Stabileo Connect to mały program dla Windows, który działa obok Twoich programów, z ich licencjami, i nasłuchuje wyłącznie na Twoim komputerze. Przeglądarka paruje się z nim sześciocyfrowym kodem ważnym tylko raz. Powiązany projekt zachowuje identyfikatory drugiego programu, aktualizacja wprowadza tylko wybrane zmiany w jednym kroku cofania, a przekroje i siły na końcach prętów wracają po zaakceptowaniu listy zmian. Każdy adapter sprawdza się sam i mówi, co poprawić, a z Connect łączymy się dopiero, gdy otworzysz jego okno."
    },
    {
      "k": "h",
      "t": "Druga opinia"
    },
    {
      "k": "p",
      "t": "Oblicz model pochodzący z SAP2000 lub ETABS i porównaj reakcje, reakcję u podstawy, przemieszczenia, siły w tych samych punktach, okresy i przemieszczenia międzykondygnacyjne z wynikami samego programu, odczytanymi z arkusza, eksportu tabel, wydrukowanych tabel albo na żywo przez Connect. Każda grupa jest oceniana jako zgodna (do 2 %), bliska (do 5 %) albo różna, każdy wiersz prowadzi do swojego węzła lub pręta, a porównanie można pobrać jako CSV."
    },
    {
      "k": "h",
      "t": "Sprawdzone na prawdziwych danych"
    },
    {
      "k": "ul",
      "items": [
        "Siedem przykładów STAAD.Pro opublikowanych przez Bentley: sumy równe kontroli równowagi samego STAAD, a reakcje w granicach 1 %.",
        "Publiczne eksporty SAP2000: każdy spójny eksport zgadza się ze Stabileo w granicach 0,3 %.",
        "Konwencja znaków między programami CSI a Stabileo, sprawdzona na prawdziwych wynikach dla wszystkich sześciu sił."
      ]
    },
    {
      "k": "h",
      "t": "Planowane"
    },
    {
      "k": "table",
      "text": true,
      "caption": "Co dalej i czego każda potrzebuje",
      "head": [
        "Integracja",
        "Stan",
        "Czego potrzeba"
      ],
      "rows": [
        [
          "Stabileo Connect",
          "W przygotowaniu",
          "Podpisany instalator, strona pobierania i wzajemne uwierzytelnianie między Connect a przeglądarką"
        ],
        [
          "Rhino (.3dm)",
          "W przeglądzie",
          "Otwieranie modeli Rhino jako geometrii do analizy"
        ],
        [
          "RFEM",
          "Planowana, na żywo",
          "Licencja API od Dlubal; dziś modele RFEM przechodzą przez SAF"
        ],
        [
          "RAM Structural System",
          "Planowana",
          "Wymiana przez ISM"
        ],
        [
          "OpenSTAAD, CSI, Revit, Tekla, IDEA StatiCa",
          "W testach",
          "Każdy adapter na żywo sprawdzany z prawdziwym programem w Windows"
        ]
      ]
    },
    {
      "k": "note",
      "t": "Integracje są w wersji beta i na razie są bezpłatne."
    },
    {
      "k": "link",
      "slug": "/mcp",
      "t": "Aby zlecić obliczenia z poziomu Claude, Codex lub Cursor:"
    }
  ],
  "faqTitle": "Najczęstsze pytania",
  "faq": []
};

export default body;
