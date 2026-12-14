import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Stabileo 0.6.1: poprawione sprawdzenia prętów i obciążenia śniegiem",
  "excerpt": "Wykonaj ponownie sprawdzenia wymiarowania betonu i stali, których to dotyczy. W przypadku generowanego śniegu najpierw wygeneruj obciążenia ponownie, a potem oblicz ponownie przypadki obciążenia, kombinacje, obwiednie i zależne od nich sprawdzenia wymiarowania, których to dotyczy.",
  "blocks": [
    {
      "k": "p",
      "t": "Wykonaj ponownie sprawdzenia wymiarowania betonu i stali, których to dotyczy. W przypadku generowanego śniegu najpierw wygeneruj obciążenia ponownie, a potem oblicz ponownie przypadki obciążenia, kombinacje, obwiednie i zależne od nich sprawdzenia wymiarowania, których to dotyczy. Samo ponowne obliczenie wcześniej zapisanych obciążeń ich nie naprawia. Porównaj siły obliczeniowe, nośności, zbrojenie, wykorzystanie, miarodajne kombinacje i certyfikaty z wynikami, które już wykorzystano. Przejrzyj przekazane obliczenia i wymiarowanie, które się na nich opiera. Odmowa, niedostępna wielkość lub niesprawdzone zbrojenie nie dają spełnionego wyniku i nie oznaczają zerowej siły obliczeniowej."
    },
    {
      "k": "note",
      "t": "Poniższe pięć komunikatów o wysokiej ważności poprawiono w 0.6.1. Postępuj zgodnie z każdym komunikatem w zakresie danych wejściowych, których dotyczy, i działań użytkownika, nawet jeśli wcześniejsze wyniki spełniały warunki lub były certyfikowane."
    },
    {
      "k": "h",
      "t": "Komunikaty bezpieczeństwa"
    },
    {
      "k": "table",
      "caption": "Komunikaty bezpieczeństwa",
      "head": [
        "Komunikat",
        "Ważność",
        "Co się zmieniło i co zrobić"
      ],
      "rows": [
        [
          "SA-2026-064",
          "Wysoka",
          "Cb dla stali mogło pochodzić z innej kombinacji lub z krótkiego przęsła niestężonego o nieokreślonym położeniu (#1316, #2088). Wykonaj ponownie sprawdzenia stali wg CIRSOC 301 i przejrzyj nośność na zginanie, wykorzystanie w interakcji i miarodajne kombinacje. Bez położeń stężeń sprawdzenie zakładało wyśrodkowany przedział i mogło pominąć rzeczywisty odcinek niestężony. Używaj Cb = 1, dopóki nie są znane położenia stężeń i wykres momentów dla tego odcinka w tej samej kombinacji."
        ],
        [
          "SA-2026-065",
          "Wysoka",
          "Zaspa przy uskoku dachu mogła zostać pominięta na dwuspadowym dachu niższym (#2082). Wygeneruj ponownie obciążenia śniegiem wg CIRSOC 104 i oblicz ponownie analizy i sprawdzenia wymiarowania, których to dotyczy."
        ],
        [
          "SA-2026-066",
          "Wysoka",
          "Cm dla betonu mogło uwzględniać korzystny wpływ momentów końcowych przy obciążeniu poprzecznym między podporami (#2089). Sprawdź ponownie smukłe słupy i ściany betonowe, momenty zwiększone i zbrojenie."
        ],
        [
          "SA-2026-067",
          "Wysoka",
          "Obrót w rzucie mógł zmieniać generowane obciążenia śniegiem (#2093). Wygeneruj ponownie obciążenia na podstawie rzeczywistej geometrii dachu, a potem oblicz ponownie analizy i sprawdzenia; obrócenie starego modelu z powrotem nie jest naprawą."
        ],
        [
          "SA-2026-068",
          "Wysoka",
          "Skręcanie mogło spełniać warunki przy niewystarczających zaprojektowanych strzemionach (#2141). Wykonaj ponownie sprawdzenia wymiarowania betonu i przejrzyj rzeczywistą nośność poprzeczną, rozstaw strzemion i niespełnione warunki skręcania. Niesprawdzone zbrojenie podłużne nie oznacza szkieletu zbrojenia spełniającego warunki."
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/README.md",
      "label": "Spis komunikatów bezpieczeństwa",
      "t": "Komunikaty bezpieczeństwa:"
    },
    {
      "k": "h",
      "t": "Każde powiadomienie o zmianie wyników od v0.6.0"
    },
    {
      "k": "p",
      "t": "Rejestr w v0.6.0 kończy się na wersji wyników 78; to wydanie dochodzi do 80. Tabela wymienia wszystkie 24 nowe powiadomienia. Kilka powiadomień ma wspólną wersję. Uruchom ponownie każde sprawdzenie, które ma zastosowanie; w przypadku powiadomień o śniegu wygeneruj ponownie obciążenia przed ponownym obliczeniem."
    },
    {
      "k": "table",
      "caption": "Każde powiadomienie o zmianie wyników od v0.6.0",
      "head": [
        "Wersja wyników",
        "Wynik, który się zmienia"
      ],
      "rows": [
        [
          "79",
          "Zasięg zasp śnieżnych wynika z ciągłych krawędzi dachu"
        ],
        [
          "79",
          "Nadpisania obciążeń śniegiem zachowują strony obciążenia nierównomiernego i ciągi przekrojów"
        ],
        [
          "79",
          "Ramy z płaskim dachem pod śniegiem wynikają z połączonych ciągów dachu"
        ],
        [
          "79",
          "Obciążenia śniegiem uwzględniają położenia lokalne i granice zasp"
        ],
        [
          "79",
          "Współczynniki śniegu wynikają z orientacji każdego dachu"
        ],
        [
          "79",
          "Przypadki śniegu obejmują każdą orientację kalenicy"
        ],
        [
          "79",
          "Długość nawiewu wynika z ciągłych dachów i wybranej geometrii"
        ],
        [
          "79",
          "Obciążenia śniegiem zachowują swoją wartość przy obrocie w rzucie"
        ],
        [
          "79",
          "Zaspa przy uskoku dachu stosuje płaszczyznę dachu niższego"
        ],
        [
          "79",
          "Obciążenia śniegiem wynikają z każdej połączonej powierzchni dachu"
        ],
        [
          "79",
          "Powierzchnie zbierania śniegu stosują wewnętrzne powierzchnie dachu"
        ],
        [
          "80",
          "Sprawdzenia prętów wymagają każdej aktywnej kombinacji"
        ],
        [
          "80",
          "0.6.1 może akceptować brakujące jednoczesne siły w punktach. Uruchom ponownie dotknięte sprawdzenia w 0.6.2 lub nowszej (SA-2026-071)."
        ],
        [
          "80",
          "Sprawdzenia przy siłach jednoczesnych zachowują miarodajne siły obliczeniowe"
        ],
        [
          "80",
          "Wymiarowanie stosuje wybrane pręty i znane obciążenie przęsła"
        ],
        [
          "80",
          "Sprawdzenia interakcji stosują jednoczesne siły w punktach"
        ],
        [
          "80",
          "Sprawdzenia betonu zachowują smukłość w drugim kierunku"
        ],
        [
          "80",
          "Przypadki jednoczesne zachowują całe wymagane zbrojenie na skręcanie"
        ],
        [
          "80",
          "Zadane zbrojenie zachowuje sprawdzenie praktycznego maksimum"
        ],
        [
          "80",
          "Siły obliczeniowe uwzględniają zachowanie i rozpiętości półek"
        ],
        [
          "80",
          "Skręcanie sprawdza każdy zwrócony szkielet strzemion"
        ],
        [
          "80",
          "Wspólne belki zachowują swoje osie; zbrojenie na skręcanie musi być podane"
        ],
        [
          "80",
          "Cb w interakcji dla stali stosuje wykres własnej kombinacji"
        ],
        [
          "80",
          "Punkty prętów stalowych stosują długości fizyczne i zachowują siły poprzeczne"
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/releases/v0.6.1.pl.md",
      "label": "Pełne informacje o wydaniu 0.6.1",
      "t": "Każde powiadomienie o zmianie wyników od v0.6.0:"
    },
    {
      "k": "img",
      "base": "blog/covers/stabileo-0-6-1",
      "w": 1600,
      "h": 1000,
      "alt": "Stalowa hala z galerii Stabileo PRO z obciążeniami dachu narysowanymi na prętach.",
      "caption": "Hala z obciążeniami na dachu. 0.6.1 poprawia generowane obciążenie śniegiem: zaspy przy uskoku dachu (SA-2026-065) i wpływ obrotu w planie (SA-2026-067). Wygeneruj obciążenia ponownie przed kolejnymi obliczeniami."
    },
    {
      "k": "h",
      "t": "Inne zmiany"
    },
    {
      "k": "p",
      "t": "Sprawdzenia betonu i stali zachowują siły z tej samej kombinacji i tego samego punktu. Uruchom ponownie dotknięte sprawdzenia w 0.6.2 lub nowszej, ponieważ 0.6.1 mogło akceptować brakujące jednoczesne siły w punktach (SA-2026-071). Stany zbrojenia wymaganego i zastosowanego pozostają rozdzielone, a brak podłużnego zbrojenia na skręcanie jest zgłaszany jawnie."
    },
    {
      "k": "h",
      "t": "Znane ograniczenia"
    },
    {
      "k": "ul",
      "items": [
        "Znane błędne wyniki pozostają otwarte: #2096, #2142, #2143 i #2144. To wydanie ich nie poprawia. Sprawdź zakres, którego dotyczą, i przed użyciem zweryfikuj niezależnie wyniki, których to dotyczy.",
        "SA-2026-056 pozostaje niepoprawiony: zweryfikuj niezależnie dynamiczne siły obliczeniowe w mieszanych modelach prętowo-powłokowych z więzami, które istotnie zmieniają się po przenumerowaniu, obrocie lub zmianie jednostek. Nie ustalono współczynnika korekcyjnego po stronie bezpiecznej.",
        "Zniszczenie plastyczne 2D pozostaje odrzucane do czasu zamknięcia #758, jak opisano w SA-2026-044. Certyfikowane oszacowanie dolne 3D nie certyfikuje surowej historii przegubów.",
        "Analiza w dziedzinie czasu nie podaje całkowitych dynamicznych sił obliczeniowych podpór. Użyj niezależnej analizy uwzględniającej bezwładność, tłumienie i obciążenie podpór. Nieobsługiwane analizy cięgien i niezerowy wymuszony ruch podpór w procesach z cięgnami i analizą w dziedzinie czasu są jawnie odrzucane.",
        "Nie dodano przestrzennych solwerów metody długości łuku i sterowania przemieszczeniem. Dotychczasowe ostrzeżenia i ograniczenia nadal obowiązują."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/CHANGELOG.md",
      "label": "Lista zmian",
      "t": "Lista zmian:"
    }
  ]
};

export default body;
