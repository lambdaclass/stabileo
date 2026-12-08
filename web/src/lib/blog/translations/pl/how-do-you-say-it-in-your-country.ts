import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Jak się to mówi w Twoim kraju? Warianty regionalne w Stabileo",
  "excerpt": "Beton to hormigón w Buenos Aires i concreto w Limie. Stabileo pozwala teraz wybrać wariant Twojego kraju obok języka i publikuje stojący za nim słownik, zbudowany z oficjalnych dokumentów każdego kraju.",
  "blocks": [
    {
      "k": "p",
      "t": "Stabileo mówi szesnastoma językami, ale jeden język nie brzmi wszędzie tak samo. Rysunek z Buenos Aires mówi hormigón, platea i columna; rysunek z Limy mówi concreto, losa de cimentación i columna; rysunek z Madrytu mówi hormigón, losa de cimentación i pilar. Inżynier w Londynie pisze storey i centre, inżynier w Chicago story i center. Od tej wersji możesz wybrać wariant swojego kraju, a program nazywa rzeczy tak, jak nazywa się je tam."
    },
    {
      "k": "img",
      "base": "language-variant-settings",
      "w": 1600,
      "h": 942,
      "alt": "Panel ustawień Stabileo: w sekcji Ogólne selektor języka pokazuje Español, a po jego prawej stronie otwarty jest selektor wariantu z siedmioma krajami, każdy ze swoją flagą: Argentyna (domyślny), Urugwaj, Chile, Peru, Kolumbia, Meksyk i Hiszpania.",
      "caption": "Selektor wariantu znajduje się na prawo od języka, w Ustawieniach i na górnym pasku. Pojawia się tylko dla języków, które mają warianty.",
      "cutout": true
    },
    {
      "k": "h",
      "t": "Jak go wybrać"
    },
    {
      "k": "ul",
      "items": [
        "Otwórz Ustawienia, sekcję Ogólne. Na prawo od języka jest drugi selektor z krajami tego języka, każdy ze swoją flagą. Ten sam selektor znajduje się obok języka na górnym pasku.",
        "Hiszpański ma siedem wariantów: Argentynę, która jest domyślna, Urugwaj, Chile, Peru, Kolumbię, Meksyk i Hiszpanię. Angielski ma pięć: Stany Zjednoczone, domyślne, Wielką Brytanię, Kanadę, Indie i Australię. Portugalski ma dwa: Brazylię, domyślną, i Portugalię.",
        "Zmienia się nazewnictwo: hormigón albo concreto, platea albo losa de cimentación, pisownia brytyjska albo amerykańska, ficheiro albo arquivo. Liczby, jednostki, normy projektowe i wyniki pozostają bez zmian.",
        "Wybór jest zapamiętywany dla każdego języka. Jeśli nigdy go nie dokonano, Stabileo zaczyna od kraju, o który prosi przeglądarka, a jeśli tego kraju nie ma na liście, od wariantu domyślnego."
      ]
    },
    {
      "k": "h",
      "t": "Słownik między krajami"
    },
    {
      "k": "glossary",
      "t": "Wybierz język, aby zobaczyć, pojęcie po pojęciu, termin używany w każdym kraju. Wyróżniony termin to ten, który różni się od tego, co mówi większość krajów; pod nim inne używane terminy.",
      "main": "Główne różnice",
      "secondary": "Różnice drugorzędne",
      "concept": "Pojęcie",
      "sources": "Źródła według kraju",
      "words": "policzonych słów",
      "suggest": "Zaproponuj termin ze swojego kraju",
      "codes": "norma",
      "site": "dokument budowy"
    },
    {
      "k": "note",
      "t": "Myślnik oznacza, że zebrane dotąd dokumenty nie używają żadnego z kandydatów. Nie oznacza, że pojęcie nie ma tam nazwy: to miejsca, w których potrzebujemy pomocy."
    },
    {
      "k": "h",
      "t": "Jak go zbudowaliśmy"
    },
    {
      "k": "p",
      "t": "Dla każdego kraju zebraliśmy oficjalne dokumenty w dwóch warstwach: najpierw normy projektowe, których terminy są wymagane na rysunkach i w obliczeniach; potem publiczne specyfikacje, dokumenty przetargowe i cenniki, w których pojawia się codzienne słownictwo budowy, którego normy nie używają. Wyodrębniliśmy tekst i policzyliśmy każdy termin kandydacki dla każdego kraju, w wystąpieniach na 100 000 słów. Termin wygrywa w danym kraju, gdy dominuje w jego oficjalnych źródłach i żadne źródło drugorzędne mu nie przeczy."
    },
    {
      "k": "table",
      "caption": "Dokumenty policzone dotąd",
      "head": [
        "Język",
        "Kraje",
        "Dokumenty",
        "Słowa"
      ],
      "rows": [
        [
          "Hiszpański",
          "7",
          "31",
          "1 869 528"
        ],
        [
          "Angielski",
          "5",
          "8",
          "388 018"
        ],
        [
          "Portugalski",
          "2",
          "8",
          "155 474"
        ],
        [
          "Francuski",
          "3",
          "4",
          "123 225"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Słowa, które zmieniają znaczenie"
    },
    {
      "k": "ul",
      "items": [
        "Zuncho to zbrojenie spiralne w argentyńskim CIRSOC, a w Hiszpanii wieniec ściany murowanej.",
        "Solera to krawężnik w Chile, wieniec w Peru i płyta na gruncie w Hiszpanii.",
        "First floor to kondygnacja na poziomie ulicy w Stanach Zjednoczonych i Kanadzie, a w Wielkiej Brytanii ta nad nią.",
        "W języku francuskim dokumenty z Francji, Senegalu i Burkiny Faso dzielą niemal całe słownictwo techniczne, więc na razie aplikacja zachowuje jeden francuski. Różnice dotyczą kilku słów z budowy, takich jak pustak betonowy czy rynna."
      ]
    },
    {
      "k": "h",
      "t": "Czego brakuje i jak pomóc"
    },
    {
      "k": "p",
      "t": "Niektóre kraje są wciąż słabo pokryte. Urugwaj nie ma swobodnie dostępnej normy projektowej, więc jego terminy pochodzą z dokumentów budowy; Peru opiera się na projektach norm z 2019 roku; Meksykowi wciąż brakuje normy betonowej; a nie ma jeszcze dokumentów z Quebecu ani z portugalskojęzycznej Afryki. Zawody i narzędzia, takie jak murarz, kierownik budowy czy zbrojarz, prawie nie pojawiają się w oficjalnych dokumentach."
    },
    {
      "k": "p",
      "t": "Jeśli w Twoim kraju mówi się inaczej, użyj przycisku pod słownikiem. Każda propozycja jest sprawdzana w co najmniej dwóch niezależnych źródłach, zanim trafi do aplikacji, a słownik jest aktualizowany z każdą wersją."
    },
    {
      "k": "link",
      "slug": "building-codes-worldwide",
      "t": "Jak Stabileo obsługuje normy projektowe każdego kraju:"
    }
  ]
};

export default body;
