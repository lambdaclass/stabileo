import type { PostBody } from '../../types';
import { nextReleaseAdvisoryBlocks } from '../../next-release-advisories';

const body: PostBody = {
  "title": "Komunikaty bezpieczeństwa: które wyniki się zmieniły i co zrobić",
  "excerpt": "Usterki Stabileo, które mogły dawać błędne wyniki lub wyniki po stronie niebezpiecznej: kogo dotyczą, jak sprawdzić, czy dotyczą danego modelu, co robić w międzyczasie i kiedy zostały poprawione.",
  "blocks": [
    {
      "k": "p",
      "t": "Wyniki Stabileo służą do projektowania rzeczywistych konstrukcji. Gdy znajdujemy usterkę, która mogła dać błędny wynik, a zwłaszcza wynik po stronie niebezpiecznej, publikujemy ją jako komunikat bezpieczeństwa: co było błędne, których modeli dotyczy, jak je rozpoznać, co robić, dopóki poprawka nie zostanie wdrożona, i co sprawdzić ponownie w wynikach, które już wykorzystano."
    },
    {
      "k": "p",
      "t": "Prawie wszystkie te usterki wykrył nasz własny program weryfikacji: porównanie z siedmioma innymi programami metody elementów skończonych, z opublikowanymi przykładami obliczeniowymi, testy niezmienników fizycznych i przegląd wyprowadzenia każdego elementu. Ich publikowanie jest częścią tej pracy: usterka, której się nie zgłosi, pozostaje w obliczeniach, które zostały już przekazane."
    },
    {
      "k": "note",
      "t": "Stan na 12 listopada 2026: komunikaty od SA-2026-001 do 004 poprawiono w wersji 0.2.0, od SA-2026-005 do 020 w wersji 0.3.0, od SA-2026-021 do 024 w wersji 0.4.0, a od SA-2026-025 do 047 w wersji 0.5.0, z dwoma wyjątkami (SA-2026-040 zabezpieczono: sprawdzenie jest oznaczane jako niekompletne), z wyjątkiem SA-2026-044: zniszczenie plastyczne 2D pozostaje odrzucane do zamknięcia #758. SA-2026-048 poprawiono po wersji 0.5.0, a poprawka działa na stabileo.com od 8 listopada 2026. SA-2026-049, SA-2026-050, SA-2026-051, SA-2026-052 i SA-2026-053 poprawiono po wersji 0.5.0, a poprawki działają na stabileo.com od 9 listopada 2026. Publikowanie ich jest częścią tego, jak weryfikujemy wyniki, a nie oznaką, że wciąż są otwarte. Komunikat uznajemy za rozwiązany, gdy poprawka działa na stabileo.com, a nie wtedy, gdy zmiana istnieje. Dopóki komunikat jest otwarty, stosuj podane w nim obejście i przed podpisaniem sprawdź ręcznie wynik, którego dotyczy. SA-2026-054 — Wersja robocza: poprawka nie została jeszcze scalona ani wdrożona. SA-2026-055 — Wersja robocza: poprawka nie została jeszcze scalona ani wdrożona. SA-2026-056 — Wersja robocza: nierozwiązany; żadna poprawka nie została scalona ani wdrożona. SA-2026-057 — Wersja robocza: poprawka nie została jeszcze scalona ani wdrożona. SA-2026-059 — Poprawiono w PR #1921, oczekuje na wydanie. SA-2026-060 — Wersja robocza: lokalna poprawka czeka na przegląd i wydanie. SA-2026-062 — Wersja robocza: lokalna poprawka czeka na przegląd i wydanie."
    },
    {
      "k": "note",
      "t": "SA-2026-058 — Poprawiono w PR #1922, oczekuje na wydanie."
    },
    {
      "k": "note",
      "t": "SA-2026-061 — Poprawiono w PR #1952, oczekuje na wydanie."
    },
    {
      "k": "note",
      "t": "SA-2026-063 — Poprawiono w PR #2009, oczekuje na wydanie."
    },
    {
      "k": "note",
      "t": "SA-2026-064 — Poprawiono w 0.6.1."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-064-steel-cb-combination.md",
      "label": "SA-2026-064",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-065 — Poprawiono w 0.6.1."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-065-snow-roof-step.md",
      "label": "SA-2026-065",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-066 — Poprawiono w 0.6.1."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-066-cirsoc201-transverse-cm.md",
      "label": "SA-2026-066",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-067 — Poprawiono w 0.6.1."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-067-snow-roof-rotation.md",
      "label": "SA-2026-067",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-068 — Poprawiono w 0.6.1."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-068-provided-torsion-stirrups.md",
      "label": "SA-2026-068",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-069 — Poprawiono w 0.6.2."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-069-torsion-secondary-shear.md",
      "label": "SA-2026-069",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-070 — Poprawiono w 0.6.2."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-070-interior-member-couples.md",
      "label": "SA-2026-070",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-071 — Poprawiono w 0.6.2."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-071-incomplete-concurrent-demands.md",
      "label": "SA-2026-071",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-072 — Poprawiono w 0.6.2."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-072-snow-ridge-subdivision.md",
      "label": "SA-2026-072",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-073 — Poprawiono w 0.6.2."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-073-snow-crossing-moment.md",
      "label": "SA-2026-073",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-074 — Poprawiono w 0.6.2."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-074-snow-panel-subdivision.md",
      "label": "SA-2026-074",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-075 — Poprawiono w 0.6.2."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-075-cirsoc201-secondary-stirrup-legs.md",
      "label": "SA-2026-075",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-076 — Poprawiono w 0.6.2."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-076-wind-enclosure.md",
      "label": "SA-2026-076",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-077 — Poprawiono w 0.6.2."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-077-wind-wall-height-transfer.md",
      "label": "SA-2026-077",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-078 — Poprawiono w 0.6.2."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-078-wind-roof-pressure-zones.md",
      "label": "SA-2026-078",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-079 — Poprawiono w 0.6.2."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-079-gravity-shell-coverage.md",
      "label": "SA-2026-079",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-080 — Poprawiono w 0.6.2."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-080-floor-zone-eccentricity.md",
      "label": "SA-2026-080",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-082 — Poprawiono w 0.6.2."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-082-snow-companion-basis.md",
      "label": "SA-2026-082",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-083 — Poprawiono w 0.6.2."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-083-concentrated-live-actions.md",
      "label": "SA-2026-083",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-084 — Poprawiono w 0.6.2."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/results-changes/2026-11-fillet-weld-physical-runs.md",
      "label": "SA-2026-084",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-085 — Poprawiono w 0.6.2."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/results-changes/2026-11-fillet-weld-physical-runs.md",
      "label": "SA-2026-085",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-086 — Poprawiono w #2316, oczekuje na wydanie."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-086-seismic-static-story-forces.md",
      "label": "SA-2026-086",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-087 — Generowanie odrzucane w #2316, oczekuje na wydanie."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-087-seismic-modal-load-generation.md",
      "label": "SA-2026-087",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-088 — Poprawiono w 0.6.2."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/results-changes/2026-11-gravity-core.md#combined-member-diagram-extrema",
      "label": "SA-2026-088",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-089 — Poprawiono w 0.6.2."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-089-roller-z-fixed.md",
      "label": "SA-2026-089",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-090 — Poprawiono w 0.6.2."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/results-changes/2026-11-gravity-core.md#width-mode-level-mass-follows-loaded-carriers",
      "label": "SA-2026-090",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-091 — Zabezpieczono w #2338, oczekuje na wydanie."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-091-rc-torsion-shear-verification.md",
      "label": "SA-2026-091",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-092 — Przypadek łączny odrzucany w #2372, a przekroje poprawione w #2382, oczekuje na wydanie."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-092-section-stress-shear.md",
      "label": "SA-2026-092",
      "t": "Przykład cienkościennej rury lokalizuje włókno w lokalnych osiach pręta (y = 0,0995 m; z = 0). Dotychczasowe obliczenie dawało całkowite naprężenie styczne 4,5697 MPa i naprężenie von Misesa 7,9149 MPa, a sprawdzenie było spełnione dla obu znaków momentu skręcającego. Obliczenie niezależne — gdy składowe naprężeń stycznych się sumują, suma ze znakiem wynosi 6,4625 MPa. Odpowiadające jej naprężenie von Misesa wynosi 11,1934 MPa, co przekracza granicę plastyczności 9 MPa. Gdy składowe się znoszą, naprężenie von Misesa jest bliskie zeru i sprawdzenie jest spełnione tylko w tym włóknie: w diametralnie przeciwległym włóknie składowe dla tego samego znaku momentu się sumują, więc sprawdzenie przekroju musi obejmować to włókno."
    },
    {
      "k": "note",
      "t": "SA-2026-093 — Poprawiono w #2381, oczekuje na wydanie."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-093-plane-moving-load-axial-force.md",
      "label": "SA-2026-093",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-094 — Poprawiono w #2364, oczekuje na wydanie."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-094-plane-free-body-end-moments.md",
      "label": "SA-2026-094",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-095 — Poprawiono w #2364, oczekuje na wydanie."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-095-plane-signed-scoped-self-weight.md",
      "label": "SA-2026-095",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-096 — Poprawiono w 0.6.3."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-096-static-seismic-stories-and-rafters.md",
      "label": "SA-2026-096",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-097 — Poprawiono w 0.6.3."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-097-workbook-inputs-and-plane-springs.md",
      "label": "SA-2026-097",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-098 — Poprawiono w 0.6.3."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-098-rc-drawn-reinforcement-verification.md",
      "label": "SA-2026-098",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-099 — Zabezpieczono w 0.6.3."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-099-gravity-and-roof-step-loads.md",
      "label": "SA-2026-099",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-100 — Najbliższe wydanie (0.6.4)."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-100-result-display-signs.md",
      "label": "SA-2026-100",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-101 — Najbliższe wydanie (0.6.4)."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-101-plate-analysis-conformity.md",
      "label": "SA-2026-101",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-102 — Najbliższe wydanie (0.6.4)."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-102-diagram-extrema-and-span-demands.md",
      "label": "SA-2026-102",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-103 — Najbliższe wydanie (0.6.4)."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-103-rc-torsion-evidence.md",
      "label": "SA-2026-103",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-104 — Najbliższe wydanie (0.6.4)."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-104-member-load-reversal-and-planar-couples.md",
      "label": "SA-2026-104",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-105 — Kolejne wydanie po 0.6.3."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-105-restored-planar-moment-edits.md",
      "label": "SA-2026-105",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-106 — Kolejne wydanie po 0.6.3 (zabezpieczenie)."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-106-complementary-plate-remesh-arc.md",
      "label": "SA-2026-106",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    {
      "k": "note",
      "t": "SA-2026-107 — Kolejne wydanie po 0.6.3 (zabezpieczenie)."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-107-plate-remesh-shell-edits.md",
      "label": "SA-2026-107",
      "t": "Dane wejściowe, których dotyczy, i działania użytkownika."
    },
    ...nextReleaseAdvisoryBlocks("Kolejne wydanie po 0.6.4.", "Dane wejściowe, których dotyczy, i działania użytkownika."),
    {
      "k": "img",
      "base": "blog/recheck-stale",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo PRO z ramą żelbetową zapisaną, zanim zaczęto wersjonować wyniki. Pasek na dole ekranu brzmi: „Wyniki nieaktualne: ten projekt obliczono ostatnio starszą wersją, a dotyczą go zarejestrowane zmiany (19)”, z przyciskami „Co się zmieniło” i „Uruchom ponownie”.",
      "caption": "Jak poprawka trafia do zapisanego projektu: dopóki projekt nie zostanie obliczony ponownie, jego wyniki pozostają oznaczone jako nieaktualne, a zmiany, które go dotyczą, są o jedno kliknięcie dalej."
    },
    {
      "k": "h",
      "t": "Podsumowanie"
    },
    {
      "k": "table",
      "caption": "Opublikowane komunikaty. Ważność: krytyczna, gdy nośność lub siły obliczeniowe mogły być daleko po stronie niebezpiecznej bez żadnego widocznego sygnału.",
      "head": [
        "Komunikat",
        "Czego dotyczy",
        "Ważność",
        "Stan"
      ],
      "rows": [
        [
          "SA-2026-001",
          "Generowane kombinacje i obciążenia (CIRSOC 101, 102, 103) po stronie niebezpiecznej",
          "Wysoka",
          "Poprawiono w 0.2.0"
        ],
        [
          "SA-2026-002",
          "Sprawdzenia betonu (CIRSOC 201, ACI 318) zawyżały nośność",
          "Krytyczna",
          "Poprawiono w 0.2.0"
        ],
        [
          "SA-2026-003",
          "Sprawdzenia stali, kształtowników giętych na zimno i połączeń zawyżały nośność",
          "Krytyczna",
          "Poprawiono w 0.2.0"
        ],
        [
          "SA-2026-004",
          "Analizy, które pomijały część modelu (dynamika, wyboczenie, zniszczenie plastyczne)",
          "Krytyczna",
          "Poprawiono w 0.2.0"
        ],
        [
          "SA-2026-005",
          "Pręty ukośne 2D: siła podłużna bez składowej obciążenia wzdłuż pręta",
          "Wysoka",
          "Poprawiono 2026-10-21"
        ],
        [
          "SA-2026-006",
          "Model płaski obliczany w 3D: odwrócone momenty węzłowe i wymuszone obroty",
          "Wysoka",
          "Poprawiono 2026-10-21"
        ],
        [
          "SA-2026-007",
          "Wyboczenie 3D bez postaci skrętnych i giętno-skrętnych",
          "Wysoka",
          "Poprawiono 2026-10-21"
        ],
        [
          "SA-2026-008",
          "Spektrum odpowiedzi: siła poprzeczna w podstawie łączona regułą SRSS przy wybranej CQC; współczynniki udziału bez masy sprzężonej z podporami",
          "Wysoka",
          "Poprawiono 2026-10-21"
        ],
        [
          "SA-2026-009",
          "Element bryłowo-powłokowy SHB8 o 22% za sztywny przy zginaniu cienkiej płyty (ugięcia o 18% za małe)",
          "Średnia (wyższa w konstrukcjach statycznie niewyznaczalnych)",
          "Poprawiono 2026-10-19"
        ],
        [
          "SA-2026-010",
          "Certyfikat spektralny przepuszczał wyniki nieskończone",
          "Średnia",
          "Poprawiono 2026-10-19"
        ],
        [
          "SA-2026-011",
          "Podpora 3D zmieniona ze sprężystej na utwierdzenie lub przegubową, obliczana jako sprężysta",
          "Wysoka",
          "Poprawiono 2026-10-20"
        ],
        [
          "SA-2026-012",
          "Analiza nieliniowa materiałowo (tylko silnik i WASM): sprężyste siły w prętach po uplastycznieniu",
          "Średnia",
          "Poprawiono w 0.3.0"
        ],
        [
          "SA-2026-013",
          "Powłoki zakrzywione: momenty zginające zgłaszane jako zero; naprężenia zachowywały swobodne odkształcenie termiczne",
          "Wysoka",
          "Poprawiono w 0.3.0"
        ],
        [
          "SA-2026-014",
          "Zniszczenie plastyczne 3D: mnożnik zależał od numeracji elementów (do 2,4 raza obciążenia granicznego)",
          "Wysoka",
          "Poprawiono w 0.3.0"
        ],
        [
          "SA-2026-015",
          "Cięgna z ciężarem własnym otrzymywały zbyt małą siłę rozciągającą w konstrukcjach statycznie niewyznaczalnych",
          "Wysoka",
          "Poprawiono w 0.3.0"
        ],
        [
          "SA-2026-016",
          "Łuki (zakrzywione belki silnika, narzędzie łuku w aplikacji): zamienione Iy i Iz w odcinkach bliskich pionu",
          "Średnia",
          "Poprawiono w 0.3.0"
        ],
        [
          "SA-2026-017",
          "Interakcja grunt–konstrukcja: krzywe p-y, t-z i q-z odbiegały od swoich źródeł",
          "Wysoka",
          "Poprawiono w 0.3.0"
        ],
        [
          "SA-2026-018",
          "Powłoki MITC9 (tylko silnik i WASM) na geometrii zakrzywionej odkształcane przez ruch ciała sztywnego",
          "Średnia",
          "Poprawiono w 0.3.0"
        ],
        [
          "SA-2026-019",
          "Obciążenia temperaturą prętów (silnik i WASM; aplikacja kompensowała od 2026-10-07): α stali i wysokość pełnego prostokąta",
          "Średnia",
          "Poprawiono w 0.3.0"
        ],
        [
          "SA-2026-020",
          "Analiza nieliniowa materiałowo 3D (tylko silnik i WASM): powierzchnia plastyczności mniej bezpieczna niż w 2D",
          "Średnia",
          "Poprawiono w 0.3.0"
        ],
        [
          "SA-2026-021",
          "Wiaty: brak wiatru wzdłuż kalenicy, a w poprzek niej mniej niż minimum z §2.1.5 (17% tej wartości przy 20 m/s)",
          "Wysoka",
          "Poprawiono w 0.4.0"
        ],
        [
          "SA-2026-022",
          "Przy parciu gruntu H brakowało kombinacji, w której obciążenie stałe mu przeciwdziała (w przykładzie od 27 do 45% za mało)",
          "Wysoka",
          "Poprawiono w 0.4.0"
        ],
        [
          "SA-2026-023",
          "Słupy żelbetowe: sprawdzenie odczytywało jeden znak momentu; nierównomierne układy prętów (6, 10, 14…) spełniały warunek po silniejszej stronie",
          "Krytyczna",
          "Poprawiono w 0.4.0"
        ],
        [
          "SA-2026-024",
          "Stopy fundamentowe, węzły, płyty, ściany i optymalizator stali wymiarowały na obciążenia bez współczynników, gdy kombinacje były zdefiniowane, ale nieobliczone (obliczenia na bieżąco, nieudane obliczenie kombinacji lub pusta lista aktywnych)",
          "Wysoka",
          "Poprawiono w 0.4.0"
        ],
        [
          "SA-2026-025",
          "Ścinanie wg AISC 360 G2 (tylko silnik i WASM): bez pola środnika sprawdzenie przechodziło przy wskaźniku 0 i było certyfikowane",
          "Średnia",
          "Poprawiono w 0.5.0"
        ],
        [
          "SA-2026-026",
          "Ścinanie wg EC3 6.2.6 (tylko silnik i WASM): bez pola ścinania przyjmowało Av = 0,5·A, Vpl,Rd o 57% za duże dla HEB 300, i certyfikowało wynik",
          "Średnia",
          "Poprawiono w 0.5.0"
        ],
        [
          "SA-2026-027",
          "Obwiednia powłok: zachowywała kombinację z największym naprężeniem von Misesa zamiast ekstremum każdej składowej (w przykładzie mx o 14% za małe)",
          "Wysoka",
          "Poprawiono w 0.5.0"
        ],
        [
          "SA-2026-028",
          "Zginanie wg EN 1992-1-1 (PRO, inne normy, certyfikowane): zakładało uplastycznienie stali rozciąganej i nie iterowało prętów górnych; MRd do 22% za duże",
          "Wysoka",
          "Poprawiono w 0.5.0"
        ],
        [
          "SA-2026-029",
          "3D: słupy CIRSOC 201 w aplikacji wymiarowano z Mz odniesionym do wysokości przekroju (w jednym przykładzie o 36% za mało stali); certyfikowane sprawdzenia 3D silnika odczytywały boczną siłę poprzeczną Vy jako ścinanie środnika",
          "Krytyczna",
          "Poprawiono w 0.5.0"
        ],
        [
          "SA-2026-030",
          "Ściskanie wg CIRSOC 301: przekrój o polu mniejszym niż suma jego blach dostawał ujemne Qa i nośność powyżej nośności plastycznej przekroju, i przechodził sprawdzenie",
          "Wysoka",
          "Poprawiono w 0.5.0"
        ],
        [
          "SA-2026-031",
          "Analiza w dziedzinie czasu: obciążenie przyłożone w t = 0 do stopnia swobody bez masy ginęło w pierwszym kroku (wzajemność zaburzona do 33 razy, łańcuch o dwóch stopniach swobody odbiegał o 24% od rozwiązania zamkniętego)",
          "Średnia",
          "Poprawiono w 0.5.0"
        ],
        [
          "SA-2026-032",
          "Analiza modalna: postać mechanizmu o zerowej częstotliwości była pomijana, a pozostałe postacie zwracano jako komplet",
          "Średnia",
          "Poprawiono w 0.5.0"
        ],
        [
          "SA-2026-033",
          "Generator obciążeń: strop z jednym niższym prętem nad częścią powierzchni tracił całe obciążenie powierzchniowe (w przykładzie 36 m² stropu 6 × 6 m); kratownic nie liczono jako konstrukcji dachu",
          "Wysoka",
          "Poprawiono w 0.5.0"
        ],
        [
          "SA-2026-034",
          "Sprawdzenie równowagi zgłaszało zgodność obciążeń i reakcji dla przypadków, których sprawdzenie pomijało obciążenia; edycje podobnych kondygnacji trafiały do prętów innego typu, a kopie traciły zwolnienia",
          "Średnia",
          "Poprawiono w 0.5.0"
        ],
        [
          "SA-2026-035",
          "Przełączenie z 3D na 2D: wycinek zginał pręty względem niewłaściwej osi przekroju (rama portalowa w płaszczyźnie Y–Z 13,5 raza za sztywna)",
          "Wysoka",
          "Poprawiono w 0.5.0"
        ],
        [
          "SA-2026-036",
          "Przełączenie z 3D na 2D w płaszczyźnie Y–Z lub X–Y: więzy odczytywano tak, jakby rama stała w X–Z (więzy przesuwu pomijane lub przykładane poza płaszczyzną)",
          "Wysoka",
          "Poprawiono w 0.5.0"
        ],
        [
          "SA-2026-037",
          "Analiza współobrotowa 3D: wektory obrotu były odejmowane (zakrzywiony pręt Bathe–Bolourchi odbiegał o 1,3%, a błąd nie malał przy zagęszczaniu siatki)",
          "Średnia",
          "Poprawiono w 0.5.0"
        ],
        [
          "SA-2026-038",
          "Wyboczenie 3D: mnożnik prętów ze ściskaniem skupionym tam, gdzie postać wyboczenia ma największe nachylenie poprzeczne, wychodził za duży (+43% dla jednego pręta), a pręt ściskany tylko między końcami był odrzucany",
          "Wysoka",
          "Poprawiono w 0.5.0"
        ],
        [
          "SA-2026-039",
          "Import z Excela i IFC: zamienione Iy i Iz prostokątów i rur (wspornik 20 × 40 4 razy za podatny, wspornik 40 × 20 4 razy za sztywny)",
          "Wysoka",
          "Poprawiono w 0.5.0"
        ],
        [
          "SA-2026-040",
          "Sprawdzenia ACI 318 i EN 1992: elementy żelbetowe przechodziły bez sprawdzenia skręcania",
          "Wysoka",
          "Zabezpieczono w 0.5.0"
        ],
        [
          "SA-2026-041",
          "Słupy żelbetowe: największy moment sprawdzano tylko przy największym ściskaniu",
          "Wysoka",
          "Poprawiono w 0.5.0"
        ],
        [
          "SA-2026-042",
          "Przy jednym pręcie mnożnik dla wspornika 2D był o 43% za duży przy maksymalnym ściskaniu na końcu i o 37% za mały przy maksymalnym ściskaniu przy podporze. Skupienie ściskania tam, gdzie postać wyboczenia ma największe nachylenie poprzeczne |w′|, może uczynić przybliżenie siłą średnią niebezpiecznym.",
          "Wysoka",
          "Poprawiono w 0.5.0"
        ],
        [
          "SA-2026-043",
          "Analiza harmoniczna: poprawka od pominiętych postaci traciła cyfry znaczące, gdy jedna postać była znacznie bardziej podatna od pozostałych (w przykładzie 79 razy przy 2,3 Hz)",
          "Wysoka",
          "Poprawiono w 0.5.0"
        ],
        [
          "SA-2026-044",
          "Zniszczenie plastyczne 2D: mnożnik zniszczenia zmieniał się z numeracją węzłów, kierunkiem prętów i jednostkami (do 4,6 raza dla tej samej konstrukcji)",
          "Wysoka",
          "Niepoprawione w 0.5.0: zniszczenie plastyczne 2D wstrzymane do zamknięcia #758; analiza graniczna jest w 0.5.0"
        ],
        [
          "SA-2026-045",
          "Zniszczenie plastyczne 3D: pręt bez użytecznego momentu plastycznego traktowano jak pręt, który nigdy się nie uplastycznia (w przykładzie 6 razy za dużo, z certyfikatem)",
          "Wysoka",
          "Poprawiono w 0.5.0"
        ],
        [
          "SA-2026-046",
          "Analiza harmoniczna: wybierała między superpozycją modalną a rozwiązaniem bezpośrednim osobno dla każdego obciążenia, więc superpozycja i wzajemność nie były zachowane (w przykładzie 107% w węźle); stabileo.com oraz kompilacje silnika/WASM z gałęzi main od 5 listopada 2026 do poprawki",
          "Wysoka",
          "Poprawiono w 0.5.0"
        ],
        [
          "SA-2026-047",
          "Powłoki: przypadek obciążenia z wymuszonym przemieszczeniem podpory tracił naprężenia w powłokach, a kombinacje i obwiednie sumowały tylko naprężenia w powłokach z pozostałych przypadków (mogło to być po stronie niebezpiecznej, bez ostrzeżenia); od 0.2.0 do 0.4.0",
          "Wysoka",
          "Poprawiono w 0.5.0"
        ],
        [
          "SA-2026-048",
          "Stal wg CIRSOC 301: Cb pomijał zmianę znaku na końcach zadeklarowanej długości bez stężeń krótszej niż pręt (ceownik w podwójnej krzywiźnie dostawał Cb = 2,55 zamiast 1, co zawyżało nośność na zwichrzenie); od 0.2.0 do 0.5.0, wersje alfa na komputery stacjonarne i stabileo.com do 8 listopada 2026",
          "Wysoka",
          "Poprawiono po 0.5.0; na stabileo.com od 8 listopada 2026"
        ],
        [
          "SA-2026-049",
          "Podpory ze sprężyną o dodatniej sztywności i sztywną więzią na tym samym stopniu swobody: w 3D sprężyna zwalniała więź i zmieniała warunek brzegowy; kod silnika od 0.2.0 do 0.5.0",
          "Wysoka",
          "Poprawiono po 0.5.0; na stabileo.com od 9 listopada 2026"
        ],
        [
          "SA-2026-050",
          "Wyboczenie mogło zamienić nieudane obliczenie smukłości na zero, a analiza wielu przypadków mogła zwrócić wartości nieskończone wewnątrz wyniku oznaczonego jako udany",
          "Średnia",
          "Poprawiono po 0.5.0; na stabileo.com od 9 listopada 2026"
        ],
        [
          "SA-2026-051",
          "Obciążenia ruchome 3D: obwiednie pomijały wewnętrzne ekstrema sił i traciły składową osiową ciężaru osi na prętach ukośnych, co mogło zaniżać siły obliczeniowe bez ostrzeżenia; od 0.2.0 do 0.5.0 oraz od desktop-v0.1.0-alpha.1 do alpha.3",
          "Wysoka",
          "Poprawiono po 0.5.0; na stabileo.com od 9 listopada 2026"
        ],
        [
          "SA-2026-052",
          "Obciążenia ruchome w silniku 2D i 3D: obwiednie sił podłużnych przy stałych częściowych osiowych obciążeniach rozłożonych pomijały ekstrema na granicach obszarów obciążenia między punktami, co mogło zaniżać siły obliczeniowe bez ostrzeżenia; nie wskazuje się granicy wśród wydanych wersji",
          "Wysoka",
          "Poprawiono po 0.5.0; na stabileo.com od 9 listopada 2026"
        ],
        [
          "SA-2026-053",
          "Obciążenia ruchome 2D i 3D: siły skupione na końcach uwzględniały w obwiedniach siły spoza pręta, dodając fałszywe ekstrema sił podłużnych i poprzecznych i zawyżając siły obliczeniowe; nie wskazuje się granicy wśród wydanych wersji",
          "Niska",
          "Poprawiono po 0.5.0; na stabileo.com od 9 listopada 2026"
        ],
        [
          "SA-2026-054",
          "Analiza liniowa mogła bez ostrzeżenia zwracać niedokładne wyniki z powodu nierozwiązanej sztywności lub pominiętych składowych obciążenia w PCG",
          "Wysoka",
          "Wersja robocza: poprawka nie została jeszcze scalona ani wdrożona"
        ],
        [
          "SA-2026-055",
          "Efekt P-Delta 2D i 3D mógł zaniżać wzmocnienie i zgłaszać stateczność, gdy siła podłużna zmieniała się pod obciążeniami rozłożonymi lub skupionymi wzdłuż pręta ramy",
          "Wysoka",
          "Wersja robocza: poprawka nie została jeszcze scalona ani wdrożona"
        ],
        [
          "SA-2026-056",
          "Modele 3D ram i powłok z więzami: wyniki analizy harmonicznej i analizy w dziedzinie czasu z wymuszeniem zmieniają się przy równoważnych opisach; zasięg poza zachowanym modelem nie jest ustalony",
          "Wysoka",
          "Wersja robocza: nierozwiązany; żadna poprawka nie została scalona ani wdrożona"
        ],
        [
          "SA-2026-057",
          "Wyświetlanie certyfikatów plastycznych mogło oznaczać mnożniki spoza przedziału certyfikowanego jako mieszczące się w nim; dokładne wyznaczanie mechanizmu pomijało odmowy z braku zasobów w kompilacjach PR #1888 sprzed poprawki",
          "Średnia",
          "Wersja robocza: poprawka nie została jeszcze scalona ani wdrożona"
        ],
        [
          "SA-2026-058",
          "Duże modele harmoniczne 2D/3D powyżej 3000 niezależnych swobodnych stopni swobody mogły zachowywać niedokładne odpowiedzi od pominiętych postaci poza q ≤ 1/16 przy częstotliwościach spoza zakresu ostrzeżenia o obcięciu (zmierzony błąd zespolony względem wartości docelowej 8,079%)",
          "Wysoka",
          "Poprawiono w PR #1922, oczekuje na wydanie"
        ],
        [
          "SA-2026-059",
          "Zaawansowane analizy w wersji webowej mogły bez ostrzeżenia nadawać cięgnom nośność na ściskanie (odtworzenie P-Delta: −4.599884347090908 kN); przejrzyj siły obliczeniowe w modelach z cięgnami z analiz zaawansowanych, analizy bezpośredniej i kreatorów dydaktycznych",
          "Wysoka",
          "Poprawiono w PR #1921, oczekuje na wydanie"
        ],
        [
          "SA-2026-060",
          "Analiza etapowa mogła bez ostrzeżenia usztywniać rzeczywiste obroty po zmianie jednostek lub na zwolnionych końcach z podporami sprężystymi; sprawdź ponownie modele etapowe ze zwolnieniami prętów",
          "Wysoka",
          "Wersja robocza: lokalna poprawka czeka na przegląd i wydanie"
        ],
        [
          "SA-2026-061",
          "Metody długości łuku i sterowania przemieszczeniem pomijały reakcje i używały nieprzeskalowanych obciążeń prętów; pominięcia w wynikach z więzami 2D/3D, kondensacji Guyana, analizy etapowej i analizy w dziedzinie czasu również wymagają przeglądu. Uruchom ponownie wyniki, których to dotyczy, lub zweryfikuj je niezależnie; 0.2.0–0.5.0 i kolejne kompilacje main, których to dotyczy.",
          "Wysoka",
          "Poprawiono w PR #1952, oczekuje na wydanie"
        ],
        [
          "SA-2026-062",
          "Surowa analiza plastyczna 3D mogła bez ostrzeżenia zgłaszać zero, gdy nie powiódł się początkowy stan sprężysty; starsze kompilacje z certyfikatem zachowywały ten mnożnik. Main zwraca już dodatnie certyfikowane oszacowanie z ostrzeżeniem; PR #1943 przekazuje dalej początkową odmowę",
          "Wysoka",
          "Wersja robocza: lokalna poprawka czeka na przegląd i wydanie"
        ],
        [
          "SA-2026-063",
          "Analizy etapowe i nieliniowe z więzami pomijały wymuszony ruch węzła nadrzędnego; analiza cięgien i analiza w dziedzinie czasu odrzucają teraz nieobsługiwany ruch podpór. Istniejące ogólne ostrzeżenia dotyczące dynamiki pozostają czymś innym niż to pominięcie",
          "Wysoka",
          "Poprawiono w PR #2009, oczekuje na wydanie"
        ],
        [
          "SA-2026-064",
          "Cb dla stali mógł pochodzić z innej kombinacji albo z krótkiego odcinka bez stężeń o nieustalonym położeniu (#1316, #2088). Uruchom ponownie sprawdzenia stali wg CIRSOC 301 i przejrzyj nośność na zginanie, wykorzystanie w interakcji i miarodajne kombinacje. Bez położeń stężeń sprawdzenie zakładało wyśrodkowany przedział i mogło pominąć rzeczywisty odcinek niestężony. Używaj Cb = 1, dopóki nie są znane położenia stężeń i wykres momentów dla tego odcinka w tej samej kombinacji.",
          "Wysoka",
          "Poprawiono w 0.6.1"
        ],
        [
          "SA-2026-065",
          "Zaspa przy uskoku dachu mogła zostać pominięta na pochyłym dachu niższym (#2082). Wygeneruj ponownie obciążenia śniegiem wg CIRSOC 104 i uruchom ponownie analizy i sprawdzenia wymiarowania, których to dotyczy.",
          "Wysoka",
          "Poprawiono w 0.6.1"
        ],
        [
          "SA-2026-066",
          "Cm dla betonu mógł uwzględniać korzystny wpływ momentów końcowych przy obciążeniu poprzecznym między podporami (#2089). Sprawdź ponownie smukłe słupy i ściany żelbetowe, momenty zwiększone i zbrojenie.",
          "Wysoka",
          "Poprawiono w 0.6.1"
        ],
        [
          "SA-2026-067",
          "Obrót rzutu mógł zmieniać generowane obciążenia śniegiem (#2093). Wygeneruj obciążenia ponownie na podstawie rzeczywistej geometrii dachu, a następnie uruchom ponownie analizy i sprawdzenia; obrócenie starego modelu z powrotem nie jest naprawą.",
          "Wysoka",
          "Poprawiono w 0.6.1"
        ],
        [
          "SA-2026-068",
          "Skręcanie mogło przechodzić sprawdzenie przy niewystarczających zaprojektowanych strzemionach (#2141). Uruchom ponownie sprawdzenia wymiarowania betonu i przejrzyj rzeczywistą nośność poprzeczną, rozstaw strzemion i niespełnione warunki skręcania. Niesprawdzone zbrojenie podłużne nie oznacza szkieletu zbrojenia spełniającego warunki.",
          "Wysoka",
          "Poprawiono w 0.6.1"
        ],
        [
          "SA-2026-069",
          "Graniczny warunek przekroju przy skręcaniu pomijał jednoczesną siłę poprzeczną w drugim kierunku (#2142). Uruchom ponownie wymiarowanie betonu i przejrzyj przekroje niespełniające warunków i brakujące strzemiona; dodanie strzemion nie naprawi przekroczonego warunku granicznego przekroju.",
          "Wysoka",
          "Poprawiono w 0.6.2"
        ],
        [
          "SA-2026-070",
          "Ugięcie i obrót wewnątrz pręta pomijały obciążenia przęsłowe (#2143). Przejrzyj postacie odkształcone, odczyty w module edukacyjnym oraz sprawdzenia stanu granicznego użytkowalności stali i betonu, w tym pełne i częściowe obciążenia trapezowe. Odtwarzanie dla obciążonego pręta bez wystarczającego EI jest teraz jawnie odrzucane.",
          "Wysoka",
          "Poprawiono w 0.6.2"
        ],
        [
          "SA-2026-071",
          "Weryfikacja prętów mogła przechodzić przy niekompletnych jednoczesnych siłach obliczeniowych (#2096). Uruchom ponownie wymiarowanie betonu i stali i przejrzyj kombinacje, pręty, punkty i certyfikaty.",
          "Wysoka",
          "Poprawiono w 0.6.2"
        ],
        [
          "SA-2026-072",
          "Nierówny podział krawędzi dachu mógł przesuwać kalenicę śniegową i zmieniać generowane obciążenia (#2144). Wygeneruj ponownie obciążenia śniegiem, a następnie uruchom ponownie analizy, kombinacje i sprawdzenia wymiarowania. Samo ponowne obliczenie zapisanych obciążeń ich nie poprawia.",
          "Wysoka",
          "Poprawiono w 0.6.2"
        ],
        [
          "SA-2026-073",
          "Pręty przecinające kalenicę śniegową otrzymywały jedno równomierne ciśnienie i traciły fizyczny moment od obciążenia. Obciążenia dzielą się teraz na fizycznej kalenicy. Wygeneruj ponownie wszystkie generowane obciążenia powierzchniowe, których to dotyczy, a następnie uruchom ponownie analizy, kombinacje i sprawdzenia wymiarowania. Samo ponowne obliczenie zapisanych generowanych obciążeń ich nie poprawia. (#2176).",
          "Wysoka",
          "Poprawiono w 0.6.2"
        ],
        [
          "SA-2026-074",
          "Podział pochyłej krokwi mógł sklasyfikować jawne pole dachowe jako strop i bez ostrzeżenia usunąć jego śnieg przy okapie. Klasyfikacja pól dachowych używa teraz fizycznych obrysów pól. Wygeneruj ponownie wszystkie generowane obciążenia powierzchniowe, których to dotyczy, a następnie uruchom ponownie analizy, kombinacje i sprawdzenia wymiarowania. Samo ponowne obliczenie zapisanych obciążeń ich nie poprawia. (#2172). Niepodzielona pochyła krokiew nad osobnym niższym polem mogła też błędnie sklasyfikować to pole jako dach, zmieniając obciążenia powierzchniowe dachu/stropu i bez ostrzeżenia dodając śnieg w trybie wg szerokości.",
          "Wysoka",
          "Poprawiono w 0.6.2"
        ],
        [
          "SA-2026-075",
          "Sprawdzenia siły poprzecznej i skręcania w drugim kierunku wg CIRSOC 201-2005 i 2025 mogły uwzględniać cięcia strzemion i szerokość z kierunku głównego. Belki i słupy mogły bez ostrzeżenia przechodzić sprawdzenie ze zbyt małym zbrojeniem w drugim kierunku (#2171). Po aktualizacji uruchom ponownie wymiarowanie żelbetu i przejrzyj powiadomienie o ponownym sprawdzeniu zapisanego projektu.",
          "Wysoka",
          "Poprawiono w 0.6.2"
        ],
        [
          "SA-2026-076",
          "Jedna otwarta ściana mogła sklasyfikować budynek jako otwarty i usunąć ciśnienie wewnętrzne (#2203). Przejrzyj każdy zapis otworów w ścianach i dachu, sklasyfikuj ponownie zamknięcie budynku, wygeneruj ponownie W i Wa, a następnie uruchom ponownie analizy, kombinacje i sprawdzenia wymiarowania. Samo ponowne obliczenie zapisanych obciążeń ich nie poprawia.",
          "Wysoka",
          "Poprawiono w 0.6.2"
        ],
        [
          "SA-2026-077",
          "Wiatr na ścianach pomijał siły w fundamentach i zmieniał się przy podziale (#2204). Przejrzyj każdy zapis otworów w ścianach i dachu, sklasyfikuj ponownie zamknięcie budynku, wygeneruj ponownie W i Wa, a następnie uruchom ponownie analizy, kombinacje i sprawdzenia wymiarowania. Samo ponowne obliczenie zapisanych obciążeń ich nie poprawia.",
          "Wysoka",
          "Poprawiono w 0.6.2"
        ],
        [
          "SA-2026-078",
          "Strefy ciśnienia na dachu i ich momenty statyczne zależały od podziału (#2205). Przejrzyj każdy zapis otworów w ścianach i dachu, sklasyfikuj ponownie zamknięcie budynku, wygeneruj ponownie W i Wa, a następnie uruchom ponownie analizy, kombinacje i sprawdzenia wymiarowania. Samo ponowne obliczenie zapisanych obciążeń ich nie poprawia.",
          "Wysoka",
          "Poprawiono w 0.6.2"
        ],
        [
          "SA-2026-079",
          "Częściowe pokrycie powłokami mogło gubić obciążenie grawitacyjne lub umieszczać je w niewłaściwych punktach. Wygeneruj ponownie obciążenia grawitacyjne w trybie paneli z powłokami, a następnie uruchom ponownie analizę i wymiarowanie. (#2199, #2200)",
          "Wysoka",
          "Poprawiono w 0.6.2"
        ],
        [
          "SA-2026-080",
          "Strefy stropu wymagające mimośrodowych obciążeń prętów są odrzucane. Przed obliczeniem przejrzyj definicję obciążenia stropu. Strefa obejmująca cały panel przykłada zwykłe reakcje panelu. (#2201)",
          "Wysoka",
          "Poprawiono w 0.6.2"
        ],
        [
          "SA-2026-082",
          "Kombinacje z oddziaływaniem towarzyszącym bez ostrzeżenia używały śniegu zredukowanego ze względu na spadek zamiast obciążenia prętów śniegiem na dachu płaskim. Starsze specyfikacje sejsmiczne mogą też mylić fizyczny śnieg ze śniegiem na dachu płaskim. Wygeneruj ponownie obciążenia śniegiem. Popraw udział śniegu w ciężarze sejsmicznym i wygeneruj ponownie dotknięte przypadki sejsmiczne przed ponownym zbudowaniem kombinacji. Zbuduj ponownie kombinacje, a następnie uruchom ponownie analizy i sprawdzenia wymiarowania. (#2211).",
          "Wysoka",
          "Poprawiono w 0.6.2"
        ],
        [
          "SA-2026-083",
          "SA-2026-083: automatyczne generowanie obciążeń wg CIRSOC 101 blokuje skupione oddziaływania użytkowe i dachowe, których miarodajne położenia nie są oceniane (§4.4). Wcześniej wygenerowane obciążenia równomierne mogą pomijać miarodajne oddziaływania. Przejrzyj modele, których to dotyczy, i sprawdź ręcznie oddziaływania skupione przed ponownym uruchomieniem analizy i wymiarowania. (#2207).",
          "Wysoka",
          "Poprawiono w 0.6.2"
        ],
        [
          "SA-2026-084",
          "Podział spoiny pachwinowej obciążonej od końca mógł usunąć redukcję jej długości obliczeniowej (#2243). Uruchom ponownie sprawdzenia grup spoin, których to dotyczy.",
          "—",
          "Poprawiono w 0.6.2"
        ],
        [
          "SA-2026-085",
          "Krótkiej spoinie pachwinowej mógł zostać przypisany zbyt duży efektywny bok (#2244). Uruchom ponownie sprawdzenia grup spoin, których to dotyczy.",
          "—",
          "Poprawiono w 0.6.2"
        ],
        [
          "SA-2026-086",
          "Generowane statyczne obciążenia sejsmiczne mogły dawać nieprawidłowe siły kondygnacyjne i siły w prętach. Wygeneruj ponownie obciążenia, których to dotyczy, i uruchom ponownie analizy i wymiarowanie. Wygeneruj ponownie w kompilacji zawierającej #2316. W kompilacji, której to dotyczy, niezależnie zweryfikuj siły kondygnacyjne, ich rzędne i momenty wywracające, zanim użyjesz sił obliczeniowych w prętach.",
          "Wysoka",
          "Poprawiono w #2316, oczekuje na wydanie"
        ],
        [
          "SA-2026-087",
          "Modalne generowanie obciążeń sejsmicznych mogło dawać nieprawidłowe siły w prętach. Wygeneruj ponownie obciążenia, których to dotyczy, metodą statyczną tam, gdzie ma zastosowanie, albo poczekaj na #2319.",
          "Wysoka",
          "Generowanie odrzucane w #2316, oczekuje na wydanie"
        ],
        [
          "SA-2026-088",
          "Wykresy sił w prętach dla ABS i SRSS uwzględniają ekstrema funkcji złożonej między granicami obciążeń. Uruchom ponownie kombinacje, wykresy i zależne od nich sprawdzenia (#2273).",
          "—",
          "Poprawiono w 0.6.2"
        ],
        [
          "SA-2026-089",
          "Podpora 3D typu rollerZ lub custom3d bez jawnie podanych więzi albo podpora nieznanego typu była analizowana jako pełne utwierdzenie bez ostrzeżenia. Przejrzyj zamierzone więzi podpór, a następnie uruchom ponownie analizę, kombinacje i wymiarowanie. (#2276).",
          "Wysoka",
          "Poprawiono w 0.6.2"
        ],
        [
          "SA-2026-090",
          "Powierzchnia poziomu i ciężar sejsmiczny w trybie szerokości mogły nie zgadzać się z generowanymi obciążeniami prętów, ponieważ korzystały z zasięgu węzłów lub wymagały zamkniętego obszaru. Korzystają teraz z powierzchni zbierania obciążonych elementów nośnych. Wygeneruj ponownie plany obciążeń grawitacyjnych, ciężary sejsmiczne i obciążenia sejsmiczne, a następnie uruchom ponownie zależne analizy, kombinacje i sprawdzenia wymiarowania. Samo ponowne obliczenie zapisanych obciążeń nie poprawia oddziaływań sejsmicznych (#2269). (#2210)",
          "—",
          "Poprawiono w 0.6.2"
        ],
        [
          "SA-2026-091",
          "Sprawdzenia betonu na ścinanie, skręcanie i sejsmicznych strzemion zamkniętych mogły przechodzić bez dowodu na obecność zbrojenia. Uruchom ponownie certyfikowane wymiarowanie i przejrzyj miarodajne przekroje, rysunki zbrojenia i raporty.",
          "Wysoka",
          "Zabezpieczono w #2338, oczekuje na wydanie"
        ],
        [
          "SA-2026-092",
          "Szczegółowe naprężenia w przekroju mogły zaniżać całkowite naprężenie styczne i naprężenie von Misesa i zwracać wynik spełniony. Oblicz ponownie naprężenia, których to dotyczy, i przejrzyj wykresy, sprawdzenia i raporty.",
          "Wysoka",
          "Przypadek łączny odrzucany w #2372, a przekroje poprawione w #2382, oczekuje na wydanie"
        ],
        [
          "SA-2026-093",
          "Płaskie obciążenia ruchome mogły rozmywać skoki siły podłużnej przy skupionych osiach. Uruchom ponownie obwiednie i linie wpływu siły podłużnej, których to dotyczy, i przejrzyj raporty, które się na nich opierały.",
          "Wysoka",
          "Poprawiono w #2381, oczekuje na wydanie"
        ],
        [
          "SA-2026-094",
          "Inspektor elementów oswobodzonych 2D mógł pokazywać globalne momenty na końcach prętów z błędnym znakiem. Nie dotyczyło to wyników analizy. Ponownie sprawdź pręty w inspektorze, wygeneruj ponownie raporty, których to dotyczy, i przejrzyj je.",
          "Średnia",
          "Poprawiono w #2364, oczekuje na wydanie"
        ],
        [
          "SA-2026-095",
          "Zapisane projekty 2D z regułami ciężaru własnego ze znakiem lub o ograniczonym zakresie mogły bez ostrzeżenia zwracać błędne reakcje. Przy otwieraniu projektów, których to dotyczy, pojawia się powiadomienie o ponownym sprawdzeniu. Oblicz wyniki ponownie, a następnie wygeneruj ponownie raporty, których to dotyczy, i przejrzyj je.",
          "Wysoka",
          "Poprawiono w #2364, oczekuje na wydanie"
        ],
        [
          "SA-2026-096",
          "Statyczne generowanie obciążeń sejsmicznych mogło liczyć węzły stężeń lub siatki jako kondygnacje i umieszczać bezwładność rygli w węzłach końcowych. Sprawdź rzędne stropów i obciążenie rygli. Wygeneruj ponownie przypadki przed ponownym uruchomieniem analizy i sprawdzeń wymiarowania.",
          "Wysoka",
          "Poprawiono w 0.6.3"
        ],
        [
          "SA-2026-097",
          "Import skoroszytu mógł pomijać dane modelu, a eksporty 2D mogły oznaczać sprężynę obrotową jako przesuwną. Porównaj zaimportowany model z oryginalnym skoroszytem. Popraw go i zaimportuj ponownie, sprawdź podpory i obciążenia, a następnie uruchom ponownie analizy, których to dotyczy, i wygeneruj ponownie eksporty.",
          "Wysoka",
          "Poprawiono w 0.6.3"
        ],
        [
          "SA-2026-098",
          "Sprawdzenia betonu mogły akceptować zbyt duży rozstaw strzemion lub uwzględniać zbrojenie nieobecne w przekroju. Rysunki słupów mogły pokazywać błędne średnice prętów. Sprawdź ponownie względem zastosowanego zbrojenia i jednoczesnych sił obliczeniowych, a następnie przejrzyj rysunki, zestawienia i raporty, których to dotyczy. Sprawdź jednoczesne siły obliczeniowe dla każdej odpowiedniej aktywnej kombinacji, zanim wybierzesz miarodajną.",
          "Wysoka",
          "Poprawiono w 0.6.3"
        ],
        [
          "SA-2026-099",
          "Generowanie obciążeń grawitacyjnych mogło dwukrotnie obciążać powierzchnie powłok i belek lub zmieniać przypisanie elementów nośnych po obrocie lub podziale. Przekazanie śniegu przy uskoku dachu mogło gubić siłę i moment. Wygeneruj obciążenia ponownie i tam, gdzie generowanie jest odrzucane, używaj niezależnie zweryfikowanych przypadków.",
          "Wysoka",
          "Zabezpieczono w 0.6.3"
        ],
        [
          "SA-2026-100",
          "Momenty reakcji, odczyty elementów oswobodzonych i wykazy sił skupionych mogły pokazywać błędne znaki lub osie. Zweryfikuj wyświetlane wartości względem równowagi i zamierzonych kierunków obciążeń. Ponownie sprawdź wyniki, których to dotyczy, i wygeneruj ponownie raporty.",
          "Średnia",
          "Najbliższe wydanie (0.6.4)"
        ],
        [
          "SA-2026-101",
          "PRO mogło obliczać model z pominiętymi płytami, siatkami opartymi na niekompletnych danych lub niepołączonymi stykami ścian i płyt. Porównaj siatkę z zamierzoną geometrią, napraw płyty i połączenia, których to dotyczy, i uruchom ponownie analizę i sprawdzenia wymiarowania.",
          "Wysoka",
          "Najbliższe wydanie (0.6.4)"
        ],
        [
          "SA-2026-102",
          "Wykresy mogły dawać błędne wartości szczytowe lub siły przekrojowe w pobliżu oddziaływań skupionych, a odwrócone odcinki przęseł mogły zamieniać strony przekroju przy wymiarowaniu betonu. Sprawdź miarodajne siły, strony zbrojenia i dane gradientu momentu dla stali. Uruchom ponownie analizy i sprawdzenia, których to dotyczy.",
          "Wysoka",
          "Najbliższe wydanie (0.6.4)"
        ],
        [
          "SA-2026-103",
          "Sprawdzenia betonu na skręcanie i ścinanie mogły akceptować niewystarczające zbrojenie poprzeczne lub uwzględniać niezweryfikowane pręty obwodowe lub rozciągane. Powtórz weryfikację z rzeczywistym zbrojeniem i jednoczesnymi siłami obliczeniowymi i przejrzyj raporty, których to dotyczy. Sprawdź jednoczesne siły obliczeniowe dla każdej odpowiedniej aktywnej kombinacji, zanim wybierzesz miarodajną.",
          "Wysoka",
          "Najbliższe wydanie (0.6.4)"
        ],
        [
          "SA-2026-104",
          "Odwracanie prętów mogło zmieniać kierunek obciążeń rozłożonych, a analiza mogła pomijać starsze płaskie momenty skupione. Sprawdź zapisane kierunki obciążeń, rzędne końcowe i pola momentów skupionych. Napraw obciążenia i uruchom ponownie analizy i sprawdzenia wymiarowania, których to dotyczy.",
          "Wysoka",
          "Najbliższe wydanie (0.6.4)"
        ],
        [
          "SA-2026-105",
          "Edycja przywróconego płaskiego momentu skupionego na zero mogła pozostawić aktywny stary moment. Zweryfikuj i wprowadź ponownie zamierzone momenty, a następnie uruchom ponownie analizy i sprawdzenia wymiarowania, których to dotyczy.",
          "Wysoka",
          "Kolejne wydanie po 0.6.3"
        ],
        [
          "SA-2026-106",
          "Ponowne generowanie siatki mogło użyć łuku dopełniającego zakrzywionej krawędzi płyty. Zweryfikuj siatkę względem zadanego kąta łuku, odbuduj siatki, których to dotyczy, i uruchom ponownie analizę i sprawdzenia wymiarowania.",
          "Wysoka",
          "Kolejne wydanie po 0.6.3 (zabezpieczenie)"
        ],
        [
          "SA-2026-107",
          "Ponowne generowanie siatki mogło odrzucać odsunięcia powłok i edycje krzywizny. Zweryfikuj i przywróć zamierzone właściwości powłok przed ponownym uruchomieniem analizy i sprawdzeń wymiarowania.",
          "Wysoka",
          "Kolejne wydanie po 0.6.3 (zabezpieczenie)"
        ],
        [
          "SA-2026-108",
          "Rzutowanie na płaszczyznę XZ lub YZ mogło bez ostrzeżenia pomijać składową siły węzłowej prostopadłą do płaszczyzny analizy. Sprawdź siły węzłowe w każdym przypadku obciążenia i uruchom ponownie analizy i sprawdzenia wymiarowania, których to dotyczy, na modelu przestrzennym.",
          "Wysoka",
          "Kolejne wydanie po 0.6.4"
        ],
        [
          "SA-2026-109",
          "Nieznane oznaczenia podpór w płaskim DXF mogły być bez ostrzeżenia importowane jako podpory przegubowe nieprzesuwne. Porównaj zaimportowane podpory z oryginalnym rysunkiem, popraw rozbieżności i uruchom ponownie analizy, których to dotyczy.",
          "Wysoka",
          "Kolejne wydanie po 0.6.4"
        ],
        [
          "SA-2026-110",
          "Analiza w wersji webowej mogła bez ostrzeżenia pomijać sprężynę o nieskończonej lub nieokreślonej sztywności albo przypadek obciążenia w kombinacji. Sprawdź sztywności sprężyn, nazwy przypadków i współczynniki wypadkowe, a następnie uruchom ponownie analizy i kombinacje, których to dotyczy.",
          "Wysoka",
          "Kolejne wydanie po 0.6.4"
        ],
        [
          "SA-2026-111",
          "Automatyczne generowanie obciążeń grawitacyjnych paneli mogło liczyć dwukrotnie to samo obciążenie stropu. Sprawdź nakładające się powłoki i połączone pola belek, wygeneruj ponownie zapisane plany obciążeń grawitacyjnych, których to dotyczy, i uruchom ponownie odpowiednie analizy.",
          "Wysoka",
          "Kolejne wydanie po 0.6.4"
        ],
        [
          "SA-2026-112",
          "Basic 3D mógł bez ostrzeżenia pomijać wszystkie elementy powłokowe. Uruchom ponownie przypadki obciążenia i kombinacje, których to dotyczy, w PRO 3D z pełną siatką powłok, a następnie powtórz zależne sprawdzenia wymiarowania.",
          "Wysoka",
          "Kolejne wydanie po 0.6.4"
        ],
        [
          "SA-2026-113",
          "Natywne API w Rust mogło certyfikować dostarczone wyniki liniowe dla przypadku obciążenia, który solwer odrzucił. Uruchom ponownie analizy i certyfikację, których to dotyczy, w tym zależne kombinacje i obwiednie.",
          "Średnia",
          "Kolejne wydanie po 0.6.4"
        ],
        [
          "SA-2026-114",
          "Zapisane reguły kombinacji mogły bez ostrzeżenia przykładać współczynniki do niewłaściwej grupy obciążeń. Przywróć zamierzone grupy, wygeneruj ponownie kombinacje i przypadki złożone, których to dotyczy, i uruchom ponownie ich analizy i obwiednie.",
          "Wysoka",
          "Kolejne wydanie po 0.6.4"
        ],
        [
          "SA-2026-115",
          "Generowanie obciążeń grawitacyjnych paneli mogło obciążać ten sam obszar stropu przez kilka elementów nośnych. Wygeneruj ponownie plany obciążeń grawitacyjnych, których to dotyczy, rozwiąż konflikty obciążeń lub geometrii i uruchom ponownie odpowiednie analizy.",
          "Wysoka",
          "Kolejne wydanie po 0.6.4"
        ],
        [
          "SA-2026-116",
          "Solwery nieliniowe mogły zaakceptować błędną ścieżkę metody długości łuku lub pominąć siłę styczną w ukośnej podporze przesuwnej. Uruchom ponownie płaskie analizy nieliniowe i przestrzenne analizy współobrotowe, których to dotyczy, w tym ramy zakrzywione z odsunięciem środka ścinania.",
          "Wysoka",
          "Kolejne wydanie po 0.6.4"
        ],
        [
          "SA-2026-117",
          "Ujemna lub zerowa gęstość powłoki mogła odwracać lub pomijać ciężar własny. Przywróć zamierzone gęstości, uruchom ponownie statyczne przypadki i kombinacje, których to dotyczy, i powtórz zależne sprawdzenia.",
          "Wysoka",
          "Kolejne wydanie po 0.6.4"
        ],
        [
          "SA-2026-118",
          "Nieprawidłowy cel grupy ciężaru własnego mógł pomijać ciężar grupy. Napraw cel, uruchom ponownie przypadki i kombinacje, których to dotyczy, i odbuduj ich obwiednie.",
          "Wysoka",
          "Kolejne wydanie po 0.6.4"
        ],
        [
          "SA-2026-119",
          "Pominięta gęstość materiału mogła dawać nieprawidłowe częstotliwości drgań własnych. Przywróć gęstość, odbuduj źródło masy i uruchom ponownie analizy dynamiczne, których to dotyczy.",
          "Wysoka",
          "Kolejne wydanie po 0.6.4"
        ],
        [
          "SA-2026-120",
          "Automatyczne obciążenia grawitacyjne mogły duplikować obciążenia przekryć, przekazywać obciążenia na pola poza automatycznym limitem rozpiętości lub błędnie klasyfikować ekspozycję dachu i stropu. Wygeneruj ponownie plany obciążeń grawitacyjnych, śniegiem i wiatrem, których to dotyczy, zweryfikuj obciążenia i uruchom ponownie zależne analizy.",
          "Wysoka",
          "Kolejne wydanie po 0.6.4"
        ],
        [
          "SA-2026-121",
          "Płaska analiza nieliniowa mogła zwracać nieprawidłowe wyniki dla obciążeń prętów. Uruchom ponownie analizy, których to dotyczy, w tym te użyte do rozpoczęcia kontynuacji, i przejrzyj przemieszczenia, reakcje i siły na końcach prętów.",
          "Średnia",
          "Kolejne wydanie po 0.6.4"
        ],
        [
          "SA-2026-122",
          "Generowane kombinacje mogły pomijać wymagane alternatywy lub ręcznie wprowadzone obciążenia użytkowe dachu, używać niewłaściwej podstawy śniegu lub zawierać nieaktualne przypadki wiatru. Przejrzyj obciążenia, współczynniki reguł i przynależność do obwiedni. Usuń z modelu potwierdzone nieaktualne puste przypadki obciążenia, w tym przypadki puste już w 0.6.4. Wygeneruj ponownie kombinacje i sprawdź, czy wykluczają te identyfikatory przypadków, zanim uruchomisz ponownie analizy, których to dotyczy.",
          "Wysoka",
          "Kolejne wydanie po 0.6.4"
        ],
        [
          "SA-2026-123",
          "Automatyczne obciążenia grawitacyjne mogły zachowywać obciążenia pod przekryciami o małym prześwicie lub przypisywać obciążenia tam, gdzie zadaszenie było nieokreślone. Wygeneruj ponownie obciążenia grawitacyjne, wiatrem na dach i śniegiem, których to dotyczy, zweryfikuj przypisania i uruchom ponownie zależne analizy.",
          "Wysoka",
          "Kolejne wydanie po 0.6.4"
        ],
        [
          "SA-2026-124",
          "Ciężar własny o ograniczonym zakresie mógł pomijać brakujące cele lub przypisywać ciężar wybranego pręta tylko jednemu odcinkowi. Napraw zakres, zweryfikuj przyłożony ciężar i uruchom ponownie analizy, których to dotyczy, oraz odpowiedzi w kursie dynamiki dla podzielonych układów płaskich.",
          "Wysoka",
          "Kolejne wydanie po 0.6.4"
        ],
        [
          "SA-2026-125",
          "Natywne raporty kinematyczne i raporty WASM mogły liczyć dwukrotnie wspólną więź sztywną. Sprawdź ponownie stopień statycznej niewyznaczalności, klasyfikację i diagnozę oraz zaktualizuj raporty, których to dotyczy.",
          "Średnia",
          "Kolejne wydanie po 0.6.4"
        ],
        [
          "SA-2026-126",
          "Powtórzone składniki mogły pomijać miarodajne układy obciążeń lub generować alternatywę bez śniegu. Przejrzyj reguły, wygeneruj ponownie kombinacje i przypadki złożone, których to dotyczy, i uruchom ponownie analizy, obwiednie i sprawdzenia wymiarowania.",
          "Wysoka",
          "Kolejne wydanie po 0.6.4"
        ],
        [
          "SA-2026-127",
          "Płyty mogły nie przekazywać obciążenia na ściany tam, gdzie połączenie siatek było niekompletne. Wygeneruj ponownie siatki obu powierzchni ze wspólnymi krawędziami wzdłuż całego zamierzonego styku, zweryfikuj drogę przekazywania obciążenia i uruchom ponownie przestrzenne analizy, obwiednie i sprawdzenia wymiarowania, których to dotyczy.",
          "Wysoka",
          "Kolejne wydanie po 0.6.4"
        ],
        [
          "SA-2026-128",
          "Konwersja mogła pomijać obciążenia osiowe zmieniające znak na prętach płaskich lub kratownicach przestrzennych. Zweryfikuj obciążenia rozłożone i równoważne im siły końcowe, a następnie uruchom ponownie analizy, obwiednie i sprawdzenia wymiarowania, których to dotyczy.",
          "Średnia",
          "Kolejne wydanie po 0.6.4"
        ],
        [
          "SA-2026-129",
          "Przejazdy obciążeń ruchomych mogły błędnie podawać siłę poprzeczną lub podłużną, a zapisane położenia pojazdów mogły pomijać skoki siły podłużnej w kratownicach przestrzennych. Przy dokładnym pokryciu oś i stała siła skupiona dają jeden łączny skok siły poprzecznej. Siła poprzeczna między nimi ma granice jednostronne, gdy oś zbliża się do obciążenia lub je mija. Sprawdź obie granice z osią tuż przed obciążeniem i tuż za nim. Uruchom ponownie przejazdy, których to dotyczy, wygeneruj ponownie zapisane przypadki i powtórz zależne analizy i sprawdzenia wymiarowania.",
          "Wysoka",
          "Kolejne wydanie po 0.6.4"
        ],
        [
          "SA-2026-130",
          "Płaska analiza sprężysta mogła bez ostrzeżenia zwracać zerowe przemieszczenia dla mechanizmu. Sprawdź zwolnienia zginania i więzi, usuń każdy niezamierzony mechanizm i uruchom ponownie analizy i sprawdzenia wymiarowania, których to dotyczy.",
          "Wysoka",
          "Kolejne wydanie po 0.6.4"
        ],
        [
          "SA-2026-131",
          "Analiza mogła bez ostrzeżenia pomijać lub błędnie odczytywać pola konstrukcyjne, więzy, metody kombinacji, ruch podłoża lub obciążenia etapów. Popraw dane wejściowe i uruchom ponownie analizy, kombinacje i sprawdzenia wymiarowania, których to dotyczy.",
          "Wysoka",
          "Kolejne wydanie po 0.6.4"
        ],
        [
          "SA-2026-132",
          "Ponownie otwarte projekty Basic bez zapisanej płaszczyzny rysowania mogły być obliczane w niewłaściwej płaszczyźnie. Potwierdź zamierzoną płaszczyznę, kierunki obciążeń i więzi, a następnie uruchom ponownie analizy, kombinacje i sprawdzenia wymiarowania, których to dotyczy.",
          "Wysoka",
          "Kolejne wydanie po 0.6.4"
        ],
        ["SA-2026-133", "Sprawdź ponownie zbrojenie belek obciążonych siłą osiową, także o przekroju T i L. Niedostateczna ciągliwość mogła pozostać niezauważona.", "Wysoka", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-134", "Naprężenia na górnej i dolnej powierzchni płyt i powłok były pokazywane na przeciwnej powierzchni w tabeli wyników, skoroszycie i na mapie kolorów. Odczytaj je ponownie.", "Wysoka", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-135", "Stabileo AI odwracała obciążenia rozłożone, które dodawała do prętów 2D narysowanych od prawej do lewej. Ponowne obliczenie tego nie naprawia: sprawdź i popraw znak tych obciążeń, a następnie powtórz analizy i sprawdzenia.", "Krytyczna", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-136", "W projektach 2D w Basic narysowanych w płaszczyźnie XZ lub YZ część obciążeń węzłowych nie wchodziła do obliczeń lub działała w innym kierunku. Oblicz ponownie, porównaj reakcje z obciążeniami, a następnie powtórz kombinacje i sprawdzenia.", "Krytyczna", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-137", "Projekty 2D w Basic w płaszczyźnie XZ lub YZ oraz modele 3D przeniesione do 2D mogły podpierać swobodne węzły i pozostawiać pręty bez sił. Oblicz ponownie; jeśli model pochodzi z 3D, przenieś go do 2D jeszcze raz. Następnie powtórz kombinacje i sprawdzenia.", "Krytyczna", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-138", "Rury prostokątne i okrągłe ze szwem sprawdzano według CIRSOC 301, choć obowiązuje CIRSOC 302: nośności były zawyżone o około 6 %, a ścinanie może zmienić się bardziej. Uruchom ponownie sprawdzenie stali i przejrzyj pręty, które przechodziły z małym zapasem.", "Wysoka", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-139", "W PRO para kątowników przyjęta w sprawdzeniu stali zamiast innej pary była liczona z polem i momentami bezwładności pełnego prostokąta: przemieszczenia i naprężenia mniejsze od rzeczywistych oraz błędny rozdział sił w konstrukcjach statycznie niewyznaczalnych. Otwórz projekt, oblicz ponownie i sprawdź sąsiednie pręty.", "Krytyczna", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-140", "Ugięcie między węzłami pręta ze współczynnikiem bezwładności lub z przekrojem zespolonym odniesionym do innego materiału odczytywano z pełną bezwładnością, więc było za małe. Siły się nie zmieniają. Oblicz ponownie i sprawdź ugięcia.", "Wysoka", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-141", "Ugięcie prętów ze sztywnymi odsunięciami rysowano od węzła do węzła: za małe, gdy odsunięcia wydłużają pręt, za duże, gdy go skracają. Oblicz ponownie i sprawdź ugięcia.", "Wysoka", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-142", "Konstrukcja 3D ze zwolnionymi końcami prętów i bez potrzebnej podpory, mogąca obracać się w całości, mogła zostać obliczona bez ostrzeżenia. Teraz jest odrzucana. Oblicz ponownie, a w razie odrzucenia dodaj brakującą podporę.", "Wysoka", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-143", "Podwójne kątowniki AISC, pola ścinania oraz konstrukcje płaskie i kratowe były błędnie odczytywane z plików STAAD.Pro, zwykle bez komunikatu. Zaimportuj plik ponownie: ponowne obliczenie nie poprawia projektu.", "Wysoka", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-144", "Płyta narysowana w PRO na z = 0, bez siatki i podpór, mogła zostać postawiona pionowo po przejściu do Basic 3D i z powrotem oraz obliczona jako ściana. Jeśli widok 3D pokazuje ją pionowo, narysuj ją ponownie.", "Wysoka", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-145", "W 2D mapa kolorów odczytywała każdy pręt tylko na dwóch końcach: belka swobodnie podparta pod obciążeniem rozłożonym była pokazana bez momentu i ze zbyt małym σ/fy. Obliczenia i wykresy były poprawne. Otwórz mapę ponownie i sprawdź decyzje podjęte na jej podstawie.", "Wysoka", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-146", "Dla kątowników, ceowników, teowników, par profili i obróconych przekrojów tabela naprężeń, panel przekroju i mapy naprężeń mogły pokazywać błędną wartość, prawie zawsze zbyt małą: nawet siedem razy dla profilu obróconego o 90°. Siły wewnętrzne i sprawdzenia były poprawne. Odczytaj te naprężenia ponownie i sprawdź decyzje podjęte na ich podstawie.", "Krytyczna", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-147", "Moment w płaszczyźnie ściany betonowej wychodził za mały, zależnie od kierunku rysowania i siatki: o 6 % w ścianie długości czterech powłok i nawet o 39 % przy rysowaniu w przeciwną stronę. Momenty nadproży nad otworami wynosiły około połowy rzeczywistych. Teraz oba równoważą przyłożone obciążenia niezależnie od kierunku rysowania. Zaprojektuj ściany ponownie: mogą wymagać więcej zbrojenia. Nadproże z jedną powłoką na wysokości wymaga gęstszej siatki.", "Krytyczna", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-148", "Zaprojektuj ponownie słupy i ściany żelbetowe. Według NBR 6118 i IS 456 słup zginany w dwóch płaszczyznach był sprawdzany z prostokątnym blokiem naprężeń, który obowiązuje tylko przy stałej szerokości strefy ściskanej. W narożu dawał zbyt dużą nośność: według NBR 6118 do 12% większy moment do C50 i do 29% przy C70, a blisko największej siły osiowej jeszcze więcej; według IS 456 do 3%. Teraz krzywa naprężeń danej normy jest całkowana po strefie ściskanej. Belki i płyty się nie zmieniają.", "Krytyczna", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-149", "Sprawdź ponownie każdy okrągły, rurowy, L-owy lub teowy słup żelbetowy oraz każdą belkę o przekroju odwróconego L, skrzynkowym, okrągłym lub dwuteowym. Arkusze zbrojenia wymiarowały je jako pełny prostokąt opisany na przekroju. Słup okrągły dostawał o 16 do 25% większą nośność na siłę osiową i o 13 do 75% większą na moment niż ma w rzeczywistości; belka o przekroju odwróconego L była sprawdzana na ścinanie z szerokością półki. Fundamenty i płyty przy słupach okrągłych miały za długi obwód krytyczny. Teraz arkusze wymiarują słupy prostokątne oraz belki prostokątne, teowe i o przekroju odwróconego L, te dwie ostatnie z ich środnikiem; każdy inny element jest wymieniony jako niezwymiarowany.", "Krytyczna", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-150", "Belka kończąca się na słupie zlicowanym z krawędzią płyty miała przyjmowaną nawet dwukrotność długości dostępnej do zakotwienia prętów: przy słupie 30 cm i prętach Ø20 zakotwienie dawało 73 % zamiast 161 % i było podawane jako spełnione. Prostokątne słupy skrajne stały nie na swoim miejscu, a rysunki szalunkowe, tyczenia i słupów pokazywały je obrócone o ćwierć obrotu. Oblicz i zaprojektuj ponownie oraz sprawdź końce belek i fundamenty przy krawędziach. Nie buduj według rysunków wyeksportowanych wcześniej bez sprawdzenia obrotu każdego słupa.", "Krytyczna", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-151", "Zwymiaruj ponownie arkusze według TS 500. Część reguł pochodziła z ACI 318, a teraz stosują one tekst TS 500:2000. Siła przebicia płyt przy słupach krawędziowych i narożnych z momentem była zaniżona o 16–35 %. Na końcach rygli ram strzemiona mogły mieć ponad dwukrotnie większy rozstaw, niż dopuszcza 8.1.6. Skręcanie od 48 do 100 % momentu rysującego mogło pozostać bez zbrojenia. Najmniejsza grubość płyt nie była sprawdzana. Zmieniają się też słupy, ściany, szerokości półek, zakotwienia, zakłady i ugięcia, miejscami na mniejszą ilość stali.", "Krytyczna", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-152", "Belki żelbetowe z obróconym przekrojem lub odwrócone (I ↔ J) w PRO miały zamienione zbrojenie górne i dolne, a były pokazywane jako spełniające. W belkach stalowych zamieniana była stężona półka. Zwymiaruj je ponownie.", "Krytyczna", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-153", "Odwrócenie pręta w PRO (I ↔ J) przenosiło jego stężenia na drugą półkę, obracało jego przekrój w przeciwną stronę, a przy mimośrodach wzdłuż pręta przesuwało obciążenia częściowe. Sprawdź ręcznie odwrócone pręty.", "Wysoka", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-154", "Zaprojektuj ponownie belki w arkuszach zbrojenia. Pręty podłużne, których skręcanie wymaga wokół strzemienia, były w tabeli przęseł i w raporcie obliczeń, ale brakowało ich na widokach, przekrojach, w modelu 3D, w planie cięcia i w zestawieniu stali. Pręty górne i dolne też nie obejmowały udziału skręcania. Tak samo brakowało zbrojenia przypowierzchniowego wysokich belek. Teraz są we wszystkich dokumentach, a stal górna i dolna przenosi razem zginanie i skręcanie. W przykładowym siedmiokondygnacyjnym budynku według CIRSOC 201 brakowało ich w 82 ze 126 przęseł.", "Krytyczna", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-155", "Zaprojektuj ponownie arkusze według ACI 318-19. Długość zakotwienia prętów z hakiem pochodziła z wydania 2014, które zachowuje CIRSOC 201. W wydaniu 2019 rośnie ona ze średnicą do potęgi 1,5, a tam, gdzie pręty leżą bliżej niż sześć średnic, jeszcze 1,6 raza. Dla gęsto ułożonych prętów od 20 mm podana długość była za mała: 64 cm dla pręta 32 mm, który wymaga 89 cm. W przykładowym budynku 30 ze 120 końców belek na słupach skrajnych nie spełniało ACI. Pręty 32 mm według CIRSOC 201-25 mają teraz jej współczynnik średnicy 1,15.", "Krytyczna", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-156", "W arkuszach zbrojenia kombinacja wiatrowa lub sejsmiczna z wypadkową poza fundamentem nie dawała mu momentu ani siły poprzecznej i była spełniona: dla 600 kN i 900 kN·m proponowano 1,80 m tam, gdzie potrzeba 3,50 m. Oblicz ponownie i sprawdź fundamenty.", "Krytyczna", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-157", "W arkuszach według CIRSOC 201 z projektowaniem sejsmicznym pręty ukośne belek sprzęgających wchodziły w każdą ścianę na 1,25 długości zakotwienia, a INPRES-CIRSOC 103 część II wymaga 1,50: pręt Ø20 był za krótki o 18 cm na każdym końcu. Zaprojektuj te ściany ponownie i wydaj ponownie ich rysunki.", "Wysoka", "Kolejne wydanie po 0.6.4"],
        ["SA-2026-158", "Według CIRSOC 201 i ACI 318-19 belki betonowe rozciągane wzdłuż osi otrzymywały większą nośność na zginanie, niż mają, ponieważ siły rozciągającej nie dzielono przez φ: o 1,7 % więcej przy rozciąganiu równym 30 % nośności prętów i o 7,5 % przy 80 %. Oblicz i zaprojektuj te projekty ponownie.", "Wysoka", "Kolejne wydanie po 0.6.4"],
      ]
    },
    {
      "k": "table",
      "caption": "Przypadki opisane w poszczególnych komunikatach: wartość poprawna i wartość podana przez Stabileo.",
      "head": [
        "Komunikat",
        "Przypadek",
        "Poprawna",
        "Podana",
        "Jednostka"
      ],
      "rows": [
        [
          "SA-2026-024",
          "Rama portalowa 6 × 4 m, obciążenie stałe 20 kN/m na belce, 15 kN wiatru, 1,2D + 1,6W, po edycji przy włączonych obliczeniach na bieżąco: reakcja pionowa stopy od strony nawietrznej",
          "65.61",
          "56.01",
          "kN"
        ],
        [
          "SA-2026-023",
          "Słup 30×30 cm, 6 Ø20 (trzy przy dolnej krawędzi), Nu = 100 kN: φMn przy ściskanej krawędzi z trzema prętami",
          "78.57",
          "101.57",
          "kN·m"
        ],
        [
          "SA-2026-013",
          "Wspornik z czterech powłok zakrzywionych, 4 × 1 × 0,2 m, 10 kN na końcu: mx w elemencie przy utwierdzeniu",
          "35.0",
          "0",
          "kN·m/m"
        ],
        [
          "SA-2026-014",
          "Rama przestrzenna z 10 prętów (frame3d-2), przenumerowana: mnożnik zniszczenia plastycznego",
          "176.47",
          "424.3",
          "—"
        ],
        [
          "SA-2026-015",
          "Maszt z odciągami 20 m, stalowy odciąg 1 cm², 5 kN na szczycie: siła w odciągu",
          "5.18",
          "4.34",
          "kN"
        ],
        [
          "SA-2026-011",
          "Belka podparta w 0, 4 i 8 m, podpora w 8 m narysowana jako utwierdzenie: ugięcie na tej podporze",
          "0",
          "-14.4",
          "mm"
        ],
        [
          "SA-2026-017",
          "Glina miękka c = 20 kPa, D = 1 m, z = 4 m: graniczny opór gruntu p_u",
          "124",
          "84",
          "kN/m"
        ],
        [
          "SA-2026-008",
          "Dwie postacie przy ω i 1,1ω: siła poprzeczna w podstawie względem wartości CQC",
          "1.00",
          "0.81",
          "—"
        ],
        [
          "SA-2026-007",
          "Słup krzyżowy 200×10 mm, 1,5 m: siła krytyczna",
          "2993",
          "5860",
          "kN"
        ],
        [
          "SA-2026-006",
          "Rama portalowa z momentami i siłami węzłowymi: przesuw",
          "0.92",
          "2.52",
          "mm"
        ],
        [
          "SA-2026-005",
          "Rygiel dachu dwuspadowego: siła podłużna u podstawy",
          "-56.67",
          "-41.67",
          "kN"
        ],
        [
          "SA-2026-019",
          "IPE 300 obustronnie utwierdzony, gradient temperatury 20 °C: moment na końcu",
          "14.04",
          "9.76",
          "kN·m"
        ],
        [
          "SA-2026-012",
          "Uplastyczniony wspornik 4 m, siła na końcu 1,2·Mp/L: moment w utwierdzeniu",
          "1012.5",
          "101250",
          "kN·m"
        ],
        [
          "SA-2026-016",
          "Półkolisty łuk 5 m w płaszczyźnie Y–Z, 40 odcinków: ugięcie w kluczu",
          "-7.29",
          "-6.18",
          "mm"
        ],
        [
          "SA-2026-018",
          "Walcowy wycinek MITC9 2×2 m, strzałka 0,2 m, stal, 50 mm, sztywny obrót 1 mrad: największe węzłowe naprężenie von Misesa",
          "0",
          "101",
          "MPa"
        ],
        [
          "SA-2026-020",
          "Wspornik 3D 4 m, N = 0,5·Np, siła na końcu: obciążenie przy pierwszym uplastycznieniu",
          "158.2",
          "182.7",
          "kN"
        ],
        [
          "SA-2026-009",
          "Cienka płyta zginana, ν = 0,3: sztywność względem wartości poprawnej",
          "1.000",
          "1.225",
          "—"
        ]
      ]
    },
    {
      "k": "h",
      "t": "SA-2026-021: minimalny wiatr na wiatach"
    },
    {
      "k": "p",
      "t": "Wiata (otwarta szopa, wiata samochodowa, zadaszenie) otrzymywała tylko ciśnienia netto z rysunków 2.4-4 do 2.4-7, prostopadłe do dachu. CIRSOC 102-2025 §2.1.5 wymaga też, aby siła wiatru działająca na budynek otwarty wynosiła co najmniej 0,75 kN/m² × Af, jako osobny poziomy przypadek obciążenia. Bez tego minimum przy wietrze wzdłuż kalenicy siła pozioma była zerowa, a w poprzek niej spadała poniżej minimum przy małych i umiarkowanych prędkościach. Każdy kierunek ma teraz taki przypadek obciążenia."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-021-free-roof-wind-minimum.md",
      "label": "SA-2026-021 w całości",
      "t": "Komunikat z pomiarami:"
    },
    {
      "k": "h",
      "t": "SA-2026-022: parcie gruntu równoważone przez obciążenie stałe"
    },
    {
      "k": "p",
      "t": "Przy obciążeniach H CIRSOC 101-2025 wymaga uwzględnienia efektów obciążeń, które nie działają. Kombinacji 0,9 D + 1,6 H i 1,2 D + 1,6 H nigdy nie generowano, więc tam, gdzie obciążenie stałe przeciwdziała parciu gruntu (wywrócenie lub przesunięcie ściany), efekt wychodził za mały. Są teraz generowane, niezależnie od tego, czy w modelu jest wiatr lub trzęsienie ziemi."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-022-earth-pressure-dead-load-resisting.md",
      "label": "SA-2026-022 w całości",
      "t": "Komunikat z przykładem:"
    },
    {
      "k": "h",
      "t": "SA-2026-023: słupy żelbetowe z nierównomiernym układem prętów"
    },
    {
      "k": "p",
      "t": "Momenty w punktach trafiają do sprawdzenia słupa jako wartości bezwzględne, ale nośność przy sile podłużnej i zginaniu względem jednej osi obliczano tylko dla jednego znaku, przy ściskanej górnej krawędzi. Przy 6, 10, 14, 18 lub 22 prętach moduł wymiarowania umieszcza dodatkowe pręty przy dolnej i prawej krawędzi, więc to jest znak korzystny: przy odwróconym momencie nośność jest mniejsza i nigdy jej nie sprawdzano. Słup 30×30 cm z 6 Ø20 przy ściskaniu 100 kN przenosi 101,57 kN·m w jedną stronę i 78,57 w drugą, a przechodził sprawdzenie dla Mu = 100 kN·m. Dotyczy to sprawdzenia słupów wg CIRSOC 201 przy zginaniu względem jednej osi (zbrojenia zapisanego w pręcie, modułu wymiarowania i ponownego sprawdzenia przez silnik); sprawdzenie przy zginaniu ukośnym już uwzględniało najniekorzystniejszą ćwiartkę."
    },
    {
      "k": "ul",
      "items": [
        "Jak sprawdzić, czy cię to dotyczy: model ma słupy żelbetowe sprawdzane wg CIRSOC 201, których pręty nie są symetryczne względem osi zginania: 6, 10, 14, 18 lub 22 pręty z modułu wymiarowania albo krawędzie wprowadzone ręcznie z różną liczbą prętów na przeciwległych krawędziach.",
        "Co zrobić: w wersji sprzed poprawki stosuj układy symetryczne (4, 8, 12, 16, 20 lub 24 pręty albo równe przeciwległe krawędzie) lub sprawdź słup także z prętami w odbiciu lustrzanym: miarodajna jest mniejsza z dwóch nośności.",
        "Stan: poprawiono w 0.4.0, działa na stabileo.com od 25 października 2026. Silnik oblicza oba znaki i przyjmuje słabszy; układy symetryczne dają dokładnie to samo co wcześniej."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-023-column-moment-sign.md",
      "label": "Pełny tekst SA-2026-023",
      "t": "Komunikat z przypadkiem testowym:"
    },
    {
      "k": "h",
      "t": "SA-2026-024: stopy fundamentowe, węzły, płyty i ściany wymiarowane na obciążenia bez współczynników"
    },
    {
      "k": "p",
      "t": "Gdy kombinacje były zdefiniowane, ale żadna nie była obliczona, stopy fundamentowe i węzły odczytywały wynik widoczny na ekranie, czyli wszystkie obciążenia ze współczynnikiem 1: były wymiarowane na obciążenia charakterystyczne zamiast na kombinacje obliczeniowe. Działo się tak przy włączonych obliczeniach na bieżąco (po edycji obliczane jest ponownie tylko „Wszystkie obciążenia”, gdy na ekranie jest widok pojedynczy) lub gdy obliczenie kombinacji się nie powiodło i zastępowało je obliczenie pojedyncze. W ramie portalowej pod 1,2D + 1,6W reakcja stopy wychodziła o 15% za mała; przy obciążeniu stałym i użytkowym o 29 do 38%. To samo działo się z płytami i ścianami, z optymalizatorem stali i przy pustej liście aktywnych kombinacji. Każde wymiarowanie odmawia teraz, podając powód, dopóki kombinacje nie zostaną obliczone."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-024-design-on-unfactored-results.md",
      "label": "Pełny tekst SA-2026-024",
      "t": "Komunikat z przykładem:"
    },
    {
      "k": "h",
      "t": "SA-2026-014: zniszczenie plastyczne 3D zależało od numeracji"
    },
    {
      "k": "p",
      "t": "Przy zginaniu ukośnym warunki, które zamykają przegub obracający się wstecz i ponownie otwierają zamknięty przegub wypchnięty poza powierzchnię plastyczności, mogły się zapętlać. Solwer kontynuował od stanu, w jakim zostawiła go kolejność elementów, i przepychał zamknięty przekrój przez powierzchnię plastyczności: ta sama konstrukcja po przenumerowaniu dawała mnożniki zniszczenia od 75,9 do 424,3, wobec certyfikowanej wartości 176,47. Analiza zatrzymuje się teraz w ostatnim spójnym stanie i podaje ten mnożnik jako oszacowanie dolne, z ostrzeżeniem, takie samo dla każdej numeracji. Dotyczy to analizy pushover 3D na karcie Pro."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-014-plastic-3d-element-order.md",
      "label": "Pełny tekst SA-2026-014",
      "t": "Komunikat z modelem testowym i wartością certyfikowaną:"
    },
    {
      "k": "h",
      "t": "SA-2026-011: podpora 3D zmieniona ze sprężystej na utwierdzenie"
    },
    {
      "k": "p",
      "t": "Zmiana typu podpory, która miała sprężyny, zachowywała ich stałe sprężystości. W trybie 3D były one przesyłane do solwera razem z więzią, a solwer traktował ten stopień swobody jako sprężysty: podpora narysowana jako utwierdzenie była obliczana jako sprężysta. Dotyczy to modeli obliczanych w trybie 3D, w tym modeli płaskich obliczanych w 3D; tryb 2D nie jest objęty."
    },
    {
      "k": "ul",
      "items": [
        "Jak sprawdzić, czy cię to dotyczy: podpora była najpierw sprężysta (lub miała stałe sprężystości), a potem została zmieniona na utwierdzenie, podporę przegubową nieprzesuwną lub przesuwną albo miała zaznaczony stopień swobody jako zablokowany. W wynikach ta podpora wykazuje niezerowe przemieszczenie lub obrót.",
        "Co zrobić: oblicz ponownie na stabileo.com modele 3D, w których podpory zmieniono ze sprężystych na sztywne, i porównaj wyniki w pobliżu tych podpór z tymi, które już wykorzystano.",
        "Stan: poprawiono na stabileo.com 20 października 2026. Każdy zablokowany stopień swobody jest obliczany jako zablokowany, także w projektach zapisanych wcześniej."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-011-springs-on-fixed-supports.md",
      "label": "Pełny tekst SA-2026-011",
      "t": "Komunikat z odtworzeniem błędu i modelem testowym:"
    },
    {
      "k": "h",
      "t": "SA-2026-013: momenty i naprężenia termiczne w powłokach zakrzywionych"
    },
    {
      "k": "p",
      "t": "Powłoki zakrzywione (czworokąty oznaczone jako zakrzywione) zgłaszały mx = my = mxy = 0 niezależnie od zginania, a pod obciążeniem temperaturą ich naprężenia zachowywały swobodne odkształcenie termiczne: powłoka mogąca swobodnie się rozszerzać zgłaszała E·α·ΔT/(1−ν), a utwierdzona nic. Aplikacja wysyłała też temperaturę zakrzywionego czworokąta jak dla płaskiego, a silnik ją pomijał: powłoka była analizowana bez ogrzania. Te wyniki odczytywały mapy warstwicowe powłok (także w eksportowanych rysunkach), tabela wyników i raport PDF w Pro oraz wymiarowanie płyt, gdy panel był zakrzywionym czworokątem; skoroszyt wyników i CSV już wcześniej zostawiały te momenty puste."
    },
    {
      "k": "ul",
      "items": [
        "Jak sprawdzić, czy cię to dotyczy: model ma zakrzywione czworokąty i korzystano z ich momentów (mapy warstwicowe, tabela lub raport Pro, wymiarowanie płyt) albo ma obciążenie temperaturą na zakrzywionym czworokącie.",
        "Co zrobić: uruchom ponownie te modele i powtórz każde wymiarowanie lub sprawdzenie, które odczytywało ich momenty lub naprężenia od temperatury. Do tego czasu modeluj powierzchnię płaskimi czworokątami (MITC4).",
        "Stan: poprawiono w 0.3.0, działa na stabileo.com od 21 października 2026."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-013-curved-shell-moments-and-thermal.md",
      "label": "Pełny tekst SA-2026-013",
      "t": "Komunikat ze wspornikiem testowym i przypadkami termicznymi:"
    },
    {
      "k": "h",
      "t": "SA-2026-017: krzywe gruntu w interakcji grunt–konstrukcja"
    },
    {
      "k": "p",
      "t": "Krzywe gruntu nie odpowiadały źródłom, na które się powoływały. Dla gliny miękkiej pomijano składnik J Matlocka (opór graniczny przy powierzchni za mały o jedną trzecią do połowy); dla piasku zawsze stosowano współczynnik cykliczny A = 0,9 i schodkową tabelę k; glina sztywna przeskakiwała z połowy do pełnego oporu przy y50 i spadała dalej do 70%. Krzywe t-z i q-z (tylko silnik i WASM) pomijały obwód pobocznicy i pole podstawy. Dotyczy to PRO → Zaawansowane → Interakcja grunt–konstrukcja. Panel pyta teraz o J i rodzaj obciążenia piasku, a silnik odrzuca krzywą bez wymaganej danej zamiast ją zakładać. Co zrobić: uruchom ponownie te modele i sprawdź ponownie ugięcia i momenty pali. Dla t-z i q-z sprawdź też ponownie osiadanie osiowe, tarcie na pobocznicy i opór pod podstawą."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-017-soil-curves.md",
      "label": "Pełny tekst SA-2026-017",
      "t": "Komunikat z wartościami przed poprawką i po niej dla każdej krzywej:"
    },
    {
      "k": "h",
      "t": "SA-2026-019: obciążenia temperaturą prętów"
    },
    {
      "k": "p",
      "t": "Silnik obliczał obciążenie termiczne każdego pręta z α = 12·10⁻⁶ /°C (wartością dla stali) i z wysokością zastępczego pełnego prostokąta, √(12·I/A). Dla IPE moment od gradientu wychodził o 30% za mały, a dla aluminium siła podłużna od temperatury prawie o połowę. Aplikacja kompensowała oba błędy od 7 października 2026, więc dotyczy to bezpośredniego użycia silnika lub jego API WASM oraz modeli termicznych obliczonych w aplikacji przed tą datą."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-019-frame-thermal-alpha-depth.md",
      "label": "Pełny tekst SA-2026-019",
      "t": "Komunikat z przypadkami testowymi:"
    },
    {
      "k": "h",
      "t": "SA-2026-012: siły w prętach w analizie nieliniowej materiałowo"
    },
    {
      "k": "p",
      "t": "Po uplastycznieniu pręta solwer równoważył obciążenia ze zredukowaną sztywnością, ale podawał siły obliczone ze sztywnością sprężystą. Przemieszczenia i reakcje były poprawne; siły w prętach i wykorzystanie nie: we wsporniku podany moment był 100 razy większy od rzeczywistego. Ten solwer jest dostępny tylko z silnika lub jego API WASM: żaden ekran aplikacji go nie wywołuje, więc wyniki uzyskane na stabileo.com nie są objęte."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-012-material-nonlinear-member-forces.md",
      "label": "Pełny tekst SA-2026-012",
      "t": "Komunikat ze wspornikiem testowym:"
    },
    {
      "k": "h",
      "t": "SA-2026-016: osie przekroju w prawie pionowych odcinkach łuku"
    },
    {
      "k": "p",
      "t": "Proste odcinki łuku przyjmowały domyślne osie lokalne prostego pręta, które dla pręta odchylonego od pionu o mniej niż 2,56° przyjmują globalną oś X jako odniesienie. W przykładzie porównawczym łuku w płaszczyźnie Y–Z obracało to przekrój prawie pionowych odcinków przy wezgłowiach o 90°: Iy i Iz były tam zamienione. W półkolu z 40 odcinków w płaszczyźnie Y–Z ugięcie w kluczu wychodziło o 15% za małe. Dotyczy to zakrzywionych belek silnika i łuków narysowanych narzędziem łuku na karcie Pręty (PRO), gdy odcinek jest prawie pionowy; krzywe w rzucie nie są objęte. Łuki zapisane wcześniej otrzymują poprawione osie przy otwarciu projektu."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-016-curved-member-axes.md",
      "label": "Pełny tekst SA-2026-016",
      "t": "Komunikat z łukiem testowym:"
    },
    {
      "k": "h",
      "t": "SA-2026-015: siła w cięgnach z ciężarem własnym"
    },
    {
      "k": "p",
      "t": "Analiza cięgien używała modułu Ernsta, stycznej do prawa cięciwy cięgna zwisającego pod ciężarem własnym, tak jakby był sieczną od prostej cięciwy. Zwis pochłania długość cięciwy, więc cięgno potrzebuje dla danego wydłużenia większej siły niż EA·ε, a nie mniejszej. Tam, gdzie siłę w cięgnie wyznacza sama równowaga, siła była poprawna; tam, gdzie cięgno dzieli obciążenie z innymi prętami (maszt z odciągami, cięgno stężające ramę), cięgno dostawało za małą siłę, a sąsiednie pręty za dużą: w maszcie testowym 4,34 kN zamiast 5,18 kN, a przy mniejszych obciążeniach iteracja nie była zbieżna. W aplikacji dotyczy to modeli 3D z prętami o zachowaniu „cięgno”, których materiał ma gęstość. Tutaj ε = (Lch − L₀)/L₀ używa cięciwy między końcami Lch i długości nienaprężonej L₀. Odkształcenie materiału jest mierzone wzdłuż cięgna."
    },
    {
      "k": "ul",
      "items": [
        "Jak sprawdzić: model ma pręty o zachowaniu „cięgno”, ich materiał ma gęstość. Sprawdź przemieszczenia cięgna i węzłów podpartych, nawet gdy cięgno jest jedyną drogą przekazywania obciążenia.",
        "Co zrobić: niezależnie zweryfikuj miarodajne siły w cięgnach i zakotwieniach z uwzględnieniem ciężaru własnego cięgna. Uruchom analizę ponownie w poprawionej wersji.",
        "Stan: poprawiono w 0.3.0. Analiza cięgien rozwiązuje teraz samo prawo cięciwy iteracją Newtona."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-015-cable-tension-chord-law.md",
      "label": "Pełny tekst SA-2026-015",
      "t": "Komunikat z masztem testowym i jego rozwiązaniem zamkniętym:"
    },
    {
      "k": "h",
      "t": "SA-2026-018: powłoki MITC9 na geometrii zakrzywionej"
    },
    {
      "k": "p",
      "t": "Element MITC9 jest płaski: rzutuje swoje dziewięć węzłów na jedną płaszczyznę. Gdy węzły środkowe boków lub węzeł centralny leżały poza tą płaszczyzną (każda zakrzywiona siatka MITC9), w rzutowaniu brakowało poprawki sztywnego łącznika z MITC4, więc sztywny obrót odkształcał element: zakrzywiona siatka stawiała opór obrotom swoich elementów i zgłaszała dla nich naprężenia (101 MPa na wycinku testowym obróconym o 1 mrad). Ten element jest używany tylko z silnika lub jego API WASM: aplikacja nie tworzy elementów dziewięciowęzłowych, więc wyniki uzyskane na stabileo.com nie są objęte."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-018-mitc9-curved-rigid-motion.md",
      "label": "Pełny tekst SA-2026-018",
      "t": "Komunikat z wycinkiem testowym i półkulą:"
    },
    {
      "k": "h",
      "t": "SA-2026-020: powierzchnia plastyczności w analizie nieliniowej materiałowo 3D"
    },
    {
      "k": "p",
      "t": "W 2D pręt uplastycznia się, gdy (N/Np)² + |M|/Mp przekracza 1. W 3D solwer używał (N/Np)² + (My/Mpy)² + (Mz/Mpz)², z kwadratami stosunków momentów, więc przy sile podłużnej lub zginaniu względem obu osi pręt 3D uplastyczniał się później niż ten sam pręt w 2D, a podawane wykorzystanie było za małe: przy N = 0,5·Np obciążenie przy pierwszym uplastycznieniu wychodziło o 15% za duże. 3D używa teraz (N/Np)² + |My|/Mpy + |Mz|/Mpz, co przy zginaniu względem jednej osi daje powierzchnię 2D. Ten solwer jest dostępny tylko z silnika lub jego API WASM: żaden ekran aplikacji go nie wywołuje, więc wyniki uzyskane na stabileo.com nie są objęte."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-020-material-nonlinear-3d-yield-surface.md",
      "label": "Pełny tekst SA-2026-020",
      "t": "Komunikat z przypadkami testowymi:"
    },
    {
      "k": "h",
      "t": "SA-2026-008: siła poprzeczna w podstawie i udział modalny w analizie spektralnej"
    },
    {
      "k": "p",
      "t": "Przy regule CQC podawana siła poprzeczna w podstawie była nadal łączona regułą SRSS. Modalne siły poprzeczne w podstawie w jednym kierunku mają ten sam znak, więc CQC daje więcej niż SRSS: przy dwóch bliskich postaciach podawana wartość była o 19% za mała. Współczynniki udziału pomijały też masę, którą konsystentna macierz mas sprzęga z podporami, co zaniżało odpowiedź w modelach z małą liczbą elementów na słup."
    },
    {
      "k": "ul",
      "items": [
        "Jak sprawdzić, czy cię to dotyczy: wykonano analizę spektralną z CQC i wykorzystano podaną siłę poprzeczną w podstawie (na przykład do przeskalowania jej do statycznej siły poprzecznej w podstawie) albo użyto masy konsystentnej przy słupach z jednego lub dwóch elementów.",
        "Co zrobić: oblicz ponownie modele, których to dotyczy, na stabileo.com i porównaj z wynikami, które już wykorzystano. Obejście podane w tym komunikacie przed poprawką nie ma już zastosowania.",
        "Stan: poprawiono na stabileo.com 21 października 2026."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-008-spectral-combination.md",
      "label": "Pełny tekst SA-2026-008",
      "t": "Komunikat z obiema usterkami opisanymi osobno:"
    },
    {
      "k": "h",
      "t": "SA-2026-007: wyboczenie skrętne i giętno-skrętne w 3D"
    },
    {
      "k": "p",
      "t": "Sztywność geometryczna prętów 3D miała tylko składniki zginania: bez składnika Wagnera i bez sprzężenia ze środkiem ścinania. Wyboczenie skrętne i giętno-skrętne nigdy się nie pojawiało, a zamiast niego podawana była siła krytyczna Eulera. Dla słupa krzyżowego podana siła była o 96% wyższa od miarodajnej."
    },
    {
      "k": "ul",
      "items": [
        "Jak sprawdzić, czy cię to dotyczy: używano mnożnika wyboczeniowego 3D lub efektu P-Delta 3D dla konstrukcji z otwartymi przekrojami cienkościennymi o małej sztywności skrętnej: krzyżowymi, z pojedynczych lub podwójnych kątowników, teowymi, ceowymi. Bisymetryczne dwuteowniki, w których miarodajne jest wyboczenie giętne, nie są objęte. Niezależnie obliczona nośność na wyboczenie skrętne (CIRSOC 301 E.4) nie jest objęta. Uruchom ponownie dotknięte analizy P-Delta 3D i każde sprawdzenie korzystające z sił obliczeniowych w ich prętach.",
        "Co zrobić: oblicz ponownie modele, których to dotyczy, na stabileo.com i porównaj z wynikami, które już wykorzystano. Obejście podane w tym komunikacie przed poprawką nie ma już zastosowania.",
        "Stan: poprawiono na stabileo.com 21 października 2026."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-007-torsional-buckling.md",
      "label": "Pełny tekst SA-2026-007",
      "t": "Komunikat z rozwiązanym przykładem słupa krzyżowego:"
    },
    {
      "k": "h",
      "t": "SA-2026-006: model płaski obliczany w 3D z momentami węzłowymi"
    },
    {
      "k": "p",
      "t": "Model płaski obliczany solwerem 3D leży w płaszczyźnie X–Z, gdzie obrót w płaszczyźnie jest obrotem względem −Y. Momenty węzłowe i wymuszone obroty powinny były zmienić znak, a nie zmieniały, więc działały jak swoje lustrzane odbicie. W połączeniu z siłami mogą się sumować zamiast znosić."
    },
    {
      "k": "ul",
      "items": [
        "Jak sprawdzić, czy cię to dotyczy: model jest płaski (wszystkie węzły w jednej płaszczyźnie), został obliczony w trybie 3D i ma momenty węzłowe lub wymuszone obroty podpór. Sprężyny obrotowe nie są objęte.",
        "Co zrobić: oblicz ponownie modele, których to dotyczy, na stabileo.com i porównaj z wynikami, które już wykorzystano. Obejście podane w tym komunikacie przed poprawką nie ma już zastosowania.",
        "Stan: poprawiono na stabileo.com 21 października 2026."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-006-mirrored-moments-2d-in-3d.md",
      "label": "Pełny tekst SA-2026-006",
      "t": "Komunikat z trzema przypadkami testowymi:"
    },
    {
      "k": "h",
      "t": "SA-2026-005: siła podłużna w ukośnych prętach 2D"
    },
    {
      "k": "p",
      "t": "Moduł budujący obciążenia 2D przenosił składową obciążenia wzdłuż ukośnego pręta do jego węzłów końcowych. Reakcje i przemieszczenia były poprawne, ale pręt nie widział tego obciążenia w przęśle, więc jego siła podłużna pozostawała stała, równa średniej z rzeczywistych wartości na końcach: o 26% za mała u podstawy rygla. Tej wartości używały wykres, inspektor, raport, eksport do Excela i wymiarowanie. Moment skupiony przyłożony na pręcie był też pomijany, gdy model płaski obliczano w 3D."
    },
    {
      "k": "ul",
      "items": [
        "Jak sprawdzić, czy cię to dotyczy: model 2D obliczony od 25.09.2026 z prętami ukośnymi (rygle, schody, stężenia, łuki rysowane odcinkami) z obciążeniami rozłożonymi, skupionymi lub ciężarem własnym, które mają składową wzdłuż pręta; albo model płaski z momentem skupionym na pręcie obliczony w 3D. Najbardziej narażone są pręty wymiarowane na ściskanie.",
        "Co zrobić: oblicz ponownie modele, których to dotyczy, na stabileo.com i porównaj z wynikami, które już wykorzystano. Obejście podane w tym komunikacie przed poprawką nie ma już zastosowania.",
        "Stan: poprawiono na stabileo.com 21 października 2026."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-005-inclined-member-loads.md",
      "label": "Pełny tekst SA-2026-005",
      "t": "Komunikat z ryglem i prętem 3-4-5:"
    },
    {
      "k": "h",
      "t": "Poprawione 19 października 2026"
    },
    {
      "k": "ul",
      "items": [
        "SA-2026-009: element bryłowo-powłokowy SHB8 był o 22% za sztywny przy zginaniu cienkiej płyty (blokada grubościowa od efektu Poissona), więc zaniżał ugięcia o około 18%. Sprawdź ponownie wnioski dotyczące ugięć i drgań dla modeli z płytami bryłowo-powłokowymi obliczonych przed tą datą; MITC4, MITC9, DKT i powłoka zakrzywiona nie były objęte.",
        "SA-2026-010: certyfikat analizy spektralnej mógł przepuszczać wyniki nieskończone (NaN). Liczby były widocznie nieprawidłowe; błędne było zapewnienie o weryfikacji. Nic nie wymaga ponownego sprawdzenia, chyba że przekazany wynik zawierał wartości nieskończone."
      ]
    },
    {
      "k": "h",
      "t": "Poprawione w wersji 0.2.0"
    },
    {
      "k": "p",
      "t": "Wersja 0.2.0 z 18 października 2026 poprawiła cztery komunikaty wydane wstecznie. Wszystkie dotyczą projektów obliczonych przed 17 października 2026, a zalecenie jest takie samo dla każdego: wygeneruj ponownie obciążenia i kombinacje, oblicz model i przejrzyj sprawdzenia wymiarowania oraz sprawdź ponownie każdy dokument wydany na podstawie wcześniejszej wersji."
    },
    {
      "k": "ul",
      "items": [
        "SA-2026-001: generowane kombinacje i obciążenia wg CIRSOC 101, 102 i 103 po stronie niebezpiecznej (w jednym przykładzie siła podłużna w słupie była o 29% za mała).",
        "SA-2026-002: sprawdzenia betonu wg CIRSOC 201 i ACI 318 zawyżały nośność (φMn do 18% za duże).",
        "SA-2026-003: sprawdzenia stali, kształtowników giętych na zimno i połączeń zawyżały nośność (ścinanie środnika do 60% za duże).",
        "SA-2026-004: analizy, które pomijały część modelu (analiza w dziedzinie czasu z ruchem podłoża traciła do połowy obciążenia sejsmicznego; zniszczenie plastyczne 3D do 2,3 raza po stronie niebezpiecznej)."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/README.md",
      "label": "Wszystkie komunikaty",
      "t": "Pełna lista z każdym komunikatem, jego poprawką i ważnością:"
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Jak znaleźliśmy te usterki i czego żadna weryfikacja nie może zagwarantować:"
    }
  ]
};

export default body;
