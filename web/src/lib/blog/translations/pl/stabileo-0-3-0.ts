import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Stabileo 0.3.0: szesnaście kolejnych poprawek i wszystkie komunikaty opublikowane",
  "excerpt": "Co się zmieniło od 0.2.0: szesnaście usterek, które mogły dawać błędny wynik, poprawionych i opublikowanych jako komunikaty; certyfikaty sprawdzające wynik względem modelu; i te same liczby przy każdym obliczeniu.",
  "blocks": [
    {
      "k": "p",
      "t": "Wersja 0.3.0 ukazała się 21 października 2026. Od 0.2.0 nadal sprawdzaliśmy solwer na kilka niezależnych sposobów i znaleźliśmy szesnaście kolejnych usterek, które mogły dawać błędny wynik. Są poprawione, a każda ma opublikowany komunikat bezpieczeństwa, który mówi, co było błędne, kogo to dotyczy i co sprawdzić ponownie."
    },
    {
      "k": "img",
      "base": "blog/covers/stabileo-0-3-0",
      "w": 1600,
      "h": 1000,
      "alt": "Przestrzenny łuk przegubowy obliczony w Stabileo, z wykresem sił podłużnych wzdłuż łuku.",
      "caption": "Łuk poza płaszczyzną X–Z, jeden z przypadków poprawionych w 0.3.0."
    },
    {
      "k": "note",
      "t": "stabileo.com publikuje każdą zmianę, gdy tylko zostanie scalona, więc te poprawki działają od 19, 20 lub 21 października. Aplikacja jednorazowo informuje, że wyniki mogły się zmienić, a projekty zapisane przed zmianą, która ich dotyczy, przy otwarciu proszą o ponowne sprawdzenie."
    },
    {
      "k": "h",
      "t": "Uruchom ponownie swoje projekty"
    },
    {
      "k": "p",
      "t": "To przypadki, które mogą najbardziej zmienić wynik wymiarowania. Każdy komunikat zawiera pełny przykład obliczeniowy i informację, co zrobić z wynikami, które już przekazano."
    },
    {
      "k": "img",
      "base": "blog/recheck-notice",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo PRO otwiera ramę żelbetową zapisaną we wrześniu. Okno dialogowe zatytułowane „Wyniki zmieniły się od ostatniego obliczenia tego projektu” wymienia zmiany dotyczące modelu, między innymi poprawki solwera wykryte przez certyfikaty wyników i zgodność odkształceń w CIRSOC 201, i prosi o zaznaczenie „Przeczytałem te zmiany” przed kontynuowaniem z nieaktualnymi wynikami lub ponownym uruchomieniem.",
      "caption": "Otwarcie projektu obliczonego przed poprawką, która go dotyczy: aplikacja wymienia te zmiany i utrzymuje wyniki jako nieaktualne, dopóki projekt nie zostanie ponownie obliczony."
    },
    {
      "k": "table",
      "caption": "Wybrane poprawki z 0.3.0: wartość poprawna i ta, którą dawała poprzednia wersja.",
      "head": [
        "Komunikat",
        "Przypadek",
        "Poprawna",
        "Wcześniej"
      ],
      "rows": [
        [
          "SA-2026-005",
          "Krokiew dachu dwuspadowego: siła podłużna u podstawy (kN)",
          "-56.67",
          "-41.67"
        ],
        [
          "SA-2026-007",
          "Słup o przekroju krzyżowym, 1,5 m: obciążenie krytyczne (kN)",
          "2993",
          "5860"
        ],
        [
          "SA-2026-014",
          "Przenumerowana rama przestrzenna: mnożnik zniszczenia plastycznego",
          "176.47",
          "424.3"
        ],
        [
          "SA-2026-015",
          "Maszt z odciągami: siła w odciągu (kN)",
          "5.18",
          "4.34"
        ],
        [
          "SA-2026-013",
          "Wspornik z powłok zakrzywionych: moment w utwierdzeniu (kN·m/m)",
          "35.0",
          "0"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Pozostałe komunikaty dotyczą spektrum odpowiedzi z CQC, modeli płaskich rozwiązywanych w 3D z momentami węzłowymi, podpór zmienionych ze sprężystych na sztywne, łuków poza płaszczyzną X–Z, krzywych gruntu p-y, t-z i q-z, elementu bryłowo-powłokowego w cienkich płytach oraz, dla osób korzystających bezpośrednio z silnika lub jego API, analizy nieliniowej materiałowo, zakrzywionych elementów MITC9 i obciążeń temperaturą prętów. Modele z przeglądarki z obciążeniami temperaturą prętów rozwiązane przed 2026-10-07 również wymagają ponownego sprawdzenia."
    },
    {
      "k": "h",
      "t": "Ostrzeżenie zamiast cichego błędu"
    },
    {
      "k": "ul",
      "items": [
        "Wynik, na który może wpływać wciąż otwarta usterka, ma ostrzeżenie, które ją wskazuje, w twoim języku. Pozostała jedna: analiza nieliniowa materiałowo jest siecznym modelem całego pręta.",
        "Gdy obciążenie temperaturą nie podaje współczynnika rozszerzalności ani wysokości przekroju, wynik informuje, jaką wartość przyjęto.",
        "To, co nie ma rozwiązania, jest odrzucane: moment w węźle, którego nic nie może obrócić, obciążenie powłokowe na elemencie innego typu, krzywa gruntu bez danych, których wymaga jej źródło."
      ]
    },
    {
      "k": "h",
      "t": "Głębsze sprawdzenia"
    },
    {
      "k": "ul",
      "items": [
        "Certyfikaty od początku do końca dla ram i kratownic: niezależny moduł sprawdzający odbudowuje sztywność i obciążenia na podstawie modelu i certyfikuje przemieszczenia względem modelu, a nie tylko względem macierzy zagregowanych przez silnik. Znalazł już trzy przypadki, w których silnik i model się nie zgadzały.",
        "Powtarzane obliczenia z tą samą kompilacją solwera i środowiskiem wykonania dają wyniki powtarzalne bit w bit. Każdy raport, skoroszyt i plik CSV zapisuje wersję i dane wejściowe.",
        "Wymiarowanie żelbetu wg CIRSOC 201 pochodzi z jednej implementacji w silniku.",
        "Oszacowania błędu siatki dla płyt i powłok, pokazywane jako oszacowania, nigdy jako wyniki certyfikowane."
      ]
    },
    {
      "k": "link",
      "slug": "safety-advisories",
      "t": "Pełna lista komunikatów z informacją, co sprawdzić ponownie w każdym przypadku:"
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/releases/v0.3.0.md",
      "label": "Informacje o wydaniu 0.3.0",
      "t": "Pełne informacje o wydaniu wraz ze znanymi ograniczeniami:"
    }
  ]
};

export default body;
