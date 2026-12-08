import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Gdy wynik się zmienia: wersje wyników, ponowne sprawdzenia i komunikaty",
  "excerpt": "Jak Stabileo informuje, których twoich projektów dotyczy poprawka, jak wstrzymuje wynik, o którym wie, że może być błędny, dopóki poprawka nie powstanie, i jak poprawka jest publikowana, na przykładzie czternastu wersji wyników scalonych 4 i 5 listopada.",
  "blocks": [
    {
      "k": "p",
      "t": "Każda poprawka solwera konstrukcji zmienia liczbę, której ktoś mógł już użyć. Mnożnik wyboczeniowy, który był za duży, jest teraz mniejszy; model, który wcześniej dawał się obliczyć, jest teraz odrzucany. Poprawka, która trafia do aplikacji po cichu, zostawia starą liczbę w już przekazanych obliczeniach, a inżynier, który je wykonał, nie ma powodu, żeby do nich wracać."
    },
    {
      "k": "p",
      "t": "Ten wpis opisuje, co Stabileo z tym robi, od chwili wykrycia usterki do chwili opublikowania jej poprawki. Przykłady są prawdziwe: 4 i 5 listopada 2026 na stabileo.com trafiło czternaście wersji wyników, od 16 do 29."
    },
    {
      "k": "h",
      "t": "Czym jest wersja wyników"
    },
    {
      "k": "p",
      "t": "Wersja wyników to liczba całkowita, niezależna od wersji aplikacji. Zwiększa się o jeden za każdym razem, gdy na stronę trafia zmiana, która sprawia, że ten sam zapisany model daje inne liczby, albo która odrzuca model, który wcześniej dawał się obliczyć. Każda taka zmiana jest rejestrowana wraz z:"
    },
    {
      "k": "ul",
      "items": [
        "wersją, z którą weszła, jej datą i jej pull requestami;",
        "modelami, których dotyczy, zapisanymi jako cechy modelu: model płaski z więzami, analiza wyboczeniowa 2D z obciążeniami wzdłuż prętów, pręt żelbetowy sprawdzany według CIRSOC 201;",
        "tytułem i wyjaśnieniem dla inżyniera w każdym z sześciu języków aplikacji, z informacją, co sprawdzić ponownie;",
        "linkiem do pełnego opisu: komunikatu, notatki o zmianie wyników lub listy zmian."
      ]
    },
    {
      "k": "p",
      "t": "Każde obliczenie oznacza projekt znacznikiem wersji wyników, która go wytworzyła, razem z wersją aplikacji, commitem, wersją silnika, skrótem pliku binarnego silnika i analizami, które zostały wykonane. Znacznik podróżuje z projektem: niesie go zapisany plik, autozapis, otwarta karta i udostępniony link."
    },
    {
      "k": "note",
      "t": "Wersja wyników nigdy nie jest używana ponownie. Każde scalenie do gałęzi głównej jest wdrażane i oznacza to, co oblicza, bieżącą wersją, więc wpis dodany do wersji, która już jest na stronie, nigdy nie dotarłby do projektów oznaczonych tą wersją. Test kończy się niepowodzeniem przy takim dodaniu."
    },
    {
      "k": "h",
      "t": "Dlaczego wersja się zmienia"
    },
    {
      "k": "p",
      "t": "Większość zmian to poprawki: wynik był błędny, a teraz jest poprawny. Niektóre to odmowy: model, który wcześniej dawał liczbę, teraz daje zamiast niej jasny komunikat, bo ta liczba nic nie znaczyła. Wersja może też coś cofać: wersja 15 wycofała trzy zmiany z wersji 14, których poprawki z przeglądu nie trafiły razem z nimi na stronę, a wersje od 27 do 29 przywróciły je po przeglądzie. Projekt obliczony w wersji 14 dostaje informację o obu."
    },
    {
      "k": "table",
      "caption": "Wersje wyników od 16 do 29, scalone 4 i 5 listopada 2026.",
      "head": [
        "Wersja",
        "Zmiana",
        "Rodzaj"
      ],
      "rows": [
        [
          "16",
          "Aluminium: sprawdzane jest ścinanie względem osi słabszej",
          "Poprawka"
        ],
        [
          "17",
          "Węzły stalowe: momenty względem osi słabszej nie są już pomijane",
          "Odmowa"
        ],
        [
          "18",
          "ACI 318 i EN 1992: pręty żelbetowe ze skręcaniem są oznaczane jako niesprawdzone",
          "Odmowa"
        ],
        [
          "19",
          "Słupy żelbetowe są sprawdzane także przy najmniejszym ściskaniu (SA-2026-041)",
          "Poprawka"
        ],
        [
          "20",
          "Generator obciążeń: strop częściowo pod niską konstrukcją dachu zachowuje swoje obciążenia powierzchniowe (SA-2026-033)",
          "Poprawka"
        ],
        [
          "21",
          "Eksportowane rysunki powłok pokazują pole i skalę z ekranu",
          "Poprawka"
        ],
        [
          "22",
          "2D: mechanizm za sztywnym łącznikiem lub przeponą jest odrzucany",
          "Odmowa"
        ],
        [
          "23",
          "Wyboczenie 2D prętów, w których siła podłużna zmienia się wzdłuż długości (SA-2026-042)",
          "Poprawka"
        ],
        [
          "24",
          "Analiza współobrotowa 3D z dużymi obrotami wokół kilku osi (SA-2026-037)",
          "Poprawka"
        ],
        [
          "25",
          "Więzy modelu 2D wyciętego z płaszczyzny Y–Z lub X–Y (SA-2026-036)",
          "Poprawka"
        ],
        [
          "26",
          "Wartość miarodajna pręta i obwiednia 2D odczytują rzeczywiste maksimum",
          "Poprawka"
        ],
        [
          "27–29",
          "Trzy zmiany w Basic wycofane przez wersję 15 wracają po przeglądzie: zniszczenie plastyczne, P-Δ i znak linii wpływu momentu",
          "Poprawka"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Powiadomienie o ponownym sprawdzeniu"
    },
    {
      "k": "p",
      "t": "Gdy projekt jest otwierany, aplikacja porównuje jego znacznik z rejestrem i wymienia zmiany wprowadzone od tego czasu, które dotyczą tego modelu. Rama płaska z analizą wyboczeniową dostaje informację o poprawce wyboczenia 2D; rama stalowa bez betonu nie dostaje informacji o sprawdzeniu słupów żelbetowych. Lista nie jest znikającym dymkiem: powiadomienie nie ma przycisku zamknięcia, ignoruje klawisz Escape i kliknięcia poza nim i można je zamknąć tylko przez zaznaczenie „Przeczytałem te zmiany” i wybranie kontynuacji lub ponownego uruchomienia."
    },
    {
      "k": "img",
      "base": "blog/results-recheck",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo Basic otwiera ramę płaską z przykładów, zapisaną jako obliczona w wersji wyników 15. Okno dialogowe zatytułowane „Wyniki zmieniły się od ostatniego obliczenia tego projektu” wymienia zmiany, które jej dotyczą, między innymi poprawkę wyboczenia 2D dla prętów o zmiennej sile podłużnej i wartość miarodajną odczytywaną w rzeczywistym maksimum, każdą z wyjaśnieniem, i prosi o zaznaczenie „Przeczytałem te zmiany” przed kontynuowaniem lub ponownym uruchomieniem analizy.",
      "caption": "Rama płaska obliczona w wersji 15, otwarta dziś: wymienione są tylko zmiany, które dotyczą tego modelu, każda z informacją, co sprawdzić ponownie."
    },
    {
      "k": "p",
      "t": "Dopóki model nie zostanie ponownie obliczony, jego wyniki są oznaczone jako nieaktualne: informuje o tym pasek, a każdy raport, skoroszyt i plik CSV wyeksportowany w międzyczasie drukuje w bloku pochodzenia ostrzeżenie NIEAKTUALNE. „Uruchom ponownie analizę i wymiarowanie” oblicza model ponownie i, w PRO, ponownie sprawdza pręty żelbetowe z już wybranym zbrojeniem; nie wymiaruje ich od nowa, bo nadpisałoby to pręty zbrojeniowe dobrane przez inżyniera."
    },
    {
      "k": "p",
      "t": "Od 4 listopada (#1406) powiadomienie wyjaśnia każdą zmianę w języku czytelnika we wszystkich sześciu językach aplikacji. Wcześniej czytelnicy niemieccy, francuscy i tureccy dostawali tytuł i wyjaśnienie po angielsku: 66 z 72 zarejestrowanych zmian nie miało tekstu w tych językach. Każde tłumaczenie sprawdzono, tłumacząc je z powrotem na angielski bez oryginału i porównując znaczenie: liczby, znaki, które obciążenie, które sprawdzenie, strona bezpieczna czy niebezpieczna. To sprawdzenie poprawiło zdania we wszystkich trzech językach i pokazało, że cztery angielskie wyjaśnienia były niejednoznaczne już u źródła; poprawiono je we wszystkich sześciu językach."
    },
    {
      "k": "h",
      "t": "Przed poprawką: ostrzec albo odmówić"
    },
    {
      "k": "p",
      "t": "Usterka jest zwykle wykrywana, zanim zostanie poprawiona, czasem kilka dni wcześniej. W tym czasie wynik, na który wpływa, nadal jest na ekranie. Zasada, którą stosujemy, to najpierw zabezpieczyć, potem poprawić (zgłoszenie #447): każda otwarta usterka, która może dać błędny wynik, dostaje w każdym punkcie wejścia, na który wpływa, ostrzeżenie albo odmowę."
    },
    {
      "k": "ul",
      "items": [
        "Ostrzeżenie zachowuje wynik i pokazuje obok niego, który znany problem może na niego wpływać i co sprawdzić ręcznie.",
        "Odmowa wstrzymuje wynik i podaje przyczynę, gdy liczba może odbiegać od prawidłowej wielokrotnie, bez możliwości zauważenia tego w wynikach, na przykład mnożnik, który zmienia się kilkukrotnie wraz z numeracją prętów."
      ]
    },
    {
      "k": "img",
      "base": "blog/results-refusal",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo Basic z przykładem ukrytego mechanizmu: belka dwuprzęsłowa na trzech podporach, które wszystkie są przesuwne w poziomie, pod obciążeniem równomiernym 10 kN/m. Po naciśnięciu Oblicz nie jest rysowany żaden wykres; czerwony komunikat w rogu mówi „Konstrukcja niestateczna (mechanizm): żadna podpora nie blokuje ruchu poziomego.” z przyciskiem do wyświetlenia analizy kinematycznej.",
      "caption": "Ta sama zasada poza wykazem: model, który jest mechanizmem, dostaje komunikat wyjaśniający dlaczego i żadnych liczb."
    },
    {
      "k": "p",
      "t": "Zabezpieczenia są prowadzone w wykazie, który wymienia każdy otwarty problem bezpieczeństwa, jego ostrzeżenie lub odmowę, warunek, który je wyzwala, i test pokazujący, że działa, albo dowód, że zabezpieczenie nie jest potrzebne. Test utrzymuje zgodność wykazu z listą znanych problemów silnika, a zadanie uruchamiane według harmonogramu porównuje wykaz ze zgłoszeniami otwartymi na GitHubie. Warunki są celowo wąskie: w 39 modelach korpusu wyników każde ostrzeżenie uruchamia się najwyżej w dwóch. Pull request, który uzupełnia ten wykaz dla każdego otwartego zgłoszenia (#807), trafił do kodu 5 listopada, przed wydaniem 0.5.0."
    },
    {
      "k": "p",
      "t": "Zabezpieczenie kończy się, gdy trafia jego poprawka, i kończy się w tym samym pull requeście. W tym tygodniu #1295 usunął odmowę dla wycięć z 3D do 2D, które zginały pręty względem złej osi, bo wycięcie jest teraz poprawne; #1301 zastąpił ostrzeżenie przy każdym obliczeniu współobrotowym 3D takim, które uruchamia się tylko wtedy, gdy koniec pręta obraca się o więcej niż 0,02 rad względem jego cięciwy, gdzie pozostałe przybliżenie może mieć znaczenie."
    },
    {
      "k": "h",
      "t": "Poprawki z tego tygodnia"
    },
    {
      "k": "p",
      "t": "Wyboczenie 2D z obciążeniami osiowymi wzdłuż prętów (#1324, wersja 23). Sztywność geometryczna każdego pręta korzystała z jego średniej siły podłużnej. Tam, gdzie ściskanie rośnie w kierunku końca, który obraca się najbardziej, jak przy ciężarze na krokwi lub osiowej sile skupionej wewnątrz przęsła, mnożnik wyboczeniowy wychodził za duży i nic przed tym nie ostrzegało. Każdy pręt całkuje teraz swoją zmienną siłę podłużną."
    },
    {
      "k": "table",
      "caption": "Jeden pręt, λP·L²/EI. Źródło: SA-2026-042.",
      "head": [
        "Przypadek",
        "Dokładna",
        "Wcześniej",
        "Teraz"
      ],
      "rows": [
        [
          "Wspornik, ściskanie rosnące od 0 przy podporze do P na końcu",
          "3.477",
          "4.972 (+43 %)",
          "3.542 (+1.9 %)"
        ],
        [
          "Wspornik, siła P na końcu i przeciwnie skierowane obciążenie osiowe P w środku rozpiętości: ściskanie P tylko od środka rozpiętości do końca",
          "2.961",
          "4.972 (+68 %)",
          "3.056 (+3.2 %)"
        ],
        [
          "Ciężki słup Eulera, ściskanie największe przy podporze",
          "7.837",
          "4.972 (−37 %)",
          "7.889 (+0.7 %)"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Pozostałe kilka procent to zwykły błąd dyskretyzacji przy jednym elemencie na pręt i maleje on, gdy pręt zostanie podzielony. P-Delta nadal używa średniej siły podłużnej, a wyboczenie 3D z obciążeniami wzdłuż prętów zachowuje swoje ostrzeżenie do czasu własnej poprawki."
    },
    {
      "k": "p",
      "t": "Analiza współobrotowa 3D (#1301, wersja 24). Obroty końców prętów były odejmowane jako wektory obrotu, co jest dokładne tylko wtedy, gdy wszystkie obroty mają wspólną oś. Wspornik zakrzywiony pod kątem 45° (Bathe–Bolourchi) odbiegał o 1,3% od opublikowanego rozwiązania, a zagęszczanie siatki oddalało go od odniesień, zamiast do nich przybliżać. Obroty są teraz składane jako macierze obrotu: ten sam wspornik mieści się w granicach 0,4% od dwóch niezależnych opublikowanych rozwiązań i zbiega się do wartości między nimi. Pręt, którego końce obracają się względem siebie o więcej niż 0,9π, jest odrzucany, bo wynik nie może określić, o który pełny obrót chodzi."
    },
    {
      "k": "p",
      "t": "Ukryty mechanizm w 2D (#1298, wersja 22). Sztywny łącznik lub przepona wychodzące z węzła, którego wszystkie pręty są przegubowo połączone z końcem pręta kratowego, tworzą mechanizm, ale solwer utrzymywał go maleńką sztuczną sprężyną i zwracał przemieszczenia rzędu setek kilometrów, które certyfikat następnie certyfikował. Taki model jest teraz odrzucany. Poprawka nie proponowała w tym przypadku komunikatu: w znalezionych przypadkach przemieszczenia były absurdalne, około 10⁵ m, i towarzyszyło im ostrzeżenie aplikacji o prawdopodobnym mechanizmie. To ocena tych przypadków, a nie dowód, że żaden wynik, którego to dotyczy, nie wyglądał wiarygodnie. Błędne było twierdzenie certyfikatu, a wpis wersji informuje projekty, których to dotyczy. Podobny przypadek, w którym zamiast sztywnego łącznika występuje łącznik, wykryto później (#1414); jego poprawka (#1415) trafiła do kodu 5 listopada."
    },
    {
      "k": "p",
      "t": "Wycinanie modelu 3D do 2D (#1295). Wycięcie używało dla każdego pręta momentu bezwładności przekroju względem osi mocniejszej, więc słupy w wycięciu Y–Z, belki w wycięciu X–Y i pręty obrócone o 90° zginały się względem złej osi: rama portalowa z IPN 300 stojąca w płaszczyźnie Y–Z przemieszczała się poziomo o 0,96 mm w 2D wobec 13,0 mm w 3D. Każdy pręt zgina się teraz w 2D względem tej osi, względem której zgina się w 3D, a wycięcia, których model płaski nie może odwzorować, są odrzucane. Ta poprawka nie ma wersji wyników i jest to celowe: zapisany model 2D oblicza się dokładnie tak jak wcześniej, bo błędny był model, który powstawał przy wycięciu. Powiadomienie o ponownym sprawdzeniu nie może dotrzeć do tych plików, więc kanałem jest komunikat (SA-2026-035): wytnij model ponownie z 3D albo oblicz go w 3D."
    },
    {
      "k": "h",
      "t": "Po poprawce: komunikaty"
    },
    {
      "k": "p",
      "t": "Usterka, która w wydanej wersji mogła dać błędny wynik lub wynik po stronie niebezpiecznej, dostaje komunikat bezpieczeństwa: co było błędne, których modeli dotyczy, jak je rozpoznać, co sprawdzić ponownie w już przekazanych wynikach i przypadek, który ją odtwarza. Komunikaty dla poprawek z tego tygodnia są obecnie przygotowywane w repozytorium i zostaną opublikowane z wydaniem 0.5.0, tak jak SA-2026-001 do 024 z wersjami 0.3.0 i 0.4.0."
    },
    {
      "k": "table",
      "caption": "Komunikaty przygotowane dla poprawek scalonych 4 i 5 listopada 2026.",
      "head": [
        "Komunikat",
        "Co było błędne",
        "Ważność"
      ],
      "rows": [
        [
          "SA-2026-033",
          "Generator obciążeń pomijał obciążenia powierzchniowe stropu, gdy nad jego częścią znajdował się jeden niski pręt",
          "Wysoka"
        ],
        [
          "SA-2026-034",
          "Sprawdzenie równowagi wykazywało zgodność dla przypadków, w których pomijało obciążenia",
          "Średnia"
        ],
        [
          "SA-2026-035",
          "Wycięcie z 3D do 2D zginało pręty względem złej osi przekroju",
          "Wysoka"
        ],
        [
          "SA-2026-036",
          "Wycięcie z 3D do 2D w płaszczyźnie Y–Z lub X–Y odczytywało więzy tak, jakby rama stała w X–Z",
          "Wysoka"
        ],
        [
          "SA-2026-037",
          "Analiza współobrotowa 3D odejmowała wektory obrotu",
          "Średnia"
        ],
        [
          "SA-2026-040",
          "Sprawdzenia ACI 318 i EN 1992 przepuszczały pręty żelbetowe bez sprawdzenia ich skręcania",
          "Wysoka"
        ],
        [
          "SA-2026-041",
          "Sprawdzenie słupów żelbetowych łączyło największy moment tylko z największym ściskaniem",
          "Wysoka"
        ],
        [
          "SA-2026-042",
          "Wyboczenie 2D zawyżało mnożnik prętów, w których ściskanie rośnie wzdłuż ich długości",
          "Wysoka"
        ]
      ]
    },
    {
      "k": "img",
      "base": "blog/results-changelog",
      "w": 1600,
      "h": 1000,
      "alt": "Strona listy zmian Stabileo w witrynie: najnowszy wpis na górze, z 6 listopada, zatytułowany „Poprawione błędne wyniki w sprawdzeniach normowych i dynamice, skorygowane wygenerowane obciążenia i ukończony tryb analizy w PRO”, zaczynający się od zmian w silniku, oraz filtry według obszaru po lewej.",
      "caption": "Strona listy zmian, od najnowszych, zaczynająca się od poprawek z tego tygodnia, które zmieniają wyniki."
    },
    {
      "k": "h",
      "t": "Czego to nie robi"
    },
    {
      "k": "ul",
      "items": [
        "Powiadomienie wie tylko o zarejestrowanych zmianach. Usterki jeszcze niewykrytej nie ma w żadnym rejestrze; do tego służy weryfikacja stojąca za solwerem, a gdy coś zostanie wykryte, obejmuje to zabezpieczenie.",
        "Odczytuje cechy modelu z zapisanego pliku, a gdy nie może tego rozstrzygnąć, uznaje cechę za obecną: o jedno powiadomienie za dużo jest lepsze niż zmiana ukryta przed modelem, którego dotyczy.",
        "Nie może śledzić liczby, gdy ta opuści aplikację i trafi na rysunek, do arkusza kalkulacyjnego lub do już przekazanego raportu. Do tego służy komunikat.",
        "Zabezpieczony, odrzucony czy poprawiony, wynik nadal musi sprawdzić inżynier, zanim go podpisze."
      ]
    },
    {
      "k": "link",
      "slug": "safety-advisories",
      "t": "Wszystkie opublikowane komunikaty z informacją, co sprawdzić ponownie w każdym przypadku:"
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/testing/docs/PROVENANCE.md",
      "label": "Powiadomienie o ponownym sprawdzeniu, pochodzenie i odtwarzalność",
      "t": "Jak szczegółowo działają wersje wyników, znaczniki i powiadomienie:"
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/README.md",
      "label": "Spis komunikatów bezpieczeństwa",
      "t": "Komunikaty, w tym wersje robocze dla 0.5.0:"
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/issues/447",
      "label": "Zgłoszenie #447: najpierw zabezpieczyć, potem poprawić",
      "t": "Polityka zabezpieczeń i postęp jej realizacji:"
    }
  ]
};

export default body;
