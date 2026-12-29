import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Intégrations de Stabileo avec d’autres logiciels de calcul",
  "metaTitle": "Intégrations : Stabileo avec SAP2000, ETABS, STAAD.Pro, Revit, Tekla et IDEA StatiCa",
  "description": "Comment Stabileo échange des modèles avec d’autres logiciels : fichiers aller-retour, liaison en direct par Stabileo Connect et second avis sur les résultats.",
  "eyebrow": "Intégrations",
  "lead": "Stabileo travaille aux côtés des logiciels que votre équipe utilise déjà. Un modèle arrive d’un autre logiciel ou y retourne, par fichier ou en direct, et ses résultats peuvent être comparés à ceux de Stabileo. Elles se trouvent dans PRO, sous Projet › Liaisons.",
  "blocks": [
    {
      "k": "h",
      "t": "Disponibles aujourd’hui"
    },
    {
      "k": "table",
      "text": true,
      "caption": "Ce que chaque logiciel échange, par fichier et en direct",
      "head": [
        "Logiciel",
        "Par fichier",
        "En direct",
        "Ce qui circule"
      ],
      "rows": [
        [
          "STAAD.Pro",
          ".std aller-retour",
          "OpenSTAAD, par Stabileo Connect",
          "Le modèle ; sections et efforts aux extrémités en retour"
        ],
        [
          "SAP2000",
          ".s2k et .$2k aller-retour",
          "API CSI, par Stabileo Connect",
          "Le modèle ; sections, efforts aux extrémités et résultats pour le second avis"
        ],
        [
          "ETABS",
          ".e2k et .$et aller-retour",
          "API CSI, par Stabileo Connect",
          "Le modèle avec ses niveaux, diaphragmes et source de masse ; résultats pour le second avis"
        ],
        [
          "Revit 2024–2027",
          "Son export, en .json",
          "Complément Revit",
          "Le modèle analytique ; sections et efforts aux extrémités en retour"
        ],
        [
          "Tekla Structures 2024–2026",
          "Son export, en .json",
          "Passerelle Tekla",
          "Le modèle analytique ; sections et efforts aux extrémités en retour"
        ],
        [
          "IDEA StatiCa",
          "—",
          "Par Stabileo Connect",
          "Les assemblages partent avec leurs efforts ; les vérifications CBFEM reviennent, les non conformes d’abord"
        ],
        [
          "RFEM, SCIA, FEM-Design, RISA-3D, Archicad, IDEA Checkbot",
          "SAF (.xlsx) aller-retour",
          "—",
          "Le modèle"
        ],
        [
          "IFC 4",
          "Vue d’analyse structurelle, aller-retour",
          "—",
          "Le modèle"
        ],
        [
          "Excel",
          "Feuilles aller-retour",
          "—",
          "Le modèle et les résultats"
        ],
        [
          "DXF",
          "Plans et portiques, en entrée",
          "—",
          "La géométrie sur laquelle modéliser"
        ]
      ]
    },
    {
      "k": "h",
      "t": "Où les trouver"
    },
    {
      "k": "p",
      "t": "Dans PRO, ouvrez Projet. La carte Liaisons, sous Importer/Exporter, liste les logiciels et, quand un projet est lié, nomme le logiciel et le document. À l’intérieur, trois groupes : par fichier, en direct et comparer les résultats. Rien ne s’exécute avant que vous n’appuyiez sur un bouton."
    },
    {
      "k": "h",
      "t": "Par fichier"
    },
    {
      "k": "p",
      "t": "Chaque format passe par un même modèle d’échange, en unités SI avec Z vers le haut. Ce qui ne peut pas passer est listé avant de remplacer quoi que ce soit, et Ctrl+Z rend le modèle que vous aviez. Les dalles et les voiles arrivent comme coques maillées, et les charges surfaciques sur les dalles deviennent des charges de plancher conservées lors des mises à jour."
    },
    {
      "k": "h",
      "t": "En direct, par Stabileo Connect"
    },
    {
      "k": "p",
      "t": "Stabileo Connect est un petit programme Windows qui tourne à côté de vos logiciels, avec leurs licences, et n’écoute que sur votre propre ordinateur. Le navigateur s’appaire avec un code à six chiffres valable une seule fois. Un projet lié garde les identifiants de l’autre logiciel, une mise à jour n’applique que les changements choisis en une seule étape d’annulation, et les sections et efforts aux extrémités reviennent après que vous avez accepté la liste des changements. Chaque adaptateur se vérifie lui-même et dit quoi corriger, et Connect n’est contacté qu’à l’ouverture de sa boîte de dialogue."
    },
    {
      "k": "h",
      "t": "Un second avis"
    },
    {
      "k": "p",
      "t": "Calculez un modèle venu de SAP2000 ou d’ETABS et comparez réactions, réaction à la base, déplacements, efforts aux mêmes stations, périodes et déplacements inter-étages avec les résultats du logiciel lui-même, lus dans un tableur, un export de tableaux, des tableaux imprimés ou en direct par Connect. Chaque famille est classée concordante (jusqu’à 2 %), proche (jusqu’à 5 %) ou différente, chaque ligne mène à son nœud ou à sa barre, et la comparaison se télécharge en CSV."
    },
    {
      "k": "h",
      "t": "Vérifié sur des données réelles"
    },
    {
      "k": "ul",
      "items": [
        "Les sept exemples STAAD.Pro publiés par Bentley : totaux égaux à la vérification statique de STAAD lui-même, et réactions à moins de 1 %.",
        "Exports publics de SAP2000 : chaque export cohérent concorde avec Stabileo à moins de 0,3 %.",
        "La convention de signes entre les logiciels CSI et Stabileo, vérifiée sur des résultats réels pour les six efforts."
      ]
    },
    {
      "k": "h",
      "t": "Prévues"
    },
    {
      "k": "table",
      "text": true,
      "caption": "Ce qui vient ensuite, et ce qu’il faut à chacune",
      "head": [
        "Intégration",
        "État",
        "Ce qu’il faut"
      ],
      "rows": [
        [
          "Stabileo Connect",
          "En préparation",
          "Un installateur signé, une page de téléchargement et une authentification mutuelle entre Connect et le navigateur"
        ],
        [
          "Rhino (.3dm)",
          "En revue",
          "Ouvrir des modèles Rhino comme géométrie à analyser"
        ],
        [
          "RFEM",
          "Prévue, en direct",
          "La licence d’API de Dlubal ; aujourd’hui les modèles RFEM passent par SAF"
        ],
        [
          "RAM Structural System",
          "Prévue",
          "Un échange par ISM"
        ],
        [
          "OpenSTAAD, CSI, Revit, Tekla, IDEA StatiCa",
          "En test",
          "Chaque adaptateur en direct vérifié avec le vrai logiciel sous Windows"
        ]
      ]
    },
    {
      "k": "note",
      "t": "Les intégrations sont en bêta et gratuites pour l’instant."
    },
    {
      "k": "link",
      "slug": "/mcp",
      "t": "Pour demander un calcul depuis Claude, Codex ou Cursor :"
    }
  ],
  "faqTitle": "Questions fréquentes",
  "faq": []
};

export default body;
