import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Otwarte oprogramowanie, które współpracuje z programami, których już używasz",
  "excerpt": "Stabileo otwiera teraz modele z SAP2000, ETABS, STAAD.Pro, Revit, Tekla i IDEA StatiCa i odsyła je z powrotem, przez plik lub na żywo. Dlaczego otwarty program musi rozmawiać z oprogramowaniem komercyjnym i co to zmienia dla biura.",
  "blocks": [
    {
      "k": "p",
      "t": "Biuro konstrukcyjne rzadko pracuje w jednym programie. Budynek modeluje się w jednym, połączenia projektuje w innym, rysunki wychodzą z trzeciego, a sprawdzający często weryfikuje wszystko czwartym. Nowe narzędzie, które nie rozmawia z pozostałymi, dokłada kolejną kopię modelu do ręcznego uzgadniania, i właśnie przez tę kopię wkradają się błędy."
    },
    {
      "k": "p",
      "t": "Dlatego Stabileo, darmowe i otwarte, wymienia teraz modele z programami, których biura używają na co dzień: STAAD.Pro, SAP2000, ETABS, Revit, Tekla Structures i IDEA StatiCa, a resztę obsługują SAF i IFC. Model trafia do Stabileo, jest obliczany i sprawdzany, po czym wraca z przekrojami i siłami na końcach prętów."
    },
    {
      "k": "img",
      "base": "blog/interop-links",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo PRO, panel Projekt, ze stalową halą obliczoną w widoku 3D. Karta Połączenia, wymienia STAAD.Pro, SAP2000, ETABS, SAF, IFC 4, Revit, Tekla Structures i IDEA StatiCa, z przyciskami do otwarcia modelu z innego programu, eksportu modelu do innego programu, połączenia na żywo i uzyskania drugiej opinii.",
      "caption": "Karta Połączenia w PRO › Projekt: przez plik, na żywo albo jako druga opinia o wynikach."
    },
    {
      "k": "h",
      "t": "Otwarte i połączone"
    },
    {
      "k": "p",
      "t": "Ponieważ Stabileo jest otwarte, każdy może przeczytać, co i jak liczy jego solver: wszystko jest w kodzie i w testach. Połączenie z zamkniętymi programami sprawia, że jest to przydatne w codziennej pracy. Biuro nie musi przenosić całej praktyki do nowego programu, żeby mieć drugie obliczenie, które może przeczytać wiersz po wierszu."
    },
    {
      "k": "h",
      "t": "Druga opinia o tym samym modelu"
    },
    {
      "k": "p",
      "t": "Najbardziej bezpośrednie zastosowanie to druga opinia. Model z SAP2000 lub ETABS jest liczony ponownie w Stabileo, a jego reakcje, przemieszczenia, siły, okresy i przemieszczenia międzykondygnacyjne są porównywane wiersz po wierszu z wynikami samego programu. Każdy spójny publiczny eksport SAP2000, który sprawdziliśmy, zgadza się w granicach 0,3 %. Tam, gdzie wyniki się różnią, wiersz prowadzi do węzła albo pręta."
    },
    {
      "k": "table",
      "caption": "Sprawdzone na prawdziwych danych",
      "head": [
        "Co",
        "Wartość"
      ],
      "rows": [
        [
          "Przykłady STAAD.Pro opublikowane przez Bentley, sprawdzone",
          "7"
        ],
        [
          "Największa różnica reakcji w tych przykładach (%)",
          "1"
        ],
        [
          "Największa różnica dla spójnych publicznych eksportów SAP2000 (%)",
          "0,3"
        ],
        [
          "Druga opinia uznana za zgodną do (%)",
          "2"
        ],
        [
          "Druga opinia uznana za bliską do (%)",
          "5"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Przez plik albo na żywo"
    },
    {
      "k": "p",
      "t": "Każda wymiana przechodzi przez jeden model w jednostkach SI, a to, czego nie da się przenieść, jest wypisywane, zanim cokolwiek zostanie zastąpione. Ze Stabileo Connect, małym programem dla Windows działającym obok Twoich programów, połączenie jest na żywo: aktualizacja wprowadza tylko zaakceptowane zmiany, w jednym kroku cofania."
    },
    {
      "k": "p",
      "t": "Integracje są w wersji beta i są bezpłatne, dopóki sprawdzamy każdą z prawdziwymi programami."
    },
    {
      "k": "link",
      "slug": "/integrations",
      "t": "Wszystkie programy, jak działa każde połączenie i co jest planowane:"
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Jak sprawdzamy wyniki solvera:"
    }
  ]
};

export default body;
