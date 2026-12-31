import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Sprawdzenia normowe CIRSOC w przeglądarce: co jest dostępne, a co nie",
  "description": "Stabileo sprawdza żelbet (CIRSOC 201) i stal (CIRSOC 301, eksperymentalnie) oraz generuje obciążenia CIRSOC 101–104 w przeglądarce. Co jest dostępne, a co nie.",
  "eyebrow": "CIRSOC",
  "lead": "Stabileo to otwartoźródłowe oprogramowanie do analizy konstrukcji, które sprawdza elementy żelbetowe wg CIRSOC 201 (wydanie z 2025 r.) i elementy stalowe wg CIRSOC 301-2018 oraz generuje obciążenia i kombinacje wg CIRSOC 101-2025, 102-2025, INPRES-CIRSOC 103-2018 (część I) i CIRSOC 104-2005, argentyńskich norm konstrukcyjnych. Korzysta z tego samego modelu i solwera, którymi wykonujesz analizę, działa w przeglądarce i nie wymaga instalacji. Analiza jest bezpłatna dla wszystkich. Wymiarowanie normowe jest w PRO; jest wciąż rozwijane, płatne i bezpłatne dla uczelni.",
  "blocks": [
    {
      "k": "h",
      "t": "Co jest dostępne i w jakim stopniu jest zweryfikowane"
    },
    {
      "k": "p",
      "t": "Certyfikowany oznacza, że każdy wynik ma oszacowanie swojego błędu numerycznego obliczone w arytmetyce przedziałowej; nie oznacza, że model jest poprawny ani że przejrzał go inżynier. Opublikowane przykłady to przykłady obliczeniowe INTI-CIRSOC."
    },
    {
      "k": "table",
      "caption": "Co Stabileo sprawdza dziś wg CIRSOC, wraz z poziomem weryfikacji każdej części.",
      "head": [
        "Norma",
        "Co robi",
        "Stan"
      ],
      "rows": [
        [
          "CIRSOC 201 — żelbet",
          "Belki i słupy: zginanie, zginanie z siłą podłużną, ścinanie i minimalne zbrojenie; przekroje, wykresy interakcji i płyty z silnika",
          "Dostępne w PRO. Zginanie i ścinanie belek certyfikowane; zginanie z siłą podłużną i płyty przetestowane, niecertyfikowane. 3 z 5 punktów sprawdzono względem przykładów INTI-CIRSOC 201-2005"
        ],
        [
          "CIRSOC 201-2025 — zasady konstrukcyjne",
          "Zakotwienie, kontrola zarysowania, rozstaw i układ prętów",
          "Dostępne w PRO. Przetestowane"
        ],
        [
          "CIRSOC 301-2018 — stal",
          "Rozciąganie, ściskanie (wyboczenie giętne i giętno-skrętne), zginanie i ścinanie",
          "Dostępne, oznaczone jako eksperymentalne do czasu niezależnego przeglądu. Certyfikowane; 10 z 14 punktów sprawdzono względem przykładów INTI-CIRSOC 301-2018"
        ],
        [
          "CIRSOC 301-2018 J — połączenia",
          "Spoiny pachwinowe i połączenia śrubowe",
          "W trakcie rozwoju; 2 z 4 punktów sprawdzono względem opublikowanych przykładów"
        ],
        [
          "CIRSOC 201 — stopy fundamentowe",
          "Naprężenia pod stopą, ścinanie, przebicie i zginanie",
          "W trakcie rozwoju; porównane z drugą implementacją"
        ],
        [
          "CIRSOC 101-2025 — obciążenia i kombinacje",
          "Siedem kombinacji z §2.3.2, obciążenia stałe i użytkowe",
          "To, co zaimplementowano, jest zweryfikowane punkt po punkcie względem tekstu oficjalnego; oblodzenie, zdarzenia wyjątkowe i niektóre przepisy nie są uwzględnione"
        ],
        [
          "CIRSOC 102-2025 — wiatr",
          "Ciśnienia i kombinacje użytkowe",
          "To, co zaimplementowano, jest zweryfikowane względem tekstu oficjalnego; niektóre przypadki nie są uwzględnione"
        ],
        [
          "INPRES-CIRSOC 103-2018 część I — oddziaływania sejsmiczne",
          "Spektrum, metoda zależna od strefy, ciężar sejsmiczny i kombinacja sejsmiczna",
          "To, co zaimplementowano, jest zweryfikowane; niektóre przepisy nie są uwzględnione"
        ],
        [
          "CIRSOC 104-2005 — śnieg",
          "Obciążenia śniegiem według miejscowości",
          "Zweryfikowane względem tablic"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Jak to działa"
    },
    {
      "k": "ul",
      "items": [
        "Jeden model: rysujesz lub importujesz konstrukcję (DXF, IFC lub szablon Excel), a sprawdzenia używają tych samych sił co analiza, bez ręcznego przepisywania czegokolwiek do innego arkusza kalkulacyjnego.",
        "Obciążenia i kombinacje wg CIRSOC 101, 102, 103 i 104 są generowane na podstawie danych projektu.",
        "Każdy pręt kończy się stosunkiem siły obliczeniowej do nośności i miarodajnym punktem normy, a każdy krok można prześledzić.",
        "Gdy uruchamiasz analizę w przeglądarce, solwer oblicza lokalnie na twoim komputerze. Kod jest otwarty (AGPL-3.0).",
        "Ten sam model zawsze daje te same liczby, a każdy raport zapisuje wersję i dane, które go wytworzyły."
      ]
    },
    {
      "k": "link",
      "slug": "verificacion-flexion-cirsoc-201",
      "t": "Przykład obliczeniowy krok po kroku, z modelem do otwarcia w edytorze:"
    },
    {
      "k": "h",
      "t": "Jak to walidujemy i gdzie kończy się walidacja"
    },
    {
      "k": "ul",
      "items": [
        "Sprawdzenia normowe porównuje się punkt po punkcie z przykładami obliczeniowymi INTI-CIRSOC, a obciążenia z tekstami oficjalnymi; każda różnica jest udokumentowana wraz z przyczyną.",
        "Analizę porównuje się z siedmioma innymi programami metody elementów skończonych.",
        "Nie było jeszcze niezależnego przeglądu przez uprawnionego projektanta konstrukcji, a stal jest wciąż oznaczona jako eksperymentalna.",
        "Żaden program nie sprawdza modelu: obciążenia, podpory i idealizacja to decyzje inżyniera."
      ]
    },
    {
      "k": "link",
      "slug": "safety-advisories",
      "t": "Gdy znajdujemy usterkę, która mogła wpłynąć na wyniki już wykorzystane, publikujemy ją wraz z informacją, co sprawdzić ponownie:"
    }
  ],
  "faqTitle": "Najczęściej zadawane pytania",
  "faq": [
    {
      "q": "Jakie oprogramowanie sprawdza projekty konstrukcji wg norm CIRSOC?",
      "a": "Stabileo sprawdza żelbet wg CIRSOC 201 i stal wg CIRSOC 301-2018 (oznaczone jako eksperymentalne) oraz generuje obciążenia i kombinacje wg CIRSOC 101-2025, 102-2025, INPRES-CIRSOC 103-2018 i CIRSOC 104-2005. Jest otwartoźródłowe, działa w przeglądarce i oferuje płatne moduły wymiarowania, bezpłatne dla uczelni."
    },
    {
      "q": "Czy Stabileo jest bezpłatne do sprawdzeń wg CIRSOC?",
      "a": "Podstawowy program do analizy konstrukcji w przeglądarce jest otwartoźródłowy i darmowy dla wszystkich. Moduły wymiarowania według norm są bezpłatne dla uczelni i dla osób, które pomagają nam je testować. Stabileo AI jest płatne dla wszystkich, również dla uczelni, w ramach subskrypcji Stabileo+. Jeśli używasz własnego klucza dostawcy AI, rozlicza Cię ten dostawca i nie potrzebujesz Stabileo+."
    },
    {
      "q": "Czy mogę użyć Stabileo do obliczeń, które podpiszę?",
      "a": "Odpowiedzialność za projekt spoczywa na podpisującym go inżynierze, niezależnie od programu. Stabileo publikuje, co jest zweryfikowane i w jakim stopniu; nie przeszło jeszcze niezależnego przeglądu przez uprawnionego projektanta, a stal jest oznaczona jako eksperymentalna, więc sprawdź miarodajne pręty ręcznie."
    },
    {
      "q": "Którego wydania CIRSOC 201 używa?",
      "a": "Wydania z 2025 r. Wydanie z 2005 r. można wybrać w normach projektu dla wcześniejszych projektów, ale wymiarowanie belek i słupów według tego wydania nie jest jeszcze dostępne. Sprawdzenia silnika porównuje się z przykładami obliczeniowymi INTI-CIRSOC 201-2005."
    }
  ]
};

export default body;
