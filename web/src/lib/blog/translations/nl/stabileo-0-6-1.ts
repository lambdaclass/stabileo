import type { PostBody } from '../../types';

const body: PostBody =  {
  "title": "Stabileo 0.6.1: gecorrigeerde staaftoetsingen en sneeuwbelastingen",
  "excerpt": "Bereken getroffen beton- en staalontwerptoetsingen opnieuw. Voor gegenereerde sneeuw geldt: genereer eerst de belastingen opnieuw, en bereken daarna getroffen belastinggevallen, combinaties, omhullenden en afgeleide ontwerptoetsingen opnieuw.",
  "blocks": [
    {
      "k": "p",
      "t": "Bereken getroffen beton- en staalontwerptoetsingen opnieuw. Voor gegenereerde sneeuw geldt: genereer eerst de belastingen opnieuw, en bereken daarna getroffen belastinggevallen, combinaties, omhullenden en afgeleide ontwerptoetsingen opnieuw. Alleen eerder opgeslagen belastingen opnieuw berekenen herstelt ze niet. Vergelijk de berekende ontwerpsnedekrachten en -momenten, belastingen, capaciteiten, wapening, benuttingsgraad, maatgevende combinaties en certificaten met de resultaten die je al gebruikte. Beoordeel geleverde berekeningen en de dimensionering die erop is gebaseerd. Een weigering, een niet beschikbare grootheid of niet getoetste wapening geeft geen geslaagd antwoord; een ontbrekende snedekracht of een ontbrekend moment mag je in een ontwerptoetsing niet als nul aannemen."
    },
    {
      "k": "note",
      "t": "De volgende vijf veiligheidsberichten met ernst Hoog zijn opgelost in 0.6.1. Volg bij elk veiligheidsbericht de getroffen invoer en de te nemen actie, ook als eerdere resultaten voldeden of gecertificeerd waren."
    },
    {
      "k": "h",
      "t": "Veiligheidsberichten"
    },
    {
      "k": "table",
      "caption": "Veiligheidsberichten",
      "head": [
        "Veiligheidsbericht",
        "Ernst",
        "Wat er veranderde en wat je moet doen"
      ],
      "rows": [
        [
          "SA-2026-064",
          "Hoog",
          "Cb voor staal kon uit een andere combinatie komen en een kort ongesteund segment kon bij de toetsing worden overgeslagen (#1316, #2088). Controleer het momentdiagram over dat segment bij het bepalen van Cb. Bereken CIRSOC 301-staaltoetsingen opnieuw en beoordeel de buigcapaciteit, de benutting van de interactie en de maatgevende combinaties. Zonder de posities van de zijdelingse steunen nam de toetsing een gecentreerd interval aan. Gebruik Cb = 1 totdat zowel de steunposities als het momentdiagram van het werkelijke segment voor dezelfde combinatie bekend zijn."
        ],
        [
          "SA-2026-065",
          "Hoog",
          "Sneeuwophoping bij een daksprong kon op een hellend ontvangend dak ontbreken (#2082). Genereer CIRSOC 104-sneeuwbelastingen opnieuw en bereken getroffen analyses en ontwerptoetsingen opnieuw."
        ],
        [
          "SA-2026-066",
          "Hoog",
          "Cm voor beton kon eindmomentcrediet krijgen bij dwarsbelasting tussen de opleggingen (#2089). Controleer slanke betonkolommen en -wanden, vergrote momenten en wapening opnieuw."
        ],
        [
          "SA-2026-067",
          "Hoog",
          "Rotatie in het grondvlak kon gegenereerde sneeuwbelastingen veranderen (#2093). Genereer belastingen opnieuw met de werkelijke dakgeometrie, en bereken daarna analyses en toetsingen opnieuw; een oud model terugdraaien is geen herstel."
        ],
        [
          "SA-2026-068",
          "Hoog",
          "Torsie kon voldoen met ontoereikende ontworpen beugels (#2141). Bereken betonontwerptoetsingen opnieuw en controleer de beugeloppervlakte en de beugelafstand op de wapeningstekeningen. Gebruik die waarden om de dwarscapaciteit en alle getroffen torsiegevallen opnieuw te toetsen, ook eerder geslaagde gevallen. Beoordeel niet-getoetste torsiegevallen afzonderlijk. Niet getoetste langswapening is geen voldoende wapeningskorf."
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/README.md",
      "label": "Index van veiligheidsberichten",
      "t": "Veiligheidsberichten:"
    },
    {
      "k": "h",
      "t": "Elke melding over gewijzigde resultaten sinds v0.6.0"
    },
    {
      "k": "p",
      "t": "Het register bij v0.6.0 eindigt bij resultatenversie 78; deze release bereikt 80. De tabel noemt alle 24 nieuwe meldingen. Meerdere meldingen delen een versie. Bereken elke toepasselijke toetsing opnieuw; bij sneeuwmeldingen: genereer de belastingen opnieuw voordat je opnieuw berekent."
    },
    {
      "k": "table",
      "caption": "Elke melding over gewijzigde resultaten sinds v0.6.0",
      "head": [
        "Resultatenversie",
        "Resultaat dat verandert"
      ],
      "rows": [
        [
          "79",
          "De dekking van sneeuwophoping volgt doorlopende dakranden"
        ],
        [
          "79",
          "Sneeuwoverschrijvingen behouden onevenwichtige zijden en dakreeksen"
        ],
        [
          "79",
          "Vlakke sneeuwraamwerken volgen verbonden dakreeksen"
        ],
        [
          "79",
          "Sneeuwbelastingen respecteren lokale posities en ophopingsgrenzen"
        ],
        [
          "79",
          "Sneeuwfactoren volgen de oriëntatie van elk dak"
        ],
        [
          "79",
          "Sneeuwgevallen dekken elke nokoriëntatie"
        ],
        [
          "79",
          "De sneeuwaanvoerlengte volgt doorlopende daken en de gekozen geometrie"
        ],
        [
          "79",
          "Sneeuwbelastingen behouden hun grootte bij rotatie in het grondvlak"
        ],
        [
          "79",
          "Sneeuwophoping bij een daksprong gebruikt het vlak van het ontvangende dak"
        ],
        [
          "79",
          "Sneeuwbelastingen volgen elk verbonden dakoppervlak"
        ],
        [
          "79",
          "Sneeuwbelaste oppervlakken gebruiken binnenste dakoppervlakken"
        ],
        [
          "80",
          "Staaftoetsingen vereisen elke actieve combinatie"
        ],
        [
          "80",
          "Staaftoetsingen vereisen volledige gelijktijdige snedekrachten en momenten. Versie 0.6.1 kon onvolledige gegevens accepteren. Controleer onafhankelijk of herbereken met 0.6.2 of later (SA-2026-071)"
        ],
        [
          "80",
          "Gelijktijdige toetsingen behouden de maatgevende snedekrachten en momenten"
        ],
        [
          "80",
          "Ontwerp gebruikt gekozen staven en bekende overspanningsbelasting"
        ],
        [
          "80",
          "Interactietoetsingen gebruiken gelijktijdige snedekrachten"
        ],
        [
          "80",
          "Betontoetsingen behouden de secundaire slankheid"
        ],
        [
          "80",
          "Gelijktijdige gevallen behouden alle vereiste torsiewapening"
        ],
        [
          "80",
          "Vaste wapening behoudt de toetsing van het praktische maximum"
        ],
        [
          "80",
          "Ontwerpbelastingen respecteren gedrag en flensoverspanningen"
        ],
        [
          "80",
          "Torsie toetst elke teruggegeven beugelkorf"
        ],
        [
          "80",
          "Gedeelde liggers behouden hun assen; torsiewapening moet worden opgegeven"
        ],
        [
          "80",
          "Cb van staalinteractie gebruikt zijn eigen combinatiediagram"
        ],
        [
          "80",
          "Staalsneden gebruiken fysieke lengtes en behouden dwarskrachten"
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/releases/v0.6.1.nl.md",
      "label": "Volledige release-opmerkingen 0.6.1",
      "t": "Elke melding over gewijzigde resultaten sinds v0.6.0:"
    },
    {
      "k": "img",
      "base": "blog/covers/stabileo-0-6-1",
      "w": 1600,
      "h": 1000,
      "alt": "Een stalen hal uit de Stabileo PRO-galerij, met de dakbelastingen op de staven.",
      "caption": "Een hal met dakbelastingen. 0.6.1 corrigeert gegenereerde sneeuwbelastingen: de ophoping bij hoogtesprongen (SA-2026-065) en het effect van een rotatie in het grondplan (SA-2026-067). Genereer de belastingen opnieuw vóór de volgende berekening."
    },
    {
      "k": "h",
      "t": "Andere wijzigingen"
    },
    {
      "k": "p",
      "t": "Beton- en staaltoetsingen behouden krachten uit dezelfde combinatie en snede. Versie 0.6.1 weigerde sommige onvolledige combinatie- of snedegegevens, maar kon ontbrekende gelijktijdige snedekrachten nog accepteren (#2096, SA-2026-071), dus controleer de getroffen resultaten onafhankelijk of herhaal de toetsingen met versie 0.6.2 of later. Vereiste en aangebrachte wapeningstoestanden blijven gescheiden, en ontbrekende langstorsiewapening wordt expliciet gemeld."
    },
    {
      "k": "h",
      "t": "Bekende beperkingen"
    },
    {
      "k": "ul",
      "items": [
        "Bekende onjuiste resultaten blijven open: #2096, #2142, #2143 en #2144. Deze release lost ze niet op. Raadpleeg hun getroffen reikwijdte en verifieer getroffen resultaten onafhankelijk voordat je ze gebruikt.",
        "SA-2026-056 blijft onopgelost: verifieer de berekende dynamische respons, waaronder verplaatsingen, staafkrachten en oplegreacties, onafhankelijk voor alle getroffen gekoppelde raamwerk-schaalmodellen, ook als hernummeren, rotatie en eenhedenconversie dezelfde respons geven. Er is geen conservatieve correctiefactor vastgesteld.",
        "2D plastisch bezwijken blijft geweigerd in afwachting van #758, zoals beschreven in SA-2026-044. Een gecertificeerde 3D ondergrens certificeert de ruwe scharnierhistorie niet.",
        "Tijdsdomeinanalyse levert geen totale dynamische oplegbelastingen. Gebruik een onafhankelijke analyse met traagheid, demping en oplegbelasting. Niet ondersteunde kabelanalyses en niet-nul opgelegde oplegbeweging in kabel- of tijdsdomeinwerkstromen weigeren expliciet.",
        "Ruimtelijke booglengte- en verplaatsingsgestuurde solvers zijn niet toegevoegd. Bestaande waarschuwingen en beperkingen blijven van toepassing."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/CHANGELOG.md",
      "label": "Wijzigingslogboek",
      "t": "Wijzigingslogboek:"
    }
  ]
};

export default body;
