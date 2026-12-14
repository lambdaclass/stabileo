import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Research, narzędzia i sprawdzanie naszych testów",
  "excerpt": "Co udostępniliśmy w ostatnich dniach: badania, które można uruchomić, osiem kalkulatorów i sprawdzenia samych modeli porównawczych. Co działa, co było błędne i co nadal wymaga przeglądu.",
  "blocks": [
    {
      "k": "p",
      "t": "W ostatnich dniach dodaliśmy Stabileo Research i Stabileo Tools oraz zaostrzyliśmy stojące za nimi sprawdzenia. Stabileo to darmowe oprogramowanie do projektowania konstrukcji z AI, o otwartym kodzie źródłowym, wydawane przez Ergodic Group. LambdaClass jest jego działem rozwoju."
    },
    {
      "k": "h",
      "t": "Badania, które można uruchomić"
    },
    {
      "k": "p",
      "t": "Umieszczamy w przeglądarce opublikowane artykuły z inżynierii konstrukcji i klasyczne przykłady porównawcze, z własną przeglądarką modeli Stabileo. Każda strona podaje, co odtwarza, jak to sprawdzono i jakie są ograniczenia porównania. Uzupełniamy strony, które wciąż pokazują otwarte porównania."
    },
    {
      "k": "img",
      "base": "blog/research",
      "w": 1600,
      "h": 1000,
      "alt": "Strona Stabileo Research „Badania w inżynierii konstrukcji” z uwagą „Badania, nie narzędzie projektowe” i pierwszą pozycją do uruchomienia, ramą Lee (1968), pokazaną z prześledzoną ścieżką obciążenia.",
      "caption": "stabileo.com/research: każda strona podaje, co odtwarza i jak to sprawdzono."
    },
    {
      "k": "p",
      "t": "Opublikowane strony artykułów obejmują: Shauer (2025), pękanie metodą pola fazowego; Grossman i Boudaoud (2026), sieci sprężyn; Andreassen i in. (2011), optymalizację topologii; Ferrari i Sigmund (2025), stateczność ramy Roordy; Pastrana i in. (2026), poszukiwanie kształtu sieci cięgnowych; Zmyślony, Khan i Biggins (2026), przeskakujące łuki; oraz Fairclough i in. (2026), powłoki siatkowe."
    },
    {
      "k": "p",
      "t": "Klasyczne przykłady silnika to MacNeal–Harder, tor przeszkód dla powłok (shell obstacle course), elastyka Mattiassona, Riks/Crisfield, Newmark, CQC, zniszczenie plastyczne, płyta Naviera, rama Lee i łuk DaDeppo–Schmidta. Strony odróżniają obliczenia na żywo od odtwarzania zapisu i pokazują ograniczenia swoich porównań. Porównanie z teorią Koitera u Ferrariego jest niedokończone; Fairclough obejmuje jeden przykład z pięcioma węzłami; skok równowagi przeskakującego łuku nie jest symulacją stanu przejściowego."
    },
    {
      "k": "p",
      "t": "Publikujemy zakres i dowody i przeglądamy je publicznie. Wyniki badań nie są wynikami projektowymi, a zgodność z przykładami porównawczymi nie jest certyfikacją."
    },
    {
      "k": "table",
      "caption": "Dostępne dziś:",
      "head": [
        "Oferta",
        "Liczba"
      ],
      "rows": [
        [
          "Strony artykułów do uruchomienia",
          "7"
        ],
        [
          "Strony przykładów porównawczych silnika",
          "10"
        ],
        [
          "Kalkulatory",
          "8"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Testy też trzeba sprawdzać"
    },
    {
      "k": "p",
      "t": "Niektóre strony były błędne, ponieważ błędne były nasze modele testowe. Każda strona przykładu porównawczego silnika i odpowiadający jej test CI silnika wczytują teraz ten sam plik przypadku, więc poprawka modelu aktualizuje oba. Niektóre tymczasowe porównania pozostają jawnie pomijane w CI i jeszcze nie blokują scaleń; uzupełniamy te porównania."
    },
    {
      "k": "p",
      "t": "Poprawiliśmy odniesienia Mattiassona i sposób uwzględnienia wydłużenia osiowego (#845), ramę o sztywnych węzłach porównywaną ze wzorem dla kratownicy pracującej wyłącznie osiowo (#846) oraz błędne modele podparcia i obciążenia powłok (#810). Zmieniamy sposób budowania przykładów porównawczych, aby ten rodzaj błędu nie mógł przejść ponownie. Pierwsza część już działa: każdy przykład porównawczy jest specyfikacją z dwoma niezależnymi odniesieniami, które muszą się zgadzać, oraz z automatycznymi sprawdzeniami przyłożonego obciążenia, bilansu reakcji i symetrii, w tym połowy modelu względem pełnego modelu. Dodajemy zbieżność na trzech lub więcej siatkach, test błędu znaku, który dowodzi, że każdy przykład porównawczy może nie przejść, oraz zatwierdzenie podstawowego zbioru przez inżyniera."
    },
    {
      "k": "img",
      "base": "blog/research-mattiasson",
      "w": 1600,
      "h": 1000,
      "alt": "Strona przykładu porównawczego elastyki wspornika Mattiassona (1981), karta Wyniki: wykres u/L i v/L w funkcji PL²/EI z krzywymi Stabileo i kółkami dla odniesień analitycznych oraz tabela wartości z ich błędami względnymi. Po lewej „5 z 5 sprawdzeń przechodzi” i „Badania, nie narzędzie projektowe”.",
      "caption": "Poprawiona strona Mattiassona: odpowiedź silnika względem dwóch niezależnych odniesień analitycznych."
    },
    {
      "k": "p",
      "t": "Wbudowujemy też jednostki w system typów (#864), aby pomyłki kN/N czy m/mm były wychwytywane podczas kompilacji. Pierwsza część, dla ścieżki materiałów i przekrojów ram 2D, trafiła do kodu 3 listopada."
    },
    {
      "k": "h",
      "t": "Runda 2: każda strona przejrzana ponownie"
    },
    {
      "k": "p",
      "t": "Każda opublikowana strona badań przeszła następnie drugi przegląd, wykonany kolejno przez trzy modele AI (Kimi, potem Codex, potem Claude), a każde ustalenie, które mogliśmy zweryfikować, zostało poprawione. Piętnaście stron poprawiono razem i opublikowano 4 listopada (#1068): sześć artykułów (Shauer, Pastrana, Ferrari, Zmyślony, Grossman i Fairclough) i dziewięć przykładów porównawczych silnika (Newmark, Riks/Crisfield, Navier, Lee, MacNeal–Harder, DaDeppo–Schmidt, przykład zniszczenia plastycznego według Horne’a, SRSS/CQC oraz Mattiasson, który miał trzecią rundę). Żadna tolerancja nie została poluzowana i żaden test nie został usunięty. Przegląd przez praktykujących inżynierów jest jeszcze przed nami."
    },
    {
      "k": "ul",
      "items": [
        "MacNeal–Harder porównywał wartości bezwzględne, więc wynik z błędnym znakiem przeszedłby. Odniesienia mają teraz znak, a test odrzuca odwróconą odpowiedź w każdym przypadku.",
        "Riks/Crisfield mógł zgłosić punkt graniczny bez spadku obciążenia. Punkt graniczny wymaga teraz takiego spadku między zbieżnymi krokami; strona mówi, że obliczenie przechodzi przez górny punkt graniczny, zamiast „śledzi przeskok”, a jej tolerancje zmieniły się z 5% na wartości od 5e-3 do 1e-5.",
        "Navier wyjaśniał błąd MITC4 zamiast go mierzyć. Teraz jest porównywany z niezależnym szeregiem Reissnera–Mindlina, a błąd MITC4 przy podparciu twardym spada z −1,951% przy siatce 4×4 do −0,036% przy 32×32, ze zbieżnością drugiego rzędu.",
        "Strony mówią, z czym są porównywane. Newmark jest sprawdzany względem dokładnych rozwiązań w postaci zamkniętej, a nie „kodu autora”; SRSS/CQC jest ilustracją metody, a nie odtworzeniem budynku z artykułu; oszacowania zniszczenia plastycznego są naszymi własnymi wyprowadzeniami ręcznymi, a nie cytatem; odniesienie 1,83 kN dla ramy Lee jest odczytem z opublikowanego rysunku, więc deklarujemy tylko różnice w pełnych procentach."
      ]
    },
    {
      "k": "h",
      "t": "Na telefonach i tabletach"
    },
    {
      "k": "p",
      "t": "Pomiary na działającej stronie pokazały, że strony badań nie wychodziły poza ekran telefonu, ale eksperyment znajdował się pod całym artykułem, przeglądarka modelu była ściśnięta (356×189 px dla płyty kwadratowej), a każda strona miała od 25 do 40 kontrolek mniejszych niż 32 px i od 14 do 20 fragmentów tekstu mniejszych niż 12 px. Teraz eksperyment jest zaraz po tytule, przeglądarka modelu ma rozmiar dopasowany do modelu, kontrolki mają co najmniej 44 px, a tekst co najmniej 12 px (#831)."
    },
    {
      "k": "img",
      "base": "blog/research-phone",
      "w": 1600,
      "h": 1000,
      "alt": "Dwa zrzuty ekranu Stabileo Research z telefonu obok siebie, o szerokości 390 px. Po lewej strona sieci cięgnowej według Pastrany i in. (2026), „Cztery cięgna, jedna równowaga”, z przeglądarką modelu zaraz pod tytułem; po prawej przykład porównawczy płyty Naviera, którego przeglądarka modelu wypełnia szerokość ekranu i pokazuje przemieszczenie płyty w dół.",
      "caption": "Research na telefonie: eksperyment po tytule i przeglądarka modelu szeroka jak ekran."
    },
    {
      "k": "p",
      "t": "Stałe sprawdzenie renderuje galerię i każdą stronę do uruchomienia przy 360, 390, 844×390 i 810 px, po hiszpańsku, angielsku i portugalsku, i kończy się niepowodzeniem przy poziomym przepełnieniu, małych kontrolkach, małym tekście lub przeglądarce modelu, której brakuje, która jest za mała lub znajduje się za nisko. Pierwsze przebiegi wykryły rzeczywiste błędy i poprawiono układy stron, a nie sprawdzenie: przeglądarka modelu Mattiassona miała 187 px wysokości na telefonie w poziomie, a teraz ma 280 px, a wykres zbieżności drukował etykiety o wielkości 9 px. Test przepływu tekstu wykrył, że karty strony Shauera wychodziły poza ekran po portugalsku i turecku przy 360 px."
    },
    {
      "k": "h",
      "t": "Osiem kalkulatorów z przejściem do edytora"
    },
    {
      "k": "p",
      "t": "Stabileo Tools ma teraz darmowe kalkulatory dla belek swobodnie podpartych, wsporników, wyboczenia sprężystego słupów, belek ciągłych, ram portalowych o jednym polu, kratownic płaskich, linii wpływu obciążeń ruchomych i częstotliwości drgań giętnych belek. Korzystają z produkcyjnego silnika, pokazują niezależne porównania klasyczne i podają swoje założenia. Każdy otwiera swój model w pełnym edytorze. To narzędzia analizy, a nie kompletne sprawdzenia normowe."
    },
    {
      "k": "img",
      "base": "blog/tools",
      "w": 1600,
      "h": 1000,
      "alt": "Strona Stabileo Tools „Darmowe kalkulatory inżynierskie”, zaczynająca się od kalkulatora belki swobodnie podpartej: belka pod obciążeniem rozłożonym z linią ugięcia i przyciskiem Otwórz.",
      "caption": "stabileo.com/tools: osiem kalkulatorów na produkcyjnym silniku."
    },
    {
      "k": "h",
      "t": "Zabezpieczenie przed błędnymi wynikami"
    },
    {
      "k": "p",
      "t": "Zabezpieczamy każdy znany problem dający błędne wyniki: odmowy lub ostrzeżenia w silniku zawierają identyfikator znanego problemu, zamiast zwracać niesprawdzoną liczbę (#807, scalone 5 listopada). Każda odmowa jest testowana, w tym dla nieobsługiwanych modeli dynamicznych z odsunięciami prętów lub powłok."
    },
    {
      "k": "p",
      "t": "Testy metamorficzne ujawniły błędy niezmienniczości: równoważne modele mogły być odrzucane po obrocie, odbiciu lub przeskalowaniu jednostek. Teraz uruchamiamy zestaw testów metamorficznych przy każdej zmianie, aby wychwytywać takie regresje. Dodajemy nocne przebiegi losowych modeli, które grupują ustalenia według przyczyny źródłowej i zakładają jedno zgłoszenie na każdą przyczynę."
    },
    {
      "k": "h",
      "t": "Od tego czasu: od 1 do 3 listopada"
    },
    {
      "k": "ul",
      "items": [
        "Tryb analizy w PRO jest ukończony. Wyniki, które były błędne bez ostrzeżenia, są poprawione: generator obciążeń nie obciąża już okapów hali jak stropu, a ciężar sejsmiczny kondygnacji obejmuje teraz płyty i ściany narysowane jako powłoki, które wcześniej pomijał (#1076).",
        "Eksporty działają na rzeczywistych budynkach. Duże arkusze Excela są zapisywane wiersz po wierszu, a raport budynku sześciokondygnacyjnego powstaje w około dziesięć sekund zamiast czterech minut. „Sprawdź wyeksportowany raport” porównuje teraz wydrukowane liczby, a nie tylko odciski (#1076).",
        "PRO zyskał wbudowaną pomoc, którą można wyłączyć, stan zapisu w nagłówku, raport po analizie, wyniki płyt oraz przeglądarkę tylko do odczytu dla udostępnionych modeli z opcją „Duplikuj i edytuj” (#1077, #1078).",
        "Mnożnik wyboczeniowy powyżej jego niezależnie certyfikowanego górnego oszacowania jest teraz odrzucany, w 2D i 3D (#817, wersja wyników 6). Uruchom ponownie certyfikację, zanim oprzesz się na wcześniejszym certyfikacie wyboczeniowym.",
        "Linki udostępniania z liczbami nieskończonymi albo z prętami, podporami lub obciążeniami wskazującymi na coś, czego brakuje, są odrzucane, zamiast być otwierane (#1058).",
        "Zestaw testów niezmienniczości sprawdza teraz sześć priorytetowych analiz przy obrocie, odbiciu i superpozycji, a cztery z nich przy równomiernym skalowaniu sztywności (#1060)."
      ]
    },
    {
      "k": "h",
      "t": "Sprawdzenia, które odpowiadają w dwadzieścia minut"
    },
    {
      "k": "p",
      "t": "Zanim trafi do main, każda zmiana w Stabileo przechodzi sprawdzenia, na które może wpłynąć, a zmiana w silniku przechodzi je wszystkie: testy silnika, testy jednostkowe aplikacji webowej, kompilacje produkcyjne, testy end-to-end w przeglądarce, migawki wyników i sprawdzenie determinizmu. Poprawka bezpieczeństwa jest tylko tak szybka jak te sprawdzenia, dlatego 4 listopada zajęliśmy się ich szybkością. Najpierw zmierzyliśmy. W czystym przebiegu kolejki scalania trwającym od 44 do 47 minut testy silnika i testy jednostkowe kończyły się od 8 do 15 minut przed końcem, więc uruchamianie większej ich liczby równolegle nic by nie dało. Czas szedł na budowanie pakietów badań jeden po drugim i na najwolniejszy fragment (shard) testów end-to-end. Po ich skróceniu najwolniejszy fragment był wolny z powodu przygotowania środowiska: w jednym przebiegu spędził 7,2 ze swoich 16 minut na testach, a sześć i pół na pobieraniu pakietów przeglądarki z wolnego serwera lustrzanego."
    },
    {
      "k": "ul",
      "items": [
        "Kompiluj raz, testuj to, co skompilowano. Testy kompilacji produkcyjnej wykonywały pięć własnych dodatkowych kompilacji, w tym cztery tego samego drzewa, które CI właśnie skompilowało; te cztery wczytują teraz tamtą kompilację (#1411). Każda kompilacja ma znacznik wszystkiego, z czego ją zbudowano, a test kończy się niepowodzeniem, nigdy nie jest pomijany, jeśli znacznik nie pasuje do drzewa, na którym jest uruchamiany.",
        "Pamięć podręczna według danych wejściowych. Każdy pakiet badań jest zapisywany w pamięci podręcznej pod kluczem własnych danych wejściowych, w tym silnika, który linkuje każdy pakiet, więc zmiana w jednym artykule przebudowuje tylko ten artykuł, a zmiana w silniku przebudowuje wszystkie. Pull request ponownie wykorzystuje pakiety, które kolejka scalania już zbudowała z tych samych danych wejściowych, po sprawdzeniu każdego pliku względem jego sumy kontrolnej, i może czytać tę pamięć podręczną, ale nigdy do niej nie zapisuje (#1395). Pakiety przeglądarki też pochodzą z pamięci podręcznej, a nie z serwera lustrzanego (#1413).",
        "Uruchamiaj tylko to, na co zmiana może wpłynąć. Zmiana w dokumentacji niczego nie buduje i zajmuje minutę lub dwie zamiast pełnego przebiegu. Zmiana dotycząca tylko strony internetowej pomija zadania silnika, ale zachowuje wszystkie fragmenty testów end-to-end, ponieważ 59 z 281 specyfikacji czyta tekst na ekranie (#1381). W kolejce zakres każdego wpisu wyznacza jego własny diff względem wpisu przed nim, co jest poprawne, ponieważ wpis jest scalany tylko wtedy, gdy przeszły wszystkie wpisy przed nim; gdy diffu brakuje lub jest niejasny, uruchamiane jest wszystko (#1400).",
        "Zrównoważ najwolniejszą ścieżkę. Testy end-to-end działają w 14 fragmentach zamiast 10, zrównoważonych według zmierzonych czasów (#1382). Stara tabela czasów przewidywała 41,5 minuty testów tam, gdzie przebieg trwał 69,8."
      ]
    },
    {
      "k": "table",
      "caption": "Czas rzeczywisty udanych przebiegów CI, które uruchomiły wszystkie zadania, od utworzenia do ostatniego zadania, zmierzony przez API GitHub Actions. Przed: 4 listopada, od 08:00 UTC (pull requesty) lub 13:48 UTC (kolejka scalania) do 21:10 UTC; po: od 21:15 UTC do 03:00 UTC 5 listopada.",
      "head": [
        "Przebiegi",
        "Liczba",
        "Mediana",
        "Zakres"
      ],
      "rows": [
        [
          "Kolejka scalania, przed",
          "20",
          "42 min",
          "od 25 do 56 min"
        ],
        [
          "Kolejka scalania, po",
          "10",
          "20 min",
          "od 15 do 26 min"
        ],
        [
          "Pull requesty (pierwsza próba), przed",
          "69",
          "59 min",
          "od 35 do 127 min"
        ],
        [
          "Pull requesty (pierwsza próba), po",
          "19",
          "27 min",
          "od 16 do 45 min"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Czerwone sprawdzenie, które nie jest winą zmiany"
    },
    {
      "k": "p",
      "t": "Awaria spowodowana przez sieć lub utraconą maszynę to szum, ale też czerwone sprawdzenie, któremu ktoś musi się przyjrzeć, a nawyk ponownego uruchamiania czerwonych sprawdzeń to sposób, w jaki przepuszcza się rzeczywistą awarię. Dlatego nieudane zadania pull requesta są uruchamiane ponownie raz, automatycznie, tylko wtedy, gdy każde nieudane zadanie niesie pozytywny dowód awarii infrastruktury: przekroczenie czasu w kroku pobierania, maszynę CI utraconą w trakcie zadania, błąd sieci kończący ostatnią próbę pobierania (#1380). Wszystko, co wygląda na niepowodzenie testu w dowolnym miejscu logu, blokuje ponowne uruchomienie, podobnie jak wszystko, czego klasyfikator nie rozpoznaje. Dzięki temu mechanizm pozostaje zachowawczy: uruchamia ponownie najwyżej raz i nigdy po nieudanym kroku testów. Nie jest to gwarancja: sporadyczna awaria, którą klasyfikator błędnie odczyta jako awarię infrastruktury, mogłaby przejść przy ponownym uruchomieniu, i dlatego wszystko, czego nie rozpoznaje, blokuje ponowne uruchomienie."
    },
    {
      "k": "p",
      "t": "Dwie kolejne poprawki usunęły fałszywe alarmy. Przebieg pull requesta anulowany dlatego, że zastąpił go nowszy przebieg na tym samym commicie, pokazywał wcześniej czerwone wymagane sprawdzenie; teraz pomija to sprawdzenie, ale dopiero po potwierdzeniu, że nowszy przebieg istnieje i nie zakończył się niepowodzeniem, ponieważ pominięte wymagane sprawdzenie liczy się jako zaliczone (#1397). A zawieszone pobieranie mogło zostawić proces trzymający blokadę menedżera pakietów, więc ponowna próba kończyła się niepowodzeniem na blokadzie, a nie na pobieraniu; próba jest teraz uznawana za zawieszoną dopiero po kilku minutach bez wyjścia, jest zatrzymywana razem ze wszystkim, co uruchomiła, a ponowna próba czeka na blokadę (#1408)."
    },
    {
      "k": "h",
      "t": "Co dalej"
    },
    {
      "k": "p",
      "t": "Uzupełniamy otwarte porównania i przyspieszamy stronę i solwer. Następne w planie są pakiet Pythona (pip install stabileo) i publiczny podręcznik weryfikacji generowany z przykładów porównawczych."
    }
  ]
};

export default body;
