import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Comment le dit-on dans votre pays ? Les variantes régionales dans Stabileo",
  "excerpt": "Le béton se dit hormigón à Buenos Aires et concreto à Lima. Stabileo vous laisse désormais choisir la variante de votre pays à côté de la langue, et publie le glossaire qui la fonde, établi à partir des documents officiels de chaque pays.",
  "blocks": [
    {
      "k": "p",
      "t": "Stabileo parle seize langues, mais une langue ne se parle pas de la même façon partout. Un plan de Buenos Aires dit hormigón, platea et columna ; un plan de Lima, concreto, losa de cimentación et columna ; un plan de Madrid, hormigón, losa de cimentación et pilar. À Londres, on écrit storey et centre ; à Chicago, story et center. À partir de cette version, vous pouvez choisir la variante de votre pays, et le programme nomme les choses comme on les nomme là-bas."
    },
    {
      "k": "img",
      "base": "language-variant-settings",
      "w": 1600,
      "h": 942,
      "alt": "Panneau des réglages de Stabileo : dans la section Général, le sélecteur de langue affiche Español et, à sa droite, le sélecteur de variante est ouvert avec sept pays, chacun avec son drapeau : Argentine (par défaut), Uruguay, Chili, Pérou, Colombie, Mexique et Espagne.",
      "caption": "Le sélecteur de variante se trouve à droite de la langue, dans les réglages et dans la barre supérieure. Il n’apparaît que pour les langues qui ont des variantes.",
      "cutout": true
    },
    {
      "k": "h",
      "t": "Comment la choisir"
    },
    {
      "k": "ul",
      "items": [
        "Ouvrez les réglages, section Général. À droite de la langue se trouve un second sélecteur avec les pays de cette langue, chacun avec son drapeau. Le même sélecteur se trouve à côté de la langue dans la barre supérieure.",
        "L’espagnol a sept variantes : l’Argentine, par défaut, l’Uruguay, le Chili, le Pérou, la Colombie, le Mexique et l’Espagne. L’anglais en a cinq : les États-Unis, par défaut, le Royaume-Uni, le Canada, l’Inde et l’Australie. Le portugais en a deux : le Brésil, par défaut, et le Portugal.",
        "Ce qui change, c’est le nom des choses : hormigón ou concreto, platea ou losa de cimentación, l’orthographe britannique ou américaine, ficheiro ou arquivo. Les nombres, les unités, les normes et les résultats restent les mêmes.",
        "Le choix est mémorisé pour chaque langue. Si vous n’en avez jamais fait, Stabileo part du pays que demande votre navigateur et, si ce pays n’est pas dans la liste, de la variante par défaut."
      ]
    },
    {
      "k": "h",
      "t": "Le glossaire entre pays"
    },
    {
      "k": "glossary",
      "t": "Choisissez une langue pour voir, notion par notion, le terme qu’emploie chaque pays. Le terme mis en évidence est celui qui diffère de celui de la majorité ; en dessous figurent d’autres termes en usage.",
      "main": "Différences principales",
      "secondary": "Différences secondaires",
      "concept": "Notion",
      "sources": "Sources par pays",
      "words": "mots comptés",
      "suggest": "Proposer un terme de votre pays",
      "codes": "norme",
      "site": "document de chantier"
    },
    {
      "k": "note",
      "t": "Un tiret signifie que les documents réunis jusqu’ici n’emploient aucun des candidats. Cela ne veut pas dire que la notion n’a pas de nom dans ce pays : ce sont les endroits où nous avons besoin d’aide."
    },
    {
      "k": "h",
      "t": "Comment nous l’avons construit"
    },
    {
      "k": "p",
      "t": "Pour chaque pays, nous avons réuni des documents officiels en deux couches : d’abord les normes de calcul, dont les termes sont ceux exigés sur les plans et dans les notes de calcul ; ensuite les cahiers des clauses techniques, les dossiers d’appel d’offres et les bordereaux de prix publics, où apparaît le vocabulaire courant du chantier que les normes n’emploient pas. Nous avons extrait le texte et compté chaque terme candidat par pays, en occurrences pour 100 000 mots. Un terme l’emporte dans un pays quand il domine ses sources officielles et qu’aucune source secondaire ne le contredit."
    },
    {
      "k": "table",
      "caption": "Documents comptés jusqu’ici",
      "head": [
        "Langue",
        "Pays",
        "Documents",
        "Mots"
      ],
      "rows": [
        [
          "Espagnol",
          "7",
          "31",
          "1 869 528"
        ],
        [
          "Anglais",
          "5",
          "8",
          "388 018"
        ],
        [
          "Portugais",
          "2",
          "8",
          "155 474"
        ],
        [
          "Français",
          "3",
          "4",
          "123 225"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Des mots qui changent de sens"
    },
    {
      "k": "ul",
      "items": [
        "Zuncho désigne la frette en spirale dans le CIRSOC argentin et le chaînage d’un mur en maçonnerie en Espagne.",
        "Solera désigne la bordure de trottoir au Chili, le chaînage au Pérou et le dallage en Espagne.",
        "First floor désigne le rez-de-chaussée aux États-Unis et au Canada, et l’étage au-dessus au Royaume-Uni.",
        "En français, les documents de France, du Sénégal et du Burkina Faso partagent presque tout le vocabulaire technique, si bien que l’application garde pour l’instant un seul français. Les différences portent sur quelques mots de chantier, comme le bloc de béton ou la gouttière."
      ]
    },
    {
      "k": "h",
      "t": "Ce qui manque, et comment aider"
    },
    {
      "k": "p",
      "t": "Certains pays restent peu couverts. L’Uruguay n’a pas de norme de calcul en accès libre, donc ses termes viennent de documents de chantier ; le Pérou s’appuie sur les projets de 2019 de ses normes ; il manque encore au Mexique sa norme béton ; et nous n’avons aucun document du Québec ni de l’Afrique lusophone. Les métiers et les outils, comme le maçon, le chef de chantier ou le ferrailleur, n’apparaissent presque pas dans les documents officiels."
    },
    {
      "k": "p",
      "t": "Si l’on dit autrement dans votre pays, utilisez le bouton sous le glossaire. Chaque proposition est vérifiée auprès d’au moins deux sources indépendantes avant d’arriver dans l’application, et le glossaire est mis à jour à chaque version."
    },
    {
      "k": "link",
      "slug": "building-codes-worldwide",
      "t": "Comment Stabileo traite les normes de chaque pays :"
    }
  ]
};

export default body;
