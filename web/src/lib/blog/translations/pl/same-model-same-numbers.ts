import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Ten sam model, te same liczby: determinizm i pochodzenie",
  "excerpt": "Dwa obliczenia tego samego modelu w jednej sesji mogły różnić się na ostatnich cyfrach. Dlaczego tak się działo, jak to poprawiliśmy i jak każdy raport podaje teraz, która wersja i jakie dane go wytworzyły, aby każdy mógł go odtworzyć.",
  "blocks": [
    {
      "k": "p",
      "t": "Podpisany raport z obliczeń musi być odtwarzalny. Jeśli ktoś otworzy projekt ponownie za rok albo sprawdzi go inny inżynier, ten sam model musi dać te same liczby i musi być jasne, która wersja programu je wytworzyła."
    },
    {
      "k": "p",
      "t": "Gdy to zmierzyliśmy, okazało się, że nie zawsze tak jest: dwa obliczenia tego samego modelu w jednej sesji mogły różnić się na ostatnich cyfrach, a niektóre wyniki pojawiały się w innej kolejności. Różnice były drobne, ale liczba, która się zmienia, choć nic się nie zmieniło, to liczba, której nie da się sprawdzić."
    },
    {
      "k": "h",
      "t": "Skąd brała się różnica"
    },
    {
      "k": "p",
      "t": "Silnik przechowuje węzły, pręty, podpory i obciążenia w tablicach mieszających, a każda tablica jest tworzona z losowym ziarnem: ten sam plik wczytany dwa razy jest przechodzony w dwóch różnych kolejnościach. Dodawanie liczb zmiennoprzecinkowych w innej kolejności może zmienić ostatni bit, ponieważ dodawanie w komputerze nie jest łączne. Agregatory 3D już sortowały pręty, ale agregatory 2D, pętle obciążeń i podpór oraz większość pozostałych analiz nie."
    },
    {
      "k": "ul",
      "items": [
        "Każde przejście po tablicy wejściowej odbywa się teraz w ustalonej kolejności, kolejności jej kluczy: 587 miejsc w całym silniku.",
        "Sumy równowagi i wyrazy sprzężone podpór ukośnych też są przechodzone w ustalonej kolejności.",
        "Ostrzeżenia są sortowane według numeru węzła lub pręta, a nie losowo."
      ]
    },
    {
      "k": "table",
      "caption": "Co zmieniło się w silniku i jak to jest sprawdzane.",
      "head": [
        "Co",
        "Liczba"
      ],
      "rows": [
        [
          "Przejścia po tablicach wejściowych ustawione w ustalonej kolejności",
          "587"
        ],
        [
          "Odczyty każdego losowego modelu porównywane bit w bit",
          "6"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Test wczytuje każdy losowy model sześć razy, oblicza go i porównuje wyniki jako tekst, bit w bit, w analizie liniowej, modalnej, wyboczeniowej i P-Delta. Nieuporządkowane przejście, które zmienia wynik, ujawnia się jako różnica między przebiegami."
    },
    {
      "k": "h",
      "t": "Każdy raport mówi, skąd pochodzi"
    },
    {
      "k": "p",
      "t": "Każdy raport z obliczeń, raport PRO, skoroszyt i plik CSV ma teraz blok pochodzenia: wersję i commit aplikacji oraz silnika, odcisk SHA-256 modułu WebAssembly, który wykonał obliczenie, odcisk dokładnego modelu, ustawień i pokazanych wyników oraz stan certyfikatów (obwiednia obciążeń ruchomych zapisuje mniej: swój model i ustawienia). Jeśli projekt zmienił się w trakcie przygotowywania eksportu, nic nie jest eksportowane: raport nigdy nie zawiera liczb jednego stanu pod pochodzeniem innego stanu."
    },
    {
      "k": "p",
      "t": "Dzięki temu blokowi aplikacja może odtworzyć raport: oblicza projekt ponownie i porównuje odciski modelu, ustawień i zapisanego wyniku dla deklarowanego zakresu. Werdykt brzmi „odtworzono” tylko wtedy, gdy wszystkie się zgadzają (inna kompilacja WebAssembly jest zgłaszana obok, a nie liczona jako różnica); gdy któregoś nie udało się ponownie obliczyć, werdykt brzmi „niepełne”, nigdy „odtworzono”. Jest też narzędzie wiersza poleceń, które dwukrotnie oblicza te same dane wejściowe i sprawdza odciski. Dla obwiedni obciążeń ruchomych zgodność odcisków modelu i ustawień weryfikuje tylko dane wejściowe. Nie weryfikuje wartości obwiedni."
    },
    {
      "k": "img",
      "base": "blog/reproduce",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo Basic z oknem dialogowym „Odtwórz na podstawie pochodzenia”: pole do wklejenia bloku pochodzenia raportu lub wczytania zapisanego raportu oraz przyciski „Pobierz dane wejściowe solwera” i „Oblicz ponownie i porównaj”.",
      "caption": "„Sprawdź wyeksportowany raport”: otwarty projekt jest obliczany ponownie, a każdy odcisk jest porównywany z odciskiem z raportu."
    },
    {
      "k": "h",
      "t": "Stare projekty to sygnalizują"
    },
    {
      "k": "p",
      "t": "Każdy zapisany projekt zapisuje wersję wyników, z którą został obliczony. Gdy otwiera się projekt obliczony przed zmianą, która dotyczy używanych w nim funkcji, aplikacja wymienia te zmiany, wyjaśnione w twoim języku, i oznacza wyniki jako nieaktualne, dopóki projekt nie zostanie ponownie obliczony. W razie wątpliwości zmiana jest uznawana za mającą zastosowanie: o jedno powiadomienie za dużo kosztuje minutę, o jedno za mało może ukryć liczbę, która się zmieniła."
    },
    {
      "k": "h",
      "t": "Jedno ograniczenie"
    },
    {
      "k": "p",
      "t": "Aplikacja zawsze porównuje WebAssembly z WebAssembly. Narzędzie natywne odtworzyło odciski z przeglądarki bit w bit na modelu testowym, ale funkcje trygonometryczne pochodzą na każdej platformie z innych bibliotek, więc model, którego agregacja używa ich w sposób zaokrąglany przez obie inaczej, mógłby różnić się na ostatnim bicie między wierszem poleceń a przeglądarką."
    },
    {
      "k": "link",
      "slug": "end-to-end-certificates",
      "t": "Druga połowa zaufania do liczby: sprawdzenie jej względem modelu:"
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/testing/docs/PROVENANCE.md",
      "label": "PROVENANCE.md",
      "t": "Pełny opis techniczny:"
    }
  ]
};

export default body;
