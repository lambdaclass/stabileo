import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Stabileo AI: van de architectuurtekening naar het constructiemodel",
  "excerpt": "Een voorproefje van de AI-assistent die begin 2027 komt: geef hem de architectuurtekening als DXF, hij stelt de betonconstructie voor, en jij controleert, wijzigt en berekent die in hetzelfde programma.",
  "blocks": [
    {
      "k": "p",
      "t": "Het modelleren van een betonnen gebouw begint bijna altijd op dezelfde manier: de architectuurtekening inladen, beslissen waar de kolommen komen, ze verbinden met liggers, de vloeren sluiten, de trap en de lift plaatsen, en pas daarna berekenen. Het is de stap die het langst duurt en de minste constructieve beslissingen vraagt, en het is de stap die we aan Stabileo AI overlaten."
    },
    {
      "k": "video",
      "src": "blog/ai-dxf-building",
      "w": 1040,
      "h": 782,
      "alt": "Schermopname van Stabileo PRO: Stabileo AI wordt aangezet, de DXF-tekening van een woonblok wordt ingeladen, de AI stelt de betonconstructie voor over de tekening, die wordt toegepast, gecontroleerd in een doorsneeaanzicht per niveau en berekend, met de vloermomenten in kleur.",
      "caption": "De hele werkwijze op een woonblok met een begane grond en drie verdiepingen. Het antwoord van de AI is vooraf voorbereid; al het andere is de applicatie."
    },
    {
      "k": "h",
      "t": "Hoe het werkt"
    },
    {
      "k": "ol",
      "items": [
        "Open Stabileo PRO en zet Stabileo AI aan.",
        "Laad de architectuurtekening in als DXF. Die wordt een sjabloon onder het model, ingelezen in meters.",
        "De AI leest de tekening en stelt de constructie voor: een kolomstramien, liggers van kolom naar kolom, één vloer per vak, de trap en de lift.",
        "Controleer het voorstel over de tekening. Gebruik het zoals het is, of wijzig het met de gewone gereedschappen.",
        "Bereken het. De resultaten komen van dezelfde solver die de rest van Stabileo gebruikt."
      ]
    },
    {
      "k": "p",
      "t": "Naast het model legt de AI uit wat hij begreep. In de video heeft de tekening bijvoorbeeld geen lift: de AI plaatst er een naast de gemeenschappelijke gang, zegt dat in zijn antwoord en stelt voor die te verplaatsen als de architect een andere plek in gedachten heeft."
    },
    {
      "k": "table",
      "caption": "Wat de AI voorstelt voor het woonblok in de video.",
      "head": [
        "Element",
        "Aantal"
      ],
      "rows": [
        [
          "Kolommen",
          "40"
        ],
        [
          "Liggers",
          "96"
        ],
        [
          "Vloeren",
          "142"
        ],
        [
          "Metselwerkwanden",
          "16"
        ],
        [
          "Trappen",
          "3"
        ]
      ]
    },
    {
      "k": "h",
      "t": "De AI stelt voor; de solver beslist"
    },
    {
      "k": "p",
      "t": "De AI bouwt alleen het model: hij berekent geen krachten en toetst geen doorsneden. Wat hij voorstelt blijft in het model als gewone kolommen, liggers en vloeren die één voor één te controleren zijn, en de berekening doet dezelfde solver als altijd, die we vergelijken met gepubliceerde oplossingen en duizenden geautomatiseerde tests. De ingenieur beslist en tekent nog steeds."
    },
    {
      "k": "h",
      "t": "Waar het staat"
    },
    {
      "k": "p",
      "t": "Stabileo AI is in ontwikkeling en komt begin 2027 als betaalde dienst; de berekening blijft gratis. We testen het op echte tekeningen van verschillende gebouwen: woningbouw, kantoren, huizen en een kerk."
    },
    {
      "k": "p",
      "t": "In de video was het antwoord van de AI vooraf voorbereid voor diezelfde tekening, omdat de functie nog niet is uitgebracht. Al het andere is de applicatie: het inladen van de DXF, het sjabloon, het ontwerp over de tekening, het vermazen van de vloeren en de berekening."
    },
    {
      "k": "p",
      "t": "Naast DXF testen we het opbouwen van de constructie uit afbeeldingen van plattegronden en uit een gesprek. Wil je het proberen voordat het uitkomt, schrijf ons dan."
    },
    {
      "k": "link",
      "slug": "jaie-2026-talk",
      "t": "Het idee erachter, gepresenteerd op het Argentijnse congres voor constructietechniek:"
    },
    {
      "k": "link",
      "slug": "the-determinism-boundary",
      "t": "Waarom een AI-agent niet moet rekenen, met een uitgewerkt voorbeeld:"
    }
  ]
};

export default body;
