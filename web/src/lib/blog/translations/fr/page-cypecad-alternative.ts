import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Une alternative gratuite et open source à CYPECAD, du plan d’architecte aux plans de ferraillage",
  "description": "Un bâtiment en béton complet dans Stabileo : plan d’architecte, charges normatives, résultats, ferraillage automatique et plans en DXF et PDF.",
  "eyebrow": "Alternative à CYPECAD",
  "lead": "Stabileo est un logiciel d’analyse de structures gratuit et open source (AGPL-3.0) qui fonctionne dans le navigateur. Pour montrer comment on y travaille, nous avons traité un bâtiment en béton armé de bout en bout : du plan d’architecte en DXF à 27 planches de coffrage et de ferraillage, avec les charges normatives, des résultats contrôlés à la main et le ferraillage automatique. Les captures et les chiffres viennent de ce bâtiment, y compris ce qui n’a pas été vérifié. Le dimensionnement du béton est encore en phase de test, et nous disons à la fin dans quels cas CYPECAD reste le meilleur choix.",
  "blocks": [
    {
      "k": "h",
      "t": "Le bâtiment"
    },
    {
      "k": "p",
      "t": "Quatre niveaux de 15 × 9 m à Buenos Aires, avec des commerces au rez-de-chaussée et trois étages de logements : 540 m² au total. Nous avons dessiné nous-mêmes le plan d’architecte, avec ses murs, ses portes, ses fenêtres et son escalier. Nous avons utilisé les normes argentines CIRSOC, un béton H-30 et un acier ADN 420, sans action sismique."
    },
    {
      "k": "img",
      "base": "blog/building-rebar",
      "w": 1600,
      "h": 1237,
      "alt": "Vue 3D du ferraillage d’un bâtiment de quatre niveaux : treillis des dalles, poutres et poteaux avec leurs étriers, douze semelles et les escaliers en magenta",
      "caption": "Les 9 522 barres du bâtiment dans la vue 3D. En magenta, celles des escaliers : elles n’ont pas été vérifiées, et l’application les distingue des autres."
    },
    {
      "k": "table",
      "text": true,
      "caption": "La structure de l’exemple.",
      "head": [
        "Élément",
        "Nombre et dimensions"
      ],
      "rows": [
        [
          "Trame",
          "6 + 3 + 6 m par 5 + 4 m, avec 3,00 m entre niveaux"
        ],
        [
          "Poteaux",
          "12 de 30 × 30 cm, de la semelle à la toiture"
        ],
        [
          "Poutres",
          "28 de 20 × 50 cm, sept par niveau"
        ],
        [
          "Dalles",
          "21 panneaux pleins, 15 cm d’épaisseur"
        ],
        [
          "Escaliers",
          "Trois en U, un par étage, avec des marches de 16,7 × 30 cm"
        ]
      ]
    },
    {
      "k": "h",
      "t": "1. Du plan d’architecte à la structure"
    },
    {
      "k": "p",
      "t": "Dans Modeleurs › Bâtiment, on avance par étapes : niveaux, poteaux et voiles, poutres, dalles, escaliers et charges. La première demande les niveaux et le plan, en DXF ou en DWG. Notre fichier contenait deux plans côte à côte. L’application les a séparés, et nous avons attribué l’un au rez-de-chaussée et l’autre aux trois étages, avec la même origine. Ils restent en fond, à l’échelle, et on dessine par-dessus."
    },
    {
      "k": "p",
      "t": "Avec les murs sous les yeux, nous avons placé les poteaux à leurs croisements et les poutres sur les axes. Un poteau se dessine une seule fois et monte jusqu’au niveau choisi, et ce qui est dessiné au Floor 1 se répète aux étages marqués comme identiques. L’escalier est calculé à part : il montre sa coupe pendant qu’on le définit, contrôle la proportion des marches et transmet ses réactions aux poutres."
    },
    {
      "k": "img",
      "base": "blog/building-columns-en",
      "w": 1600,
      "h": 1000,
      "alt": "Stabileo PRO avec le plan d’architecte en fond et douze poteaux de 30 par 30 dessinés aux croisements des murs, à côté du panneau Bâtiment",
      "caption": "Les douze poteaux sur le rez-de-chaussée d’architecte. À droite, les étapes et la liste de ce qui a été dessiné."
    },
    {
      "k": "p",
      "t": "Le même parcours accepte des planchers à poutrelles, nervurés, alvéolaires, mixtes et précontraints par post-tension, des voiles, et des poteaux en acier ou en bois. Tout ce qui est dessiné en plan apparaît en même temps dans le modèle 3D."
    },
    {
      "k": "img",
      "base": "blog/building-model-en",
      "w": 1600,
      "h": 1152,
      "alt": "Modèle 3D du bâtiment avec poteaux, poutres, dalles et escaliers, les axes numérotés et les niveaux du rez-de-chaussée à la toiture",
      "caption": "Le modèle terminé, avec les axes et les niveaux du bâtiment."
    },
    {
      "k": "link",
      "slug": "stabileo-ai-from-dxf",
      "t": "Stabileo IA peut aussi proposer la structure à partir du plan :"
    },
    {
      "k": "h",
      "t": "2. Les charges, selon la norme"
    },
    {
      "k": "p",
      "t": "Dans Charges, on choisit la norme et on complète ce qui est propre à l’ouvrage. Nous avons saisi une chape de 8 cm, du carrelage et un faux plafond (1,77 kN/m²), 2,00 kN/m² de charge d’exploitation de logement plus 0,75 pour les cloisons légères, et un vent avec V = 45 m/s et une exposition B. Les murs sont appliqués en charges linéaires sur les poutres : 6,5 kN/m aux étages et 1,5 kN/m pour l’acrotère de la toiture."
    },
    {
      "k": "p",
      "t": "Avant de toucher au modèle, l’application montre l’avant et l’après. Elle génère ici 164 combinaisons, 98 de résistance et 66 de service, avec 32 cas de vent qui couvrent les directions, la pression intérieure et la torsion. Elle liste aussi les hypothèses retenues, ce que la génération ne couvre pas et le calcul de chaque valeur avec son article. Les charges saisies à la main sont conservées."
    },
    {
      "k": "img",
      "base": "blog/building-loads-en",
      "w": 1600,
      "h": 1199,
      "alt": "Boîte de dialogue de génération automatique des charges selon la norme, avec le tableau avant et après, les cas à examiner, les hypothèses et ce qui n’est pas couvert",
      "caption": "Le plan de charges avant son application. Il avertit qu’il s’ajoute à des cas déjà chargés. C’est ce que nous voulons ici, car les murs et les escaliers y étaient déjà."
    },
    {
      "k": "p",
      "t": "Le générateur travaille avec les normes CIRSOC, les Eurocodes avec et sans les annexes britanniques, l’ASCE 7 et les normes du Brésil, du Mexique, de la Colombie, du Pérou, du Chili, de l’Équateur, de la Bolivie, de l’Inde, de la Turquie, du Pakistan, du Bangladesh, du Vietnam et de l’Indonésie."
    },
    {
      "k": "link",
      "slug": "/coverage",
      "t": "L’état de chaque norme, pays par pays :"
    },
    {
      "k": "h",
      "t": "3. Les résultats, face à un calcul à la main"
    },
    {
      "k": "p",
      "t": "L’analyse est tridimensionnelle : les dalles sont maillées en plaques et chaque plancher travaille comme un diaphragme rigide. Nous contrôlons d’abord l’équilibre. Nous avons additionné à la main le poids du bâtiment et l’avons comparé aux réactions des douze semelles."
    },
    {
      "k": "table",
      "caption": "Les charges verticales, additionnées à la main, en kN. Les réactions du programme donnent la même chose : 5 474,41 kN de charges permanentes et 1 534,40 kN d’exploitation.",
      "head": [
        "Charge",
        "Calcul",
        "Total"
      ],
      "rows": [
        [
          "Dalles",
          "504 m² × 0,15 m × 25 kN/m³",
          "1 890,00"
        ],
        [
          "Chape, carrelage et faux plafond",
          "540 m² × 1,77 kN/m², sur les quatre niveaux",
          "955,80"
        ],
        [
          "Poutres",
          "324 m × 0,20 m × 0,50 m × 25 kN/m³",
          "810,00"
        ],
        [
          "Poteaux",
          "144 m × 0,30 m × 0,30 m × 25 kN/m³",
          "324,00"
        ],
        [
          "Murs et acrotère",
          "198 m × 6,5 kN/m + 48 m × 1,5 kN/m",
          "1 359,00"
        ],
        [
          "Escaliers",
          "Réactions des volées sur les poutres",
          "135,61"
        ],
        [
          "Total des charges permanentes",
          "",
          "5 474,41"
        ],
        [
          "Charge d’exploitation",
          "540 m² × 2,75 kN/m² + 49,40 kN des escaliers",
          "1 534,40"
        ]
      ]
    },
    {
      "k": "p",
      "t": "Deux simplifications vont dans le sens de la sécurité : la trémie de l’escalier porte la charge d’un plancher en plus de l’escalier, et la toiture porte la charge d’exploitation d’un étage de logements."
    },
    {
      "k": "p",
      "t": "Nous avons ensuite regardé les déplacements : 4,7 mm de déplacement latéral sous le vent, pour 12 m de hauteur, et 8,1 mm de flèche maximale des dalles sous 1,2 D + 1,6 L. Ce sont des valeurs élastiques, avec des sections non fissurées. Chaque cas, chaque combinaison et l’enveloppe se consultent en 3D et en tableaux, et s’exportent vers Excel."
    },
    {
      "k": "img",
      "base": "blog/building-moments-en",
      "w": 1600,
      "h": 1152,
      "alt": "Modèle 3D maillé avec les diagrammes de moments fléchissants des poutres et des poteaux pour la combinaison 1,2 D plus 1,6 L",
      "caption": "Moments fléchissants sous 1,2 D + 1,6 L, sur le modèle maillé."
    },
    {
      "k": "p",
      "t": "Le maillage des dalles est de 1 m. Nous avons refait le calcul et le dimensionnement à 0,5 m : les poteaux et les semelles ont reçu le même ferraillage, et pour les poutres et les dalles les écarts ont été d’une barre ou d’un pas d’espacement. Avec les deux maillages, les mêmes éléments sont vérifiés."
    },
    {
      "k": "h",
      "t": "4. Le ferraillage de tout le bâtiment"
    },
    {
      "k": "p",
      "t": "Fiches béton prend les 98 combinaisons de résistance et propose le ferraillage des poutres, poteaux, dalles, semelles et escaliers selon la norme choisie, ici CIRSOC 201-2025. Chaque ligne montre les barres, les étriers, le rapport entre sollicitation et résistance et la vérification déterminante. La proposition n’entre dans le projet que lorsqu’on l’adopte."
    },
    {
      "k": "table",
      "text": true,
      "caption": "Ce que l’application a proposé pour ce bâtiment.",
      "head": [
        "Éléments",
        "Vérifiés",
        "Ferraillage"
      ],
      "rows": [
        [
          "Poutres",
          "28 sur 28",
          "Barres filantes Ø10 et Ø12, renforts sur appuis et en travée, étriers Ø8 tous les 12,5 à 22,5 cm"
        ],
        [
          "Poteaux",
          "48 sur 48",
          "8 Ø12, taux de 1,00 %, cadres Ø6 tous les 17,5 cm"
        ],
        [
          "Dalles",
          "21 sur 21",
          "Ø8 tous les 15 à 17,5 cm"
        ],
        [
          "Semelles",
          "12 sur 12",
          "Ø16 tous les 20 cm, pour des semelles de 175 × 175 × 35 à 280 × 280 × 45 cm"
        ],
        [
          "Volées d’escalier",
          "0 sur 6",
          "Ø8 tous les 10 cm, mais il manque 5,7 cm d’épaisseur"
        ]
      ]
    },
    {
      "k": "p",
      "t": "À côté de la fiche s’ouvrent jusqu’à trois vues du même bâtiment : le plan, le ferraillage et la flèche des dalles, les semelles, un portique le long d’un axe ou les barres en 3D. Un clic sur un élément dans la vue ouvre sa ligne."
    },
    {
      "k": "img",
      "base": "blog/building-beams-en",
      "w": 1600,
      "h": 905,
      "alt": "Fiche des poutres avec les 28 poutres du bâtiment, leurs barres, étriers, rapport et état vérifié, à côté du portique de l’axe 2 avec les diagrammes de moments de ses quatre niveaux",
      "caption": "La fiche des poutres et, à côté, le portique de l’axe 2 avec ses moments. En bas, le compteur rappelle qu’il reste six volées d’escalier à résoudre."
    },
    {
      "k": "p",
      "t": "Chaque élément s’ouvre et se modifie : barres filantes, renforts par appui et par travée, étriers par zone. À chaque changement, la fiche redessine le détail des barres et refait les vérifications, avec leur article et le calcul pas à pas. Une ligne de lecture parcourt la poutre et donne les valeurs en chaque point : dans V5, à 2,00 m du poteau C10, le moment est de 42,5 kN·m et la résistance de 57,4 kN·m. Si aucun ferraillage ne suffit, l’application suggère une section ou un béton qui convient."
    },
    {
      "k": "img",
      "base": "blog/building-beam-detail-en",
      "w": 1600,
      "h": 1083,
      "alt": "Détail de la poutre V5 : élévation avec les barres A à E et les étriers, diagrammes de moment et d’effort tranchant avec leurs valeurs face à la résistance, et lecture à x = 2,00 m",
      "caption": "La poutre V5. En haut, les barres avec leur repère et leur longueur. En bas, les moments et les efforts tranchants en couleur, la résistance en tirets et la lecture à 2,00 m."
    },
    {
      "k": "p",
      "t": "Pour les poteaux, chaque combinaison est un point du diagramme d’interaction, dans deux plans et en 3D. Au rez-de-chaussée, C6 atteint 42 % de sa résistance pour la plus défavorable, et l’application signale qu’avec ces efforts une section de 25 × 25 cm suffirait."
    },
    {
      "k": "img",
      "base": "blog/building-column-en",
      "w": 1600,
      "h": 862,
      "alt": "Fiche du poteau C6 avec les diagrammes d’interaction N–Mx, N–My et Mx–My, la surface en 3D, la section à la résistance et, à côté, la cage d’armatures",
      "caption": "Le poteau C6 au rez-de-chaussée : les combinaisons dans le diagramme d’interaction, la section à la résistance et, à côté, ses barres."
    },
    {
      "k": "p",
      "t": "Pour les dalles, une vue montre toutes les barres en plan et une autre le taux de travail. Au premier niveau, le point le plus sollicité est l’appui sur la poutre V2, à 94 %."
    },
    {
      "k": "img",
      "base": "blog/building-slab-plan-en",
      "w": 1600,
      "h": 1043,
      "alt": "Plan des dalles du premier niveau avec les barres inférieures et supérieures dessinées, chacune avec son repère, son diamètre, son espacement et sa longueur",
      "caption": "Les dalles du premier niveau : barres inférieures et supérieures, avec repère, espacement et longueur."
    },
    {
      "k": "p",
      "t": "Unifier regroupe les ferraillages proches et redimensionne toute la structure pour les vérifier. Avec un surcoût admis de 10 %, les ferraillages différents passeraient ici de 19 à 11 et les repères de barres de 133 à 111, pour 2,3 % d’acier en plus. Pour cet exemple, nous avons gardé la proposition d’origine."
    },
    {
      "k": "p",
      "t": "Les escaliers restent à la charge de l’ingénieur. La fiche dessine chacun en entier et le vérifie avec une portée de 3,70 m, jusqu’au bord du palier. En flexion, Ø8 tous les 10 cm suffit, mais les volées ont 15 cm d’épaisseur et le minimum sans calcul de flèche est de 20,7 cm. On peut épaissir la dalle, ajouter une poutre palière ou justifier les 15 cm par un calcul de flèche. En attendant, l’application les compte au bas de chaque fiche, les colore en magenta dans la 3D et les laisse hors des plans."
    },
    {
      "k": "img",
      "base": "blog/building-stair-en",
      "w": 1600,
      "h": 1125,
      "alt": "Coupe de l’escalier du rez-de-chaussée : première volée de neuf marches avec son palier, ses appuis, ses cotes et ses barres Ø8 numérotées, et la deuxième volée en gris",
      "caption": "L’escalier du rez-de-chaussée : la première volée avec son palier, ses appuis et ses barres, et la deuxième en gris."
    },
    {
      "k": "p",
      "t": "Pour les fondations, l’application compare cinq dispositions avec la même contrainte admissible. Nous avons saisi 150 kPa, une valeur supposée : la vraie vient de l’étude de sol. Les douze semelles isolées sont vérifiées avec 21,6 m³ de béton, et les semelles filantes avec 47,5 m³. Le radier et les pieux, avec les données par défaut, ont des éléments non vérifiés."
    },
    {
      "k": "img",
      "base": "blog/building-footings-en",
      "w": 1600,
      "h": 939,
      "alt": "Fiche des semelles avec la contrainte admissible du sol, la comparaison de cinq dispositions de fondation et, à côté, le plan avec les treillis des douze semelles",
      "caption": "Les cinq fondations côte à côte, et le ferraillage des douze semelles en plan. Celle qu’on adopte passe dans la vue 3D, la nomenclature de façonnage et les plans."
    },
    {
      "k": "p",
      "t": "Outre CIRSOC 201, il y a des normes de béton pour les États-Unis, l’Union européenne, le Royaume-Uni, l’Espagne, l’Italie, le Brésil, le Mexique, la Colombie, le Chili, le Pérou, l’Inde, la Turquie, le Bangladesh et l’Indonésie. CIRSOC 201 et l’IS 456 indienne ont été confrontées à des exemples résolus publiés. Les autres ont leurs tests et attendent encore cette étape."
    },
    {
      "k": "h",
      "t": "5. Les plans de coffrage et de ferraillage"
    },
    {
      "k": "p",
      "t": "Plans compose les planches en A3, A1 ou A0, avec les niveaux et les types d’éléments choisis, et les télécharge dans un fichier zip : un DXF par planche et un PDF avec toutes. Ce qui se répète est dessiné une seule fois, avec sa quantité : les 48 tronçons de poteau tiennent en quatre dessins et les douze semelles en six. Ce bâtiment a donné 27 planches A1 : 19 de poutres et de plans de structure, trois de poteaux, trois de dalles et deux de semelles."
    },
    {
      "k": "p",
      "t": "La première planche indique les matériaux, les enrobages et les longueurs d’ancrage et de recouvrement. Sur les plans de structure, le ferraillage est écrit le long de chaque poutre, et le plan de fondations donne les dimensions et le niveau de chaque semelle."
    },
    {
      "k": "img",
      "base": "blog/building-plan-sheet-en",
      "w": 1600,
      "h": 1125,
      "alt": "Plan exporté : plan de structure du Floor 1 avec les axes, les cotes et le ferraillage écrit le long de chaque poutre",
      "caption": "Plan de structure du Floor 1. Extrait de la planche E-01, au 1:50."
    },
    {
      "k": "img",
      "base": "blog/building-foundation-sheet-en",
      "w": 1600,
      "h": 1160,
      "alt": "Plan exporté : plan de fondations avec les axes et les douze semelles, chacune avec ses dimensions, son niveau et ses cotes par rapport à l’axe",
      "caption": "Plan de fondations, coté depuis les axes. Extrait de la planche E-26, au 1:50."
    },
    {
      "k": "p",
      "t": "Les planches de poutres contiennent l’élévation, le détail des barres, les coupes et la nomenclature."
    },
    {
      "k": "img",
      "base": "blog/building-beam-sheet-en",
      "w": 1600,
      "h": 919,
      "alt": "Plan exporté : élévation de la poutre V5 avec ses étriers et le détail coté des barres A à E",
      "caption": "Élévation et détail des barres de la poutre V5. Extrait de la planche E-05, au 1:20."
    },
    {
      "k": "img",
      "base": "blog/building-bar-schedule-en",
      "w": 1600,
      "h": 778,
      "alt": "Plan exporté : nomenclature des barres de la poutre V5 avec repère, diamètre, croquis, quantité, longueurs et poids",
      "caption": "La nomenclature de la même poutre : 97,9 kg d’acier."
    },
    {
      "k": "p",
      "t": "Ce qui n’est pas vérifié reste dehors. À l’export, l’application a listé les six volées d’escalier et ne les a pas dessinées. Tant que le module est en phase de test, chaque planche porte cet avis à côté du cartouche."
    },
    {
      "k": "p",
      "t": "La nomenclature de façonnage réunit tout le bâtiment : 11 007 kg d’acier en 9 337 barres, sans les escaliers, soit environ 20 kg par mètre carré. Avec 10 % de chutes, la commande est de 12 108 kg. Elle s’exporte en CSV et en BVBS, le format que lisent les machines à façonner."
    },
    {
      "k": "h",
      "t": "Essayez-le sur un bâtiment semblable"
    },
    {
      "k": "app",
      "mode": "pro",
      "query": "example=pro-rc-four-storey",
      "label": "Ouvrir le bâtiment dans Stabileo PRO",
      "t": "La bibliothèque de Stabileo PRO contient un autre bâtiment en béton de quatre niveaux, avec ses charges déjà générées. Ouvrez-le, cliquez sur Calculer et passez aux Fiches béton :"
    },
    {
      "k": "h",
      "t": "Quand CYPECAD reste le meilleur choix"
    },
    {
      "k": "ul",
      "items": [
        "Si vous comptez utiliser les résultats sans autre contrôle. Une revue interne a trouvé des erreurs dans la génération automatique des charges et dans le dimensionnement du béton, et les corrections sont en cours. L’application le signale et demande une vérification indépendante.",
        "Si vous avez besoin d’un logiciel utilisé depuis des décennies, ou revu par un ingénieur agréé indépendant. Cette revue n’a pas encore été faite.",
        "Si vous devez savoir à quel point les résultats des deux programmes sont proches. Nous n’avons pas calculé ce bâtiment dans CYPECAD.",
        "Si votre bureau échange des fichiers CYPECAD. Stabileo ne les ouvre pas et ne les écrit pas.",
        "Si le bâtiment est très grand. Le calcul se fait dans la mémoire du navigateur, et un maillage fin avec beaucoup de cas de vent peut l’épuiser."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/under-audit.md",
      "label": "Charges automatiques et dimensionnement du béton en cours d’audit",
      "t": "Les erreurs ouvertes sont publiées, une par une :"
    },
    {
      "k": "note",
      "t": "CYPECAD est une marque de CYPE Ingenieros. Stabileo n’est ni affilié à CYPE ni soutenu par CYPE. Nous avons réalisé nous-mêmes le bâtiment de cette page et son plan d’architecte."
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
      "q": "Stabileo ouvre-t-il les fichiers CYPECAD ?",
      "a": "Non. Il ouvre des plans en DXF et DWG, des modèles IFC, ses propres fichiers et un modèle Excel. Pour reprendre un bâtiment, on peut partir du même plan d’architecte."
    },
    {
      "q": "Stabileo et CYPECAD donnent-ils les mêmes résultats ?",
      "a": "Nous ne l’avons pas mesuré. Pour le bâtiment de cette page, nous avons contrôlé l’équilibre par un calcul à la main et refait l’analyse avec un maillage plus fin. Nous comparons les modèles de barres avec d’autres programmes sur les pages STAAD.Pro et fiabilité."
    },
    {
      "q": "Que fait l’application toute seule, et que dois-je décider ?",
      "a": "L’application génère les charges, calcule, propose le ferraillage et compose les plans. Vous décidez de la position des poteaux et des poutres, des sections, des données de l’ouvrage et de la contrainte du sol, et vous adoptez ou modifiez chaque ferraillage."
    },
    {
      "q": "Puis-je remettre les plans tels quels ?",
      "a": "Relisez-les d’abord, comme avec n’importe quel programme. Ils portent aujourd’hui un avis de module en phase de test, et la responsabilité reste celle du professionnel qui les signe."
    },
    {
      "q": "Stabileo est-il vraiment gratuit ?",
      "a": "Le programme principal, pour l’analyse de structures dans le navigateur, est open source et gratuit pour tout le monde. Les modules de dimensionnement normatif sont gratuits pour les universités et pour ceux qui nous aident à les tester. Stabileo IA est payant pour tout le monde, universités comprises, avec l’abonnement Stabileo+. Si vous utilisez votre propre clé d’un fournisseur d’IA, c’est lui qui vous facture et vous n’avez pas besoin de Stabileo+."
    },
    {
      "q": "Fonctionne-t-il sur Mac ou Linux ?",
      "a": "Oui. Il fonctionne dans n'importe quel navigateur récent, sur n'importe quel système d'exploitation."
    }
  ]
};

export default body;
