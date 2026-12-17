import { courseMethodCounts } from '../../posts/course-method-counts';
import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Ucz się analizy konstrukcji krok po kroku w Stabileo Basic",
  "excerpt": "Basic ma teraz kurs: wybierz metodę, a aplikacja rozwiąże twoją konstrukcję albo przykład krok po kroku, jak na papierze. Statyka, linie wpływu, II rząd, analiza plastyczna i dynamika. Za darmo.",
  "blocks": [
    {
      "k": "p",
      "t": "Programy do analizy podają wszystkie wyniki naraz. Nauka wymaga czegoś odwrotnego: widzenia, skąd pochodzi każda liczba, w kolejności, w jakiej liczy się ją na tablicy. Tym jest „Wyjaśnione krok po kroku”, kurs, który działa teraz w Stabileo Basic. Wybierasz metodę, aplikacja stosuje ją do twojej konstrukcji i przeprowadza ją krok po kroku, z równaniami, rysunkami i liczbami tego modelu, a na końcu porównuje wynik z metodą macierzową."
    },
    {
      "k": "p",
      "t": "Kurs napisał Bautista Chesta, inżynier budownictwa (FIUBA), i obejmuje on sześć działów: wspólną podstawę, statykę i metody klasyczne, linie wpływu, II rząd i wyboczenie, analizę plastyczną oraz dynamikę. Jest darmowy, jak całe Basic: otwiera się w przeglądarce, bez instalacji i bez konta, a teksty są po hiszpańsku, angielsku, portugalsku, niemiecku, francusku i turecku."
    },
    {
      "k": "h",
      "t": "Jak go otworzyć"
    },
    {
      "k": "ol",
      "items": [
        "Wejdź na stabileo.com/app/basic.",
        "Naciśnij Zaawansowane. Na telefonie przycisk jest na dolnej wstążce.",
        "W sekcji „Odkrywaj i ucz się” naciśnij Wyjaśnione krok po kroku. Otworzy się katalog metod pogrupowanych według tematów.",
        "Każda metoda mówi, jaka musi być konstrukcja, żeby ją wypróbować, i czy twój model się kwalifikuje; ? wyjaśnia, co robi. „Otwórz przykład” wczytuje model, który się kwalifikuje, i otwiera metodę; „Otwórz” stosuje ją do modelu na ekranie.",
        "Dalej i Wstecz przechodzą między krokami, a numerowane karty przeskakują do wybranego kroku. Przycisk Metody wraca do katalogu."
      ]
    },
    {
      "k": "img",
      "base": "blog/course-catalog",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo Basic z katalogiem „Wyjaśnione krok po kroku” otwartym w panelu bocznym: metody w grupach metoda przemieszczeń, metoda sił i belki ciągłe, każda z opisem, jaka musi być konstrukcja, oraz przyciskami Otwórz i Otwórz przykład.",
      "caption": "Katalog: każda metoda mówi, czego potrzebuje model, i ma przykład, który to spełnia."
    },
    {
      "k": "note",
      "t": "Wyjaśnione metody działają na modelach płaskich. W obszarze pracy 3D otwierają się tylko dwa kreatory, metody przemieszczeń i metody sił; „Otwórz przykład” przy każdej innej metodzie najpierw przełącza z powrotem na model płaski."
    },
    {
      "k": "h",
      "t": "Statyka, metoda sił i metoda przemieszczeń"
    },
    {
      "k": "p",
      "t": "To największy dział: belki ciągłe z równaniem trzech momentów i rozdziałem momentów, ramy klasyczną metodą przemieszczeń, rozdziałem momentów z przesuwem i bez przesuwu węzłów oraz metodą przemieszczeń, kratownice metodą równoważenia węzłów, metodą przekrojów (Rittera) i z macierzą zgodności, a także ugięcia przez dwukrotne całkowanie, metodą pól wykresu momentów, pracy wirtualnej i Castigliano. Stopień statycznej niewyznaczalności liczy się wszędzie tak samo (GH = 3·m + r − 3·n − c dla ramy płaskiej, GH = m + r − 2·n dla kratownicy), z uwzględnieniem przegubów wewnętrznych i z rozróżnieniem zewnętrznej i wewnętrznej statycznej niewyznaczalności."
    },
    {
      "k": "p",
      "t": "W metodzie sił wybierasz układ podstawowy: zwalniasz podpory lub końce prętów, aż niewiadomych nadliczbowych będzie tyle, ile wynosi stopień niewyznaczalności, a jeśli twój wybór pozostawia mechanizm, aplikacja wyjaśnia dlaczego, zamiast go rozwiązywać. Następnie przechodzi przez dziewięć kroków, z uwzględnieniem sztywności osiowej lub bez niej, z prętami i sprężynami rozpisanymi wyraz po wyrazie. Praca wirtualna pozwala obliczyć przemieszczenia, obroty i przemieszczenia względne, także ze sprężynami, osiadaniami i temperaturą. Aby wypróbować: Przykłady → Rama portalowa, Zaawansowane → Wyjaśnione krok po kroku → Metoda sił → Otwórz."
    },
    {
      "k": "img",
      "base": "blog/course-force-method",
      "w": 1600,
      "h": 1000,
      "alt": "Kreator metody sił na przykładzie Rama portalowa, w kroku układu podstawowego: trzy reakcje prawej podpory są zwolnione, a aplikacja wymienia trzy wybrane niewiadome nadliczbowe.",
      "caption": "Metoda sił: wybierasz układ podstawowy, a aplikacja mówi ci, czy wybór działa."
    },
    {
      "k": "h",
      "t": "Linie wpływu"
    },
    {
      "k": "p",
      "t": "Przykłady → Belka ciągła, następnie Zaawansowane → Linia wpływu i dotknij przekroju belki. Dostępne są linie dla reakcji, momentu, siły poprzecznej, siły podłużnej, przemieszczeń i obrotów, w dowolnym przekroju, łącznie z końcami prętów, a przekrój można później przesunąć. Panel obciąża linię obciążeniem stałym g, obciążeniem użytkowym q i siłą skupioną P dla jej ekstremów, rysuje obwiednię wzdłuż pręta i otwiera wyjaśnienie krok po kroku z rysunkami Müllera-Breslaua. „Przypadki obciążenia i obwiednie” znajduje największe i najmniejsze efekty. Linia wpływu momentu jest dodatnia tam, gdzie rozciąga dolne włókna, tak jak wykres statyczny."
    },
    {
      "k": "img",
      "base": "blog/course-influence",
      "w": 1600,
      "h": 1000,
      "alt": "Przykład Belka ciągła z obwiednią momentów uzyskaną przez obciążenie linii wpływu, na czerwono maksimum, na niebiesko minimum, oraz panel obciążający linię momentu 2 m od lewej podpory przy g = 10 i q = 5 kN/m: maksimum 20,00 kN·m i minimum 10,00 kN·m, każde potwierdzone bezpośrednim obliczeniem.",
      "caption": "Linia wpływu momentu obciążona dla jej ekstremów i obwiednia wzdłuż belki."
    },
    {
      "k": "h",
      "t": "II rząd i wyboczenie"
    },
    {
      "k": "p",
      "t": "Przy obciążonej ramie: Zaawansowane → P-Δ (II rzędu) lub Pcr (Euler). W sekcji „Sposób obliczania” wybierasz metodę: funkcje stateczności φ, macierz geometryczną lub macierz cięciwy (P/L), oraz liczbę elementów na pręt. P-Δ pokazuje swoje iteracje, a B₂ = 1/(1 − 1/λ₁) pochodzi z wyboczenia tego samego modelu przy tej samej dyskretyzacji i jest pokazywane obok wzmocnienia przemieszczenia w węźle, który w analizie I rzędu przemieszcza się najbardziej. Wyboczenie domyślnie używa czterech elementów na pręt, a gdy dyskretyzacja nie może odwzorować mnożnika, odrzuca go zamiast go podawać. W katalogu grupa „II rząd i wyboczenie” ma ramę przygotowaną dla wszystkich czterech metod."
    },
    {
      "k": "h",
      "t": "Analiza plastyczna"
    },
    {
      "k": "p",
      "t": "Przykłady → Rama portalowa, następnie Zaawansowane → Zniszczenie plastyczne. Dział jest napisany: każdy krok obciążenia, krzywa λ–przemieszczenie, obroty plastyczne, mechanizm narysowany na modelu i sprawdzony pracą wirtualną oraz mechanizm, który wybierasz, dotykając miejsc przegubów. Jego wyniki są na razie wstrzymane. Odkryliśmy, że stojąca za nim analiza graniczna może dać mnożnik zniszczenia różniący się nawet 4,6 raza, gdy pręty zostaną przenumerowane lub odwrócone albo zmienią się jednostki (#758). Dopóki nie zostanie to poprawione, panel o tym informuje i podaje link do zgłoszenia, a metody statyczna i kinematyczna w katalogu są wyłączone z tego samego powodu: brak liczby jest lepszy niż liczba, która zależy od tego, jak narysowano model."
    },
    {
      "k": "img",
      "base": "blog/course-plastic",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo Basic z przykładem Rama portalowa i wybranym Zaawansowane → Zniszczenie plastyczne: nie widać krzywej ani mechanizmu; komunikat w ramce mówi, że wyniki są wstrzymane, ponieważ mnożnik zniszczenia plastycznego 2D może zmienić się nawet 4,6 raza w zależności od numeracji, kierunku prętów lub jednostek, i podaje link do zgłoszenia #758.",
      "caption": "Zniszczenie plastyczne ramy portalowej, wstrzymane do czasu poprawienia #758."
    },
    {
      "k": "h",
      "t": "Dynamika"
    },
    {
      "k": "p",
      "t": "Zaawansowane → Dynamika otwiera panel dynamiki. Układ o jednym stopniu swobody jest pobierany z modelu, z jego drganiami swobodnymi i odpowiedzią wymuszoną na obciążenie harmoniczne; układ o wielu stopniach swobody jest rozwiązywany przez superpozycję modalną, łącznie z budynkiem ścinanym. Modele mas, skupionych lub konsystentnych i z kondensacją, są porównywane z częstotliwościami silnika, a w węzłach można umieszczać masy skupione z ich bezwładnością obrotową, której używa też analiza modalna. W grupie katalogu „Dynamika budowli” „Otwórz przykład” wczytuje słup z masą na końcu, dwukondygnacyjną ramę ścinaną albo, dla masy rozłożonej, wspornik."
    },
    {
      "k": "img",
      "base": "blog/course-dynamics",
      "w": 1600,
      "h": 1000,
      "alt": "Wspornikowy słup z masą na końcu i panel dynamiki otwarty na układzie o jednym stopniu swobody pobranym z modelu: k = 2250 kN/m, m = 5 t, ω = 21,21 rad/s, tłumione drgania swobodne i odpowiedź na siłę harmoniczną z jej współczynnikiem β.",
      "caption": "Jeden stopień swobody: słup z masą na końcu pod siłą harmoniczną."
    },
    {
      "k": "h",
      "t": "Wszystko w katalogu"
    },
    {
      "k": "table",
      "caption": "Metody w „Wyjaśnione krok po kroku” według grup, w kolejności katalogu.",
      "head": [
        "Grupa",
        "Liczba",
        "Metody"
      ],
      "rows": [
        [
          "Metoda przemieszczeń",
          courseMethodCounts.stiffness,
          "Metoda macierzowa jako kreator; Galerkin"
        ],
        [
          "Metoda sił",
          courseMethodCounts.flexibility,
          "Metoda sił jako kreator"
        ],
        [
          "Belki ciągłe",
          courseMethodCounts.continuous,
          "Trzy momenty (Clapeyron); rozdział momentów (Hardy Cross)"
        ],
        [
          "Ramy",
          courseMethodCounts.frames,
          "Niewiadome kinematyczne; rozdział momentów bez przesuwu i z przesuwem; klasyczna metoda przemieszczeń"
        ],
        [
          "Kratownice",
          courseMethodCounts.trusses,
          "Równoważenie węzłów; przekroje (Ritter); macierz zgodności"
        ],
        [
          "Odkształcenia i energia",
          courseMethodCounts.deformation,
          "Dwukrotne całkowanie; metoda pól wykresu momentów; praca wirtualna; Castigliano; siły wewnętrzne metodą przekrojów"
        ],
        [
          "Linie wpływu",
          courseMethodCounts.influence,
          "Linia wpływu"
        ],
        [
          "II rząd i wyboczenie",
          courseMethodCounts.secondOrder,
          "II rząd z funkcjami φ i z macierzą geometryczną; wyboczenie przez liczbę postaci i przez wartości własne"
        ],
        [
          "Analiza plastyczna",
          courseMethodCounts.plastic,
          "Metoda kinematyczna; metoda statyczna (obie wstrzymane do czasu poprawienia #758)"
        ],
        [
          "Dynamika budowli",
          courseMethodCounts.dynamics,
          "Jeden stopień swobody; wiele stopni przez rozkład modalny; masa rozłożona"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Jeśli uczysz konstrukcji, możesz używać kursu na zajęciach w obecnej postaci: model udostępnia się linkiem, a każdy student otwiera go we własnej przeglądarce, we własnym języku. Jeśli jakiś krok jest niejasny albo liczba nie zgadza się z tą, którą otrzymujesz ręcznie, napisz do nas: właśnie to musimy wiedzieć."
    },
    {
      "k": "link",
      "slug": "conceptual-side-advanced-tools",
      "t": "Inne narzędzie stworzone z myślą o zajęciach, analiza kinematyczna, która wyjaśnia, dlaczego konstrukcja jest mechanizmem:"
    }
  ]
};

export default body;
