import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Model świata JEPA nie wykazał stałej przewagi nad fizyką, gdy sprawdzanie jest tanie i dokładne",
  "excerpt": "Wytrenowaliśmy model świata JEPA, aby pomagał projektować stalowe kratownice dachowe. Proste oszacowanie fizyczne i szybki solver wypadły podobnie. Co sprawdziliśmy, co zadziałało i gdzie uczenie może jeszcze pomóc.",
  "blocks": [
    {
      "k": "p",
      "t": "JEPA (joint embedding predictive architecture) uczy sieć przewidywać wewnętrzną reprezentację tego, co nastąpi, zamiast każdego szczegółu. Chcieliśmy wiedzieć, czy tak wytrenowany model pomoże programowi projektować lżejsze dachy stalowe. W naszych testach nieco poprawił niektóre przewidywania, ale nie znaleźliśmy stałej przewagi nad prostą fizyką ani nad uczeniem bezpośrednim. Badania zarchiwizowaliśmy i żadna część ich kodu nie trafiła do Stabileo."
    },
    {
      "k": "img",
      "base": "blog/jepa-design-path",
      "w": 1600,
      "h": 1000,
      "alt": "Wykres liniowy masy wbudowanej stali w kilogramach po każdej z 16 zmian w parze kratownic dachowych. Zaczyna się od 9031 kg, osiąga maksimum 9417 kg przy zmianie 6 i kończy na 8847 kg.",
      "caption": "Jedna zapisana ścieżka projektowa: wbudowana stal (kg) po każdej zmianie. Konstrukcja musi najpierw stać się cięższa, zanim stanie się lżejsza. Obciążenia syntetyczne."
    },
    {
      "k": "h",
      "t": "Pytanie"
    },
    {
      "k": "p",
      "t": "Poszukiwanie projektu próbuje wielu małych zmian konstrukcji: grubszej rury, jednego stężenia mniej. Każdą zmianę trzeba sprawdzić. Jeśli wytrenowany model potrafi przewidzieć wynik, można przeznaczyć sprawdzenia na najlepszych kandydatów. Opłaca się to tylko wtedy, gdy przewidywanie jest lepsze od tego, co daje już prosta fizyka, albo gdy sprawdzenie jest kosztowne."
    },
    {
      "k": "h",
      "t": "Jak to sprawdziliśmy"
    },
    {
      "k": "ul",
      "items": [
        "Konstrukcje były syntetycznymi dachami stalowymi z par kratownic, z wygenerowanymi obciążeniami.",
        "Model JEPA uczył się poprawiać oszacowanie fizyczne. Porównaliśmy go z samym oszacowaniem oraz z tą samą poprawką uczoną bezpośrednio na błędzie, bez JEPA.",
        "Dachy testowe nie były używane w treningu.",
        "W porównaniu z JEPA solver Stabileo w języku Rust niezależnie przeliczył ostateczne wybory. W pozostałych badaniach stosowano inne sprawdzenia, opisane w ich raportach."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/tree/research/jepa-trusses-2026-12/AI",
      "label": "Zarchiwizowane badania",
      "t": "Kod, dane i wyniki są zarchiwizowane pod tagiem i nie są rozwijane:"
    },
    {
      "k": "h",
      "t": "Przewidywania prawie się nie poprawiły"
    },
    {
      "k": "p",
      "t": "Fałszywe zaliczenie to niebezpieczny błąd: przewidywanie mówi, że projekt spełnia warunki, a solver mówi, że nie. Na 653 280 kombinacjach zmian JEPA zmniejszył liczbę fałszywych zaliczeń z 7101 do 6924. Ta sama poprawka uczona bezpośrednio zmniejszyła ją do 6907. Obie odrzuciły też nieco więcej poprawnych projektów."
    },
    {
      "k": "table",
      "caption": "Błędne przewidywania na 653 280 kombinacjach",
      "head": [
        "Przewidywanie",
        "Fałszywe zaliczenia",
        "Fałszywe odrzucenia"
      ],
      "rows": [
        [
          "Sama fizyka",
          "7101",
          "1743"
        ],
        [
          "Fizyka + poprawka bezpośrednia",
          "6907",
          "1779"
        ],
        [
          "Fizyka + poprawka JEPA",
          "6924",
          "1831"
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/HYBRID.md#twelve-decisions-with-known-optima",
      "label": "Badanie hybrydowe",
      "t": "Pełne porównanie wraz z próbami kontrolnymi:"
    },
    {
      "k": "h",
      "t": "Bardziej złożone wyszukiwanie też nie pomogło"
    },
    {
      "k": "p",
      "t": "Na 96 nowych dachach, po wspólnym etapie przygotowania, każde wyszukiwanie mogło sprawdzić jeszcze 32 kandydatów na dach. Dwa wyszukiwania korzystały z tych samych przewidywań JEPA: przeszukiwanie drzewa (PUCT, takie jak w AlphaZero) oraz wyszukiwanie „najpierw najlepszy”, które zawsze bierze najbardziej obiecującego kandydata. Drzewo wygrało 1 raz, zremisowało 75 razy i przegrało 20 razy. „Najpierw najlepszy” oszczędził średnio 789,02 kg kupowanej stali z przewidywaniami JEPA i 789,44 kg z samą fizyką. We wcześniejszym teście z 16 sprawdzeniami JEPA oszczędził nieco więcej niż fizyka, 561,08 kg wobec 559,27 kg, ale model kontrolny uczony na przetasowanych celach oszczędził tyle samo."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/HYBRID.md#switching-to-the-tree-when-progress-stalls",
      "label": "Wyniki drzewa i „najpierw najlepszy”",
      "t": "96 dachów, metoda po metodzie:"
    },
    {
      "k": "p",
      "t": "W innym badaniu, na 96 nowych parach kratownic, wyszukiwanie dodawało lub usuwało jedno stężenie naraz, z najwyżej trzema dodatkowymi stężeniami. Ten planista uczył się strategii i nie używał JEPA. Po wypróbowaniu 48 układów prosta reguła oszczędziła średnio nieco więcej stali: zacząć od końca z większą rurą ukośną. Po 24 i 32 układach prowadził wyuczony planista. Znaleźliśmy tę regułę, patrząc, co robi wyuczona strategia."
    },
    {
      "k": "table",
      "caption": "Średnia oszczędność wbudowanej stali na parę po wypróbowaniu 48 układów",
      "head": [
        "Metoda",
        "Oszczędność (kg)"
      ],
      "rows": [
        [
          "Prosta reguła",
          "57,95"
        ],
        [
          "Wyuczony planista",
          "56,66"
        ],
        [
          "Wyuczone przeszukiwanie drzewa",
          "48,26"
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/REWIRE.md#what-the-learned-search-contributed",
      "label": "Badanie stężeń",
      "t": "Jak przesuwają się stężenia i ile kosztowało każde wyszukiwanie:"
    },
    {
      "k": "h",
      "t": "Co zadziałało"
    },
    {
      "k": "p",
      "t": "Pozwolić, by projekt najpierw stał się cięższy. We wcześniejszym teście 160 par kratownic, z najwyżej dwoma dodatkowymi stężeniami, dało się poprawić 43 pary. W 42 z nich każda dopuszczalna droga do lżejszego projektu zaczynała się od dodania stali. Dotyczy to naszych zmian po jednym pręcie i naszej procedury doboru przekrojów."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/REWIRE.md",
      "label": "Najpierw cięższy, potem lżejszy",
      "t": "Drogi i ich maksima:"
    },
    {
      "k": "p",
      "t": "Dokładne wyszukiwanie w dobrej kolejności. Dla hali o rozpiętości 30 m ułożyliśmy 33 układy stężeń według masy i najpierw sprawdzaliśmy ssanie wiatru. Wyszukiwanie znalazło ten sam najlżejszy układ spełniający nasze sprawdzenie wyboczenia globalnego co wypróbowanie wszystkich, przy 6 obliczeniach zamiast 66. Mediana czasu spadła z 1356 ms do 97 ms. Nie używa sieci neuronowej. Osobne sprawdzenie nośności prętów wykluczyło później ten układ, więc prawdziwe wyszukiwanie musi obejmować także to sprawdzenie."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/shed/SPATIAL.md",
      "label": "Wyszukiwanie stężeń hali",
      "t": "Układy i czasy:"
    },
    {
      "k": "p",
      "t": "Kupowanie stali na wiele dachów razem. Wspólne wykorzystanie rur 12 m na 1000 dachów zmniejszyło zamówienie o 239,9 t w porównaniu z osobnymi zamówieniami, a grupy po 16 dachów zachowały 74% tej oszczędności. Zapas ma znaczenie. W tym przebiegu ponowny dobór przekrojów na obciążenie większe o 5% podniósł wspólne zamówienie do 10 088,9 t, wobec 10 089,6 t dla pierwotnych osobnych zamówień. Pochłonęło to prawie całą oszczędność."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/FLEET.md",
      "label": "Badanie wspólnych zamówień",
      "t": "Zamówienia według wielkości grupy i próba z 5%:"
    },
    {
      "k": "p",
      "t": "Uczenie blisko wyboczenia. W późniejszym badaniu inna sieć poprawiała mocniejszy model fizyczny. Nie jest to JEPA. Na dachach bliskich wyboczenia zmniejszyła odsetek błędnych przewidywań (spełnia albo nie) z 1,388% do 0,427%. Przy 12 pełnych sprawdzeniach na dach projekty nie stały się przez to mierzalnie lżejsze. Nasza późniejsza analiza sugeruje, że same sprawdzenia korygują przewidywania."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/shed/EDIT_WORLD.md#results",
      "label": "Sekwencje zmian i wyboczenie",
      "t": "Oba wyniki z przedziałami:"
    },
    {
      "k": "h",
      "t": "Ograniczenia"
    },
    {
      "k": "ul",
      "items": [
        "Większość prętów zamodelowano jako przegubowe na obu końcach, przenoszące tylko siłę osiową. Jeden model hali miał ciągłe pasy, a jedno badanie w przybliżeniu ujmowało podatność połączeń.",
        "Analiza jest liniowa. Obejmuje liniowy współczynnik wyboczenia, ale nie odpowiedź nieliniową.",
        "Żaden projekt nie przeszedł pełnego sprawdzenia normowego, projektowania połączeń ani analizy etapów budowy.",
        "Dachy i obciążenia są syntetyczne. Wyniki dotyczą tych generatorów i tych liczb sprawdzeń."
      ]
    },
    {
      "k": "note",
      "t": "Te projekty są przykładami badawczymi. Nie używaj ich do produkcji ani budowy."
    },
    {
      "k": "h",
      "t": "Gdzie taki model może pomóc"
    },
    {
      "k": "p",
      "t": "Statyczne sprawdzenie tych dachów trwa milisekundy i jest dokładne dla modelu, więc przewidywanie niewiele może oszczędzić. Sądzimy, że uczenie ma większe szanse tam, gdzie sprawdzenie jest wolne albo rzeczywista konstrukcja jest niepewna. Tych przypadków nie sprawdziliśmy:"
    },
    {
      "k": "ul",
      "items": [
        "Analiza nieliniowa i sejsmiczna w dziedzinie czasu, gdzie każde obliczenie jest wolne.",
        "Monitorowanie stanu konstrukcji, gdzie czujniki dają dużo danych i mało przykładów uszkodzeń."
      ]
    },
    {
      "k": "p",
      "t": "Wyszukiwanie stężeń i wspólny rozkrój mogą wrócić jako funkcje Stabileo, zbudowane od nowa na silniku w Rust ze sprawdzeniami normowymi. Do tego czasu pozostają w archiwum."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Jak sprawdzamy wyniki solvera:"
    }
  ]
};

export default body;
