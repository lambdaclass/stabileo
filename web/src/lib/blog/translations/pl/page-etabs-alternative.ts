import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Bezpłatna, otwartoźródłowa alternatywa dla ETABS",
  "description": "Porównaj Stabileo ze swoim procesem pracy w ETABS: bezpłatna analiza w przeglądarce, otwarty kod, dowody weryfikacji, obecne ograniczenia i planowany import.",
  "eyebrow": "Bezpłatna, otwartoźródłowa alternatywa dla ETABS",
  "lead": "Stabileo oferuje bezpłatną, otwartoźródłową analizę konstrukcji w przeglądarce. To, czy pasuje do twojego procesu pracy w ETABS, zależy od potrzebnych analiz i sprawdzeń; nie twierdzimy, że oferuje te same funkcje.",
  "blocks": [
    {
      "k": "h",
      "t": "Co Stabileo obejmuje dziś"
    },
    {
      "k": "p",
      "t": "Macierz możliwości solwera obejmuje liniową analizę statyczną 2D i 3D, ramy i kratownice, kombinacje obciążeń i obwiednie, efekt P-Delta, wyboczenie i analizę modalną. Dokumentuje też rodziny płyt i powłok. Analiza w Basic i PRO jest dostępna; wymiarowanie normowe i asystent AI są w trakcie rozwoju."
    },
    {
      "k": "p",
      "t": "W procesach projektowania budynków odróżniaj możliwości solwera w zakresie płyt i powłok od interfejsu PRO dla stropów, ścian i złożonych modeli. Wymiarowanie normowe w PRO jest wciąż rozwijane; istnienie funkcji solwera nie oznacza, że kompletny proces projektowania budynku jest gotowy."
    },
    {
      "k": "h",
      "t": "Obecne ograniczenia"
    },
    {
      "k": "p",
      "t": "Import modeli SAP2000/ETABS jest planowany, a nie dostępny. Nie należy oczekiwać możliwości otwarcia plików .s2k ani .e2k. Macierz możliwości zawiera pozostałe luki w odporności analiz nieliniowych, przypadkach mieszanych prętowo-powłokowych i walidacji większych modeli. Asystent AI jest w trakcie rozwoju i pojawi się później."
    },
    {
      "k": "h",
      "t": "Jak weryfikowane są wyniki"
    },
    {
      "k": "p",
      "t": "Opublikowane przykłady porównawcze, porównania z niezależnymi implementacjami i testy dostarczają dowodów różnego poziomu. Obsługiwane analizy i sprawdzenia normowe mogą mieć oszacowania sprawdzone maszynowo; nie certyfikuje to każdego wyniku ani modelu inżynierskiego. Macierz dojrzałości podaje dowody i otwarte problemy każdej rodziny."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/BENCHMARKS.md#solver-capability-matrix",
      "label": "Możliwości solwera",
      "t": ""
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/testing/docs/MATURITY.md",
      "label": "Dojrzałość weryfikacji",
      "t": ""
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/roadmap/PRODUCT_ROADMAP.md",
      "label": "Plan rozwoju produktu",
      "t": ""
    }
  ],
  "faqTitle": "Źródła i zakres",
  "faq": [
    {
      "q": "Czy to pełne zastępstwo dla ETABS?",
      "a": "Nie twierdzimy, że funkcje są równoważne jedna do jednej. Przejrzyj udokumentowane możliwości i ograniczenia pod kątem swojego projektu. ETABS jest wymieniony wyłącznie w celu wskazania porównywanego procesu pracy; nie sugeruje się żadnego powiązania ani poparcia."
    }
  ]
};

export default body;
