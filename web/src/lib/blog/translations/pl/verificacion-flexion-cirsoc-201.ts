import type { PostBody } from '../../types';
import { minimumSteelExampleRows, flexureExampleRows, flexureExampleSteps } from '../../flexure-example';

const body: PostBody = {
  "title": "Sprawdzenie na zginanie według CIRSOC 201 krok po kroku",
  "excerpt": "Prawie każdy pamięta φMn ≥ Mu. To ostatni wiersz sprawdzenia, a nie samo sprawdzenie. Wynik rozstrzyga się wcześniej, a jeden z tych kroków może obniżyć φ poniżej 0,9.",
  "blocks": [
    {
      "k": "p",
      "t": "Większość osób pamięta sprawdzenie na zginanie jako jedną nierówność: φMn ≥ Mu. To prawda i jest to ostatni wiersz. To, co rozstrzyga wynik, dzieje się wcześniej, w krokach, którym rzadko poświęca się uwagę, bo wyglądają na formalność."
    },
    {
      "k": "p",
      "t": "Oto co moduł CIRSOC 201 w Stabileo zwraca dla belki 20×40 cm z betonu H-25, ze stali fy 420, z otuliną 25 mm i strzemionami 8 mm, pod momentem 60 kN·m:"
    },
    {
      "k": "ol",
      "items": flexureExampleSteps("Zbrojenie rozciągane: 2 Ø20 (6,28 cm²)")
    },
    {
      "k": "p",
      "t": "Dziesięć kroków. Dziesiąty to ten, który wszyscy pamiętają. O wyniku decydują trzeci i dziewiąty."
    },
    {
      "k": "h",
      "t": "Krok 3: minimum jest miarodajne częściej, niż się wydaje"
    },
    {
      "k": "p",
      "t": "Artykuł 9.6.1.2 wymaga minimalnego zbrojenia na zginanie równego większej z wartości 0,25·√f'c/fy·bw·d i 1,4/fy·bw·d. Zwykle traktuje się je jako dolną granicę, której prawie nigdy się nie osiąga. W belkach budynków mieszkalnych osiąga się ją bez przerwy. Użyj MPa dla obu wytrzymałości. As,min ma te same jednostki pola co bw·d."
    },
    {
      "k": "table",
      "caption": "Ta sama belka 20×40 z betonu H-25 pod rosnącymi momentami: co decyduje o zbrojeniu.",
      "head": [
        "Mu [kN·m]",
        "As z nośności [cm²]",
        "As,min [cm²]",
        "Miarodajne"
      ],
      "rows": minimumSteelExampleRows("minimum", "nośność", ",")
    },
    {
      "k": "p",
      "t": "Punkt przecięcia wypada przy Mu = 31,1 kN·m. Ten przykład stosuje §9.6.1.2. Wyjątek z §9.6.1.3 ma zastosowanie tylko wtedy, gdy każdy przekrój ma co najmniej 4/3 zbrojenia wymaganego tam z obliczeń. Zanim zacznie się dyskutować o zbrojeniu belki, warto wiedzieć, po której stronie punktu przecięcia się ona znajduje."
    },
    {
      "k": "h",
      "t": "Minimum rzadko zależy od betonu"
    },
    {
      "k": "p",
      "t": "Z dwóch wyrażeń w artykule to z √f'c przewyższa drugie dopiero przy dość wytrzymałym betonie."
    },
    {
      "k": "table",
      "caption": "Dwa wyrażenia na minimum dla fy 420, w promilach.",
      "head": [
        "Beton",
        "0.25·√f'c/fy",
        "1.4/fy",
        "Miarodajne"
      ],
      "rows": [
        [
          "H-20",
          "2.6620",
          "3.3333",
          "1.4/fy"
        ],
        [
          "H-25",
          "2.9762",
          "3.3333",
          "1.4/fy"
        ],
        [
          "H-30",
          "3.2603",
          "3.3333",
          "1.4/fy"
        ],
        [
          "H-35",
          "3.5215",
          "3.3333",
          "√f'c"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Punkt przecięcia wypada przy f'c = 31,36 MPa. W całym zakresie stosowanym w budownictwie mieszkaniowym (H-20, H-25, H-30) minimalne zbrojenie nie zależy od betonu: wynika z 1,4/fy i z niczego więcej. Przejście z H-20 na H-30 nie zmniejsza minimum ani o jeden centymetr kwadratowy."
    },
    {
      "k": "h",
      "t": "Krok 9: φ nie jest automatycznie równe 0,9"
    },
    {
      "k": "p",
      "t": "Współczynnika redukcji nośności uczy się jako 0,90 dla zginania, a potem traktuje się go jak stałą. Nie jest stałą. Wynika z odkształcenia stali rozciąganej w stanie granicznym nośności i moduł mówi to w kroku 9: εt ≥ 5‰ → przekrój z przewagą rozciągania → φ = 0,90. Jeśli do przekroju doda się więcej stali, εt maleje, a razem z nim φ."
    },
    {
      "k": "table",
      "caption": "Ta sama belka, za każdym razem bardziej obciążona. εt i φ pochodzą z kroków 8 i 9.",
      "head": [
        "Mu [kN·m]",
        "Zbrojenie",
        "εt [‰]",
        "φ",
        "φMn [kN·m]",
        "Ciągliwość"
      ],
      "rows": flexureExampleRows("Spełnia", "Nie spełnia")
    },
    {
      "k": "p",
      "t": "Przekrój z 2 Ø32 nie spełnia warunku: jego odkształcenie rozciągające jest mniejsze od wymaganego minimum. Zmniejszone φ nie zapewnia spełnienia warunku ciągliwości. Przeprojektuj przekrój lub jego zbrojenie."
    },
    {
      "k": "quote",
      "t": "Przekrój z 2 Ø32 nie spełnia warunku: jego odkształcenie rozciągające jest mniejsze od wymaganego minimum. Zmniejszone φ nie zapewnia spełnienia warunku ciągliwości. Przeprojektuj przekrój lub jego zbrojenie."
    },
    {
      "k": "h",
      "t": "Po co dodaje się zbrojenie ściskane"
    },
    {
      "k": "p",
      "t": "Zbrojenie ściskane może być potrzebne na granicy ciągliwości. Nie czekaj, aż odkształcenie stali rozciąganej spadnie poniżej odkształcenia uplastycznienia; sprawdź przeprojektowany przekrój przy rzeczywistych położeniach prętów."
    },
    {
      "k": "p",
      "t": "Zbrojenie ściskane służy więc do przywrócenia przekrojowi ciągliwości i odzyskania współczynnika. Nośność przychodzi potem, jako skutek."
    },
    {
      "k": "note",
      "t": "Zbrojenie ściskane może być potrzebne na granicy ciągliwości. Nie czekaj, aż odkształcenie stali rozciąganej spadnie poniżej odkształcenia uplastycznienia; sprawdź przeprojektowany przekrój przy rzeczywistych położeniach prętów."
    },
    {
      "k": "h",
      "t": "Wypróbuj to na rzeczywistej belce"
    },
    {
      "k": "p",
      "t": "Poniżej jest model: swobodnie podparta belka o rozpiętości 5 m, 20×40, H-25, z obciążeniem stałym 12 kN/m i obciążeniem użytkowym 8 kN/m oraz ciężarem własnym. Otwiera się w procesie wymiarowania PRO, z CIRSOC 201 jako obowiązującą normą projektową."
    },
    {
      "k": "img",
      "base": "blog/cirsoc-201-beam",
      "w": 1600,
      "h": 1000,
      "alt": "Panel wymiarowania Stabileo PRO z zaznaczoną belką 20×40.",
      "caption": "Ten zrzut ekranu pochodzi sprzed poprawki dotyczącej podparcia. Przykład interaktywny poniżej pokazuje aktualny wynik."
    },
    {
      "k": "embed",
      "mode": "pro",
      "query": "example=rc-beam-flexure&proTab=design",
      "label": "Belka w Stabileo, w procesie wymiarowania PRO. Jeśli wymiarowanie jest wyłączone, naciśnij w komunikacie „Włącz wymiarowanie na tę wizytę”. Trzy przyciski, w tej kolejności: „Wyznacz siły obliczeniowe”, „Oblicz wymagane zbrojenie” i „Wymiaruj…”. Tylko trzeci dobiera pręty, a dopóki nie ma prętów, nie ma czego sprawdzać: tabela pokazuje „bez zbrojenia”. Przęsło 5 m jest zamodelowane jako dwa elementy; oba spełniają warunek przy D/C = 0,91. Miarodajne jest dodatnie zginanie w przęśle (My+). Zmień obciążenie i uruchom ponownie. Wymiarowanie normowe w PRO jest wciąż rozwijane; zaimplementowaną i przetestowaną częścią jest moduł betonowy."
    },
    {
      "k": "h",
      "t": "W skrócie"
    },
    {
      "k": "ol",
      "items": [
        "Przed wymiarowaniem sprawdź, czy moment jest powyżej, czy poniżej punktu przecięcia z minimum. Poniżej niego zbrojenie jest już przesądzone.",
        "Od H-20 do H-30 minimum nie zależy od betonu. Wynika z 1,4/fy.",
        "φ zależy od εt: zawsze odczytuj je razem.",
        "Jeśli pojawia się zbrojenie ściskane, to dlatego, że przekrój stracił ciągliwość, a nie dlatego, że brakuje mu nośności."
      ]
    },
    {
      "k": "note",
      "t": "Przelicz wysokość użyteczną dla każdej wybranej średnicy prętów. Tabela nośności jest sprawdzana względem aktualnego silnika; sama nośność nie stanowi pełnego sprawdzenia."
    }
  ]
};

export default body;
