import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Les 19 articles de recherche de Stabileo, expliqués un par un",
  "excerpt": "Nous avons publié 19 articles de mécanique des structures : plus de 500 pages, vérifiées par des preuves en Lean 4, sur 149 séismes enregistrés et, dans un cas, avec le moteur de Stabileo. Voici chacun en quelques mots, avec le lien vers l’article complet.",
  "blocks": [
    {
      "k": "p",
      "t": "Le 5 décembre, nous avons publié les 19 articles que Federico Carrone, Bautista Chesta et Diego Kingston, de la faculté d’ingénierie de l’Université de Buenos Aires et de Stabileo, préparaient. Ils sont en libre accès sous licence CC BY 4.0, et chacun a sa propre notice Zenodo avec le PDF, le code et les données pour le reproduire. Cet article les présente un par un, en quelques mots, pour que chacun trouve celui qui l’intéresse."
    },
    {
      "k": "img",
      "base": "blog/research-papers-one-by-one",
      "w": 1600,
      "h": 720,
      "alt": "Dix-neuf cartes numérotées de 01 à 19 sur deux rangées, chacune avec la figure principale de son article ; la carte 04 est surlignée en rouge.",
      "caption": "Les 19 articles, chacun avec sa figure principale. L’article 04 est celui qui a tourné sur le solveur de Stabileo."
    },
    {
      "k": "h",
      "t": "Quelle taille ils font"
    },
    {
      "k": "p",
      "t": "Ensemble, les 19 totalisent 441 pages de manuscrit et 79 pages de suppléments. Le plus long, sur l’effondrement des portiques sous une sollicitation aléatoire, fait 88 pages ; les plus courts, 6. Chacun part d’une question concrète du génie des structures et la mène jusqu’à une réponse que l’on peut démontrer et recalculer."
    },
    {
      "k": "h",
      "t": "Comment nous les avons vérifiés"
    },
    {
      "k": "p",
      "t": "Vérification mathématique. 15 des 19 ont leur propre bibliothèque Lean 4. Lean est un langage dans lequel l’ordinateur vérifie chaque étape d’une preuve. Il y a 18 bibliothèques au total, avec plus de 62 000 lignes, et aucune ne laisse une étape sans preuve (zéro sorry). Ce qui n’est pas formalisé est démontré à la main dans le manuscrit, et chaque article indique quelle partie relève de quoi."
    },
    {
      "k": "p",
      "t": "Vérification numérique. Les résultats sont recalculés avec des scripts indépendants, dans plusieurs cas avec une arithmétique d’intervalles poussée jusqu’à 80 chiffres. La plupart des études sismiques utilisent 149 mouvements du sol enregistrés lors de 21 séismes survenus entre 1999 et 2023. Les articles 04 et 19 sont en outre confrontés à OpenSees, un logiciel d’analyse sismique indépendant et très utilisé en recherche."
    },
    {
      "k": "p",
      "t": "Avec le moteur de Stabileo. L’article 04 a lancé 99 028 analyses dynamiques non linéaires sur le solveur de Stabileo. Ce solveur a concordé avec OpenSees dans 47 cas de contrôle sur 48, et l’unique écart s’est révélé être une erreur d’OpenSees lui-même, que nous avons signalée. Le solveur fait désormais partie du moteur de Stabileo."
    },
    {
      "k": "table",
      "caption": "Les 19 articles en chiffres.",
      "head": [
        "Élément",
        "Nombre"
      ],
      "rows": [
        [
          "Articles",
          "19"
        ],
        [
          "Pages de manuscrit",
          "441"
        ],
        [
          "Pages de suppléments",
          "79"
        ],
        [
          "Bibliothèques Lean 4",
          "18"
        ],
        [
          "Mouvements du sol enregistrés",
          "149"
        ],
        [
          "Séismes dont ils proviennent",
          "21"
        ],
        [
          "Analyses non linéaires sur le solveur de Stabileo (article 04)",
          "99 028"
        ]
      ]
    },
    {
      "k": "note",
      "t": "Ce sont des preprints : ils ne sont pas encore passés par l’évaluation par les pairs d’une revue. Chaque article indique la revue visée."
    },
    {
      "k": "h",
      "t": "Les 19, un par un"
    },
    {
      "k": "p",
      "t": "Chacun en quelques mots. Le lien mène à sa page sur stabileo.com, avec l’explication complète, la figure principale et le PDF de l’article ; 14 d’entre eux ont aussi un simulateur pour essayer le résultat dans le navigateur."
    },
    {
      "k": "h",
      "t": "Séismes et effondrement des portiques"
    },
    {
      "k": "research",
      "paper": "01",
      "label": "La première plastification règle l’horloge de l’effondrement",
      "t": "Un portique très chargé par la gravité a moins de réserve que celle que l’on prête à la ductilité : sous une sollicitation faible et longue, l’effondrement survient à la même échelle de temps que la première plastification."
    },
    {
      "k": "research",
      "paper": "03",
      "label": "Une base parfaitement rigide n’est pas une simplification sûre sous séisme",
      "t": "Supposer la base d’un portique parfaitement rigide n’est pas toujours du côté de la sécurité : cela change l’énergie nécessaire à l’effondrement et peut même inverser le mécanisme prévu."
    },
    {
      "k": "research",
      "paper": "04",
      "label": "Éviter que les portiques en acier s’effondrent en haut",
      "t": "Les portiques en acier dimensionnés avec la distribution de forces de l’ASCE 7-22 tendent à s’effondrer dans les étages supérieurs. En redistribuant l’effort tranchant avec une enveloppe en forme fermée, les effondrements dans la moitié supérieure passent de 73,2 % à 3,4 %, avec 1,3 % d’acier en moins."
    },
    {
      "k": "research",
      "paper": "05",
      "label": "Quand la linéarisation équivalente se trompe sur l’énergie sismique, et dans quel sens",
      "t": "Remplacer un amortisseur non linéaire par un amortisseur linéaire équivalent, comme on le fait d’habitude, se trompe d’un facteur exact : du côté de la sécurité pour le frottement, du côté défavorable pour les amortisseurs superlinéaires."
    },
    {
      "k": "research",
      "paper": "09",
      "label": "Un plafond démontrable du risque d’effondrement au-dessus de la barrière d’énergie",
      "t": "En dessous d’une certaine énergie sismique, une structure ne peut pas s’effondrer. Au-dessus, l’article borne le risque d’effondrement et montre que les courbes de fragilité habituelles le situent mal."
    },
    {
      "k": "h",
      "t": "Bâtiments voisins et torsion"
    },
    {
      "k": "research",
      "paper": "17",
      "label": "De combien deux bâtiments peuvent s’écarter sous un même spectre de calcul",
      "t": "Calcule exactement de combien deux bâtiments voisins secoués par le même sol peuvent s’écarter, et où la règle SRSS de l’ASCE 7-22 et de l’Eurocode 8 pour le joint sismique ne suffit pas."
    },
    {
      "k": "research",
      "paper": "19",
      "label": "Pourquoi des bâtiments de même période peuvent quand même s’entrechoquer",
      "t": "Deux bâtiments identiques côte à côte bougent ensemble. Mais si l’un se plastifie et pas l’autre, dans le cas étudié leur écart dépasse la règle SRSS pour plus de la moitié de 149 séismes enregistrés."
    },
    {
      "k": "research",
      "paper": "18",
      "label": "Secousse dans deux directions et torsion en plan : un premier brouillon de travail",
      "t": "Borne l’énergie sismique nécessaire pour faire s’effondrer des bâtiments qui se plastifient dans deux directions à la fois ou tournent en plan. C’est un premier brouillon, qui n’est pas encore passé par notre audit interne."
    },
    {
      "k": "h",
      "t": "Isolation sismique et blocs basculants"
    },
    {
      "k": "research",
      "paper": "06",
      "label": "Quand basculer d’un côté à l’autre l’emporte sur une seule poussée",
      "t": "Cherche le mouvement du sol qui renverse avec le moins d’énergie un bloc qui bascule sur sa base. Si chaque impact lui retire au moins la moitié de sa vitesse, une seule poussée suffit ; sinon, des basculements répétés le renversent avec beaucoup moins."
    },
    {
      "k": "research",
      "paper": "07",
      "label": "Le facteur deux que l’amortissement équivalent ne voit pas",
      "t": "Pour un isolateur à pendule de frottement, l’estimation habituelle par amortissement équivalent donne environ la moitié de l’énergie sismique réellement nécessaire pour l’amener à son déplacement limite."
    },
    {
      "k": "research",
      "paper": "16",
      "label": "Ce que coûte à un isolateur de voir le séisme trop tard",
      "t": "Un isolateur sismique actif qui ne peut pas anticiper le séisme doit freiner beaucoup plus fort, et avec le moindre retard apparaît une largeur de joint en dessous de laquelle le choc contre le mur est inévitable."
    },
    {
      "k": "h",
      "t": "Plasticité, frottement et sols"
    },
    {
      "k": "research",
      "paper": "02",
      "label": "Faut-il rendre une barre rigide avant ou après avoir cherché sa pire sollicitation ?",
      "t": "Se demande s’il importe d’idéaliser une barre comme rigide-plastique avant ou après avoir cherché la sollicitation qui lui nuit le plus. Il démontre quand les deux coïncident et trouve un mécanisme qui les sépare."
    },
    {
      "k": "research",
      "paper": "10",
      "label": "Quand plus de frottement fait chuter une borne sûre",
      "t": "Pour les piliers en pierre sèche, une méthode courante donne une charge de ruine sûre qui baisse quand le frottement augmente, ce qui est physiquement impossible. L’article en trouve la cause et la corrige avec des certificats exacts."
    },
    {
      "k": "research",
      "paper": "11",
      "label": "Quand un raccourci de confiance pour les sols devient dangereux",
      "t": "La réduction de Davis (1968), très utilisée pour vérifier les sols et les roches, est censée aller dans le sens de la sécurité. Sur un talus à deux blocs, elle peut surestimer la charge de ruine de 16,24 %."
    },
    {
      "k": "h",
      "t": "Éléments finis, treillis et câbles"
    },
    {
      "k": "research",
      "paper": "08",
      "label": "Une borne d’erreur aux éléments finis qui ne demande pas de faire confiance au solveur",
      "t": "Garantit la borne d’erreur d’un modèle aux éléments finis 3D sans devoir faire confiance au programme qui l’a résolu : un vérificateur prouvé en Lean accepte ou rejette le résultat."
    },
    {
      "k": "research",
      "paper": "12",
      "label": "Le treillis le plus léger quand les barres peuvent flamber, avec certificat",
      "t": "Quand les barres peuvent flamber, le treillis classique de Michell n’est plus le plus léger. L’article trouve l’optimum et le certifie avec un vérificateur prouvé en Lean."
    },
    {
      "k": "research",
      "paper": "13",
      "label": "Prouver exactement qu’une tenségrité est stable, et borner le rebond de ses câbles",
      "t": "Une structure de tenségrité ne tient que grâce à la précontrainte de ses câbles, et une erreur d’arrondi peut la déclarer stable alors qu’elle ne l’est pas. L’article le vérifie en arithmétique exacte et borne le rebond quand un câble se détend."
    },
    {
      "k": "h",
      "t": "Flambement et surveillance"
    },
    {
      "k": "research",
      "paper": "14",
      "label": "Où flambe une poutre sur des appuis dispersés",
      "t": "Une longue poutre sur appuis avec des lacunes aléatoires flambe à la plus longue lacune, une fois chacune corrigée par la raideur de ses voisines. Ne regarder que la plus longue lacune brute peut mener au mauvais endroit."
    },
    {
      "k": "research",
      "paper": "15",
      "label": "Ce que les essais vibratoires peuvent prouver sur la résistance d’un bâtiment",
      "t": "Mesurer toutes les fréquences d’un bâtiment ne suffit pas à savoir quelle charge il supporte avant de s’effondrer. L’article démontre quelles mesures vibratoires la certifient, et combien de capteurs il faut, et où."
    },
    {
      "k": "h",
      "t": "Où tout se trouve"
    },
    {
      "k": "p",
      "t": "La section recherche de Stabileo réunit les 19, avec leurs DOI et un filtre par axe de travail. L’archive complète, avec les bibliothèques Lean et les scripts de vérification, est sur Zenodo et dans le dépôt de Stabileo. Certains résultats arriveront dans le logiciel sous forme de nouvelles vérifications pour les projeteurs."
    },
    {
      "k": "research",
      "label": "Recherche originale de Stabileo",
      "t": "Les 19 articles, dans la section recherche :"
    },
    {
      "k": "link",
      "slug": "nineteen-papers-verified-structural-engineering",
      "t": "Les résultats en détail, avec les figures des articles :"
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/tree/main/research/papers",
      "label": "lambdaclass/stabileo/research/papers",
      "t": "Les sources, les preuves en Lean et les vérificateurs :"
    },
    {
      "k": "link",
      "slug": "research-tools-and-checking-our-tests",
      "t": "Comment nous reproduisons des articles publiés dans la section recherche :"
    }
  ]
};

export default body;
