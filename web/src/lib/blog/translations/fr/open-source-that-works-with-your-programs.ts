import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Un logiciel libre qui travaille avec les logiciels que vous utilisez déjà",
  "excerpt": "Stabileo ouvre désormais les modèles de SAP2000, ETABS, STAAD.Pro, Revit, Tekla et IDEA StatiCa et les renvoie, par fichier ou en direct. Pourquoi un logiciel libre doit dialoguer avec les logiciels commerciaux, et ce que cela change pour un bureau d’études.",
  "blocks": [
    {
      "k": "p",
      "t": "Un bureau d’études structure travaille rarement avec un seul logiciel. Le bâtiment est modélisé dans l’un, les assemblages sont dimensionnés dans un autre, les plans sortent d’un troisième, et le contrôleur le vérifie souvent avec un quatrième. Un nouvel outil qui ne dialogue pas avec les autres ajoute une copie de plus du modèle à tenir à jour à la main, et c’est par cette copie que les erreurs arrivent."
    },
    {
      "k": "p",
      "t": "C’est pourquoi Stabileo, gratuit et libre, échange désormais des modèles avec les logiciels que les bureaux utilisent chaque jour : STAAD.Pro, SAP2000, ETABS, Revit, Tekla Structures et IDEA StatiCa, et SAF et IFC pour le reste. Un modèle arrive, il est calculé et vérifié dans Stabileo, puis il repart avec ses sections et ses efforts aux extrémités."
    },
    {
      "k": "img",
      "base": "blog/interop-links",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo PRO, panneau Projet, avec un hangar en acier calculé dans la vue 3D. La carte Liaisons, liste STAAD.Pro, SAP2000, ETABS, SAF, IFC 4, Revit, Tekla Structures et IDEA StatiCa, avec des boutons pour ouvrir un modèle d’un autre logiciel, exporter un modèle vers un autre logiciel, se connecter en direct et demander un second avis.",
      "caption": "La carte Liaisons dans PRO › Projet : par fichier, en direct ou comme second avis sur les résultats."
    },
    {
      "k": "h",
      "t": "Ouvert et connecté"
    },
    {
      "k": "p",
      "t": "Parce que Stabileo est libre, chacun peut lire ce que calcule son solveur et comment : tout est dans le code et dans les tests. Le relier à des logiciels fermés, c’est ce qui rend cela utile au quotidien. Un bureau n’a pas à déplacer toute sa pratique vers un nouveau logiciel pour obtenir un second calcul qu’il peut lire ligne par ligne."
    },
    {
      "k": "h",
      "t": "Un second avis sur le même modèle"
    },
    {
      "k": "p",
      "t": "L’usage le plus direct est le second avis. Un modèle de SAP2000 ou d’ETABS est recalculé dans Stabileo, et ses réactions, déplacements, efforts, périodes et déplacements inter-étages sont comparés ligne par ligne aux résultats du logiciel lui-même. Chaque export public cohérent de SAP2000 que nous avons essayé concorde à moins de 0,3 %. Là où les deux diffèrent, la ligne mène au nœud ou à la barre."
    },
    {
      "k": "table",
      "caption": "Vérifié sur des données réelles",
      "head": [
        "Quoi",
        "Valeur"
      ],
      "rows": [
        [
          "Exemples STAAD.Pro publiés par Bentley, vérifiés",
          "7"
        ],
        [
          "Plus grand écart sur les réactions dans ces exemples (%)",
          "1"
        ],
        [
          "Plus grand écart sur les exports publics cohérents de SAP2000 (%)",
          "0,3"
        ],
        [
          "Second avis jugé concordant jusqu’à (%)",
          "2"
        ],
        [
          "Second avis jugé proche jusqu’à (%)",
          "5"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Par fichier ou en direct"
    },
    {
      "k": "p",
      "t": "Chaque échange passe par un même modèle en unités SI, et ce qui ne peut pas passer est listé avant de remplacer quoi que ce soit. Avec Stabileo Connect, un petit programme Windows qui tourne à côté de vos logiciels, la liaison est en direct : une mise à jour n’apporte que les changements que vous acceptez, en une seule étape d’annulation."
    },
    {
      "k": "p",
      "t": "Les intégrations sont en bêta et gratuites pendant que nous vérifions chacune avec les vrais logiciels."
    },
    {
      "k": "link",
      "slug": "/integrations",
      "t": "Tous les logiciels, le fonctionnement de chaque liaison et ce qui est prévu :"
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Comment nous vérifions les résultats du solveur :"
    }
  ]
};

export default body;
