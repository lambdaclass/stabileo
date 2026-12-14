import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Bredt czy Saint-Venant: która teoria skręcania ma zastosowanie i ile kosztuje zły wybór",
  "excerpt": "Dla czterech rur kołowych z tabeli Bredt zaniża dokładne szczytowe naprężenie na powierzchni zewnętrznej τₒ. Porównanie ze średnią na grubości ścianki ma inny mianownik. Przypadek 15% leży poza założeniem cienkościenności.",
  "blocks": [
    {
      "k": "p",
      "t": "Naprężenie styczne od skręcania dają trzy różne wzory. Dla tego samego przekroju mogą różnić się o rzędy wielkości, a to, który ma zastosowanie, zależy od rodzaju ścianki przekroju."
    },
    {
      "k": "p",
      "t": "Dla rury kołowej Saint-Venant i Cauchy się pokrywają. Bredt może zaniżać szczyt zewnętrzny i zawyżać średnią na grubości ścianki."
    },
    {
      "k": "h",
      "t": "Trzy wzory"
    },
    {
      "k": "ul",
      "items": [
        "Cauchy, τ = T·r / Iₚ. Tylko przekroje kołowe, a dla nich jest dokładny: to jedyny przypadek, w którym przekroje płaskie pozostają płaskie. Naprężenie rośnie liniowo z promieniem, od minimum na licu wewnętrznym do maksimum na licu zewnętrznym.",
        "Bredt, τ = T / (2·Aₘ·t). Dla pojedynczej zamkniętej komórki cienkościennej. Moment skręcający jest przenoszony przez strumień naprężeń stycznych krążący wokół objętego pola. Aₘ to pole objęte linią środkową ścianki, a nie jej licem zewnętrznym; mylenie tych dwóch pól to częsty błąd.",
        "Saint-Venant, τmax ≈ |T|·t / J, gdzie J = (1/3)·Σb·t³. Dla otwartych przekrojów cienkościennych. Bez zamkniętej drogi strumień musi zawracać w obrębie grubości, dlatego grubość występuje w trzeciej potędze."
      ]
    },
    {
      "k": "note",
      "t": "Teorię Saint-Venanta często przedstawia się jako „teorię przekrojów otwartych”, ale jest to teoria ogólna, a dwie pozostałe są jej szczególnymi przypadkami o rozwiązaniach w postaci zamkniętej. Dla przekroju kołowego jej rozwiązanie pokrywa się dokładnie z rozwiązaniem Cauchy’ego, ponieważ symetria kołowa sprawia, że przekrój się nie spacza. Dla pojedynczej cienkościennej komórki zamkniętej wzór Bredta przybliża jej rozwiązanie."
    },
    {
      "k": "h",
      "t": "Szczyt zewnętrzny i średnia na grubości ścianki"
    },
    {
      "k": "p",
      "t": "Dla rury kołowej dokładne naprężenie styczne zmienia się liniowo z promieniem. Bredt przybliża średnią w cienkiej ściance. Tabela porównuje to przybliżenie z dokładnym naprężeniem na powierzchni zewnętrznej, τₒ."
    },
    {
      "k": "table",
      "caption": "Rura kołowa: o ile wzór Bredta daje mniej niż wartość dokładna, w zależności od względnej grubości ścianki.",
      "head": [
        "t / rₘ",
        "Przykład (rₘ = 50 mm)",
        "τ Bredt / τ dokładne",
        "Zaniżenie wg Bredta"
      ],
      "rows": [
        [
          "0.05",
          "ścianka 2,5 mm",
          "0.976",
          "2.4 %"
        ],
        [
          "0.10",
          "ścianka 5,0 mm",
          "0.955",
          "4.5 %"
        ],
        [
          "0.20",
          "ścianka 10,0 mm",
          "0.918",
          "8.2 %"
        ],
        [
          "0.50",
          "ścianka 25,0 mm",
          "0.850",
          "15.0 %"
        ]
      ]
    },
    {
      "k": "p",
      "t": "We wszystkich czterech przypadkach Bredt daje wynik zaniżony. Dla rury ze ścianką 5 mm i średnim promieniem 50 mm, którą zwykła reguła praktyczna nadal uznaje za cienkościenną, rzeczywiste naprężenie jest o 4,7% większe od obliczonego. Przy ściance 10 mm o 8,9%."
    },
    {
      "k": "quote",
      "t": "Przy t/rₘ = 0,50: Bredt/τₒ = 0,85 i Bredt/τmean = 1,0625."
    },
    {
      "k": "p",
      "t": "Różnica 4,5% nie rzuca się w oczy przy sprawdzeniu, więc pręt, który nie spełnia warunku, może wyglądać tak, jakby go spełniał."
    },
    {
      "k": "img",
      "base": "blog/torsion-tube",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo Basic ze wspornikiem z rury CHS 105×5 pod momentem skręcającym 1 kN·m. Panel przekroju jest otwarty na skręcaniu: T = 1,00 kN·m, τmax = 13,34 MPa, J = 393,7 cm⁴, z etykietą „Przekrój kołowy: dokładnie”, a pod nią trzy teorie, zaczynając od Saint-Venanta.",
      "caption": "Rura z tabeli w Stabileo: 13,34 MPa, a poniżej każda teoria ze swoim wzorem."
    },
    {
      "k": "embed",
      "query": "example=torsion-tube&inspect=1&open=torsion",
      "label": "Ta sama rura w Stabileo: wspornik CHS 105×5 pod momentem skręcającym 1 kN·m. Panel otwiera się na skręcaniu i pokazuje Cauchy 13,34 MPa oraz Bredt 12,73 MPa, czyli 95% z tabeli powyżej. Przesuń punkt lub zmień przekrój, a wszystkie trzy wartości się zaktualizują."
    },
    {
      "k": "h",
      "t": "Otwarcie ścianki zmienia rząd wielkości"
    },
    {
      "k": "p",
      "t": "Między nakładającymi się teoriami różnica wynosi kilka procent. Między ścianką zamkniętą a otwartą są to rzędy wielkości. Weźmy rurę kwadratową 100×100 mm ze ścianką 5 mm i przetnijmy ją wzdłużnie: zachowuje pole przekroju, ciężar i prawie całą sztywność na zginanie."
    },
    {
      "k": "table",
      "caption": "Ta sama rura kwadratowa 100×100×5, zamknięta i z wzdłużnym rozcięciem, pod momentem skręcającym 1 kN·m.",
      "head": [
        "",
        "Zamknięta",
        "Rozcięta",
        "Krotność"
      ],
      "rows": [
        [
          "J [mm⁴]",
          "4,286,875",
          "15,833",
          "271"
        ],
        [
          "τ [MPa]",
          "11.08",
          "315.79",
          "29"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Sztywność na skręcanie spada 271 razy, a naprężenie rośnie 29 razy. Ceownik i rura kwadratowa o tym samym ciężarze zachowują się przy skręcaniu zupełnie inaczej."
    },
    {
      "k": "note",
      "t": "Skrępowane spaczenie może wprowadzać podłużne naprężenia normalne i redystrybuować ścinanie."
    },
    {
      "k": "h",
      "t": "Co Stabileo z tym robi"
    },
    {
      "k": "p",
      "t": "Stabileo pokazuje wszystkie trzy, każdą z jej wzorem, składnikami i wartością. Te, które nie mają zastosowania, też są pokazane, wraz z uzasadnieniem. A gdy dwie są ważne dla tego samego przekroju, pokazuje różnicę między nimi, zamiast po cichu wybierać jedną."
    },
    {
      "k": "p",
      "t": "Środek ciężkości, środek ścinania i rdzeń przekroju są traktowane tak samo: obliczane krok po kroku, na widoku, na rzeczywistym wielokącie przekroju, a nie ze wzoru dla każdego kształtu."
    },
    {
      "k": "note",
      "t": "Aby to zobaczyć, otwórz edytor, narysuj lub wybierz pręt i przejdź do Zaawansowane → Analiza przekroju → Skręcanie. Dla rury kołowej zobaczysz obok siebie Cauchy’ego i Bredta, z procentową różnicą między nimi. Dla ceownika zobaczysz Bredta oznaczonego jako niemający zastosowania, wraz z uzasadnieniem."
    },
    {
      "k": "h",
      "t": "W skrócie"
    },
    {
      "k": "ol",
      "items": [
        "Czy ścianka tworzy pojedynczą cienkościenną komórkę zamkniętą? Bredt, z Aₘ mierzonym na linii środkowej. Przekrój wielokomórkowy wymaga strumienia naprężeń stycznych każdej komórki.",
        "Czy jest otwarta? Saint-Venant, a grubość występuje w trzeciej potędze: miarodajna jest najgrubsza ścianka.",
        "Czy jest kołowa? Użyj dokładnego rozwiązania kołowego. Porównaj oszacowanie Bredta z wymaganym naprężeniem w interesującym miejscu ścianki.",
        "Czy spaczenie jest skrępowane? Wtedy sam Saint-Venant nie wystarczy."
      ]
    },
    {
      "k": "p",
      "t": "Tak czy inaczej, zapisuj obok wartości, której teorii użyłeś."
    },
    {
      "k": "link",
      "slug": "bars-or-finite-elements",
      "t": "To samo pytanie (która teoria ma zastosowanie i ile kosztuje zły wybór) pojawia się przy wyborze między prętami a elementami skończonymi:"
    },
    {
      "k": "note",
      "t": "Wartości w tym wpisie pochodzą z rozwiązań w postaci zamkniętej dla podanych przekrojów: rury kołowej z Aₘ na linii środkowej oraz rury kwadratowej 100×100×5 z J dla przekroju zamkniętego według Bredta i J dla przekroju otwartego według Saint-Venanta. Możesz je odtworzyć w Stabileo dla tych samych przekrojów."
    }
  ]
};

export default body;
