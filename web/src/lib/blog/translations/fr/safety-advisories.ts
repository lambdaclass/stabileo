import type { PostBody } from '../../types';
import { nextReleaseAdvisoryBlocks } from '../../next-release-advisories';

const body: PostBody = {
  "title": "Avis de sécurité : quels résultats ont changé et que faire",
  "excerpt": "Les défauts de Stabileo qui pouvaient donner des résultats erronés ou allant dans le sens de l'insécurité : qui ils concernent, comment savoir si un modèle est concerné, que faire en attendant et quand ils ont été corrigés.",
  "blocks": [
    {
      "k": "p",
      "t": "Les résultats de Stabileo servent à dimensionner des structures réelles. Lorsque nous trouvons un défaut qui a pu produire un résultat erroné, et surtout un résultat allant dans le sens de l'insécurité, nous le publions sous forme d'avis de sécurité : ce qui n'allait pas, quels modèles sont concernés, comment les reconnaître, que faire jusqu'à ce que la correction soit en ligne et ce qu'il faut revérifier dans les résultats déjà utilisés."
    },
    {
      "k": "p",
      "t": "Presque tous ces défauts ont été trouvés par notre propre programme de vérification : comparaison avec sept autres logiciels d'éléments finis, exemples résolus publiés, tests d'invariants physiques et relecture de la dérivation de chaque élément. Les publier fait partie de ce travail : un défaut qui n'est pas signalé reste dans les calculs déjà livrés."
    },
    {
      "k": "note",
      "t": "État au 12 novembre 2026 : SA-2026-001 à 004 ont été corrigés dans la version 0.2.0, SA-2026-005 à 020 dans la version 0.3.0, SA-2026-021 à 024 dans la version 0.4.0 et SA-2026-025 à 047 dans la version 0.5.0, avec deux exceptions (SA-2026-040 contenu : la vérification est marquée comme incomplète), sauf SA-2026-044 : le calcul de ruine plastique 2D reste refusé tant que #758 est ouvert. SA-2026-048 a été corrigé après la version 0.5.0 et est en ligne sur stabileo.com depuis le 8 novembre 2026. SA-2026-049, SA-2026-050, SA-2026-051, SA-2026-052 et SA-2026-053 ont été corrigés après la version 0.5.0 et sont en ligne sur stabileo.com depuis le 9 novembre 2026. Les publier fait partie de notre manière de vérifier les résultats ; ce n'est pas le signe qu'ils sont encore ouverts. Un avis est considéré comme corrigé lorsque la correction est en ligne sur stabileo.com, et non lorsque la modification existe. Tant qu'un avis est ouvert, appliquez sa solution de contournement et vérifiez à la main le résultat concerné avant de signer. SA-2026-054 — Brouillon : correction pas encore fusionnée ni publiée. SA-2026-055 — Brouillon : correction pas encore fusionnée ni publiée. SA-2026-056 — Brouillon : non résolu ; aucun correctif intégré ni déployé. SA-2026-057 — Brouillon : correction pas encore fusionnée ni publiée. SA-2026-059 — Corrigé dans PR #1921, en attente de publication. SA-2026-060 — Brouillon : correction locale en attente de revue et de publication. SA-2026-062 — Brouillon : correction locale en attente de revue et de publication."
    },
    {
      "k": "note",
      "t": "SA-2026-058 — Corrigé dans PR #1922, publication en attente."
    },
    {
      "k": "note",
      "t": "SA-2026-061 — Corrigé dans PR #1952, publication en attente."
    },
    {
      "k": "note",
      "t": "SA-2026-063 — Corrigé dans PR #2009, en attente de publication."
    },
    {"k": "note", "t": "SA-2026-064 — Corrigé dans 0.6.1."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-064-steel-cb-combination.md", "label": "SA-2026-064", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-065 — Corrigé dans 0.6.1."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-065-snow-roof-step.md", "label": "SA-2026-065", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-066 — Corrigé dans 0.6.1."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-066-cirsoc201-transverse-cm.md", "label": "SA-2026-066", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-067 — Corrigé dans 0.6.1."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-067-snow-roof-rotation.md", "label": "SA-2026-067", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-068 — Corrigé dans 0.6.1."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-068-provided-torsion-stirrups.md", "label": "SA-2026-068", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-069 — Corrigé dans 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-069-torsion-secondary-shear.md", "label": "SA-2026-069", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-070 — Corrigé dans 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-070-interior-member-couples.md", "label": "SA-2026-070", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-071 — Corrigé dans 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-071-incomplete-concurrent-demands.md", "label": "SA-2026-071", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-072 — Corrigé dans 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-072-snow-ridge-subdivision.md", "label": "SA-2026-072", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-073 — Corrigé dans 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-073-snow-crossing-moment.md", "label": "SA-2026-073", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-074 — Corrigé dans 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-074-snow-panel-subdivision.md", "label": "SA-2026-074", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-075 — Corrigé dans 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-075-cirsoc201-secondary-stirrup-legs.md", "label": "SA-2026-075", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-076 — Corrigé dans 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-076-wind-enclosure.md", "label": "SA-2026-076", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-077 — Corrigé dans 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-077-wind-wall-height-transfer.md", "label": "SA-2026-077", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-078 — Corrigé dans 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-078-wind-roof-pressure-zones.md", "label": "SA-2026-078", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-079 — Corrigé dans 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-079-gravity-shell-coverage.md", "label": "SA-2026-079", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-080 — Corrigé dans 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-080-floor-zone-eccentricity.md", "label": "SA-2026-080", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-082 — Corrigé dans 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-082-snow-companion-basis.md", "label": "SA-2026-082", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-083 — Corrigé dans 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-083-concentrated-live-actions.md", "label": "SA-2026-083", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-084 — Corrigé dans 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/results-changes/2026-11-fillet-weld-physical-runs.md", "label": "SA-2026-084", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-085 — Corrigé dans 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/results-changes/2026-11-fillet-weld-physical-runs.md", "label": "SA-2026-085", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-086 — Corrigé dans #2316, publication en attente."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-086-seismic-static-story-forces.md", "label": "SA-2026-086", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-087 — Génération bloquée dans #2316, publication en attente."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-087-seismic-modal-load-generation.md", "label": "SA-2026-087", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-088 — Corrigé dans 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/results-changes/2026-11-gravity-core.md#combined-member-diagram-extrema", "label": "SA-2026-088", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-089 — Corrigé dans 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-089-roller-z-fixed.md", "label": "SA-2026-089", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-090 — Corrigé dans 0.6.2."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/results-changes/2026-11-gravity-core.md#width-mode-level-mass-follows-loaded-carriers", "label": "SA-2026-090", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-091 — Cas concernés bloqués dans #2338, publication en attente."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-091-rc-torsion-shear-verification.md", "label": "SA-2026-091", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-092 — Cas combiné bloqué dans #2372 et coupes corrigées dans #2382, publication en attente."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-092-section-stress-shear.md", "label": "SA-2026-092", "t": "L’exemple du tube à paroi mince situe la fibre dans les axes locaux de la barre (y = 0,0995 m, z = 0). L’ancien calcul donnait 4,5697 MPa de cisaillement total et 7,9149 MPa de contrainte de von Mises. La vérification était satisfaite pour les deux signes du couple de torsion. Calcul indépendant — Lorsque les contributions se renforcent, la somme algébrique des contraintes de cisaillement vaut 6,4625 MPa. La contrainte de von Mises correspondante vaut 11,1934 MPa et dépasse la limite d’élasticité de 9 MPa. Lorsque les contributions se compensent, la contrainte de von Mises est presque nulle et la vérification est satisfaite."},
    {"k": "note", "t": "SA-2026-093 — Corrigé dans #2381, publication en attente."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-093-plane-moving-load-axial-force.md", "label": "SA-2026-093", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-094 — Corrigé dans #2364, publication en attente."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-094-plane-free-body-end-moments.md", "label": "SA-2026-094", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-095 — Corrigé dans #2364, publication en attente."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-095-plane-signed-scoped-self-weight.md", "label": "SA-2026-095", "t": "Données concernées et actions requises."},
    {"k": "note", "t": "SA-2026-096 — Corrigé dans 0.6.3."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-096-static-seismic-stories-and-rafters.md", "label": "SA-2026-096", "t": "Données concernées et actions à entreprendre."},
    {"k": "note", "t": "SA-2026-097 — Corrigé dans 0.6.3."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-097-workbook-inputs-and-plane-springs.md", "label": "SA-2026-097", "t": "Données concernées et actions à entreprendre."},
    {"k": "note", "t": "SA-2026-098 — Corrigé dans 0.6.3."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-098-rc-drawn-reinforcement-verification.md", "label": "SA-2026-098", "t": "Données concernées et actions à entreprendre."},
    {"k": "note", "t": "SA-2026-099 — Circonscrit dans 0.6.3."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-099-gravity-and-roof-step-loads.md", "label": "SA-2026-099", "t": "Données concernées et actions à entreprendre."},
    {"k": "note", "t": "SA-2026-100 — Prochaine version (0.6.4)."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-100-result-display-signs.md", "label": "SA-2026-100", "t": "Entrées concernées et mesures à prendre."},
    {"k": "note", "t": "SA-2026-101 — Prochaine version (0.6.4)."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-101-plate-analysis-conformity.md", "label": "SA-2026-101", "t": "Entrées concernées et mesures à prendre."},
    {"k": "note", "t": "SA-2026-102 — Prochaine version (0.6.4)."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-102-diagram-extrema-and-span-demands.md", "label": "SA-2026-102", "t": "Entrées concernées et mesures à prendre."},
    {"k": "note", "t": "SA-2026-103 — Prochaine version (0.6.4)."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-103-rc-torsion-evidence.md", "label": "SA-2026-103", "t": "Entrées concernées et mesures à prendre."},
    {"k": "note", "t": "SA-2026-104 — Prochaine version (0.6.4)."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-104-member-load-reversal-and-planar-couples.md", "label": "SA-2026-104", "t": "Entrées concernées et mesures à prendre."},
    {"k": "note", "t": "SA-2026-105 — Prochaine version après la 0.6.3."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-105-restored-planar-moment-edits.md", "label": "SA-2026-105", "t": "Entrées concernées et mesures à prendre."},
    {"k": "note", "t": "SA-2026-106 — Prochaine version après la 0.6.3 (mesure de protection)."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-106-complementary-plate-remesh-arc.md", "label": "SA-2026-106", "t": "Entrées concernées et mesures à prendre."},
    {"k": "note", "t": "SA-2026-107 — Prochaine version après la 0.6.3 (mesure de protection)."},
    {"k": "ext", "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-107-plate-remesh-shell-edits.md", "label": "SA-2026-107", "t": "Entrées concernées et mesures à prendre."},
    ...nextReleaseAdvisoryBlocks('Prochaine version après la 0.6.4.', 'Entrées concernées et mesures à prendre.'),
    {"k": "img", "base": "blog/recheck-stale", "w": 1600, "h": 1000, "alt": "Stabileo PRO avec un portique en béton enregistré avant que les résultats soient versionnés. Un bandeau en bas indique des résultats périmés : le projet a été résolu avec une version antérieure et 19 changements enregistrés le concernent, avec les boutons pour voir ce qui a changé et relancer le calcul.", "caption": "Comment une correction atteint un projet enregistré : tant qu’il n’est pas recalculé, ses résultats restent marqués périmés, et les changements qui le concernent sont à un clic."},
    {
      "k": "h",
      "t": "Résumé"
    },
    {
      "k": "table",
      "caption": "Avis publiés. Gravité : critique lorsque la capacité ou la sollicitation pouvait se trouver loin du côté de l'insécurité sans aucun signe visible.",
      "head": [
        "Avis",
        "Objet",
        "Gravité",
        "État"
      ],
      "rows": [
        [
          "SA-2026-001",
          "Combinaisons et charges générées (CIRSOC 101, 102, 103) allant dans le sens de l'insécurité",
          "Élevée",
          "Corrigé dans la 0.2.0"
        ],
        [
          "SA-2026-002",
          "Les vérifications béton (CIRSOC 201, ACI 318) surestimaient la capacité",
          "Critique",
          "Corrigé dans la 0.2.0"
        ],
        [
          "SA-2026-003",
          "Les vérifications acier, profilés formés à froid et assemblages surestimaient la capacité",
          "Critique",
          "Corrigé dans la 0.2.0"
        ],
        [
          "SA-2026-004",
          "Analyses qui ignoraient une partie du modèle (dynamique, flambement, effondrement plastique)",
          "Critique",
          "Corrigé dans la 0.2.0"
        ],
        [
          "SA-2026-005",
          "Barres inclinées 2D : effort normal sans la composante de la charge parallèle à la barre",
          "Élevée",
          "Corrigé le 2026-10-21"
        ],
        [
          "SA-2026-006",
          "Modèle plan calculé en 3D : moments nodaux et rotations imposées inversés",
          "Élevée",
          "Corrigé le 2026-10-21"
        ],
        [
          "SA-2026-007",
          "Flambement 3D sans les modes de torsion ou de flexion-torsion",
          "Élevée",
          "Corrigé le 2026-10-21"
        ],
        [
          "SA-2026-008",
          "Spectre de réponse : effort tranchant à la base SRSS sous CQC ; participation sans la masse couplée aux appuis",
          "Élevée",
          "Corrigé le 2026-10-21"
        ],
        [
          "SA-2026-009",
          "Coque volumique SHB8 22 % trop rigide en flexion de plaque mince (flèches 18 % trop faibles)",
          "Moyenne (plus élevée dans les structures hyperstatiques)",
          "Corrigé le 2026-10-19"
        ],
        [
          "SA-2026-010",
          "Le certificat spectral acceptait des résultats non finis",
          "Moyenne",
          "Corrigé le 2026-10-19"
        ],
        [
          "SA-2026-011",
          "Appui 3D passé de ressort à encastré ou articulé, calculé comme un ressort",
          "Élevée",
          "Corrigé le 2026-10-20"
        ],
        [
          "SA-2026-012",
          "Analyse non linéaire matérielle (moteur et WASM uniquement) : efforts élastiques dans les barres après plastification",
          "Moyenne",
          "Corrigé dans la 0.3.0"
        ],
        [
          "SA-2026-013",
          "Coques courbes : moments fléchissants affichés comme nuls ; les contraintes conservaient la déformation thermique libre",
          "Élevée",
          "Corrigé dans la 0.3.0"
        ],
        [
          "SA-2026-014",
          "Effondrement plastique 3D : le facteur dépendait de la numérotation des éléments (jusqu'à 2,4 fois la charge de ruine)",
          "Élevée",
          "Corrigé dans la 0.3.0"
        ],
        [
          "SA-2026-015",
          "Les câbles avec poids propre recevaient une traction trop faible dans les structures hyperstatiques",
          "Élevée",
          "Corrigé dans la 0.3.0"
        ],
        [
          "SA-2026-016",
          "Arcs (poutres courbes du moteur, outil arc de l'application) : Iy et Iz intervertis sur les segments presque verticaux",
          "Moyenne",
          "Corrigé dans la 0.3.0"
        ],
        [
          "SA-2026-017",
          "Interaction sol-structure : les courbes p-y, t-z et q-z s'écartaient de leurs références",
          "Élevée",
          "Corrigé dans la 0.3.0"
        ],
        [
          "SA-2026-018",
          "Coques MITC9 (moteur et WASM uniquement) sur géométrie courbe déformées par un mouvement de corps rigide",
          "Moyenne",
          "Corrigé dans la 0.3.0"
        ],
        [
          "SA-2026-019",
          "Charges de température sur barres (moteur et WASM ; l'application compensait depuis le 2026-10-07) : α de l'acier et hauteur d'un rectangle plein",
          "Moyenne",
          "Corrigé dans la 0.3.0"
        ],
        [
          "SA-2026-020",
          "Analyse non linéaire matérielle 3D (moteur et WASM uniquement) : surface de plastification moins conservatrice qu'en 2D",
          "Moyenne",
          "Corrigé dans la 0.3.0"
        ],
        [
          "SA-2026-021",
          "Toitures isolées : pas de vent parallèle au faîtage et, perpendiculairement, moins que le minimum du §2.1.5 (17 % de celui-ci à 20 m/s)",
          "Élevée",
          "Corrigé dans la 0.4.0"
        ],
        [
          "SA-2026-022",
          "Avec une poussée des terres H, la combinaison où la charge permanente s'y oppose manquait (27 à 45 % trop bas dans un exemple)",
          "Élevée",
          "Corrigé dans la 0.4.0"
        ],
        [
          "SA-2026-023",
          "Poteaux en béton armé : la vérification lisait un seul signe du moment ; les dispositions de barres non symétriques (6, 10, 14…) étaient acceptées du côté le plus fort",
          "Critique",
          "Corrigé dans la 0.4.0"
        ],
        [
          "SA-2026-024",
          "Semelles, nœuds, dalles, voiles et l'optimiseur acier dimensionnaient pour les charges non pondérées lorsque des combinaisons étaient définies mais non calculées (calcul en direct, échec du calcul d'une combinaison ou liste active vide)",
          "Élevée",
          "Corrigé dans la 0.4.0"
        ],
        [
          "SA-2026-025",
          "Effort tranchant G2 de l'AISC 360 (moteur et WASM uniquement) : sans aire d'âme, vérifié avec un taux 0, et certifié",
          "Moyenne",
          "Corrigé dans la 0.5.0 (#1234)"
        ],
        [
          "SA-2026-026",
          "Effort tranchant 6.2.6 de l'EC3 (moteur et WASM uniquement) : sans aire de cisaillement, Av = 0,5·A, Vpl,Rd 57 % trop élevé pour un HEB 300, et certifié",
          "Moyenne",
          "Corrigé dans la 0.5.0 (#1234)"
        ],
        [
          "SA-2026-027",
          "Enveloppe des coques : retenait la combinaison de plus grande contrainte de Von Mises, et non l'extrême de chaque composante (mx inférieur de 14 % dans un exemple)",
          "Élevée",
          "Corrigé dans la 0.5.0"
        ],
        [
          "SA-2026-028",
          "Flexion EN 1992-1-1 (autres normes en PRO, certifiée) : supposait que l’acier tendu plastifie et n’itérait pas les armatures supérieures ; MRd jusqu’à 22 % trop élevé",
          "Élevée",
          "Corrigé dans la 0.5.0"
        ],
        [
          "SA-2026-029",
          "3D : les poteaux CIRSOC 201 de l'application étaient dimensionnés avec Mz sur la hauteur de la section (36 % d'armatures en moins dans un exemple) ; les vérifications certifiées 3D du moteur lisaient l'effort tranchant latéral Vy comme celui de l'âme",
          "Critique",
          "Corrigé dans la 0.5.0"
        ],
        [
          "SA-2026-030",
          "CIRSOC 301 en compression : une section dont l'aire est inférieure à ses tôles donnait un Qa négatif et une résistance supérieure à l'effort normal plastique, et était vérifiée",
          "Élevée",
          "Corrigé dans la 0.5.0"
        ],
        [
          "SA-2026-031",
          "Analyse temporelle : une charge appliquée à t = 0 sur un degré de liberté sans masse était perdue au premier pas (réciprocité fausse jusqu'à 33 fois, une chaîne à deux degrés de liberté écartée de 24 % de sa solution exacte)",
          "Moyenne",
          "Corrigé dans la 0.5.0"
        ],
        [
          "SA-2026-032",
          "Analyse modale : le mode à fréquence nulle d'un mécanisme était écarté et les autres modes rendus comme complets",
          "Moyenne",
          "Corrigé dans la 0.5.0"
        ],
        [
          "SA-2026-033",
          "Générateur de charges : un plancher avec une seule barre basse au-dessus d'une partie perdait toute sa charge surfacique (36 m² d'un plancher de 6 × 6 m dans un exemple) ; les fermes ne comptaient pas comme structure de toiture",
          "Élevée",
          "Corrigé dans la 0.5.0"
        ],
        [
          "SA-2026-034",
          "La vérification d'équilibre déclarait charges et réactions concordantes pour des cas dont la vérification laissait des charges de côté ; les modifications d'étages similaires atteignaient des barres de l'autre type et les copies perdaient leurs relâchements",
          "Moyenne",
          "Corrigé dans la 0.5.0"
        ],
        [
          "SA-2026-035",
          "Passage de la 3D à la 2D : la coupe faisait fléchir des barres autour du mauvais axe de section (un portique dans le plan Y–Z 13,5 fois trop rigide)",
          "Élevée",
          "Corrigé dans la 0.5.0"
        ],
        [
          "SA-2026-036",
          "Passage de la 3D à la 2D sur Y–Z ou X–Y : les liaisons étaient lues comme si le portique était dans X–Z (liaisons de déplacement perdues ou appliquées hors du plan)",
          "Élevée",
          "Corrigé dans la 0.5.0"
        ],
        [
          "SA-2026-037",
          "Analyse corotationnelle 3D : les vecteurs de rotation étaient soustraits (le coude de Bathe–Bolourchi à 1,3 %, sans amélioration au raffinement)",
          "Moyenne",
          "Corrigé dans la 0.5.0"
        ],
        [
          "SA-2026-038",
          "Flambement 3D : le facteur des barres dont la compression se concentre là où la pente transversale du mode de flambement est maximale était trop élevé (+43 % pour une barre), et une barre comprimée seulement entre ses extrémités était refusée",
          "Élevée",
          "Corrigé dans la 0.5.0"
        ],
        [
          "SA-2026-039",
          "Import Excel et IFC : Iy et Iz des rectangles et des tubes étaient inversés (une console de 20 × 40 quatre fois trop souple, une de 40 × 20 quatre fois trop rigide)",
          "Élevée",
          "Corrigé dans la 0.5.0"
        ],
        [
          "SA-2026-040",
          "Vérifications ACI 318 et EN 1992 : barres en béton armé validées sans vérification de leur torsion",
          "Élevée",
          "Contenu dans la version 0.5.0"
        ],
        [
          "SA-2026-041",
          "Poteaux en béton armé : le moment maximal n'était vérifié qu'avec la compression maximale",
          "Élevée",
          "Corrigé dans la 0.5.0"
        ],
        [
          "SA-2026-042",
          "Avec une barre, le facteur de la console 2D était surestimé de 43 % pour une compression maximale en bout et sous-estimé de 37 % pour une compression maximale à l’appui. Une compression concentrée là où la pente transversale du mode de flambement |w′| est maximale peut rendre la valeur fondée sur l’effort moyen non sécuritaire.",
          "Élevée",
          "Corrigé dans la 0.5.0"
        ],
        [
          "SA-2026-043",
          "Analyse harmonique : la correction des modes omis perdait ses chiffres lorsqu’un mode était beaucoup plus souple que les autres (79 fois à 2,3 Hz dans un exemple)",
          "Élevée",
          "Corrigé dans la 0.5.0"
        ],
        [
          "SA-2026-044",
          "Effondrement plastique 2D : le facteur d'effondrement changeait avec la numérotation des nœuds, le sens des barres et les unités (jusqu'à 4,6 fois sur la même structure)",
          "Élevée",
          "Non corrigé dans la version 0.5.0 : le calcul d’effondrement plastique 2D reste bloqué jusqu’à la clôture de #758. L’analyse limite est disponible dans la version 0.5.0."
        ],
        [
          "SA-2026-045",
          "Effondrement plastique 3D : une barre sans moment plastique utilisable était traitée comme si elle ne plastifiait jamais (6 fois trop haut dans un exemple, et certifié)",
          "Élevée",
          "Corrigé dans la 0.5.0"
        ],
        [
          "SA-2026-046",
          "Analyse harmonique : choisissait entre la superposition modale et la résolution directe selon la charge, si bien que la superposition et la réciprocité échouaient (107 % en un nœud dans un exemple) ; stabileo.com et les builds moteur/WASM de main, du 5 novembre 2026 jusqu'à la correction",
          "Élevée",
          "Corrigé dans la 0.5.0"
        ],
        [
          "SA-2026-047",
          "Coques : un cas de charge imposant un déplacement d'appui perdait ses contraintes de coque, et les combinaisons et enveloppes ne sommaient que celles des autres cas (parfois du côté de l'insécurité, sans avertissement) ; 0.2.0 à 0.4.0",
          "Élevée",
          "Corrigé dans la 0.5.0"
        ],
        [
          "SA-2026-048",
          "Acier CIRSOC 301 : Cb manquait un changement de signe aux extrémités d’une longueur non maintenue déclarée plus courte que la barre (un profilé U en double courbure recevait Cb = 2,55 au lieu de 1, résistance au déversement surestimée) ; 0.2.0 à 0.5.0, les alphas de bureau et stabileo.com jusqu’au 8 novembre 2026",
          "Élevée",
          "Corrigé après 0.5.0 ; sur stabileo.com depuis le 8 novembre 2026"
        ],
        [
          "SA-2026-049",
          "Appuis avec un ressort positif et un blocage rigide sur le même degré de liberté : en 3D, le ressort libérait le blocage et modifiait la condition aux limites ; code du moteur de 0.2.0 à 0.5.0",
          "Élevée",
          "Corrigé après 0.5.0 ; sur stabileo.com depuis le 9 novembre 2026"
        ],
        [
          "SA-2026-050",
          "Le flambement pouvait transformer en zéro un calcul d’élancement ayant échoué, et les combinaisons pouvaient renvoyer des valeurs non finies dans un résultat réussi",
          "Moyenne",
          "Corrigé après 0.5.0 ; sur stabileo.com depuis le 9 novembre 2026"
        ],
        [
          "SA-2026-051",
          "Charges mobiles 3D : les enveloppes omettaient des pics intérieurs d’efforts et perdaient la composante axiale du poids des essieux sur les barres inclinées, pouvant sous-estimer la sollicitation sans avertissement ; 0.2.0 à 0.5.0 et desktop-v0.1.0-alpha.1 à alpha.3",
          "Élevée",
          "Corrigé après 0.5.0 ; sur stabileo.com depuis le 9 novembre 2026"
        ],
        [
          "SA-2026-052",
          "Charges mobiles 2D et 3D du moteur : les enveloppes axiales avec charges réparties axiales permanentes partielles omettaient des extrema aux limites des plages chargées entre les stations, pouvant sous-estimer la sollicitation sans avertissement ; aucune limite de versions publiées n’est affirmée",
          "Élevée",
          "Corrigé après 0.5.0 ; sur stabileo.com depuis le 9 novembre 2026"
        ],
        [
          "SA-2026-053",
          "Charges mobiles 2D et 3D : les charges ponctuelles aux extrémités incluaient dans les enveloppes des efforts extérieurs à la barre, ajoutant des extrema axiaux et tranchants parasites et surestimant la sollicitation ; aucune limite de versions publiées n’est affirmée",
          "Faible",
          "Corrigé après 0.5.0 ; sur stabileo.com depuis le 9 novembre 2026"
        ],
        [
          "SA-2026-054",
          "L’analyse linéaire pouvait renvoyer sans avertissement des résultats inexacts dus à une rigidité non résoluble ou à des composantes de charge omises par PCG",
          "Élevée",
          "Brouillon : correction pas encore fusionnée ni publiée"
        ],
        ["SA-2026-055", "P-Delta en 2D et 3D pouvait sous-estimer l’amplification et indiquer la stabilité lorsque l’effort normal variait sous des charges réparties ou ponctuelles le long d’une barre de portique", "Élevée", "Brouillon : correction pas encore fusionnée ni publiée"],
        [
          "SA-2026-056",
          "Modèles 3D associant portiques, coques et contraintes : les résultats harmoniques et temporels forcés changent entre descriptions équivalentes ; l’étendue au-delà du modèle conservé reste inconnue",
          "Élevée",
          "Brouillon : non résolu ; aucun correctif intégré ni déployé"
        ],
        [
          "SA-2026-057",
          "L’affichage du certificat plastique pouvait classer dans l’intervalle certifié un facteur situé en dehors ; l’extraction exacte des mécanismes écartait les refus liés aux ressources dans les versions de PR #1888 avant correction",
          "Moyenne",
          "Brouillon : correction pas encore fusionnée ni publiée"
        ],
        [
          "SA-2026-058",
          "Les modèles harmoniques 2D/3D dépassant 3000 degrés de liberté indépendants libres pouvaient conserver des réponses inexactes des modes omis hors de q ≤ 1/16 à des fréquences hors de la portée de l’avertissement de troncature (erreur complexe mesurée de 8,079 % sur la réponse cible)",
          "Élevée",
          "Corrigé dans PR #1922, publication en attente"
        ],
        [
          "SA-2026-059",
          "Les analyses web avancées pouvaient attribuer aux câbles une résistance à la compression sans avertissement (reproduction P-Delta : −4,599884347090908 kN) ; revoir les sollicitations des modèles avec câbles issues des analyses avancées, de l’analyse directe et des assistants pédagogiques",
          "Élevée",
          "Corrigé dans PR #1921, en attente de publication"
        ],
        ["SA-2026-060", "Le calcul par phases pouvait raidir sans avertissement des rotations réelles après un changement d’unités ou aux extrémités articulées avec ressorts d’appui ; revérifiez les modèles par phases avec libérations", "Haute", "Brouillon : correction locale en attente de revue et de publication"],
        [
          "SA-2026-061",
          "La longueur d’arc et le contrôle en déplacement omettaient les réactions et utilisaient les charges de barres sans mise à l’échelle ; vérifier aussi les omissions des résultats 2D/3D avec liaisons, Guyan, phases et historiques temporels. Recalculer ou vérifier indépendamment ; 0.2.0–0.5.0 et compilations ultérieures de main concernées.",
          "Élevée",
          "Corrigé dans PR #1952, publication en attente"
        ],
        ["SA-2026-062", "Le calcul plastique 3D brut pouvait annoncer zéro sans avertissement en cas d’échec de l’état élastique initial ; les anciennes versions certifiées conservaient ce facteur. Main renvoie déjà une borne certifiée positive avec avertissement ; la PR #1943 transmet le refus initial", "Haute", "Brouillon : correction locale en attente de revue et de publication"],
        ["SA-2026-063", "Les analyses par phases et non linéaires avec contraintes perdaient le mouvement imposé du maître ; les analyses de câbles et les historiques temporels refusent désormais les mouvements d’appui non pris en charge. Les avertissements dynamiques généraux existants ne signalaient pas cette omission", "Haute", "Corrigé dans PR #2009, en attente de publication"],
        ["SA-2026-064", "Le Cb de l’acier pouvait provenir d’une autre combinaison ou d’un court tronçon dont les maintiens étaient inconnus (#1316, #2088). Relancez les vérifications CIRSOC 301 et examinez résistance en flexion, taux d’interaction et combinaisons déterminantes. En l’absence de positions de maintien, la vérification supposait un tronçon centré et pouvait manquer le tronçon réel. Utilisez Cb = 1 tant que les positions des maintiens et le diagramme des moments sur ce tronçon pour la même combinaison ne sont pas connus.", "Élevée", "Corrigé dans 0.6.1"],
        ["SA-2026-065", "L’accumulation à un décrochement pouvait être omise sur une toiture réceptrice inclinée (#2082). Régénérez les charges de neige CIRSOC 104 et recalculez les analyses et vérifications concernées.", "Élevée", "Corrigé dans 0.6.1"],
        ["SA-2026-066", "Le Cm du béton pouvait être réduit d’après les moments d’extrémité malgré une charge transversale entre appuis (#2089). Revérifiez poteaux et voiles élancés, moments amplifiés et armatures.", "Élevée", "Corrigé dans 0.6.1"],
        ["SA-2026-067", "Une rotation en plan pouvait modifier les charges de neige générées (#2093). Régénérez les charges avec la géométrie réelle puis relancez analyses et vérifications ; revenir à l’orientation initiale ne répare pas les résultats.", "Élevée", "Corrigé dans 0.6.1"],
        ["SA-2026-068", "La torsion pouvait être validée avec des étriers dimensionnés insuffisants (#2141). Relancez les vérifications béton et examinez résistance transversale réelle, espacement des étriers et échecs en torsion. Des armatures longitudinales non vérifiées ne constituent pas une cage validée.", "Élevée", "Corrigé dans 0.6.1"],
        ["SA-2026-069", "La limite de section en torsion omettait le cisaillement secondaire concomitant (#2142). Relancez les calculs béton et examinez les échecs de section et les étriers absents ; ajouter des étriers ne corrige pas une section qui dépasse sa limite.", "Élevée", "Corrigé dans 0.6.2"],
        ["SA-2026-070", "La flèche et la rotation intérieures omettaient des charges de barre (#2143). Vérifiez déformées, lectures pédagogiques et contrôles de service acier/béton, y compris les charges trapézoïdales complètes et partielles. La récupération sous charge sans EI suffisant est désormais explicitement refusée.", "Élevée", "Corrigé dans 0.6.2"],
        ["SA-2026-071", "La vérification pouvait réussir avec des sollicitations concomitantes incomplètes (#2096). Relancez les calculs béton et acier et examinez combinaisons, éléments, sections et certificats.", "Élevée", "Corrigé dans 0.6.2"],
        ["SA-2026-072", "Une subdivision inégale des bords du toit pouvait déplacer le faîtage et modifier les charges de neige générées (#2144). Régénérez les charges puis relancez analyses, combinaisons et vérifications. Recalculer les charges enregistrées ne les corrige pas.", "Élevée", "Corrigé dans 0.6.2"],
        ["SA-2026-073", "Les barres traversant le faîtage recevaient une pression uniforme et perdaient le moment physique. Les charges sont désormais divisées au faîtage géométrique. Régénérez toutes les charges surfaciques générées concernées puis relancez analyses, combinaisons et vérifications. Recalculer les charges enregistrées ne les corrige pas. (#2176).", "Élevée", "Corrigé dans 0.6.2"],
        ["SA-2026-074", "Subdiviser un chevron incliné pouvait classer un panneau explicite du toit comme plancher et supprimer silencieusement sa neige en rive. Le classement utilise désormais les emprises physiques des panneaux. Régénérez toutes les charges surfaciques générées concernées puis relancez analyses, combinaisons et vérifications. Recalculer les charges enregistrées ne les corrige pas. (#2172). Un chevron incliné non subdivisé au-dessus d’un panneau inférieur distinct pouvait aussi le classer comme toit, modifier les charges surfaciques de toit et de plancher et ajouter silencieusement de la neige en mode par largeur.", "Élevée", "Corrigé dans 0.6.2"],
        ["SA-2026-075", "Les vérifications du cisaillement secondaire et de la torsion selon le CIRSOC 201-2005 et 2025 pouvaient utiliser les brins d’étriers et la largeur de la direction principale. Des poutres et des poteaux pouvaient ainsi satisfaire les vérifications sans avertissement malgré des armatures secondaires insuffisantes (#2171). Après la mise à jour, relancez le dimensionnement en béton armé et consultez l’avis de revérification du projet enregistré.", "Élevée", "Corrigé dans 0.6.2"],
        ["SA-2026-076", "Une paroi ouverte pouvait faire classer le bâtiment comme ouvert et supprimer la pression intérieure (#2203). Vérifiez les ouvertures de chaque paroi et du toit, reclassez le bâtiment, régénérez W et Wa puis relancez analyses, combinaisons et vérifications. Recalculer les charges enregistrées ne les corrige pas.", "Élevée", "Corrigé dans 0.6.2"],
        ["SA-2026-077", "Le vent sur les parois omettait des forces aux fondations et variait avec la subdivision (#2204). Vérifiez les ouvertures de chaque paroi et du toit, reclassez le bâtiment, régénérez W et Wa puis relancez analyses, combinaisons et vérifications. Recalculer les charges enregistrées ne les corrige pas.", "Élevée", "Corrigé dans 0.6.2"],
        ["SA-2026-078", "Les zones de pression du toit et leurs premiers moments dépendaient de la subdivision (#2205). Vérifiez les ouvertures de chaque paroi et du toit, reclassez le bâtiment, régénérez W et Wa puis relancez analyses, combinaisons et vérifications. Recalculer les charges enregistrées ne les corrige pas.", "Élevée", "Corrigé dans 0.6.2"],
        ["SA-2026-079", "Une couverture partielle par des coques pouvait perdre une partie des charges gravitaires ou les appliquer aux mauvaises positions. Régénérez les charges gravitaires par panneaux avec coques, puis relancez l’analyse et le dimensionnement. (#2199, #2200)", "Élevée", "Corrigé dans 0.6.2"],
        ["SA-2026-080", "Les zones nécessitant des charges excentrées sur les barres sont refusées. Vérifiez la définition de la charge de plancher avant de calculer. Une zone qui couvre un panneau entier applique les réactions habituelles du panneau. (#2201)", "Élevée", "Corrigé dans 0.6.2"],
        ["SA-2026-082", "Les combinaisons accompagnatrices utilisaient sans avertissement la neige réduite par la pente au lieu de la charge de barre de toiture plate. Les anciennes spécifications sismiques peuvent aussi confondre neige physique et neige de toiture plate. Régénérez les charges de neige. Corriger la part de neige dans le poids sismique et régénérer les cas sismiques concernés avant les combinaisons. Régénérez les combinaisons, puis relancez les analyses et les vérifications. (#2211).", "Élevée", "Corrigé dans 0.6.2"],
        ["SA-2026-083", "SA-2026-083: La génération automatique CIRSOC 101 bloque les actions concentrées d’usage et de toiture dont les positions défavorables ne sont pas évaluées (§4.4). Les charges uniformes générées auparavant peuvent omettre des actions déterminantes. Examiner les modèles concernés et vérifier les actions concentrées manuellement avant de relancer analyses et dimensionnement. (#2207).", "Élevée", "Corrigé dans 0.6.2"],
        ["SA-2026-084", "Diviser une soudure d’angle chargée en bout pouvait supprimer la réduction de sa longueur efficace (#2243). Revérifiez les groupes de soudures concernés.", "—", "Corrigé dans 0.6.2"],
        ["SA-2026-085", "Une soudure d’angle courte pouvait être créditée d’une dimension efficace excessive (#2244). Revérifiez les groupes de soudures concernés.", "—", "Corrigé dans 0.6.2"],
        ["SA-2026-086", "Les charges sismiques statiques générées pouvaient donner des forces d’étage et des efforts dans les barres erronés. Régénérez les charges concernées, puis relancez les analyses et les vérifications de dimensionnement. Régénérer avec une version intégrant #2316. Sur une version affectée, vérifier indépendamment les forces par étage, leurs hauteurs et les moments de renversement avant d’utiliser les efforts.", "Élevée", "Corrigé dans #2316, publication en attente"],
        ["SA-2026-087", "La génération de charges sismiques modales pouvait donner des efforts erronés dans les barres. Régénérez les charges avec la méthode statique lorsqu’elle est applicable ou attendez la résolution de #2319.", "Élevée", "Génération bloquée dans #2316, publication en attente"],
        ["SA-2026-088", "Les diagrammes ABS et SRSS incluent les extrema de la fonction combinée entre les limites de charge. Relancez combinaisons, diagrammes et vérifications associées (#2273).", "—", "Corrigé dans 0.6.2"],
        ["SA-2026-089", "Un appui 3D rollerZ ou custom3d sans blocages explicites, ou un type d’appui inconnu, était analysé comme entièrement encastré sans avertissement. Vérifiez les blocages prévus aux appuis, puis relancez l’analyse, les combinaisons et le dimensionnement. (#2276).", "Élevée", "Corrigé dans 0.6.2"],
        ["SA-2026-090", "La surface par niveau et le poids sismique en mode largeur pouvaient différer des charges de barre générées en utilisant l’emprise des nœuds ou en exigeant une région fermée. Ils utilisent désormais les surfaces tributaires des barres chargées. Régénérez les plans gravitaires, poids et charges sismiques, puis relancez analyses, combinaisons et vérifications dépendantes. Recalculer les charges enregistrées ne corrige pas les actions sismiques (#2269). (#2210)", "—", "Corrigé dans 0.6.2"],
        ["SA-2026-091", "Les vérifications du cisaillement, de la torsion et des cadres parasismiques du béton armé pouvaient être validées sans justification du ferraillage. Relancez les dimensionnements certifiés et révisez les sections critiques, les plans de ferraillage et les rapports.", "Élevée", "Cas concernés bloqués dans #2338, publication en attente"],
        ["SA-2026-092", "Le calcul détaillé des contraintes pouvait sous-estimer le cisaillement total et la contrainte de von Mises et conclure à la conformité. Recalculez les contraintes concernées et révisez les diagrammes, les vérifications et les rapports.", "Élevée", "Cas combiné bloqué dans #2372 et coupes corrigées dans #2382, publication en attente"],
        ["SA-2026-093", "Les charges mobiles planes pouvaient lisser les sauts d’effort normal au droit des essieux concentrés. Recalculez les enveloppes et les lignes d’influence de l’effort normal concernées, puis révisez les rapports qui les utilisaient.", "Élevée", "Corrigé dans #2381, publication en attente"],
        ["SA-2026-094", "L’inspecteur de corps libre 2D pouvait afficher les moments d’extrémité des barres dans le repère global avec le mauvais signe. Les résultats de l’analyse sont restés corrects. Inspectez de nouveau les barres, puis régénérez et vérifiez les rapports concernés.", "Moyenne", "Corrigé dans #2364, publication en attente"],
        ["SA-2026-095", "Les projets 2D enregistrés avec des règles de poids propre signées ou limitées à certaines barres pouvaient donner des réactions d’appui erronées sans avertissement. Un avis invite à refaire le calcul à l’ouverture d’un projet concerné. Recalculez les résultats, puis régénérez et vérifiez les rapports concernés.", "Élevée", "Corrigé dans #2364, publication en attente"],
        ["SA-2026-096", "La génération sismique statique pouvait compter des nœuds de contreventement ou de maillage comme des étages et appliquer l’inertie des barres de toiture à leurs extrémités. Contrôlez les niveaux de plancher et le chargement des barres de toiture. Régénérez les cas avant de reprendre les analyses et les vérifications.", "Élevée", "Corrigé dans 0.6.3"],
        ["SA-2026-097", "L’importation d’un classeur pouvait omettre des données du modèle et l’export 2D pouvait désigner un ressort de rotation comme un ressort de translation. Comparez le modèle importé au classeur d’origine, corrigez et réimportez ce dernier. Contrôlez les appuis et les charges, puis refaites les analyses et les exports concernés.", "Élevée", "Corrigé dans 0.6.3"],
        ["SA-2026-098", "Les vérifications du béton armé pouvaient accepter un espacement excessif des étriers ou compter des armatures absentes de la section. Les plans de poteaux pouvaient indiquer des diamètres erronés. Reprenez les vérifications avec le ferraillage prévu et les efforts concomitants, puis relisez les plans, nomenclatures et rapports concernés. Vérifiez les efforts concomitants de chaque combinaison active applicable avant de retenir la combinaison déterminante.", "Élevée", "Corrigé dans 0.6.3"],
        ["SA-2026-099", "La génération gravitaire pouvait charger deux fois des zones de coques et de poutres ou modifier les éléments chargés après rotation ou subdivision. Le transfert des congères aux décrochements de toiture pouvait perdre de la force et du moment. Régénérez les charges et utilisez des cas vérifiés indépendamment si la génération est bloquée.", "Élevée", "Circonscrit dans 0.6.3"],
        ["SA-2026-100", "Les moments de réaction, les vues de corps libre et les listes de charges ponctuelles pouvaient afficher des signes ou des axes erronés. Vérifiez les valeurs à partir de l’équilibre et des directions de charge. Réexaminez les résultats et régénérez les rapports concernés.", "Moyenne", "Prochaine version (0.6.4)"],
        ["SA-2026-101", "PRO pouvait calculer avec des plaques omises, des maillages issus de données incomplètes ou des jonctions voile-dalle non raccordées. Comparez le maillage à la géométrie prévue, corrigez les plaques et les jonctions, puis relancez l’analyse et les vérifications.", "Élevée", "Prochaine version (0.6.4)"],
        ["SA-2026-102", "Les diagrammes pouvaient donner des extrema ou des efforts erronés près des actions concentrées, et des tronçons inversés pouvaient permuter les faces vérifiées en béton armé. Contrôlez les efforts déterminants, les faces d’armature et les données de gradient de moment en acier. Relancez les analyses et vérifications concernées.", "Élevée", "Prochaine version (0.6.4)"],
        ["SA-2026-103", "Les vérifications de torsion et de cisaillement du béton pouvaient accepter des armatures transversales insuffisantes ou créditer des barres périphériques ou tendues sans justification. Refaites les vérifications avec les armatures réelles et les efforts concomitants, puis révisez les rapports concernés. Vérifiez les efforts concomitants de chaque combinaison active applicable avant de retenir la combinaison déterminante.", "Élevée", "Prochaine version (0.6.4)"],
        ["SA-2026-104", "L’inversion de barres pouvait changer le sens des charges réparties et l’analyse pouvait omettre d’anciens couples ponctuels plans. Vérifiez les directions, les intensités aux extrémités et les champs de moment enregistrés. Corrigez les charges, puis relancez les analyses et vérifications concernées.", "Élevée", "Prochaine version (0.6.4)"],
        ["SA-2026-105", "La mise à zéro d’un couple ponctuel plan restauré pouvait laisser l’ancien moment actif. Vérifiez et saisissez de nouveau les moments prévus, puis relancez les calculs et vérifications concernés.", "Élevée", "Prochaine version après la 0.6.3"],
        ["SA-2026-106", "Le remaillage pouvait suivre l’arc complémentaire d’un bord courbe de la plaque. Comparez le maillage à l’arc spécifié, refaites les maillages concernés, puis relancez le calcul et les vérifications.", "Élevée", "Prochaine version après la 0.6.3 (mesure de protection)"],
        ["SA-2026-107", "Le remaillage pouvait effacer les modifications d’excentrement et de courbure des coques. Vérifiez et rétablissez les propriétés prévues avant de relancer le calcul et les vérifications.", "Élevée", "Prochaine version après la 0.6.3 (mesure de protection)"],
        ["SA-2026-108", "La projection sur le plan XZ ou YZ pouvait omettre sans avertissement une composante de force nodale perpendiculaire au plan d’analyse. Vérifiez les forces nodales de chaque cas de charge et reprenez les analyses et vérifications concernées avec le modèle spatial.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-109", "Des libellés d’appui inconnus dans un DXF plan pouvaient être importés comme appuis articulés sans avertissement. Comparez les appuis importés au dessin d’origine, corrigez les écarts et relancez les analyses concernées.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-110", "L’analyse web pouvait omettre sans avertissement un ressort de raideur non finie ou un cas de charge dans une combinaison. Vérifiez les raideurs, les noms des cas et les coefficients nets, puis relancez les analyses et les combinaisons concernées.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-111", "La génération automatique des charges gravitaires par panneaux pouvait compter deux fois la même charge de plancher. Vérifiez les coques qui se chevauchent et les travées de poutres qui leur sont reliées, régénérez les plans de charges gravitaires concernés et relancez les analyses.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-112", "L’analyse 3D en mode Basic pouvait omettre tous les éléments de coque sans avertissement. Recalculez les cas et combinaisons de charges concernés dans PRO 3D avec le maillage complet des coques, puis refaites les vérifications de dimensionnement qui en dépendent.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-113", "L’API native Rust pouvait certifier des résultats linéaires fournis pour un cas de charge que le solveur refusait. Relancez les analyses et la certification concernées, y compris pour les combinaisons et enveloppes qui en dépendent.", "Moyenne", "Prochaine version après la 0.6.4"],
        ["SA-2026-114", "Les règles de combinaison enregistrées pouvaient appliquer des coefficients au mauvais groupe de charges sans avertissement. Rétablissez les groupes prévus, régénérez les combinaisons et les cas composés concernés, puis recalculez les analyses et les enveloppes correspondantes.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-115", "La génération des charges gravitaires par panneaux pouvait charger la même zone de plancher par plusieurs éléments porteurs. Régénérez les plans concernés, résolvez les conflits de charges ou de géométrie et relancez les analyses affectées.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-116", "Les solveurs non linéaires pouvaient accepter un chemin par longueur d’arc incorrect ou omettre la force tangentielle sur un appui roulant incliné. Relancez les analyses planes non linéaires et spatiales par corotation concernées, y compris pour les barres courbes dont le centre de cisaillement est excentré.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-117", "Une masse volumique négative ou enregistrée comme null pouvait inverser ou supprimer le poids propre d’une coque. Rétablissez les masses volumiques prévues et recalculez les cas de charge statiques, les combinaisons et les vérifications concernés.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-118", "Un groupe cible invalide pouvait entraîner l’omission du poids propre de ce groupe. Corrigez le groupe cible, relancez les cas de charge et les combinaisons concernés, puis recalculez leurs enveloppes.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-119", "L’absence de masse volumique d’un matériau pouvait fausser les fréquences propres. Rétablissez la masse volumique, reconstruisez la source de masse et relancez les analyses dynamiques concernées.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-120", "La génération automatique pouvait doubler les charges gravitaires, les transférer à des panneaux dont la portée dépassait la limite du calcul automatique ou mal distinguer les zones de plancher et de toiture. Régénérez les charges gravitaires, de neige et de vent concernées, vérifiez-les et relancez les analyses.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-121", "L’analyse non linéaire plane pouvait donner des résultats erronés pour les charges sur les barres. Relancez les analyses concernées, y compris celles qui ont fourni l’état initial d’une continuation, et vérifiez les déplacements, les réactions et les efforts aux extrémités des barres.", "Moyenne", "Prochaine version après la 0.6.4"],
        ["SA-2026-122", "Les combinaisons générées pouvaient omettre des variantes requises ou des charges d’exploitation de toiture saisies manuellement, utiliser une base de neige incorrecte ou inclure des cas de vent obsolètes. Vérifiez les charges, les coefficients des règles et les combinaisons de chaque enveloppe. Supprimez du modèle les cas de charge vides dont vous avez confirmé qu’ils sont obsolètes, y compris ceux qui étaient déjà vides dans la version 0.6.4. Régénérez les combinaisons et vérifiez qu’elles excluent les identifiants de ces cas avant de relancer les analyses concernées.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-123", "La génération automatique des charges gravitaires pouvait conserver des charges sous des panneaux dont la hauteur libre était insuffisante ou les affecter lorsque la couverture était indéterminée. Régénérez les charges gravitaires, de vent en toiture et de neige concernées, vérifiez leur affectation et relancez les analyses associées.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-124", "Le poids propre appliqué à une sélection pouvait ignorer les cibles manquantes ou affecter le poids d’une barre à un seul segment. Corrigez la sélection, vérifiez le poids appliqué et refaites les analyses, y compris celles du cours de dynamique plane.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-125", "Les rapports cinématiques natifs et WASM pouvaient compter deux fois un blocage rigide commun. Vérifiez de nouveau le degré d’hyperstaticité, la classification et le diagnostic, puis mettez à jour les rapports concernés.", "Moyenne", "Prochaine version après la 0.6.4"],
        ["SA-2026-126", "Les termes répétés pouvaient omettre des dispositions de charge déterminantes ou produire une variante sans neige. Vérifiez les règles, régénérez les combinaisons et les cas de charge composites concernés, puis refaites les analyses, les enveloppes et les vérifications de dimensionnement.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-127", "Les dalles pouvaient ne transmettre aucune charge aux voiles lorsque leurs maillages ne coïncidaient pas à la jonction. Remaillez les deux surfaces avec des arêtes communes sur toute la longueur de la jonction prévue, vérifiez le cheminement des charges et reprenez les calculs et vérifications concernés.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-128", "La conversion pouvait omettre des charges axiales changeant de signe sur des barres planes ou des barres de treillis spatial. Vérifiez les charges réparties et leurs forces équivalentes aux extrémités, puis reprenez les calculs, les enveloppes et les vérifications de dimensionnement concernés.", "Moyenne", "Prochaine version après la 0.6.4"],
        ["SA-2026-129", "Les enveloppes de charges mobiles pouvaient donner des efforts tranchants ou normaux erronés, et les cas enregistrés de position de véhicule pouvaient omettre des sauts d’effort normal dans les treillis spatiaux. Lorsque l’essieu et la charge ponctuelle permanente coïncident exactement, ils produisent un seul saut d’effort tranchant dû aux deux charges. L’effort tranchant entre les charges a des limites unilatérales lorsque l’essieu s’approche de la charge permanente ou la dépasse. Vérifiez les deux limites avec l’essieu juste avant et juste après la charge permanente. Recalculez les enveloppes concernées, régénérez les cas enregistrés et reprenez les calculs et les vérifications de dimensionnement qui en dépendent.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-130", "L’analyse élastique plane pouvait renvoyer des déplacements tous nuls pour un mécanisme sans émettre d’avertissement. Vérifiez les articulations de flexion et les blocages, corrigez tout mécanisme non prévu et reprenez calculs et vérifications.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-131", "L’analyse pouvait ignorer ou mal interpréter sans avertissement des données structurelles, des contraintes cinématiques, des méthodes de combinaison, des mouvements du sol ou des charges de phase. Corrigez les données d’entrée et reprenez calculs, combinaisons et vérifications.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-132", "Les projets Basic rouverts sans plan de dessin enregistré pouvaient être calculés dans le mauvais plan. Vérifiez le plan prévu, les directions des charges et les blocages, puis reprenez calculs, combinaisons et vérifications.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-133", "Vérifiez à nouveau les armatures des poutres soumises à un effort normal, y compris les sections en T et en L. Un défaut de ductilité pouvait passer inaperçu.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-134", "Les contraintes sur les faces supérieure et inférieure des plaques et coques étaient affichées sur la face opposée, dans le tableau des résultats, le classeur et la carte de couleurs. Relisez-les.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-135", "Stabileo AI inversait les charges réparties qu’elle ajoutait aux barres 2D dessinées de droite à gauche. Recalculer ne corrige rien : corrigez le signe de ces charges, puis reprenez calculs et vérifications.", "Critique", "Prochaine version après la 0.6.4"],
        ["SA-2026-136", "Dans les projets 2D de Basic dessinés dans le plan XZ ou YZ, une partie des charges nodales était absente du calcul ou agissait dans une autre direction. Recalculez, comparez réactions et charges, puis reprenez combinaisons et vérifications.", "Critique", "Prochaine version après la 0.6.4"],
        ["SA-2026-137", "Les projets 2D de Basic dans le plan XZ ou YZ, et les modèles 3D ramenés en 2D, pouvaient bloquer des nœuds libres et laisser des barres sans effort. Recalculez, en ramenant de nouveau en 2D ceux qui viennent de la 3D.", "Critique", "Prochaine version après la 0.6.4"],
        ["SA-2026-138", "Les tubes rectangulaires et les tubes ronds soudés étaient vérifiés selon CIRSOC 301 alors que CIRSOC 302 s’applique : résistances trop élevées d’environ 6 %, et le cisaillement peut changer davantage. Relancez la vérification et contrôlez les barres qui passaient de peu.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-139", "Dans PRO, une paire de cornières adoptée en vérification de l'acier était calculée comme un rectangle plein : déplacements et contraintes trop faibles, efforts mal répartis. Recalculez et vérifiez les barres voisines.", "Critique", "Prochaine version après la 0.6.4"],
        ["SA-2026-140", "La flèche entre les nœuds d'une barre à facteur d'inertie, ou à section mixte rapportée à un autre matériau, était lue avec l'inertie complète et ressortait trop faible. Les efforts ne changent pas. Recalculez et vérifiez les flèches.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-141", "La flèche des barres à excentrements rigides était tracée de nœud à nœud : trop faible quand ils allongent la barre, trop grande quand ils la raccourcissent. Recalculez et vérifiez les flèches.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-142", "Une structure 3D aux extrémités relâchées et à laquelle il manque un appui, libre de tourner en bloc, pouvait être calculée sans avertissement. Elle est désormais refusée. Recalculez et, en cas de refus, ajoutez l'appui manquant.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-143", "Les cornières doubles AISC, les aires de cisaillement et les structures planes ou en treillis étaient mal lues dans les fichiers STAAD.Pro, le plus souvent sans avertissement. Importez de nouveau le fichier : recalculer ne corrige pas le projet.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-144", "Une dalle dessinée à z = 0 dans PRO, sans maillage ni appuis, pouvait se retrouver debout en passant à Basic 3D puis en revenant, et être calculée comme un voile. Si la vue 3D la montre debout, redessinez-la.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-145", "En 2D, la carte de couleurs ne lisait que les extrémités de chaque barre : une poutre sur deux appuis chargée apparaissait sans moment. Calcul et diagrammes étaient justes. Revoyez vos décisions.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-146", "Pour les cornières, les profilés en U et en T, les paires et les sections tournées, les contraintes affichées étaient parfois fausses, presque toujours trop faibles, jusqu'à sept fois. Efforts et vérifications étaient justes. Relisez-les et revoyez vos décisions.", "Critique", "Prochaine version après la 0.6.4"],
        ["SA-2026-147", "Le moment dans le plan d’un voile en béton était trop faible de 6 % à 39 % selon le tracé et le maillage, et celui des linteaux d’environ la moitié. Redimensionnez vos voiles. Un linteau d’un seul élément en hauteur demande un maillage plus fin.", "Critique", "Prochaine version après la 0.6.4"],
        ["SA-2026-148", "Dimensionnez à nouveau les poteaux et les voiles en béton. Avec NBR 6118 et IS 456, un poteau fléchi selon les deux axes était vérifié avec un bloc rectangulaire de contraintes qui ne vaut que si la zone comprimée a une largeur constante. Dans un angle, il donnait trop de capacité : avec NBR 6118, jusqu'à 12 % de moment en plus jusqu'à C50 et jusqu'à 29 % avec C70, et davantage près de l'effort normal maximal ; avec IS 456, jusqu'à 3 %. Le diagramme de contraintes de chaque norme est maintenant intégré sur la zone comprimée. Les poutres et les dalles ne changent pas.", "Critique", "Prochaine version après la 0.6.4"],
        ["SA-2026-149", "Vérifiez à nouveau tout poteau en béton rond, tubulaire, en L ou en T, et toute poutre en L renversé, en caisson, ronde ou en I. Les feuilles de ferraillage les dimensionnaient comme le rectangle plein qui entoure leur section. Un poteau rond recevait 16 à 25 % de capacité axiale et 13 à 75 % de moment de plus qu'il n'en a ; une poutre en L renversé était vérifiée à l'effort tranchant avec la largeur de sa table. Les semelles et les dalles sur poteaux ronds prenaient un périmètre critique trop long. Les feuilles dimensionnent maintenant les poteaux rectangulaires et les poutres rectangulaires, en T et en L renversé, ces deux dernières avec leur âme ; tout autre élément est signalé comme non dimensionné.", "Critique", "Prochaine version après la 0.6.4"],
        ["SA-2026-150", "Une poutre finissant sur un poteau de rive comptait jusqu’au double de l’ancrage disponible : 73 % au lieu de 161 %. Les poteaux rectangulaires y étaient mal placés et tournés de 90° sur les plans. Recalculez, redimensionnez et revoyez les rives avant de construire.", "Critique", "Prochaine version après la 0.6.4"],
        ["SA-2026-151", "Dimensionnez à nouveau les feuilles selon TS 500. Une partie de leurs règles venait de l'ACI 318 et suit maintenant le texte de la TS 500:2000. L'effort de poinçonnement des dalles aux poteaux de rive et d'angle avec moment était lu de 16 à 35 % trop bas. Aux extrémités des poutres de portique, les étriers pouvaient être plus de deux fois plus espacés que ne le permet 8.1.6. Une torsion entre 48 et 100 % de la torsion de fissuration pouvait rester sans armature. L'épaisseur minimale des dalles n'était pas vérifiée. Les poteaux, voiles, tables, ancrages, recouvrements et flèches changent aussi, parfois vers moins d'acier.", "Critique", "Prochaine version après la 0.6.4"],
        ["SA-2026-152", "Les poutres en béton à section tournée, ou inversées (I ↔ J) dans PRO, recevaient leurs aciers supérieurs en bas et inversement, avec la mention « vérifiée ». En acier, la semelle maintenue était échangée. Redimensionnez-les.", "Critique", "Prochaine version après la 0.6.4"],
        ["SA-2026-153", "Inverser une barre dans PRO (I ↔ J) échangeait ses semelles maintenues, tournait sa section dans l'autre sens et décalait parfois ses charges partielles. Vérifiez à la main ces barres.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-154", "Dimensionnez à nouveau les poutres des feuilles de ferraillage. Les barres longitudinales que la torsion demande autour de l'étrier figuraient dans le tableau des travées et la note de calcul, mais manquaient sur les élévations, les coupes, le modèle 3D, le plan de coupe et la nomenclature de façonnage. Les barres supérieures et inférieures ne portaient pas non plus la part de la torsion. Les armatures de peau des poutres hautes manquaient de la même façon. Toutes les sorties les ont maintenant, et l'acier supérieur et inférieur reprend la flexion et la torsion ensemble. Dans un bâtiment d'exemple de sept étages selon CIRSOC 201, elles manquaient dans 82 des 126 travées.", "Critique", "Prochaine version après la 0.6.4"],
        ["SA-2026-155", "Dimensionnez à nouveau les feuilles selon l'ACI 318-19. La longueur d'ancrage des barres à crochet venait de l'édition 2014, que la CIRSOC 201 conserve. L'édition 2019 la fait croître avec le diamètre à la puissance 1,5, et de 1,6 fois là où les barres sont à moins de six diamètres. Pour des barres serrées de 20 mm et plus, la longueur était trop courte : 64 cm pour une barre de 32 mm qui demande 89 cm. Dans un bâtiment d'exemple, 30 des 120 extrémités de poutre sur poteaux de rive ne respectaient pas l'ACI. Les barres de 32 mm selon la CIRSOC 201-25 prennent maintenant son facteur de taille de 1,15.", "Critique", "Prochaine version après la 0.6.4"],
        ["SA-2026-156", "Une combinaison de vent ou de séisme dont la résultante sort de la semelle passait sans moment ni tranchant : 1,80 m au lieu de 3,50 m. Revoyez les fondations.", "Critique", "Prochaine version après la 0.6.4"],
        ["SA-2026-157", "Selon CIRSOC 201 avec calcul sismique, les barres diagonales des poutres de couplage entraient dans chaque voile de 1,25 fois leur longueur d'ancrage, contre 1,50 demandé : 18 cm de moins pour un Ø20. Recalculez ces voiles et rééditez leurs plans.", "Élevée", "Prochaine version après la 0.6.4"],
        ["SA-2026-158", "Selon CIRSOC 201 et ACI 318-19, les poutres en béton tendues le long de leur axe recevaient trop de résistance en flexion, car la traction n'était pas divisée par φ : 1,7 % de trop à 30 % de ce que portent leurs barres, 7,5 % à 80 %. Recalculez ces projets.", "Élevée", "Prochaine version après la 0.6.4"],
      ]
    },
    {
      "k": "table",
      "caption": "Cas documentés dans chaque avis : la valeur correcte et celle qu'indiquait Stabileo.",
      "head": [
        "Avis",
        "Cas",
        "Correct",
        "Indiqué",
        "Unité"
      ],
      "rows": [
        [
          "SA-2026-024",
          "Portique de 6 × 4 m, 20 kN/m de charge permanente sur la poutre, 15 kN de vent, 1.2D + 1.6W, après une modification avec le calcul en direct activé : réaction verticale de la semelle au vent",
          "65,61",
          "56,01",
          "kN"
        ],
        [
          "SA-2026-023",
          "Poteau de 30×30 cm, 6 Ø20 (trois sur la face inférieure), Nu = 100 kN : φMn avec la face à trois barres comprimée",
          "78,57",
          "101,57",
          "kN·m"
        ],
        [
          "SA-2026-013",
          "Console de quatre coques courbes, 4 × 1 × 0,2 m, 10 kN à l'extrémité : mx dans l'élément d'encastrement",
          "35,0",
          "0",
          "kN·m/m"
        ],
        [
          "SA-2026-014",
          "Portique spatial de 10 barres (frame3d-2), renuméroté : facteur d'effondrement plastique",
          "176,47",
          "424,3",
          "—"
        ],
        [
          "SA-2026-015",
          "Mât haubané de 20 m, hauban en acier de 1 cm², 5 kN au sommet : traction dans le hauban",
          "5,18",
          "4,34",
          "kN"
        ],
        [
          "SA-2026-011",
          "Poutre avec appuis à 0, 4 et 8 m, appui dessiné comme encastré à 8 m : déplacement vertical sur cet appui",
          "0",
          "-14,4",
          "mm"
        ],
        [
          "SA-2026-017",
          "Argile molle c = 20 kPa, D = 1 m, z = 4 m : résistance ultime du sol p_u",
          "124",
          "84",
          "kN/m"
        ],
        [
          "SA-2026-008",
          "Deux modes à ω et 1.1ω : effort tranchant à la base rapporté à la valeur CQC",
          "1,00",
          "0,81",
          "—"
        ],
        [
          "SA-2026-007",
          "Poteau cruciforme 200×10 mm, 1,5 m : charge critique",
          "2993",
          "5860",
          "kN"
        ],
        [
          "SA-2026-006",
          "Portique avec moments et forces nodaux : déplacement latéral",
          "0,92",
          "2,52",
          "mm"
        ],
        [
          "SA-2026-005",
          "Arbalétrier à deux versants : effort normal en pied",
          "-56,67",
          "-41,67",
          "kN"
        ],
        [
          "SA-2026-019",
          "IPE 300 encastré aux deux extrémités, gradient de 20 °C : moment d'extrémité",
          "14,04",
          "9,76",
          "kN·m"
        ],
        [
          "SA-2026-012",
          "Console de 4 m plastifiée, charge en bout 1.2·Mp/L : moment à l'encastrement",
          "1012,5",
          "101250",
          "kN·m"
        ],
        [
          "SA-2026-016",
          "Arc semi-circulaire de 5 m dans le plan Y–Z, 40 segments : déplacement à la clé",
          "-7,29",
          "-6,18",
          "mm"
        ],
        [
          "SA-2026-018",
          "Panneau cylindrique MITC9 de 2×2 m, montée de 0,2 m, acier, 50 mm, rotation rigide de 1 mrad : plus grande contrainte nodale de von Mises",
          "0",
          "101",
          "MPa"
        ],
        [
          "SA-2026-020",
          "Console 3D de 4 m, N = 0.5·Np, charge en bout : charge à la première plastification",
          "158,2",
          "182,7",
          "kN"
        ],
        [
          "SA-2026-009",
          "Plaque mince en flexion, ν = 0,3 : rigidité rapportée à la valeur correcte",
          "1,000",
          "1,225",
          "—"
        ]
      ]
    },
    {
      "k": "h",
      "t": "SA-2026-021 : vent minimal sur les toitures isolées"
    },
    {
      "k": "p",
      "t": "Une toiture isolée (un hangar ouvert, un abri de voiture, un auvent) ne recevait que les pressions nettes des figures 2.4-4 à 2.4-7, normales à la toiture. Le §2.1.5 de CIRSOC 102-2025 exige aussi que la force du vent sur une construction ouverte soit au moins égale à 0,75 kN/m² × Af, comme cas de charge horizontal à part entière. Sans ce minimum, avec le vent parallèle au faîtage, la force horizontale était nulle, et perpendiculairement au faîtage, la force passait sous le minimum aux vitesses faibles et modérées. Chaque direction dispose désormais de ce cas de charge."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-021-free-roof-wind-minimum.md",
      "label": "SA-2026-021 complet",
      "t": "L'avis, avec les mesures :"
    },
    {
      "k": "h",
      "t": "SA-2026-022 : poussée des terres équilibrée par la charge permanente"
    },
    {
      "k": "p",
      "t": "En présence de charges H, CIRSOC 101-2025 demande de considérer les effets des charges qui n'agissent pas. Les combinaisons 0.9 D + 1.6 H et 1.2 D + 1.6 H n'étaient jamais générées : là où la charge permanente s'oppose à la poussée des terres (renversement ou glissement d'un mur), l'effet était sous-estimé. Elles sont désormais générées, avec ou sans vent ou séisme dans le modèle."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-022-earth-pressure-dead-load-resisting.md",
      "label": "SA-2026-022 complet",
      "t": "L'avis, avec l'exemple :"
    },
    {
      "k": "h",
      "t": "SA-2026-023 : poteaux en béton armé avec des dispositions de barres non symétriques"
    },
    {
      "k": "p",
      "t": "Les moments aux points d'évaluation arrivent à la vérification des poteaux en valeur absolue, mais la capacité sous effort normal et flexion selon un axe n'était calculée que pour un seul signe, avec la face supérieure comprimée. Avec 6, 10, 14, 18 ou 22 barres, l'outil de dimensionnement place les barres supplémentaires sur les faces inférieure et droite : c'est donc le signe fort. Avec le moment inversé, la capacité est plus faible, et elle n'était jamais vérifiée. Un poteau de 30×30 cm avec 6 Ø20 sous 100 kN de compression reprend 101,57 kN·m dans un sens et 78,57 dans l'autre, et il était accepté pour Mu = 100 kN·m. Cela concerne la vérification des poteaux selon CIRSOC 201 en flexion selon un axe (celle des barres d'une barre du modèle, celle de l'outil de dimensionnement et celle de la revérification du moteur) ; la vérification en flexion déviée prenait déjà le quadrant le plus défavorable."
    },
    {
      "k": "ul",
      "items": [
        "Comment savoir si vous êtes concerné : le modèle comporte des poteaux en béton vérifiés selon CIRSOC 201 dont les barres ne sont pas symétriques par rapport à l'axe de flexion : 6, 10, 14, 18 ou 22 barres issues de l'outil de dimensionnement, ou des faces saisies à la main avec un nombre de barres différent sur des faces opposées.",
        "Que faire : sur une version antérieure à la correction, utilisez des dispositions symétriques (4, 8, 12, 16, 20 ou 24 barres, ou des faces opposées identiques), ou vérifiez aussi le poteau avec les barres en miroir : la plus petite des deux capacités est déterminante.",
        "État : corrigé dans la 0.4.0, en ligne sur stabileo.com depuis le 25 octobre 2026. Le moteur calcule les deux signes et retient le plus faible ; les dispositions symétriques donnent exactement le même résultat qu'avant."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-023-column-moment-sign.md",
      "label": "SA-2026-023 complet",
      "t": "L'avis, avec le cas de test :"
    },
    {
      "k": "h",
      "t": "SA-2026-024 : semelles, nœuds, dalles et voiles dimensionnés pour les charges non pondérées"
    },
    {
      "k": "p",
      "t": "Lorsque des combinaisons étaient définies sans qu'aucune soit calculée, les semelles et les nœuds lisaient le résultat affiché, qui correspond alors à toutes les charges avec un facteur 1 : ils étaient dimensionnés pour les charges de service au lieu des combinaisons pondérées. Cela se produisait avec le calcul en direct activé (après une modification, il ne recalcule que « Toutes les charges » tant que la vue simple est affichée) ou lorsque le calcul des combinaisons échouait et que le calcul simple prenait sa place. Dans un portique sous 1.2D + 1.6W, la réaction d'une semelle était sous-estimée de 15 % ; avec charge permanente et charge d'exploitation, de 29 à 38 %. Il en allait de même pour les dalles et les voiles, pour l'optimiseur acier et avec une liste vide de combinaisons actives. Tout dimensionnement est désormais refusé, avec la raison, tant que les combinaisons ne sont pas calculées."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-024-design-on-unfactored-results.md",
      "label": "SA-2026-024 complet",
      "t": "L'avis, avec l'exemple :"
    },
    {
      "k": "h",
      "t": "SA-2026-014 : l'effondrement plastique 3D dépendait de la numérotation"
    },
    {
      "k": "p",
      "t": "En flexion déviée, les contrôles qui referment une rotule tournant en sens inverse et rouvrent une rotule fermée poussée hors de la surface de plastification pouvaient boucler. Le solveur repartait de l'état dans lequel l'ordre des éléments l'avait laissé et faisait traverser la surface de plastification à une section fermée : la même structure, renumérotée, donnait des facteurs d'effondrement de 75,9 à 424,3, contre une valeur certifiée de 176,47. L'analyse s'arrête désormais au dernier état cohérent et indique ce facteur comme borne inférieure, avec un avertissement, identique quelle que soit la numérotation. Cela concerne le pushover 3D de l'onglet Pro."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-014-plastic-3d-element-order.md",
      "label": "SA-2026-014 complet",
      "t": "L'avis, avec le modèle de test et la valeur certifiée :"
    },
    {
      "k": "h",
      "t": "SA-2026-011 : appui 3D passé de ressort à encastré"
    },
    {
      "k": "p",
      "t": "Changer le type d'un appui qui avait des ressorts conservait ses raideurs de ressort. En mode 3D, elles étaient envoyées au solveur avec le blocage, et le solveur traitait ce degré de liberté comme élastique : l'appui dessiné comme encastré était calculé comme un ressort. Cela concerne les modèles calculés en mode 3D, y compris les modèles plans calculés en 3D ; le mode 2D n'est pas concerné."
    },
    {
      "k": "ul",
      "items": [
        "Comment savoir si vous êtes concerné : un appui était d'abord un ressort (ou avait des raideurs de ressort), puis a été changé en encastré, articulé ou à rouleau, ou a eu un degré de liberté coché comme bloqué. Dans les résultats, cet appui présente un déplacement ou une rotation non nuls.",
        "Que faire : recalculez sur stabileo.com les modèles 3D dont les appuis sont passés de ressorts à rigides, et comparez les résultats au voisinage de ces appuis avec ceux que vous avez déjà utilisés.",
        "État : corrigé sur stabileo.com le 20 octobre 2026. Tout degré de liberté bloqué est calculé comme bloqué, y compris dans les projets enregistrés auparavant."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-011-springs-on-fixed-supports.md",
      "label": "SA-2026-011 complet",
      "t": "L'avis, avec la reproduction et le modèle de test :"
    },
    {
      "k": "h",
      "t": "SA-2026-013 : moments des coques courbes et contraintes thermiques"
    },
    {
      "k": "p",
      "t": "Les coques courbes (quadrangles marqués comme courbes) donnaient mx = my = mxy = 0 quelle que soit la flexion, et sous une charge de température, leurs contraintes conservaient la déformation thermique libre : une coque libre de se dilater donnait E·α·ΔT/(1−ν), et une coque bridée, rien. L'application envoyait aussi la température d'un quadrangle courbe comme celle d'un quadrangle plan, que le moteur ignorait : la coque était analysée sans échauffement. Ces résultats étaient lus par les isovaleurs des coques (y compris dans les figures exportées), le tableau des résultats et le rapport PDF de Pro, et le dimensionnement des dalles lorsqu'un panneau était un quadrangle courbe ; le classeur des résultats et le CSV laissaient déjà ces moments vides."
    },
    {
      "k": "ul",
      "items": [
        "Comment savoir si vous êtes concerné : le modèle comporte des quadrangles courbes et vous avez utilisé leurs moments (isovaleurs, tableau ou rapport de Pro, dimensionnement des dalles), ou il comporte une charge de température sur un quadrangle courbe.",
        "Que faire : relancez ces modèles et refaites tout dimensionnement ou toute vérification qui a lu leurs moments ou leurs contraintes sous température. D'ici là, modélisez la surface avec des quadrangles plans (MITC4).",
        "État : corrigé dans la 0.3.0, en ligne sur stabileo.com depuis le 21 octobre 2026."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-013-curved-shell-moments-and-thermal.md",
      "label": "SA-2026-013 complet",
      "t": "L'avis, avec la console de test et les cas thermiques :"
    },
    {
      "k": "h",
      "t": "SA-2026-017 : courbes de sol dans l'interaction sol-structure"
    },
    {
      "k": "p",
      "t": "Les courbes de sol ne suivaient pas les références qu'elles citaient. L'argile molle omettait le terme J de Matlock (résistance ultime sous-estimée d'un tiers à la moitié près de la surface) ; le sable utilisait toujours le facteur cyclique A = 0,9 et une table de k en escalier ; l'argile raide sautait de la moitié à la totalité de la résistance à y50 et retombait à 70 % au-delà. Les courbes t-z et q-z (moteur et WASM uniquement) omettaient le périmètre du fût et l'aire de la pointe. Cela concerne PRO → Avancé → Interaction sol-structure. Le panneau demande désormais J et le type de chargement du sable, et le moteur refuse une courbe à laquelle il manque une donnée au lieu de la supposer. Que faire : relancez ces modèles et revérifiez les déplacements et les moments des pieux. Pour t-z et q-z vérifier aussi le tassement axial et les résistances du fût et de la pointe."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-017-soil-curves.md",
      "label": "SA-2026-017 complet",
      "t": "L'avis, avec les valeurs avant et après pour chaque courbe :"
    },
    {
      "k": "h",
      "t": "SA-2026-019 : charges de température sur les barres"
    },
    {
      "k": "p",
      "t": "Le moteur calculait la charge thermique de chaque barre avec α = 12·10⁻⁶ /°C (celui de l'acier) et avec la hauteur du rectangle plein équivalent, √(12·I/A). Sur un IPE, le moment dû à un gradient était sous-estimé de 30 %, et sur l'aluminium, l'effort normal dû à la température l'était de près de moitié. L'application compensait les deux depuis le 7 octobre 2026 : cela concerne donc l'utilisation directe du moteur ou de son API WASM, ainsi que les modèles thermiques calculés dans l'application avant cette date."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-019-frame-thermal-alpha-depth.md",
      "label": "SA-2026-019 complet",
      "t": "L'avis, avec les cas de test :"
    },
    {
      "k": "h",
      "t": "SA-2026-012 : efforts dans les barres en analyse non linéaire matérielle"
    },
    {
      "k": "p",
      "t": "Après la plastification d'une barre, le solveur équilibrait les charges avec la rigidité réduite, mais indiquait des efforts calculés avec la rigidité élastique. Les déplacements et les réactions étaient justes ; les efforts dans les barres et le taux de travail ne l'étaient pas : dans une console, le moment indiqué valait 100 fois le moment réel. Ce solveur n'est accessible que depuis le moteur ou son API WASM : aucun écran de l'application ne l'appelle, de sorte que les résultats obtenus sur stabileo.com ne sont pas concernés."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-012-material-nonlinear-member-forces.md",
      "label": "SA-2026-012 complet",
      "t": "L'avis, avec la console de test :"
    },
    {
      "k": "h",
      "t": "SA-2026-016 : axes de section sur les segments presque verticaux d'un arc"
    },
    {
      "k": "p",
      "t": "Les segments droits d'un arc prenaient les axes locaux par défaut d'une barre droite, qui, pour une barre à moins de 2,56° de la verticale, prennent l'axe X global comme référence. Dans l’exemple de l’arc dans le plan Y–Z, cela faisait tourner de 90° la section des segments presque verticaux aux naissances : Iy et Iz y étaient intervertis. Dans un demi-cercle de 40 segments dans le plan Y–Z, le déplacement à la clé était sous-estimé de 15 %. Cela concerne les poutres courbes du moteur et les arcs dessinés avec l'outil arc de l'onglet Barres (PRO) lorsqu'un segment est presque vertical ; les courbes en plan ne sont pas concernées. Les arcs enregistrés auparavant prennent les axes corrigés à l'ouverture du projet."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-016-curved-member-axes.md",
      "label": "SA-2026-016 complet",
      "t": "L'avis, avec l'arc de test :"
    },
    {
      "k": "h",
      "t": "SA-2026-015 : traction des câbles avec poids propre"
    },
    {
      "k": "p",
      "t": "L'analyse des câbles utilisait le module d'Ernst, la tangente de la loi de corde d'un câble suspendu sous son poids propre, comme s'il s'agissait d'une sécante depuis la corde rectiligne. La flèche consomme de la longueur de corde : pour un allongement donné, un câble a donc besoin de plus de traction que EA·ε, et non de moins. Là où l'équilibre seul fixe l'effort dans le câble, la traction était juste ; là où le câble partage la charge avec d'autres barres (un mât haubané, un câble qui contrevente un portique), le câble recevait trop peu de traction et les barres voisines en recevaient trop : dans le mât de test, 4,34 kN au lieu de 5,18 kN, et avec des charges plus faibles, l'itération ne convergeait pas. Dans l'application, cela concerne les modèles 3D comportant des barres dont le comportement est « câble » et dont le matériau a une masse volumique. Ici ε = (Lch − L₀)/L₀ utilise la corde Lch entre extrémités et la longueur à vide L₀. La déformation du matériau se mesure le long du câble."
    },
    {
      "k": "ul",
      "items": [
        "Comment le savoir : le modèle comporte des barres avec le comportement « câble », leur matériau a une masse volumique. Vérifier les déplacements du câble et des nœuds soutenus même si le câble est le seul chemin de charge.",
        "Que faire : Vérifiez indépendamment les efforts déterminants dans les câbles et les ancrages en tenant compte du poids propre du câble. Relancez le calcul avec une version corrigée.",
        "État : corrigé dans la 0.3.0. L'analyse des câbles résout désormais la loi de corde elle-même par itération de Newton."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-015-cable-tension-chord-law.md",
      "label": "SA-2026-015 complet",
      "t": "L'avis, avec le mât de test et sa solution analytique :"
    },
    {
      "k": "h",
      "t": "SA-2026-018 : coques MITC9 sur géométrie courbe"
    },
    {
      "k": "p",
      "t": "L'élément MITC9 est plan : il projette ses neuf nœuds sur un même plan. Lorsque les nœuds milieux de côté ou le nœud central se trouvaient hors de ce plan (tout maillage MITC9 courbe), la projection n'avait pas la correction par liaison rigide du MITC4 : une rotation rigide déformait donc l'élément. Un maillage courbe résistait aux rotations de ses éléments et indiquait des contraintes pour celles-ci (101 MPa sur un panneau de test tourné de 1 mrad). Cet élément n'est utilisé que depuis le moteur ou son API WASM : l'application ne crée aucun élément à neuf nœuds, de sorte que les résultats obtenus sur stabileo.com ne sont pas concernés."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-018-mitc9-curved-rigid-motion.md",
      "label": "SA-2026-018 complet",
      "t": "L'avis, avec le panneau de test et l'hémisphère :"
    },
    {
      "k": "h",
      "t": "SA-2026-020 : surface de plastification de l'analyse non linéaire matérielle 3D"
    },
    {
      "k": "p",
      "t": "En 2D, une barre se plastifie lorsque (N/Np)² + |M|/Mp dépasse 1. En 3D, le solveur utilisait (N/Np)² + (My/Mpy)² + (Mz/Mpz)², avec les rapports de moments au carré : avec un effort normal ou une flexion selon les deux axes, une barre 3D se plastifiait donc plus tard que la même barre en 2D, et le taux de travail indiqué était trop faible. Avec N = 0.5·Np, la charge à la première plastification était surestimée de 15 %. La 3D utilise désormais (N/Np)² + |My|/Mpy + |Mz|/Mpz, qui, en flexion selon un axe, redonne la surface 2D. Ce solveur n'est accessible que depuis le moteur ou son API WASM : aucun écran de l'application ne l'appelle, de sorte que les résultats obtenus sur stabileo.com ne sont pas concernés."
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-020-material-nonlinear-3d-yield-surface.md",
      "label": "SA-2026-020 complet",
      "t": "L'avis, avec les cas de test :"
    },
    {
      "k": "h",
      "t": "SA-2026-008 : effort tranchant à la base et participation modale en analyse spectrale"
    },
    {
      "k": "p",
      "t": "Avec la règle CQC, l'effort tranchant à la base indiqué était toujours combiné par SRSS. Les efforts tranchants modaux à la base dans une direction ont le même signe, si bien que CQC donne plus que SRSS : avec deux modes proches, la valeur indiquée était sous-estimée de 19 %. Les facteurs de participation omettaient aussi la masse que la matrice de masse cohérente couple aux appuis, ce qui sous-estimait la réponse dans les modèles comportant peu d'éléments par poteau."
    },
    {
      "k": "ul",
      "items": [
        "Comment savoir si vous êtes concerné : vous avez effectué une analyse spectrale avec CQC et utilisé l'effort tranchant à la base indiqué (par exemple pour le mettre à l'échelle de l'effort tranchant statique à la base), ou vous avez utilisé la masse cohérente avec des poteaux d'un ou deux éléments.",
        "Que faire : recalculez les modèles concernés sur stabileo.com et comparez avec les résultats que vous avez déjà utilisés. La solution de contournement que donnait cet avis avant la correction ne s'applique plus.",
        "État : corrigé sur stabileo.com le 21 octobre 2026."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-008-spectral-combination.md",
      "label": "SA-2026-008 complet",
      "t": "L'avis, avec les deux défauts traités séparément :"
    },
    {
      "k": "h",
      "t": "SA-2026-007 : flambement par torsion et par flexion-torsion en 3D"
    },
    {
      "k": "p",
      "t": "La rigidité géométrique des barres 3D ne comportait que les termes de flexion : ni terme de Wagner ni couplage avec le centre de cisaillement. Le flambement par torsion et par flexion-torsion n'apparaissait jamais, et c'est la charge d'Euler qui était indiquée à la place. Pour un poteau cruciforme, la charge indiquée dépassait de 96 % la charge déterminante."
    },
    {
      "k": "ul",
      "items": [
        "Comment savoir si vous êtes concerné : vous avez utilisé le facteur de flambement 3D ou le P-Delta 3D pour des structures à sections ouvertes à parois minces de faible rigidité de torsion : cruciformes, cornières simples ou doubles, tés, profilés en U. Les sections en I bisymétriques, où le flambement par flexion est déterminant, ne sont pas concernées. La résistance au flambement par torsion calculée indépendamment (CIRSOC 301 E.4) reste valable. Refaire les analyses P-Delta 3D concernées et toutes les vérifications utilisant leurs efforts.",
        "Que faire : recalculez les modèles concernés sur stabileo.com et comparez avec les résultats que vous avez déjà utilisés. La solution de contournement que donnait cet avis avant la correction ne s'applique plus.",
        "État : corrigé sur stabileo.com le 21 octobre 2026."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-007-torsional-buckling.md",
      "label": "SA-2026-007 complet",
      "t": "L'avis, avec le calcul détaillé du poteau cruciforme :"
    },
    {
      "k": "h",
      "t": "SA-2026-006 : modèle plan calculé en 3D avec des moments nodaux"
    },
    {
      "k": "p",
      "t": "Un modèle plan calculé par le solveur 3D se trouve dans le plan X–Z, où la rotation dans le plan est une rotation autour de −Y. Les moments nodaux et les rotations imposées devaient changer de signe et ne le faisaient pas : ils agissaient donc comme leur image miroir. Combinés à des forces, ils peuvent s'ajouter au lieu de se compenser."
    },
    {
      "k": "ul",
      "items": [
        "Comment savoir si vous êtes concerné : le modèle est plan (tous les nœuds dans un même plan), a été calculé en mode 3D et comporte des moments nodaux ou des rotations d'appui imposées. Les ressorts en rotation ne sont pas concernés.",
        "Que faire : recalculez les modèles concernés sur stabileo.com et comparez avec les résultats que vous avez déjà utilisés. La solution de contournement que donnait cet avis avant la correction ne s'applique plus.",
        "État : corrigé sur stabileo.com le 21 octobre 2026."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-006-mirrored-moments-2d-in-3d.md",
      "label": "SA-2026-006 complet",
      "t": "L'avis, avec les trois cas de test :"
    },
    {
      "k": "h",
      "t": "SA-2026-005 : effort normal dans les barres inclinées 2D"
    },
    {
      "k": "p",
      "t": "Le générateur de charges 2D reportait sur les nœuds d'extrémité la composante parallèle à la barre d'une charge appliquée sur une barre inclinée. Les réactions et les déplacements étaient justes, mais la barre ne voyait pas cette charge dans sa portée : son effort normal restait constant, égal à la moyenne de ses vraies valeurs d'extrémité, soit 26 % de moins en pied d'un arbalétrier. Le diagramme, l'inspecteur, le rapport, l'export Excel et le dimensionnement utilisaient tous cette valeur. Un couple appliqué sur une barre était en outre ignoré lorsqu'un modèle plan était calculé en 3D."
    },
    {
      "k": "ul",
      "items": [
        "Comment savoir si vous êtes concerné : un modèle 2D calculé depuis le 25/09/2026 avec des barres inclinées (arbalétriers, escaliers, contreventements, arcs dessinés en segments) portant des charges réparties, ponctuelles ou de poids propre ayant une composante parallèle à la barre ; ou un modèle plan avec un couple sur une barre calculé en 3D. Les barres dimensionnées en compression sont les plus exposées.",
        "Que faire : recalculez les modèles concernés sur stabileo.com et comparez avec les résultats que vous avez déjà utilisés. La solution de contournement que donnait cet avis avant la correction ne s'applique plus.",
        "État : corrigé sur stabileo.com le 21 octobre 2026."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/SA-2026-005-inclined-member-loads.md",
      "label": "SA-2026-005 complet",
      "t": "L'avis, avec l'arbalétrier et la barre 3-4-5 :"
    },
    {
      "k": "h",
      "t": "Corrigés le 19 octobre 2026"
    },
    {
      "k": "ul",
      "items": [
        "SA-2026-009 : l'élément de coque volumique SHB8 était 22 % trop rigide en flexion de plaque mince (verrouillage en épaisseur dû au coefficient de Poisson) ; il sous-estimait donc les flèches d'environ 18 %. Revérifiez les conclusions sur les flèches et les vibrations des modèles comportant des plaques en coque volumique calculés avant cette date ; MITC4, MITC9, DKT et la coque courbe n'étaient pas concernés.",
        "SA-2026-010 : le certificat de l'analyse spectrale pouvait accepter des résultats non finis (NaN). Les chiffres étaient visiblement invalides ; ce qui était faux, c'était l'affirmation de vérification. Il n'y a rien à revérifier, sauf si un résultat livré présentait des valeurs non finies."
      ]
    },
    {
      "k": "h",
      "t": "Corrigés dans la version 0.2.0"
    },
    {
      "k": "p",
      "t": "La version 0.2.0, du 18 octobre 2026, a corrigé les quatre avis rétroactifs. Ils concernent tous les projets calculés avant le 17 octobre 2026, et la consigne est la même pour chacun : régénérez les charges et les combinaisons, recalculez et revoyez les vérifications réglementaires, et revérifiez tout livrable émis avec une version antérieure."
    },
    {
      "k": "ul",
      "items": [
        "SA-2026-001 : combinaisons et charges CIRSOC 101, 102 et 103 générées du côté de l'insécurité (dans un exemple, l'effort normal d'un poteau était sous-estimé de 29 %).",
        "SA-2026-002 : les vérifications béton selon CIRSOC 201 et ACI 318 surestimaient la capacité (φMn jusqu'à 18 % trop élevé).",
        "SA-2026-003 : les vérifications acier, profilés formés à froid et assemblages surestimaient la capacité (cisaillement de l'âme jusqu'à 60 % trop élevé).",
        "SA-2026-004 : analyses qui ignoraient une partie du modèle (l'analyse temporelle sous mouvement du sol perdait jusqu'à la moitié de la charge sismique ; l'effondrement plastique 3D allait jusqu'à 2,3 fois du côté de l'insécurité)."
      ]
    },
    {
      "k": "ext",
      "href": "https://github.com/lambdaclass/stabileo/blob/main/docs/advisories/README.md",
      "label": "Tous les avis",
      "t": "La liste complète, avec chaque avis, sa correction et sa gravité :"
    },
    {
      "k": "link",
      "slug": "how-stabileo-checks-its-results",
      "t": "Comment nous avons trouvé ces défauts, et ce qu'aucune vérification ne peut garantir :"
    }
  ]
};

export default body;
