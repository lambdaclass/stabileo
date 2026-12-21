import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Stabileo na świecie: języki, kształtowniki i normy",
  "metaTitle": "Języki, kształtowniki stalowe i normy projektowe Stabileo, kraj po kraju",
  "description": "Ile języków, kształtowników, materiałów i norm obciążeń, sejsmiki, betonu, stali, drewna i mostów ma Stabileo, co jest w drodze, a co w planach.",
  "eyebrow": "Zasięg",
  "lead": "Każdy kraj ma własny język, własne kształtowniki stalowe i własne normy. Ten panel liczy, co Stabileo już udostępnia, co jest w drodze, a co jest zaplanowane. To, co dostępne, liczy się z kodu samego programu przy każdej publikacji witryny, więc panel aktualizuje się sam.",
  "blocks": [
    {
      "k": "coverage",
      "labels": {
        "groups": {
          "language": "Język",
          "catalogues": "Katalogi",
          "loads": "Obciążenia",
          "design": "Projektowanie"
        },
        "areas": {
          "languages": "Języki",
          "sections": "Kształtowniki stalowe",
          "materials": "Materiały",
          "loads": "Obciążenia i kombinacje",
          "wind": "Wiatr",
          "seismic": "Sejsmika",
          "concrete": "Żelbet",
          "steel": "Stal",
          "masonry": "Konstrukcje murowe",
          "timber": "Drewno",
          "bridges": "Mosty"
        },
        "units": {
          "languages": {
            "one": "{n} język",
            "few": "{n} języki",
            "many": "{n} języków",
            "other": "{n} języka"
          },
          "sections": {
            "one": "{n} kształtownik",
            "few": "{n} kształtowniki",
            "many": "{n} kształtowników",
            "other": "{n} kształtownika"
          },
          "materials": {
            "one": "{n} gatunek",
            "few": "{n} gatunki",
            "many": "{n} gatunków",
            "other": "{n} gatunku"
          },
          "loads": {
            "one": "{n} norma",
            "few": "{n} normy",
            "many": "{n} norm",
            "other": "{n} normy"
          },
          "wind": {
            "one": "{n} norma",
            "few": "{n} normy",
            "many": "{n} norm",
            "other": "{n} normy"
          },
          "seismic": {
            "one": "{n} norma",
            "few": "{n} normy",
            "many": "{n} norm",
            "other": "{n} normy"
          },
          "concrete": {
            "one": "{n} norma",
            "few": "{n} normy",
            "many": "{n} norm",
            "other": "{n} normy"
          },
          "steel": {
            "one": "{n} norma",
            "few": "{n} normy",
            "many": "{n} norm",
            "other": "{n} normy"
          },
          "masonry": {
            "one": "{n} norma",
            "few": "{n} normy",
            "many": "{n} norm",
            "other": "{n} normy"
          },
          "timber": {
            "one": "{n} norma",
            "few": "{n} normy",
            "many": "{n} norm",
            "other": "{n} normy"
          },
          "bridges": {
            "one": "{n} norma",
            "few": "{n} normy",
            "many": "{n} norm",
            "other": "{n} normy"
          }
        },
        "available": "Dostępne",
        "review": "W drodze",
        "planned": "Zaplanowane",
        "none": "Jeszcze bez pokrycia",
        "map": "Zobacz na mapie",
        "mapNote": "Każdy kraj przyjmuje najlepszy stan tego, co ma. Język koloruje kraje, w których jest urzędowy. Normy EN stosuje się z wartościami zalecanymi; z załączników krajowych na razie jest tylko brytyjski.",
        "verifiedShare": "W pełni zweryfikowane: {n}",
        "states": {
          "verified": "Zweryfikowana",
          "partial": "Walidacja w toku",
          "incomplete": "Częściowe pokrycie",
          "outdated": "Wcześniejsze wydanie"
        }
      }
    },
    {
      "k": "h",
      "t": "Jak liczymy"
    },
    {
      "k": "ul",
      "items": [
        "Dostępne: to, co już jest na stabileo.com. Liczy się to z katalogów i list norm programu przy każdej publikacji witryny.",
        "W drodze: to, co jest gotowe i przechodzi przegląd przed publikacją.",
        "Zaplanowane: to, co jest opisane w planie rozwoju, ze wskazaną normą, i nie ma jeszcze wersji w przeglądzie.",
        "Kształtowniki liczy się pojedynczo, według kraju lub regionu normy, która je definiuje. Materiały to gatunki stali, aluminium, betonu i drewna, które wnosi każdy region.",
        "Zweryfikowana oznacza, że normę porównano z jej oficjalnym tekstem i z opublikowanymi przykładami obliczeń; \"walidacja w toku\" oznacza, że jest wdrożona i przetestowana, ale to porównanie jeszcze się nie zakończyło. W przypadku kształtowników i materiałów pełna weryfikacja obejmuje te, które odtwarzają swoje źródło: każdy kształtownik, odbudowany z wymiarów, zgadza się z polem przekroju i momentami bezwładności z tablicy, a każdy gatunek odczytano w jego normie."
      ]
    },
    {
      "k": "h",
      "t": "Co znaczy, że norma jest dostępna"
    },
    {
      "k": "p",
      "t": "Że Stabileo ją stosuje: sprawdza według jej punktów i przywołuje każdy z nich w wynikach. Dostępna norma może być nadal oznaczona jako eksperymentalna, dopóki nie zakończy się jej weryfikacja, jak dziś CIRSOC 301. Każdy dostępny język jest przetłumaczony w całości: program, witryna, blog i informacje o wersjach."
    },
    {
      "k": "note",
      "t": "Brakuje Twojego języka albo normy Twojego kraju? Napisz do nas z programu, przez „Wyślij komentarz”."
    }
  ],
  "faqTitle": "Najczęściej zadawane pytania",
  "faq": [
    {
      "q": "Jak często panel jest aktualizowany?",
      "a": "Przy każdej publikacji witryny. To, co dostępne, liczy się z kodu Stabileo podczas budowania witryny, więc nie zależy od tego, czy ktoś zmieni to ręcznie."
    },
    {
      "q": "Dlaczego zaplanowana norma nie jest jeszcze dostępna?",
      "a": "Bo najpierw trzeba ją sprawdzić z oficjalnym tekstem i z niezależnymi przykładami obliczeniowymi. Dopiero potem jest pisana, testowana i kierowana do przeglądu."
    }
  ]
};

export default body;
