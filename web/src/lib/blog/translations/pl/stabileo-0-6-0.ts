import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Stabileo 0.6.0: uruchom ponownie projekty, których to dotyczy",
  "excerpt": "Uruchom ponownie analizy, których to dotyczy, i przejrzyj wyniki, z których już korzystano. Komunikaty od SA-2026-048 do SA-2026-063 wyjaśniają, co sprawdzić; SA-2026-056 pozostaje niepoprawiony.",
  "blocks": [
    {
      "k": "p",
      "t": "Oblicz ponownie przypadki obciążenia i kombinacje, których to dotyczy, oraz pełne historie analiz nieliniowych lub budowy etapowej. Porównaj przemieszczenia, siły w prętach, reakcje i siły obliczeniowe z wynikami, które już wykorzystano. Przejrzyj przekazane obliczenia i wymiarowanie, które się na nich opiera. Postępuj zgodnie z każdym komunikatem w zakresie danych wejściowych, których dotyczy, i działań użytkownika. Odmowa lub niedostępna wielkość nie dostarcza wyniku zastępczego: nie oznacza zerowej siły obliczeniowej ani spełnionego sprawdzenia."
    },
    {
      "k": "note",
      "t": "Komunikaty od SA-2026-048 do SA-2026-063 dodano po v0.5.0. Poniższe poprawki są zawarte w 0.6.0, z wyjątkiem SA-2026-056, który pozostaje niepoprawiony. Sprawdź ponownie wymienione tu funkcje, nawet jeśli wcześniejsza analiza była zbieżna lub jej przemieszczenia wyglądały wiarygodnie."
    },
    {
      "k": "h",
      "t": "Komunikaty bezpieczeństwa"
    },
    {
      "k": "table",
      "caption": "Komunikaty bezpieczeństwa od SA-2026-048 do SA-2026-063",
      "head": [
        "Komunikat",
        "Ważność",
        "Co się zmieniło i co zrobić"
      ],
      "rows": [
        [
          "SA-2026-048",
          "Wysoka",
          "CIRSOC 301 pomijała momenty końcowe w Mmax dla każdego przekroju ze skróconym odcinkiem niestężonym; w ceownikach i teownikach przy podwójnej krzywiźnie mogła też zostać pominięta zmiana znaku. Sprawdź ponownie wszystkie pręty CIRSOC 301 z zadeklarowanym Lb krótszym niż pręt, w tym sprawdzenia stali i propozycje optymalizatora."
        ],
        [
          "SA-2026-049",
          "Wysoka",
          "Sztywna więź razem ze sprężyną mogła w 3D stać się podporą sprężystą. Wybierz zamierzony warunek brzegowy jawnie i oblicz ponownie analizy, których to dotyczy."
        ],
        [
          "SA-2026-050",
          "Średnia",
          "Nieudane obliczenie smukłości mogło dawać zero, a wyniki wielu przypadków mogły zawierać liczby nieskończone lub nieokreślone. Odrzuć te wartości, przejrzyj dane wejściowe i oblicz ponownie."
        ],
        [
          "SA-2026-051",
          "Wysoka",
          "Obciążenia ruchome 3D pomijały maksima wewnątrz prętów i osiową składową ciężaru osi. Oblicz ponownie obwiednie i przejrzyj wymiarowanie prętów oraz siły obliczeniowe."
        ],
        [
          "SA-2026-052",
          "Wysoka",
          "Obwiednie sił podłużnych od obciążeń ruchomych 2D/3D pomijały granice obciążeń rozłożonych. Oblicz ponownie i sprawdź ekstrema sił podłużnych wewnątrz prętów; samo zmniejszenie kroku zestawu obciążeń nie wystarcza."
        ],
        [
          "SA-2026-053",
          "Niska",
          "Obwiednie od obciążeń ruchomych uwzględniały zewnętrzne granice sił przy obciążeniach na końcach prętów. Oblicz ponownie obwiednie sił podłużnych i poprzecznych i przejrzyj wymiarowanie, zachowując reakcje podpór w sprawdzeniach równowagi."
        ],
        [
          "SA-2026-054",
          "Wysoka",
          "Obliczenia liniowe mogły zwracać odpowiedzi przy nierozwiązanej sztywności lub pomijać składową obciążenia. Oblicz ponownie przypadki statyczne i kombinacje; gdy poprawiony solwer odmawia, zweryfikuj siły obliczeniowe niezależnie."
        ],
        [
          "SA-2026-055",
          "Wysoka",
          "P-Delta zaniżał wzmocnienie przy osiowych obciążeniach przęsłowych. Oblicz ponownie analizy, których to dotyczy, i sprawdzenia od nich zależne, zweryfikuj zbieżność siatki i oceń ponownie stateczność."
        ],
        [
          "SA-2026-056",
          "Wysoka",
          "Niepoprawione: dynamika mieszanych modeli prętowo-powłokowych z więzami zmienia się przy równoważnych opisach modelu. Zanim wykorzystasz siły obliczeniowe, których to dotyczy, zweryfikuj je niezależnie; nie ustalono współczynnika korekcyjnego po stronie bezpiecznej."
        ],
        [
          "SA-2026-057",
          "Średnia",
          "Widoki analizy plastycznej mogły uznać mnożnik leżący poza przedziałem za leżący w nim. Oblicz ponownie certyfikaty i porównaj dokładne krańce przedziału. Odmowa z powodu zasobów nie dowodzi, że mechanizm nie istnieje."
        ],
        [
          "SA-2026-058",
          "Wysoka",
          "Duże modele harmoniczne zachowywały niedokładne odpowiedzi pominiętych postaci. Oblicz ponownie przebiegi częstotliwości i przejrzyj amplitudę, fazę i maksima, także dla częstotliwości poza ostrzeżeniem o obcięciu."
        ],
        [
          "SA-2026-059",
          "Wysoka",
          "Zaawansowane analizy w przeglądarce nadawały cięgnom nośność na ściskanie. Użyj obsługiwanego dedykowanego solwera cięgien lub niezależnej analizy; zaawansowane procesy z cięgnami teraz jawnie odmawiają."
        ],
        [
          "SA-2026-060",
          "Wysoka",
          "Sztuczna sztywność obrotowa w budowie etapowej zmieniała przesunięcia i siły w prętach. Oblicz ponownie pełne historie budowy etapowej ze zwolnieniami lub sprężynami podporowymi i przejrzyj wynikające z nich siły obliczeniowe."
        ],
        [
          "SA-2026-061",
          "Wysoka",
          "Reakcje w analizach zależnych od ścieżki były pomijane lub odtwarzane przy niewłaściwym obciążeniu; mogło brakować sił z budowy etapowej i z analiz dynamicznych. Oblicz ponownie i przejrzyj siły obliczeniowe podpór, połączeń i fundamentów. Niedostępne siły nie są zerowe; całkowite reakcje dynamiczne pozostają niedostępne."
        ],
        [
          "SA-2026-062",
          "Wysoka",
          "Początkowa odmowa w zakresie sprężystym mogła stać się udanym, zerowym surowym mnożnikiem zniszczenia plastycznego 3D. Oblicz ponownie analizy plastyczne, których to dotyczy; odmowa numeryczna nie jest dowodem zniszczenia przy zerowym obciążeniu."
        ],
        [
          "SA-2026-063",
          "Wysoka",
          "Więzy pomijały wymuszony ruch utwierdzonego węzła nadrzędnego. Oblicz ponownie pełne historie i przejrzyj przemieszczenia, siły w prętach i reakcje razem z SA-2026-061. Nieobsługiwany ruch podpór w analizach cięgien i analizach w dziedzinie czasu jest teraz odrzucany."
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/README.md",
      "label": "Spis komunikatów bezpieczeństwa",
      "t": "Przeczytaj każdy komunikat, który ma zastosowanie, w zakresie danych wejściowych, których dotyczy, i wymaganych działań:"
    },
    {
      "k": "h",
      "t": "Inne zmiany, które wpływają na odpowiedzi"
    },
    {
      "k": "p",
      "t": "Rejestr wyników kończy się na wersji 49 w 0.5.0 i dochodzi do 78 w 0.6.0. Tabela wybiera inne zmiany do przejrzenia obok powyższych komunikatów. Uruchom ponownie każdą analizę objętą powiadomieniem, które ma zastosowanie, i porównaj jej wyniki. Pełna lista, łącznie z zastąpionymi i wycofanymi sprawdzeniami, znajduje się w informacjach o wydaniu."
    },
    {
      "k": "table",
      "caption": "Wybrane powiadomienia o zmianie wyników od 0.5.0",
      "head": [
        "Wersja wyników",
        "Wynik, który się zmienia"
      ],
      "rows": [
        [
          "50",
          "2D: obroty utrzymywane tylko przez łączniki, które je pozostawiają swobodne, są odrzucane"
        ],
        [
          "52",
          "3D: obroty węzłów, które łącznik sprzęga, ale pozostawia swobodne, są odrzucane"
        ],
        [
          "53",
          "Wyboczenie nie przyjmuje już sztywności geometrycznej od sił podłużnych na poziomie błędów zaokrągleń. W 2D i 3D pręty, których sił podłużnych nie da się odróżnić od błędów zaokrągleń, nie wnoszą sztywności geometrycznej. Analiza jest odrzucana, jeśli ich możliwe ściskanie mogłoby obniżyć mnożnik krytyczny o więcej niż 1%."
        ],
        [
          "54",
          "Pole netto przestawionego połączenia śrubowego na końcu przyjmuje najniekorzystniejszy łańcuch, a połączenie śrubowe wszystkich elementów wymaga śrub w środniku"
        ],
        [
          "56",
          "Ukośne podpory 3D liczą więzy we wspólnym układzie współrzędnych"
        ],
        [
          "58",
          "Bazy modalne stosują skalę zaokrąglenia każdego elementu macierzy Grama mas"
        ],
        [
          "59",
          "Sprawdzana analiza plastyczna 3D zwraca certyfikowane oszacowanie dolne"
        ],
        [
          "61",
          "Sterowanie obciążeniem w modelu włóknowym betonu zawęża przedział zatrzymania"
        ],
        [
          "63",
          "Analiza liniowa odrzuca mechanizm lub sztywność, której nie da się rozwiązać, zamiast liczyć ją z ostrzeżeniem"
        ],
        [
          "65",
          "Solwer odrzuca nieprawidłowe zamrożone kontakty i analizy traktujące cięgna jak pręty"
        ],
        [
          "66",
          "Granice błędów zaokrągleń w wyboczeniu wynikają z rzeczywistego sprzężenia więzów"
        ],
        [
          "67",
          "Mnożniki wyboczeniowe stosują pierwotny pęk macierzy sztywności"
        ],
        [
          "68",
          "Bilans plastyczny stosuje identyfikatory obliczonego modelu, a certyfikaty uwzględniają w budżecie rzeczywistych kandydatów"
        ],
        [
          "69",
          "Zbieżność nieliniowa wynika z fizycznej równowagi"
        ],
        [
          "71",
          "Uwzględnianie poprzecznych oddziaływań w prętach kratowych w warunkowym bilansie pręta"
        ],
        [
          "72",
          "Kontynuacja metodą długości łuku przegrupowuje działania na obciążeniu referencyjnym"
        ],
        [
          "73",
          "Analiza modalna zachowuje zakres macierzy mas"
        ],
        [
          "75",
          "SSI koryguje plateau reszt w zakresie sprężystym"
        ],
        [
          "76",
          "Redukcja więzów zachowuje kierunkową niepewność zaokrągleń"
        ],
        [
          "78",
          "Zgodne obciążenia na zwolnionych obrotach"
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/releases/v0.6.0.pl.md",
      "label": "Pełne informacje o wydaniu 0.6.0",
      "t": "Każde powiadomienie o zmianie wyników z linkami do jego zakresu i dowodów:"
    },
    {
      "k": "img",
      "base": "blog/covers/stabileo-0-6-0",
      "w": 1600,
      "h": 1000,
      "alt": "Most podwieszony z galerii Stabileo PRO, z pomostem, pylonami i wantami.",
      "caption": "Most podwieszony. Wśród innych poprawek 0.6.0 sprawia, że analizy zaawansowane nie nadają już cięgnom nośności na ściskanie (SA-2026-059), i poprawia obwiednie obciążeń ruchomych (SA-2026-051 do SA-2026-053)."
    },
    {
      "k": "h",
      "t": "Dwa powiadomienia opisują zachowanie obecne już w 0.5.0"
    },
    {
      "k": "p",
      "t": "Te dwa powiadomienia zarejestrowano później. Zmiany, których dotyczą, były już w v0.5.0, więc nie są nowymi zmianami liczbowymi w tym wydaniu. Nadal mogą jednak pojawić się w powiadomieniu o ponownym sprawdzeniu projektu."
    },
    {
      "k": "table",
      "caption": "Późniejsze powiadomienia o zmianach wprowadzonych już w 0.5.0",
      "head": [
        "Wersja wyników",
        "Wynik, który się zmienia"
      ],
      "rows": [
        [
          "72",
          "Publiczna galeria płyt stosuje twarde podparcie swobodne na ścianach"
        ],
        [
          "72",
          "SSI zwraca reakcje podpór i uwzględnia sprężyny gruntowe w siłach w więzach"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Znane ograniczenia"
    },
    {
      "k": "ul",
      "items": [
        "SA-2026-056 pozostaje niepoprawiony: zweryfikuj niezależnie dynamiczne siły obliczeniowe w mieszanych modelach prętowo-powłokowych z więzami, które istotnie zmieniają się po przenumerowaniu, obrocie lub zmianie jednostek. Nie ustalono współczynnika korekcyjnego po stronie bezpiecznej.",
        "Zniszczenie plastyczne 2D pozostaje odrzucane do czasu zamknięcia #758, jak opisano w SA-2026-044. Certyfikowane oszacowanie dolne 3D nie certyfikuje surowej historii przegubów.",
        "Analiza w dziedzinie czasu nie podaje całkowitych dynamicznych sił obliczeniowych podpór. Użyj niezależnej analizy uwzględniającej bezwładność, tłumienie i obciążenie podpór. Nieobsługiwane analizy cięgien i niezerowy wymuszony ruch podpór w procesach z cięgnami i analizą w dziedzinie czasu są jawnie odrzucane.",
        "Nie dodano przestrzennych solwerów metody długości łuku i sterowania przemieszczeniem. Dotychczasowe ostrzeżenia i ograniczenia nadal obowiązują."
      ]
    },
    {
      "k": "h",
      "t": "Inne zmiany"
    },
    {
      "k": "ul",
      "items": [
        "Generowane konstrukcje płaskie otrzymują jawne więzy podporowe, a hale domyślnie mają rzeczywiste stężenia. Wygeneruj je ponownie i przejrzyj podpory i stężenia; zapisane modele pozostają bez zmian.",
        "Eksperyment sterowania kształtem zginanego pasa Fehéra, Siposa i Várkonyiego ma interaktywny solwer, ścieżki siłowników i porównanie z artykułem po angielsku, hiszpańsku i portugalsku. Podsumowanie dotyczące rozciętego pasa jest również przetłumaczone na hiszpański i portugalski.",
        "Artykuł na blogu o wydaniu 0.5.0 ma teraz pełne tłumaczenia na niemiecki, francuski i turecki. Ostrzeżenia certyfikatów plastycznych i odmowy z powodu zasobów są przetłumaczone na każdy oferowany język."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/CHANGELOG.md",
      "label": "Lista zmian",
      "t": "Pełny zapis techniczny:"
    }
  ]
};

export default body;
