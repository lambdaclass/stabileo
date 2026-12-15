import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Prezentacja Stabileo na 29. Argentyńskich Dniach Inżynierii Konstrukcyjnej",
  "excerpt": "18 września zaprezentowaliśmy w Córdobie referat 86N: agenta obliczeń konstrukcyjnych, który proponuje zmiany, a każdą liczbę pozostawia zweryfikowanemu solwerowi. Co pokazaliśmy, dlaczego agenta trzeba oddzielić od obliczeń i z czym wróciliśmy.",
  "blocks": [
    {
      "k": "p",
      "t": "29. Argentyńskie Dni Inżynierii Konstrukcyjnej (JAIE) odbyły się w Córdobie od 16 do 18 września, zorganizowane przez Asociación de Ingenieros Estructurales. Ostatniego dnia zaprezentowaliśmy referat 86N „Opracowanie agenta obliczeń konstrukcyjnych opartego na zweryfikowanym solwerze”, autorstwa Bautisty Chesty, Raúla Bertero, Federica Carronego i Diega Kingstona, w sesji poświęconej sztucznej inteligencji w inżynierii lądowej."
    },
    {
      "k": "photo",
      "src": "jaie-2026-talk",
      "w": 1600,
      "h": 1200,
      "alt": "Bautista Chesta przemawia do publiczności; na ekranie rama o czterech polach z jedną belką zakreśloną na czerwono i tytuł „Konstrukcja jest obliczana ponownie”.",
      "caption": "Prezentacja referatu 86N. Na ekranie moment, w którym belka przestaje spełniać warunek, a cały model jest obliczany ponownie."
    },
    {
      "k": "h",
      "t": "Co pokazaliśmy"
    },
    {
      "k": "p",
      "t": "Referat opiera się na jednej regule architektonicznej: agent AI interpretuje to, o co prosi inżynier, i proponuje akcje, ale każda liczba pochodzi z solwera i modułów CIRSOC, których agent nie może zmieniać. Nazywamy to granicą determinizmu."
    },
    {
      "k": "p",
      "t": "W wystąpieniu pokazaliśmy to na żelbetowej ramie portalowej, która nie spełnia warunku. Agent proponuje wyższą belkę, solwer ponownie oblicza cały model, a sprawdzenie według CIRSOC 201 jest przeliczane na nowej konstrukcji: stosunek siły obliczeniowej do nośności spada z 1,10 do 0,97. Artykuł odtwarza to sprawdzenie ręcznie, krok po kroku."
    },
    {
      "k": "p",
      "t": "Drugim przypadkiem był budynek o czterech polach i trzech kondygnacjach z jednym usuniętym słupem. Część belek przestaje spełniać warunki, ich przekroje są zmieniane i wszystkie pręty znów je spełniają, a solwer na każdym kroku oblicza cały model."
    },
    {
      "k": "h",
      "t": "Dlaczego granica jest potrzebna"
    },
    {
      "k": "p",
      "t": "Aby to pokazać, piętnaście razy zadaliśmy asystentom AI ogólnego przeznaczenia to samo zapytanie o wymiarowanie wstępne. Zwróciły siedem różnych przekrojów. Najbardziej wymowne jest to, że jedenaście przebiegów zgodziło się co do momentu obliczeniowego, a mimo to zaproponowało sześć różnych przekrojów."
    },
    {
      "k": "table",
      "caption": "To samo zapytanie o wymiarowanie wstępne, powtarzane, oraz rama portalowa poprawiona z pomocą solwera.",
      "head": [
        "Co",
        "Wartość"
      ],
      "rows": [
        [
          "Przebiegi tego samego zapytania",
          "15"
        ],
        [
          "Zwrócone różne przekroje",
          "7"
        ],
        [
          "Stosunek największego pola przekroju do najmniejszego",
          "1.80"
        ],
        [
          "Przebiegi zgodne co do Mu = 207 kN·m",
          "11"
        ],
        [
          "Różne przekroje wśród tych przebiegów",
          "6"
        ],
        [
          "D/C ramy portalowej przed poprawką",
          "1.10"
        ],
        [
          "D/C ramy portalowej po poprawce",
          "0.97"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Z solwerem w tle ten sam model daje za każdym razem tę samą liczbę, a tę liczbę można sprawdzić. Właśnie pod czymś takim chcemy, żeby inżynier mógł się podpisać z pełnym zaufaniem."
    },
    {
      "k": "photo",
      "src": "jaie-2026-backdrop",
      "w": 1152,
      "h": 1320,
      "alt": "Diego Kingston i Bautista Chesta z identyfikatorami autorów przed ścianą sponsorów konferencji.",
      "caption": "Z Diegiem Kingstonem, współautorem artykułu, na konferencji."
    },
    {
      "k": "h",
      "t": "Z czym wróciliśmy"
    },
    {
      "k": "p",
      "t": "Wróciliśmy z kontaktami wśród inżynierów konstruktorów z całego kraju i z zaproszeniem do sieci inżynierów konstruktorów. Rozmawialiśmy też z uczelniami w Córdobie o wykorzystaniu Stabileo na ich zajęciach."
    },
    {
      "k": "p",
      "t": "Pełny artykuł jest dostępny na stabileo.com/paper, a Stabileo działa w przeglądarce bez instalacji."
    },
    {
      "k": "link",
      "slug": "the-determinism-boundary",
      "t": "Streszczenie artykułu z oboma przypadkami i ich liczbami:"
    }
  ]
};

export default body;
