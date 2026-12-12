import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Stabileo 0.5.0: dwadzieścia trzy nowe komunikaty, a każdy otwarty błąd z ostrzeżeniem lub odmową",
  "excerpt": "Co się zmieniło od 0.4.0: dwadzieścia trzy usterki, które mogły dawać błędny wynik lub wynik po stronie niebezpiecznej, opisane jako komunikaty i poprawione z wyjątkiem jednej; ostrzeżenie lub odmowa dla każdej wciąż otwartej usterki; oraz kurs krok po kroku w Basic.",
  "blocks": [
    {
      "k": "p",
      "t": "Od 0.4.0 nadal sprawdzaliśmy Stabileo z kilku stron jednocześnie: solwer względem opublikowanych rozwiązań i innych programów, sprawdzenia normowe względem przykładów obliczeniowych, tę samą konstrukcję po przenumerowaniu, przeskalowaniu i przesunięciu oraz pliki zapisane przez wcześniejsze wydania. W ten sposób znaleźliśmy dwadzieścia trzy kolejne usterki, które mogły dawać błędny wynik lub wynik po stronie niebezpiecznej. Każda ma komunikat, który mówi, co było błędne, kogo to dotyczy i co sprawdzić ponownie. Dwadzieścia dwie są poprawione; zniszczenie plastyczne 2D (SA-2026-044) pozostaje odrzucane do czasu poprawienia #758."
    },
    {
      "k": "img",
      "base": "blog/covers/stabileo-0-5-0",
      "w": 1600,
      "h": 1000,
      "alt": "Betonowy magazyn z galerii Stabileo PRO, ze ścianami zamodelowanymi jako powłoki i dachem ze stalowych kratownic.",
      "caption": "Model ze ścianami powłokowymi. Projekty z powłokami obliczone przed 0.5.0 przy otwarciu wskazują komunikat SA-2026-047."
    },
    {
      "k": "note",
      "t": "stabileo.com publikuje każdą zmianę, gdy tylko zostanie scalona, więc większość tych poprawek już działa, każda od dnia scalenia. Projekty zapisane przed zmianą, która ich dotyczy, przy otwarciu proszą o ponowne sprawdzenie, w języku czytelnika. Dwie poprawki nie mogą tego zrobić: model 2D wycięty z 3D przed #1295 otwiera się bez powiadomienia, ponieważ to model był błędny (SA-2026-035). Wytnij go ponownie z 3D lub oblicz go w 3D. To samo dotyczy przekroju prostokątnego lub rurowego zaimportowanego z Excela lub IFC przed #1310 (SA-2026-039): zaimportuj go ponownie."
    },
    {
      "k": "img",
      "base": "blog/results-recheck",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo Basic otwiera ramę płaską z przykładów, zapisaną jako obliczona z wersją wyników 15. Okno dialogowe zatytułowane „Wyniki zmieniły się od ostatniego obliczenia tego projektu” wymienia zmiany, które go dotyczą, między innymi poprawkę wyboczenia 2D dla prętów o zmiennej sile podłużnej i wartość miarodajną odczytywaną w rzeczywistym ekstremum, każdą z wyjaśnieniem, i prosi o zaznaczenie „Przeczytałem te zmiany” przed kontynuowaniem lub ponownym uruchomieniem analizy.",
      "caption": "Projekt zapisany przed zmianą, która go dotyczy, przy otwarciu prosi o ponowne sprawdzenie i wymienia każdą zmianę."
    },
    {
      "k": "h",
      "t": "Uruchom ponownie swoje projekty"
    },
    {
      "k": "p",
      "t": "To przypadki, które najbardziej zmieniają wynik wymiarowania. Każdy komunikat zawiera przykład obliczeniowy i informację, co zrobić z wynikami, które już przekazano."
    },
    {
      "k": "table",
      "caption": "Wybrane poprawki z 0.5.0 w postaci, w jakiej dokumentuje je każdy komunikat, wraz z wersją wyników, która wprowadziła każdą z nich; SA-2026-035 nie ma żadnej, więc jedynym powiadomieniem jest jego komunikat.",
      "head": [
        "Komunikat",
        "Wersja wyników",
        "Co było błędne",
        "Ważność"
      ],
      "rows": [
        [
          "SA-2026-029",
          "7",
          "Sprawdzenia normowe 3D odczytywały moment lub siłę poprzeczną z niewłaściwego kierunku: słup wg CIRSOC 201 zginany względem Mz był sprawdzany w kierunku swojej wysokości, w przykładzie o 36 % za mało stali",
          "Krytyczna"
        ],
        [
          "SA-2026-028",
          "8",
          "Zginanie wg EN 1992-1-1 zakładało uplastycznienie zbrojenia rozciąganego: MRd zawyżone do 22 %",
          "Wysoka"
        ],
        [
          "SA-2026-030",
          "12",
          "Ściskanie wg CIRSOC 301: przekrój z Qa ≤ 0 otrzymywał nośność większą niż nośność plastyczna przekroju i przechodził sprawdzenie",
          "Wysoka"
        ],
        [
          "SA-2026-041",
          "19",
          "Sprawdzenie słupa żelbetowego łączyło największy moment tylko z największym ściskaniem: w przykładzie do 15 % po stronie niebezpiecznej",
          "Wysoka"
        ],
        [
          "SA-2026-042",
          "23",
          "Przy jednym pręcie mnożnik dla wspornika 2D był o 43 % za duży przy maksymalnym ściskaniu na końcu i o 37 % za mały przy maksymalnym ściskaniu przy podporze. Skupienie ściskania tam, gdzie postać wyboczenia ma największe nachylenie poprzeczne |w′|, może uczynić przybliżenie siłą średnią niebezpiecznym.",
          "Wysoka"
        ],
        [
          "SA-2026-038",
          "35",
          "Wyboczenie 3D używało średniej siły podłużnej każdego pręta: +43 % mnożnika jednego pręta z obciążeniem wzdłuż niego",
          "Wysoka"
        ],
        [
          "SA-2026-043",
          "32",
          "Analiza harmoniczna traciła poprawkę od pominiętych postaci, gdy jedna postać była znacznie bardziej podatna niż pozostałe: w przykładzie błąd 79-krotny przy 2,3 Hz",
          "Wysoka"
        ],
        [
          "SA-2026-035",
          "—",
          "Wycięcie z 3D do 2D zginało pręty względem niewłaściwej osi przekroju: rama portalowa w płaszczyźnie Y–Z 13,5 razy za sztywna",
          "Wysoka"
        ],
        [
          "SA-2026-033",
          "20",
          "Generator obciążeń pomijał całe obciążenie powierzchniowe stropu, gdy nad jego częścią stał jeden niski pręt",
          "Wysoka"
        ],
        [
          "SA-2026-027",
          "11",
          "Obwiednia powłok zachowywała kombinację z największym naprężeniem von Misesa, a nie ekstremum każdej składowej: w przykładzie mx zaniżone o 14 %",
          "Wysoka"
        ],
        [
          "SA-2026-047",
          "49",
          "W modelu z powłokami przypadek obciążenia z wymuszonym przemieszczeniem podpory tracił wszystkie naprężenia w powłokach, więc kombinacje i obwiednie sumowały tylko naprężenia w powłokach z pozostałych przypadków: łączne naprężenia w powłokach mogły być po stronie niebezpiecznej, bez ostrzeżenia. W 0.2.0, 0.3.0 i 0.4.0 (#1676)",
          "Wysoka"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Każdy projekt z powłokami obliczony przed #1676 przy otwarciu wskazuje SA-2026-047 (#1691): jako dotknięty, gdy model ma przypadek obciążenia z wymuszonym przemieszczeniem podpory i kombinacje obciążeń, a w przeciwnym razie jako być może dotknięty, ponieważ zapisany projekt nie może wykazać, że nigdy nie miał takiego przypadku obciążenia. Ponowne obliczenie usuwa powiadomienie; następnie porównaj naprężenia w powłokach w kombinacjach, które zawierają ten przypadek."
    },
    {
      "k": "p",
      "t": "Pozostałe komunikaty dotyczą elementów żelbetowych ze skręcaniem wg ACI 318 i EN 1992 (SA-2026-040), więzów modelu wyciętego do 2D z płaszczyzny Y–Z lub X–Y (SA-2026-036), analizy współobrotowej 3D z dużymi obrotami (SA-2026-037), obciążenia w chwili t = 0 w węźle bez masy w analizie w dziedzinie czasu (SA-2026-031), postaci zerowej mechanizmu w analizie modalnej (SA-2026-032), sprawdzenia równowagi w raporcie po analizie (SA-2026-034), zniszczenia plastycznego 2D, które pozostaje odrzucane do czasu poprawienia #758 (SA-2026-044), zniszczenia plastycznego 3D z prętem bez użytecznego momentu plastycznego, teraz odrzucanego (SA-2026-045), analizy harmonicznej, która dla każdego obciążenia wybierała między superpozycją modalną a rozwiązaniem bezpośrednim, przez co superpozycja przestawała działać (SA-2026-046), przekrojów prostokątnych i rurowych importowanych z Excela lub IFC z zamienionymi Iy i Iz (SA-2026-039) oraz, dla osób wywołujących silnik bezpośrednio, ścinania w stali bez pola ścinania wg AISC 360 i EN 1993 (SA-2026-025 i 026)."
    },
    {
      "k": "h",
      "t": "Inne zmiany, które zmieniają wyniki"
    },
    {
      "k": "p",
      "t": "Inne zmiany także zmieniają liczby, więc każda jest w powiadomieniu o ponownym sprawdzeniu; większość nie ma własnego komunikatu, a postać zerowa w analizie modalnej to opisany wyżej SA-2026-032:"
    },
    {
      "k": "ul",
      "items": [
        "Wartość miarodajna pręta i obwiednia 2D odczytują rzeczywiste ekstremum wykresu, a nie najbliższy z 21 punktów: mogą wzrosnąć, o 0,23 % przy obciążeniu trójkątnym i o 1,05 % przy krótkim obciążeniu częściowym w udokumentowanych przypadkach, i nigdy nie maleją.",
        "Mechanizmy są odrzucane zamiast rozwiązywane: za sztywnym łącznikiem lub przeponą w 2D, za łącznikiem w 2D (#1415) oraz w analizie modalnej, która wcześniej pomijała postać zerową i zwracała pozostałe jako kompletne, w tym mechanizm przesuwający się wzdłuż podpór ukośnych.",
        "Analiza 3D nieliniowa materiałowo rozwiązuje ramy z wycinkowym momentem bezwładności i bez niego obok siebie oraz węzły, do których docierają tylko pręty kratownicowe, zamiast kończyć się awarią lub je odrzucać; modele, które rozwiązywały się wcześniej, dają te same liczby.",
        "Wielokrotne wartości własne zachowują swoją krotność. Rozwiązania statyczne są sprawdzane pod kątem równowagi, a modalne pod kątem ortogonalności.",
        "W Basic efekt P-Δ i obciążenie krytyczne dzielą każdy pręt na elementy, zniszczenie plastyczne zamyka przeguby, które się odciążają, a linia wpływu momentu zginającego przyjmuje jako dodatni moment rozciągający włókna dolne, jak każdy inny moment w Basic.",
        "Sprawdzenie normowe, którego nie da się ocenić, jest odrzucane zamiast przechodzić, a podatny, ale rzeczywisty obrót węzła nie jest już blokowany, gdy model ma znacznie sztywniejszą część.",
        "Analiza liniowa ostrzega, gdy obrót przekracza 0,1 rad, także wewnątrz przęsła pręta (łącznie z nachyleniem, jakie odkształcenie postaciowe dodaje do jego osi, i krzywizną od gradientu temperatury na zwolnionym końcu, #1569) oraz w przemieszczeniach własnych kombinacji, a także gdy ściskanie może zwiększyć momenty o ponad 10 %; dopóki wyświetlane jest to drugie ostrzeżenie, sprawdzenia wg CIRSOC 301 są wstrzymane. Tam, gdzie pojawia się ostrzeżenie o obrocie, uruchom analizę geometrycznie nieliniową (duże obroty); tam, gdzie pojawia się ostrzeżenie o wzmocnieniu, analizę P-Δ lub inną analizę II rzędu."
      ]
    },
    {
      "k": "h",
      "t": "Z ostrzeżeniem lub odrzucane, dopóki nie powstanie każda poprawka"
    },
    {
      "k": "p",
      "t": "Każdy otwarty problem, który może dać błędny wynik, ma teraz ostrzeżenie lub odmowę w każdym miejscu, w którym może dotrzeć do inżyniera (#807). Ostrzeżenie zachowuje wynik i wskazuje obok niego problem; odmowa wstrzymuje wynik i podaje przyczynę. Wykaz w repozytorium zawiera każdy otwarty problem bezpieczeństwa wraz z jego ostrzeżeniem lub odmową, warunkiem, który je wywołuje, i testem, który dowodzi, że działa, a osobny test pilnuje zgodności wykazu z silnikiem."
    },
    {
      "k": "ul",
      "items": [
        "Odrzucane: mnożnik zniszczenia plastycznego 2D, który może zmieniać się nawet 4,6 raza w zależności od numeracji, kierunku prętów i jednostek (#758); mnożnik wyboczeniowy poza granicami własnego certyfikatu (#741); powłoki MITC4 na zniekształconych siatkach przy znacznym zginaniu w płaszczyźnie (#798); oraz powłoki MITC4 i MITC9 na geometrii skręconej (#1057).",
        "Z ostrzeżeniem: między innymi analiza w dziedzinie czasu, superpozycja modalna 3D, modele bliskie osobliwości, kontakt, analiza nieliniowa materiałowo i łączniki o nierównych sztywnościach.",
        "Poza tym, co odrzuca, zabezpieczenie zmienia jedną liczbę: reakcja 2D osiadającej podpory, która ma również sprężynę w kierunku osiadania, uwzględnia teraz siłę tej sprężyny. Każda inna wartość spośród 145 515 w korpusie wyników jest identyczna."
      ]
    },
    {
      "k": "note",
      "t": "Dwie odmowy zabierają wyniki, z których korzystają niektórzy czytelnicy. Mnożniki zniszczenia plastycznego ram płaskich są wstrzymane do czasu poprawienia #758. Wstrzymane są też niektóre zniekształcone siatki powłok, których wyniki mieściły się w granicach 2 % od wartości odniesienia: wybraliśmy raczej o jedną odmowę za dużo niż błędną sztywność pokazaną bez ostrzeżenia, a zawężenie tej odmowy jest w planach rozwoju."
    },
    {
      "k": "h",
      "t": "Również w 0.5.0"
    },
    {
      "k": "ul",
      "items": [
        "Basic uczy analizy konstrukcji krok po kroku: statyki, metody sił i metody przemieszczeń, linii wpływu, analizy II rzędu i wyboczenia, analizy plastycznej i dynamiki, a każdy temat jest wyjaśniony krok po kroku w aplikacji. Jego dział o zniszczeniu plastycznym jest wstrzymany razem z resztą zniszczenia plastycznego 2D do czasu poprawienia #758.",
        "Ponownie dostępne są niemiecki, francuski i turecki.",
        "Asystent AI działa z twoim własnym kluczem Anthropic lub OpenAI, przechowywanym wyłącznie w twojej przeglądarce, a /tools zawiera modele na żywo, które silnik rozwiązuje ponownie przy przesuwaniu suwaka.",
        "PRO: kondygnacje wzorcowe i podobne, wyniki płyt na jednostkę szerokości z momentami i kierunkami głównymi, raport po analizie, przeglądarka tylko do odczytu z opcją „Duplikuj i edytuj” oraz połączony model IFC rysowany jako odniesienie 3D.",
        "Pliki zapisane przez 0.2.0, 0.3.0 i 0.4.0 otwierają się, migrują i dają te same wyniki przy każdej zmianie, z wyjątkiem przypadków, w których ma zastosowanie zarejestrowana zmiana wyników; plik zapisany przez nowszą wersję jest odrzucany z komunikatem, który o tym informuje.",
        "Ta sama konstrukcja przeskalowana, przenumerowana, odwrócona lub przesunięta musi dawać tę samą odpowiedź, co jest sprawdzane dla 17 typów analiz przy każdej zmianie i co noc na 8192 wygenerowanych modelach.",
        "Poprawiono również: interakcja grunt–konstrukcja podaje reakcje podpór, które wcześniej zwracała puste (#1675); powłoki dwóch rodzin o takiej samej numeracji są odrzucane przez kombinacje i obwiednie, zamiast łączenia jednej w miejsce drugiej (#1669); a naprężenia von Misesa i naprężenia główne w powłokach nie powodują już przepełnienia ani niedomiaru przy skrajnych wartościach, przy czym wyniki w normalnym zakresie są identyczne bit w bit (#1688).",
        "Projekt obliczony wersją, która miała znany błąd dający nieprawidłowe wyniki w używanej przez niego funkcji, wskazuje komunikat do czasu ponownego obliczenia (#1657), a projekty zapisują każdą wykonaną analizę, więc komunikat dotyczący jednej analizy pozostaje, dopóki ta analiza nie zostanie uruchomiona ponownie (#1663).",
        "Szybciej: autozapis co 30 s pomija niezmieniony projekt (#1664), duży obszar pracy 3D otwiera się ponownie z mniejszą ilością śmieci do zebrania (#1668), a opublikowane wyniki 3D są zamrażane, więc sprawdzenie odmowy z powodu znanego problemu wykonuje się raz na wynik (#1689).",
        "Więcej sprawdzeń silnika: wzajemność z momentami, kombinacje ze współczynnikami i superpozycja każdej składowej naprężeń w powłokach (#1665) oraz jeden rekord wyników na węzeł, podporę, element i powłokę dla każdej analizy (#1674), co pozwoliło wykryć opisane wyżej usterki SSI i kombinacji powłok.",
        "Stabileo Research i Stabileo Tools: uruchamialne reprodukcje opublikowanych artykułów i przykładów porównawczych, zrewidowane po przeglądzie przez trzech recenzentów, oraz bezpłatne kalkulatory działające na tym samym silniku."
      ]
    },
    {
      "k": "link",
      "slug": "safety-advisories",
      "t": "Jak działają komunikaty i pierwsze dwadzieścia cztery:"
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/README.md",
      "label": "Spis komunikatów bezpieczeństwa",
      "t": "Każdy komunikat z jego ważnością, problemem i poprawką:"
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
