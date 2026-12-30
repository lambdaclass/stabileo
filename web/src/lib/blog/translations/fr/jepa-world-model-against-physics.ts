import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Un modèle du monde JEPA ne bat pas la physique quand vérifier est rapide et exact",
  "excerpt": "Nous avons entraîné un modèle du monde JEPA pour aider à concevoir des fermes de toiture en acier. Une estimation physique simple et un solveur rapide ont fait aussi bien ou mieux. Ce que nous avons testé, ce qui a marché et où l'apprentissage peut encore aider.",
  "blocks": [
    {
      "k": "p",
      "t": "JEPA (joint embedding predictive architecture) entraîne un réseau à prédire une représentation interne de ce qui suit, plutôt que tous ses détails. Nous voulions savoir si un modèle ainsi entraîné pouvait aider un programme à concevoir des toitures en acier plus légères. Dans nos essais, il n'a pas battu la physique simple. Nous avons archivé cette recherche, et rien de son code n'est dans Stabileo."
    },
    {
      "k": "img",
      "base": "blog/jepa-design-path",
      "w": 1600,
      "h": 1000,
      "alt": "Courbe de l'acier installé, en kilogrammes, après chacune de 16 modifications d'une paire de fermes de toiture. Elle part de 9 031 kg, culmine à 9 417 kg à la modification 6 et finit à 8 847 kg.",
      "caption": "Un parcours de conception enregistré : acier installé (kg) après chaque modification. Il doit s'alourdir avant de s'alléger. Charges synthétiques."
    },
    {
      "k": "h",
      "t": "La question"
    },
    {
      "k": "p",
      "t": "Une recherche de conception essaie beaucoup de petites modifications d'une structure : un tube plus épais, un contreventement en moins. Chaque modification doit être vérifiée. Si un modèle entraîné sait prédire le résultat, la recherche peut réserver ses vérifications aux meilleurs candidats. Cela ne vaut la peine que si la prédiction est meilleure que ce que donne déjà la physique simple, ou si une vérification coûte cher."
    },
    {
      "k": "h",
      "t": "Comment nous l'avons testé"
    },
    {
      "k": "ul",
      "items": [
        "Les structures étaient des toitures en acier synthétiques, formées de paires de fermes, avec des charges générées.",
        "Le modèle JEPA a appris à corriger une estimation physique. Nous l'avons comparé à cette estimation seule et à la même correction entraînée directement sur l'erreur, sans JEPA.",
        "Les toitures de test n'ont pas servi à l'entraînement.",
        "Le solveur Rust de Stabileo a recalculé les conceptions retenues de façon indépendante."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/tree/research/jepa-trusses-2026-12/AI",
      "label": "Recherche archivée",
      "t": "Le code, les données et les résultats sont archivés sous une étiquette et ne sont pas maintenus :"
    },
    {
      "k": "h",
      "t": "Les prédictions se sont à peine améliorées"
    },
    {
      "k": "p",
      "t": "Une fausse acceptation est l'erreur dangereuse : la prédiction dit que la conception passe et le solveur dit qu'elle échoue. Sur 653 280 combinaisons de modifications, JEPA a réduit les fausses acceptations de 7 101 à 6 924. La même correction entraînée directement les a réduites à 6 907. Les deux ont aussi rejeté un peu plus de conceptions qui passent."
    },
    {
      "k": "table",
      "caption": "Prédictions erronées sur 653 280 combinaisons",
      "head": [
        "Prédiction",
        "Fausses acceptations",
        "Faux rejets"
      ],
      "rows": [
        [
          "Physique seule",
          "7 101",
          "1 743"
        ],
        [
          "Physique + correction directe",
          "6 907",
          "1 779"
        ],
        [
          "Physique + correction JEPA",
          "6 924",
          "1 831"
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/HYBRID.md#L87-L98",
      "label": "Étude hybride",
      "t": "La comparaison complète, avec ses contrôles :"
    },
    {
      "k": "h",
      "t": "Des recherches plus élaborées n'ont pas aidé non plus"
    },
    {
      "k": "p",
      "t": "Sur 96 nouvelles toitures, nous avons donné 32 vérifications à chaque méthode. Deux recherches utilisaient les mêmes prédictions JEPA : une recherche arborescente (PUCT, du type qu'utilise AlphaZero) et une recherche du meilleur d'abord, qui prend toujours le candidat le plus prometteur. L'arbre a gagné 1 fois, fait 75 égalités et perdu 20 fois. Le meilleur d'abord a économisé en moyenne 789,02 kg d'acier acheté avec les prédictions JEPA, et 789,44 kg avec la physique seule."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/HYBRID.md#L169-L186",
      "label": "Résultats de l'arbre et du meilleur d'abord",
      "t": "Les 96 toitures, méthode par méthode :"
    },
    {
      "k": "p",
      "t": "Dans une autre étude, sur 96 paires de fermes, la recherche déplaçait un contreventement à la fois. Ce planificateur apprenait une politique et n'utilisait pas JEPA. Une règle simple a économisé un peu plus d'acier que lui : commencer par l'extrémité qui a le plus gros tube diagonal. Nous avons trouvé la règle en regardant ce que faisait la politique apprise."
    },
    {
      "k": "table",
      "caption": "Acier installé économisé en moyenne par paire, avec 48 vérifications",
      "head": [
        "Méthode",
        "Économie (kg)"
      ],
      "rows": [
        [
          "Règle simple",
          "57,95"
        ],
        [
          "Planificateur entraîné",
          "56,66"
        ],
        [
          "Recherche arborescente entraînée",
          "48,26"
        ]
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/REWIRE.md#L77-L117",
      "label": "Étude des contreventements",
      "t": "Comment les contreventements se déplacent et ce que chaque recherche a coûté :"
    },
    {
      "k": "h",
      "t": "Ce qui a marché"
    },
    {
      "k": "p",
      "t": "Laisser une conception s'alourdir d'abord. Pour 42 des 43 paires de fermes améliorables, tout chemin valable vers une conception plus légère commençait par ajouter de l'acier. Cela vaut pour nos modifications d'une barre à la fois et notre procédure de dimensionnement."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/REWIRE.md#L1-L24",
      "label": "Plus lourd d'abord, plus léger ensuite",
      "t": "Les chemins et leurs maximums :"
    },
    {
      "k": "p",
      "t": "Une recherche exacte dans le bon ordre. Pour un hangar de 30 m, nous avons trié 33 dispositions de contreventement par poids et testé d'abord le soulèvement. La recherche a trouvé la même disposition la plus légère qu'en les vérifiant toutes, avec 6 résolutions au lieu de 66. Le temps médian est passé de 1 356 ms à 97 ms. Elle n'utilise aucun réseau de neurones."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/shed/SPATIAL.md#L91",
      "label": "Recherche de contreventement du hangar",
      "t": "Les dispositions et les temps :"
    },
    {
      "k": "p",
      "t": "Acheter l'acier de nombreuses toitures ensemble. Partager des tubes de 12 m entre 1 000 toitures a réduit la commande de 239,9 t par rapport à des commandes séparées, et des groupes de 16 toitures ont gardé 74 % de cette économie. La marge compte. Dans ce calcul, redimensionner les conceptions pour 5 % de charge en plus a porté la commande commune à 10 088,9 t, contre 10 089,6 t pour les commandes séparées d'origine. Presque toute l'économie y est passée."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/arena/FLEET.md",
      "label": "Étude des commandes communes",
      "t": "Les commandes par taille de groupe et l'essai à 5 % :"
    },
    {
      "k": "p",
      "t": "Apprendre près du flambement. Dans une étude ultérieure, un autre réseau corrigeait un modèle physique plus solide. Ce n'est pas un JEPA. Sur des toitures proches du flambement, il a réduit les prédictions erronées (passe ou échoue) de 1,388 % à 0,427 %. Avec 12 vérifications complètes par toiture, cela n'a pas rendu les conceptions plus légères de façon mesurable. Notre analyse ultérieure suggère que les vérifications elles-mêmes corrigent les prédictions."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/research/jepa-trusses-2026-12/AI/shed/EDIT_WORLD.md#L68-L92",
      "label": "Suites de modifications et flambement",
      "t": "Les deux résultats, avec leurs intervalles :"
    },
    {
      "k": "h",
      "t": "Limites"
    },
    {
      "k": "ul",
      "items": [
        "Les fermes ont des articulations idéales, et la plupart des barres ne portent qu'un effort normal.",
        "Le calcul est linéaire. Il comprend un facteur de flambement linéaire, mais pas de réponse non linéaire.",
        "Aucune conception n'a été vérifiée selon une norme. Les assemblages et les phases de construction sont exclus.",
        "Les toitures et les charges sont synthétiques. Les résultats valent pour ces générateurs et ces nombres de vérifications."
      ]
    },
    {
      "k": "note",
      "t": "Ces conceptions sont des exemples de recherche. Ne les utilisez pas pour fabriquer ou construire."
    },
    {
      "k": "h",
      "t": "Où un tel modèle peut aider"
    },
    {
      "k": "p",
      "t": "Une vérification statique de ces toitures prend quelques millisecondes et elle est exacte pour le modèle : une prédiction a donc peu à économiser. Nous pensons que l'apprentissage a de meilleures chances là où une vérification est lente ou la structure réelle incertaine. Nous n'avons pas testé ces cas :"
    },
    {
      "k": "ul",
      "items": [
        "L'analyse non linéaire et sismique temporelle, où chaque calcul est lent.",
        "La surveillance de la santé des structures, où les capteurs donnent beaucoup de données et peu d'exemples de dommages."
      ]
    },
    {
      "k": "p",
      "t": "La recherche de contreventement et les coupes partagées pourront revenir comme fonctions de Stabileo, refaites sur le moteur Rust avec des vérifications normatives. D'ici là, elles restent dans l'archive."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Comment nous vérifions les résultats du solveur :"
    }
  ]
};

export default body;
