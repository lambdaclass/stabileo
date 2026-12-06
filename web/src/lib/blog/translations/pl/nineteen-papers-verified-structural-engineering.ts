import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "19 otwartych prac: udowodnione twierdzenia i prawdziwe zapisy trzęsień ziemi",
  "excerpt": "Opublikowaliśmy 19 prac z mechaniki konstrukcji na licencji CC BY 4.0 wraz z 18 bibliotekami dowodów w Lean 4. Dziesięć to matematyka stosowana i weryfikacja formalna, dziewięć to inżynieria konstrukcji, sejsmiczna i geotechniczna. Co znalazł każdy nurt i czym nie są: narzędziem projektowym.",
  "blocks": [
    {
      "k": "p",
      "t": "5 grudnia opublikowaliśmy wydanie v8.3.0 naszych badań z mechaniki konstrukcji: 19 rękopisów Federica Carrone, Bautisty Chesty i Diega Kingstona (FIUBA i Stabileo) wraz z dowodami, programami weryfikującymi i danymi. W Zenodo jest 20 rekordów, po jednym na każdą pracę oraz pełne archiwum, wszystkie w otwartym dostępie na licencji CC BY 4.0. Zenodo przechowuje pełną publiczną migawkę, a repozytorium Stabileo na GitHubie zawiera lustro wydania bez prywatnych plików wewnętrznych."
    },
    {
      "k": "note",
      "t": "Badania, nie narzędzie projektowe. To preprinty: żaden nie przeszedł jeszcze recenzji w czasopiśmie, a wymienione niżej czasopisma są celami, nie przyjęciami. Nic w nich nie zmienia sposobu, w jaki Stabileo oblicza wynik projektowy."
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
      "k": "h",
      "t": "Dwa rodzaje prac"
    },
    {
      "k": "p",
      "t": "19 prac dzieli się nie według tematu, lecz według tego, co twierdzą i jak to twierdzenie się sprawdza. Dziesięć to matematyka stosowana: pytają, co jest ściśle prawdziwe dla modelu mechanicznego, i odpowiadają twierdzeniem, ostrą stałą oraz, dla wybranych stwierdzeń skończenie wymiarowych, dowodem sprawdzanym przez komputer. Większość powstała z myślą o czasopismach SIAM (SIAP, SICON), JMPS, CMAME i Structural and Multidisciplinary Optimization. Dziewięć to inżynieria: pytają, co dzieje się z ramami, izolatorami, murem i gruntem przy zarejestrowanych trzęsieniach ziemi lub rzeczywistych obciążeniach, i gdzie zawodzą reguły praktyki. Odpowiadają symulacją nieliniową na zarejestrowanych ruchach podłoża, ścisłymi certyfikatami, niezależnym drugim solverem tam, gdzie ma to zastosowanie, oraz samymi przepisami norm. Większość powstała z myślą o Earthquake Engineering and Structural Dynamics (EESD), International Journal of Solids and Structures, Computers and Geotechnics i Engineering Structures."
    },
    {
      "k": "p",
      "t": "Trzęsienia ziemi pojawiają się w obu nurtach i właśnie o to chodzi w tym podziale. Praca 17 dowodzi, jak daleko od siebie mogą się przemieścić dwa liniowe budynki przy wspólnym spektrum odpowiedzi; praca 19 przenosi to samo pytanie na budynki uplastyczniające się i 149 zarejestrowanych ruchów podłoża, i znajduje miejsce, w którym odpowiedź liniowa przestaje obowiązywać."
    },
    {
      "k": "h",
      "t": "Nurt 1: co jest ściśle prawdziwe"
    },
    {
      "k": "p",
      "t": "Praca z nurtu 1 formułuje twierdzenie i je dowodzi. Narzędzia pochodzą z analizy stosowanej: duże odchylenia, sterowanie minimaksowe, dualność miar Radona, symplektyczne macierze przeniesienia i odwrotna teoria spektralna. Wybrane stwierdzenia skończenie wymiarowe, przypięte w bibliotece Lean każdej pracy (algebra, macierze, nierówności energetyczne i świadkowie wymierni), są dowodzone ponownie w Lean 4, więc komputer sprawdza każdy ich krok. Liczby, których nie da się zapisać w postaci zamkniętej, ujmuje się w przedziały arytmetyką przedziałową z kierunkowym zaokrąglaniem albo oblicza ściśle w arytmetyce wymiernej. Każda praca mówi, które stwierdzenia sprawdziła maszyna, a które udowodniono ręcznie."
    },
    {
      "k": "table",
      "caption": "Nurt 1: matematyka stosowana, sterowanie optymalne i weryfikacja formalna.",
      "head": [
        "Praca",
        "Pytanie",
        "Docelowe czasopismo"
      ],
      "rows": [
        [
          "01",
          "Kiedy obciążony grawitacją oscylator sprężysto-plastyczny zawala się przy słabym losowym wstrząsie?",
          "JMPS / SIAP"
        ],
        [
          "02",
          "Czy minimalizacja energii wymuszenia komutuje z granicą sztywno-plastyczną w tłumionym pręcie ścinanym?",
          "IJSS / JMPS"
        ],
        [
          "08",
          "Czy oszacowania błędu dla elementów skończonych 3D można certyfikować ściśle, sprawdzarką sprawdzoną maszynowo?",
          "CMAME"
        ],
        [
          "09",
          "Co można udowodnić o prawdopodobieństwie zawalenia powyżej deterministycznej bariery energetycznej?",
          "Structural Safety"
        ],
        [
          "12",
          "Czy kratownica o minimalnym ciężarze z wyboczeniem Eulera jest globalnie optymalna i czy można to certyfikować?",
          "SMO"
        ],
        [
          "13",
          "Czy tensegracja jest superstabilna i jak daleko może odskoczyć luzująca się para lin?",
          "IJSS / JSV"
        ],
        [
          "14",
          "Jak ulega wyboczeniu element na podporach rozmieszczonych losowo?",
          "SIAP"
        ],
        [
          "15",
          "Co pełne widmo drgań może certyfikować o nośności statycznej?",
          "SIAP"
        ],
        [
          "16",
          "Ile kosztuje izolator o ograniczonym skoku brak podglądu trzęsienia ziemi?",
          "SICON"
        ],
        [
          "17",
          "Jak daleko od siebie mogą się przemieścić dwa liniowe budynki przy wspólnym spektrum odpowiedzi?",
          "SIAP"
        ]
      ]
    },
    {
      "k": "ul",
      "items": [
        "Praca 01: w oscylatorze sprężysto-plastycznym zdestabilizowanym przez grawitację (P-Δ) i wzbudzanym słabym szumem białym pierwsze uplastycznienie uruchamia zegar zawalenia. Średnie czasy do pierwszego uplastycznienia, do wejścia w basen niekontrolowanego narastania i do osiągnięcia przemieszczenia zawalenia mają jeden wspólny wykładnik Freidlina–Wentzella, S = c(1 − θ)·Fy·qy, dopóki wzmocnienie pozostaje poniżej współczynnika sztywności grawitacyjnej (α < θ). Każda deterministyczna ścieżka do zawalenia kosztuje ściśle więcej, co najmniej pięciokrotnie więcej przy θ = 0,2 bez wzmocnienia. Gdy wzmocnienie kinematyczne osiąga współczynnik sztywności grawitacyjnej, funkcja tempa skacze: to przejście fazowe z własnym skalowaniem. W dwukondygnacyjnych ramach podwójnych jedna liczba redystrybucji rozstrzyga, który z dwóch mechanizmów zawalenia wystąpi.",
        "Praca 14: belka oparta na podkładkach oddzielonych losowymi przerwami ulega wyboczeniu przy obciążeniu wyznaczonym przez jej jedną najdłuższą przerwę, po skorygowaniu każdej przerwy o podatność sąsiednich. Dowód przechodzi przez symplektyczne macierze przeniesienia 4×4 i macierzową rekurencję Riccatiego, a scentrowana długość wyboczeniowa podlega rozkładowi wartości ekstremalnych Gumbela przesuniętemu o tę podatność.",
        "Praca 15: w budynku ścinanym sprężysto-idealnie plastycznym pełny zbiór częstotliwości własnych nie wyznacza obciążenia zawalenia plastycznego, a praca ściśle ogranicza tę niejednoznaczność. Pełne dane modalne zmierzone na pierwszej i najwyższej kondygnacji wyznaczają natomiast każdy stosunek sztywności i mas z dokładnością do skali, bez założeń a priori o masach. Ciągłe układy czujników przy podstawie lub na dachu mają ścisłe progi, liczone w liczbie oprzyrządowanych kondygnacji, przy których odtworzenie sztywności przechodzi z możliwego w niemożliwe, przy znanych masach: masach oprzyrządowanych i całkowitej masie nad układem dla układu przy podstawie, oprzyrządowanych masach dachowych dla układu na dachu. Przy dwóch zmierzonych postaciach i znanych masach obciążenie zawalenia można certyfikować pod podanym warunkiem nawet wtedy, gdy sztywności górnych kondygnacji nie da się odtworzyć. Kilka przypadków rozstrzygnięto dowodami przedziałowymi Krawczyka prowadzonymi do 55 cyfr.",
        "Praca 16: ścisła minimaksowa cena braku podglądu w izolatorze o ograniczonym skoku. Gdy ruch podłoża jest widoczny z opóźnieniem, istnieje ostry skok, poniżej którego wysiłek sterowania w najgorszym przypadku rośnie jak 1/δ. Dla kontinuum impulsów rozważanego w pracy stała wynosi dokładnie v²/4, dwa razy więcej niż dla dwóch impulsów skrajnych. Bez podglądu i przy skoku 0,25 m ścisły certyfikat wymierny pokazuje, że koszt jest co najmniej o 19,80% wyższy niż dla skrajnej pary czysto bezwładnościowej. Na 83 zarejestrowanych ruchach podłoża wyłączonych z projektowania podgląd 2 sekund obniża stosunek wysiłku z około 8,6 do około 1,5; ta ostatnia wartość jest numeryczna i warunkowa.",
        "Praca 17: największe przemieszczenie względne dwóch oscylatorów liniowych przy jednym spektrum odpowiedzi to zagadnienie miary minimalnej na miarach Radona, rozwiązane ściśle. W granicy wolnej obwiedni ma ono postać zamkniętą w dwóch reżimach, z jawnym punktem, w którym reguła pierwiastka z sumy kwadratów (SRSS) zostaje przekroczona, a ekstremum przy równych promieniach wynosi √2 razy graniczną regułę różnicy spektralnej. Przepisy o odstępach między budynkami w ASCE 7-22 §12.12.2 i EN 1998-1 §4.4.2.7 to właśnie to pytanie.",
        "Praca 08: gwarantowane oszacowania błędu dla sprężystości na kwadratowych czworościanach 3D, obliczone ściśle. Niezaufany solver buduje zrównoważone naprężenia na podziałach Alfelda, przy czym każde residuum równowagi jest dokładnie zerowe nad liczbami wymiernymi; sprawdzarka udowodniona w Lean 4 je przyjmuje albo odrzuca. Odtwarza do 50 400 podczworościanów (245 889 stopni swobody) w 33,9 s, a w narożu Fichery adaptacyjne zagęszczanie obniżyło certyfikowane oszacowanie błędu względnego z 51,39% do 21,38%.",
        "Praca 12: kratownice o minimalnym ciężarze po uwzględnieniu wyboczenia Eulera. Projekty przeskalowane z plastycznego rozwiązania Michella są nawet o 39,7% cięższe od certyfikowanych projektów dopuszczalnych. Optymalność globalną certyfikuje się rozgałęzionymi drzewami Positivstellensatz, a w kratownicach sprężystych optimum leży na zdegenerowanej gałęzi oderwanej od wnętrza przestrzeni projektowej.",
        "Prace 02, 09 i 13: kiedy dynamiczna granica sztywno-plastyczna komutuje z minimalizacją energii w tłumionym pręcie ścinanym, z punktem trójkrytycznym w pobliżu α = 0,3873 i luką radiacyjną, która łamie komutację, udowodnione dla zredukowanego stacjonarnego modelu kontaktu, podczas gdy odpowiedni wynik dla równania różniczkowego cząstkowego kontinuum pozostaje otwarty (02); nieasymptotyczne ograniczenie prawdopodobieństwa zawalenia powyżej deterministycznej bariery energetycznej, zbudowane z miar gaussowskich Mathlib (09); oraz superstabilność Connelly’ego tensegracji sprawdzona w ścisłej arytmetyce wymiernej, z ograniczeniami odskoku dla pary lin, która się luzuje (13)."
      ]
    },
    {
      "k": "h",
      "t": "Nurt 2: co się dzieje przy prawdziwych trzęsieniach ziemi"
    },
    {
      "k": "p",
      "t": "Praca z nurtu 2 wychodzi od konstrukcji i reguły, której używają inżynierowie. Modele są nieliniowe: przeguby plastyczne, kontakt, tarcie suche, kołysanie, płynięcie niestowarzyszone. Ruchy podłoża są zarejestrowane, nie syntetyczne: prace 04 i 19 wykorzystują 149 zapisów z 21 trzęsień ziemi z lat 1999–2023. Prace 04 i 19 sprawdzono z niezależnym solverem, OpenSeesPy 3.8.0, a przyrostowe analizy dynamiczne pracy 04 działają na własnym nieliniowym solverze Stabileo, z faktoryzacją pasmową i aktualizacjami Woodbury’ego. Prace 10 i 11 opierają się zamiast tego na ścisłych certyfikatach wymiernych i świadkach zawalenia. Testowane reguły są nazwane przepis po przepisie: ASCE 7-22, Eurokod 8, SRSS, DDC Kasaia, linearyzacja równoważna, redukcja Davisa. Gdy reguła zawodzi, praca mówi, gdzie i o ile."
    },
    {
      "k": "table",
      "caption": "Nurt 2: inżynieria konstrukcji, sejsmiczna i geotechniczna.",
      "head": [
        "Praca",
        "Pytanie",
        "Docelowe czasopismo"
      ],
      "rows": [
        [
          "03",
          "Czy granica sztywności od sprężystej do sztywnej jest regularna, gdy energia wstrząsu jest ograniczona?",
          "IJSS / JMPS"
        ],
        [
          "04",
          "Czy obwiednia sił poprzecznych może powstrzymać lokalizację zawalenia w górnych kondygnacjach stalowych ram momentowych?",
          "EESD / Engineering Structures"
        ],
        [
          "05",
          "Kiedy linearyzacja równoważna źle ocenia energię sejsmiczną potrzebną do zniszczenia?",
          "EESD / Earthquake Spectra"
        ],
        [
          "06",
          "Jaka jest najmniejsza intensywność Ariasa, która przewraca kołyszący się blok?",
          "EESD / PRSA"
        ],
        [
          "07",
          "Jaka jest najmniejsza intensywność Ariasa, która doprowadza izolator wahadłowo-cierny do zadanego przemieszczenia?",
          "EESD / SIAP"
        ],
        [
          "10",
          "Dlaczego bezpieczne dolne oszacowanie dla muru na sucho spada, gdy rośnie tarcie, i jak to naprawić?",
          "IJSS / CMAME"
        ],
        [
          "11",
          "Kiedy stowarzyszona redukcja Davisa dla gruntu i skały jest niebezpieczna?",
          "Computers and Geotechnics"
        ],
        [
          "18",
          "Energetyczne oszacowania dolne dla uplastycznienia dwuosiowego i skręcania przepony (preprint roboczy)",
          "Engineering Structures"
        ],
        [
          "19",
          "Czy asymetria uplastycznienia łamie reguły odstępów dla sąsiednich budynków?",
          "EESD"
        ]
      ]
    },
    {
      "k": "ul",
      "items": [
        "Praca 04: wyidealizowane płaskie stalowe ramy momentowe bez wypełnień, zwymiarowane według rozkładu równoważnych sił poziomych ASCE 7-22, mają skłonność do zawalania się w górnych kondygnacjach. Kontinuum ścinane o parabolicznej sztywności ma za postacie drgań nieparzyste wielomiany Legendre’a, co daje wzmocnienie górnych kondygnacji w postaci zamkniętej. Na archetypach od 4 do 20 kondygnacji, 149 zapisach i 99 028 próbach Stabileo serii głównej, sprawdzonych z OpenSeesPy: w ramie 8-kondygnacyjnej z tłumieniem modalnym redystrybucja siły poprzecznej obniża lokalizację zawalenia w górnej połowie z 73,2% do 3,4%, przy o 1,3% mniejszym zużyciu stali i o 24,4% wyższej intensywności zawalenia. Obwiednia górnych kondygnacji usuwa decydujące zawalenia najwyższej kondygnacji (0 ze 149) od 8 do 20 kondygnacji. Wyraźnie przewyższa rozkład Chao–Goel–Lee przy 8 i 12 kondygnacjach; przy 20 porównanie pozostaje nierozstrzygnięte. Archetypy pomijają minimalną siłę poprzeczną w podstawie z ASCE 7-22, a każdy archetyp 20-kondygnacyjny przekracza limit współczynnika stateczności, więc są to modele badawcze, nie projekty zgodne z normą.",
        "Praca 19: dwa identyczne budynki liniowe nigdy się nie zderzają, a praca 17 daje bezpieczną strefę dla SRSS, gdy się różnią. Asymetria uplastycznienia niszczy to znoszenie się. Praca dowodzi pięciu ścisłych twierdzeń i sprawdza je czterema modelami histerezy: uniwersalne ograniczenie operatora play obowiązuje z 0 naruszeń na 2 384 parach zapis–konfiguracja (i 0 na 1 043 w drugim badaniu). Gdy jeden budynek jest sprężysty, a drugi zaprojektowany na współczynnik redukcji nośności 6, oba o okresie 1,0 s, SRSS osiągniętych szczytów jest przekraczane w 55,7% do 63,1% zapisów, zależnie od modelu; równoważnie liniowe DDC zawsze leży poniżej SRSS; a 1 341 przebiegów czasowych OpenSeesPy potwierdza ten trend.",
        "Prace 06 i 07: najmniejsza energia ruchu podłoża, mierzona intensywnością Ariasa, która przewraca smukły kołyszący się blok albo doprowadza izolator wahadłowo-cierny do zadanego przemieszczenia, po wszystkich możliwych wymuszeniach. Dla bloku kres dolny wynosi dokładnie 2 w jednostkach znormalizowanych dla współczynnika restytucji 0 < r ≤ 1/2 i jest osiągany w granicy przewróceniem w skończonym czasie, a pojedyncze uderzenie daje mniej dla każdego r powyżej 1/2: to przejście fazowe. Dla izolatora optymalna liczba nawrotów rośnie przez nieskończoną kaskadę przejść pierwszego rzędu w miarę spadku tarcia; monotoniczne pchanie jest optymalne powyżej μ = 0,37315…, a gdy znormalizowane tarcie dąży do zera, minimum zbliża się do 16μ/π, dwukrotności przewidywania równoważnie liniowego (Den Hartoga).",
        "Prace 10 i 11 badają niestowarzyszoną cierną analizę nośności granicznej. Na dwublokowym filarze murowym standardowe wypukłe dolne oszacowanie spada o co najmniej 0,3685 dokładnie tam, gdzie tarcie osiąga 1/√2, choć większe tarcie może filar tylko wzmocnić. Przyczyną jest nieobciążony kontakt, który pozwala na rozdzielony poślizg bez kosztu; lokalny warunek znaku go usuwa, a ścisłe certyfikaty wymierne dają dolne oszacowania od początku do końca. Dla gruntu i skały redukcja Davisa z 1968 roku okazuje się niebezpieczna w całym zakresie kątów dylatancji: na odtwarzalnym zespole bloków zawyża rzeczywiste obciążenie niszczące o 9,1% i 16,24% przy dwóch z nich, podczas gdy plastyczność stowarzyszona zawyża je o 24,3%.",
        "Prace 03 i 05: przy wstrząsie o ograniczonej energii przejście do sztywnej podstawy jest granicą osobliwą: energia potrzebna do osiągnięcia przemieszczenia skacze co najmniej o stosunek mas, a przewidywany mechanizm zawalenia może się odwrócić (03). W granicy słabej dyssypacji linearyzacja równoważna źle ocenia energię potrzebną do zniszczenia o ścisły czynnik 2/(α + 1) dla tłumików o wykładniku prędkości α: bezpiecznie dla tarcia Coulomba i podliniowych tłumików płynowych, ściśle tylko dla liniowego tłumienia wiskotycznego, niebezpiecznie dla nadliniowego oporu (05).",
        "Praca 18 to wczesny preprint roboczy. Nie przeszła jeszcze naszego wewnętrznego ślepego audytu, a jej wyniki należy czytać jako wersję roboczą."
      ]
    },
    {
      "k": "h",
      "t": "Dlaczego oba nurty należą do siebie"
    },
    {
      "k": "p",
      "t": "Sama symulacja pokazuje tylko, że reguła zawiodła w przeliczonych przypadkach. Twierdzenie pokazuje, gdzie musi zawieść i o ile, a dopiero potem symulacja na prawdziwych zapisach pokazuje, jak często zdarza się to w praktyce. Nurty są sparowane celowo: praca 17 dowodzi liniowego obrazu odstępów, a praca 19 pokazuje, że uplastycznienie go łamie; praca 05 dowodzi prawa załamania linearyzacji równoważnej przy słabej dyssypacji, a praca 07 znajduje minimum dla wahadła ciernego zbliżające się do dwukrotności wartości równoważnie liniowej, gdy tarcie dąży do zera; prace 10 i 11 dowodzą, dlaczego redukcja Davisa i relaksacje wypukłe zawodzą, i dają certyfikowane ograniczenia, które nie zawodzą."
    },
    {
      "k": "p",
      "t": "Praca inżynierska zasila też oprogramowanie. Praca 04 działa na nieliniowym solverze dynamicznym Stabileo, który zgadza się z OpenSeesPy 3.8.0 w 47 z 48 przypadków wzorcowych. Jedyną rozbieżność wyśledzono do błędu w samym OpenSees: IMKBilin::revertToLastCommit() nie przywraca swojej sztywności stycznej, a szczytowy wskaźnik przemieszczenia międzykondygnacyjnego czwartej kondygnacji w sterowanej ramie zmienia się z 7,72% na 10,03%. Opisaliśmy to jako zgłoszenie błędu dla OpenSees."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/docs/errata/OPENSEES-3.8.0-IMKBilin-rollback-bug-report.md",
      "label": "Zgłoszenie błędu IMKBilin w OpenSees 3.8.0",
      "t": "Błąd, sposób jego odtworzenia i ramy A/B, które go ujawniają:"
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
        "Nieliniowy solver dynamiczny pracy 04 jest w pull requeście #2740 i nie trafił jeszcze do main. Aplikacja nie wykonuje tych analiz.",
        "Praca 18 to preprint roboczy, a docelowe czasopisma są tylko celami."
      ]
    },
    {
      "k": "h",
      "t": "Gdzie to znaleźć"
    },
    {
      "k": "p",
      "t": "Każda praca ma własny rekord w Zenodo z rękopisem, suplementem, jeśli istnieje, archiwum artefaktów i sumami kontrolnymi SHA-256. Pełne archiwum to kompletna publiczna migawka: rękopisy z ich źródłami, biblioteki Lean i skrypty weryfikacyjne. Repozytorium Stabileo na GitHubie zawiera lustro wydania w research/papers, bez prywatnych plików wewnętrznych, a 19 prac figuruje w katalogu na stabileo.com/research jako „Proposed” (proponowane): są tam cytowane i żadna nie jest jeszcze stroną, którą można uruchomić. Lista DOI i manifest haszujący każdy opublikowany plik mają znaczniki czasu OpenTimestamps, przesłane do czterech niezależnych publicznych kalendarzy, które kotwiczą je w Bitcoinie."
    },
    {
      "k": "table",
      "caption": "20 rekordów Zenodo wydania v8.3.0. Każdy DOI rozwiązuje się w doi.org.",
      "head": [
        "Praca",
        "Nurt",
        "DOI"
      ],
      "rows": [
        [
          "Pełne archiwum",
          "Oba",
          "10.5281/zenodo.24876554"
        ],
        [
          "01",
          "Matematyka",
          "10.5281/zenodo.24876304"
        ],
        [
          "02",
          "Matematyka",
          "10.5281/zenodo.24876314"
        ],
        [
          "03",
          "Inżynieria",
          "10.5281/zenodo.24876316"
        ],
        [
          "04",
          "Inżynieria",
          "10.5281/zenodo.24876324"
        ],
        [
          "05",
          "Inżynieria",
          "10.5281/zenodo.24876333"
        ],
        [
          "06",
          "Inżynieria",
          "10.5281/zenodo.24876337"
        ],
        [
          "07",
          "Inżynieria",
          "10.5281/zenodo.24876341"
        ],
        [
          "08",
          "Matematyka",
          "10.5281/zenodo.24876344"
        ],
        [
          "09",
          "Matematyka",
          "10.5281/zenodo.24876348"
        ],
        [
          "10",
          "Inżynieria",
          "10.5281/zenodo.24876353"
        ],
        [
          "11",
          "Inżynieria",
          "10.5281/zenodo.24876355"
        ],
        [
          "12",
          "Matematyka",
          "10.5281/zenodo.24876358"
        ],
        [
          "13",
          "Matematyka",
          "10.5281/zenodo.24876360"
        ],
        [
          "14",
          "Matematyka",
          "10.5281/zenodo.24876362"
        ],
        [
          "15",
          "Matematyka",
          "10.5281/zenodo.24876365"
        ],
        [
          "16",
          "Matematyka",
          "10.5281/zenodo.24876369"
        ],
        [
          "17",
          "Matematyka",
          "10.5281/zenodo.24876375"
        ],
        [
          "18",
          "Inżynieria",
          "10.5281/zenodo.24876377"
        ],
        [
          "19",
          "Inżynieria",
          "10.5281/zenodo.24876385"
        ]
      ]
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
      "caption": "stabileo.com/research, gdzie 19 prac dołącza do katalogu."
    },
    {
      "k": "link",
      "slug": "research-tools-and-checking-our-tests",
      "t": "Jak Stabileo Research sprawdza prace, które uruchamia, i własne testy:"
    }
  ]
};

export default body;
