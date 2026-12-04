import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Stabileo IA : du plan d’architecture au modèle de structure",
  "excerpt": "Un aperçu de l’assistant d’IA qui arrive début 2027 : vous lui donnez le plan d’architecture en DXF, il propose la structure en béton armé, et vous la révisez, la modifiez et la calculez dans le même programme.",
  "blocks": [
    {
      "k": "p",
      "t": "Modéliser un bâtiment en béton armé commence presque toujours de la même façon : charger le plan d’architecture, décider où vont les poteaux, les relier par des poutres, fermer les dalles, placer l’escalier et l’ascenseur, et seulement ensuite calculer. C’est l’étape la plus longue et celle qui comporte le moins de décisions de calcul, et c’est celle que nous confions à Stabileo IA."
    },
    {
      "k": "video",
      "src": "blog/ai-dxf-building",
      "w": 1040,
      "h": 782,
      "alt": "Enregistrement d’écran de Stabileo PRO : Stabileo IA est activé, le plan DXF d’un immeuble de logements est chargé, l’IA propose la structure en béton armé sur le plan, la proposition est appliquée, vérifiée en coupe par niveaux et calculée, avec les moments des dalles en couleurs.",
      "caption": "Le parcours complet sur un immeuble de logements avec rez-de-chaussée et trois étages. La réponse de l’IA est préparée à l’avance ; tout le reste est l’application."
    },
    {
      "k": "h",
      "t": "Comment ça marche"
    },
    {
      "k": "ol",
      "items": [
        "Vous ouvrez Stabileo PRO et activez Stabileo IA.",
        "Vous chargez le plan d’architecture en DXF. Il devient un gabarit sous le modèle, lu en mètres.",
        "L’IA lit le plan et propose la structure : une trame de poteaux, des poutres de poteau à poteau, une dalle par travée, l’escalier et l’ascenseur.",
        "Vous révisez la proposition sur le plan. Vous la gardez telle quelle ou la modifiez avec les outils habituels.",
        "Vous calculez. Les résultats viennent du même moteur que le reste de Stabileo."
      ]
    },
    {
      "k": "p",
      "t": "Avec le modèle, l’IA explique ce qu’elle a compris. Dans la vidéo, par exemple, le plan n’a pas d’ascenseur : l’IA en place un à côté du couloir commun, le signale dans sa réponse et suggère de le déplacer si l’architecte prévoit un autre emplacement."
    },
    {
      "k": "table",
      "caption": "Ce que l’IA propose pour l’immeuble de logements de la vidéo.",
      "head": [
        "Élément",
        "Nombre"
      ],
      "rows": [
        [
          "Poteaux",
          "40"
        ],
        [
          "Poutres",
          "96"
        ],
        [
          "Dalles",
          "142"
        ],
        [
          "Murs en maçonnerie",
          "16"
        ],
        [
          "Escaliers",
          "3"
        ]
      ]
    },
    {
      "k": "h",
      "t": "L’IA propose, le solveur décide"
    },
    {
      "k": "p",
      "t": "L’IA se contente de construire le modèle : elle ne calcule pas d’efforts et ne vérifie pas de sections. Ce qu’elle propose reste dans le modèle sous forme de poteaux, poutres et dalles ordinaires, que l’on peut vérifier un par un, et le calcul est fait par le même moteur que d’habitude, celui que nous comparons à des solutions publiées et à des milliers de tests automatiques. L’ingénieur continue de décider et de signer."
    },
    {
      "k": "h",
      "t": "Où en est-on"
    },
    {
      "k": "p",
      "t": "Stabileo IA est en développement et arrive début 2027 comme service payant ; le calcul reste gratuit. Nous le testons sur des plans réels de bâtiments différents : logements, bureaux, maisons et une église."
    },
    {
      "k": "p",
      "t": "Dans la vidéo, la réponse de l’IA a été préparée à l’avance pour ce même plan, car la fonction n’est pas encore publiée. Tout le reste est l’application : le chargement du DXF, le gabarit, l’ébauche sur le plan, le maillage des dalles et le calcul."
    },
    {
      "k": "p",
      "t": "En plus du DXF, nous testons la construction de la structure à partir d’images des plans et d’une conversation. Si vous souhaitez l’essayer avant sa sortie, écrivez-nous."
    },
    {
      "k": "link",
      "slug": "jaie-2026-talk",
      "t": "L’idée de départ, présentée aux Journées argentines de génie des structures :"
    },
    {
      "k": "link",
      "slug": "the-determinism-boundary",
      "t": "Pourquoi un agent d’IA ne doit pas calculer, avec un cas résolu :"
    }
  ]
};

export default body;
