import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Des normes du monde entier, vérifiées avec ceux qui les appliquent",
  "excerpt": "Pour que Stabileo calcule dans d’autres pays, il lui faut la norme de chacun. Nous expliquons comment nous les intégrons, comment nous vérifions chaque valeur et pourquoi nous voulons confier la vérification finale à des chaires universitaires et à des ingénieurs de chaque pays.",
  "blocks": [
    {
      "k": "p",
      "t": "Stabileo génère les charges et effectue les vérifications réglementaires avec la norme du projet. Aujourd’hui, cette norme est le CIRSOC : charges permanentes et d’exploitation, vent, neige, séisme et température, et le dimensionnement selon le CIRSOC 201 et le 301. Pour qu’un ingénieur au Mexique, en Turquie ou en Indonésie puisse l’utiliser de la même façon, il faut sa norme, et c’est à cela que nous travaillons."
    },
    {
      "k": "h",
      "t": "La plupart des normes ont une norme mère"
    },
    {
      "k": "p",
      "t": "Avant d’écrire du code, nous avons recensé la norme en vigueur dans chaque pays et son origine. La plupart dérivent de quelques normes mères : l’ASCE 7 pour les charges, l’ACI 318 pour le béton armé, l’AISC 360 pour l’acier et les Eurocodes. Le CIRSOC 201-2025 suit l’ACI 318-19, les CIRSOC 101 et 102 suivent l’ASCE 7-22 et le CIRSOC 301 suit l’AISC 360."
    },
    {
      "k": "p",
      "t": "Cela ordonne le travail. Une fois que le moteur traite la norme mère, chaque norme dérivée est surtout un profil de données : les coefficients, les tableaux et les procédures qui changent. Là où une norme ne dit rien, le programme complète avec sa norme mère et indique d’où vient chaque valeur."
    },
    {
      "k": "img",
      "base": "blog/codes-lineage",
      "w": 1600,
      "h": 720,
      "alt": "Diagramme avec cinq normes mères à gauche (ASCE/SEI 7-22, ACI 318-19, AISC 360-16, EN 1990 à 1998 et EN 1992-1-1) et, à droite de chacune, les normes nationales qui en dérivent avec le code du pays, parmi lesquelles les CIRSOC argentins.",
      "caption": "Quelques normes nationales et la norme mère dont elles dérivent, totalement ou en partie. Les argentines en bleu."
    },
    {
      "k": "h",
      "t": "Chaque valeur avec son article et trois sources"
    },
    {
      "k": "p",
      "t": "Chaque coefficient utilisé par Stabileo porte l’article dont il provient et il est confirmé par trois sources, dont le texte officiel ou l’acte juridique qui le met en vigueur. Chaque formule a un test écrit à partir du texte, avec le numéro d’article dans son nom. Quand deux sources divergent, la valeur reste marquée comme provisoire jusqu’à ce que l’écart soit résolu."
    },
    {
      "k": "p",
      "t": "Cette revue a fait apparaître des choses inattendues. Les éditions 2005 des CIRSOC 101, 102, 201 et 301 se téléchargent gratuitement sur le site de l’INTI. Et plusieurs normes d’autres pays ont changé d’édition ces deux dernières années, comme la norme chilienne de vent (NCh 432:2025) ou le code de la République dominicaine, qui suit l’ASCE 7-22 depuis 2026."
    },
    {
      "k": "h",
      "t": "Où nous en sommes"
    },
    {
      "k": "table",
      "caption": "Les normes de chaque famille et leur état.",
      "head": [
        "Famille",
        "Normes",
        "État"
      ],
      "rows": [
        [
          "Argentine",
          "CIRSOC 101, 102, 104, 201 et 301, INPRES-CIRSOC 103",
          "Dans Stabileo aujourd’hui"
        ],
        [
          "États-Unis",
          "ASCE/SEI 7-22, ACI 318-19, AISC 360-16",
          "En développement"
        ],
        [
          "Europe et Royaume-Uni",
          "EN 1990, 1991, 1992, 1993 et 1998, avec les annexes nationales britanniques",
          "En développement"
        ],
        [
          "Turquie",
          "TS 500, TS 498, TBDY 2018",
          "En développement"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Nous avons aussi documenté ce qui s’applique dans le reste de l’Amérique latine, en Asie, au Moyen-Orient, en Afrique, au Canada et en Océanie : quelle norme est en vigueur, de quelle norme mère elle vient et ce qu’il manque pour l’implémenter. Les normes en développement arrivent dans Stabileo à mesure qu’elles passent les mêmes tests que le CIRSOC."
    },
    {
      "k": "h",
      "t": "La vérification doit venir des autres"
    },
    {
      "k": "p",
      "t": "Qu’une norme soit correctement implémentée, c’est à quelqu’un qui ne l’a pas écrite de le confirmer. Nous avons donc construit un même jeu de cas de référence pour toutes les normes : un plateau de bureaux, le vent sur un bâtiment bas, la neige sur une toiture, un portique en béton armé de trois niveaux sous séisme, une poutre et un poteau en béton armé, des barres en acier et deux assemblages."
    },
    {
      "k": "p",
      "t": "Un cas est considéré comme vérifié quand deux collaborateurs d’organisations différentes le reproduisent. Un coefficient ou une valeur de tableau doit coïncider exactement ; pour le reste, les tolérances sont celles du tableau. Si l’écart est plus grand, nous en cherchons la cause dans les données, la formule, l’exemple ou le texte de la norme, au lieu d’élargir la tolérance."
    },
    {
      "k": "table",
      "caption": "Tolérances pour considérer un cas comme vérifié.",
      "head": [
        "Grandeur",
        "Tolérance, %"
      ],
      "rows": [
        [
          "Une charge, un effort ou une résistance",
          "0,5"
        ],
        [
          "Un résultat de la structure entière",
          "1"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Nous cherchons surtout des chaires universitaires qui enseignent la norme de leur pays, parce qu’elles ont des exemples résolus et des étudiants qui peuvent refaire les calculs. Mais aussi des bureaux d’études qui l’utilisent tous les jours et les organismes qui la rédigent. Chaque collaboration est enregistrée dans le test du cas, avec l’organisation comme source."
    },
    {
      "k": "p",
      "t": "Si vous enseignez ou calculez avec l’une de ces normes et souhaitez participer, écrivez-nous."
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Comment nous contrôlons les résultats du solveur :"
    },
    {
      "k": "link",
      "slug": "verificacion-flexion-cirsoc-201",
      "t": "Un exemple de vérification selon le CIRSOC 201 :"
    }
  ]
};

export default body;
