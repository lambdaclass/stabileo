import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Stabileo AI: od rysunku architektonicznego do modelu konstrukcji",
  "excerpt": "Zapowiedź asystenta AI, który pojawi się na początku 2027 roku: daj mu rysunek architektoniczny w DXF, zaproponuje konstrukcję żelbetową, a ty sprawdzisz ją, zmienisz i policzysz w tym samym programie.",
  "blocks": [
    {
      "k": "p",
      "t": "Modelowanie budynku żelbetowego prawie zawsze zaczyna się tak samo: wczytać rysunek architektoniczny, zdecydować, gdzie stoją słupy, połączyć je belkami, zamknąć stropy, rozmieścić schody i windę, i dopiero wtedy liczyć. To najdłuższy etap z najmniejszą liczbą decyzji inżynierskich i właśnie jego powierzamy Stabileo AI."
    },
    {
      "k": "video",
      "src": "blog/ai-dxf-building",
      "w": 1040,
      "h": 782,
      "alt": "Nagranie ekranu Stabileo PRO: włączenie Stabileo AI, wczytanie rysunku DXF budynku mieszkalnego, AI proponuje konstrukcję żelbetową na rysunku, propozycja zostaje zastosowana, sprawdzona w przekroju według poziomów i policzona, z momentami w płytach w kolorze.",
      "caption": "Cały proces na budynku mieszkalnym z parterem i trzema piętrami. Odpowiedź AI została przygotowana wcześniej; wszystko inne to sama aplikacja."
    },
    {
      "k": "h",
      "t": "Jak to działa"
    },
    {
      "k": "ol",
      "items": [
        "Otwórz Stabileo PRO i włącz Stabileo AI.",
        "Wczytaj rysunek architektoniczny w DXF. Staje się podkładem pod modelem, odczytanym w metrach.",
        "AI odczytuje rysunek i proponuje konstrukcję: siatkę słupów, belki od słupa do słupa, jedną płytę na każde pole, schody i windę.",
        "Sprawdź propozycję na rysunku. Użyj jej bez zmian albo zmień ją zwykłymi narzędziami.",
        "Policz ją. Wyniki pochodzą z tego samego solvera, którego używa reszta Stabileo."
      ]
    },
    {
      "k": "p",
      "t": "Razem z modelem AI wyjaśnia, co zrozumiała. Na nagraniu rysunek nie ma na przykład windy: AI umieszcza ją obok wspólnego korytarza, mówi o tym w odpowiedzi i proponuje ją przenieść, jeśli architekt ma na myśli inne miejsce."
    },
    {
      "k": "table",
      "caption": "Co AI proponuje dla budynku mieszkalnego z nagrania.",
      "head": [
        "Element",
        "Liczba"
      ],
      "rows": [
        [
          "Słupy",
          "40"
        ],
        [
          "Belki",
          "96"
        ],
        [
          "Płyty",
          "142"
        ],
        [
          "Ściany murowane",
          "16"
        ],
        [
          "Schody",
          "3"
        ]
      ]
    },
    {
      "k": "h",
      "t": "AI proponuje, solver decyduje"
    },
    {
      "k": "p",
      "t": "AI tylko buduje model: nie oblicza sił ani nie sprawdza przekrojów. To, co proponuje, zostaje w modelu jako zwykłe słupy, belki i płyty, które można sprawdzić jedna po drugiej, a obliczenia wykonuje ten sam solver co zawsze, porównywany z opublikowanymi rozwiązaniami i tysiącami testów automatycznych. Decyduje i podpisuje nadal inżynier."
    },
    {
      "k": "h",
      "t": "Na jakim etapie"
    },
    {
      "k": "p",
      "t": "Stabileo AI jest w fazie rozwoju i pojawi się na początku 2027 roku jako płatna usługa; obliczenia pozostają bezpłatne. Testujemy ją na prawdziwych rysunkach różnych budynków: mieszkalnych, biurowych, domów i kościoła."
    },
    {
      "k": "p",
      "t": "Na nagraniu odpowiedź AI została przygotowana wcześniej dla tego samego rysunku, bo funkcja nie jest jeszcze udostępniona. Wszystko inne to sama aplikacja: wczytanie DXF, podkład, szkic na rysunku, podział płyt na siatkę i obliczenia."
    },
    {
      "k": "p",
      "t": "Oprócz DXF testujemy budowanie konstrukcji ze zdjęć rzutów i z rozmowy. Jeśli chcesz wypróbować ją przed premierą, napisz do nas."
    },
    {
      "k": "link",
      "slug": "jaie-2026-talk",
      "t": "Idea, która za tym stoi, przedstawiona na Argentyńskiej Konferencji Inżynierii Konstrukcji:"
    },
    {
      "k": "link",
      "slug": "the-determinism-boundary",
      "t": "Dlaczego agent AI nie powinien liczyć – na przykładzie:"
    }
  ]
};

export default body;
