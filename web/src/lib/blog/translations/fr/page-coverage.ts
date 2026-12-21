import type { StandingPage } from '../../pages';

const body: StandingPage['i18n']['en'] = {
  "title": "Stabileo dans le monde : langues, profilés et normes",
  "metaTitle": "Langues, profilés en acier et normes de Stabileo, pays par pays",
  "description": "Combien de langues, profilés, matériaux et normes de charges, séisme, béton, acier, bois et ponts Stabileo propose, ce qui arrive et ce qui est prévu.",
  "eyebrow": "Couverture",
  "lead": "Chaque pays apporte sa langue, ses profilés en acier et ses normes. Ce tableau compte ce que Stabileo propose déjà, ce qui arrive et ce qui est prévu. Ce qui est disponible est compté à partir du code même du programme à chaque publication du site, le tableau se met donc à jour tout seul.",
  "blocks": [
    {
      "k": "coverage",
      "labels": {
        "groups": {
          "language": "Langue",
          "catalogues": "Catalogues",
          "loads": "Charges",
          "design": "Dimensionnement"
        },
        "areas": {
          "languages": "Langues",
          "sections": "Profilés en acier",
          "materials": "Matériaux",
          "loads": "Charges et combinaisons",
          "wind": "Vent",
          "seismic": "Séisme",
          "concrete": "Béton armé",
          "steel": "Acier",
          "masonry": "Maçonnerie",
          "timber": "Bois",
          "bridges": "Ponts"
        },
        "units": {
          "languages": {
            "one": "{n} langue",
            "other": "{n} langues"
          },
          "sections": {
            "one": "{n} profilé",
            "other": "{n} profilés"
          },
          "materials": {
            "one": "{n} nuance",
            "other": "{n} nuances"
          },
          "loads": {
            "one": "{n} norme",
            "other": "{n} normes"
          },
          "wind": {
            "one": "{n} norme",
            "other": "{n} normes"
          },
          "seismic": {
            "one": "{n} norme",
            "other": "{n} normes"
          },
          "concrete": {
            "one": "{n} norme",
            "other": "{n} normes"
          },
          "steel": {
            "one": "{n} norme",
            "other": "{n} normes"
          },
          "masonry": {
            "one": "{n} norme",
            "other": "{n} normes"
          },
          "timber": {
            "one": "{n} norme",
            "other": "{n} normes"
          },
          "bridges": {
            "one": "{n} norme",
            "other": "{n} normes"
          }
        },
        "available": "Disponible",
        "review": "En route",
        "planned": "Prévu",
        "none": "Pas encore couvert",
        "map": "Voir sur la carte",
        "mapNote": "Chaque pays prend le meilleur état de ce qu’il a. Une langue colore les pays où elle est officielle. Les normes EN sont appliquées avec les valeurs recommandées ; parmi les annexes nationales, seule celle du Royaume-Uni est disponible pour l’instant.",
        "verifiedShare": "Vérification complète : {n}",
        "states": {
          "verified": "Vérifiée",
          "partial": "Validation en cours",
          "incomplete": "Couverture partielle",
          "outdated": "Édition antérieure"
        }
      }
    },
    {
      "k": "h",
      "t": "Comment on compte"
    },
    {
      "k": "ul",
      "items": [
        "Disponible : ce qui est déjà sur stabileo.com. On le compte à partir des catalogues et des listes de normes du programme à chaque publication.",
        "En route : ce qui est terminé et en relecture avant d’être publié.",
        "Prévu : ce qui est documenté dans la feuille de route, avec la norme identifiée, et n’a pas encore de version en relecture.",
        "Les profilés sont comptés un par un, selon le pays ou la région de la norme qui les définit. Les matériaux sont les nuances d’acier, d’aluminium, de béton et de bois que chaque région apporte.",
        "Vérifiée signifie que la norme a été confrontée à son texte officiel et à des exemples résolus publiés ; \"validation en cours\", qu'elle est implémentée et testée, mais que cette comparaison n'est pas encore terminée. Pour les profilés et les matériaux, la vérification complète compte ceux qui reproduisent leur source : chaque profilé, reconstruit à partir de ses dimensions, retrouve l'aire et les inerties de sa table, et chaque nuance a été lue dans sa norme."
      ]
    },
    {
      "k": "h",
      "t": "Ce que veut dire une norme disponible"
    },
    {
      "k": "p",
      "t": "Que Stabileo l’applique : il vérifie avec ses articles et cite chacun dans les résultats. Une norme disponible peut encore être marquée expérimentale pendant que sa vérification se termine, comme CIRSOC 301 aujourd’hui. Chaque langue disponible est traduite en entier : le programme, le site, le blog et les notes de version."
    },
    {
      "k": "note",
      "t": "Votre langue ou la norme de votre pays manque ? Écrivez-nous depuis le programme, avec « Envoyer un commentaire »."
    }
  ],
  "faqTitle": "Questions fréquentes",
  "faq": [
    {
      "q": "À quelle fréquence le tableau est-il mis à jour ?",
      "a": "À chaque publication du site. Ce qui est disponible est compté à partir du code de Stabileo au moment de construire le site, sans que personne ait à le modifier à la main."
    },
    {
      "q": "Pourquoi une norme prévue n’est-elle pas encore disponible ?",
      "a": "Parce qu’elle doit d’abord être confrontée à son texte officiel et à des exemples résolus indépendants. Ce n’est qu’ensuite qu’elle est programmée, testée et envoyée en relecture."
    }
  ]
};

export default body;
