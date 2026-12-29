import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Co darmowe oprogramowanie oblicza, a czego nie wyjaśnia",
  "excerpt": "Istnieje darmowe oprogramowanie do obliczeń konstrukcji i jest dobre: modeluje, oblicza, pokazuje wyniki. Nie znaleźliśmy natomiast takiego, które podchodzi do narzędzi zaawansowanych od strony koncepcyjnej.",
  "blocks": [
    {
      "k": "p",
      "t": "Warto zacząć od tego, co istnieje: jest tego dużo i jest dobre. Każdy, kto dziś uczy konstrukcji, ma do dyspozycji znakomite darmowe narzędzia, a kilka z nich wykonuje swoje zadanie lepiej niż my nasze."
    },
    {
      "k": "h",
      "t": "Co faktycznie obejmują darmowe narzędzia"
    },
    {
      "k": "table",
      "caption": "Darmowe narzędzia do analizy konstrukcji i to, co pokazują poza samym wynikiem.",
      "head": [
        "Narzędzie",
        "Darmowe",
        "Co robi bardzo dobrze",
        "Strona koncepcyjna"
      ],
      "rows": [
        [
          "Ftool",
          "Tak",
          "Modelowanie ram płaskich oraz odczyt wykresów i linii wpływu, z płynnością, której mało kto dorównuje",
          "Pokazuje zachowanie, a nie stojące za nim rozumowanie"
        ],
        [
          "MASTAN2",
          "Tak (w MATLAB-ie lub jego środowisku uruchomieniowym)",
          "Liniowa i nieliniowa analiza macierzowa, powiązana z podręcznikiem McGuire’a, Gallaghera i Ziemiana",
          "Teoria jest w książce; program wykonuje analizę"
        ],
        [
          "SkyCiv",
          "Plan darmowy",
          "Obliczenia ręczne krok po kroku: układy oswobodzone, równania równowagi przed podstawieniem wartości, rozdział momentów dla belek niewyznaczalnych",
          "Liczby podstawione do wzorów, w zakresie podstaw statyki"
        ],
        [
          "sectionproperties",
          "Tak, open source",
          "Spaczenie, środek ścinania i stała skręcania Saint-Venanta metodą elementów skończonych",
          "Biblioteka Pythona: zwraca liczby, bez interfejsu i bez wyjaśnień"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Z tej listy SkyCiv jest najbliżej tego, co zwykle nazywamy „pokazywaniem toku obliczeń”, i trzeba to powiedzieć wprost: jego obliczenia ręczne są dobre. Rysuje układ oswobodzony, zapisuje ΣM = 0, zanim podstawi jakąkolwiek liczbę, i rozwiązuje metodą rozdziału momentów, gdy belka jest niewyznaczalna. Każdego, kto twierdzi, że żaden darmowy program nie pokazuje swoich kroków, można wyprowadzić z błędu za pomocą SkyCiv w około minutę."
    },
    {
      "k": "h",
      "t": "Pokazanie kroków nie wystarczy, jeśli program nie mówi, kiedy wzór przestaje obowiązywać"
    },
    {
      "k": "p",
      "t": "Podstawienie liczb do poprawnego wzoru i wyjaśnienie, dlaczego właśnie ten wzór jest właściwy, to dwie różne rzeczy. Pierwsze oszczędza rachunków. Drugie chroni przed błędem, którego rachunki nie wychwycą, bo ten błąd leży o jedną warstwę wyżej."
    },
    {
      "k": "p",
      "t": "Kalkulatory skręcania dostępne w internecie ilustrują to na odwrót: wybierasz typ przekroju (pełny, rura zamknięta, prostokąt), a program stosuje odpowiedni wzór. Żaden z tych, które widzieliśmy, nie mówi, że wybrałeś źle, co dałaby druga teoria ani po której stronie błędu jesteś."
    },
    {
      "k": "quote",
      "t": "Program, który tylko oblicza, nigdy nie ostrzeże, że obliczasz nie to, co trzeba."
    },
    {
      "k": "h",
      "t": "Trzy funkcje bez odpowiednika, który udałoby się nam znaleźć"
    },
    {
      "k": "ul",
      "items": [
        "Analiza kinematyczna z wyjaśnieniem. Szukaliśmy i nie znaleźliśmy darmowego narzędzia, które to robi: pojawiają się materiały wykładowe w PDF. „Oprogramowanie edukacyjne do analizy kinematycznej”, które znaleźliśmy, dotyczy mechanizmów maszyn (układów dźwigniowych i korbowych), a nie klasyfikacji konstrukcji.",
        "Rysunki zbrojenia. Jedyna darmowa opcja, jaką znaleźliśmy, to AutoRebar, a jest to nakładka na AutoCAD, więc korzystanie z darmowej części wymaga drogiej licencji. Poza tym pracuje na twoim rysunku: ty rozmieszczasz pręty, ona tworzy zestawienie. Wszystko inne to siedmiodniowe wersje próbne albo oprogramowanie komercyjne. Nie znaleźliśmy żadnej opcji open source.",
        "Analiza przekroju krok po kroku. Tu istnieje poważna darmowa opcja, sectionproperties, i w spaczeniu metodą elementów skończonych prawdopodobnie nas przewyższa. Jest to jednak biblioteka bez interfejsu: podaje środek ścinania, nie wyjaśniając, dlaczego leży tam, gdzie leży."
      ]
    },
    {
      "k": "p",
      "t": "Spośród przejrzanych narzędzi żadne nie obejmuje dwóch z tych trzech funkcji i nie znaleźliśmy ani jednego, które choćby jedną z nich ujmowałoby od strony koncepcyjnej. To jest luka, którą widzimy, i jest ona węższa i precyzyjniejsza niż „tylko my uczymy”."
    },
    {
      "k": "h",
      "t": "Jeden ekran, na którym widać całą różnicę"
    },
    {
      "k": "p",
      "t": "Poniżej jest belka dwuprzęsłowa na trzech podporach. Wszystkie trzy blokują wyłącznie przemieszczenie pionowe. To przypadek podręcznikowy i zarazem ten, który najczęściej widziałem uznany za poprawny na egzaminie."
    },
    {
      "k": "p",
      "t": "Wzór na stopień statycznej niewyznaczalności daje GH = 3·m + r − 3·n − c = 3×2 + 3 − 3×3 − 0 = 0. Zero oznacza układ statycznie wyznaczalny i każdy program, który zatrzymuje się na wzorze, poda dokładnie to. Ale nic nie utrzymuje belki w poziomie: jest mechanizmem i nie można jej obliczyć."
    },
    {
      "k": "table",
      "caption": "Co analiza kinematyczna zwraca dla tej belki, krok po kroku.",
      "head": [
        "Krok",
        "Co sprawdza",
        "Wynik"
      ],
      "rows": [
        [
          "2 · Statyczna niewyznaczalność",
          "GH = 3·m + r − 3·n − c",
          "0"
        ],
        [
          "3 · Macierz sztywności",
          "Wykryte postacie mechanizmu",
          "1"
        ],
        [
          "3 · Macierz sztywności",
          "Niezablokowane stopnie swobody",
          "6"
        ],
        [
          "4 · Sugestie",
          "Werdykt na ekranie",
          "Nie można obliczyć"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Aplikacja nie ogranicza się do podania zera i umycia rąk. Zaprzecza mu w tym samym kroku 2, który je wyznaczył: „Wzór daje GH = 0 (warunek konieczny statycznej wyznaczalności), ale NIE wystarczający”. Krok 3 agreguje globalną macierz sztywności, tutaj 6×6, i sygnalizuje „Wykryto postacie mechanizmu (1)” mimo GH = 0 ≥ 0. Wskazuje węzeł 3 i jego przemieszczenie poziome, zauważa, że równanie z kroku 2 liczy więzy, nie sprawdzając, gdzie się znajdują, i kończy komunikatem „✗ Mechanizm — nie można obliczyć”."
    },
    {
      "k": "img",
      "base": "blog/hidden-mechanism",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo Basic z belką dwuprzęsłową na trzech podporach przesuwnych w poziomie pod obciążeniem 10 kN/m. Panel analizy kinematycznej pokazuje GH = 3·2 + 3 − 3·3 = 0, a komunikat brzmi „Konstrukcja niestateczna (mechanizm): żadna podpora nie blokuje ruchu poziomego”.",
      "caption": "Ta sama belka w aplikacji: wzór daje zero, a solwer i tak odrzuca ją jako mechanizm."
    },
    {
      "k": "embed",
      "query": "example=hidden-mechanism&kin=1",
      "label": "Belka na trzech podporach pionowych z otwartym panelem analizy kinematycznej. Przejdź przez cztery kroki: drugi daje GH = 0, a trzeci znajduje mechanizm, który to zero ukrywa. Spróbuj zamienić jedną podporę na przegubową nieprzesuwną i uruchom analizę ponownie: stopień wynosi wtedy 1, a mechanizm znika."
    },
    {
      "k": "h",
      "t": "Dlaczego może to zainteresować katedrę"
    },
    {
      "k": "p",
      "t": "Student, który uczy się wzoru na stopień niewyznaczalności i nigdy nie widzi, jak zawodzi warunek wystarczający, wychodzi z niepełną regułą i nie zdaje sobie z tego sprawy. Trudno to pokazać na tablicy, bo przykład, który ją obala, wygląda jak literówka. Tutaj widać to na jednym ekranie, z liczbą i sprzecznością obok siebie."
    },
    {
      "k": "p",
      "t": "Nie trzeba niczego instalować ani licencjonować, a katedra nie musi niczego kupować. Otwiera się w przeglądarce, a model udostępnia się jako link."
    },
    {
      "k": "note",
      "t": "Żeby było jasne: nic z tego nie oznacza, że jesteśmy lepsi. Ftool modeluje szybciej i z mniejszym oporem niż my. Za MASTAN2 stoi podręcznik, którego nie napisaliśmy. Obliczenia ręczne SkyCiv są lepiej przedstawione niż kilka naszych paneli. A sectionproperties rozwiązuje spaczenie metodą elementów skończonych tam, gdzie my stosujemy przybliżenie. Twierdzimy coś węższego i dość konkretnego: spośród przejrzanych darmowych narzędzi żadne nie podchodzi do narzędzi zaawansowanych od strony koncepcyjnej. Jeśli znasz darmowe narzędzie, które wyjaśnia analizę kinematyczną, tworzy zestawienie prętów zbrojeniowych albo przeprowadza analizę przekroju krok po kroku, napisz do nas, a poprawimy ten wpis."
    }
  ]
};

export default body;
