import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Bezpłatna, otwartoźródłowa alternatywa dla SAP2000 do analizy, w przeglądarce",
  "description": "Stabileo: darmowa analiza konstrukcji open source w przeglądarce. Ramy 2D/3D, powłoki, P-Delta, analiza modalna i spektralna; sprawdzenia w płatnych modułach.",
  "eyebrow": "Alternatywa dla SAP2000",
  "lead": "Stabileo to bezpłatne, otwartoźródłowe (AGPL-3.0) oprogramowanie do analizy konstrukcji, które działa w przeglądarce, bez instalacji, klucza licencyjnego i konta. Solwer jest napisany w Rust i skompilowany do WebAssembly, więc model jest rozwiązywany na twoim własnym komputerze. Tryb Basic pozwala modelować, obciążać, obliczać i odczytywać wyniki dla ram i kratownic 2D i 3D; tryb PRO dodaje płyty i ściany, import DXF i IFC, obciążenia normowe i sprawdzenia prętów. Analiza jest bezpłatna dla wszystkich; moduły wymiarowania są płatne i bezpłatne dla uczelni.",
  "blocks": [
    {
      "k": "h",
      "t": "Kiedy jest dobrą alternatywą"
    },
    {
      "k": "ul",
      "items": [
        "Analiza ram, kratownic i budynków bez płacenia za licencję ani instalowania czegokolwiek, w dowolnym systemie operacyjnym z nowoczesną przeglądarką.",
        "Sprawdzanie wyników z innego programu: Stabileo jest porównywane z siedmioma innymi programami metody elementów skończonych, a każdy wiersz jego kodu można przeczytać.",
        "Nauczanie i nauka: pokazuje metodę przemieszczeń krok po kroku.",
        "Sprawdzanie prętów stalowych i żelbetowych wg AISC 360, EN 1993-1-1, AISI S100, ACI 318, EN 1992-1-1 i argentyńskich norm CIRSOC, w trybie PRO."
      ]
    },
    {
      "k": "h",
      "t": "Kiedy jeszcze nie"
    },
    {
      "k": "ul",
      "items": [
        "Jeśli potrzebujesz zakresu norm projektowych i dziesięcioleci doświadczeń uznanego programu komercyjnego: wymiarowanie normowe w Stabileo jest wciąż rozwijane.",
        "Jeśli twoja firma wymaga oprogramowania niezależnie przejrzanego przez uprawnionego projektanta: taki przegląd jeszcze się nie odbył."
      ]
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
      "q": "Jaka jest najlepsza bezpłatna alternatywa dla SAP2000?",
      "a": "To zależy od tego, do czego używasz SAP2000. Do analizy ram, kratownic i powłok 2D i 3D w przeglądarce, bez instalowania czegokolwiek, Stabileo jest bezpłatne i otwartoźródłowe. Do skryptowych nieliniowych analiz badawczych od dawna otwartoźródłową opcją jest OpenSees."
    },
    {
      "q": "Czy mogę używać Stabileo zamiast płacić za licencję SAP2000 lub ETABS?",
      "a": "Do analizy ram, kratownic i wielu budynków oraz do sprawdzeń prętów wg AISC 360, ACI 318, Eurokodów i CIRSOC, tak. Analiza jest bezpłatna; wyspecjalizowane moduły wymiarowania są płatne i bezpłatne dla uczelni. Pełny zakres norm projektowych i długą historię zastosowań produkcyjnych programy komercyjne wciąż oferują w większym stopniu; wymiarowanie normowe w Stabileo jest wciąż rozwijane."
    },
    {
      "q": "Czy Stabileo jest naprawdę bezpłatne?",
      "a": "Podstawowy program do analizy konstrukcji w przeglądarce jest otwartoźródłowy i darmowy dla wszystkich. Moduły wymiarowania według norm są bezpłatne dla uczelni i dla osób, które pomagają nam je testować. Stabileo AI jest płatne dla wszystkich, również dla uczelni, w ramach subskrypcji Stabileo+. Jeśli używasz własnego klucza dostawcy AI, rozlicza Cię ten dostawca i nie potrzebujesz Stabileo+."
    },
    {
      "q": "Czy działa na Macu lub Linuksie?",
      "a": "Tak. Działa w każdej nowoczesnej przeglądarce, w każdym systemie operacyjnym."
    }
  ]
};

export default body;
