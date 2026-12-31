import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Bezpłatna alternatywa open source dla CYPECAD, od rzutu do rysunków zbrojenia",
  "description": "Cały budynek żelbetowy w Stabileo: rzut architektoniczny, obciążenia według norm, wyniki, automatyczne zbrojenie oraz rysunki w DXF i PDF.",
  "eyebrow": "Alternatywa dla CYPECAD",
  "lead": "Stabileo to bezpłatny program open source (AGPL-3.0) do obliczeń konstrukcji, który działa w przeglądarce. Aby pokazać, jak się w nim pracuje, zrobiliśmy budynek żelbetowy od początku do końca: od rzutu architektonicznego w DXF do 27 arkuszy konstrukcji i zbrojenia, z obciążeniami według norm, wynikami sprawdzonymi ręcznie i automatycznym zbrojeniem. Zrzuty ekranu i liczby pochodzą z tego budynku, także te dotyczące elementów, które nie spełniły warunków. Projektowanie żelbetu jest jeszcze w fazie testów, a na końcu piszemy, kiedy CYPECAD pozostaje lepszym wyborem.",
  "blocks": [
    {
      "k": "h",
      "t": "Budynek"
    },
    {
      "k": "p",
      "t": "Cztery kondygnacje 15 × 9 m w Buenos Aires, z lokalami na parterze i trzema piętrami mieszkań: łącznie 540 m². Rzut architektoniczny narysowaliśmy sami, ze ścianami, drzwiami, oknami i schodami. Użyliśmy argentyńskich norm CIRSOC, betonu H-30 i stali ADN 420, bez oddziaływań sejsmicznych."
    },
    {
      "k": "img",
      "base": "blog/building-rebar",
      "w": 1600,
      "h": 1237,
      "alt": "Widok 3D zbrojenia czterokondygnacyjnego budynku: siatki stropów, belki i słupy ze strzemionami, dwanaście stóp fundamentowych i schody w kolorze magenta",
      "caption": "9 522 prętów budynku w widoku 3D. Kolorem magenta oznaczono pręty schodów: nie spełniły warunków i aplikacja oddziela je od pozostałych."
    },
    {
      "k": "table",
      "text": true,
      "caption": "Konstrukcja z przykładu.",
      "head": [
        "Element",
        "Liczba i wymiary"
      ],
      "rows": [
        [
          "Siatka osi",
          "6 + 3 + 6 m na 5 + 4 m, z 3,00 m między poziomami"
        ],
        [
          "Słupy",
          "12 o przekroju 30 × 30 cm, od stopy do dachu"
        ],
        [
          "Belki",
          "28 o przekroju 20 × 50 cm, siedem na poziom"
        ],
        [
          "Stropy",
          "21 pełnych pól o grubości 15 cm"
        ],
        [
          "Schody",
          "Trzy dwubiegowe, po jednych na kondygnację, ze stopniami 16,7 × 30 cm"
        ]
      ]
    },
    {
      "k": "h",
      "t": "1. Od rzutu architektonicznego do konstrukcji"
    },
    {
      "k": "p",
      "t": "W Modelery › Budynek pracuje się krok po kroku: kondygnacje, słupy i ściany, belki, stropy, schody i obciążenia. Pierwszy krok przyjmuje poziomy i rzut, w DXF albo DWG. Nasz plik zawierał dwa rzuty obok siebie. Aplikacja je rozdzieliła, a my przypisaliśmy jeden do parteru, a drugi do trzech pięter, z tym samym początkiem układu. Zostają w tle, w skali, i rysuje się na nich."
    },
    {
      "k": "p",
      "t": "Mając ściany przed oczami, ustawiliśmy słupy na ich skrzyżowaniach, a belki na osiach. Słup rysuje się raz i sięga on do wybranego poziomu, a to, co narysowano na Floor 1, powtarza się na piętrach oznaczonych jako takie same. Schody liczy się osobno: pokazują przekrój już podczas definiowania, sprawdzają proporcje stopni i przekazują swoje reakcje na belki."
    },
    {
      "k": "img",
      "base": "blog/building-columns-en",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo PRO z rzutem architektonicznym w tle i dwunastoma słupami 30 na 30 narysowanymi na skrzyżowaniach ścian, obok panelu Budynek",
      "caption": "Dwanaście słupów na rzucie parteru. Po prawej kroki i lista tego, co narysowano."
    },
    {
      "k": "p",
      "t": "Ta sama droga obejmuje stropy gęstożebrowe, kasetonowe, z płyt kanałowych, zespolone i sprężone kablobetonowe, ściany oraz słupy stalowe i drewniane. Wszystko, co rysuje się na rzucie, pojawia się jednocześnie w modelu 3D."
    },
    {
      "k": "img",
      "base": "blog/building-model-en",
      "w": 1600,
      "h": 1152,
      "alt": "Model 3D budynku ze słupami, belkami, stropami i schodami, ponumerowanymi osiami i poziomami od parteru do dachu",
      "caption": "Gotowy model z osiami i poziomami budynku."
    },
    {
      "k": "link",
      "slug": "stabileo-ai-from-dxf",
      "t": "Stabileo AI potrafi też zaproponować konstrukcję na podstawie rzutu:"
    },
    {
      "k": "h",
      "t": "2. Obciążenia według normy"
    },
    {
      "k": "p",
      "t": "W Obciążenia wybiera się normę i uzupełnia dane właściwe dla obiektu. Wprowadziliśmy wylewkę 8 cm, płytki i sufit (1,77 kN/m²), 2,00 kN/m² obciążenia użytkowego mieszkań plus 0,75 na lekkie ścianki działowe oraz wiatr z V = 45 m/s i ekspozycją B. Ściany są obciążeniami liniowymi na belkach: 6,5 kN/m na piętrach i 1,5 kN/m dla attyki."
    },
    {
      "k": "p",
      "t": "Zanim aplikacja zmieni model, pokazuje stan przed i po. Tutaj tworzy 164 kombinacje, 98 dla nośności i 66 dla użytkowalności, z 32 przypadkami wiatru obejmującymi kierunki, ciśnienie wewnętrzne i skręcanie. Wymienia też przyjęte założenia, to, czego generator nie obejmuje, i obliczenie każdej wartości wraz z punktem normy. Obciążenia wpisane ręcznie zostają zachowane."
    },
    {
      "k": "img",
      "base": "blog/building-loads-en",
      "w": 1600,
      "h": 1199,
      "alt": "Okno automatycznego generowania obciążeń według normy z tabelą przed i po, przypadkami wymagającymi uwagi, założeniami i tym, czego nie objęto",
      "caption": "Plan obciążeń przed zastosowaniem. Ostrzega, że dodaje się do przypadków, które już mają obciążenia. W tym modelu tak ma być, bo ściany i schody już w nich były."
    },
    {
      "k": "p",
      "t": "Generator działa z normami CIRSOC, Eurokodami z załącznikami brytyjskimi i bez nich, ASCE 7 oraz normami Brazylii, Meksyku, Kolumbii, Peru, Chile, Ekwadoru, Boliwii, Indii, Turcji, Pakistanu, Bangladeszu, Wietnamu i Indonezji."
    },
    {
      "k": "link",
      "slug": "/coverage",
      "t": "Stan każdej normy, kraj po kraju:"
    },
    {
      "k": "h",
      "t": "3. Wyniki w porównaniu z obliczeniem ręcznym"
    },
    {
      "k": "p",
      "t": "Analiza jest trójwymiarowa: stropy są dzielone na siatkę elementów płytowych, a każda kondygnacja pracuje jak sztywna tarcza. Najpierw sprawdzamy równowagę. Zsumowaliśmy ręcznie ciężar budynku i porównaliśmy go z reakcjami dwunastu stóp."
    },
    {
      "k": "table",
      "caption": "Obciążenia pionowe zsumowane ręcznie, w kN. Reakcje z programu dają to samo: 5 474,41 kN obciążeń stałych i 1 534,40 kN użytkowych.",
      "head": [
        "Obciążenie",
        "Obliczenie",
        "Suma"
      ],
      "rows": [
        [
          "Stropy",
          "504 m² × 0,15 m × 25 kN/m³",
          "1 890,00"
        ],
        [
          "Wylewka, płytki i sufit",
          "540 m² × 1,77 kN/m², na czterech poziomach",
          "955,80"
        ],
        [
          "Belki",
          "324 m × 0,20 m × 0,50 m × 25 kN/m³",
          "810,00"
        ],
        [
          "Słupy",
          "144 m × 0,30 m × 0,30 m × 25 kN/m³",
          "324,00"
        ],
        [
          "Ściany i attyka",
          "198 m × 6,5 kN/m + 48 m × 1,5 kN/m",
          "1 359,00"
        ],
        [
          "Schody",
          "Reakcje biegów schodowych na belki",
          "135,61"
        ],
        [
          "Razem stałe",
          "",
          "5 474,41"
        ],
        [
          "Obciążenie użytkowe",
          "540 m² × 2,75 kN/m² + 49,40 kN ze schodów",
          "1 534,40"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Dwa uproszczenia są po bezpiecznej stronie: otwór schodowy przenosi obciążenie stropu oprócz schodów, a dach przenosi obciążenie użytkowe piętra mieszkalnego."
    },
    {
      "k": "p",
      "t": "Potem sprawdziliśmy przemieszczenia: 4,7 mm przesunięcia poziomego od wiatru przy wysokości 12 m i najwyżej 8,1 mm ugięcia stropów przy 1,2 D + 1,6 L. Są to wartości sprężyste, dla przekrojów niezarysowanych. Każdy przypadek, każdą kombinację i obwiednię można obejrzeć w 3D i w tabelach oraz wyeksportować do Excela."
    },
    {
      "k": "img",
      "base": "blog/building-moments-en",
      "w": 1600,
      "h": 1152,
      "alt": "Model 3D z siatką i wykresami momentów zginających belek i słupów dla kombinacji 1,2 D plus 1,6 L",
      "caption": "Momenty zginające przy 1,2 D + 1,6 L, na modelu z siatką."
    },
    {
      "k": "p",
      "t": "Siatka stropów ma 1 m. Powtórzyliśmy obliczenia i projektowanie przy 0,5 m: słupy i stopy otrzymały to samo zbrojenie, a w belkach i stropach różnice wyniosły jeden pręt albo jeden stopień rozstawu. Przy obu siatkach warunki spełniają te same elementy."
    },
    {
      "k": "h",
      "t": "4. Zbrojenie całego budynku"
    },
    {
      "k": "p",
      "t": "Arkusze żelbetu biorą 98 kombinacji nośności i proponują zbrojenie belek, słupów, stropów, stóp i schodów według wybranej normy, tutaj CIRSOC 201-2025. Każdy wiersz pokazuje pręty, strzemiona, stosunek obciążenia do nośności i decydujące sprawdzenie. Propozycja trafia do projektu dopiero wtedy, gdy ją przyjmiesz."
    },
    {
      "k": "table",
      "text": true,
      "caption": "Co aplikacja zaproponowała dla tego budynku.",
      "head": [
        "Elementy",
        "Spełnia",
        "Zbrojenie"
      ],
      "rows": [
        [
          "Belki",
          "28 z 28",
          "Pręty ciągłe Ø10 i Ø12, dozbrojenie nad podporami i w przęsłach, strzemiona Ø8 co 12,5 do 22,5 cm"
        ],
        [
          "Słupy",
          "48 z 48",
          "8 Ø12, stopień zbrojenia 1,00 %, strzemiona Ø6 co 17,5 cm"
        ],
        [
          "Stropy",
          "21 z 21",
          "Ø8 co 15 do 17,5 cm"
        ],
        [
          "Stopy",
          "12 z 12",
          "Ø16 co 20 cm, w stopach od 175 × 175 × 35 do 280 × 280 × 45 cm"
        ],
        [
          "Biegi schodów",
          "0 z 6",
          "Ø8 co 10 cm, ale brakuje 5,7 cm grubości"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Obok arkusza można otworzyć do trzech widoków tego samego budynku: rzut, zbrojenie i ugięcie stropów, stopy, ramę wzdłuż osi albo pręty w 3D. Kliknięcie elementu w widoku otwiera jego wiersz."
    },
    {
      "k": "img",
      "base": "blog/building-beams-en",
      "w": 1600,
      "h": 905,
      "alt": "Arkusz belek z 28 belkami budynku, ich prętami, strzemionami, stosunkiem wykorzystania i stanem OK, obok ramy w osi 2 z wykresami momentów na czterech poziomach",
      "caption": "Arkusz belek, a obok rama w osi 2 z momentami. Na dole licznik przypomina, że sześć biegów schodów wciąż czeka na rozwiązanie."
    },
    {
      "k": "p",
      "t": "Każdy element można otworzyć i edytować: pręty ciągłe, dozbrojenie na każdej podporze i w każdym przęśle, strzemiona w strefach. Po każdej zmianie arkusz na nowo rysuje rozkład prętów i powtarza sprawdzenia, z punktem normy i obliczeniem krok po kroku. Linia odczytu przesuwa się wzdłuż belki i podaje wartości w dowolnym punkcie: w V5, 2,00 m od słupa C10, moment wynosi 42,5 kN·m, a nośność 57,4 kN·m. Jeśli żadne zbrojenie nie wystarcza, aplikacja proponuje przekrój lub beton, który spełnia warunki."
    },
    {
      "k": "img",
      "base": "blog/building-beam-detail-en",
      "w": 1600,
      "h": 1083,
      "alt": "Szczegół belki V5: widok z prętami od A do E i strzemionami, wykresy momentów i sił tnących z wartościami na tle nośności oraz odczyt przy x = 2,00 m",
      "caption": "Belka V5. Na górze pręty z numerem pozycji i długością. Na dole momenty i siły tnące w kolorze, nośność linią przerywaną i odczyt w 2,00 m."
    },
    {
      "k": "p",
      "t": "W słupach każda kombinacja jest punktem na wykresie interakcji, w dwóch płaszczyznach i w 3D. Na parterze C6 osiąga 42 % nośności w najbardziej niekorzystnej z nich, a aplikacja informuje, że przy tych siłach wystarczyłby przekrój 25 × 25 cm."
    },
    {
      "k": "img",
      "base": "blog/building-column-en",
      "w": 1600,
      "h": 862,
      "alt": "Arkusz słupa C6 z wykresami interakcji N–Mx, N–My i Mx–My, powierzchnią 3D, przekrojem w stanie nośności i szkieletem zbrojenia obok",
      "caption": "Słup C6 na parterze: kombinacje wewnątrz wykresu interakcji, przekrój w stanie nośności, a obok jego pręty."
    },
    {
      "k": "p",
      "t": "W stropach jeden widok pokazuje wszystkie pręty na rzucie, a drugi wykorzystanie. Na pierwszym poziomie najbardziej wytężonym miejscem jest podpora nad belką V2, z wynikiem 94 %."
    },
    {
      "k": "img",
      "base": "blog/building-slab-plan-en",
      "w": 1600,
      "h": 1043,
      "alt": "Rzut stropów pierwszego poziomu z narysowanymi prętami dolnymi i górnymi, każdy z pozycją, średnicą, rozstawem i długością",
      "caption": "Stropy pierwszego poziomu: pręty dolne i górne z pozycją, rozstawem i długością."
    },
    {
      "k": "p",
      "t": "Ujednolić łączy podobne zbrojenia i projektuje całą konstrukcję od nowa, aby je sprawdzić. Przy dopuszczalnym dodatkowym koszcie 10 % liczba różnych układów zbrojenia spadłaby tu z 19 do 11, a pozycji prętów ze 133 do 111, przy 2,3 % więcej stali. W tym przykładzie zostawiliśmy pierwotną propozycję."
    },
    {
      "k": "p",
      "t": "Schody pozostają w gestii projektanta. Arkusz rysuje każde w całości i sprawdza je przy rozpiętości 3,70 m, do krawędzi spocznika. Na zginanie wystarcza Ø8 co 10 cm, ale biegi mają 15 cm grubości, a minimum bez obliczania ugięcia to 20,7 cm. Można zwiększyć grubość, dodać belkę spocznikową albo uzasadnić 15 cm obliczeniem ugięcia. Do tego czasu aplikacja liczy je na dole każdego arkusza, koloruje je w 3D na magenta i pomija na rysunkach."
    },
    {
      "k": "img",
      "base": "blog/building-stair-en",
      "w": 1600,
      "h": 1125,
      "alt": "Przekrój schodów na parterze: pierwszy bieg z dziewięcioma stopniami, spocznikiem, podporami, wymiarami i ponumerowanymi prętami Ø8 oraz drugi bieg w kolorze szarym",
      "caption": "Schody na parterze: pierwszy bieg ze spocznikiem, podporami i prętami, a drugi na szaro."
    },
    {
      "k": "p",
      "t": "Dla fundamentów aplikacja porównuje pięć rozwiązań przy tym samym dopuszczalnym nacisku na grunt. Wprowadziliśmy 150 kPa, wartość założoną: rzeczywista pochodzi z badań podłoża. Dwanaście stóp spełnia warunki przy 21,6 m³ betonu, a ławy przy 47,5 m³. Płyta fundamentowa i pale mają przy danych domyślnych elementy, które ich nie spełniają."
    },
    {
      "k": "img",
      "base": "blog/building-footings-en",
      "w": 1600,
      "h": 939,
      "alt": "Arkusz stóp z dopuszczalnym naciskiem na grunt, porównaniem pięciu rozwiązań fundamentów i rzutem z siatkami zbrojenia dwunastu stóp obok",
      "caption": "Pięć fundamentów obok siebie i zbrojenie dwunastu stóp na rzucie. Przyjęte rozwiązanie trafia do widoku 3D, zestawienia gięcia i rysunków."
    },
    {
      "k": "p",
      "t": "Oprócz CIRSOC 201 dostępne są normy żelbetowe Stanów Zjednoczonych, Unii Europejskiej, Wielkiej Brytanii, Hiszpanii, Włoch, Brazylii, Meksyku, Kolumbii, Chile, Peru, Indii, Turcji, Bangladeszu i Indonezji. CIRSOC 201 i indyjska IS 456 zostały porównane z opublikowanymi przykładami obliczeniowymi. Pozostałe mają swoje testy i wciąż czekają na ten krok."
    },
    {
      "k": "h",
      "t": "5. Rysunki konstrukcji i zbrojenia"
    },
    {
      "k": "p",
      "t": "Rysunki układa arkusze w formacie A3, A1 lub A0, z wybranymi poziomami i rodzajami elementów, i pobiera je w jednym pliku zip: DXF dla każdego arkusza i PDF ze wszystkimi. To, co się powtarza, rysowane jest raz, z podaną liczbą: 48 odcinków słupów mieści się na czterech rysunkach, a dwanaście stóp na sześciu. Z tego budynku powstało 27 arkuszy A1: 19 z belkami i rzutami konstrukcji, trzy ze słupami, trzy ze stropami i dwa ze stopami."
    },
    {
      "k": "p",
      "t": "Pierwszy arkusz podaje materiały, otuliny oraz długości zakotwienia i zakładów. Na rzutach konstrukcji zbrojenie jest opisane przy każdej belce, a rzut fundamentów podaje wymiary i poziom każdej stopy."
    },
    {
      "k": "img",
      "base": "blog/building-plan-sheet-en",
      "w": 1600,
      "h": 1125,
      "alt": "Wyeksportowany rysunek: rzut konstrukcji Floor 1 z osiami, wymiarami i zbrojeniem opisanym przy każdej belce",
      "caption": "Rzut konstrukcji Floor 1. Fragment arkusza E-01, w skali 1:50."
    },
    {
      "k": "img",
      "base": "blog/building-foundation-sheet-en",
      "w": 1600,
      "h": 1160,
      "alt": "Wyeksportowany rysunek: rzut fundamentów z osiami i dwunastoma stopami, każda z wymiarami, poziomem i odległościami od osi",
      "caption": "Rzut fundamentów, zwymiarowany od osi. Fragment arkusza E-26, w skali 1:50."
    },
    {
      "k": "p",
      "t": "Arkusze belek zawierają widok, rozkład prętów, przekroje i zestawienie stali."
    },
    {
      "k": "img",
      "base": "blog/building-beam-sheet-en",
      "w": 1600,
      "h": 919,
      "alt": "Wyeksportowany rysunek: widok belki V5 ze strzemionami i zwymiarowanym rozkładem prętów od A do E",
      "caption": "Widok i rozkład prętów belki V5. Fragment arkusza E-05, w skali 1:20."
    },
    {
      "k": "img",
      "base": "blog/building-bar-schedule-en",
      "w": 1600,
      "h": 778,
      "alt": "Wyeksportowany rysunek: zestawienie prętów belki V5 z pozycją, średnicą, szkicem, liczbą, długościami i masą",
      "caption": "Zestawienie prętów tej samej belki: 97,9 kg stali."
    },
    {
      "k": "p",
      "t": "To, co nie spełnia warunków, zostaje poza rysunkami. Przy eksporcie aplikacja wymieniła sześć biegów schodów i ich nie narysowała. Dopóki moduł jest w fazie testów, każdy arkusz ma tę informację obok tabliczki rysunkowej."
    },
    {
      "k": "p",
      "t": "Zestawienie gięcia obejmuje cały budynek: 11 007 kg stali w 9 337 prętach, bez schodów, około 20 kg na metr kwadratowy. Przy 10 % odpadu zamówienie wynosi 12 108 kg. Eksportuje się do CSV i do BVBS, formatu odczytywanego przez giętarki."
    },
    {
      "k": "h",
      "t": "Wypróbuj na podobnym budynku"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=pro-rc-four-storey",
      "label": "Otwórz budynek w Stabileo PRO",
      "t": "Biblioteka Stabileo PRO zawiera inny czterokondygnacyjny budynek żelbetowy z wygenerowanymi już obciążeniami. Otwórz go, naciśnij Oblicz i przejdź do Arkusze żelbetu:"
    },
    {
      "k": "h",
      "t": "Kiedy CYPECAD pozostaje lepszym wyborem"
    },
    {
      "k": "ul",
      "items": [
        "Jeśli zamierzasz użyć wyników bez innej kontroli. Wewnętrzny przegląd wykrył błędy w automatycznym generowaniu obciążeń i w projektowaniu żelbetu, a poprawki wciąż trwają. Aplikacja o tym informuje i prosi o niezależne sprawdzenie.",
        "Jeśli potrzebujesz programu używanego od dziesięcioleci albo sprawdzonego przez niezależnego inżyniera z uprawnieniami. Takiego sprawdzenia jeszcze nie było.",
        "Jeśli musisz wiedzieć, jak bliskie są wyniki obu programów. Nie policzyliśmy tego budynku w CYPECAD.",
        "Jeśli twoje biuro wymienia pliki CYPECAD. Stabileo ich nie otwiera ani nie zapisuje.",
        "Jeśli budynek jest bardzo duży. Obliczenia działają w pamięci przeglądarki, a gęsta siatka z wieloma przypadkami wiatru może ją wyczerpać."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/under-audit.md",
      "label": "Automatyczne obciążenia i projektowanie żelbetu w trakcie audytu",
      "t": "Otwarte błędy są opublikowane, jeden po drugim:"
    },
    {
      "k": "note",
      "t": "CYPECAD jest znakiem towarowym CYPE Ingenieros. Stabileo nie jest powiązane z CYPE ani przez nie zatwierdzone. Budynek z tej strony i jego rzut architektoniczny wykonaliśmy sami."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Jak sprawdzamy wyniki i gdzie kończą się sprawdzenia:"
    }
  ],
  "faqTitle": "Najczęściej zadawane pytania",
  "faq": [
    {
      "q": "Czy Stabileo otwiera pliki CYPECAD?",
      "a": "Nie. Otwiera rysunki DXF i DWG, modele IFC, własne pliki i szablon Excela. Aby przenieść budynek, można zacząć od tego samego rzutu architektonicznego."
    },
    {
      "q": "Czy Stabileo i CYPECAD dają te same wyniki?",
      "a": "Nie zmierzyliśmy tego. Dla budynku z tej strony sprawdziliśmy równowagę obliczeniem ręcznym i powtórzyliśmy analizę z gęstszą siatką. Modele prętowe porównujemy z innymi programami na stronach o STAAD.Pro i o wiarygodności."
    },
    {
      "q": "Co aplikacja robi sama, a o czym decyduję ja?",
      "a": "Aplikacja generuje obciążenia, oblicza, proponuje zbrojenie i układa rysunki. Ty decydujesz, gdzie stoją słupy i belki, jakie są przekroje, dane obiektu i nacisk na grunt, oraz przyjmujesz lub edytujesz każde zbrojenie."
    },
    {
      "q": "Czy mogę oddać rysunki w takiej postaci, w jakiej powstają?",
      "a": "Najpierw je sprawdź, jak w przypadku każdego programu. Dziś mają informację, że moduł jest w fazie testów, a odpowiedzialność pozostaje po stronie osoby z uprawnieniami, która je podpisuje."
    },
    {
      "q": "Czy Stabileo jest naprawdę bezpłatne?",
      "a": "Podstawowy program do analizy konstrukcji w przeglądarce jest otwartoźródłowy i darmowy dla wszystkich. Moduły wymiarowania według norm są bezpłatne dla uczelni i dla osób, które pomagają nam je testować. Stabileo AI jest płatne dla wszystkich, również dla uczelni, w ramach subskrypcji Stabileo+. Jeśli używasz własnego klucza dostawcy AI, rozlicza Cię ten dostawca i nie potrzebujesz Stabileo+."
    },
    {
      "q": "Czy działa na Macu albo Linuksie?",
      "a": "Tak. Działa w każdej nowoczesnej przeglądarce, w każdym systemie operacyjnym."
    }
  ]
};

export default body;
