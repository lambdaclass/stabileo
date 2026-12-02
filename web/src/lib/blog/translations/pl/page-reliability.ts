import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Na ile Stabileo jest niezawodne? Jak sprawdzane są jego wyniki",
  "description": "Weryfikacja Stabileo: siedem innych programów MES, opublikowane przykłady, granice błędu z dowodem w Lean, jawne komunikaty. I czego nie obiecuje żaden test.",
  "eyebrow": "Niezawodność",
  "lead": "Wyniki Stabileo są sprawdzane na pięć niezależnych sposobów, w tym przez porównanie z siedmioma innymi programami metody elementów skończonych i oszacowania błędu, których podstawowa matematyka jest udowodniona w Lean. Usterki, które mogły wpłynąć na wyniki już używane, są publikowane jako komunikaty bezpieczeństwa (niektóre ustalenia są wciąż oceniane, publicznie), a poniższa lista mówi, które są poprawione i w której wersji. Jak każdy program do analizy, nie sprawdza twojego modelu: obciążenia, podpory i idealizacja to decyzje inżyniera.",
  "blocks": [
    {
      "k": "h",
      "t": "Pięć sposobów szukania błędów"
    },
    {
      "k": "ul",
      "items": [
        "Porównanie z innymi programami: te same modele, stałe oraz losowe generowane co noc, są rozwiązywane w OpenSees, Code_Aster, Frame3DD, PyNite, MYSTRAN, Kratos i CalculiX, a każda różnica jest badana.",
        "Opublikowane odniesienia: przypadki, których wyniki opublikowali ich autorzy, oraz sprawdzenia normowe porównywane z opublikowanymi przykładami obliczeniowymi (INTI-CIRSOC, AISC i inne).",
        "Niezmienniki fizyczne: obrót, odbicie lustrzane lub przenumerowanie modelu albo zmiana jego jednostek muszą zmienić odpowiedź dokładnie tak, jak mówi fizyka.",
        "Wyprowadzenia: macierze elementu prętowego są wyprowadzane symbolicznie i porównywane z kodem wyraz po wyrazie.",
        "Fuzzing i testy mutacyjne: miliony wygenerowanych danych wejściowych szukają awarii, a błędy są celowo wprowadzane, aby sprawdzić, czy testy je wychwytują."
      ]
    },
    {
      "k": "h",
      "t": "Wyniki z oszacowaniem błędu"
    },
    {
      "k": "p",
      "t": "Dla wyników, które na to pozwalają, Stabileo oblicza w arytmetyce przedziałowej oszacowanie zawierające dokładną wartość certyfikowanej wielkości; gdy nie jest to możliwe, wynik jest oznaczany jako niecertyfikowany, z podaniem przyczyny. Podstawowa matematyka jest udowodniona w Lean dla analizy liniowej, kombinacji, analizy modalnej i zniszczenia plastycznego. Dla liniowej ramy lub kratownicy niezależna agregacja zweryfikowała równania modelu tylko wtedy, gdy ten wynik wyświetla „Sprawdzone od początku do końca”."
    },
    {
      "k": "link",
      "slug": "end-to-end-certificates",
      "t": "Jak działa sprawdzenie względem modelu:"
    },
    {
      "k": "h",
      "t": "Dlaczego publikujemy komunikaty bezpieczeństwa"
    },
    {
      "k": "p",
      "t": "Ta weryfikacja wykryła rzeczywiste usterki, z których wiele dawało wyniki po stronie niebezpiecznej. Publikujemy te, które mogły wpłynąć na wyniki już używane, wraz z informacją, jak rozpoznać model, którego dotyczą, i co sprawdzić ponownie, ponieważ usterka, której nikt nie zgłasza, pozostaje w już przekazanych obliczeniach."
    },
    {
      "k": "ul",
      "items": [
        "SA-2026-001 do 004 poprawiono w wersji 0.2.0.",
        "SA-2026-005 do 020 poprawiono w wersji 0.3.0.",
        "SA-2026-021 do 024 poprawiono w wersji 0.4.0.",
        "SA-2026-025 do 047 opublikowano z wersją 0.5.0 i w niej poprawiono (SA-2026-040 jest zabezpieczony: sprawdzenie jest oznaczone jako niekompletne), z wyjątkiem SA-2026-044: zniszczenie plastyczne 2D pozostaje odrzucane do zamknięcia #758.",
        "Aplikacja jednorazowo informuje, gdy wyniki mogły się zmienić, a projekty zapisane przed zmianą, która ich dotyczy, przy otwarciu proszą o ponowne sprawdzenie."
      ]
    },
    {
      "k": "link",
      "slug": "safety-advisories",
      "t": "Pełna lista komunikatów:"
    },
    {
      "k": "h",
      "t": "Czego nie gwarantuje żadne sprawdzenie"
    },
    {
      "k": "ul",
      "items": [
        "Oszacowanie błędu ogranicza błąd numeryczny; nie dowodzi, że model jest poprawny, i nie ogranicza błędu dyskretyzacji siatki.",
        "Nie było jeszcze niezależnego przeglądu przez uprawnionego projektanta konstrukcji, a wyniki dla stali wg CIRSOC 301 są wciąż oznaczone jako eksperymentalne.",
        "Analiza nieliniowa materiałowo jest siecznym modelem całego pręta.",
        "Wymiarowanie normowe w PRO (zbrojenie, rysunki konstrukcyjne i połączenia) jest wciąż rozwijane i domyślnie wyłączone.",
        "Otwarte problemy bezpieczeństwa są publiczne na GitHubie, a poziom weryfikacji każdej analizy, elementu i normy jest podany w macierzy dojrzałości."
      ]
    },
    {
      "k": "p",
      "t": "W skrócie: Stabileo nadaje się do analiz, które można zweryfikować krzyżowo, do nauczania i do prac projektowych, w których inżynier przegląda miarodajne wyniki, jak przy każdym programie. Jeśli twój proces wymaga niezależnie przejrzanego lub certyfikowanego oprogramowania komercyjnego, Stabileo jeszcze tego nie spełnia i mówimy o tym otwarcie."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Każde sprawdzenie szczegółowo, wraz z jego ograniczeniami:"
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/testing/docs/MATURITY.md",
      "label": "Macierz dojrzałości",
      "t": "Poziom weryfikacji każdej części:"
    }
  ],
  "faqTitle": "Najczęściej zadawane pytania",
  "faq": [
    {
      "q": "Czy Stabileo jest niezawodne w rzeczywistej pracy projektowej?",
      "a": "Jego wyniki są sprawdzane na pięć niezależnych sposobów, w tym przez porównanie z siedmioma innymi programami metody elementów skończonych i oszacowania błędu udowodnione w Lean, a usterki, które mogły wpłynąć na wyniki już używane, są publikowane; te wciąż oceniane są publiczne na GitHubie. Nie przeszło jeszcze niezależnego przeglądu przez uprawnionego projektanta, a wymiarowanie normowe jest wciąż rozwijane, więc jak przy każdym programie inżynier przegląda model i miarodajne wyniki."
    },
    {
      "q": "Dlaczego Stabileo publikuje komunikaty bezpieczeństwa?",
      "a": "Ponieważ jego weryfikacja wykryła rzeczywiste usterki, z których wiele dawało wyniki po stronie niebezpiecznej, a usterka, której nikt nie zgłasza, pozostaje w już przekazanych obliczeniach. Każdy komunikat mówi, jak rozpoznać model, którego dotyczy, i co sprawdzić ponownie."
    },
    {
      "q": "Czy opublikowane komunikaty są poprawione?",
      "a": "Wszystkie z wyjątkiem dwóch. SA-2026-001 do 004 poprawiono w wersji 0.2.0, SA-2026-005 do 020 w 0.3.0, SA-2026-021 do 024 w 0.4.0, a SA-2026-025 do 047 w 0.5.0, z wyjątkiem SA-2026-040 i SA-2026-044. SA-2026-040 jest zabezpieczony: sprawdzenie jest oznaczone jako niekompletne. SA-2026-044 nie jest poprawiony: zniszczenie plastyczne 2D pozostaje odrzucane do zamknięcia #758."
    }
  ]
};

export default body;
