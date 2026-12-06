import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "19 articles ouverts : théorèmes démontrés et séismes réellement enregistrés",
  "excerpt": "Nous publions 19 articles en mécanique des structures sous CC BY 4.0, et 18 bibliothèques de preuves Lean 4 : dix de mathématiques appliquées et de vérification formelle, neuf de génie des structures, parasismique et géotechnique. Leurs résultats, et ce qu’aucun n’est : un outil de dimensionnement.",
  "blocks": [
    {
      "k": "p",
      "t": "Le 5 décembre, nous avons publié la version v8.3.0 de nos recherches en mécanique des structures : 19 manuscrits de Federico Carrone, Bautista Chesta et Diego Kingston (FIUBA et Stabileo), avec leurs preuves, leurs vérificateurs et leurs données. Zenodo en compte 20 notices, une par article plus une pour l’archive complète, toutes en accès libre sous CC BY 4.0. Zenodo conserve l’instantané public complet, et le dépôt Stabileo sur GitHub héberge un miroir de la version, sans les fichiers internes privés."
    },
    {
      "k": "note",
      "t": "Recherche, pas un outil de dimensionnement. Ce sont des prépublications : aucune n’a encore été évaluée par les pairs d’une revue, et les revues citées ci-dessous sont des cibles, pas des acceptations. Rien de ce qu’elles contiennent ne change la façon dont Stabileo calcule un résultat de dimensionnement."
    },
    {
      "k": "table",
      "caption": "La version v8.3.0 en chiffres. Chaque bibliothèque Lean se compile avec zéro sorry et n’utilise que les axiomes standard propext, Classical.choice et Quot.sound.",
      "head": [
        "Élément",
        "Nombre"
      ],
      "rows": [
        ["Articles", "19"],
        ["Notices Zenodo (19 articles et l’archive complète)", "20"],
        ["Bibliothèques Lean 4", "18"],
        ["Fichiers Lean", "88"],
        ["Déclarations démontrées", "1 603"],
        ["dont theorem", "844"],
        ["dont lemma", "759"],
        ["Lignes de Lean", "62 618"],
        ["sorry", "0"],
        ["Accélérogrammes enregistrés dans les articles 04 et 19", "149"],
        ["Séismes dont proviennent ces enregistrements", "21"],
        ["Calculs Stabileo de la série principale dans l’article 04", "99 028"],
        ["Total de la campagne de l’article 04, dont 54 calculs à pas raffiné", "99 082"],
        ["Historiques OpenSeesPy 3.8.0 dans l’article 19", "1 341"],
        ["Fichiers hachés dans le manifeste horodaté", "1 244"]
      ]
    },
    {
      "k": "h",
      "t": "Deux types d’articles"
    },
    {
      "k": "p",
      "t": "Les 19 articles se répartissent selon ce qu’ils affirment et la manière dont l’affirmation est vérifiée, non selon leur sujet. Dix relèvent des mathématiques appliquées : ils cherchent ce qui est exactement vrai d’un modèle mécanique et répondent par un théorème, une constante optimale et, pour des énoncés de dimension finie sélectionnés, une preuve vérifiée par ordinateur. La plupart visent les revues de la SIAM (SIAP, SICON), JMPS, CMAME et Structural and Multidisciplinary Optimization. Neuf relèvent de l’ingénierie : ils cherchent ce qui arrive aux portiques, aux isolateurs, à la maçonnerie et aux sols sous des séismes enregistrés ou des charges réelles, et où les règles de la pratique sont mises en défaut. Ils répondent par la simulation non linéaire sur des mouvements du sol enregistrés, des certificats exacts, un second solveur indépendant lorsqu’il s’applique, et les clauses réglementaires elles-mêmes. La plupart visent Earthquake Engineering and Structural Dynamics (EESD), l’International Journal of Solids and Structures, Computers and Geotechnics et Engineering Structures."
    },
    {
      "k": "p",
      "t": "Les séismes apparaissent dans les deux volets, et c’est tout l’intérêt de cette séparation. L’article 17 démontre quel déplacement relatif deux bâtiments linéaires peuvent atteindre sous un spectre de réponse commun ; l’article 19 pose la même question pour des bâtiments qui plastifient et 149 mouvements du sol enregistrés, et trouve où la réponse linéaire cesse d’être valable."
    },
    {
      "k": "h",
      "t": "Volet 1 : ce qui est exactement vrai"
    },
    {
      "k": "p",
      "t": "Un article du volet 1 énonce un théorème et le démontre. Les outils sont ceux de l’analyse appliquée : grandes déviations, commande minimax, dualité sur les mesures de Radon, matrices de transfert symplectiques et théorie spectrale inverse. Des énoncés de dimension finie sélectionnés, fixés dans la bibliothèque Lean de chaque article (algèbre, matrices, inégalités d’énergie et témoins rationnels), sont démontrés une seconde fois en Lean 4, de sorte que l’ordinateur en vérifie chaque étape. Les nombres qui ne s’écrivent pas sous forme close sont encadrés par arithmétique d’intervalles avec arrondi dirigé, ou calculés exactement en arithmétique rationnelle. Chaque article précise quels énoncés sont vérifiés par la machine et lesquels sont démontrés à la main."
    },
    {
      "k": "table",
      "caption": "Volet 1 : mathématiques appliquées, commande optimale et vérification formelle.",
      "head": [
        "Article",
        "Question",
        "Revue visée"
      ],
      "rows": [
        ["01", "Quand un oscillateur élastoplastique soumis à la gravité s’effondre-t-il sous une faible excitation aléatoire ?", "JMPS / SIAP"],
        ["02", "La minimisation de l’énergie d’excitation commute-t-elle avec la limite rigide-plastique dans une barre de cisaillement amortie ?", "IJSS / JMPS"],
        ["08", "Les bornes d’erreur des éléments finis 3D peuvent-elles être certifiées exactement, par un vérificateur lui-même vérifié par machine ?", "CMAME"],
        ["09", "Que peut-on démontrer sur la probabilité d’effondrement au-delà d’une barrière d’énergie déterministe ?", "Structural Safety"],
        ["12", "Un treillis de poids minimal soumis au flambement d’Euler est-il globalement optimal, et peut-on le certifier ?", "SMO"],
        ["13", "Une tenségrité est-elle superstable, et jusqu’où peut aller le retour brusque d’une paire de câbles qui se détend ?", "IJSS / JSV"],
        ["14", "Comment flambe une barre posée sur des appuis à espacement aléatoire ?", "SIAP"],
        ["15", "Que peut certifier un spectre de vibration complet sur la capacité portante statique ?", "SIAP"],
        ["16", "Que coûte à un isolateur à course limitée de n’avoir aucune anticipation du séisme ?", "SICON"],
        ["17", "Quel déplacement relatif deux bâtiments linéaires peuvent-ils atteindre sous un spectre de réponse commun ?", "SIAP"]
      ]
    },
    {
      "k": "ul",
      "items": [
        "Article 01 : dans un oscillateur élastoplastique déstabilisé par la gravité (P-Δ) et excité par un bruit blanc faible, la première plastification règle l’horloge de l’effondrement. Les temps moyens jusqu’à la première plastification, jusqu’à l’entrée dans le bassin d’emballement et jusqu’au déplacement d’effondrement partagent un même exposant de Freidlin–Wentzell, S = c(1 − θ)·Fy·qy, tant que l’écrouissage reste inférieur au rapport de rigidité géométrique dû à la gravité (α < θ). Tout chemin déterministe vers l’effondrement coûte strictement plus, au moins cinq fois plus à θ = 0,2 sans écrouissage. Lorsque l’écrouissage cinématique atteint le rapport de rigidité géométrique dû à la gravité, la fonction de taux saute : c’est une transition de phase, avec sa propre loi d’échelle. Pour les ossatures duales de deux étages, un seul nombre de redistribution décide lequel des deux mécanismes d’effondrement se produit.",
        "Article 14 : une poutre reposant sur des appuis séparés par des intervalles aléatoires flambe sous une charge fixée par son seul intervalle le plus long, une fois chaque intervalle corrigé de la souplesse de ses voisins. La démonstration passe par des matrices de transfert symplectiques 4×4 et une récurrence de Riccati matricielle, et la longueur de flambement centrée suit une loi des valeurs extrêmes de Gumbel décalée de cette souplesse.",
        "Article 15 : pour un bâtiment à cisaillement élastique parfaitement plastique, un ensemble complet de fréquences propres ne détermine pas la charge de ruine plastique, et l’article borne exactement cette ambiguïté. Des données modales complètes mesurées au premier et au dernier étage déterminent tous les rapports de rigidité et de masse à un facteur d’échelle près, sans hypothèse a priori sur les masses. Des réseaux de capteurs contigus à la base ou en toiture présentent des seuils exacts, en nombre d’étages instrumentés, où la reconstruction des rigidités passe de possible à impossible, à masses connues : les masses instrumentées et la masse totale au-dessus du réseau pour un réseau à la base, les masses instrumentées en toiture pour un réseau en toiture. Avec deux modes mesurés et des masses connues, la charge de ruine peut être certifiée sous une condition énoncée, même lorsque les rigidités des étages supérieurs ne peuvent pas être retrouvées. Plusieurs cas sont tranchés par des preuves d’intervalles de Krawczyk menées à 55 chiffres.",
        "Article 16 : le prix minimax exact de l’absence d’anticipation dans un isolateur à course limitée. Lorsque le mouvement du sol est perçu en retard, il existe une course seuil en deçà de laquelle l’effort de commande dans le pire cas diverge comme 1/δ. Sur le continuum d’impulsions de l’article, la constante vaut exactement v²/4, soit deux fois la valeur obtenue pour les deux impulsions extrêmes. Sans anticipation et avec une course de 0,25 m, un certificat rationnel exact montre que le coût dépasse d’au moins 19,80 % celui de la paire extrême purement inertielle. Sur 83 mouvements du sol enregistrés tenus à l’écart de la conception, une anticipation de 2 secondes fait passer le rapport d’effort d’environ 8,6 à environ 1,5 ; ce dernier chiffre est numérique et conditionnel.",
        "Article 17 : le plus grand déplacement relatif de deux oscillateurs linéaires sous un même spectre de réponse est un problème de mesure minimale sur les mesures de Radon, résolu exactement. Dans la limite d’enveloppe lente, il admet une forme close dans deux régimes, avec un point explicite où la règle de la racine carrée de la somme des carrés (SRSS) est franchie, et l’extremum à rayons égaux vaut √2 fois la règle limite de différence spectrale. Les clauses d’écartement entre bâtiments de l’ASCE 7-22 §12.12.2 et de l’EN 1998-1 §4.4.2.7 posent exactement cette question.",
        "Article 08 : des bornes d’erreur garanties pour l’élasticité 3D en tétraèdres quadratiques, calculées exactement. Un solveur non fiable construit des contraintes équilibrées sur des subdivisions d’Alfeld, chaque résidu d’équilibre étant exactement nul sur les rationnels ; un vérificateur démontré en Lean 4 les accepte ou les rejette. Il rejoue jusqu’à 50 400 sous-tétraèdres (245 889 degrés de liberté) en 33,9 s, et sur le coin de Fichera le raffinement adaptatif a abaissé la borne certifiée de l’erreur relative de 51,39 % à 21,38 %.",
        "Article 12 : les treillis de poids minimal une fois le flambement d’Euler pris en compte. Les conceptions obtenues par mise à l’échelle de la solution plastique de Michell sont jusqu’à 39,7 % plus lourdes que des conceptions certifiées admissibles. L’optimalité globale est certifiée par des arbres de Positivstellensatz avec branchement, et dans les treillis élastiques l’optimum se trouve sur une branche dégénérée, détachée de l’intérieur de l’espace de conception.",
        "Articles 02, 09 et 13 : les conditions dans lesquelles la limite rigide-plastique dynamique commute avec la minimisation de l’énergie dans une barre de cisaillement amortie, avec un point tricritique près de α = 0,3873 et un écart de rayonnement qui rompt la commutation, démontré pour un modèle de contact stationnaire réduit tandis que le résultat correspondant pour l’EDP du continuum reste ouvert (02) ; une borne non asymptotique de la probabilité d’effondrement au-delà d’une barrière d’énergie déterministe, construite à partir des mesures gaussiennes de Mathlib (09) ; et la superstabilité de Connelly des tenségrités, vérifiée en arithmétique rationnelle exacte, avec des bornes de retour brusque pour une paire de câbles qui se détend (13)."
      ]
    },
    {
      "k": "h",
      "t": "Volet 2 : ce qui se passe sous des séismes réels"
    },
    {
      "k": "p",
      "t": "Un article du volet 2 part d’une structure et d’une règle qu’utilisent les ingénieurs. Les modèles sont non linéaires : rotules plastiques, contact, frottement sec, basculement, écoulement non associé. Les mouvements du sol sont enregistrés, non synthétiques : les articles 04 et 19 utilisent 149 enregistrements issus de 21 séismes survenus entre 1999 et 2023. Les articles 04 et 19 sont contrôlés par un solveur indépendant, OpenSeesPy 3.8.0, et les analyses dynamiques incrémentales de l’article 04 tournent sur le propre solveur non linéaire de Stabileo, avec factorisation bande et mises à jour de Woodbury. Les articles 10 et 11 reposent plutôt sur des certificats rationnels exacts et des témoins d’effondrement. Les règles mises à l’épreuve sont nommées, clause par clause : ASCE 7-22, Eurocode 8, SRSS, la DDC de Kasai, la linéarisation équivalente, la réduction de Davis. Lorsqu’une règle est mise en défaut, l’article dit où et de combien."
    },
    {
      "k": "table",
      "caption": "Volet 2 : génie des structures, génie parasismique et géotechnique.",
      "head": [
        "Article",
        "Question",
        "Revue visée"
      ],
      "rows": [
        ["03", "La limite du passage d’une rigidité élastique à une base rigide est-elle régulière lorsque l’énergie de la secousse est bornée ?", "IJSS / JMPS"],
        ["04", "Une enveloppe de cisaillement peut-elle empêcher la localisation de l’effondrement dans les étages supérieurs des portiques métalliques autostables ?", "EESD / Engineering Structures"],
        ["05", "Quand la linéarisation équivalente évalue-t-elle mal l’énergie sismique nécessaire à la ruine ?", "EESD / Earthquake Spectra"],
        ["06", "Quelle est l’intensité d’Arias minimale qui renverse un bloc en basculement ?", "EESD / PRSA"],
        ["07", "Quelle est l’intensité d’Arias minimale qui amène un isolateur à pendule à friction à un déplacement donné ?", "EESD / SIAP"],
        ["10", "Pourquoi une borne inférieure sûre pour la maçonnerie à joints secs diminue-t-elle quand le frottement augmente, et comment la corriger ?", "IJSS / CMAME"],
        ["11", "Quand la réduction associée de Davis pour les sols et les roches n’est-elle pas sûre ?", "Computers and Geotechnics"],
        ["18", "Bornes inférieures énergétiques pour la plastification biaxiale et la torsion des diaphragmes (prépublication de travail)", "Engineering Structures"],
        ["19", "L’asymétrie de plastification met-elle en défaut les règles d’écartement entre bâtiments adjacents ?", "EESD"]
      ]
    },
    {
      "k": "ul",
      "items": [
        "Article 04 : les portiques métalliques autostables plans idéalisés, sans remplissage, dimensionnés avec le profil de forces latérales équivalentes de l’ASCE 7-22 tendent à s’effondrer dans leurs étages supérieurs. Un continuum de cisaillement à rigidité parabolique a pour modes les polynômes de Legendre impairs, ce qui donne une amplification en forme close pour les étages supérieurs. Sur des archétypes de 4 à 20 étages, 149 enregistrements et 99 028 calculs Stabileo de la série principale, contrôlés avec OpenSeesPy : dans le portique de 8 étages avec amortissement modal, redistribuer le cisaillement fait passer la localisation de l’effondrement dans la moitié supérieure de 73,2 % à 3,4 %, avec 1,3 % d’acier en moins et une intensité d’effondrement supérieure de 24,4 %. L’enveloppe des étages supérieurs supprime les effondrements déterminants au dernier étage (0 sur 149) de 8 à 20 étages. Elle surpasse nettement la distribution de Chao–Goel–Lee à 8 et 12 étages ; à 20 étages, la comparaison n’est pas tranchée. Les archétypes omettent l’effort tranchant minimal à la base de l’ASCE 7-22, et tous les archétypes de 20 étages dépassent la limite du coefficient de stabilité : ce sont donc des modèles de recherche, pas des conceptions conformes au règlement.",
        "Article 19 : deux bâtiments linéaires identiques ne s’entrechoquent jamais, et l’article 17 fournit une zone sûre pour la SRSS lorsqu’ils diffèrent. L’asymétrie de plastification détruit cette compensation. L’article démontre cinq théorèmes exacts et les vérifie avec quatre modèles hystérétiques : une borne universelle par opérateur de jeu tient avec 0 violation sur 2 384 couples enregistrement–configuration (et 0 sur 1 043 dans une seconde étude). Avec un bâtiment élastique et l’autre dimensionné pour un coefficient de réduction de résistance de 6, tous deux de période 1,0 s, la SRSS des pics obtenus est dépassée sur 55,7 % à 63,1 % des enregistrements selon le modèle ; la DDC linéaire équivalente reste toujours en dessous de la SRSS ; et 1 341 historiques OpenSeesPy confirment la tendance.",
        "Articles 06 et 07 : l’énergie minimale du mouvement du sol, mesurée par l’intensité d’Arias, qui renverse un bloc élancé en basculement ou amène un isolateur à pendule à friction à un déplacement donné, parmi toutes les excitations possibles. Pour le bloc, l’infimum vaut exactement 2 en unités normalisées pour un coefficient de restitution 0 < r ≤ 1/2, approché par des renversements en temps fini, et un impact unique fait mieux pour tout r supérieur à 1/2 : c’est une transition de phase. Pour l’isolateur, le nombre optimal d’inversions croît selon une cascade infinie de transitions du premier ordre à mesure que le frottement diminue ; la poussée monotone est optimale au-dessus de μ = 0,37315…, et lorsque le frottement normalisé tend vers zéro, le minimum s’approche de 16μ/π, soit deux fois la prédiction linéaire équivalente (Den Hartog).",
        "Les articles 10 et 11 étudient l’analyse limite frictionnelle non associée. Sur un pilier de maçonnerie à deux blocs, la borne inférieure convexe standard chute d’au moins 0,3685 exactement là où le frottement atteint 1/√2, alors qu’un frottement plus élevé ne peut que rendre le pilier plus résistant. La cause est un contact non chargé qui permet un glissement fractionné sans coût ; une condition de signe locale l’élimine, et des certificats rationnels exacts donnent des bornes inférieures de bout en bout. Pour les sols et les roches, la réduction de Davis de 1968 se révèle non sûre sur toute une plage d’angles de dilatance : sur un assemblage de blocs reproductible, elle surestime la charge de ruine réelle de 9,1 % et de 16,24 % pour deux d’entre eux, tandis que la plasticité associée la surestime de 24,3 %.",
        "Articles 03 et 05 : sous une excitation d’énergie bornée, faire tendre la base vers le rigide est une limite singulière : l’énergie nécessaire pour atteindre un déplacement saute d’au moins un rapport de masses, et le mécanisme d’effondrement prédit peut s’inverser (03). Dans la limite de faible dissipation, la linéarisation équivalente évalue mal l’énergie nécessaire à la ruine d’un facteur exact 2/(α + 1) pour des amortisseurs d’exposant de vitesse α : conservatrice pour le frottement de Coulomb et les amortisseurs fluides sous-linéaires, exacte seulement pour l’amortissement visqueux linéaire, non conservatrice pour une traînée sur-linéaire (05).",
        "L’article 18 est une prépublication de travail encore précoce. Il n’est pas encore passé par notre audit interne en aveugle, et ses résultats doivent être lus comme un brouillon."
      ]
    },
    {
      "k": "h",
      "t": "Pourquoi les deux volets vont ensemble"
    },
    {
      "k": "p",
      "t": "La simulation seule montre qu’une règle a été mise en défaut sur les cas calculés. Un théorème montre où elle doit l’être et de combien, puis la simulation sur des enregistrements réels montre à quelle fréquence cela se produit en pratique. Les volets sont appariés à dessein : l’article 17 démontre le schéma linéaire d’écartement et l’article 19 montre que la plastification le met en défaut ; l’article 05 démontre la loi de défaillance de la linéarisation équivalente en faible dissipation et l’article 07 trouve un minimum du pendule à friction qui tend vers le double de sa valeur linéaire équivalente lorsque le frottement tend vers zéro ; les articles 10 et 11 démontrent pourquoi la réduction de Davis et les relaxations convexes échouent et donnent des bornes certifiées qui, elles, n’échouent pas."
    },
    {
      "k": "p",
      "t": "Le travail d’ingénierie alimente aussi le logiciel. L’article 04 tourne sur le solveur dynamique non linéaire de Stabileo, qui concorde avec OpenSeesPy 3.8.0 sur 47 des 48 cas de référence. Le seul écart venait d’un bug d’OpenSees lui-même : IMKBilin::revertToLastCommit() ne restaure pas sa rigidité tangente, et le rapport maximal de déplacement interétage au quatrième étage d’un portique témoin passe de 7,72 % à 10,03 %. Nous l’avons décrit dans un rapport de bug destiné à OpenSees."
    },
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/docs/errata/OPENSEES-3.8.0-IMKBilin-rollback-bug-report.md", "label": "Rapport de bug IMKBilin d’OpenSees 3.8.0", "t": "Le bug, comment le reproduire et les portiques A/B qui le mettent en évidence :"},
    {
      "k": "h",
      "t": "Ce qui est démontré et ce qui ne l’est pas"
    },
    {
      "k": "ul",
      "items": [
        "Les bibliothèques Lean vérifient des énoncés de dimension finie sélectionnés et fixés : algèbre, matrices, inégalités d’énergie, témoins d’intervalles et rationnels, théorie de la mesure en dimension finie. Les parties analytiques et stochastiques, comme les estimations de Freidlin–Wentzell de l’article 01, les processus de Poisson marqués de l’article 14 et la compacité faible-* de l’article 16, sont démontrées à la main dans les manuscrits et signalées comme telles.",
        "Les modèles sont idéalisés à dessein : oscillateurs, chaînes de cisaillement, portiques archétypes, blocs rigides. Une borne démontrée pour eux n’est pas une valeur de dimensionnement pour un bâtiment réel, et rien ici ne remplace une vérification réglementaire.",
        "Le solveur dynamique non linéaire de l’article 04 se trouve dans la pull request #2740 et n’est pas encore sur main. L’application n’exécute pas ces analyses.",
        "L’article 18 est une prépublication de travail, et les revues visées ne sont que des cibles."
      ]
    },
    {
      "k": "h",
      "t": "Où les trouver"
    },
    {
      "k": "p",
      "t": "Chaque article a sa propre notice Zenodo avec le manuscrit, un supplément lorsqu’il y en a un, une archive d’artefacts et des sommes de contrôle SHA-256. L’archive complète constitue l’instantané public intégral : les manuscrits et leurs sources, les bibliothèques Lean et les scripts de vérification. Le dépôt Stabileo sur GitHub héberge un miroir de la version sous research/papers, sans les fichiers internes privés, et les 19 articles figurent dans le catalogue de stabileo.com/research avec le statut « Proposé » : ils y sont cités, et aucun n’est encore une page exécutable. La liste des DOI et un manifeste qui hache chaque fichier publié sont horodatés avec OpenTimestamps, soumis à quatre calendriers publics indépendants qui les ancrent dans Bitcoin."
    },
    {
      "k": "table",
      "caption": "Les 20 notices Zenodo de la version v8.3.0. Chaque DOI se résout sur doi.org.",
      "head": [
        "Article",
        "Volet",
        "DOI"
      ],
      "rows": [
        ["Archive complète", "Les deux", "10.5281/zenodo.24876554"],
        ["01", "Mathématiques", "10.5281/zenodo.24876304"],
        ["02", "Mathématiques", "10.5281/zenodo.24876314"],
        ["03", "Ingénierie", "10.5281/zenodo.24876316"],
        ["04", "Ingénierie", "10.5281/zenodo.24876324"],
        ["05", "Ingénierie", "10.5281/zenodo.24876333"],
        ["06", "Ingénierie", "10.5281/zenodo.24876337"],
        ["07", "Ingénierie", "10.5281/zenodo.24876341"],
        ["08", "Mathématiques", "10.5281/zenodo.24876344"],
        ["09", "Mathématiques", "10.5281/zenodo.24876348"],
        ["10", "Ingénierie", "10.5281/zenodo.24876353"],
        ["11", "Ingénierie", "10.5281/zenodo.24876355"],
        ["12", "Mathématiques", "10.5281/zenodo.24876358"],
        ["13", "Mathématiques", "10.5281/zenodo.24876360"],
        ["14", "Mathématiques", "10.5281/zenodo.24876362"],
        ["15", "Mathématiques", "10.5281/zenodo.24876365"],
        ["16", "Mathématiques", "10.5281/zenodo.24876369"],
        ["17", "Mathématiques", "10.5281/zenodo.24876375"],
        ["18", "Ingénierie", "10.5281/zenodo.24876377"],
        ["19", "Ingénierie", "10.5281/zenodo.24876385"]
      ]
    },
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/tree/main/research/papers", "label": "lambdaclass/stabileo/research/papers", "t": "La version dans le dépôt Stabileo, avec les bibliothèques Lean et les vérificateurs :"},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/timestamps/README.md", "label": "Comment vérifier les horodatages", "t": "Vérifiez vous-même les preuves OpenTimestamps sur Bitcoin :"},
    {"k": "img", "base": "blog/research", "w": 1600, "h": 1000, "alt": "La page Stabileo Research, « Recherche en ingénierie des structures », avec la mention « Recherche, pas un outil de dimensionnement » et sa première entrée exécutable, le portique de Lee (1968), avec son chemin de chargement.", "caption": "stabileo.com/research, où les 19 articles rejoignent le catalogue."},
    {"k": "link", "slug": "research-tools-and-checking-our-tests", "t": "Comment Stabileo Research vérifie les articles qu’il exécute, et ses propres tests :"}
  ]
};

export default body;
