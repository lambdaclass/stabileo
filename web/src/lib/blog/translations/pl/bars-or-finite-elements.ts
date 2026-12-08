import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Pręty czy elementy skończone? Dwa modele, a nie dwie metody",
  "excerpt": "Dla pryzmatycznej liniowo sprężystej belki Eulera–Bernoulliego z konsystentnymi obciążeniami węzłowymi element daje dokładne przemieszczenia węzłów. Dla dwóch pokazanych belek z L/h = 3 i L/h = 2 ugięcia modelu prętowego są odpowiednio o 19% i 34% mniejsze niż wyniki powłokowe.",
  "blocks": [
    {
      "k": "p",
      "t": "„Czy użyć metody przemieszczeń, czy elementów skończonych?” pada na każdych zajęciach i w każdym biurze projektowym i jest to złe pytanie. Problem w tym, że traktuje obie jako wymienne alternatywy, a nimi nie są."
    },
    {
      "k": "p",
      "t": "Metoda przemieszczeń to metoda elementów skończonych zastosowana do prętów. Program „prętowy” od programu „elementów skończonych” odróżnia model. Element prętowy niesie jednowymiarową teorię odkształcania się pręta; siatka powłokowa to zdyskretyzowane dwuwymiarowe kontinuum. Wybór między nimi jest decyzją inżynierską, a ten wpis dotyczy tego, kiedy ją podejmować i ile kosztuje pomyłka."
    },
    {
      "k": "h",
      "t": "Prosty pręt nie potrzebuje siatki"
    },
    {
      "k": "p",
      "t": "W metodzie elementów skończonych przemieszczenie wewnątrz każdego elementu aproksymuje się funkcjami kształtu. Dla pręta zginanego zwykle są to wielomiany Hermite’a trzeciego stopnia. A rozwiązanie równania belki Eulera-Bernoulliego bez obciążenia wzdłuż przęsła samo jest wielomianem trzeciego stopnia, więc aproksymacja pokrywa się z rozwiązaniem dokładnym."
    },
    {
      "k": "p",
      "t": "Dlatego macierz sztywności pręta pryzmatycznego, ta z każdego podręcznika analizy macierzowej, jest dokładna i dlatego podział pręta na więcej elementów niczego nie poprawia. Przy obciążeniu rozłożonym to samo zachodzi w węzłach, o ile zastępcze obciążenia węzłowe są obliczane w sposób konsystentny."
    },
    {
      "k": "table",
      "caption": "Belka swobodnie podparta o rozpiętości 6 m, przekrój 20×60, 10 kN/m, E = 30 000 MPa. Ugięcie w środku rozpiętości przy podziale belki na różną liczbę elementów prętowych.",
      "head": [
        "Elementy prętowe w belce",
        "Ugięcie w środku rozpiętości [mm]"
      ],
      "rows": [
        [
          "2",
          "1.5625"
        ],
        [
          "4",
          "1.5625"
        ],
        [
          "10",
          "1.5625"
        ],
        [
          "50",
          "1.5625"
        ],
        [
          "Wzór zamknięty 5qL⁴/384EI",
          "1.5625"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Dwa elementy czy pięćdziesiąt, silnik zwraca tę samą liczbę, zgodną ze wzorem zamkniętym."
    },
    {
      "k": "quote",
      "t": "Podział prostego pręta siatką nie czyni go dokładniejszym, tylko wolniejszym."
    },
    {
      "k": "note",
      "t": "Ta dokładność obowiązuje w ramach teorii belek. Macierz rozwiązuje równanie Eulera-Bernoulliego dokładnie, ale jeśli pręt nie zachowuje się jak belka Eulera-Bernoulliego, dokładne rozwiązanie tego równania na nic się nie zda. Reszta wpisu dotyczy właśnie takich przypadków."
    },
    {
      "k": "h",
      "t": "Gdzie drogi się rozchodzą"
    },
    {
      "k": "p",
      "t": "Teoria Eulera-Bernoulliego zakłada, że przekroje płaskie pozostają płaskie i prostopadłe do osi, co sprowadza się do pominięcia odkształceń postaciowych. Dla belki smukłej jest to bardzo dobre przybliżenie. Dla belki-ściany nie."
    },
    {
      "k": "p",
      "t": "Wzięliśmy tę samą belkę o rozpiętości 6 m pod tym samym obciążeniem i krok po kroku zwiększaliśmy jej wysokość. Każdy przypadek obliczyliśmy dwa razy: elementami prętowymi, tak jak robi to tryb Basic, oraz jako powłokę MITC4 z siatką w płaszczyźnie belki, co potrafi tryb PRO."
    },
    {
      "k": "table",
      "caption": "Belka swobodnie podparta o rozpiętości 6 m, szerokości 20 cm, 10 kN/m, E = 30 000 MPa, ν = 0,2. Ugięcie w środku rozpiętości, na osi.",
      "head": [
        "L/h",
        "Wysokość h [m]",
        "Elementy prętowe [mm]",
        "Powłoki [mm]",
        "Zaniżenie w modelu prętowym"
      ],
      "rows": [
        [
          "20",
          "0.30",
          "12.500",
          "12.567",
          "0.5 %"
        ],
        [
          "10",
          "0.60",
          "1.5625",
          "1.5961",
          "2.1 %"
        ],
        [
          "5",
          "1.20",
          "0.19531",
          "0.21206",
          "7.9 %"
        ],
        [
          "3",
          "2.00",
          "0.042188",
          "0.052145",
          "19.1 %"
        ],
        [
          "2",
          "3.00",
          "0.012500",
          "0.019017",
          "34.3 %"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Przy L/h = 10, czyli dla zwykłej belki, różnica wynosi 2%. Przy L/h = 5 prawie 8%. Przy L/h = 3 model prętowy daje ugięcie mniejsze o 19%, a przy L/h = 2 o jedną trzecią."
    },
    {
      "k": "quote",
      "t": "Model prętowy zawsze czyni belkę sztywniejszą, niż jest w rzeczywistości."
    },
    {
      "k": "h",
      "t": "Sprawdzenie na kalkulatorze"
    },
    {
      "k": "p",
      "t": "Nie trzeba wierzyć powłoce na słowo. Teoria belek Timoshenki uwzględnia odkształcenia postaciowe i dla belki swobodnie podpartej pod obciążeniem równomiernym dodaje do ugięcia jeden składnik: q·L² / (8·κ·G·A), gdzie κ = 5/6 dla przekroju prostokątnego i G = E / (2·(1+ν))."
    },
    {
      "k": "table",
      "caption": "Belka przy L/h = 3 (rozpiętość 6 m, wysokość 2 m): cztery odpowiedzi na to samo pytanie.",
      "head": [
        "Model",
        "Ugięcie w środku rozpiętości [mm]"
      ],
      "rows": [
        [
          "Elementy prętowe (Euler-Bernoulli)",
          "0.0422"
        ],
        [
          "Elementy prętowe plus składnik od ścinania, ręcznie",
          "0.0530"
        ],
        [
          "Powłoki MITC4",
          "0.0521"
        ],
        [
          "Płaskie zagadnienie teorii sprężystości, rozwiązanie zamknięte",
          "0.0523"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Przy L/h = 3 ten składnik wynosi 0,0108 mm; dodany do 0,0422 mm z teorii Eulera-Bernoulliego daje 0,0530 mm. Powłoka daje 0,0521 mm, a rozwiązanie zamknięte płaskiego zagadnienia teorii sprężystości według Timoshenki i Goodiera daje 0,0523 mm. Trzy odpowiedzi uwzględniające ścinanie zgadzają się z dokładnością do 2%. Ta, która je pomija, jest zaniżona o 19%."
    },
    {
      "k": "note",
      "t": "Ugięcie to nie wszystko. Przy takiej wysokości rozkład naprężeń normalnych nie jest już liniowy, więc nie ma też zastosowania wzór Naviera. Dlatego ACI 318, będąca podstawą CIRSOC 201, traktuje każdy element o rozpiętości w świetle nie większej niż czterokrotność jego wysokości jako belkę-ścianę i wymaga wymiarowania uwzględniającego nieliniowy rozkład odkształceń, na przykład modelem kratownicowym (strut-and-tie)."
    },
    {
      "k": "h",
      "t": "Czy kilka setnych milimetra ma znaczenie?"
    },
    {
      "k": "p",
      "t": "W tej belce rozpatrywanej osobno niewielkie. W konstrukcji statycznie wyznaczalnej błąd sztywności wpływa tylko na ugięcie, a belka o wysokości 2 m i tak ugina się bardzo mało. Błąd zaczyna mieć znaczenie, gdy sztywność decyduje o rozdziale obciążeń, co dzieje się w każdej konstrukcji statycznie niewyznaczalnej."
    },
    {
      "k": "p",
      "t": "Typowym przypadkiem jest ściana usztywniająca. W modelu prętowym ściana jest bardzo szerokim słupem: otrzymuje moment bezwładności ściany i leży w osi ściany. Dla ściany krępej, długiej w porównaniu z wysokością, element prętowy czyni ją znacznie sztywniejszą, niż jest w rzeczywistości."
    },
    {
      "k": "table",
      "caption": "Ściana o grubości 20 cm, utwierdzona u podstawy, z siłą 100 kN przyłożoną poziomo u góry. Przemieszczenie górnej krawędzi.",
      "head": [
        "Ściana, długość × wysokość [m]",
        "Wysokość / długość",
        "Element prętowy [mm]",
        "Powłoka [mm]",
        "Ile razy sztywniejszy element prętowy"
      ],
      "rows": [
        [
          "4 × 3",
          "0.75",
          "0.0281",
          "0.0627",
          "2,23 razy"
        ],
        [
          "3 × 3",
          "1.00",
          "0.0667",
          "0.1129",
          "1,69 razy"
        ],
        [
          "2 × 3",
          "1.50",
          "0.2250",
          "0.2943",
          "1,31 razy"
        ],
        [
          "3 × 6",
          "2.00",
          "0.533",
          "0.625",
          "1,17 razy"
        ],
        [
          "3 × 9",
          "3.00",
          "1.800",
          "1.937",
          "1,08 razy"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Ściana o długości 4 m i wysokości 3 m, na jedną kondygnację, wychodzi 2,2 razy sztywniejsza, gdy modeluje się ją elementem prętowym. Ściana o długości 3 m i wysokości 9 m, na trzy kondygnacje, jest sztywniejsza tylko o 8%. Różnica ma największe znaczenie dla ścian krępych."
    },
    {
      "k": "p",
      "t": "A to zmienia podział siły poprzecznej. Weźmy dwie ściany w jednej linii, jedną o długości 4 m, drugą 2 m, obie o wysokości 3 m i połączone płytą. Przy elementach prętowych krótka ściana przejmuje 11,1% siły poprzecznej. Przy powłokach przejmuje 17,6%, czyli o 58% więcej, niż przewiduje model prętowy. Dodatkowe obciążenie, które model prętowy przypisuje długiej ścianie, jest odbierane krótkiej, która zostaje zwymiarowana na mniejszą siłę poprzeczną, niż faktycznie będzie przenosić."
    },
    {
      "k": "h",
      "t": "Pytania, na które model prętowy nie odpowie"
    },
    {
      "k": "p",
      "t": "Dotąd były to przypadki, w których elementy prętowe dają złą liczbę. W innych nie mogą dać żadnej liczby, bo pytanie nie ma miejsca w modelu."
    },
    {
      "k": "ul",
      "items": [
        "Strop płytowo-słupowy. To, jak moment dzieli się między pasmo słupowe a pasmo środkowe i ile go koncentruje się nad każdym słupem, jest informacją dwuwymiarową. Ruszt belkowy może to przybliżyć, ale tej informacji nie ma w modelu.",
        "Ściana z otworami. Element prętowy ma jeden przekrój w każdym punkcie osi, więc okno w środku ściany nie ma gdzie się zmieścić.",
        "Węzeł. W modelu prętowym węzeł belka-słup jest punktem, więc szczytowy moment pojawia się w osi. W rzeczywistości węzeł jest tak duży jak słup, a przekrój, który się wymiaruje, leży na licu słupa.",
        "Siła skupiona w pobliżu podpory. W tym obszarze przekroje płaskie nie pozostają płaskie, z tego samego powodu co w belce-ścianie."
      ]
    },
    {
      "k": "h",
      "t": "Gdzie muszą się zgadzać"
    },
    {
      "k": "p",
      "t": "Druga połowa argumentu jest równie ważna. Dla smukłej belki z pierwszego wiersza, przy L/h = 20, elementy prętowe i powłoki różnią się o 0,5%. To nie zero, bo ścinanie występuje zawsze, ale wartość pomijalna. I tak powinno być: jeśli dwa modele nie zgadzają się dla smukłego pręta, najpierw sprawdź model elementów skończonych, a zwłaszcza siatkę."
    },
    {
      "k": "note",
      "t": "Blokada ścinania (shear locking) to klasyczny przykład elementu, który zawodzi. Naiwnie sformułowany czworokątny element płyty grubej staje się znacznie sztywniejszy, niż powinien, gdy płyta jest cienka, i płyta zachowuje się tak, jakby była grubsza. Element MITC4 w Stabileo istnieje po to, żeby temu zapobiec: interpoluje odkształcenia postaciowe w inny sposób, więc element się nie blokuje."
    },
    {
      "k": "link",
      "slug": "torsion-bredt-saint-venant",
      "t": "Wybór teorii według grubości i koszt złego wyboru to to samo pytanie, które stawia skręcanie:"
    },
    {
      "k": "h",
      "t": "Oba modele w jednym programie"
    },
    {
      "k": "p",
      "t": "Elementy prętowe i powłoki w jednym programie to nic nowego. SAP2000, ETABS, Robot i midas łączą oba w jednym modelu i jest to standard oprogramowania profesjonalnego. Nie są jednak zbudowane po to, by wyjaśniać, co obliczają. Na drugim biegunie narzędzia dydaktyczne, takie jak Ftool i MASTAN2, bardzo dobrze uczą analizy prętowej, ale nie sięgają elementów skończonych."
    },
    {
      "k": "p",
      "t": "Stabileo ma oba tryby w jednym programie. Tryb Basic oblicza elementami prętowymi i przeprowadza przez metodę przemieszczeń w dziewięciu krokach: numeracja stopni swobody, macierze lokalne, transformacja, agregacja, wektor obciążeń, warunki brzegowe, rozwiązanie, reakcje i siły wewnętrzne. Tryb PRO oblicza metodą elementów skończonych, stosując powłoki MITC4 i płyty DKT obok elementów prętowych. Wśród przejrzanych narzędzi nie znaleźliśmy innego programu, który pozwala nauczyć się, jak działa analiza, a następnie zastosować ją do pełniejszego modelu bez zmiany narzędzia."
    },
    {
      "k": "img",
      "base": "blog/deep-beam-shell",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo PRO, obszar Analiza, z belką o rozpiętości 6 m i wysokości 2 m zamodelowaną jako ściana z elementów powłokowych i obliczoną. Panel wyników wymienia 225 przemieszczeń i 192 naprężenia w powłokach; w sekcji Kontrole wyników szacuje błąd dyskretyzacji na około 11% w normie energetycznej i prosi o zagęszczenie siatki lub wykonanie sprawdzenia zbieżności przed użyciem wyników.",
      "caption": "Model powłokowy poniżej, obliczony: aplikacja szacuje własny błąd siatki i informuje, kiedy siatka jest zbyt rzadka, by na niej polegać."
    },
    {
      "k": "embed",
      "query": "example=deep-beam-bar",
      "label": "Belka L/h = 3 w trybie Basic: rozpiętość 6 m, przekrój 20×200 cm i 10 kN/m, zamodelowana jako dwa elementy prętowe. Najedź kursorem na środek belki, a pojawi się „uz: -0.042 mm”, zgodnie ze wzorem Eulera-Bernoulliego."
    },
    {
      "k": "embed",
      "query": "example=deep-beam-shell",
      "mode": "pro",
      "label": "Ta sama belka w trybie PRO, zamodelowana jako powłoka ze 192 elementami MITC4 o boku 25 cm. W Analiza → Przemieszczenia węzeł 113 (środek rozpiętości, w połowie wysokości) pokazuje „-5.19e-5” m, czyli 0,0519 mm. Tabela powyżej korzysta z gęstszej siatki i daje 0,0521 mm."
    },
    {
      "k": "link",
      "slug": "conceptual-side-advanced-tools",
      "t": "Co darmowe narzędzia wyjaśniają, a czego nie, narzędzie po narzędziu:"
    },
    {
      "k": "h",
      "t": "W skrócie"
    },
    {
      "k": "ol",
      "items": [
        "Dla pręta pryzmatycznego metoda przemieszczeń jest dokładnym przypadkiem szczególnym metody elementów skończonych. Wybierasz model.",
        "Prosty pręt nie potrzebuje siatki. Jeśli jego podział zmienia wynik, coś innego jest nie tak.",
        "Poniżej L/h ≈ 5 model prętowy zaniża ugięcie o ponad 8%, a poniżej 3 o ponad 19%. Zawsze czyni belkę sztywniejszą.",
        "W konstrukcji niewyznaczalnej ten błąd zmienia rozdział obciążeń. Sprawdzaj ściany krępe przed belkami.",
        "Stropy płytowo-słupowe, ściany z otworami i obciążenia w pobliżu podpór stawiają pytania, na które model prętowy nie odpowie.",
        "Tam, gdzie pręt jest smukły, oba modele muszą się zgadzać. Jeśli się nie zgadzają, sprawdź siatkę."
      ]
    },
    {
      "k": "note",
      "t": "Jak obliczono liczby: wszystkie pochodzą z silnika Stabileo, tego samego, którego używa aplikacja. Elementy prętowe: Euler-Bernoulli, z podporami na osi. Powłoki: MITC4 w płaszczyźnie belki, z 24 elementami na wysokości (przy 16 zmienia się czwarta cyfra), obciążeniem na górnej krawędzi i podporami rozłożonymi na całą wysokość przekrojów końcowych. Ściany: to samo sformułowanie, z podstawą utwierdzoną na całej długości i obciążeniem poziomym rozłożonym wzdłuż górnej krawędzi. Składnik od ścinania i rozwiązanie płaskiego zagadnienia teorii sprężystości to wzory zamknięte, które można sprawdzić ręcznie."
    }
  ]
};

export default body;
