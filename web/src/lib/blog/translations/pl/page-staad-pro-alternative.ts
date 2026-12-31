import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Bezpłatna alternatywa open source dla STAAD.Pro, sprawdzona na jego własnych przykładach",
  "description": "Cztery przykłady STAAD.Pro odtworzone w Stabileo i policzone w obu programach, wartość po wartości: co się zgadza i skąd bierze się każda różnica.",
  "eyebrow": "Alternatywa dla STAAD.Pro",
  "lead": "Stabileo to bezpłatne oprogramowanie open source (AGPL-3.0) do analizy konstrukcji, działające w przeglądarce, bez instalacji, klucza licencyjnego ani konta. Wzięliśmy cztery przykłady dostarczane ze STAAD.Pro, odtworzyliśmy je w Stabileo węzeł po węźle, policzyliśmy w obu programach i porównaliśmy 229 866 wartości. Reakcje, przesunięcia węzłów, siły osiowe, momenty i momenty skręcające zgadzają się w każdym punkcie. Nieliczne pozostałe różnice dotyczą sił tnących i obrotów, a poniżej pokazujemy, skąd bierze się każda z nich: dla siły tnącej wewnątrz przęseł dokładna jest wartość Stabileo. Możesz otworzyć je z tej strony i porównać samodzielnie.",
  "blocks": [
    {
      "k": "h",
      "t": "Cztery przykłady STAAD.Pro policzone w obu programach"
    },
    {
      "k": "p",
      "t": "Każdy przykład został odtworzony skryptem z pliku wejściowego STAAD (.std): ta sama geometria i numeracja, podpory, przeguby, mimośrody i orientacje prętów, materiały, przekroje według podanych charakterystyk, przypadki obciążenia, obciążenia i kombinacje. Obciążenia generowane przez sam STAAD, jak siły sejsmiczne czy obciążenia powierzchniowe już rozłożone na belki, wprowadzono jako obciążenia przyłożone przez STAAD. Następnie oba programy policzyły każdy model, a drugi skrypt porównał każdą wartość: reakcje, przemieszczenie i obrót każdego węzła oraz sześć sił w pręcie w 13 punktach wzdłuż każdego pręta, dla każdego przypadku obciążenia i każdej kombinacji."
    },
    {
      "k": "table",
      "caption": "Stabileo wobec STAAD.Pro na jego przykładach, pomiar z 3 grudnia 2026 r. Tolerancja: 0,5 % dla sił i 1 % dla przemieszczeń, z progami 0,01 kN, 0,05 kN·m, 0,01 mm i 10⁻⁷ rad.",
      "head": [
        "Przykład STAAD.Pro",
        "W Stabileo",
        "Porównane wartości",
        "W granicach tolerancji",
        "Reszta"
      ],
      "rows": [
        [
          "Analysis of a Frame Under Seismic Loads",
          "Walidacja 06: płaska rama stalowa, 5 kondygnacji",
          "2076",
          "2076",
          "Brak"
        ],
        [
          "Steel Framed Warehouse Example",
          "Walidacja 02: lekki magazyn z kratownicami dachowymi",
          "28962",
          "28962",
          "Brak"
        ],
        [
          "Area Loads Example",
          "Walidacja 07: czterokondygnacyjna rama żelbetowa z obciążeniami stropów",
          "18648",
          "18345",
          "277 sił tnących wewnątrz przęseł, gdzie wartość Stabileo zgadza się z dokładną, a STAAD odbiega do 1,8 %; 26 obrotów węzłów różniących się o mniej niż 0,7 mikroradiana"
        ],
        [
          "Cabled stayed Tower Example",
          "Walidacja 05: maszt kratowy z odciągami",
          "180180",
          "179604",
          "576 sił tnących w odciągach pracujących tylko na rozciąganie, gdzie STAAD podaje siłę tnącą bez towarzyszącego jej momentu"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Różnice, jedna po drugiej"
    },
    {
      "k": "ul",
      "items": [
        "Siła tnąca wewnątrz przęseł (Area Loads Example): po ręcznym scałkowaniu obciążenia każdej belki siła tnąca Stabileo zgadza się z wartością dokładną we wszystkich 277 punktach, a STAAD odbiega o 0,5 % do 1,8 %. Na przykład na belce 72, w odległości 5,96 m od węzła początkowego, dokładna siła tnąca wynosi −16,33 kN, Stabileo daje −16,33 kN, a STAAD −16,68 kN. Momenty obu programów zgadzają się w każdym punkcie.",
        "Obroty węzłów (Area Loads Example): różnią się o mniej niż 0,7 mikroradiana. Belki w tym przykładzie liczy się z uwzględnieniem odkształceń postaciowych, a Stabileo uwzględnia je także w siłach utwierdzenia od obciążeń przęsłowych. Na belce testowej z tym samym obciążeniem Stabileo zgadza się z rozwiązaniem dokładnym do sześciu cyfr.",
        "Siła tnąca w odciągach (Cabled stayed Tower Example): odciągi pracują tylko na rozciąganie. Przy wietrze na odciągu STAAD podaje siłę tnącą zmienną wzdłuż pręta, ale zerowy moment, podczas gdy taka siła tnąca zawsze występuje z momentem. Stabileo traktuje odciągi jako pręty kratownicowe, tylko z siłą osiową, i ta siła osiowa zgadza się ze STAAD w każdym punkcie."
      ]
    },
    {
      "k": "h",
      "t": "Otwórz je w Stabileo PRO"
    },
    {
      "k": "p",
      "t": "To podstawowe przykłady dostarczane ze STAAD.Pro, zamodelowane jeden do jednego. Każdy link otwiera model w Stabileo PRO, w nowej karcie, i go liczy. Otwórz ten sam plik w STAAD.Pro, a możesz porównać dowolny węzeł lub pręt obok siebie: numeracja jest ta sama, z osią Z w górę zamiast Y i jednostkami SI."
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-06",
      "label": "Otwórz walidację 06 w Stabileo PRO",
      "t": "Analysis of a Frame Under Seismic Loads, dwuprzęsłowa rama pięciokondygnacyjna pod siłami sejsmicznymi wygenerowanymi przez STAAD:"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-02",
      "label": "Otwórz walidację 02 w Stabileo PRO",
      "t": "Steel Framed Warehouse Example, trzy ramy portalowe z kratownicami dachowymi, płatwiami i stężeniami:"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-07",
      "label": "Otwórz walidację 07 w Stabileo PRO",
      "t": "Area Loads Example, budynek żelbetowy z nieregularnymi stropami, sztywnymi tarczami i obciążeniami stropów:"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-05",
      "label": "Otwórz walidację 05 w Stabileo PRO",
      "t": "Cabled stayed Tower Example, maszt o wysokości 57,6 m utrzymywany przez osiemnaście odciągów pracujących tylko na rozciąganie:"
    },
    {
      "k": "h",
      "t": "Co obejmuje porównanie"
    },
    {
      "k": "ul",
      "items": [
        "Wymiarowanie według norm: przykłady wykonują też wymiarowanie stali i betonu w STAAD. Ta część nie jest odtwarzana; porównanie obejmuje obliczenia statyczne.",
        "Pliki STAAD: Stabileo nie otwiera jeszcze plików .std. Te przykłady przetłumaczył skrypt spoza aplikacji."
      ]
    },
    {
      "k": "h",
      "t": "Narzędzia do modelowania i eksport wyników"
    },
    {
      "k": "p",
      "t": "Przykłady korzystają z narzędzi, po które użytkownik STAAD sięga na co dzień, a te, których używają, są w Stabileo PRO. Wyjątkiem są siły sejsmiczne pierwszego przykładu, wygenerowane według chińskiej normy GB 50011, które wprowadzono tu jako obciążenia przyłożone."
    },
    {
      "k": "ul",
      "items": [
        "Geometria: powielanie wzdłuż wektora lub wokół osi, z prętami łączącymi kopie; odbicie lustrzane; obrót; dzielenie prętów w miejscach przecięcia; łączenie prętów współliniowych; przenumerowanie według położenia; wypełnianie otworów płytami.",
        "Pręty: przeguby i końce półsztywne, mimośrody końców w osiach globalnych lub lokalnych, kąt obrotu przekroju, przekroje według podanych charakterystyk oraz pręty pracujące tylko na rozciąganie, tylko na ściskanie lub pozostawione nieaktywne.",
        "Model: nazwane grupy, sztywne tarcze stropowe, podpory sprężyste, obciążenia powierzchniowe rozkładane na belki według pól zbierania oraz ciężar własny w każdym przypadku z własnym współczynnikiem i kierunkiem.",
        "Obliczenia: kombinacje obciążeń, P-Delta dla każdej kombinacji, wyboczenie, analiza modalna i spektrum odpowiedzi.",
        "Wyniki: skoroszyt projektu w Excelu z reakcjami, przemieszczeniami, siłami na końcach prętów i siłami wzdłuż każdego pręta, ugięciami, obwiedniami, maksimami i statyką dla każdego przypadku i kombinacji (tabele, które odczytało to porównanie) oraz raport obliczeniowy."
      ]
    },
    {
      "k": "h",
      "t": "Kiedy jeszcze nie"
    },
    {
      "k": "ul",
      "items": [
        "Jeśli potrzebujesz zakresu norm projektowych i dziesięcioleci doświadczeń uznanego programu komercyjnego: wymiarowanie według norm w Stabileo jest jeszcze w przygotowaniu.",
        "Jeśli twoja firma wymaga oprogramowania niezależnie zweryfikowanego przez uprawnionego inżyniera: taka weryfikacja jeszcze się nie odbyła."
      ]
    },
    {
      "k": "note",
      "t": "STAAD.Pro jest znakiem towarowym Bentley Systems. Stabileo nie jest powiązane z Bentley ani przez nie zatwierdzone. Przykłady są wymienione z nazwy, abyś mógł je znaleźć; modele na tej stronie są nasze."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Jak sprawdzamy wyniki i gdzie kończą się sprawdzenia:"
    }
  ],
  "faqTitle": "Najczęściej zadawane pytania",
  "faq": [
    {
      "q": "Czy Stabileo otwiera pliki STAAD.Pro?",
      "a": "Jeszcze nie. Przykłady na tej stronie przetłumaczył z plików wejściowych STAAD skrypt spoza aplikacji. Stabileo otwiera rysunki DXF i IFC, własne pliki i szablon Excela."
    },
    {
      "q": "Czy Stabileo i STAAD.Pro dają te same wyniki?",
      "a": "Na czterech porównanych przykładach reakcje, przesunięcia węzłów, siły osiowe, momenty i momenty skręcające zgadzają się w każdym punkcie, w granicach 0,5 % dla sił i 1 % dla przemieszczeń. Pozostałe różnice dotyczą kilku sił tnących i obrotów, a strona wyjaśnia, skąd bierze się każda z nich."
    },
    {
      "q": "Czy Stabileo jest naprawdę bezpłatne?",
      "a": "Podstawowy program do analizy konstrukcji w przeglądarce jest otwartoźródłowy i darmowy dla wszystkich. Moduły wymiarowania według norm są bezpłatne dla uczelni i dla osób, które pomagają nam je testować. Stabileo AI jest płatne dla wszystkich, również dla uczelni, w ramach subskrypcji Stabileo+. Jeśli używasz własnego klucza dostawcy AI, rozlicza Cię ten dostawca i nie potrzebujesz Stabileo+."
    },
    {
      "q": "Czy działa na Macu albo Linuksie?",
      "a": "Tak. Działa w każdej nowoczesnej przeglądarce, w każdym systemie operacyjnym."
    }
  ]
};

export default body;
