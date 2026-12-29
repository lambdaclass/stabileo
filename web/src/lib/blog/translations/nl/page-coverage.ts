import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Stabileo in de wereld: talen, profielen en normen",
  "metaTitle": "Talen, staalprofielen en normen van Stabileo, land voor land",
  "description": "Hoeveel talen, profielen, materialen en normen voor belastingen, aardbevingen, beton, staal, hout en bruggen Stabileo heeft, wat eraan komt en wat gepland is.",
  "eyebrow": "Dekking",
  "lead": "Elk land brengt zijn eigen taal, staalprofielen en normen mee. Dit overzicht telt wat Stabileo al beschikbaar heeft, wat eraan komt en wat gepland is. Wat beschikbaar is, wordt bij elke publicatie van de site uit de code van het programma zelf geteld, dus het overzicht blijft vanzelf actueel.",
  "blocks": [
    {
      "k": "coverage",
      "labels": {
        "groups": {
          "language": "Taal",
          "catalogues": "Catalogi",
          "loads": "Belastingen",
          "design": "Ontwerp"
        },
        "areas": {
          "languages": "Talen",
          "sections": "Staalprofielen",
          "materials": "Materialen",
          "loads": "Belastingen en combinaties",
          "wind": "Wind",
          "seismic": "Aardbevingen",
          "concrete": "Gewapend beton",
          "steel": "Staal",
          "masonry": "Metselwerk",
          "timber": "Hout",
          "bridges": "Bruggen"
        },
        "units": {
          "languages": {
            "one": "{n} taal",
            "other": "{n} talen"
          },
          "sections": {
            "one": "{n} profiel",
            "other": "{n} profielen"
          },
          "materials": {
            "one": "{n} kwaliteit",
            "other": "{n} kwaliteiten"
          },
          "loads": {
            "one": "{n} norm",
            "other": "{n} normen"
          },
          "wind": {
            "one": "{n} norm",
            "other": "{n} normen"
          },
          "seismic": {
            "one": "{n} norm",
            "other": "{n} normen"
          },
          "concrete": {
            "one": "{n} norm",
            "other": "{n} normen"
          },
          "steel": {
            "one": "{n} norm",
            "other": "{n} normen"
          },
          "masonry": {
            "one": "{n} norm",
            "other": "{n} normen"
          },
          "timber": {
            "one": "{n} norm",
            "other": "{n} normen"
          },
          "bridges": {
            "one": "{n} norm",
            "other": "{n} normen"
          }
        },
        "available": "Beschikbaar",
        "review": "Komt eraan",
        "planned": "Gepland",
        "none": "Nog niet gedekt",
        "map": "Bekijk het op de kaart",
        "mapNote": "Elk land krijgt de beste status van wat het heeft. Een taal kleurt de landen waar ze officieel is. EN-normen worden toegepast met de aanbevolen waarden; van de nationale bijlagen zit voorlopig alleen de Britse erin.",
        "verifiedShare": "Volledig geverifieerd: {n}",
        "states": {
          "verified": "Geverifieerd",
          "partial": "Validatie lopend",
          "incomplete": "Gedeeltelijke dekking",
          "outdated": "Eerdere uitgave"
        }
      }
    },
    {
      "k": "h",
      "t": "Hoe er geteld wordt"
    },
    {
      "k": "ul",
      "items": [
        "Beschikbaar: wat al op stabileo.com staat. Het wordt bij elke publicatie geteld uit de catalogi en normlijsten van het programma.",
        "Komt eraan: wat klaar is en vóór publicatie wordt nagekeken.",
        "Gepland: wat in de roadmap staat, met de norm vastgesteld, en nog geen versie in review heeft.",
        "Profielen worden één voor één geteld, naar het land of de regio van de norm die ze vastlegt. Materialen zijn de kwaliteiten van staal, aluminium, beton en hout die elke regio meebrengt.",
        "Geverifieerd betekent dat de norm is vergeleken met de officiële tekst en met gepubliceerde rekenvoorbeelden; \"validatie lopend\" betekent dat ze is ingebouwd en getest, maar dat die vergelijking nog niet klaar is. Bij profielen en materialen telt de volledige verificatie de items die hun bron reproduceren: elk profiel, opnieuw opgebouwd uit zijn afmetingen, komt overeen met de oppervlakte en de traagheidsmomenten in zijn tabel, en elke kwaliteit is in haar norm nagelezen."
      ]
    },
    {
      "k": "h",
      "t": "Wat het betekent dat een norm beschikbaar is"
    },
    {
      "k": "p",
      "t": "Dat Stabileo haar toepast: het toetst met haar artikelen en noemt elk ervan in de resultaten. Een beschikbare norm kan nog als experimenteel gemarkeerd zijn zolang de verificatie wordt afgerond, zoals vandaag CIRSOC 301. Elke beschikbare taal is volledig vertaald: het programma, de site, de blog en de releasenotes."
    },
    {
      "k": "note",
      "t": "Mis je je taal of de norm van je land? Schrijf ons vanuit het programma, met „Een opmerking sturen”."
    }
  ],
  "faqTitle": "Veelgestelde vragen",
  "faq": [
    {
      "q": "Hoe vaak wordt het overzicht bijgewerkt?",
      "a": "Bij elke publicatie van de site. Wat beschikbaar is, wordt bij het bouwen van de site uit de code van Stabileo geteld, dus niemand hoeft het met de hand aan te passen."
    },
    {
      "q": "Waarom is een geplande norm nog niet beschikbaar?",
      "a": "Omdat ze eerst moet worden vergeleken met haar officiële tekst en met onafhankelijke rekenvoorbeelden. Pas daarna wordt ze geprogrammeerd, getest en ter review aangeboden."
    }
  ]
};

export default body;
