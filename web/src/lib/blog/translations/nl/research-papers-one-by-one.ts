import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "De 19 onderzoeksartikelen van Stabileo, één voor één uitgelegd",
  "excerpt": "We publiceerden 19 artikelen over constructiemechanica: meer dan 500 pagina’s, gecontroleerd met bewijzen in Lean 4, met 149 geregistreerde aardbevingen en in één geval met de rekenkern van Stabileo. Hier staat elk in een paar woorden, met de link naar het volledige artikel.",
  "blocks": [
    {
      "k": "p",
      "t": "Op 5 december publiceerden we de 19 artikelen waaraan Federico Carrone, Bautista Chesta en Diego Kingston, van de ingenieursfaculteit van de Universiteit van Buenos Aires en van Stabileo, werkten. Ze zijn vrij toegankelijk onder CC BY 4.0, en elk heeft een eigen Zenodo-record met de pdf, de code en de gegevens om het na te rekenen. In dit bericht stellen we ze één voor één voor, in een paar woorden, zodat iedereen het artikel vindt dat hem of haar interesseert."
    },
    {
      "k": "img",
      "base": "blog/research-papers-one-by-one",
      "w": 1600,
      "h": 720,
      "alt": "Negentien kaarten, genummerd van 01 tot 19 in twee rijen, elk met de hoofdfiguur van het artikel; kaart 04 is rood gemarkeerd.",
      "caption": "De 19 artikelen, elk met de hoofdfiguur. Artikel 04 is het artikel dat op de solver van Stabileo draaide."
    },
    {
      "k": "h",
      "t": "Hoe omvangrijk ze zijn"
    },
    {
      "k": "p",
      "t": "Samen tellen de 19 artikelen 441 manuscriptpagina’s en 79 pagina’s supplementen. Het langste, over het bezwijken van portalen onder willekeurige trillingen, telt 88 pagina’s; de kortste 6. Elk vertrekt van een concrete vraag uit de constructieleer en brengt die tot een antwoord dat te bewijzen en opnieuw te berekenen is."
    },
    {
      "k": "h",
      "t": "Hoe we ze hebben gecontroleerd"
    },
    {
      "k": "p",
      "t": "Wiskundige controle. 15 van de 19 hebben een eigen Lean 4-bibliotheek. Lean is een taal waarin de computer elke stap van een bewijs nagaat. In totaal zijn het 18 bibliotheken met meer dan 62.000 regels, en geen enkele laat een stap onbewezen (nul sorry). Wat niet geformaliseerd is, wordt in het manuscript met de hand bewezen, en elk artikel zegt welk deel wat is."
    },
    {
      "k": "p",
      "t": "Numerieke controle. De resultaten worden opnieuw berekend met onafhankelijke scripts, in een aantal gevallen met intervalrekenkunde tot 80 cijfers. De meeste aardbevingsstudies gebruiken 149 geregistreerde grondbewegingen van 21 aardbevingen tussen 1999 en 2023. De artikelen 04 en 19 worden bovendien vergeleken met OpenSees, een onafhankelijk en in onderzoek veelgebruikt programma voor aardbevingsberekeningen."
    },
    {
      "k": "p",
      "t": "Met de rekenkern van Stabileo. Artikel 04 voerde 99.028 niet-lineaire dynamische berekeningen uit op de solver van Stabileo. Die solver kwam in 47 van de 48 controlegevallen overeen met OpenSees, en het enige verschil bleek een fout in OpenSees zelf, die we hebben gemeld. De solver maakt nu deel uit van de rekenkern van Stabileo."
    },
    {
      "k": "table",
      "caption": "De 19 artikelen in cijfers.",
      "head": [
        "Wat",
        "Aantal"
      ],
      "rows": [
        [
          "Artikelen",
          "19"
        ],
        [
          "Manuscriptpagina’s",
          "441"
        ],
        [
          "Pagina’s supplementen",
          "79"
        ],
        [
          "Lean 4-bibliotheken",
          "18"
        ],
        [
          "Geregistreerde grondbewegingen",
          "149"
        ],
        [
          "Aardbevingen waarvan ze afkomstig zijn",
          "21"
        ],
        [
          "Niet-lineaire berekeningen op de solver van Stabileo (artikel 04)",
          "99 028"
        ]
      ]
    },
    {
      "k": "note",
      "t": "Het zijn preprints: ze zijn nog niet door de peerreview van een tijdschrift gegaan. Elk artikel vermeldt voor welk tijdschrift het bedoeld is."
    },
    {
      "k": "h",
      "t": "De 19, één voor één"
    },
    {
      "k": "p",
      "t": "Elk in een paar woorden. De link gaat naar de pagina op stabileo.com, met de volledige uitleg, de hoofdfiguur en de pdf van het artikel; 14 hebben ook een simulator om het resultaat in de browser uit te proberen."
    },
    {
      "k": "h",
      "t": "Aardbevingen en bezwijken van portalen"
    },
    {
      "k": "research",
      "paper": "01",
      "label": "Het eerste vloeien zet de klok van het bezwijken",
      "t": "Een portaal met veel zwaartekrachtbelasting heeft minder reserve dan we aan de ductiliteit toeschrijven: onder een zwakke, lange trilling komt het bezwijken op dezelfde tijdschaal als het eerste vloeien."
    },
    {
      "k": "research",
      "paper": "03",
      "label": "Een volkomen stijve voet is geen veilige vereenvoudiging bij trillingen",
      "t": "Een volkomen stijve voet van een portaal aannemen zit niet altijd aan de veilige kant: het verandert de energie die nodig is om te bezwijken en kan zelfs het verwachte mechanisme omkeren."
    },
    {
      "k": "research",
      "paper": "04",
      "label": "Hoe je voorkomt dat stalen portalen bovenin bezwijken",
      "t": "Stalen momentvaste portalen die zijn ontworpen met de krachtsverdeling van ASCE 7-22 bezwijken meestal in de bovenste verdiepingen. Door de dwarskracht te herverdelen met een omhullende in gesloten vorm dalen de bezwijkgevallen in de bovenste helft van 73,2% naar 3,4%, met 1,3% minder staal."
    },
    {
      "k": "research",
      "paper": "05",
      "label": "Wanneer equivalente linearisatie de aardbevingsenergie verkeerd inschat, en in welke richting",
      "t": "Een niet-lineaire demper vervangen door een equivalente lineaire, zoals gebruikelijk, zit er een exacte factor naast: aan de veilige kant bij wrijving en aan de onveilige kant bij superlineaire dempers."
    },
    {
      "k": "research",
      "paper": "09",
      "label": "Een bewijsbaar plafond voor het bezwijkrisico boven de energiebarrière",
      "t": "Onder een bepaalde aardbevingsenergie kan een constructie niet bezwijken. Daarboven begrenst het artikel het bezwijkrisico en laat het zien dat de gangbare fragiliteitscurven het op de verkeerde plek leggen."
    },
    {
      "k": "h",
      "t": "Naburige gebouwen en torsie"
    },
    {
      "k": "research",
      "paper": "17",
      "label": "Hoe ver twee gebouwen uit elkaar kunnen bewegen onder één ontwerpspectrum",
      "t": "Berekent exact hoe ver twee naburige gebouwen op dezelfde ondergrond uit elkaar kunnen bewegen, en waar de SRSS-regel van ASCE 7-22 en Eurocode 8 voor de seismische voeg tekortschiet."
    },
    {
      "k": "research",
      "paper": "19",
      "label": "Waarom gebouwen met dezelfde periode toch kunnen botsen",
      "t": "Twee gelijke gebouwen naast elkaar bewegen samen. Maar als het ene vloeit en het andere niet, overschrijdt hun afstand in het onderzochte geval de SRSS-regel bij meer dan de helft van 149 geregistreerde aardbevingen."
    },
    {
      "k": "research",
      "paper": "18",
      "label": "Trilling in twee richtingen en torsie in het grondvlak: een vroeg werkconcept",
      "t": "Begrenst de aardbevingsenergie die nodig is om gebouwen te laten bezwijken die in twee richtingen tegelijk vloeien of in het grondvlak draaien. Het is een vroeg concept dat onze interne audit nog niet heeft doorlopen."
    },
    {
      "k": "h",
      "t": "Seismische isolatie en kantelende blokken"
    },
    {
      "k": "research",
      "paper": "06",
      "label": "Wanneer heen en weer kantelen het wint van één duw",
      "t": "Zoekt de grondbeweging die een kantelend blok met de minste energie omvergooit. Als elke botsing minstens de helft van de snelheid wegneemt, volstaat één duw; zo niet, dan gooit herhaald kantelen het met veel minder om."
    },
    {
      "k": "research",
      "paper": "07",
      "label": "De factor twee die equivalente demping mist",
      "t": "Bij een wrijvingsslingeroplegging geeft de gangbare schatting met equivalente demping ongeveer de helft van de aardbevingsenergie die echt nodig is om haar tot haar grensverplaatsing te brengen."
    },
    {
      "k": "research",
      "paper": "16",
      "label": "Wat het een isolator kost om de aardbeving te laat te zien",
      "t": "Een actieve seismische isolator die de aardbeving niet ziet aankomen, moet veel harder remmen, en bij elke vertraging, hoe kort ook, ontstaat een voegbreedte waaronder botsen tegen de wand onvermijdelijk is."
    },
    {
      "k": "h",
      "t": "Plasticiteit, wrijving en grond"
    },
    {
      "k": "research",
      "paper": "02",
      "label": "Maakt het uit of je een staaf stijf maakt voor of na het zoeken naar zijn ergste trilling?",
      "t": "Vraagt of het uitmaakt een staaf vóór of na het zoeken naar de schadelijkste trilling als star-plastisch te idealiseren. Het bewijst wanneer beide samenvallen en vindt een mechanisme dat ze scheidt."
    },
    {
      "k": "research",
      "paper": "10",
      "label": "Wanneer meer wrijving een veilige grens doet dalen",
      "t": "Bij pijlers van droog metselwerk geeft een gangbare methode een veilige bezwijkbelasting die daalt als de wrijving toeneemt, wat fysisch onmogelijk is. Het artikel vindt de oorzaak en verhelpt die met exacte certificaten."
    },
    {
      "k": "research",
      "paper": "11",
      "label": "Wanneer een vertrouwde kortere weg voor grond onveilig wordt",
      "t": "De reductie van Davis (1968), veel gebruikt om grond en gesteente te toetsen, wordt geacht aan de veilige kant te zitten. Bij een talud van twee blokken kan ze de bezwijkbelasting met 16,24% overschatten."
    },
    {
      "k": "h",
      "t": "Eindige elementen, vakwerken en kabels"
    },
    {
      "k": "research",
      "paper": "08",
      "label": "Een foutgrens voor eindige elementen waarvoor je de solver niet hoeft te vertrouwen",
      "t": "Garandeert de foutgrens van een 3D-eindige-elementenmodel zonder het programma te hoeven vertrouwen dat het oploste: een in Lean bewezen controleur aanvaardt of verwerpt het resultaat."
    },
    {
      "k": "research",
      "paper": "12",
      "label": "Het lichtste vakwerk als staven kunnen knikken, met certificaat",
      "t": "Zodra staven kunnen knikken, is het klassieke vakwerk van Michell niet meer het lichtste. Het artikel vindt het optimum en certificeert het met een in Lean bewezen controleur."
    },
    {
      "k": "research",
      "paper": "13",
      "label": "Exact bewijzen dat een tensegrity stabiel is, en de terugslag van de kabels begrenzen",
      "t": "Een tensegrity blijft alleen stijf doordat de kabels voorgespannen zijn, en een afrondingsfout kan haar stabiel verklaren terwijl ze dat niet is. Het artikel controleert dat in exacte rekenkunde en begrenst de terugslag als een kabel slap wordt."
    },
    {
      "k": "h",
      "t": "Knik en monitoring"
    },
    {
      "k": "research",
      "paper": "14",
      "label": "Waar een ligger op verspreide steunpunten knikt",
      "t": "Een lange ligger op steunpunten met willekeurige openingen knikt bij de langste opening, nadat elke opening is gecorrigeerd voor de stijfheid van haar buren. Alleen naar de langste ongecorrigeerde opening kijken kan naar de verkeerde plek wijzen."
    },
    {
      "k": "research",
      "paper": "15",
      "label": "Wat trillingsproeven kunnen bewijzen over de sterkte van een gebouw",
      "t": "Alle eigenfrequenties van een gebouw meten is niet genoeg om te weten hoeveel belasting het draagt voor het bezwijkt. Het artikel bewijst welke trillingsmetingen dat wel certificeren, en hoeveel sensoren er nodig zijn, en waar."
    },
    {
      "k": "h",
      "t": "Waar alles staat"
    },
    {
      "k": "p",
      "t": "In de onderzoekssectie van Stabileo staan alle 19 bij elkaar, met hun DOI en een filter per onderzoekslijn. Het volledige archief, met de Lean-bibliotheken en de controlescripts, staat op Zenodo en in de repository van Stabileo. Sommige resultaten komen als nieuwe toetsingen voor ontwerpers in het programma."
    },
    {
      "k": "research",
      "label": "Eigen onderzoek van Stabileo",
      "t": "De 19 artikelen in de onderzoekssectie:"
    },
    {
      "k": "link",
      "slug": "nineteen-papers-verified-structural-engineering",
      "t": "De resultaten in detail, met de figuren uit de artikelen:"
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/tree/main/research/papers",
      "label": "lambdaclass/stabileo/research/papers",
      "t": "De bronnen, de Lean-bewijzen en de controleurs:"
    },
    {
      "k": "link",
      "slug": "research-tools-and-checking-our-tests",
      "t": "Hoe we gepubliceerde artikelen in de onderzoekssectie narekenen:"
    }
  ]
};

export default body;
