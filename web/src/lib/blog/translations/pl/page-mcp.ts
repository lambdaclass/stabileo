import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  title: "Stabileo w Twoim asystencie AI",
  metaTitle: "Stabileo MCP: obliczenia konstrukcji w Claude, Codex i Cursor",
  description: "Poproś Claude, Codex lub Cursor o ramę, płytę albo halę. Otwarty silnik Stabileo policzy ją na Twoim komputerze i narysuje wykresy w rozmowie.",
  eyebrow: "Stabileo MCP · beta",
  lead: "Opisz konstrukcję tak, jak opisujesz ją współpracownikowi. Asystent tworzy model, silnik Stabileo liczy go na Twoim komputerze, a wykresy wracają do rozmowy. Link otwiera ten sam model w Stabileo, aby można było pracować nad nim dalej.",
  action: {
    label: "Zainstaluj",
    to: "install",
  },
  blocks: [
    {
      k: "h",
      t: "Zapytaj tak",
    },
    {
      k: "p",
      t: "Cztery pytania z codziennej praktyki i wartości, które Stabileo podaje dla każdego z nich. To, czego brakuje w pytaniu, na przykład gatunek stali lub stężenia, asystent dobiera sam i o tym informuje. Twoje wartości mogą się nieco różnić.",
    },
    {
      k: "ask",
      t: "Hala stalowa o rozpiętości 20 m, długości 30 m i wysokości 7 m: słupy HEB 240, pasy IPE 200 i płatwie UPN 140. 0,3 kN/m² obciążenia stałego i 0,5 kN/m² zmiennego na dachu. Zastosuj kombinację 1,2D + 1,6L i pokaż siły podłużne.",
      answer: "Model z 353 prętów, z kratownicami, słupami, płatwiami i stężeniami, obliczony i narysowany w rozmowie.",
      figures: [
        ["20,7 t", "stali"],
        ["−279,7 kN", "największa siła podłużna, w pasie górnym"],
        ["51,7 mm", "największe przemieszczenie pionowe przy 1,2D + 1,6L"],
      ],
      shot: {
        base: "mcp-shed",
        w: 1600,
        h: 1371,
        alt: "Wykres sił podłużnych hali w widoku, który Stabileo otwiera w rozmowie",
      },
    },
    {
      k: "ask",
      t: "Rama o rozpiętości 6 m i wysokości 4 m, utwierdzone słupy HEB 200 i rygiel IPE 300, 15 kN/m obciążenia stałego na ryglu i 10 kN wiatru u góry. Dla 1,2D + 1,6W inny program podaje reakcje pionowe 58,5 kN i 52 kN oraz 36,3 kN·m w prawej podstawie. Zgadza się?",
      answer: "Każda wartość dostaje własną ocenę, z tolerancją, według której ją wydano.",
      figures: [
        ["58,5 kN", "zgodna: Stabileo podaje 58,55 kN"],
        ["36,3 kN·m", "ta sama wartość, przeciwny znak: trzeba sprawdzić umowę znaków"],
        ["52 kN", "różni się: Stabileo podaje 49,4 kN"],
      ],
      shot: {
        base: "mcp-opinion",
        w: 1600,
        h: 1371,
        alt: "Wykres momentów zginających ramy przy 1,2D + 1,6W w widoku, który Stabileo otwiera w rozmowie",
      },
    },
    {
      k: "ask",
      t: "Kratownica o pasach równoległych, rozpiętość 24 m, pasy HEB 100, która poza ciężarem własnym przenosi 4 kN/m, po połowie na każdym pasie. Porównaj wysokości od 1,2 do 2,8 m. Jaka jest najmniejsza, przy której ugięcie nie przekracza L/500?",
      answer: "Liczy pięć wariantów, porównuje ugięcie i masę stali każdego z nich i odpowiada: 1,6 m, bo granica wynosi 48 mm.",
      figures: [
        ["1,2 m", "60,0 mm · 1,39 t"],
        ["1,6 m", "36,1 mm · 1,46 t"],
        ["2,0 m", "25,3 mm · 1,53 t"],
        ["2,4 m", "19,7 mm · 1,60 t"],
        ["2,8 m", "16,6 mm · 1,68 t"],
      ],
    },
    {
      k: "ask",
      t: "Płyta 6 × 5 m o grubości 16 cm, na belkach 30 × 40 cm, z otworem na schody 1 × 2 m i 5 kN/m² poza ciężarem własnym. Jakie jest ugięcie i co dzieje się z momentem obok otworu?",
      answer: "Przy siatce o połowę mniejszej ugięcie się nie zmienia, a moment w narożu otworu nadal rośnie, jak w każdym modelu elementów skończonych. Stabileo o tym ostrzega: wymiaruj na średnią z pasma, a wartość szczytową pomiń.",
      figures: [
        ["4,8 mm", "ugięcia, przy siatce 25 cm i przy siatce 12,5 cm"],
        ["11,4 kN·m/m", "moment w przęśle, z dala od otworu"],
        ["16,6 → 20,0 kN·m/m", "moment w narożu, od jednej siatki do drugiej"],
      ],
      shot: {
        base: "mcp-slab",
        w: 1600,
        h: 1371,
        alt: "Mapa barwna momentu zginającego w płycie, z wartością szczytową w narożu otworu",
      },
    },
    {
      k: "h",
      t: "Zainstaluj",
      id: "install",
    },
    {
      k: "p",
      t: "W czasie bety bezpłatnie, także do użytku komercyjnego. Nie potrzeba konta Stabileo ani kluczy AI. Claude Desktop ma już wszystko, co trzeba; pozostali asystenci wymagają Node.js 20 lub nowszego.",
    },
    {
      k: "install",
      labels: {
        desktop: [
          "Pobierz rozszerzenie.",
          "Otwórz plik. Jeśli nic się nie stanie, przeciągnij go na Settings › Extensions w Claude Desktop.",
          "Wybierz folder na modele i zatwierdź.",
        ],
        download: "Pobierz dla Claude Desktop",
        terminal: "Wklej to w terminalu:",
        cursor: "Dodaj do Cursor",
        file: "Albo dodaj to do ~/.cursor/mcp.json:",
        copy: "Kopiuj",
        copied: "Skopiowano",
        check: "Aby sprawdzić, czy działa:",
        other: "Inni asystenci",
        otherText: "Każdy program, który uruchamia lokalne serwery MCP, może go włączyć tym poleceniem:",
      },
    },
    {
      k: "h",
      t: "Co mówi o każdej wartości",
    },
    {
      k: "ul",
      items: [
        "Do którego przypadku lub kombinacji należy i czy uwzględnia ciężar własny.",
        "Czy silnik udowodnił ograniczenie błędu tej wartości albo dlaczego nie było to możliwe.",
        "Czy iteracja osiągnęła zbieżność. Wynik, który nie jest w równowadze, jest odpowiednio oznaczony.",
        "Gdzie leży maksimum: pręt i położenie na jego długości albo punkt płyty.",
      ],
    },
    {
      k: "h",
      t: "Co jeszcze potrafi",
    },
    {
      k: "ul",
      items: [
        "Postacie drgań, wyboczenie, P-Delta i spektrum odpowiedzi, dla wskazanego przypadku lub kombinacji.",
        "Modele SAP2000, ETABS, STAAD.Pro, SAF i IFC, w obie strony. Porównuje też model SAP2000 lub ETABS z wynikami tego programu.",
        "Raport z obliczeń w PDF oraz plik, który powtarza obliczenia co do bitu na innym komputerze z tą samą wersją.",
        "Skrypt OpenSees, aby sprawdzić wyniki innym silnikiem.",
      ],
    },
    {
      k: "h",
      t: "Dokąd trafia Twój model",
    },
    {
      k: "p",
      t: "Obliczenia odbywają się na Twoim komputerze. Serwer nie otwiera żadnego połączenia z internetem, nie wysyła danych o użyciu i zapisuje tylko w wybranym przez Ciebie folderze.",
    },
    {
      k: "note",
      t: "Asystent natomiast wysyła rozmowę do swojego dostawcy: to, co piszesz, oraz model i wyniki, które otrzymuje od Stabileo. Jeśli projekt jest poufny, najpierw przeczytaj warunki tego dostawcy.",
    },
    {
      k: "h",
      t: "Co pozostaje po Twojej stronie",
    },
    {
      k: "p",
      t: "Nie sprawdza prętów, połączeń ani fundamentów według norm i nie generuje obciążeń wiatrem ani sejsmicznych. Sprawdzenia normowe są w Stabileo PRO, na tym samym modelu. Ocena inżynierska i odpowiedzialność za projekt nadal należą do Ciebie.",
    },
    {
      k: "ext",
      href: "https://github.com/lambdaclass/stabileo/tree/main/web/mcp",
      label: "Dokumentacja i kod źródłowy",
      t: "Każde narzędzie, jego ograniczenia i to, co przetestowano:",
    },
    {
      k: "link",
      slug: "/integrations",
      t: "Aby wymieniać modele z innymi programami z poziomu aplikacji:",
    },
  ],
  faqTitle: "Najczęstsze pytania",
  faq: [
    {
      q: "Z którymi asystentami działa?",
      a: "Z tymi, które uruchamiają lokalne serwery MCP: między innymi Claude Desktop, Claude Code, Codex, Cursor, VS Code i Gemini CLI. ChatGPT, Claude i Gemini w przeglądarce nie mogą uruchomić programu na Twoim komputerze, więc nie mogą z niego korzystać.",
    },
    {
      q: "Czy to kosztuje?",
      a: "Nie. W czasie bety jest bezpłatny, także do użytku komercyjnego, a jego kod jest otwarty na licencji AGPL-3.0. Asystent ma własny abonament i własne limity.",
    },
    {
      q: "Czy muszę umieć programować?",
      a: "Nie. W Claude Desktop otwierasz jeden plik. Pozostali asystenci potrzebują jednego polecenia, które skopiujesz z tej strony.",
    },
    {
      q: "Czy mogę użyć wyników w projekcie?",
      a: "Tak jak w przypadku każdego programu obliczeniowego: po sprawdzeniu modelu. Otwórz go w Stabileo, przejrzyj podpory, przekroje, obciążenia i kombinacje, a miarodajne wyniki porównaj z obliczeniem ręcznym.",
    },
  ],
};

export default body;
