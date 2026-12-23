import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Intégrations de Stabileo avec d’autres logiciels de calcul",
  "metaTitle": "Intégrations : Stabileo avec SAP2000, ETABS, STAAD.Pro, Revit, Tekla et IDEA StatiCa",
  "description": "Comment Stabileo échange des modèles avec d’autres logiciels : fichiers aller-retour, liaison en direct par Stabileo Connect et second avis sur les résultats.",
  "eyebrow": "Intégrations",
  "lead": "Stabileo travaille aux côtés des logiciels que votre équipe utilise déjà. Un modèle arrive d’un autre logiciel ou y retourne, par fichier ou en direct, et ses résultats peuvent être comparés à ceux de Stabileo. Elles se trouvent dans PRO, sous Projet › Liaisons.",
  "blocks": [
    {
      "k": "table",
      "text": true,
      "caption": "Logiciels et mode de liaison",
      "head": [
        "Logiciel",
        "Par fichier",
        "En direct",
        "Ce qui circule"
      ],
      "rows": [
        [
          "SAP2000",
          ".s2k aller-retour",
          "Avec Stabileo Connect",
          "Le modèle ; sections et efforts aux extrémités en retour ; résultats pour le second avis"
        ],
        [
          "ETABS",
          ".e2k aller-retour",
          "Avec Stabileo Connect",
          "Le modèle avec ses niveaux ; résultats pour le second avis"
        ],
        [
          "STAAD.Pro",
          ".std aller-retour",
          "Avec Stabileo Connect",
          "Le modèle ; sections et efforts aux extrémités en retour"
        ],
        [
          "Revit",
          "Son export",
          "Complément Revit",
          "Le modèle analytique"
        ],
        [
          "Tekla Structures",
          "Son export",
          "Passerelle Tekla",
          "Le modèle analytique"
        ],
        [
          "IDEA StatiCa",
          "Assemblages avec leurs efforts",
          "—",
          "Les vérifications des assemblages reviennent, les non conformes d’abord"
        ],
        [
          "RFEM, SCIA, FEM-Design, RISA-3D, Archicad",
          "SAF aller-retour",
          "—",
          "Le modèle"
        ],
        [
          "IFC 4",
          "Vue d’analyse structurelle",
          "—",
          "Le modèle"
        ],
        [
          "Excel",
          "Feuilles aller-retour",
          "—",
          "Le modèle et les résultats"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Par fichier"
    },
    {
      "k": "p",
      "t": "Chaque format passe par un même modèle d’échange, en unités SI avec Z vers le haut. Ce qui ne peut pas passer est listé avant de remplacer quoi que ce soit dans votre modèle. Les dalles et les voiles arrivent comme coques maillées, et les charges surfaciques sur les dalles sont conservées lors des mises à jour."
    },
    {
      "k": "h",
      "t": "En direct, avec Stabileo Connect"
    },
    {
      "k": "p",
      "t": "Stabileo Connect est un petit serveur qui tourne sur votre ordinateur Windows, à côté du logiciel et avec sa licence. Une fois appairé, un modèle lié se met à jour avec ce qui a changé seulement, et les sections et efforts aux extrémités reviennent. Rien ne se connecte avant que vous n’ouvriez sa boîte de dialogue."
    },
    {
      "k": "h",
      "t": "Un second avis"
    },
    {
      "k": "p",
      "t": "Calculez un modèle venu de SAP2000 ou d’ETABS et comparez réactions, déplacements, efforts dans les barres, périodes et déplacements inter-étages avec les résultats du logiciel lui-même. Chaque famille est classée concordante (jusqu’à 2 %), proche (jusqu’à 5 %) ou différente, chaque ligne mène à son nœud ou à sa barre, et la comparaison se télécharge en CSV."
    },
    {
      "k": "note",
      "t": "Les intégrations sont en bêta. Connect n’a pas encore d’installateur signé, et les adaptateurs en direct sont vérifiés avec chaque logiciel sous Windows."
    }
  ],
  "faqTitle": "Questions fréquentes",
  "faq": []
};

export default body;
