import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Hogyan mondják az Ön országában? Regionális nyelvváltozatok a Stabileóban",
  "excerpt": "A beton Buenos Airesben hormigón, Limában concreto. A Stabileóban mostantól a nyelv mellett kiválaszthatja országa változatát, és közzétesszük a mögötte álló szójegyzéket, amelyet az egyes országok hivatalos dokumentumaiból állítottunk össze.",
  "blocks": [
    {
      "k": "p",
      "t": "A Stabileo tizenegy nyelven beszél, de egy nyelvet nem mindenhol beszélnek ugyanúgy. Egy Buenos Aires-i terv hormigónt, plateát és columnát mond; egy limai concretót, losa de cimentaciónt és columnát; egy madridi hormigónt, losa de cimentaciónt és pilart. Aki Londonban tervez, storey-t és centre-t ír, aki Chicagóban, story-t és centert. Ettől a verziótól kiválaszthatja országa változatát, és a program úgy nevezi meg a dolgokat, ahogy ott nevezik őket."
    },
    {
      "k": "img",
      "base": "language-variant-settings",
      "w": 1600,
      "h": 942,
      "alt": "A Stabileo beállítási panelje: az Általános szakaszban a nyelvválasztó Españolt mutat, tőle jobbra pedig nyitva van a változatválasztó hét országgal, mindegyik a zászlajával: Argentína (alapértelmezett), Uruguay, Chile, Peru, Kolumbia, Mexikó és Spanyolország.",
      "caption": "A változatválasztó a nyelvtől jobbra található, a beállításokban és a felső sávban. Csak azoknál a nyelveknél jelenik meg, amelyeknek vannak változatai.",
      "cutout": true
    },
    {
      "k": "h",
      "t": "Hogyan választható ki"
    },
    {
      "k": "ul",
      "items": [
        "Nyissa meg a beállításokat, Általános szakasz. A nyelvtől jobbra van egy második választó az adott nyelv országaival, mindegyik a zászlajával. Ugyanez a választó a felső sávban is ott van a nyelv mellett.",
        "A spanyolnak hét változata van: Argentína, ez az alapértelmezett, Uruguay, Chile, Peru, Kolumbia, Mexikó és Spanyolország. Az angolnak öt: az Egyesült Államok, ez az alapértelmezett, az Egyesült Királyság, Kanada, India és Ausztrália. A portugálnak kettő: Brazília, ez az alapértelmezett, és Portugália.",
        "A dolgok neve változik: hormigón vagy concreto, platea vagy losa de cimentación, brit vagy amerikai helyesírás, ficheiro vagy arquivo. A számok, a mértékegységek, a szabványok és az eredmények nem változnak.",
        "A választást nyelvenként megjegyzi a program. Ha még soha nem választott, a Stabileo a böngészője által kért országgal indul, és ha az nincs a listán, az alapértelmezett változattal."
      ]
    },
    {
      "k": "h",
      "t": "Országok közötti szójegyzék"
    },
    {
      "k": "glossary",
      "t": "Válasszon nyelvet, és fogalomról fogalomra megnézheti, melyik szót használja az egyes országok. A kiemelt szó az, amely eltér attól, amit a legtöbb ország mond; alatta további használatos szavak állnak.",
      "main": "Fő különbségek",
      "secondary": "Kisebb különbségek",
      "concept": "Fogalom",
      "sources": "Források országonként",
      "words": "megszámolt szó",
      "suggest": "Javasoljon egy szót az országából",
      "codes": "szabvány",
      "site": "építési dokumentum"
    },
    {
      "k": "note",
      "t": "A gondolatjel azt jelenti, hogy az eddig összegyűjtött dokumentumok egyik jelöltet sem használják. Ez nem jelenti azt, hogy a fogalomnak ott nincs neve: éppen ezeken a helyeken van szükségünk segítségre."
    },
    {
      "k": "h",
      "t": "Hogyan állítottuk össze"
    },
    {
      "k": "p",
      "t": "Minden országból két rétegben gyűjtöttünk hivatalos dokumentumokat: először a tervezési szabványokat, amelyek kifejezései a terveken és a statikai számításokban kötelezők; aztán a nyilvános műszaki leírásokat, ajánlati dokumentációkat és árjegyzékeket, amelyekben az építkezés mindennapi szókincse jelenik meg, amelyet a szabványok nem használnak. Kinyertük a szöveget, és minden jelölt kifejezést országonként megszámoltunk, 100 000 szavanként előforduló számban. Egy kifejezés akkor nyer egy országban, ha uralja a hivatalos forrásait, és egyetlen másodlagos forrás sem mond neki ellent."
    },
    {
      "k": "table",
      "caption": "Az eddig megszámolt dokumentumok",
      "head": [
        "Nyelv",
        "Országok",
        "Dokumentumok",
        "Szavak"
      ],
      "rows": [
        [
          "Spanyol",
          "7",
          "31",
          "1 869 528"
        ],
        [
          "Angol",
          "5",
          "8",
          "388 018"
        ],
        [
          "Portugál",
          "2",
          "8",
          "155 474"
        ],
        [
          "Francia",
          "3",
          "4",
          "123 225"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Jelentést váltó szavak"
    },
    {
      "k": "ul",
      "items": [
        "A zuncho az argentin CIRSOC-ban a spirálvasalás, Spanyolországban pedig egy falazott fal koszorúja.",
        "A solera Chilében a szegélykő, Peruban a koszorú, Spanyolországban pedig a talajon fekvő padlólemez.",
        "A first floor az Egyesült Államokban és Kanadában a földszint, az Egyesült Királyságban pedig a fölötte lévő szint.",
        "A franciában a franciaországi, szenegáli és burkina fasói dokumentumok szinte a teljes szakszókincset megosztják, ezért az alkalmazás egyelőre egyetlen franciát tart meg. A különbségek néhány építési szóban vannak, például a betonblokkban vagy az ereszcsatornában."
      ]
    },
    {
      "k": "h",
      "t": "Ami még hiányzik, és hogyan segíthet"
    },
    {
      "k": "p",
      "t": "Néhány ország még gyengén lefedett. Uruguaynak nincs szabadon hozzáférhető tervezési szabványa, ezért kifejezései építési dokumentumokból származnak; Peru szabványainak 2019-es tervezeteire támaszkodik; Mexikónál még hiányzik a betonszabvány; Québecből és a portugál nyelvű Afrikából pedig még nincs dokumentum. A szakmák és a szerszámok, például a kőműves, a pallér vagy a vasszerelő, alig fordulnak elő hivatalos dokumentumokban."
    },
    {
      "k": "p",
      "t": "Ha az Ön országában másképp mondják, használja a szójegyzék alatti gombot. Minden javaslatot legalább két független forrással vetünk össze, mielőtt az alkalmazásba kerül, és a szójegyzék minden verzióval frissül."
    },
    {
      "k": "link",
      "slug": "building-codes-worldwide",
      "t": "Hogyan kezeli a Stabileo az egyes országok szabványait:"
    }
  ]
};

export default body;
