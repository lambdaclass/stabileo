import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Nous avons présenté Stabileo à des entreprises de la Chambre argentine de la construction",
  "excerpt": "Le 2 décembre, nous avons présenté Stabileo à des entreprises liées à la Chambre argentine de la construction, au CPAU et à l’INTI : d’où il vient, comment il se finance et ce que nous voulons développer avec les entreprises de construction.",
  "blocks": [
    {
      "k": "p",
      "t": "Le 2 décembre, nous avons participé à une journée du programme TIIC de la Chambre argentine de la construction (Cámara Argentina de la Construcción), avec des entreprises liées à la Chambre, au CPAU (conseil professionnel des architectes et urbanistes de Buenos Aires) et à l’INTI. Chaque projet de la cohorte 2026 avait huit minutes pour se présenter. Nous les avons utilisées pour raconter ce qu’est Stabileo et ce que nous voulons faire avec le secteur."
    },
    {
      "k": "photo",
      "src": "tiic-2026-companies-room",
      "w": 1280,
      "h": 720,
      "alt": "Bautista Chesta présente debout devant le public assis ; à l’écran, la diapositive des tableaux de façonnage et du métré des armatures.",
      "caption": "La présentation du 2 décembre, avec la diapositive des tableaux de façonnage à l’écran."
    },
    {
      "k": "h",
      "t": "Une année en huit minutes"
    },
    {
      "k": "p",
      "t": "Nous en avons profité pour résumer l’année. Stabileo est né à la Faculté d’ingénierie de l’Université de Buenos Aires comme un outil d’enseignement : nous voulions qu’un étudiant puisse dessiner un portique, le résoudre et comprendre d’où vient chaque résultat. C’est devenu le mode Basique, utilisé aujourd’hui dans des cours de tout le cursus."
    },
    {
      "k": "p",
      "t": "Avec PRO, il est devenu un logiciel professionnel qui rivalise avec les grands logiciels commerciaux : un bâtiment complet modélisé sur les plans d’architecture, avec les charges du CIRSOC, les combinaisons et la note de calcul. Et avec la section recherche, il est aussi devenu un lieu de recherche en éléments finis, où nous reproduisons des articles publiés avec notre propre moteur."
    },
    {
      "k": "photo",
      "src": "tiic-2026-companies-users",
      "w": 1280,
      "h": 720,
      "alt": "Bautista Chesta parle à côté de l’écran, qui affiche la diapositive des premiers utilisateurs avec une carte des contacts dans plusieurs pays.",
      "caption": "La diapositive des premiers utilisateurs et des contacts dans d’autres pays."
    },
    {
      "k": "p",
      "t": "Quand nous disons que c’est gratuit, la question suivante est de savoir comment il se finance. Le calcul reste gratuit, et ce sont les services autour de lui qui sont payants. Le premier est un assistant d’IA, prévu pour début 2027, qui construit le modèle à partir du plan d’architecture. L’assistant travaille sur le programme : les chiffres sont toujours calculés par le moteur, et le projet est toujours signé par l’ingénieur."
    },
    {
      "k": "h",
      "t": "Du calcul au chantier"
    },
    {
      "k": "p",
      "t": "La partie qui intéressait le plus ce public était la dernière. Aujourd’hui, un projet de structure passe souvent par plusieurs logiciels : un pour l’analyse, un autre pour le béton armé, un autre pour les assemblages métalliques, puis la CAO et des tableurs. En plus des licences, cela oblige à saisir plusieurs fois la même information. Nous voulons que tout sorte du même modèle."
    },
    {
      "k": "p",
      "t": "Nous avons montré le dimensionnement du béton armé sur lequel nous travaillons, qui parcourt les éléments du bâtiment calculé et propose les armatures de chacun, ainsi que le tableau de façonnage qui en découle. Pour le bâtiment d’exemple de sept niveaux, le tableau liste chaque barre avec sa forme, sa longueur et son poids, et s’exporte vers Excel, CSV et BVBS, le format des machines de coupe et de façonnage."
    },
    {
      "k": "img",
      "base": "blog/tiic-2026-rebar-schedule",
      "w": 1600,
      "h": 900,
      "alt": "Diapositive de la présentation intitulée en espagnol « Planillas de doblado y cómputo de armaduras », avec les chiffres 9 658 barres d’acier et 16,9 t d’armatures, et le tableau de Stabileo avec les totaux par diamètre et par type d’élément.",
      "caption": "La diapositive des tableaux d’armatures, avec le tableau du bâtiment d’exemple de sept niveaux."
    },
    {
      "k": "table",
      "caption": "Les chiffres que nous avons montrés.",
      "head": [
        "Quoi",
        "Nombre"
      ],
      "rows": [
        [
          "Barres d’acier du bâtiment d’exemple",
          "9 658"
        ],
        [
          "Poids des armatures, t",
          "16,9"
        ],
        [
          "Comptes enregistrés sur Stabileo au 30 novembre",
          "223"
        ],
        [
          "Analyses lancées les sept jours précédents",
          "1 699"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Un tableau juste du point de vue du calcul n’est pas encore un tableau utile à ceux qui coupent, façonnent et posent les barres. Il y a beaucoup à faire : optimiser la coupe des barres du commerce pour réduire les chutes, standardiser les formes et les diamètres, et mettre à jour le métré quand le projet change. Le dimensionnement et les tableaux sont encore en développement et arriveront par étapes."
    },
    {
      "k": "h",
      "t": "Le Linux du génie des structures"
    },
    {
      "k": "p",
      "t": "Après la présentation, l’un des participants nous a décrits comme « le Linux du génie des structures ». C’est une analogie qui nous plaît : un logiciel gratuit et open source, que chacun peut utiliser, relire et améliorer."
    },
    {
      "k": "h",
      "t": "Ce que nous cherchons"
    },
    {
      "k": "p",
      "t": "Nous sommes à un moment où nous pouvons encore décider quoi développer et comment, et nous voulons le décider avec les entreprises de construction : analyser des projets réels, comparer avec la documentation qu’elles ont déjà et comprendre le chemin actuel, depuis l’arrivée d’un plan de structure jusqu’à la pose des armatures."
    },
    {
      "k": "p",
      "t": "Si vous travaillez dans une entreprise de construction et souhaitez essayer Stabileo, ou nous raconter comment vous faites aujourd’hui vos métrés, écrivez-nous. Le calcul est gratuit et tourne dans le navigateur."
    },
    {
      "k": "link",
      "slug": "tiic-2026-second-place",
      "t": "En octobre, la deuxième place au programme TIIC :"
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Comment nous contrôlons les résultats du solveur :"
    }
  ]
};

export default body;
