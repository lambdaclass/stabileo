import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "A JEPA világmodell nem mutatott következetes előnyt a fizikával szemben, ha az ellenőrzés olcsó és pontos",
  "excerpt": "Betanítottunk egy JEPA világmodellt, hogy segítsen acél tetőszerkezetek rácsos tartóit tervezni. Egy egyszerű fizikai becslés és egy gyors solver nagyjából ugyanolyan jó volt. Mit próbáltunk ki, mi működött, és hol segíthet még a tanulás.",
  "blocks": [
    {
      "k": "p",
      "t": "A JEPA (joint embedding predictive architecture) arra tanít egy hálózatot, hogy a következő állapot belső leképezését jósolja meg, ne minden részletét. Arra voltunk kíváncsiak, segíthet-e egy így tanított modell könnyebb acéltetőket tervezni. A próbáinkban kissé javított néhány jóslaton, de nem találtunk következetes előnyt az egyszerű fizikával vagy a közvetlen tanulással szemben. A kutatást archiváltuk, és a kódjából semmi sincs a Stabileóban."
    },
    {
      "k": "img",
      "base": "blog/jepa-design-path",
      "w": 1600,
      "h": 1000,
      "alt": "Vonaldiagram a beépített acél tömegéről kilogrammban, egy tetőtartópár 16 módosítása után. 9031 kg-ról indul, a 6. módosításnál 9417 kg-mal éri el a csúcsát, és 8847 kg-nál ér véget.",
      "caption": "Egy rögzített tervezési út: beépített acél (kg) minden módosítás után. Előbb nehezebbé kell válnia, mielőtt könnyebb lesz. Szintetikus terhek."
    },
    {
      "k": "h",
      "t": "A kérdés"
    },
    {
      "k": "p",
      "t": "Egy tervezési keresés sok apró módosítást próbál ki egy szerkezeten: vastagabb csövet, eggyel kevesebb merevítést. Minden módosítást ellenőrizni kell. Ha egy tanított modell meg tudja jósolni az eredményt, a keresés a legjobb jelöltekre fordíthatja az ellenőrzéseit. Ez csak akkor éri meg, ha a jóslat jobb annál, amit az egyszerű fizika már megad, vagy ha az ellenőrzés drága."
    },
    {
      "k": "h",
      "t": "Hogyan próbáltuk ki"
    },
    {
      "k": "ul",
      "items": [
        "A szerkezetek rácsostartó-párokból álló szintetikus acéltetők voltak, generált terhekkel.",
        "A JEPA modell egy fizikai becslés javítását tanulta meg. Összevetettük magával a becsléssel, és ugyanezzel a javítással, amelyet JEPA nélkül, közvetlenül a hibán tanítottunk.",
        "A teszttetők kimaradtak a tanításból.",
        "A JEPA összehasonlításban a Stabileo Rustban írt solvere függetlenül újraszámolta a végső választásokat. A többi tanulmány más ellenőrzéseket használt, ezeket a jelentéseik írják le."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/tree/research/jepa-trusses-2026-12/AI",
      "label": "Archivált kutatás",
      "t": "A kódot, az adatokat és az eredményeket egy címke alatt archiváltuk, és nem tartjuk karban:"
    },
    {
      "k": "h",
      "t": "A jóslatok alig javultak"
    },
    {
      "k": "p",
      "t": "A téves megfelelés a veszélyes hiba: a jóslat szerint a terv megfelel, a solver szerint nem. 653 280 módosításkombináción a JEPA 7101 esetről 6924 esetre csökkentette a téves megfeleléseket. Ugyanez a javítás közvetlenül tanítva 6907 esetre csökkentette. Mindkettő valamivel több megfelelő tervet is elutasított."
    },
    {
      "k": "table",
      "caption": "Téves jóslatok 653 280 kombináción",
      "head": [
        "Jóslat",
        "Téves megfelelés",
        "Téves elutasítás"
      ],
      "rows": [
        [
          "Csak fizika",
          "7101",
          "1743"
        ],
        [
          "Fizika + közvetlen javítás",
          "6907",
          "1779"
        ],
        [
          "Fizika + JEPA javítás",
          "6924",
          "1831"
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/HYBRID.md#twelve-decisions-with-known-optima",
      "label": "Hibrid tanulmány",
      "t": "A teljes összehasonlítás a kontrollokkal:"
    },
    {
      "k": "h",
      "t": "A kifinomultabb keresések sem segítettek"
    },
    {
      "k": "p",
      "t": "96 új tetőn, egy közös előkészítő szakasz után, minden keresés tetőnként további 32 jelöltet ellenőrizhetett. Két keresés ugyanazokat a JEPA jóslatokat használta: egy fakeresés (PUCT, az AlphaZero által is használt fajta) és egy legjobbat-először keresés, amely mindig a legígéretesebb jelöltet veszi. A fa 1-szer nyert, 75-ször döntetlent ért el, és 20-szor veszített. A legjobbat-először keresés átlagosan 789,02 kg megvásárolt acélt takarított meg a JEPA jóslataival, és 789,44 kg-ot csak fizikával. Egy korábbi, 16 ellenőrzéses próbában a JEPA kicsivel többet takarított meg a fizikánál, 561,08 kg-ot 559,27 kg-mal szemben, de egy összekevert célértékeken tanított kontroll ugyanennyit takarított meg."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/HYBRID.md#switching-to-the-tree-when-progress-stalls",
      "label": "A fakeresés és a legjobbat-először eredményei",
      "t": "A 96 tető, módszerenként:"
    },
    {
      "k": "p",
      "t": "Egy másik tanulmányban, 96 új tartópáron, a keresés egyszerre egy merevítést adott hozzá vagy vett el, legfeljebb három további merevítéssel. Az a tervező egy stratégiát tanult meg, és nem használt JEPA-t. 48 kipróbált elrendezés után egy egyszerű szabály átlagosan kicsivel több acélt takarított meg: a nagyobb átlós cső felőli végen kell kezdeni. 24 és 32 elrendezés után a tanított tervező vezetett. A szabályt úgy találtuk meg, hogy megnéztük, mit csinál a tanult stratégia."
    },
    {
      "k": "table",
      "caption": "Páronként átlagosan megtakarított beépített acél, 48 kipróbált elrendezés után",
      "head": [
        "Módszer",
        "Megtakarítás (kg)"
      ],
      "rows": [
        [
          "Egyszerű szabály",
          "57,95"
        ],
        [
          "Tanított tervező",
          "56,66"
        ],
        [
          "Tanított fakeresés",
          "48,26"
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/REWIRE.md#what-the-learned-search-contributed",
      "label": "Merevítési tanulmány",
      "t": "Hogyan mozognak a merevítések, és mennyibe került az egyes keresés:"
    },
    {
      "k": "h",
      "t": "Ami működött"
    },
    {
      "k": "p",
      "t": "Hagyni, hogy a terv előbb nehezebb legyen. Egy korábbi próbában, 160 tartópáron, legfeljebb két további merevítéssel, 43 párt lehetett javítani. Ezek közül 42-nél minden megfelelő út a könnyebb tervhez először acélt adott hozzá. Ez a mi egyrudas lépéseinkre és méretezési eljárásunkra igaz."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/REWIRE.md",
      "label": "Előbb nehezebb, később könnyebb",
      "t": "Az utak és a csúcsaik:"
    },
    {
      "k": "p",
      "t": "Pontos keresés jó sorrendben. Egy 30 m-es csarnoknál 33 merevítési elrendezést rendeztünk tömeg szerint, és először a szélszívást vizsgáltuk. A keresés ugyanazt a legkönnyebb, a globális kihajlási ellenőrzésünknek megfelelő elrendezést találta meg, mint az összes kipróbálása, 66 helyett 6 megoldással. A medián idő 1356 ms-ról 97 ms-ra csökkent. Nem használ neurális hálózatot. Egy külön rúdszilárdsági ellenőrzés később kizárta ezt az elrendezést, ezért egy valódi keresésnek ezt az ellenőrzést is tartalmaznia kell."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/shed/SPATIAL.md",
      "label": "A csarnok merevítésének keresése",
      "t": "Az elrendezések és az idők:"
    },
    {
      "k": "p",
      "t": "Sok tető acéljának közös beszerzése. A 12 m-es csövek megosztása 1000 tető között 239,9 t-val csökkentette a rendelést a külön rendelésekhez képest, és a 16 tetős csoportok e megtakarítás 74%-át megtartották. A tartalék számít. Ebben a futtatásban az 5%-kal nagyobb teherre való átméretezés 10 088,9 t-ra emelte a közös rendelést, szemben az eredeti külön rendelések 10 089,6 t értékével. Ez szinte a teljes megtakarítást felemésztette."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/FLEET.md",
      "label": "Közös rendelések tanulmánya",
      "t": "A rendelések csoportméret szerint és az 5%-os próba:"
    },
    {
      "k": "p",
      "t": "Tanulás a kihajlás közelében. Egy későbbi tanulmányban egy másik hálózat egy erősebb fizikai modellt javított. Ez nem JEPA. A kihajláshoz közeli tetőknél 1,388%-ról 0,427%-ra csökkentette a megfelel vagy nem felel meg jóslatok hibáit. Tetőnként 12 teljes ellenőrzéssel ettől a tervek nem lettek mérhetően könnyebbek. Későbbi elemzésünk arra utal, hogy maguk az ellenőrzések javítják ki a jóslatokat."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/shed/EDIT_WORLD.md#results",
      "label": "Módosítássorozatok és kihajlás",
      "t": "Mindkét eredmény az intervallumaival:"
    },
    {
      "k": "h",
      "t": "Korlátok"
    },
    {
      "k": "ul",
      "items": [
        "A legtöbb rudat mindkét végén csuklósnak, csak normálerőt viselőnek modelleztük. Egy csarnokmodell folytonos öveket használt, egy tanulmány pedig közelítőleg figyelembe vette a kapcsolatok hajlékonyságát.",
        "A számítás lineáris. Tartalmaz lineáris kihajlási tényezőt, de nemlineáris viselkedést nem.",
        "Egyetlen terv sem kapott teljes szabványos ellenőrzést, kapcsolattervezést vagy építési fázisokra vonatkozó számítást.",
        "A tetők és a terhek szintetikusak. Az eredmények ezekre a generátorokra és ezekre az ellenőrzésszámokra érvényesek."
      ]
    },
    {
      "k": "note",
      "t": "Ezek a tervek kutatási példák. Ne használja őket gyártáshoz vagy építéshez."
    },
    {
      "k": "h",
      "t": "Hol segíthet egy ilyen modell"
    },
    {
      "k": "p",
      "t": "Ezeknek a tetőknek a statikai ellenőrzése ezredmásodpercekig tart, és a modellre nézve pontos, így egy jóslat keveset takaríthat meg. Úgy gondoljuk, a tanulásnak ott van több esélye, ahol az ellenőrzés lassú, vagy a valós szerkezet bizonytalan. Ezeket az eseteket nem próbáltuk ki:"
    },
    {
      "k": "ul",
      "items": [
        "Nemlineáris és szeizmikus időtörténeti számítás, ahol minden futtatás lassú.",
        "Szerkezetek állapotfigyelése, ahol az érzékelők sok adatot és kevés károsodási példát adnak."
      ]
    },
    {
      "k": "p",
      "t": "A merevítéskeresés és a közös darabolás visszatérhet a Stabileo funkciójaként, a Rust motorra újraépítve, szabványos ellenőrzésekkel. Addig az archívumban maradnak."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Hogyan ellenőrizzük a solver eredményeit:"
    }
  ]
};

export default body;
