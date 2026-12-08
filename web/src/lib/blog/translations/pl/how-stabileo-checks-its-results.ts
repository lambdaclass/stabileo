import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Jak sprawdzamy wyniki Stabileo i gdzie kończą się te sprawdzenia",
  "excerpt": "Solwer, weryfikacja formalna i AI: jak szukamy błędów w liczbach, które podaje Stabileo, czego dowodzą certyfikaty i czego nie może zagwarantować żadna weryfikacja.",
  "blocks": [
    {
      "k": "p",
      "t": "Program do analizy konstrukcji może podać błędną liczbę bez żadnego widocznego sygnału. W ostatnich tygodniach sprawdziliśmy każdą część Stabileo na kilka niezależnych sposobów, znaleźliśmy dziesiątki rzeczywistych usterek, wiele z nich po stronie niebezpiecznej, i większość z nich poprawiliśmy. Każda jest oceniana i, jeśli mogła wpłynąć na wyniki już wykorzystywane, publikowana jako komunikat z informacją, co robić w międzyczasie; niektóre są jeszcze w trakcie oceny. Ten wpis wyjaśnia, jak szukamy tych usterek, czego dowodzą certyfikaty dołączane do wyników i, równie otwarcie, co leży poza zasięgiem jakiejkolwiek weryfikacji."
    },
    {
      "k": "h",
      "t": "Jeden silnik"
    },
    {
      "k": "p",
      "t": "Solwer jest napisany w Ruście i skompilowany do WebAssembly: działa na komputerze użytkownika, bez instalacji i bez wysyłania modelu na jakikolwiek serwer. To ten sam kod, który działa w ciągłej integracji. W październiku 2026 usunęliśmy równoległe obliczenia w TypeScripcie, które po cichu zastępowały silnik, gdy był niedostępny: aplikacja teraz o tym informuje, zamiast liczyć niezweryfikowaną kopią."
    },
    {
      "k": "h",
      "t": "Pięć sposobów szukania błędów"
    },
    {
      "k": "p",
      "t": "Żaden pojedynczy test nie znajduje wszystkich błędów, dlatego stosujemy kilka, które zawodzą na różne sposoby:"
    },
    {
      "k": "ul",
      "items": [
        "Porównanie z innymi programami. Te same modele, stałe oraz losowe generowane co noc, są rozwiązywane w OpenSees, Code_Aster, Frame3DD, PyNite, MYSTRAN, Kratos i CalculiX. Każdą różnicę badamy, dopóki nie wiemy, czy błąd jest nasz, czy oba programy modelują dany przypadek inaczej.",
        "Opublikowane odniesienia. Zestaw testów akceptacyjnych z przypadkami, których wyniki opublikowali ich autorzy, a nie inny program komercyjny, z tolerancjami wynikającymi z dokładności podanej w źródle. Sprawdzenia normowe porównuje się z opublikowanymi przykładami obliczeniowymi (INTI-CIRSOC, AISC i inne).",
        "Niezmienniki fizyczne. Obrót, odbicie lub przenumerowanie modelu albo zmiana jego jednostek muszą zmienić odpowiedź dokładnie tak, jak mówi fizyka; muszą być spełnione superpozycja, wzajemność i bilans energii. Te testy nie potrzebują żadnej wartości odniesienia.",
        "Wyprowadzenia. Macierze elementów prętowych są wyprowadzane symbolicznie od podstaw i porównywane wyraz po wyrazie z macierzami w kodzie; dla pozostałych elementów istnieją spisane wyprowadzenia, które może przejrzeć inny inżynier.",
        "Fuzzing i testy mutacyjne. Miliony wygenerowanych danych wejściowych wyszukują awarie i wyniki nieskończone, a do kodu celowo wprowadza się błędy, aby sprawdzić, czy testy je wychwytują."
      ]
    },
    {
      "k": "table",
      "caption": "Wybrane liczby z prac weryfikacyjnych, według dokumentów w repozytorium.",
      "head": [
        "Co",
        "Liczba"
      ],
      "rows": [
        [
          "Niezależne programy metody elementów skończonych w porównaniu",
          "7"
        ],
        [
          "Przypadki akceptacyjne z opublikowanymi wynikami",
          "12"
        ],
        [
          "Opublikowane wartości odniesienia w tych przypadkach",
          "105"
        ],
        [
          "Twierdzenia w Lean, których aksjomaty sprawdza ciągła integracja",
          "37"
        ]
      ]
    },
    {
      "k": "note",
      "t": "105 wartości odniesienia to głównie częstotliwości ram budynków (SAC, IASC-ASCE, Bathe i Wilson). Dobrze pokrywają analizę modalną i liniową ram; nie są dowodem dla innych rodzajów analizy."
    },
    {
      "k": "h",
      "t": "Certyfikaty: wynik z oszacowaniem błędu"
    },
    {
      "k": "p",
      "t": "Dla wyników, które to umożliwiają, Stabileo w tle próbuje też uzyskać certyfikat: oszacowanie obliczone w arytmetyce przedziałowej, które zawiera dokładną wartość certyfikowanej wielkości. Gdy się to nie udaje, wynik jest oznaczany jako niecertyfikowany, z podaniem przyczyny. Oszacowanie dotyczy błędu numerycznego, a nie błędu dyskretyzacji siatki ani kroku czasowego. Dla analizy liniowej, kombinacji, analizy modalnej i zniszczenia plastycznego zasadnicza matematyka tego oszacowania jest udowodniona w Lean, asystencie dowodzenia, w którym komputer sprawdza każdy krok; niektóre kroki (więzy, jeden warunek sprawdzenia modalnego) nie są jeszcze sformalizowane. Analizy P-Delta, spektralna, harmoniczna i w dziedzinie czasu też mają certyfikaty, ale ich matematyka nie jest jeszcze sformalizowana w Lean. Ciągła integracja odrzuca każdy niekompletny dowód lub dodany aksjomat, a dla niektórych rodzajów certyfikatu uruchamiany moduł sprawdzający jest właśnie tym kodem Lean, którego dotyczą dowody."
    },
    {
      "k": "img",
      "base": "blog/certificate",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo Basic z rozwiązanym przykładem ramy portalowej. Panel wyników pokazuje przemieszczenia węzłów, a w sekcji Kontrole wyników „Certyfikowane: błąd przemieszczeń ≤ 3.41e-16” z linkiem do pobrania certyfikatu oraz „Sprawdzone od początku do końca: niezależna ponowna agregacja modelu jest zgodna”.",
      "caption": "Rozwiązana rama: oszacowanie błędu przemieszczeń z certyfikatu i sprawdzenie od początku do końca, w sekcji Kontrole wyników."
    },
    {
      "k": "h",
      "t": "Czego certyfikaty nie mówią"
    },
    {
      "k": "ul",
      "items": [
        "Certyfikat ogranicza błąd rozwiązania układu w takiej postaci, w jakiej został zagregowany. Nie dowodzi, że układ odwzorowuje model: agregacja macierzy sztywności i obciążeń jest testowana opisanymi wyżej sposobami, ale nie jest certyfikowana. Gdy brakowało wyboczenia skrętnego (SA-2026-007), certyfikat certyfikował błędny problem. Od wersji 0.3.0 certyfikaty od początku do końca niezależnie agregują układ ponownie dla ram i kratownic i sprawdzają wynik względem samego modelu; powłoki, bryły i łączniki nie są jeszcze objęte.",
        "Lean dowodzi matematyki; nie jest udowodnione, że kod w Ruście implementuje dokładnie ten algorytm, z wyjątkiem modułów sprawdzających, które są kodem Lean.",
        "Certyfikowane sprawdzenia normowe obliczają swoje wzory w arytmetyce przedziałowej, ale same wzory nie są sformalizowane: porównuje się je z opublikowanymi przykładami obliczeniowymi tam, gdzie takie istnieją, a zakres pokrycia każdej normy (które punkty, które przykłady) jest podany w macierzy dojrzałości. Konstrukcje murowe, połączenia, fundamenty i stany graniczne użytkowalności nie są certyfikowane.",
        "Żadna weryfikacja programu nie weryfikuje modelu. Obciążenia, podpory i idealizacja to decyzje inżyniera; przegląd modelu ostrzega przed typowymi błędami, ale nie zastępuje osądu.",
        "Nie było jeszcze niezależnego przeglądu przez uprawnionego projektanta konstrukcji. Wyniki CIRSOC 301 są nadal oznaczone jako eksperymentalne."
      ]
    },
    {
      "k": "h",
      "t": "AI tworzy szkice i przegląda; nie liczy"
    },
    {
      "k": "p",
      "t": "Asystent AI tworzy szkice modeli na podstawie opisu i przegląda istniejące, ale nie oblicza wyników: liczby pochodzą z solwera i modułów sprawdzeń normowych aplikacji. Jego wyjaśnienia są tekstem modelu językowego i mogą być błędne; liczą się wartości w wynikach. Zanim zmiana zostanie zastosowana, asystent pokazuje, co zmodyfikuje, a zmianę można cofnąć jednym krokiem. Funkcje AI wysyłają opis i model na serwer, który odpytuje model językowy; solwer, wyniki i sprawdzenia go nie potrzebują i działają offline."
    },
    {
      "k": "link",
      "slug": "the-determinism-boundary",
      "t": "Dlaczego agent AI nie powinien liczyć, na przykładzie obliczeniowym:"
    },
    {
      "k": "h",
      "t": "Gdy coś zawodzi"
    },
    {
      "k": "p",
      "t": "Usterki, które mogły wpłynąć na wyniki już wykorzystywane, są publikowane jako komunikaty bezpieczeństwa, z opisem, jak rozpoznać model, którego dotyczą, i co robić w międzyczasie; pozostałe usterki bezpieczeństwa są oceniane i dodawane, gdy uzasadniają komunikat. Otwarte komunikaty są zamykane, gdy poprawka działa na stabileo.com."
    },
    {
      "k": "link",
      "slug": "safety-advisories",
      "t": "Opublikowane komunikaty i ich stan:"
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/testing/docs/TRUSTED_BASE.md",
      "label": "Zaufana baza certyfikatów",
      "t": "Co jest udowodnione, co przetestowane, a czemu się ufa, komponent po komponencie:"
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/testing/docs/MATURITY.md",
      "label": "Macierz dojrzałości weryfikacji",
      "t": "Dla każdej analizy, elementu i normy projektowej: osiągnięty poziom weryfikacji i dowody:"
    }
  ]
};

export default body;
