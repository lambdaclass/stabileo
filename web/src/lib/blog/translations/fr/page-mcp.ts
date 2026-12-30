import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  title: "Stabileo dans votre assistant IA",
  metaTitle: "Stabileo MCP : calcul de structures dans Claude, Codex et Cursor",
  description: "Demandez à Claude, Codex ou Cursor un portique, une dalle ou un hangar. Le moteur ouvert de Stabileo calcule sur votre ordinateur et trace les diagrammes.",
  eyebrow: "Stabileo MCP · bêta",
  lead: "Décrivez une structure comme vous le feriez à un collègue. Votre assistant la modélise, le moteur de Stabileo la calcule sur votre ordinateur et les diagrammes reviennent dans la conversation. Un lien ouvre le même modèle dans Stabileo, pour continuer à y travailler.",
  action: {
    label: "Installer",
    to: "install",
  },
  blocks: [
    {
      k: "h",
      t: "Demandez-le ainsi",
    },
    {
      k: "p",
      t: "Quatre questions de tous les jours, avec les valeurs que Stabileo donne pour chacune. Ce que la demande ne précise pas, comme la nuance d’acier ou les contreventements, votre assistant le fixe et vous le dit. Vos valeurs peuvent varier un peu.",
    },
    {
      k: "ask",
      t: "Un hangar en acier de 20 m de portée, 30 m de long et 7 m de haut : poteaux HEB 240, membrures IPE 200 et pannes UPN 140. 0,3 kN/m² de charge permanente et 0,5 kN/m² de charge d’exploitation en toiture. Combine 1.2D + 1.6L et montre-moi les efforts normaux.",
      answer: "Un modèle de 353 barres, avec treillis, poteaux, pannes et contreventements, calculé et tracé dans la conversation.",
      figures: [
        ["20,7 t", "d’acier"],
        ["−279,7 kN", "plus grand effort normal, dans une membrure supérieure"],
        ["51,7 mm", "plus grand déplacement vertical sous 1.2D + 1.6L"],
      ],
      shot: {
        base: "mcp-shed",
        w: 1600,
        h: 1371,
        alt: "Diagramme des efforts normaux du hangar dans la vue que Stabileo ouvre dans la conversation",
      },
    },
    {
      k: "ask",
      t: "Un portique de 6 m de portée et 4 m de haut, poteaux HEB 200 encastrés et traverse IPE 300, 15 kN/m de charge permanente sur la traverse et 10 kN de vent en tête. Pour 1.2D + 1.6W, un autre logiciel me donne des réactions verticales de 58,5 kN et 52 kN, et 36,3 kN·m au pied droit. Tu es d’accord ?",
      answer: "Chaque valeur reçoit son propre verdict, avec la tolérance qui a servi à la juger.",
      figures: [
        ["58,5 kN", "concorde : Stabileo donne 58,55 kN"],
        ["36,3 kN·m", "même valeur, signe opposé : convention de signes à vérifier"],
        ["52 kN", "diffère : Stabileo donne 49,4 kN"],
      ],
      shot: {
        base: "mcp-opinion",
        w: 1600,
        h: 1371,
        alt: "Diagramme des moments fléchissants du portique sous 1.2D + 1.6W dans la vue que Stabileo ouvre dans la conversation",
      },
    },
    {
      k: "ask",
      t: "Une poutre treillis à membrures parallèles de 24 m, membrures HEB 100, qui porte 4 kN/m en plus de son poids, la moitié sur chaque membrure. Compare des hauteurs de 1,2 à 2,8 m. Quelle est la plus faible qui garde la flèche sous L/500 ?",
      answer: "Il calcule les cinq variantes, compare la flèche et l’acier de chacune et répond 1,6 m : la limite est de 48 mm.",
      figures: [
        ["1,2 m", "60,0 mm · 1,39 t"],
        ["1,6 m", "36,1 mm · 1,46 t"],
        ["2,0 m", "25,3 mm · 1,53 t"],
        ["2,4 m", "19,7 mm · 1,60 t"],
        ["2,8 m", "16,6 mm · 1,68 t"],
      ],
    },
    {
      k: "ask",
      t: "Une dalle de 6 × 5 m, épaisse de 16 cm, sur des poutres de 30 × 40 cm, avec une trémie d’escalier de 1 × 2 m et 5 kN/m² en plus de son poids. Quelle est la flèche, et que devient le moment à côté de la trémie ?",
      answer: "Avec un maillage deux fois plus fin, la flèche ne bouge pas et le moment à l’angle de la trémie continue de croître, comme dans tout modèle aux éléments finis. Stabileo le signale : dimensionnez avec la moyenne sur une bande et laissez le pic de côté.",
      figures: [
        ["4,8 mm", "de flèche, avec un maillage de 25 cm comme de 12,5 cm"],
        ["11,4 kN·m/m", "moment en travée, loin de la trémie"],
        ["16,6 → 20,0 kN·m/m", "moment à l’angle, d’un maillage à l’autre"],
      ],
      shot: {
        base: "mcp-slab",
        w: 1600,
        h: 1371,
        alt: "Carte de couleurs du moment fléchissant dans la dalle, avec son pic à un angle de la trémie",
      },
    },
    {
      k: "h",
      t: "Installez-le",
      id: "install",
    },
    {
      k: "p",
      t: "Gratuit pendant la bêta, usage commercial compris. Il ne demande ni compte Stabileo ni clés d’IA. Claude Desktop apporte tout le nécessaire ; les autres assistants ont besoin de Node.js 20 ou d’une version ultérieure.",
    },
    {
      k: "install",
      labels: {
        desktop: [
          "Téléchargez l’extension.",
          "Ouvrez le fichier. Si rien ne se passe, faites-le glisser sur Paramètres › Extensions dans Claude Desktop.",
          "Choisissez le dossier de vos modèles et acceptez.",
        ],
        download: "Télécharger pour Claude Desktop",
        terminal: "Collez ceci dans un terminal :",
        cursor: "Ajouter à Cursor",
        file: "Ou ajoutez ceci dans ~/.cursor/mcp.json :",
        copy: "Copier",
        copied: "Copié",
        check: "Pour vérifier qu’il fonctionne :",
        other: "Autres assistants",
        otherText: "Tout programme qui exécute des serveurs MCP locaux peut le lancer avec cette commande :",
      },
    },
    {
      k: "h",
      t: "Ce qu’il vous dit de chaque valeur",
    },
    {
      k: "ul",
      items: [
        "À quel cas ou à quelle combinaison elle appartient, et si elle inclut le poids propre.",
        "Si le moteur a démontré une borne de l’erreur sur cette valeur, ou pourquoi il n’a pas pu.",
        "Si l’itération a convergé. Un résultat qui n’est pas en équilibre est signalé comme tel.",
        "Où se trouve le maximum : la barre et la position le long de celle-ci, ou le point de la dalle.",
      ],
    },
    {
      k: "h",
      t: "Ce qu’il fait aussi",
    },
    {
      k: "ul",
      items: [
        "Modes propres, flambement, P-Delta et spectre de réponse, pour le cas ou la combinaison que vous nommez.",
        "Modèles SAP2000, ETABS, STAAD.Pro, SAF et IFC, dans les deux sens. Il compare aussi un modèle SAP2000 ou ETABS avec les résultats de ce logiciel.",
        "Une note de calcul en PDF, et un fichier qui répète le calcul bit à bit sur un autre ordinateur doté de la même version.",
        "Un script OpenSees, pour vérifier les résultats avec un autre moteur.",
      ],
    },
    {
      k: "h",
      t: "Où va votre modèle",
    },
    {
      k: "p",
      t: "Le calcul s’exécute sur votre ordinateur. Le serveur n’ouvre aucune connexion à internet, n’envoie aucune donnée d’usage et n’écrit que dans le dossier que vous choisissez.",
    },
    {
      k: "note",
      t: "Votre assistant, lui, envoie la conversation à son fournisseur : ce que vous écrivez, ainsi que le modèle et les résultats qu’il reçoit de Stabileo. Si un projet est confidentiel, lisez d’abord les conditions de ce fournisseur.",
    },
    {
      k: "h",
      t: "Ce qui reste entre vos mains",
    },
    {
      k: "p",
      t: "Il ne vérifie ni barres, ni assemblages, ni fondations selon une norme, et il ne génère pas de charges de vent ou de séisme. Les vérifications réglementaires se trouvent dans Stabileo PRO, sur le même modèle. Le jugement d’ingénieur et la responsabilité du projet restent les vôtres.",
    },
    {
      k: "ext",
      href: "https://github.com/lambdaclass/stabileo/tree/main/web/mcp",
      label: "Documentation et code source",
      t: "Chaque outil, ses limites et ce qui a été testé :",
    },
    {
      k: "link",
      slug: "/integrations",
      t: "Pour échanger des modèles avec d’autres logiciels depuis l’application :",
    },
  ],
  faqTitle: "Questions fréquentes",
  faq: [
    {
      q: "Avec quels assistants fonctionne-t-il ?",
      a: "Avec ceux qui exécutent des serveurs MCP locaux : Claude Desktop, Claude Code, Codex, Cursor, VS Code et Gemini CLI, entre autres. ChatGPT, Claude et Gemini dans le navigateur ne peuvent pas lancer un programme sur votre ordinateur, ils ne peuvent donc pas l’utiliser.",
    },
    {
      q: "Est-il payant ?",
      a: "Non. Il est gratuit pendant la bêta, usage commercial compris, et son code est ouvert sous licence AGPL-3.0. Votre assistant a son propre abonnement et ses propres limites.",
    },
    {
      q: "Faut-il savoir programmer ?",
      a: "Non. Dans Claude Desktop, vous ouvrez un fichier. Les autres assistants demandent une commande, que vous copiez depuis cette page.",
    },
    {
      q: "Puis-je utiliser les résultats dans un projet ?",
      a: "Comme avec tout logiciel de calcul : après avoir vérifié le modèle. Ouvrez-le dans Stabileo, passez en revue appuis, sections, charges et combinaisons, et comparez les résultats déterminants à un calcul à la main.",
    },
  ],
};

export default body;
