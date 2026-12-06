import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Gdzie zawodzą reguły konstrukcyjne: 19 otwartych prac, dowody w Lean i 149 zapisów trzęsień ziemi",
  "excerpt": "Przy 1,3 % mniej stali, rozłożonej według obwiedni Legendre’a, udział zniszczeń w górnej połowie 8-kondygnacyjnej ramy spada z 73,2 % do 3,4 %. Większe tarcie obniża standardowe oszacowanie dla kamiennego filara. 19 otwartych prac o tym, gdzie zawodzą reguły. Żadna nie jest narzędziem projektowym.",
  "blocks": [
    {
      "k": "p",
      "t": "Weźmy wyidealizowaną 8-kondygnacyjną stalową ramę momentową, zwymiarowaną według rozkładu zastępczych sił poziomych z ASCE 7-22, i wstrząsajmy nią aż do zniszczenia 149 zarejestrowanymi ruchami podłoża. Przy tłumieniu modalnym o zniszczeniu decyduje najwyższa kondygnacja w 108 ze 149 zapisów. Teraz rozłóżmy projektową siłę poprzeczną według obwiedni Legendre’a, co daje 1,3 % mniej stali. Udział zniszczeń skupionych w górnej połowie spada z 73,2 % do 3,4 %, a intensywność zniszczenia rośnie o 24,4 %: aby przewrócić ramę, potrzeba silniejszych drgań."
    },
    {
      "k": "p",
      "t": "Weźmy filar z dwóch kamiennych bloków o suchej spoinie i zwiększmy tarcie między nimi. Większe tarcie może filar tylko wzmocnić. A jednak standardowe wypukłe dolne oszacowanie jego obciążenia niszczącego spada, co najmniej o 0,3685, dokładnie tam, gdzie współczynnik tarcia osiąga 1/√2."
    },
    {
      "k": "p",
      "t": "Postawmy obok siebie dwa identyczne budynki, oba o okresie 1,0 s. W teorii liniowej poruszają się zgodnie i nigdy się nie stykają. Zostawmy jeden sprężysty, drugi zaprojektujmy ze współczynnikiem redukcji nośności 6, tak aby się uplastycznił, a kombinacja pierwiastka z sumy kwadratów (SRSS) stosowana do odsuwania budynków zostaje przekroczona w 55,7 % do 63,1 % ze 149 zarejestrowanych ruchów podłoża, zależnie od modelu histerezy."
    },
    {
      "k": "p",
      "t": "Wyniki te pochodzą z wydania v8.3.0 naszych badań z mechaniki konstrukcji, opublikowanego 5 grudnia: 19 otwartych prac Federica Carrone, Bautisty Chesty i Diega Kingstona (FIUBA i Stabileo), na licencji CC BY 4.0, z 18 bibliotekami Lean 4, które budują się bez ani jednego sorry (62 618 wierszy, 1 603 udowodnione deklaracje), oraz, w samym głównym zestawie Pracy 04, 99 028 nieliniowymi próbami sejsmicznymi na 149 zarejestrowanych akcelerogramach. Dziesięć prac to matematyka stosowana i weryfikacja formalna (Nurt 1); dziewięć to inżynieria konstrukcji, sejsmiczna i geotechniczna (Nurt 2). Ten podział jest celowy. Samą symulację można zbyć jako przypadki, które akurat policzono, a samo twierdzenie jako wyidealizowany model. Razem twierdzenie mówi, gdzie reguła musi zawieść i o ile, a zarejestrowane ruchy podłoża mówią, jak często to się zdarza."
    },
    {
      "k": "p",
      "t": "W Zenodo jest 20 rekordów, po jednym na pracę i pełne archiwum, wszystkie w otwartym dostępie. Zenodo przechowuje pełny publiczny zrzut, a repozytorium Stabileo na GitHubie zawiera kopię wydania bez prywatnych plików wewnętrznych."
    },
    {
      "k": "note",
      "t": "Badania, nie narzędzie projektowe. To preprinty: żaden nie przeszedł jeszcze recenzji w czasopiśmie, a wymienione niżej czasopisma są celami, nie przyjęciami. Nic w nich nie zmienia sposobu, w jaki Stabileo oblicza wynik projektowy."
    },
    {
      "k": "h",
      "t": "Mniej stali, brak zniszczeń najwyższej kondygnacji i błąd w OpenSees"
    },
    {
      "k": "p",
      "t": "Wyidealizowane płaskie stalowe ramy momentowe bez wypełnienia, zwymiarowane według rozkładu zastępczych sił poziomych z ASCE 7-22, mają skłonność do zniszczenia na górnych kondygnacjach. W 8-kondygnacyjnym archetypie z tłumieniem modalnym 73,2 % zniszczeń skupia się w górnej połowie, a sama najwyższa kondygnacja decyduje w 108 ze 149 zapisów. Praca 04 wyjaśnia dlaczego, za pomocą kawałka klasycznej matematyki."
    },
    {
      "k": "p",
      "t": "Jeśli zamodelować ramę jako kontinuum ścinane, którego sztywność maleje z wysokością jak parabola, jej postacie drgań okazują się nieparzystymi wielomianami Legendre’a. Ku dachowi druga i trzecia postać mają 4 i 8 razy większą dźwignię kondygnacyjnej siły poprzecznej niż pierwsza. To daje wzmocnienie górnych kondygnacji w postaci zamkniętej i obwiednię, według której można je zwymiarować. W 8-kondygnacyjnej ramie z tłumieniem modalnym rozłożenie siły poprzecznej według tej obwiedni zmniejsza skupienie zniszczeń w górnej połowie z 73,2 % do 3,4 %, przy 1,3 % mniej stali i intensywności zniszczenia wyższej o 24,4 %."
    },
    {
      "k": "img",
      "base": "blog/papers-legendre-collapse",
      "w": 1600,
      "h": 494,
      "alt": "Trzyczęściowy rysunek z Pracy 04: postacie Legendre’a, które przy dachu dochodzą do 4 i 8 razy większej dźwigni niż pierwsza postać, wykres słupkowy, na którym zniszczenia 8. kondygnacji spadają ze 108 ze 149 do zera, oraz przyrosty nośności ram od 4 do 20 kondygnacji.",
      "caption": "Praca 04. (a) Dźwignia przy dachu dla nieparzystych wielomianów Legendre’a: postacie 2 i 3 osiągają przy dachu 4× i 8× dźwignię kondygnacyjnej siły poprzecznej pierwszej postaci. (b) Kondygnacja decydująca o zniszczeniu w 8-kondygnacyjnej ramie z tłumieniem modalnym, 149 zapisów: rozkład ASCE 7-22 umieszcza 108 na 8. kondygnacji; obie obwiednie Legendre’a, ta z 1,3 % mniej stali i ta, która stal dodaje, nie umieszczają tam żadnego. (c) Przyrosty nośności od 4 do 20 kondygnacji, z 95 % przedziałami ufności."
    },
    {
      "k": "quote",
      "t": "Stali nie trzeba było dokładać. Trzeba ją było przesunąć."
    },
    {
      "k": "p",
      "t": "Obwiednia górnych kondygnacji usuwa decydujące zniszczenia najwyższej kondygnacji (0 ze 149) od 8 do 20 kondygnacji. Wyraźnie wygrywa z rozkładem Chao–Goel–Lee przy 8 i 12 kondygnacjach; przy 20 porównanie pozostaje nierozstrzygnięte. A są to modele badawcze, nie projekty: archetypy pomijają minimalną siłę poprzeczną w podstawie z ASCE 7-22, a każdy 20-kondygnacyjny archetyp przekracza graniczny współczynnik stateczności."
    },
    {
      "k": "p",
      "t": "Te przyrostowe analizy dynamiczne działają na własnym nieliniowym solverze dynamicznym Stabileo, z faktoryzacją pasmową i aktualizacjami Woodbury’ego, dlatego sprawdzono go z niezależnym solverem, OpenSeesPy 3.8.0. Zgodność uzyskano w 47 z 48 przypadków wzorcowych. Rozbieżność w zestawie weryfikacyjnym zwykle oznacza błąd w weryfikowanym kodzie. Tym razem nie: przyczyna tkwiła w samym OpenSees. IMKBilin::revertToLastCommit() nie przywraca sztywności stycznej, a szczytowy wskaźnik przemieszczenia międzykondygnacyjnego czwartej kondygnacji ramy kontrolnej zmienia się z 7,72 % na 10,03 %. Opisaliśmy to jako zgłoszenie błędu dla OpenSees."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/docs/errata/OPENSEES-3.8.0-IMKBilin-rollback-bug-report.md",
      "label": "Zgłoszenie błędu IMKBilin w OpenSees 3.8.0",
      "t": "Błąd, sposób jego odtworzenia i ramy A/B, które go ujawniają:"
    },
    {
      "k": "p",
      "t": "Praca 03 kwestionuje granicę, którą modele ram przyjmują za oczywistą: sztywną podstawę. Przy drganiach o ograniczonej energii przejście do sztywnej podstawy jest granicą osobliwą. Energia potrzebna do osiągnięcia danego przemieszczenia skacze co najmniej o stosunek mas, a przewidywany mechanizm zniszczenia może się odwrócić."
    },
    {
      "k": "h",
      "t": "Pierwsze uplastycznienie uruchamia zegar zniszczenia"
    },
    {
      "k": "p",
      "t": "Grawitacja osłabia ramę tym bardziej, im bardziej się ona przechyla: to efekt P-Δ. Praca 01 sprowadza problem do jednego sprężysto-plastycznego oscylatora destabilizowanego grawitacją i pobudza go słabym białym szumem. Każde wyjście poza granicę plastyczności zostawia plastyczne przesunięcie, które grawitacja utrzymuje, więc położenie równowagi się przesuwa, a następne wychylenie zaczyna się dalej: to zapadka. Praca dowodzi, że dopóki wzmocnienie pozostaje poniżej grawitacyjnego stosunku sztywności (α < θ), średnie czasy do pierwszego uplastycznienia, do wejścia w basen utraty stateczności i do osiągnięcia przemieszczenia niszczącego mają jeden wspólny wykładnik Freidlina–Wentzella, S = c(1 − θ)·Fy·qy."
    },
    {
      "k": "quote",
      "t": "W skali wykładniczej, która rządzi zdarzeniami rzadkimi, dojście do pierwszego uplastycznienia kosztuje tyle samo co dojście do zniszczenia."
    },
    {
      "k": "p",
      "t": "Każda deterministyczna droga do zniszczenia kosztuje ściśle więcej, co najmniej pięć razy więcej przy θ = 0,2 bez wzmocnienia. A gdy wzmocnienie kinematyczne osiąga grawitacyjny stosunek sztywności, funkcja tempa skacze: to przejście fazowe, z własnym skalowaniem."
    },
    {
      "k": "img",
      "base": "blog/papers-first-yield-ratchet",
      "w": 1600,
      "h": 719,
      "alt": "Dwuczęściowy rysunek z Pracy 01: dwuliniowy wykres siła–przemieszczenie P-Δ, który mięknie po uplastycznieniu, oraz przebieg czasowy, w którym przemieszczenie i pamięć plastyczna rosną skokowo od pierwszego uplastycznienia do zniszczenia.",
      "caption": "Praca 01. (a) Dwuliniowa histereza P-Δ: po przekroczeniu granicy plastyczności siła przywracająca mięknie w stronę utraty stateczności pod grawitacją, a każde plastyczne wychylenie przesuwa gałąź sprężystą i jej położenie równowagi. (b) Przykładowa trajektoria przy słabym szumie: pierwsze uplastycznienie, wejście w basen utraty stateczności i zniszczenie, z pamięcią plastyczną rosnącą skokowo jak zapadka."
    },
    {
      "k": "p",
      "t": "Ta sama praca pokazuje, że w dwukondygnacyjnych ramach podwójnych jedna liczba redystrybucji rozstrzyga, który z dwóch mechanizmów zniszczenia wystąpi. Praca 09 zamienia wykładniki na prawdopodobieństwa: nieasymptotyczne oszacowanie prawdopodobieństwa zniszczenia powyżej deterministycznej bariery energetycznej, zbudowane z miar gaussowskich biblioteki Mathlib."
    },
    {
      "k": "p",
      "t": "Praca 14 dotyczy innego rzadkiego zdarzenia: belki spoczywającej na podkładkach rozdzielonych losowymi szczelinami. Belka wyboczy się przy obciążeniu wyznaczonym przez jedną najdłuższą szczelinę, gdy każdą szczelinę skoryguje się o podatność jej sąsiadów. Dowód przechodzi przez symplektyczne macierze przejścia 4×4 i macierzową rekurencję Riccatiego, a scentrowana długość wyboczeniowa podlega prawu wartości ekstremalnych Gumbela przesuniętemu o tę podatność."
    },
    {
      "k": "h",
      "t": "Gdy „po bezpiecznej stronie” działa odwrotnie: tarcie, grunt, kołysanie i izolatory"
    },
    {
      "k": "p",
      "t": "Wróćmy do kamiennego filara. Prace 10 i 11 badają niestowarzyszoną analizę nośności granicznej z tarciem, tę, która rządzi murem na sucho, gruntem i skałą. Dla filara z dwóch bloków standardowe wypukłe dolne oszacowanie spada co najmniej o 0,3685 dokładnie tam, gdzie tarcie osiąga 1/√2, choć większe tarcie może filar tylko wzmocnić. Przyczyną jest nieobciążony kontakt, który pozwala na rozdzielony poślizg bez kosztu. Lokalny warunek znaku go usuwa, a dokładne certyfikaty wymierne dają dolne oszacowania od początku do końca."
    },
    {
      "k": "img",
      "base": "blog/papers-friction-pier",
      "w": 1600,
      "h": 826,
      "alt": "Dwuczęściowy rysunek z Pracy 10: filar z dwóch kamiennych bloków pod obciążeniem poziomym oraz wykres obciążenia niszczącego w funkcji tarcia, na którym standardowe dolne oszacowanie gwałtownie spada przy współczynniku tarcia 1/√2.",
      "caption": "Praca 10. (a) Filar z przyporą z dwóch bloków. (b) Mnożnik obciążenia niszczącego w funkcji tarcia: poprawione oszacowanie podąża za wartością dokładną, bazowe oszacowanie wypukłe spada nieciągle przy μ = 1/√2, a oszacowanie stowarzyszone wychodzi w strefę niebezpieczną. Zielone punkty to dokładne certyfikaty wymierne sprawdzone w Lean."
    },
    {
      "k": "p",
      "t": "Dla gruntu i skały redukcja Davisa z 1968 roku okazuje się niebezpieczna w całym zakresie kątów dylatancji. Na odtwarzalnym zespole bloków przeszacowuje rzeczywiste obciążenie niszczące o 9,1 % i 16,24 % przy dwóch z nich, podczas gdy plastyczność stowarzyszona przeszacowuje je o 24,3 %."
    },
    {
      "k": "quote",
      "t": "„Po bezpiecznej stronie” to twierdzenie z zakresem. Te prace znajdują, gdzie ten zakres się kończy."
    },
    {
      "k": "p",
      "t": "Prace 06 i 07 szukają najmniejszej energii ruchu podłoża, mierzonej intensywnością Ariasa, która przewraca smukły kołyszący się blok lub doprowadza izolator wahadłowy cierny do zadanego przemieszczenia, spośród wszystkich możliwych wymuszeń. Dla bloku infimum wynosi dokładnie 2 w jednostkach znormalizowanych dla współczynnika restytucji 0 < r ≤ 1/2 i można się do niego zbliżyć przewróceniem w skończonym czasie, a pojedyncze uderzenie wypada lepiej dla każdego r powyżej 1/2: to przejście fazowe."
    },
    {
      "k": "p",
      "t": "Dla izolatora optymalna liczba zmian kierunku rośnie przez nieskończoną kaskadę przejść pierwszego rzędu w miarę spadku tarcia. Monotoniczne pchanie jest optymalne powyżej μ = 0,37315…, a gdy znormalizowane tarcie dąży do zera, minimum zbliża się do 16μ/π, dwukrotności przewidywania zastępczego liniowego (Den Hartog). Praca 05 formułuje prawo ogólne: w granicy słabej dyssypacji zastępcza linearyzacja myli się co do energii potrzebnej do zniszczenia dokładnie o czynnik 2/(α + 1) dla tłumików o wykładniku prędkości α. Jest po bezpiecznej stronie dla tarcia Coulomba i podliniowych tłumików płynowych, dokładna tylko dla liniowego tłumienia wiskotycznego i po niebezpiecznej stronie dla oporu nadliniowego."
    },
    {
      "k": "h",
      "t": "Dwa budynki obok siebie i cena braku ostrzeżenia"
    },
    {
      "k": "p",
      "t": "Tu oba nurty się zazębiają. Praca 17 pyta, jak daleko od siebie mogą się przemieścić dwa liniowe oscylatory przy jednym spektrum odpowiedzi, a to pytanie stoi za przepisami o odstępach między budynkami w ASCE 7-22 §12.12.2 i EN 1998-1 §4.4.2.7. To problem miary minimalnej na miarach Radona, rozwiązany dokładnie. W granicy wolno zmiennej obwiedni ma postać zamkniętą w dwóch reżimach, z jawnym punktem, w którym reguła SRSS zostaje przekroczona, a ekstremum przy równych promieniach wynosi √2 razy graniczna reguła różnicy spektralnej."
    },
    {
      "k": "p",
      "t": "Praca 19 wprowadza do tej samej pary asymetrię uplastycznienia. Dwa identyczne liniowe budynki nigdy się nie zderzają, a gdy się różnią, Praca 17 daje dla SRSS strefę bezpieczną; asymetria uplastycznienia niszczy to znoszenie się. Praca dowodzi pięciu dokładnych twierdzeń i sprawdza je na czterech modelach histerezy: uniwersalne oszacowanie operatora play zachodzi z 0 naruszeń w 2 384 parach zapis–konfiguracja i z 0 w 1 043 w drugim badaniu. Gdy jeden budynek jest sprężysty, a drugi zaprojektowany ze współczynnikiem redukcji nośności 6, oba o okresie 1,0 s, SRSS osiągniętych szczytów zostaje przekroczona w 55,7 % do 63,1 % zapisów, zależnie od modelu. Zastępcza liniowa DDC zawsze leży poniżej SRSS, a 1 341 przebiegów OpenSeesPy potwierdza ten trend."
    },
    {
      "k": "quote",
      "t": "Teoria liniowa mówi, że bliźniaki poruszają się zgodnie. Niech jeden się uplastyczni, a reguła odstępu zostaje przekroczona w większości zapisów."
    },
    {
      "k": "p",
      "t": "Praca 16 wycenia samo ostrzeżenie: ile kosztuje izolator o ograniczonym skoku zobaczenie ruchu podłoża z opóźnieniem. Istnieje ostry skok, poniżej którego wysiłek sterowania w najgorszym przypadku rośnie jak 1/δ. Na kontinuum impulsów rozważanym w pracy stała wynosi dokładnie v²/4, dwa razy tyle co dla dwóch impulsów skrajnych. Bez podglądu i przy skoku 0,25 m dokładny certyfikat wymierny pokazuje, że koszt jest co najmniej o 19,80 % wyższy niż dla skrajnej pary czysto bezwładnościowej. Na 83 zarejestrowanych ruchach podłoża wyłączonych z projektowania 2-sekundowy podgląd zmniejsza stosunek wysiłku z około 8,6 do około 1,5; ta ostatnia liczba jest numeryczna i warunkowa, nie jest twierdzeniem."
    },
    {
      "k": "h",
      "t": "Komputer, który sprawdza dowód: siatki, kratownice, cięgna i czujniki"
    },
    {
      "k": "p",
      "t": "Praca 08 nie wymaga od nikogo zaufania do solvera elementów skończonych. Niezaufany solver dla trójwymiarowej sprężystości z kwadratowymi czworościanami buduje zrównoważone naprężenia na podziałach Alfelda, z każdą resztą równowagi równą dokładnie zeru w liczbach wymiernych, a sprawdzarka udowodniona w Lean 4 je przyjmuje albo odrzuca. Odtwarza do 50 400 podczworościanów (245 889 stopni swobody) w 33,9 s, a w narożu Fichery adaptacyjne zagęszczanie obniżyło certyfikowane oszacowanie błędu względnego z 51,39 % do 21,38 %."
    },
    {
      "k": "p",
      "t": "Praca 12 zajmuje się kratownicami o minimalnym ciężarze, gdy uwzględni się wyboczenie Eulera. Oczywisty skrót, przeskalowanie plastycznego rozwiązania Michella, daje projekty nawet o 39,7 % cięższe niż certyfikowane projekty dopuszczalne. Optymalność globalną certyfikują rozgałęzione drzewa Positivstellensatz, a w kratownicach sprężystych optimum leży na zdegenerowanej gałęzi oderwanej od wnętrza przestrzeni projektowej."
    },
    {
      "k": "p",
      "t": "Praca 13 sprawdza superstateczność Connelly’ego tensegracji w dokładnej arytmetyce wymiernej, z oszacowaniami przeskoku dla pary cięgien, które się luzują. Praca 15 pyta, co mogą certyfikować pomiary drgań. Dla sprężysto-idealnie plastycznego budynku ścinanego pełny zbiór częstotliwości własnych nie wyznacza plastycznego obciążenia niszczącego, a praca dokładnie ogranicza tę niejednoznaczność. Pełne dane modalne zmierzone na pierwszej i najwyższej kondygnacji wyznaczają wszystkie stosunki sztywności i mas z dokładnością do skali, bez założeń wstępnych o masach. Ciągłe układy czujników przy podstawie lub przy dachu mają dokładne progi, w liczbie oprzyrządowanych kondygnacji, przy których odtworzenie sztywności przechodzi z możliwego w niemożliwe, przy znanych masach: masach oprzyrządowanych kondygnacji i całkowitej masie powyżej układu dla układu przy podstawie, masach oprzyrządowanych kondygnacji przy dachu dla układu przy dachu. Przy dwóch zmierzonych postaciach i znanych masach obciążenie niszczące można certyfikować pod podanym warunkiem nawet wtedy, gdy sztywności górnych kondygnacji nie da się odtworzyć. Kilka przypadków rozstrzygają przedziałowe dowody Krawczyka prowadzone do 55 cyfr."
    },
    {
      "k": "p",
      "t": "Praca 02 pyta, kiedy dynamiczna granica sztywno-plastyczna komutuje z minimalizacją energii w tłumionym pręcie ścinanym. Znajduje punkt trójkrytyczny w pobliżu α = 0,3873 i lukę promieniowania, która łamie komutację, udowodnione dla zredukowanego stacjonarnego modelu kontaktu; odpowiedni wynik dla równania różniczkowego cząstkowego kontinuum pozostaje otwarty. Praca 18, o dolnych oszacowaniach energii dla dwuosiowego uplastycznienia i skręcania tarczy, jest wczesnym roboczym preprintem: nie przeszła jeszcze naszego wewnętrznego ślepego audytu, a jej wyniki należy czytać jako szkic."
    },
    {
      "k": "h",
      "t": "Dwa nurty w skrócie"
    },
    {
      "k": "p",
      "t": "Nurt 1 formułuje twierdzenia i ich dowodzi narzędziami analizy stosowanej: wielkich odchyleń, sterowania minimaksowego, dualności miar Radona, symplektycznych macierzy przejścia i odwrotnej teorii spektralnej. Wybrane twierdzenia skończenie wymiarowe, przypięte w bibliotece Lean każdej pracy (algebra, macierze, nierówności energetyczne i świadkowie wymierni), są ponownie udowadniane w Lean 4, więc komputer sprawdza każdy ich krok. Liczby bez postaci zamkniętej są zamykane arytmetyką przedziałową z kierunkowym zaokrąglaniem albo liczone dokładnie w arytmetyce wymiernej. Większość celuje w czasopisma SIAM (SIAP, SICON), JMPS, CMAME i Structural and Multidisciplinary Optimization."
    },
    {
      "k": "p",
      "t": "Nurt 2 zaczyna od konstrukcji i reguły, której używają inżynierowie. Modele są nieliniowe: przeguby plastyczne, kontakt, tarcie suche, kołysanie, płynięcie niestowarzyszone. Ruchy podłoża są zarejestrowane, nie syntetyczne: Prace 04 i 19 używają 149 zapisów z 21 trzęsień ziemi z lat 1999–2023 i obie są sprawdzone z OpenSeesPy 3.8.0, a Prace 10 i 11 opierają się na dokładnych certyfikatach wymiernych i świadkach zniszczenia. Badane reguły są wymienione punkt po punkcie (ASCE 7-22, Eurokod 8, SRSS, DDC Kasaiego, zastępcza linearyzacja, redukcja Davisa), a gdy któraś zawodzi, praca mówi gdzie i o ile. Większość celuje w Earthquake Engineering and Structural Dynamics (EESD), International Journal of Solids and Structures, Computers and Geotechnics i Engineering Structures."
    },
    {
      "k": "table",
      "caption": "Wydanie v8.3.0 w liczbach. Każda biblioteka Lean buduje się bez ani jednego sorry i korzysta wyłącznie ze standardowych aksjomatów propext, Classical.choice i Quot.sound.",
      "head": [
        "Pozycja",
        "Liczba"
      ],
      "rows": [
        [
          "Prace",
          "19"
        ],
        [
          "Rekordy w Zenodo (19 prac i pełne archiwum)",
          "20"
        ],
        [
          "Biblioteki Lean 4",
          "18"
        ],
        [
          "Pliki Lean",
          "88"
        ],
        [
          "Udowodnione deklaracje",
          "1 603"
        ],
        [
          "w tym theorem",
          "844"
        ],
        [
          "w tym lemma",
          "759"
        ],
        [
          "Wiersze kodu Lean",
          "62 618"
        ],
        [
          "sorry",
          "0"
        ],
        [
          "Zarejestrowane akcelerogramy w pracach 04 i 19",
          "149"
        ],
        [
          "Trzęsienia ziemi, z których pochodzą te zapisy",
          "21"
        ],
        [
          "Próby Stabileo serii głównej w pracy 04",
          "99 028"
        ],
        [
          "Łącznie w kampanii pracy 04, z 54 próbami o zagęszczonym kroku",
          "99 082"
        ],
        [
          "Przebiegi czasowe OpenSeesPy 3.8.0 w pracy 19",
          "1 341"
        ],
        [
          "Pliki zahaszowane w manifeście ze znacznikiem czasu",
          "1 244"
        ]
      ]
    },
    {
      "k": "table",
      "caption": "Nurt 1: matematyka stosowana, sterowanie optymalne i weryfikacja formalna. Każdy DOI otwiera się w doi.org.",
      "head": [
        "Praca",
        "Pytanie",
        "Docelowe czasopismo",
        "DOI"
      ],
      "rows": [
        [
          "01",
          "Kiedy obciążony grawitacją oscylator sprężysto-plastyczny zawala się przy słabym losowym wstrząsie?",
          "JMPS / SIAP",
          "10.5281/zenodo.24876304"
        ],
        [
          "02",
          "Czy minimalizacja energii wymuszenia komutuje z granicą sztywno-plastyczną w tłumionym pręcie ścinanym?",
          "IJSS / JMPS",
          "10.5281/zenodo.24876314"
        ],
        [
          "08",
          "Czy oszacowania błędu dla elementów skończonych 3D można certyfikować ściśle, sprawdzarką sprawdzoną maszynowo?",
          "CMAME",
          "10.5281/zenodo.24876344"
        ],
        [
          "09",
          "Co można udowodnić o prawdopodobieństwie zawalenia powyżej deterministycznej bariery energetycznej?",
          "Structural Safety",
          "10.5281/zenodo.24876348"
        ],
        [
          "12",
          "Czy kratownica o minimalnym ciężarze z wyboczeniem Eulera jest globalnie optymalna i czy można to certyfikować?",
          "SMO",
          "10.5281/zenodo.24876358"
        ],
        [
          "13",
          "Czy tensegracja jest superstabilna i jak daleko może odskoczyć luzująca się para lin?",
          "IJSS / JSV",
          "10.5281/zenodo.24876360"
        ],
        [
          "14",
          "Jak ulega wyboczeniu element na podporach rozmieszczonych losowo?",
          "SIAP",
          "10.5281/zenodo.24876362"
        ],
        [
          "15",
          "Co pełne widmo drgań może certyfikować o nośności statycznej?",
          "SIAP",
          "10.5281/zenodo.24876365"
        ],
        [
          "16",
          "Ile kosztuje izolator o ograniczonym skoku brak podglądu trzęsienia ziemi?",
          "SICON",
          "10.5281/zenodo.24876369"
        ],
        [
          "17",
          "Jak daleko od siebie mogą się przemieścić dwa liniowe budynki przy wspólnym spektrum odpowiedzi?",
          "SIAP",
          "10.5281/zenodo.24876375"
        ]
      ]
    },
    {
      "k": "table",
      "caption": "Nurt 2: inżynieria konstrukcji, sejsmiczna i geotechniczna oraz pełne archiwum wydania v8.3.0. Każdy DOI otwiera się w doi.org.",
      "head": [
        "Praca",
        "Pytanie",
        "Docelowe czasopismo",
        "DOI"
      ],
      "rows": [
        [
          "03",
          "Czy granica sztywności od sprężystej do sztywnej jest regularna, gdy energia wstrząsu jest ograniczona?",
          "IJSS / JMPS",
          "10.5281/zenodo.24876316"
        ],
        [
          "04",
          "Czy obwiednia sił poprzecznych może powstrzymać lokalizację zawalenia w górnych kondygnacjach stalowych ram momentowych?",
          "EESD / Engineering Structures",
          "10.5281/zenodo.24876324"
        ],
        [
          "05",
          "Kiedy linearyzacja równoważna źle ocenia energię sejsmiczną potrzebną do zniszczenia?",
          "EESD / Earthquake Spectra",
          "10.5281/zenodo.24876333"
        ],
        [
          "06",
          "Jaka jest najmniejsza intensywność Ariasa, która przewraca kołyszący się blok?",
          "EESD / PRSA",
          "10.5281/zenodo.24876337"
        ],
        [
          "07",
          "Jaka jest najmniejsza intensywność Ariasa, która doprowadza izolator wahadłowo-cierny do zadanego przemieszczenia?",
          "EESD / SIAP",
          "10.5281/zenodo.24876341"
        ],
        [
          "10",
          "Dlaczego bezpieczne dolne oszacowanie dla muru na sucho spada, gdy rośnie tarcie, i jak to naprawić?",
          "IJSS / CMAME",
          "10.5281/zenodo.24876353"
        ],
        [
          "11",
          "Kiedy stowarzyszona redukcja Davisa dla gruntu i skały jest niebezpieczna?",
          "Computers and Geotechnics",
          "10.5281/zenodo.24876355"
        ],
        [
          "18",
          "Energetyczne oszacowania dolne dla uplastycznienia dwuosiowego i skręcania przepony (preprint roboczy)",
          "Engineering Structures",
          "10.5281/zenodo.24876377"
        ],
        [
          "19",
          "Czy asymetria uplastycznienia łamie reguły odstępów dla sąsiednich budynków?",
          "EESD",
          "10.5281/zenodo.24876385"
        ],
        [
          "Pełne archiwum",
          "Pełny publiczny zrzut: rękopisy i ich źródła, biblioteki Lean i skrypty weryfikacyjne",
          "—",
          "10.5281/zenodo.24876554"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Co jest udowodnione, a co nie"
    },
    {
      "k": "ul",
      "items": [
        "Biblioteki Lean sprawdzają wybrane, przypięte stwierdzenia skończenie wymiarowe: algebrę, macierze, nierówności energetyczne, świadków przedziałowych i wymiernych, skończenie wymiarową teorię miary. Części analityczne i stochastyczne, takie jak oszacowania Freidlina–Wentzella w pracy 01, znakowane procesy Poissona w pracy 14 i słaba-* zwartość w pracy 16, są udowodnione ręcznie w rękopisach i tak oznaczone.",
        "Modele są celowo wyidealizowane: oscylatory, łańcuchy ścinane, ramy-archetypy, bloki sztywne. Ograniczenie udowodnione dla nich nie jest wartością projektową dla prawdziwego budynku i nic tutaj nie zastępuje sprawdzenia według normy.",
        "Nieliniowy solver dynamiczny Pracy 04 to solver badawczy rozwijany w pull requeście #2740; aplikacja projektowa nie wykonuje tych analiz.",
        "Praca 18 to preprint roboczy, a docelowe czasopisma są tylko celami."
      ]
    },
    {
      "k": "h",
      "t": "Gdzie to czytać, sprawdzać i uruchamiać"
    },
    {
      "k": "p",
      "t": "Każda praca ma własny rekord w Zenodo z rękopisem, suplementem, jeśli istnieje, archiwum artefaktów i sumami kontrolnymi SHA-256. Pełne archiwum to pełny publiczny zrzut: rękopisy i ich źródła, biblioteki Lean i skrypty weryfikacyjne. Repozytorium Stabileo na GitHubie zawiera kopię wydania w research/papers, bez prywatnych plików wewnętrznych. Na stabileo.com/research 19 prac ma własną sekcję, „Własne badania Stabileo”, z DOI w Zenodo i filtrem według nurtu. Są tam oznaczone jako „Zaproponowane”: cytowane, i żadna nie jest jeszcze stroną do uruchomienia."
    },
    {
      "k": "p",
      "t": "Nie umieściliśmy jeszcze rękopisów w arXiv ani na innym serwerze preprintów, więc aby ustalić, kiedy istniały, opublikowaliśmy wydanie w Zenodo i zapisaliśmy kryptograficzne skróty w Bitcoinie. Lista DOI, ZENODO_DOIS.json, oraz manifest, który haszuje SHA-256 wszystkie 1 244 opublikowane pliki, mają znaczniki czasu OpenTimestamps, zgłoszone do czterech niezależnych publicznych kalendarzy. Oba dowody są już potwierdzone w Bitcoinie, w blokach 978935, 978939 i 978951: każdy może sprawdzić, że dokładnie te pliki istniały najpóźniej w chwili tych bloków."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/tree/main/research/papers",
      "label": "lambdaclass/stabileo/research/papers",
      "t": "Wydanie w repozytorium Stabileo, z bibliotekami Lean i programami weryfikującymi:"
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/timestamps/README.md",
      "label": "Jak zweryfikować znaczniki czasu",
      "t": "Sprawdź samodzielnie dowody OpenTimestamps względem Bitcoina:"
    },
    {
      "k": "img",
      "base": "blog/research",
      "w": 1600,
      "h": 1000,
      "alt": "Strona Stabileo Research, „Research in structural engineering”, z adnotacją „Research, not a design tool” i pierwszą wykonywalną pozycją, ramą Lee (1968), z jej ścieżką obciążenia.",
      "caption": "stabileo.com/research, gdzie 19 prac ma własną sekcję."
    },
    {
      "k": "link",
      "slug": "research-tools-and-checking-our-tests",
      "t": "Jak Stabileo Research sprawdza prace, które uruchamia, i własne testy:"
    }
  ]
};

export default body;
