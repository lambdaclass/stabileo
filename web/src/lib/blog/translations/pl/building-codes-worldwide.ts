import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Normy budowlane z całego świata, weryfikowane z ludźmi, którzy z nich korzystają",
  "excerpt": "Aby Stabileo działało w innych krajach, potrzebuje norm budowlanych każdego kraju. Tak je dodajemy, tak sprawdzamy każdą wartość i dlatego chcemy, by ostateczną weryfikację wykonywały katedry uczelni i inżynierowie z każdego kraju.",
  "blocks": [
    {
      "k": "p",
      "t": "Stabileo generuje obciążenia i wykonuje sprawdzenia według normy projektu. Dziś są to normy CIRSOC: obciążenia stałe i zmienne, wiatr, śnieg, oddziaływania sejsmiczne i termiczne oraz wymiarowanie elementów według CIRSOC 201 i 301. Aby inżynier z Meksyku, Turcji czy Indonezji mógł korzystać z niego tak samo, Stabileo potrzebuje jego norm i nad tym pracujemy."
    },
    {
      "k": "h",
      "t": "Większość norm ma normę macierzystą"
    },
    {
      "k": "p",
      "t": "Zanim napisaliśmy jakikolwiek kod, sprawdziliśmy, jaka norma budowlana obowiązuje w każdym kraju i skąd pochodzi. Większość wywodzi się z kilku norm macierzystych: ASCE 7 dla obciążeń, ACI 318 dla betonu, AISC 360 dla stali oraz Eurokodów. CIRSOC 201-2025 opiera się na ACI 318-19, CIRSOC 101 i 102 na ASCE 7-22, a CIRSOC 301 na AISC 360."
    },
    {
      "k": "p",
      "t": "To wyznacza kolejność pracy. Gdy solver obsługuje normę macierzystą, każda norma pochodna jest głównie profilem danych: innymi współczynnikami, tablicami i procedurami. Tam, gdzie norma milczy, program uzupełnia lukę z normy macierzystej i podaje, skąd pochodzi każda wartość."
    },
    {
      "k": "img",
      "base": "blog/codes-lineage",
      "w": 1600,
      "h": 720,
      "alt": "Schemat z pięcioma normami macierzystymi po lewej (ASCE/SEI 7-22, ACI 318-19, AISC 360-16, EN 1990–1998 i EN 1992-1-1) i, na prawo od każdej, wywodzącymi się z niej normami krajowymi z kodami krajów, wśród nich argentyńskimi normami CIRSOC.",
      "caption": "Niektóre normy krajowe i norma macierzysta, z której wywodzą się w całości lub w części. Argentyńskie są na niebiesko."
    },
    {
      "k": "h",
      "t": "Każda wartość z punktem normy i trzema źródłami"
    },
    {
      "k": "p",
      "t": "Każdy współczynnik używany przez Stabileo ma przypisany punkt normy, z którego pochodzi, i jest potwierdzony w trzech źródłach, z których jednym jest tekst oficjalny lub akt prawny wprowadzający go w życie. Każdy wzór ma test napisany na podstawie tekstu, z numerem punktu w nazwie. Gdy dwa źródła się różnią, wartość pozostaje oznaczona jako tymczasowa, dopóki różnica nie zostanie wyjaśniona."
    },
    {
      "k": "p",
      "t": "Ta weryfikacja ujawniła rzeczy, których się nie spodziewaliśmy. Wydania CIRSOC 101, 102, 201 i 301 z 2005 roku można bezpłatnie pobrać ze strony INTI. A kilka norm w innych krajach zmieniło wydanie w ciągu ostatnich dwóch lat, jak chilijska norma wiatrowa (NCh 432:2025) czy norma Dominikany, która w 2026 roku przeszła na ASCE 7-22."
    },
    {
      "k": "h",
      "t": "Gdzie jesteśmy"
    },
    {
      "k": "table",
      "caption": "Normy w każdej rodzinie i ich stan.",
      "head": [
        "Rodzina",
        "Normy",
        "Stan"
      ],
      "rows": [
        [
          "Argentyna",
          "CIRSOC 101, 102, 104, 201 i 301, INPRES-CIRSOC 103",
          "Już w Stabileo"
        ],
        [
          "Stany Zjednoczone",
          "ASCE/SEI 7-22, ACI 318-19, AISC 360-16",
          "W przygotowaniu"
        ],
        [
          "Europa i Wielka Brytania",
          "EN 1990, 1991, 1992, 1993 i 1998, z brytyjskimi załącznikami krajowymi",
          "W przygotowaniu"
        ],
        [
          "Turcja",
          "TS 500, TS 498, TBDY 2018",
          "W przygotowaniu"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Udokumentowaliśmy też, co obowiązuje w pozostałej części Ameryki Łacińskiej, w Azji, na Bliskim Wschodzie, w Afryce, Kanadzie i Oceanii: która norma ma zastosowanie, z jakiej normy macierzystej pochodzi i co trzeba zrobić, by ją wdrożyć. Normy w przygotowaniu trafią do Stabileo, gdy przejdą te same testy co CIRSOC."
    },
    {
      "k": "h",
      "t": "Weryfikacja musi pochodzić od innych"
    },
    {
      "k": "p",
      "t": "To, czy norma została poprawnie zaimplementowana, musi potwierdzić ktoś, kto jej nie pisał. Dlatego dla każdej normy przygotowaliśmy jeden zestaw przypadków odniesienia: strop biurowy, wiatr na budynku niskim, śnieg na dachu, trzykondygnacyjna rama żelbetowa pod trzęsieniem ziemi, belka i słup żelbetowe, elementy stalowe i dwa połączenia."
    },
    {
      "k": "p",
      "t": "Przypadek uznaje się za zweryfikowany, gdy odtworzą go dwie osoby współpracujące z różnych organizacji. Współczynnik lub wartość z tablicy muszą zgadzać się dokładnie; dla pozostałych wielkości obowiązują tolerancje z tabeli. Gdy różnica jest większa, szukamy jej przyczyny w danych wejściowych, wzorze, przykładzie obliczeniowym lub tekście normy, zamiast rozszerzać tolerancję."
    },
    {
      "k": "table",
      "caption": "Tolerancje, przy których przypadek uznaje się za zweryfikowany.",
      "head": [
        "Wielkość",
        "Tolerancja, %"
      ],
      "rows": [
        [
          "Obciążenie, siła lub wytrzymałość",
          "0,5"
        ],
        [
          "Wynik dla całej konstrukcji",
          "1"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Przede wszystkim szukamy katedr uczelni, które uczą normy swojego kraju, bo mają przykłady obliczeniowe i studentów, którzy mogą powtórzyć obliczenia. A także biur projektowych, które korzystają z niej na co dzień, i instytucji, które ją opracowują. Każda współpraca jest zapisywana w teście przypadku, z organizacją jako źródłem."
    },
    {
      "k": "p",
      "t": "Jeśli uczysz lub projektujesz według jednej z tych norm i chcesz wziąć udział, napisz do nas."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Jak sprawdzamy wyniki solvera:"
    },
    {
      "k": "link",
      "slug": "verificacion-flexion-cirsoc-201",
      "t": "Przykład sprawdzenia według CIRSOC 201:"
    }
  ]
};

export default body;
