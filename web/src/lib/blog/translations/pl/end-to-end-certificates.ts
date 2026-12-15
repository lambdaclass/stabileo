import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Certyfikaty od początku do końca: sprawdzanie wyniku względem modelu",
  "excerpt": "Certyfikat, który dowodzi, że błędnie zagregowany układ został poprawnie rozwiązany, niewiele jest wart. Jak Stabileo samodzielnie odbudowuje każdy model prętowy i certyfikuje wynik względem modelu, co to wykryło i czego nie obejmuje.",
  "blocks": [
    {
      "k": "p",
      "t": "Od kilku tygodni każda liniowa analiza statyczna w Stabileo przechodzi przez certyfikat, który, gdy uda się go uzyskać, daje sprawdzone maszynowo oszacowanie błędu, z jakim rozwiązano układ równań K·u = f. Ale silnik sam agreguje ten układ. Gdyby agregacja zawierała błąd, zły znak w transformacji, brakujący wyraz Timoshenki, błędną siłę przywęzłową, certyfikat z pełnym rygorem dowiódłby, że błędny układ został poprawnie rozwiązany."
    },
    {
      "k": "p",
      "t": "Certyfikaty od początku do końca zamykają tę lukę dla ram i kratownic, w 2D i 3D: wynik jest sprawdzany względem modelu w takiej postaci, w jakiej został zapisany, a nie względem macierzy zagregowanych przez silnik."
    },
    {
      "k": "h",
      "t": "Druga, niezależna agregacja"
    },
    {
      "k": "p",
      "t": "Osobno napisany moduł sprawdzający odbudowuje sztywność i obciążenia na podstawie danych modelu, nie wywołując żadnej z funkcji elementów ani agregacji silnika. Używa własnych wzorów i własnej numeracji stopni swobody:"
    },
    {
      "k": "ul",
      "items": [
        "zginanie każdego pręta z odwróconej podatności wspornika, a drugi koniec z równowagi, z odkształceniami postaciowymi Timoshenki;",
        "przeguby przez kondensację statyczną, po jednym zwolnionym obrocie naraz;",
        "obciążenia prętów jako pracę na dokładnych liniach ugięcia nieobciążonego pręta, z całkami w postaci zamkniętej;",
        "osie lokalne, podpory ukośne, sprężyny, sztywne łączniki, przepony i więzy wielopunktowe, wyprowadzone z konwencji modelu."
      ]
    },
    {
      "k": "p",
      "t": "Wszystko jest obliczane w arytmetyce przedziałowej, łącznie z sinusami i cosinusami, ze ścisłymi oszacowaniami: każda dana wejściowa modelu wchodzi jako liczba dziesiętna w takiej postaci, w jakiej ją wpisano, zamknięta w przedziale. Gdy decyzja zależy od progu, którego przedział nie może rozstrzygnąć, moduł sprawdzający odmawia, zamiast zgadywać."
    },
    {
      "k": "h",
      "t": "Co stwierdza certyfikat"
    },
    {
      "k": "p",
      "t": "Przy tej dokładnej sztywności moduł sprawdzający dowodzi, że model ma jednoznaczne rozwiązanie, i ogranicza odległość między przemieszczeniami zwróconymi przez silnik a tym rozwiązaniem dla każdego stopnia swobody, który model wyznacza. Macierze silnika nie odgrywają w tym stwierdzeniu żadnej roli. Porównuje się je osobno: muszą zgadzać się z odbudowanymi z dokładnością do jednej części na 10¹⁰, a przemieszczenia muszą spełniać podpory i więzy modelu z dokładnością do jednej części na 10⁹. Jeśli tak nie jest, wynik jest zgłaszany jako niesprawdzony od początku do końca, z podaniem przyczyny."
    },
    {
      "k": "p",
      "t": "Twierdzenie, na którym opiera się oszacowanie, jest udowodnione w Lean. W aplikacji panel wyników pokazuje wiersz „Sprawdzone od początku do końca” z oszacowaniem błędu przemieszczeń albo przyczynę, dla której nie udało się sprawdzić wyniku."
    },
    {
      "k": "img",
      "base": "blog/certificate",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo Basic z rozwiązanym przykładem ramy portalowej. W sekcji Kontrole wyników panelu wyników, pod certyfikatem, widnieje wiersz „Sprawdzone od początku do końca: niezależna ponowna agregacja modelu jest zgodna; błąd przemieszczeń ≤ 3.68e-15”.",
      "caption": "Wiersz w panelu wyników, na przykładzie ramy portalowej."
    },
    {
      "k": "h",
      "t": "Co wykrył"
    },
    {
      "k": "table",
      "caption": "Modele sprawdzane od początku do końca w ciągłej integracji: we wszystkich agregacja silnika zgadza się z odbudowaną.",
      "head": [
        "Zbiór",
        "Modele",
        "Certyfikowane"
      ],
      "rows": [
        [
          "Modele testowe 2D",
          "82",
          "82"
        ],
        [
          "Modele testowe 3D",
          "32",
          "32"
        ],
        [
          "Losowe ramy 2D",
          "200",
          "200"
        ],
        [
          "Losowe ramy 3D",
          "150",
          "150"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Wszystkie modele testowe i setki losowo wygenerowanych ram są zgodne i certyfikowane, a błędy agregacji celowo wprowadzone do silnika powodują, że sprawdzenie nie przechodzi. Moduł wykrył też rzeczywiste problemy:"
    },
    {
      "k": "ul",
      "items": [
        "przepona 3D w płaszczyźnie XZ wiązała węzły z obrotem o złym znaku;",
        "w 2D moment w węźle, w którym wszystkie pręty są połączone przegubowo, był przejmowany przez sztuczną sprężynę, a certyfikat zagregowanego układu go przepuszczał, choć model nie ma rozwiązania;",
        "sztywny łącznik wychodzący z takiego węzła ukrywał rzeczywisty mechanizm."
      ]
    },
    {
      "k": "p",
      "t": "Pierwsze dwa problemy są poprawione: przepona podąża za obrotem ciała sztywnego, a taki moment jest odrzucany przed obliczeniem. A gdy silnik zmienił znaczenie przepony tak, że cały strop obraca się jako jedna bryła, moduł sprawdzający nie przepuścił niczego fałszywego: pozostał uczciwy, z bezużytecznymi oszacowaniami, dopóki nie zaktualizowano jego konwencji. Właśnie do tego służy niezależne sprawdzenie."
    },
    {
      "k": "h",
      "t": "Czego nie obejmuje"
    },
    {
      "k": "ul",
      "items": [
        "Powłoki, bryły, łączniki, belki zakrzywione i skręcanie nieswobodne nie są jeszcze odbudowywane: są zgłaszane jako poza zakresem, nigdy jako sprawdzone.",
        "Wzory modułu sprawdzającego kodują mechanikę modelu. Są napisane niezależnie od silnika i z nim porównywane, ale nie są udowodnione.",
        "Nie udowodniono równoważności tego modułu sprawdzającego w Ruście, działającego od początku do końca, z udowodnionym algorytmem w Lean.",
        "Certyfikat mówi, że wynik należy do modelu. Nie mówi, że model dobrze odwzorowuje konstrukcję: to pozostaje pracą inżyniera."
      ]
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Inne sposoby, w jakie szukamy błędów, i ich ograniczenia:"
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/testing/docs/CERTIFY.md",
      "label": "CERTIFY.md, „Certyfikaty od początku do końca”",
      "t": "Pełny opis techniczny ze wzorami i testami:"
    }
  ]
};

export default body;
