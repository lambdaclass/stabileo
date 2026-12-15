import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Granica determinizmu: dlaczego agent AI nie może wykonywać obliczeń",
  "excerpt": "Model językowy nie może zagwarantować, że liczba jest poprawna. W architekturze, którą proponujemy dla projektowania konstrukcji, agent interpretuje i proponuje, a każda liczba pochodzi ze zweryfikowanego solwera.",
  "blocks": [
    {
      "k": "p",
      "t": "Dziesięciolecia rozwoju oprogramowania komercyjnego sprawiły, że czysto numeryczna część analizy konstrukcji jest szybka. Agregacja macierzy sztywności i rozwiązanie układu równań liniowych to problem dobrze poznany i tani obliczeniowo. Czas inżyniera idzie gdzie indziej: na budowę modelu, przebudowywanie go przy każdej zmianie architektury, definiowanie obciążeń i kombinacji, sprawdzanie każdego elementu według normy projektowej oraz przygotowanie raportu z obliczeń i rysunków."
    },
    {
      "k": "p",
      "t": "Wąskim gardłem jest właśnie ta ręczna praca wokół obliczeń. Budowa, zmiana, sprawdzanie i dokumentowanie modelu to obszar, w którym agent AI może pomóc, pod jednym warunkiem: nigdy nie może dotykać samych obliczeń."
    },
    {
      "k": "h",
      "t": "Czego model językowy nie może zagwarantować"
    },
    {
      "k": "p",
      "t": "Model językowy generuje tekst w sposób probabilistyczny. Nie ma wiedzy o fizyce ani o tym, jak zachowują się rzeczywiste układy, i może halucynować: podawać odpowiedzi, które brzmią wiarygodnie, a nie mają sensu. W analizie konstrukcji to ryzyko jest konkretne. Modelowanie wymaga rozumowania przestrzennego i spójności topologicznej, a gdy model powstaje w kilku krokach, błędy się kumulują."
    },
    {
      "k": "p",
      "t": "Najsilniejsze ograniczenie wynika jednak z praktyki zawodowej. Każdy wynik obliczeń konstrukcyjnych jest podpisywany, a z podpisem wiążą się autorstwo i odpowiedzialność prawna. Liczba, na podstawie której wymiaruje się słup, jest zobowiązaniem uprawnionego projektanta, który ją zatwierdza. Agent, który przekazuje niesprawdzone wyniki, zostawia projektanta z ryzykiem podpisania obliczeń, których nikt nie zweryfikował."
    },
    {
      "k": "quote",
      "t": "Poprawność musi być cechą solwera, a nie języka."
    },
    {
      "k": "h",
      "t": "Granica determinizmu"
    },
    {
      "k": "p",
      "t": "Architektura oddziela rozumowanie w języku naturalnym od obliczeń numerycznych. Agent proponuje rozwiązania i scenariusze, ale wynik liczy się dopiero wtedy, gdy wyszedł z programu, którego agent nie może modyfikować i który koduje fizykę problemu. Model wybiera, które deterministyczne narzędzie wywołać i z jakimi parametrami, a następnie pracuje z tym, co narzędzie zwróci. Nigdy nie wytwarza własnej liczby i nigdy nie wymyśla geometrii."
    },
    {
      "k": "p",
      "t": "W praktyce wymaga to trzech warstw. Warstwą intencji jest agent: interpretuje język naturalny, zadaje pytania doprecyzowujące i emituje typowane akcje. Warstwa obliczeń deterministycznych obejmuje wszystko, co wytwarza dane inżynierskie: solwer, moduły CIRSOC wykonujące sprawdzenia normowe oraz generatory, które rozwijają typologię konstrukcyjną w kompletny model. Warstwa dokumentacji tworzy raporty, rysunki i przedmiary na podstawie wyników, które zostały już obliczone."
    },
    {
      "k": "p",
      "t": "To nie jest nowy wzorzec. Dominuje w najnowszej literaturze o agentach inżynierskich i pojawia się w dziedzinach pokrewnych: agenci programistyczni działają, ponieważ kompilator i zestaw testów mówią im, czy kod się kompiluje i przechodzi testy, a AlphaProof dowodzi twierdzeń, ponieważ formalny weryfikator nie przepuszcza żadnego błędu. Przyjmujemy go świadomie jako zasadę projektową."
    },
    {
      "k": "h",
      "t": "Co granica gwarantuje, a co pozostaje poza nią"
    },
    {
      "k": "p",
      "t": "Warto precyzyjnie określić, co ta granica gwarantuje, a czego nie obejmuje. Gwarantuje, że:"
    },
    {
      "k": "ul",
      "items": [
        "Każdą liczbę podaną przez agenta można powiązać z konkretnym wynikiem solwera: kombinacją, punktem, elementem.",
        "Każdy wynik AI jest przed importem walidowany względem schematu modelu i odrzucany, jeśli jest błędnie sformułowany lub zawiera nieznane pola.",
        "Jeśli usługa AI nie działa, solwer, edytor i sprawdzenia normowe nadal działają."
      ]
    },
    {
      "k": "p",
      "t": "Czego nie gwarantuje: że wyidealizowany model jest właściwy dla rzeczywistego problemu (to decyzja inżynierska), że rozwiązanie jest optymalne, że obciążenia i założenia są kompletne ani że interpretacja normy nie wymaga przeglądu."
    },
    {
      "k": "note",
      "t": "Granica pozwala kontrolować, skąd pochodzi każdy wynik; nie gwarantuje, że przygotowany model poprawnie odwzorowuje rzeczywisty problem. Agent działa jak asystent kreślarski: proponuje zmianę, a użytkownik widzi podsumowanie tego, co zostanie zmodyfikowane, i może ją zastosować, ponowić próbę lub anulować. Każda zastosowana zmiana to jeden krok cofania."
    },
    {
      "k": "h",
      "t": "Przypadek, w którym model trzeba obliczyć ponownie"
    },
    {
      "k": "p",
      "t": "Inżynier opisuje żelbetową ramę portalową o rozpiętości 6 m i wysokości 4 m, z utwierdzonymi podstawami i obciążeniem rozłożonym na belce. Agent pyta o to, czego brakuje: stal czy beton? Podstawy utwierdzone czy przegubowe? Jakieś obciążenie poziome? Następnie emituje akcję, która tworzy ramę. Backend rozwija ją deterministycznie w model z 4 węzłami, 3 elementami i 6 swobodnymi stopniami swobody. Projekt zakłada beton H-21, na początek belkę 25×40 cm, słupy 30×30 cm i 30 kN/m na belce."
    },
    {
      "k": "p",
      "t": "Po obliczeniu modelu każdy słup przenosi reakcję pionową 90 kN, a równowaga sił pionowych jest spełniona dokładnie: ΣRz = 180 kN = q·L. Miarodajny moment w belce wynosi Mu = 80,8 kN·m w środku rozpiętości. Sprawdzenie na zginanie według CIRSOC 201 belki 25×40 z 3Ø16 daje nośność φMn = 73,3 kN·m, więc belka nie spełnia warunku."
    },
    {
      "k": "img",
      "base": "blog/determinism-portal",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo Basic z betonową ramą portalową o szerokości 6 m i wysokości 4 m na utwierdzonych podstawach, obliczoną pod obciążeniem 30 kN/m na belce. Wykres momentów zginających pokazuje 80,8 kN·m w środku rozpiętości, −54,2 kN·m na końcach belki i 27,0 kN·m u podstaw słupów.",
      "caption": "Rama z tej sekcji w Stabileo (H-21, słupy 30×30, belka 25×40): solwer daje przytoczony wyżej moment 80,8 kN·m w środku rozpiętości."
    },
    {
      "k": "table",
      "caption": "Sprawdzenie belki ramy na zginanie przed poprawką i po niej.",
      "head": [
        "Stan",
        "Przekrój",
        "Zbrojenie",
        "Mu [kN·m]",
        "φMn [kN·m]",
        "D/C",
        "Spełnia"
      ],
      "rows": [
        [
          "Początkowy",
          "25×40 cm",
          "3Ø16",
          "80.8",
          "73.3",
          "1.10",
          "Nie"
        ],
        [
          "Po poprawce",
          "30×55 cm",
          "3Ø16",
          "105.6",
          "108.6",
          "0.97",
          "Tak"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Spójrzmy na kolumnę Mu. Powiększenie belki z 25×40 do 30×55 zwiększa moment obliczeniowy z 80,8 do 105,6 kN·m. W statycznie niewyznaczalnej ramie statyka ustala sumę momentu na końcu i momentu w środku rozpiętości; sztywność zmienia tylko sposób podziału tej sumy. Belka sztywniejsza względem słupów otrzymuje od nich mniejsze utwierdzenie końców i zachowuje się bardziej jak belka swobodnie podparta, więc jej moment w środku rozpiętości, który jest tu miarodajny, rośnie."
    },
    {
      "k": "quote",
      "t": "Agent, który oszacowałby ten efekt bez ponownego obliczenia, pomyliłby się i brzmiałby przy tym równie przekonująco."
    },
    {
      "k": "p",
      "t": "Przykład pokazuje, dlaczego model trzeba obliczyć ponownie, a nie tylko przeliczyć nośność nowego przekroju. W konstrukcji niewyznaczalnej powiększenie przekroju zmienia rozkład sił wewnętrznych, a siła obliczeniowa może wzrosnąć właśnie w tym elemencie, który chcieliśmy odciążyć."
    },
    {
      "k": "h",
      "t": "Usunięcie słupa z budynku, który został już zaprojektowany"
    },
    {
      "k": "p",
      "t": "Drugi przypadek zaczyna się od ramy z czterema polami po 5 m i trzema kondygnacjami po 3 m, z utwierdzonymi podstawami, belkami 25×50 cm (4Φ16), słupami 35×35 cm i 25 kN/m na każdej belce: 20 węzłów, 27 elementów i 45 swobodnych stopni swobody. Po obliczeniu i sprawdzeniu wszystkie belki spełniają warunki z dużym zapasem."
    },
    {
      "k": "p",
      "t": "Zmiana architektoniczna usuwa wewnętrzny słup parteru. Akcja edycji usuwa go z walidacją integralności konstrukcji, a model jest obliczany ponownie; równowaga sił pionowych jest spełniona przed zmianą i po niej (ΣRz = 1500 kN). Belki, które opierały się na tym słupie, mają teraz rozpiętość 10 m i razem z belkami położonymi nad nimi przejmują utracone podparcie. Sześć belek przekracza D/C = 1."
    },
    {
      "k": "table",
      "caption": "Miarodajna belka budynku w trzech stanach.",
      "head": [
        "Stan",
        "Przekrój",
        "Mu [kN·m]",
        "φMn [kN·m]",
        "D/C",
        "Spełnia"
      ],
      "rows": [
        [
          "Nienaruszony",
          "25×50 (4Φ16)",
          "54.2",
          "125.3",
          "0.43",
          "Tak"
        ],
        [
          "Słup usunięty",
          "25×50 (4Φ16)",
          "203.9",
          "125.3",
          "1.63",
          "Nie"
        ],
        [
          "Po zmianie przekrojów",
          "30×65 (5Φ20)",
          "189.8",
          "313.7",
          "0.61",
          "Tak"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Moment w miarodajnej belce rośnie prawie czterokrotnie. Przy przekroju 30×65 cm i 5Φ20 w belkach, których to dotyczy, oraz po nowym obliczeniu wszystkie belki ponownie spełniają warunki. Przypadek pokazuje też, że zmianę, która ręcznie oznacza ponowne modelowanie, analizę, sprawdzanie i zbrojenie wielu elementów, można przeprowadzić w krótkiej rozmowie, a każdą liczbę da się powiązać z solwerem i podlega ona zatwierdzeniu przez inżyniera."
    },
    {
      "k": "h",
      "t": "Cztery decyzje projektowe stojące za granicą"
    },
    {
      "k": "ol",
      "items": [
        "Typowane akcje zamiast swobodnego generowania kodu. W kilku wcześniejszych systemach model pisze skrypty w Pythonie, które są następnie uruchamiane w zewnętrznym solwerze. Tutaj wynik agenta jest ograniczony do zamkniętego zbioru wywołań z jawnymi kontraktami wejścia i wyjścia, z których każde jest walidowane względem schematu przed uruchomieniem. Taka granica jest węższa niż dowolny kod i łatwiej ją audytować.",
        "Własny solwer zamiast warstwy nad cudzym. Silnik jest napisany od zera w Ruście, bez zewnętrznych zależności do algebry liniowej, i ma własny zestaw testów weryfikacyjnych względem rozwiązań analitycznych i przykładów referencyjnych: około 6800 zaliczonych testów oraz porównania z programem komercyjnym na tych samych modelach, z różnicami poniżej 0,1%.",
        "Natywna zgodność z normami projektowymi. Sprawdzenia według CIRSOC 201 i 301, których nie znaleźliśmy zaimplementowanych natywnie w żadnym oprogramowaniu open source. Moduł betonowy jest zaimplementowany i przetestowany; moduł stalowy nadal istnieje tylko we frontendzie i nie ma dedykowanego zestawu testów. Mówimy o tym, żeby nie przeceniać jego dojrzałości.",
        "Działa w przeglądarce. Silnik kompiluje się do WebAssembly i działa lokalnie na komputerze użytkownika, bez serwera obliczeniowego i bez instalacji."
      ]
    },
    {
      "k": "note",
      "t": "Aktualizacja z 20 października 2026: od wersji 0.2.0 silnik ponownie sprawdza każde sprawdzenie stali według CIRSOC 301 (wynik, którego nie potwierdzi, jest pokazywany jako niespełniony lub niezweryfikowany), a moduł jest testowany na opublikowanych przykładach obliczeniowych; do czasu niezależnego przeglądu pozostają one oznaczone jako eksperymentalne. Wartości w tym wpisie pochodzą z opublikowanego artykułu i zostały obliczone wersją z sierpnia 2026, przed poprawkami sprawdzeń betonu z wersji 0.2.0 (komunikat SA-2026-002); przytaczamy je tak, jak tam występują."
    },
    {
      "k": "h",
      "t": "Od solwera przetestowanego do udowodnionego"
    },
    {
      "k": "p",
      "t": "Granica gwarantuje, że każde stwierdzenie agenta można powiązać z wynikiem solwera. Ta gwarancja dziedziczy ograniczenie: solwer jest wiarygodny, ponieważ jest gruntownie przetestowany, ale jego poprawność nie została formalnie udowodniona. Zestaw testów, nawet najdokładniejszy, obejmuje tylko przypadki, o których pomyśleli jego autorzy."
    },
    {
      "k": "p",
      "t": "W tym kontekście ma to jeszcze większe znaczenie. Agent buduje modele, modyfikuje je w kilku krokach i odczytuje wyniki, aby proponować nowe akcje; po drodze solwer otrzymuje dane wejściowe, których żaden inżynier nie przejrzał, zanim trafiły do silnika. Jeśli silnik zachowa się niepoprawnie w przypadku brzegowym (prawie osobliwa macierz sztywności, zdegenerowana geometria, skrajna kombinacja obciążeń), agent może przytoczyć ten wynik bez żadnego ostrzeżenia."
    },
    {
      "k": "p",
      "t": "Tę lukę mogą zawęzić dwie techniki. Fuzzing oparty na właściwościach generuje tysiące poprawnych losowych modeli i sprawdza niezmienniki, które muszą być spełnione dla dowolnych danych:"
    },
    {
      "k": "ul",
      "items": [
        "Równowaga globalna: ΣR = P, niezależnie od geometrii, materiałów i podpór.",
        "Symetria macierzy sztywności: K = Kᵀ z samej konstrukcji.",
        "Dodatnia określoność K dla każdej konstrukcji bez mechanizmów.",
        "Gdy geometria, osie przekrojów, obciążenia i kierunki blokad obracają się razem, siły i momenty w prętach zgadzają się w odpowiadających im osiach lokalnych. Przesunięcie sztywne również je zachowuje."
      ]
    },
    {
      "k": "p",
      "t": "Weryfikacja formalna podchodzi do tej samej luki z drugiej strony: zapisuje się matematyczną specyfikację tych właściwości i dowodzi, za pomocą asystenta dowodzenia takiego jak Lean 4, że implementacja ją spełnia. Testy mogą znaleźć błędy; weryfikacja formalna może wykazać ich brak w wyspecyfikowanej dziedzinie. Obie techniki się uzupełniają: gdy fuzzer znajdzie dane, które łamią właściwość, ta właściwość staje się kandydatem do dowodu."
    },
    {
      "k": "note",
      "t": "Celem jest solwer, którego krytyczny rdzeń numeryczny jest formalnie zweryfikowany. Wtedy granica determinizmu stałaby się gwarancją matematyczną: każdą liczbę przytoczoną w raporcie z obliczeń można by powiązać z obliczeniem, którego poprawność udowodniono."
    },
    {
      "k": "h",
      "t": "Gdzie jesteśmy dzisiaj"
    },
    {
      "k": "p",
      "t": "Na koniec: co jest dostępne, a co nie. Solwer, edytor, sprawdzenia CIRSOC, tryb edukacyjny oraz generowanie raportów i rysunków działają już dziś w przeglądarce na stabileo.com, bez instalacji i bez zakładania konta. Warstwa agenta jest aktywnie rozwijana: jej ścieżki działają w środowisku deweloperskim i testowym na naszym własnym backendzie, na tym samym solwerze i z tymi samymi liczbami co cała reszta, ale ten backend nie jest jeszcze częścią publicznej strony."
    },
    {
      "k": "p",
      "t": "Zamknięty cykl z solwerem w pętli, w którym agent proponuje, oblicza, ocenia i modyfikuje bez udziału człowieka, jest w planie rozwoju i nie został zaimplementowany. Natywne pokrycie norm projektowych ogranicza się do CIRSOC 201 i 301; reszta to przyszła praca."
    },
    {
      "k": "p",
      "t": "CAD przejął mechaniczną część kreślenia, a arkusz kalkulacyjny powtarzalne rachunki, podczas gdy osąd inżynierski pozostał przy inżynierze. Agent jest kolejnym krokiem na tej drodze: przejmuje budowę i modyfikację modelu, wprowadzanie obciążeń, uruchamianie sprawdzeń i przygotowanie dokumentacji. Nic z tego nie przenosi odpowiedzialności: podpisana liczba nadal należy do inżyniera."
    },
    {
      "k": "note",
      "t": "Ten tekst jest adaptacją artykułu „Desarrollo de un agente estructural de cálculo sobre un solver verificado” (Chesta, Bertero, Carrone i Kingston), zaprezentowanego na JAIE 2026. Przytoczone wartości są wynikami solwera Stabileo i jego modułu CIRSOC 201, zaczerpniętymi z tego artykułu."
    }
  ]
};

export default body;
