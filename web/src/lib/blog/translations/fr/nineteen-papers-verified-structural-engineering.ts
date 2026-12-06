import type { PostBody } from '../../types';

const body: PostBody = {
  "title": "Là où cèdent les règles de calcul : 19 articles ouverts, des preuves Lean et 149 enregistrements sismiques",
  "excerpt": "Avec 1,3 % d’acier en moins, réparti selon Legendre, la part des effondrements d’un portique de 8 étages en moitié haute passe de 73,2 % à 3,4 %. Plus de frottement abaisse une borne standard d’un pilier en pierre. 19 articles ouverts : où cèdent les règles. Aucun n’est un outil de dimensionnement.",
  "blocks": [
    {
      "k": "p",
      "t": "Prenez un portique métallique autostable idéalisé de 8 étages, dimensionné avec le profil de forces latérales équivalentes de l’ASCE 7-22, et secouez-le jusqu’à l’effondrement avec 149 mouvements du sol enregistrés. Avec amortissement modal, c’est le dernier étage qui détermine l’effondrement pour 108 des 149 enregistrements. Redistribuez maintenant l’effort tranchant de dimensionnement selon une enveloppe de Legendre, pour finir avec 1,3 % d’acier en moins. La part des effondrements qui se localisent dans la moitié supérieure passe de 73,2 % à 3,4 %, et l’intensité d’effondrement augmente de 24,4 % : il faut une secousse plus forte pour abattre le portique."
    },
    {
      "k": "p",
      "t": "Prenez un pilier de deux blocs de pierre à joints secs et augmentez le frottement entre eux. Plus de frottement ne peut que rendre le pilier plus résistant. Pourtant, la borne inférieure convexe standard de sa charge de ruine chute, d’au moins 0,3685, exactement là où le coefficient de frottement atteint 1/√2."
    },
    {
      "k": "p",
      "t": "Placez côte à côte deux bâtiments identiques, tous deux de période 1,0 s. En théorie linéaire, ils se déplacent en phase et ne se touchent jamais. Gardez-en un élastique, dimensionnez l’autre pour un coefficient de réduction de résistance de 6 afin qu’il plastifie, et la combinaison par racine carrée de la somme des carrés (SRSS) utilisée pour écarter les bâtiments est dépassée sur 55,7 % à 63,1 % de 149 mouvements du sol enregistrés, selon le modèle hystérétique."
    },
    {
      "k": "p",
      "t": "Ces résultats viennent de la version v8.3.0 de nos recherches en mécanique des structures, publiée le 5 décembre : 19 articles ouverts de Federico Carrone, Bautista Chesta et Diego Kingston (FIUBA et Stabileo), sous CC BY 4.0, avec 18 bibliothèques Lean 4 qui se compilent avec zéro sorry (62 618 lignes, 1 603 déclarations démontrées) et, dans la seule série principale de l’article 04, 99 028 calculs sismiques non linéaires sur 149 accélérogrammes enregistrés. Dix articles relèvent des mathématiques appliquées et de la vérification formelle (volet 1) ; neuf, du génie des structures, du génie parasismique et de la géotechnique (volet 2). Cette séparation est voulue. Une simulation seule peut être écartée comme le reflet des seuls cas qui ont été calculés, et un théorème seul comme un modèle idéalisé. Ensemble, le théorème dit où une règle doit être mise en défaut et de combien, et les mouvements du sol enregistrés disent à quelle fréquence cela arrive."
    },
    {
      "k": "p",
      "t": "Zenodo en compte 20 notices, une par article plus une pour l’archive complète, toutes en accès libre. Zenodo conserve l’instantané public complet, et le dépôt Stabileo sur GitHub héberge un miroir de la version, sans les fichiers internes privés."
    },
    {
      "k": "note",
      "t": "Recherche, pas un outil de dimensionnement. Ce sont des prépublications : aucune n’a encore été évaluée par les pairs d’une revue, et les revues citées ci-dessous sont des cibles, pas des acceptations. Rien de ce qu’elles contiennent ne change la façon dont Stabileo calcule un résultat de dimensionnement."
    },
    {
      "k": "h",
      "t": "Moins d’acier, aucun effondrement au dernier étage et un bug dans OpenSees"
    },
    {
      "k": "p",
      "t": "Les portiques métalliques autostables plans idéalisés, sans remplissage, dimensionnés avec le profil de forces latérales équivalentes de l’ASCE 7-22 tendent à s’effondrer dans leurs étages supérieurs. Dans l’archétype de 8 étages avec amortissement modal, 73,2 % des effondrements se localisent dans la moitié supérieure, et le dernier étage à lui seul est déterminant pour 108 des 149 enregistrements. L’article 04 explique pourquoi avec un morceau de mathématiques classiques."
    },
    {
      "k": "p",
      "t": "Modélisez le portique comme un continuum de cisaillement dont la rigidité décroît en parabole avec la hauteur : ses modes de vibration se révèlent être des polynômes de Legendre impairs. Vers la toiture, les deuxième et troisième modes ont un levier sur l’effort tranchant d’étage 4 et 8 fois plus grand que celui du premier. On obtient ainsi une amplification en forme close pour les étages supérieurs, et une enveloppe pour les dimensionner. Dans le portique de 8 étages avec amortissement modal, redistribuer l’effort tranchant selon cette enveloppe fait passer la localisation de l’effondrement dans la moitié supérieure de 73,2 % à 3,4 %, avec 1,3 % d’acier en moins et une intensité d’effondrement supérieure de 24,4 %."
    },
    {
      "k": "img",
      "base": "blog/papers-legendre-collapse",
      "w": 1600,
      "h": 494,
      "alt": "Figure en trois panneaux de l’article 04 : des déformées modales de Legendre dont le levier atteint en toiture 4 et 8 fois celui du premier mode, un diagramme en barres où les effondrements à l’étage 8 passent de 108 sur 149 à zéro, et les gains de capacité pour des portiques de 4 à 20 étages.",
      "caption": "Article 04. (a) Levier en toiture des polynômes de Legendre impairs : les modes 2 et 3 atteignent en toiture 4× et 8× le levier sur l’effort tranchant d’étage du premier mode. (b) Étage d’effondrement déterminant dans le portique de 8 étages avec amortissement modal, 149 enregistrements : le profil de l’ASCE 7-22 en place 108 à l’étage 8 ; les deux enveloppes de Legendre, celle qui a 1,3 % d’acier en moins et une autre qui ajoute de l’acier, n’en placent aucun. (c) Gains de capacité de 4 à 20 étages, avec intervalles de confiance à 95 %."
    },
    {
      "k": "quote",
      "t": "L’acier n’avait pas besoin d’augmenter. Il avait besoin de se déplacer."
    },
    {
      "k": "p",
      "t": "L’enveloppe des étages supérieurs supprime les effondrements déterminants au dernier étage (0 sur 149) de 8 à 20 étages. Elle surpasse nettement la distribution de Chao–Goel–Lee à 8 et 12 étages ; à 20 étages, la comparaison n’est pas tranchée. Et ce sont des modèles de recherche, pas des conceptions : les archétypes omettent l’effort tranchant minimal à la base de l’ASCE 7-22, et tous les archétypes de 20 étages dépassent la limite du coefficient de stabilité."
    },
    {
      "k": "p",
      "t": "Ces analyses dynamiques incrémentales tournent sur le propre solveur dynamique non linéaire de Stabileo, avec factorisation bande et mises à jour de Woodbury ; il a donc été contrôlé par un solveur indépendant, OpenSeesPy 3.8.0. Il a concordé sur 47 des 48 cas de référence. Dans une suite de vérification, un écart signale en général un bug dans le code vérifié. Pas celui-ci : il remontait à OpenSees lui-même. IMKBilin::revertToLastCommit() ne restaure pas sa rigidité tangente, et le rapport maximal de déplacement interétage au quatrième étage d’un portique témoin passe de 7,72 % à 10,03 %. Nous l’avons décrit dans un rapport de bug destiné à OpenSees."
    },
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/docs/errata/OPENSEES-3.8.0-IMKBilin-rollback-bug-report.md", "label": "Rapport de bug IMKBilin d’OpenSees 3.8.0", "t": "Le bug, comment le reproduire et les portiques A/B qui le mettent en évidence :"},
    {
      "k": "p",
      "t": "L’article 03 interroge une limite que les modèles de portiques tiennent pour acquise : la base rigide. Sous une secousse d’énergie bornée, faire tendre la base vers le rigide est une limite singulière. L’énergie nécessaire pour atteindre un déplacement saute d’au moins un rapport de masses, et le mécanisme d’effondrement prédit peut s’inverser."
    },
    {
      "k": "h",
      "t": "La première plastification lance l’horloge de l’effondrement"
    },
    {
      "k": "p",
      "t": "La gravité affaiblit un portique d’autant plus qu’il penche : c’est l’effet P-Δ. L’article 01 réduit le problème à un seul oscillateur élastoplastique déstabilisé par la gravité, qu’il secoue avec un bruit blanc faible. Chaque excursion au-delà de la plastification laisse un décalage plastique que la gravité retient, si bien que l’équilibre se déplace et que l’excursion suivante part de plus loin : un effet de cliquet. L’article démontre que, tant que l’écrouissage reste inférieur au rapport de rigidité géométrique dû à la gravité (α < θ), les temps moyens jusqu’à la première plastification, jusqu’à l’entrée dans le bassin d’emballement et jusqu’au déplacement d’effondrement partagent un même exposant de Freidlin–Wentzell, S = c(1 − θ)·Fy·qy."
    },
    {
      "k": "quote",
      "t": "À l’échelle exponentielle qui gouverne les événements rares, atteindre la première plastification coûte autant qu’atteindre l’effondrement."
    },
    {
      "k": "p",
      "t": "Tout chemin déterministe vers l’effondrement coûte strictement plus, au moins cinq fois plus à θ = 0,2 sans écrouissage. Et lorsque l’écrouissage cinématique atteint le rapport de rigidité géométrique dû à la gravité, la fonction de taux saute : une transition de phase, avec sa propre loi d’échelle."
    },
    {
      "k": "img",
      "base": "blog/papers-first-yield-ratchet",
      "w": 1600,
      "h": 719,
      "alt": "Figure en deux panneaux de l’article 01 : un diagramme force–déplacement bilinéaire P-Δ qui s’adoucit après la plastification, et un historique temporel où le déplacement et la mémoire plastique montent par paliers de la première plastification à l’effondrement.",
      "caption": "Article 01. (a) Hystérésis bilinéaire P-Δ : au-delà de la plastification, la force de rappel s’adoucit vers l’emballement gravitaire, et chaque excursion plastique décale la branche élastique et son équilibre. (b) Une trajectoire échantillon sous bruit faible : première plastification, entrée dans le bassin d’emballement et effondrement, avec la mémoire plastique qui monte par crans."
    },
    {
      "k": "p",
      "t": "Le même article montre que, dans les ossatures duales de deux étages, un seul nombre de redistribution décide lequel des deux mécanismes d’effondrement se produit. L’article 09 transforme les exposants en probabilités : une borne non asymptotique de la probabilité d’effondrement au-delà d’une barrière d’énergie déterministe, construite à partir des mesures gaussiennes de Mathlib."
    },
    {
      "k": "p",
      "t": "L’article 14 porte sur un autre événement rare : une poutre reposant sur des appuis séparés par des intervalles aléatoires. Elle flambe sous une charge fixée par son seul intervalle le plus long, une fois chaque intervalle corrigé de la souplesse de ses voisins. La démonstration passe par des matrices de transfert symplectiques 4×4 et une récurrence de Riccati matricielle, et la longueur de flambement centrée suit une loi des valeurs extrêmes de Gumbel décalée de cette souplesse."
    },
    {
      "k": "h",
      "t": "Quand « conservateur » joue dans le mauvais sens : frottement, sols, basculement et isolateurs"
    },
    {
      "k": "p",
      "t": "Revenons au pilier en pierre. Les articles 10 et 11 étudient l’analyse limite frictionnelle non associée, celle qui gouverne la maçonnerie à joints secs, les sols et les roches. Sur le pilier à deux blocs, la borne inférieure convexe standard chute d’au moins 0,3685 exactement là où le frottement atteint 1/√2, alors qu’un frottement plus élevé ne peut que rendre le pilier plus résistant. La cause est un contact non chargé qui permet un glissement fractionné sans coût. Une condition de signe locale l’élimine, et des certificats rationnels exacts donnent des bornes inférieures de bout en bout."
    },
    {
      "k": "img",
      "base": "blog/papers-friction-pier",
      "w": 1600,
      "h": 826,
      "alt": "Figure en deux panneaux de l’article 10 : un pilier de deux blocs de pierre sous une charge latérale, et un graphique de la charge de ruine en fonction du frottement où la borne inférieure standard chute brusquement pour un coefficient de frottement de 1/√2.",
      "caption": "Article 10. (a) Le pilier contrebuté à deux blocs. (b) Multiplicateur de charge de ruine en fonction du frottement : la borne corrigée suit la valeur exacte, la borne convexe de base chute de façon discontinue à μ = 1/√2, et la borne associée déborde jusque dans une zone non sûre. Les points verts sont des certificats rationnels exacts vérifiés en Lean."
    },
    {
      "k": "p",
      "t": "Pour les sols et les roches, la réduction de Davis de 1968 se révèle non sûre sur toute une plage d’angles de dilatance. Sur un assemblage de blocs reproductible, elle surestime la charge de ruine réelle de 9,1 % et de 16,24 % pour deux d’entre eux, tandis que la plasticité associée la surestime de 24,3 %."
    },
    {
      "k": "quote",
      "t": "« Conservateur » est une affirmation qui a un domaine de validité. Ces articles trouvent où il s’arrête."
    },
    {
      "k": "p",
      "t": "Les articles 06 et 07 cherchent l’énergie minimale du mouvement du sol, mesurée par l’intensité d’Arias, qui renverse un bloc élancé en basculement ou amène un isolateur à pendule à friction à un déplacement donné, parmi toutes les excitations possibles. Pour le bloc, l’infimum vaut exactement 2 en unités normalisées pour un coefficient de restitution 0 < r ≤ 1/2, approché par des renversements en temps fini, et un impact unique fait mieux pour tout r supérieur à 1/2 : une transition de phase."
    },
    {
      "k": "p",
      "t": "Pour l’isolateur, le nombre optimal d’inversions croît selon une cascade infinie de transitions du premier ordre à mesure que le frottement diminue. La poussée monotone est optimale au-dessus de μ = 0,37315…, et lorsque le frottement normalisé tend vers zéro, le minimum s’approche de 16μ/π, soit deux fois la prédiction linéaire équivalente (Den Hartog). L’article 05 énonce la loi générale : dans la limite de faible dissipation, la linéarisation équivalente évalue mal l’énergie nécessaire à la ruine d’un facteur exact 2/(α + 1) pour des amortisseurs d’exposant de vitesse α. Elle est conservatrice pour le frottement de Coulomb et les amortisseurs fluides sous-linéaires, exacte seulement pour l’amortissement visqueux linéaire, et non conservatrice pour une traînée sur-linéaire."
    },
    {
      "k": "h",
      "t": "Deux bâtiments côte à côte, et le prix de l’absence de préavis"
    },
    {
      "k": "p",
      "t": "C’est ici que les deux volets s’emboîtent. L’article 17 cherche quel déplacement relatif deux oscillateurs linéaires peuvent atteindre sous un même spectre de réponse, la question derrière les clauses d’écartement entre bâtiments de l’ASCE 7-22 §12.12.2 et de l’EN 1998-1 §4.4.2.7. C’est un problème de mesure minimale sur les mesures de Radon, résolu exactement. Dans la limite d’enveloppe lente, il admet une forme close dans deux régimes, avec un point explicite où la règle SRSS est franchie, et l’extremum à rayons égaux vaut √2 fois la règle limite de différence spectrale."
    },
    {
      "k": "p",
      "t": "L’article 19 introduit l’asymétrie de plastification dans la même paire. Deux bâtiments linéaires identiques ne s’entrechoquent jamais, et l’article 17 fournit une zone sûre pour la SRSS lorsqu’ils diffèrent ; l’asymétrie de plastification détruit cette compensation. L’article démontre cinq théorèmes exacts et les vérifie avec quatre modèles hystérétiques : une borne universelle par opérateur de jeu tient avec 0 violation sur 2 384 couples enregistrement–configuration, et 0 sur 1 043 dans une seconde étude. Avec un bâtiment élastique et l’autre dimensionné pour un coefficient de réduction de résistance de 6, tous deux de période 1,0 s, la SRSS des pics obtenus est dépassée sur 55,7 % à 63,1 % des enregistrements, selon le modèle. La DDC linéaire équivalente reste toujours en dessous de la SRSS, et 1 341 historiques OpenSeesPy confirment la tendance."
    },
    {
      "k": "quote",
      "t": "La théorie linéaire dit que les jumeaux se déplacent en phase. Laissez l’un d’eux plastifier, et la règle d’écartement est dépassée sur la plupart des enregistrements."
    },
    {
      "k": "p",
      "t": "L’article 16 chiffre le préavis lui-même : ce que coûte à un isolateur à course limitée de percevoir le mouvement du sol en retard. Il existe une course seuil en deçà de laquelle l’effort de commande dans le pire cas diverge comme 1/δ. Sur le continuum d’impulsions de l’article, la constante vaut exactement v²/4, soit deux fois la valeur obtenue pour les deux impulsions extrêmes. Sans anticipation et avec une course de 0,25 m, un certificat rationnel exact montre que le coût dépasse d’au moins 19,80 % celui de la paire extrême purement inertielle. Sur 83 mouvements du sol enregistrés tenus à l’écart de la conception, une anticipation de 2 secondes fait passer le rapport d’effort d’environ 8,6 à environ 1,5 ; ce dernier chiffre est numérique et conditionnel, pas un théorème."
    },
    {
      "k": "h",
      "t": "Un ordinateur qui vérifie la preuve : maillages, treillis, câbles et capteurs"
    },
    {
      "k": "p",
      "t": "L’article 08 ne demande à personne de faire confiance au solveur aux éléments finis. Un solveur non fiable pour l’élasticité 3D en tétraèdres quadratiques construit des contraintes équilibrées sur des subdivisions d’Alfeld, chaque résidu d’équilibre étant exactement nul sur les rationnels, et un vérificateur démontré en Lean 4 les accepte ou les rejette. Il rejoue jusqu’à 50 400 sous-tétraèdres (245 889 degrés de liberté) en 33,9 s, et sur le coin de Fichera le raffinement adaptatif a abaissé la borne certifiée de l’erreur relative de 51,39 % à 21,38 %."
    },
    {
      "k": "p",
      "t": "L’article 12 s’attaque aux treillis de poids minimal une fois le flambement d’Euler pris en compte. Le raccourci évident, mettre à l’échelle la solution plastique de Michell, donne des conceptions jusqu’à 39,7 % plus lourdes que des conceptions certifiées admissibles. L’optimalité globale est certifiée par des arbres de Positivstellensatz avec branchement, et dans les treillis élastiques l’optimum se trouve sur une branche dégénérée, détachée de l’intérieur de l’espace de conception."
    },
    {
      "k": "p",
      "t": "L’article 13 vérifie la superstabilité de Connelly des tenségrités en arithmétique rationnelle exacte, avec des bornes de retour brusque pour une paire de câbles qui se détend. L’article 15 cherche ce que des mesures de vibration peuvent certifier. Pour un bâtiment à cisaillement élastique parfaitement plastique, un ensemble complet de fréquences propres ne détermine pas la charge de ruine plastique, et l’article borne exactement cette ambiguïté. Des données modales complètes mesurées au premier et au dernier étage déterminent en revanche tous les rapports de rigidité et de masse à un facteur d’échelle près, sans hypothèse a priori sur les masses. Des réseaux de capteurs contigus à la base ou en toiture présentent des seuils exacts, en nombre d’étages instrumentés, où la reconstruction des rigidités passe de possible à impossible, à masses connues : les masses instrumentées et la masse totale au-dessus du réseau pour un réseau à la base, les masses instrumentées en toiture pour un réseau en toiture. Avec deux modes mesurés et des masses connues, la charge de ruine peut être certifiée sous une condition énoncée, même lorsque les rigidités des étages supérieurs ne peuvent pas être retrouvées. Plusieurs cas sont tranchés par des preuves d’intervalles de Krawczyk menées à 55 chiffres."
    },
    {
      "k": "p",
      "t": "L’article 02 cherche dans quelles conditions la limite rigide-plastique dynamique commute avec la minimisation de l’énergie dans une barre de cisaillement amortie. Il trouve un point tricritique près de α = 0,3873 et un écart de rayonnement qui rompt la commutation, démontré pour un modèle de contact stationnaire réduit ; le résultat correspondant pour l’EDP du continuum reste ouvert. L’article 18, sur les bornes inférieures énergétiques pour la plastification biaxiale et la torsion des diaphragmes, est une prépublication de travail encore précoce : il n’est pas encore passé par notre audit interne en aveugle, et ses résultats doivent être lus comme un brouillon."
    },
    {
      "k": "h",
      "t": "Les deux volets en un coup d’œil"
    },
    {
      "k": "p",
      "t": "Le volet 1 énonce des théorèmes et les démontre, avec les outils de l’analyse appliquée : grandes déviations, commande minimax, dualité sur les mesures de Radon, matrices de transfert symplectiques et théorie spectrale inverse. Des énoncés de dimension finie sélectionnés, fixés dans la bibliothèque Lean de chaque article (algèbre, matrices, inégalités d’énergie et témoins rationnels), sont démontrés une seconde fois en Lean 4, de sorte que l’ordinateur en vérifie chaque étape. Les nombres qui ne s’écrivent pas sous forme close sont encadrés par arithmétique d’intervalles avec arrondi dirigé, ou calculés exactement en arithmétique rationnelle. La plupart de ces articles visent les revues de la SIAM (SIAP, SICON), JMPS, CMAME et Structural and Multidisciplinary Optimization."
    },
    {
      "k": "p",
      "t": "Le volet 2 part d’une structure et d’une règle qu’utilisent les ingénieurs. Les modèles sont non linéaires : rotules plastiques, contact, frottement sec, basculement, écoulement non associé. Les mouvements du sol sont enregistrés, non synthétiques : les articles 04 et 19 utilisent 149 enregistrements issus de 21 séismes survenus entre 1999 et 2023, et tous deux sont contrôlés par OpenSeesPy 3.8.0, tandis que les articles 10 et 11 reposent sur des certificats rationnels exacts et des témoins d’effondrement. Les règles mises à l’épreuve sont nommées clause par clause (ASCE 7-22, Eurocode 8, SRSS, la DDC de Kasai, la linéarisation équivalente, la réduction de Davis), et lorsqu’une règle est mise en défaut, l’article dit où et de combien. La plupart de ces articles visent Earthquake Engineering and Structural Dynamics (EESD), l’International Journal of Solids and Structures, Computers and Geotechnics et Engineering Structures."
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
      "k": "table",
      "caption": "Volet 1 : mathématiques appliquées, commande optimale et vérification formelle. Chaque DOI se résout sur doi.org.",
      "head": [
        "Article",
        "Question",
        "Revue visée",
        "DOI"
      ],
      "rows": [
        ["01", "Quand un oscillateur élastoplastique soumis à la gravité s’effondre-t-il sous une faible excitation aléatoire ?", "JMPS / SIAP", "10.5281/zenodo.24876304"],
        ["02", "La minimisation de l’énergie d’excitation commute-t-elle avec la limite rigide-plastique dans une barre de cisaillement amortie ?", "IJSS / JMPS", "10.5281/zenodo.24876314"],
        ["08", "Les bornes d’erreur des éléments finis 3D peuvent-elles être certifiées exactement, par un vérificateur lui-même vérifié par machine ?", "CMAME", "10.5281/zenodo.24876344"],
        ["09", "Que peut-on démontrer sur la probabilité d’effondrement au-delà d’une barrière d’énergie déterministe ?", "Structural Safety", "10.5281/zenodo.24876348"],
        ["12", "Un treillis de poids minimal soumis au flambement d’Euler est-il globalement optimal, et peut-on le certifier ?", "SMO", "10.5281/zenodo.24876358"],
        ["13", "Une tenségrité est-elle superstable, et jusqu’où peut aller le retour brusque d’une paire de câbles qui se détend ?", "IJSS / JSV", "10.5281/zenodo.24876360"],
        ["14", "Comment flambe une barre posée sur des appuis à espacement aléatoire ?", "SIAP", "10.5281/zenodo.24876362"],
        ["15", "Que peut certifier un spectre de vibration complet sur la capacité portante statique ?", "SIAP", "10.5281/zenodo.24876365"],
        ["16", "Que coûte à un isolateur à course limitée de n’avoir aucune anticipation du séisme ?", "SICON", "10.5281/zenodo.24876369"],
        ["17", "Quel déplacement relatif deux bâtiments linéaires peuvent-ils atteindre sous un spectre de réponse commun ?", "SIAP", "10.5281/zenodo.24876375"]
      ]
    },
    {
      "k": "table",
      "caption": "Volet 2 : génie des structures, génie parasismique et géotechnique, et l’archive complète de la version v8.3.0. Chaque DOI se résout sur doi.org.",
      "head": [
        "Article",
        "Question",
        "Revue visée",
        "DOI"
      ],
      "rows": [
        ["03", "La limite du passage d’une rigidité élastique à une base rigide est-elle régulière lorsque l’énergie de la secousse est bornée ?", "IJSS / JMPS", "10.5281/zenodo.24876316"],
        ["04", "Une enveloppe de cisaillement peut-elle empêcher la localisation de l’effondrement dans les étages supérieurs des portiques métalliques autostables ?", "EESD / Engineering Structures", "10.5281/zenodo.24876324"],
        ["05", "Quand la linéarisation équivalente évalue-t-elle mal l’énergie sismique nécessaire à la ruine ?", "EESD / Earthquake Spectra", "10.5281/zenodo.24876333"],
        ["06", "Quelle est l’intensité d’Arias minimale qui renverse un bloc en basculement ?", "EESD / PRSA", "10.5281/zenodo.24876337"],
        ["07", "Quelle est l’intensité d’Arias minimale qui amène un isolateur à pendule à friction à un déplacement donné ?", "EESD / SIAP", "10.5281/zenodo.24876341"],
        ["10", "Pourquoi une borne inférieure sûre pour la maçonnerie à joints secs diminue-t-elle quand le frottement augmente, et comment la corriger ?", "IJSS / CMAME", "10.5281/zenodo.24876353"],
        ["11", "Quand la réduction associée de Davis pour les sols et les roches n’est-elle pas sûre ?", "Computers and Geotechnics", "10.5281/zenodo.24876355"],
        ["18", "Bornes inférieures énergétiques pour la plastification biaxiale et la torsion des diaphragmes (prépublication de travail)", "Engineering Structures", "10.5281/zenodo.24876377"],
        ["19", "L’asymétrie de plastification met-elle en défaut les règles d’écartement entre bâtiments adjacents ?", "EESD", "10.5281/zenodo.24876385"],
        ["Archive complète", "L’instantané public intégral : manuscrits et sources, bibliothèques Lean et scripts de vérification", "—", "10.5281/zenodo.24876554"]
      ]
    },
    {
      "k": "h",
      "t": "Ce qui est démontré et ce qui ne l’est pas"
    },
    {
      "k": "ul",
      "items": [
        "Les bibliothèques Lean vérifient des énoncés de dimension finie sélectionnés et fixés : algèbre, matrices, inégalités d’énergie, témoins d’intervalles et rationnels, théorie de la mesure en dimension finie. Les parties analytiques et stochastiques, comme les estimations de Freidlin–Wentzell de l’article 01, les processus de Poisson marqués de l’article 14 et la compacité faible-* de l’article 16, sont démontrées à la main dans les manuscrits et signalées comme telles.",
        "Les modèles sont idéalisés à dessein : oscillateurs, chaînes de cisaillement, portiques archétypes, blocs rigides. Une borne démontrée pour eux n’est pas une valeur de dimensionnement pour un bâtiment réel, et rien ici ne remplace une vérification réglementaire.",
        "Le solveur dynamique non linéaire de l’article 04 est un solveur de recherche développé dans la pull request #2740 ; l’application de dimensionnement n’exécute pas ces analyses.",
        "L’article 18 est une prépublication de travail, et les revues visées ne sont que des cibles."
      ]
    },
    {
      "k": "h",
      "t": "Où les lire, les vérifier et les exécuter"
    },
    {
      "k": "p",
      "t": "Chaque article a sa propre notice Zenodo avec le manuscrit, un supplément lorsqu’il y en a un, une archive d’artefacts et des sommes de contrôle SHA-256. L’archive complète constitue l’instantané public intégral : les manuscrits et leurs sources, les bibliothèques Lean et les scripts de vérification. Le dépôt Stabileo sur GitHub héberge un miroir de la version sous research/papers, sans les fichiers internes privés. Sur stabileo.com/research, les 19 articles ont leur propre section, « Recherche originale de Stabileo », avec leurs DOI Zenodo et un filtre par volet. Ils y figurent avec le statut « Proposé » : ils sont cités, et aucun n’est encore une page exécutable."
    },
    {
      "k": "p",
      "t": "Nous n’avons pas encore déposé les manuscrits sur arXiv ni sur un autre serveur de prépublications ; pour établir quand ils existaient, nous avons donc publié la version sur Zenodo et inscrit leurs empreintes cryptographiques dans Bitcoin. La liste des DOI, ZENODO_DOIS.json, et un manifeste qui hache avec SHA-256 les 1 244 fichiers publiés sont horodatés avec OpenTimestamps, soumis à quatre calendriers publics indépendants. Les deux preuves sont désormais confirmées dans Bitcoin, dans les blocs 978935, 978939 et 978951 : chacun peut vérifier que ces fichiers exacts existaient au plus tard à ces blocs."
    },
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/tree/main/research/papers", "label": "lambdaclass/stabileo/research/papers", "t": "La version dans le dépôt Stabileo, avec les bibliothèques Lean et les vérificateurs :"},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/research/papers/timestamps/README.md", "label": "Comment vérifier les horodatages", "t": "Vérifiez vous-même les preuves OpenTimestamps sur Bitcoin :"},
    {"k": "img", "base": "blog/research", "w": 1600, "h": 1000, "alt": "La page Stabileo Research, « Recherche en ingénierie des structures », avec la mention « Recherche, pas un outil de dimensionnement » et sa première entrée exécutable, le portique de Lee (1968), avec son chemin de chargement.", "caption": "stabileo.com/research, où les 19 articles ont leur propre section."},
    {"k": "link", "slug": "research-tools-and-checking-our-tests", "t": "Comment Stabileo Research vérifie les articles qu’il exécute, et ses propres tests :"}
  ]
};

export default body;
