import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Une alternative gratuite et open source à STAAD.Pro, confrontée à ses propres exemples",
  "description": "Sept exemples de STAAD.Pro reconstruits dans Stabileo et calculés dans les deux programmes : où ils concordent, où non et pourquoi. Gratuit, dans le navigateur.",
  "eyebrow": "Alternative à STAAD.Pro",
  "lead": "Stabileo est un logiciel de calcul de structures gratuit et open source (AGPL-3.0) qui fonctionne dans le navigateur, sans installation, licence ni compte. Nous avons pris les modèles d’exemple fournis avec STAAD.Pro, reconstruit chacun dans Stabileo nœud par nœud, calculé les deux versions et comparé chaque résultat. Dans les quatre modèles à barres, 99,6 % des 229 866 valeurs comparées concordent à 0,5 % près, et chaque exception figure ci-dessous avec sa cause. Vous pouvez les ouvrir depuis cette page et comparer vous-même.",
  "blocks": [
    {
      "k": "h",
      "t": "Sept exemples de STAAD.Pro, calculés dans les deux programmes"
    },
    {
      "k": "p",
      "t": "Chaque exemple a été reconstruit par un script à partir de son fichier d’entrée STAAD (.std) : même géométrie et même numérotation, appuis, relâchements, excentrements et orientation de chaque barre, matériaux, sections par leurs propriétés déclarées, cas de charge, charges et combinaisons. Les charges que STAAD génère lui-même, comme les forces sismiques ou les charges surfaciques déjà réparties sur les poutres, entrent comme les charges que STAAD a appliquées. Ensuite, chaque modèle a été calculé dans les deux programmes et un second script a comparé chaque valeur : les réactions, le déplacement et la rotation de chaque nœud et les six efforts en 13 points de chaque barre, pour chaque cas de charge et chaque combinaison."
    },
    {
      "k": "table",
      "caption": "Stabileo face à STAAD.Pro sur ses exemples, mesuré le 3 décembre 2026. Tolérance : 0,5 % sur les efforts et 1 % sur les déplacements, avec des planchers de 0,01 kN, 0,05 kN·m, 0,01 mm et 10⁻⁷ rad.",
      "head": [
        "Exemple STAAD.Pro",
        "Dans Stabileo",
        "Valeurs comparées",
        "Dans la tolérance",
        "Le reste"
      ],
      "rows": [
        [
          "Analysis of a Frame Under Seismic Loads",
          "Validation 06 : portique plan en acier, 5 niveaux",
          "2 076",
          "2 076",
          "Aucun"
        ],
        [
          "Steel Framed Warehouse Example",
          "Validation 02 : entrepôt léger à fermes de toiture",
          "28 962",
          "28 962",
          "Aucun"
        ],
        [
          "Area Loads Example",
          "Validation 07 : ossature béton de 4 niveaux avec charges de plancher",
          "18 648",
          "18 345",
          "284 de cause connue, presque tous des efforts tranchants en travée, où chaque programme répartit autrement la charge de plancher et où les moments concordent aux 13 points ; 19 rotations de nœud qui diffèrent de moins de 0,7 microradian"
        ],
        [
          "Cabled stayed Tower Example",
          "Validation 05 : pylône en treillis haubané",
          "180 180",
          "179 604",
          "576 efforts tranchants dans les haubans qui ne travaillent qu’en traction : STAAD donne l’effort tranchant de leur poids propre, Stabileo reporte ce poids aux nœuds"
        ],
        [
          "Cloud Sample 4",
          "Validation 04 : hangar en acier avec chemins de roulement, 2 482 barres",
          "—",
          "—",
          "Pas encore comparé : voir plus bas"
        ],
        [
          "Concrete Building Example et Storehouse with Walls Example",
          "Validation 01 et 03 : planchers et voiles en coques",
          "—",
          "—",
          "Non comparés : pour l’instant, Stabileo retient les résultats de ces maillages (problème connu #798)"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Ouvrez-les dans Stabileo PRO"
    },
    {
      "k": "p",
      "t": "Ce sont les exemples de base fournis avec STAAD.Pro, modélisés à l’identique. Chaque lien ouvre le modèle dans Stabileo PRO, dans un nouvel onglet, et le calcule. En ouvrant le même fichier dans STAAD.Pro, vous pouvez comparer n’importe quel nœud ou barre côte à côte : la numérotation est la même, avec Z vers le haut au lieu de Y et des unités SI."
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-06",
      "label": "Ouvrir la validation 06 dans Stabileo PRO",
      "t": "Analysis of a Frame Under Seismic Loads, un portique à deux travées et cinq niveaux sous les forces sismiques générées par STAAD :"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-02",
      "label": "Ouvrir la validation 02 dans Stabileo PRO",
      "t": "Steel Framed Warehouse Example, trois portiques avec fermes de toiture, pannes et contreventements :"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-07",
      "label": "Ouvrir la validation 07 dans Stabileo PRO",
      "t": "Area Loads Example, un bâtiment en béton aux niveaux irréguliers, avec diaphragmes rigides et charges de plancher :"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=validation-05",
      "label": "Ouvrir la validation 05 dans Stabileo PRO",
      "t": "Cabled stayed Tower Example, un pylône de 57,6 m tenu par dix-huit haubans qui ne travaillent qu’en traction :"
    },
    {
      "k": "h",
      "t": "Où les résultats diffèrent encore"
    },
    {
      "k": "ul",
      "items": [
        "Planchers et voiles maillés en coques : les deux exemples qui en utilisent ne figurent pas dans le tableau. Stabileo retient les résultats des maillages de quadrilatères distordus, qui peuvent être trop raides en flexion dans leur plan (problème connu #798), et ces maillages le déclenchent.",
        "Second ordre : dans le plus grand exemple, le hangar avec chemins de roulement, STAAD fait exactement deux itérations de P-Delta, convergées ou non, et Stabileo itère jusqu’à convergence. Dans la plupart de ses combinaisons, Stabileo ne trouve pas d’équilibre du second ordre et le signale au lieu de donner des efforts. Nous examinons encore ce modèle, il n’est donc pas comparé ici.",
        "Dimensionnement réglementaire : les exemples lancent aussi le dimensionnement acier et béton de STAAD. Cette partie n’est pas reproduite ; la comparaison porte sur l’analyse.",
        "Fichiers STAAD : Stabileo n’ouvre pas encore les fichiers .std. Ces exemples ont été traduits par un script extérieur à l’application."
      ]
    },
    {
      "k": "h",
      "t": "Outils de modélisation et sortie des résultats"
    },
    {
      "k": "p",
      "t": "Les exemples utilisent les outils dont un utilisateur de STAAD se sert tous les jours, et ceux qu’ils utilisent sont dans Stabileo PRO. L’exception est la génération des forces sismiques selon la norme chinoise GB 50011 du premier exemple, qui entrent ici comme charges appliquées."
    },
    {
      "k": "ul",
      "items": [
        "Géométrie : répéter le long d’un vecteur ou autour d’un axe, avec des barres de liaison entre les copies ; symétrie ; rotation ; couper les barres à leurs croisements ; fusionner les barres colinéaires ; renuméroter par position ; remplir les vides avec des plaques.",
        "Barres : relâchements et extrémités semi-rigides, excentrements en axes globaux ou locaux, angle de rotation de la section, sections par leurs propriétés déclarées, et barres qui travaillent uniquement en traction, uniquement en compression ou restent inactives.",
        "Modèle : groupes nommés, diaphragmes rigides par niveau, appuis élastiques, charges surfaciques réparties sur les poutres par aire d’influence et poids propre par cas, avec son facteur et sa direction.",
        "Analyse : combinaisons de charges, P-Delta par combinaison, flambement, analyse modale et spectre de réponse.",
        "Résultats : un classeur Excel du projet avec réactions, déplacements, efforts aux extrémités et le long de chaque barre, flèches, enveloppes, maxima et contrôle d’équilibre pour chaque cas et chaque combinaison (les tableaux que cette comparaison a lus), et une note de calcul."
      ]
    },
    {
      "k": "h",
      "t": "Quand ce n'est pas encore le cas"
    },
    {
      "k": "ul",
      "items": [
        "Si vous avez besoin de l'éventail de normes de dimensionnement et des décennies de recul d'un programme commercial établi : le dimensionnement réglementaire de Stabileo est encore en développement.",
        "Si votre bureau d'études exige un logiciel revu de façon indépendante par un ingénieur habilité : cette revue n'a pas encore eu lieu."
      ]
    },
    {
      "k": "note",
      "t": "STAAD.Pro est une marque de Bentley Systems. Stabileo n’est ni affilié à Bentley ni soutenu par Bentley. Les exemples sont nommés pour qu’on puisse les retrouver ; les modèles de cette page sont les nôtres."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Comment nous vérifions les résultats, et où s'arrêtent les vérifications :"
    }
  ],
  "faqTitle": "Questions fréquentes",
  "faq": [
    {
      "q": "Stabileo ouvre-t-il les fichiers STAAD.Pro ?",
      "a": "Pas encore. Les exemples de cette page ont été traduits depuis leurs fichiers d’entrée STAAD par un script extérieur à l’application. Stabileo ouvre les plans DXF et IFC, ses propres fichiers et un modèle Excel."
    },
    {
      "q": "Stabileo et STAAD.Pro donnent-ils les mêmes résultats ?",
      "a": "Sur les exemples à barres que nous avons comparés, 99,6 % de 229 866 valeurs concordent à 0,5 % près sur les efforts et à 1 % sur les déplacements, et presque tout le reste diffère dans la façon de rapporter une charge sur une barre. Les maillages de coques et le second ordre diffèrent encore ; la page explique pourquoi."
    },
    {
      "q": "Stabileo est-il vraiment gratuit ?",
      "a": "Le programme principal, pour l’analyse de structures dans le navigateur, est open source et gratuit pour tout le monde. Certains modules spécialisés sont payants ; les universités les obtiennent gratuitement. Stabileo IA et les calculs lourds dans le cloud sont payants pour tout le monde, universités comprises, à un prix qui couvre leur coût."
    },
    {
      "q": "Fonctionne-t-il sur Mac ou Linux ?",
      "a": "Oui. Il fonctionne dans n'importe quel navigateur récent, sur n'importe quel système d'exploitation."
    }
  ]
};

export default body;
