import type { StandingPage } from '../../pages';
import { COMPANY } from '../../pages/legal-company';

const body: StandingPage['i18n']['en'] = {
  "title": "Politique de confidentialité de Stabileo",
  "description": "Quelles données Stabileo traite, pourquoi, pendant combien de temps il les conserve, et comment exercer vos droits d'accès, de rectification et de suppression.",
  "eyebrow": "Mentions légales",
  "lead": "Cette politique explique quelles données personnelles Stabileo SAS traite lorsque vous utilisez stabileo.com, à quoi elle les utilise et comment vous pouvez les contrôler. Elle s'applique à compter du 28 décembre 2026.",
  "blocks": [
    {
      "k": "h",
      "t": "Responsable du traitement"
    },
    {
      "k": "p",
      "t": COMPANY
    },
    {
      "k": "h",
      "t": "Les données que nous traitons"
    },
    {
      "k": "ul",
      "items": [
        "Compte : le prénom, le nom, la photo, l'adresse e-mail et l'identifiant que Google nous transmet lorsque vous vous connectez avec votre compte Google et, si vous les renseignez, l'entreprise, la fonction, le pays et la langue. Nous ne conservons pas de mots de passe.",
        "Sessions : l'adresse IP et le navigateur de chaque connexion, afin de protéger votre compte, et la date de votre dernière utilisation de Stabileo. À partir de l'adresse IP, nous déduisons sur notre propre serveur le pays et la ville approximatifs, sans la transmettre à quiconque, pour savoir d'où Stabileo est utilisé.",
        "Consentements : ce que vous avez accepté et à quel moment, avec l'adresse IP et le navigateur utilisés.",
        "Projets dans le cloud : ceux que vous choisissez d’enregistrer depuis votre compte. Si vous l’activez à la création du compte ou depuis votre profil, nous pouvons les utiliser pour améliorer Stabileo ; pour l’instant nous ne les examinons pas à cette fin, et vous pouvez le désactiver à tout moment. Nous n’affirmons pas qu’ils sont anonymisés : un projet peut contenir des noms d’ouvrages, de clients ou de personnes.",
        "Commentaires : ce que vous nous écrivez depuis votre profil et, si vous le joignez, le modèle ouvert.",
        "Données d’usage : les outils que vous utilisez, sans le contenu de vos modèles. Seulement si vous le choisissez : rien n’est envoyé tant que vous n’acceptez pas, et la case à l’inscription est décochée. Avec un compte, cette même autorisation nous permet d’enregistrer l’activité de votre compte (votre premier calcul, enregistrement et export, le premier tutoriel que vous terminez et les jours où vous l’utilisez). Vous pouvez la modifier à tout moment dans les Paramètres ou dans votre profil. Un accord que d’anciennes versions de l’inscription enregistraient par défaut ne vaut pas réponse : nous vous redemandons.",
        "Demandes : lorsque vous demandez l’accès, l’effacement, l’opposition, la résiliation du service ou la rétractation, nous conservons le type de demande, la date, le canal, le code que nous vous donnons, votre adresse de contact et ce que nous avons fait."
      ]
    },
    {
      "k": "h",
      "t": "Ce qui reste dans votre navigateur"
    },
    {
      "k": "p",
      "t": "Les calculs s'exécutent sur votre ordinateur. La sauvegarde automatique, les préférences et les projets ouverts sont stockés dans votre navigateur et ne sont pas envoyés à nos serveurs."
    },
    {
      "k": "h",
      "t": "À quoi nous les utilisons"
    },
    {
      "k": "ul",
      "items": [
        "Vous donner accès à votre compte et à vos projets.",
        "Protéger le service et votre compte.",
        "Comprendre quelles fonctionnalités sont utilisées et lesquelles échouent, afin d'améliorer Stabileo.",
        "Répondre à vos commentaires."
      ]
    },
    {
      "k": "h",
      "t": "Assistant d'IA"
    },
    {
      "k": "p",
      "t": "Lorsque vous utilisez les fonctionnalités d'IA, ce que vous écrivez, les fichiers que vous joignez et les données du modèle nécessaires à la réponse sont envoyés à un fournisseur externe. Avec Stabileo IA, ils passent par nos serveurs, qui ne conservent pas ce contenu, vers OpenRouter (États-Unis), qui les transmet à l'entreprise du modèle de langage, comme Anthropic ou OpenAI. OpenRouter classe les requêtes sous forme anonymisée pour ses statistiques, et l’entreprise du modèle peut les conserver ou les utiliser selon ses propres conditions. Nous n'ajoutons ni votre nom ni votre e-mail. Pour chaque demande, nous conservons, tant que le compte existe, la date, le modèle de langage, le nombre de tokens, le coût et l'identifiant attribué par OpenRouter, ainsi que les mouvements de votre solde. Si vous utilisez votre propre clé, votre navigateur envoie tout directement au fournisseur que vous avez choisi, selon les conditions de celui-ci. N'incluez pas de données personnelles inutiles."
    },
    {
      "k": "h",
      "t": "Mesure de la publicité"
    },
    {
      "k": "p",
      "t": "Seulement si vous acceptez les cookies publicitaires, nous conservons avec chaque nouveau compte l’origine de la visite (le canal, la campagne, l’annonce et la page d’entrée) et chargeons les pixels de Meta, TikTok et X et Google Tag Manager, qui reçoivent dès lors chaque page visitée et les étapes vers un compte : le clic d’un nouveau visiteur sur créer un compte, le début et l’étape des conditions, le compte créé, chaque connexion, le premier projet enregistré et l’activation du compte (son premier calcul ou le premier tutoriel qu’il termine, au cours de sa première semaine). Parmi ces étapes, le pixel de X ne reçoit que le compte créé, le premier projet enregistré et l’activation. Google Tag Manager envoie ces événements à Google Analytics et Google Ads. Avec cette même autorisation, lorsque le compte est créé, enregistre son premier projet ou est activé, nous l’indiquons aussi à Meta, TikTok et X depuis notre serveur, et à Meta et TikTok lorsqu’il revient sur l’application un autre jour de sa première semaine, via leurs API de conversions, avec l’e-mail et l’identifiant du compte passés par un hachage SHA-256, votre adresse IP, l’agent utilisateur du navigateur et les identifiants de leurs cookies et de l’annonce sur laquelle vous avez cliqué (_fbp et _fbc pour Meta, _ttp et ttclid pour TikTok, twclid pour X). Un hachage n’est pas un chiffrement et ne rend pas la donnée anonyme : ces plateformes le rapprochent de leurs propres utilisateurs. Sans cette autorisation, nous ne conservons de votre inscription que la partie de Stabileo qui vous a invité à créer le compte. Aucun pixel ni Google Tag Manager n’est chargé ni ne reçoit quoi que ce soit sur une adresse contenant un modèle partagé, un code d’examen ou un code de connexion. Meta, TikTok, X et Google utilisent ces données pour mesurer et améliorer les campagnes selon leurs propres politiques. Aucun ne reçoit le contenu de vos modèles."
    },
    {
      "k": "h",
      "t": "Avec qui nous les partageons"
    },
    {
      "k": "p",
      "t": "Nous ne vendons pas de données. Elles sont hébergées sur des serveurs contractés par Stabileo SAS, et nous ne les partageons qu'avec les prestataires nécessaires au fonctionnement du service ou lorsqu'une autorité compétente l'exige. Pour la connexion, nous utilisons Google Sign-In, qui traite vos données conformément à sa propre politique de confidentialité. Pour mesurer la publicité, nous partageons avec Meta, TikTok, X et Google les événements décrits dans Mesure de la publicité."
    },
    {
      "k": "h",
      "t": "Durée de conservation"
    },
    {
      "k": "ul",
      "items": [
        "Le compte et vos projets, jusqu’à ce que vous les supprimiez ou supprimiez le compte. Un projet supprimé ne conserve ni nom ni contenu.",
        "Les données d'usage anonymes, jusqu'à treize mois.",
        "Les justificatifs de consentement, tant que le compte existe, à titre de preuve.",
        "L’origine du compte et son activité, tant que le compte existe.",
        "Les demandes, avec leur code, leurs dates, leur type, leur résultat, quand et comment nous avons répondu et les motifs codifiés de ce qui n’a pas été effacé, comme preuve que nous les avons traitées. L’adresse de contact, les notes et tout texte libre sont effacés 30 jours après la clôture de la demande.",
        "Quand vous supprimez votre compte, le code de la demande et un hachage de l’identifiant du compte, conservés hors de la base de données, pour pouvoir l’effacer de nouveau si une sauvegarde est un jour restaurée."
      ]
    },
    {
      "k": "h",
      "t": "Vos droits"
    },
    {
      "k": "p",
      "t": "Vous pouvez demander l’accès à vos données et une copie, leur rectification, leur effacement et vous opposer à une utilisation, et retirer vos consentements. Pour supprimer votre compte et vos données, utilisez « Supprimer mon compte et mes données » dans votre profil, qui vous demande de confirmer avec Google ; pour tout le reste, ou si vous ne pouvez pas vous connecter, écrivez à contact@stabileo.com. Pour protéger vos données, nous pouvons vous demander de confirmer la demande depuis l’adresse de votre compte ; nous ne demandons pas de pièce d’identité sauf doute raisonnable. Selon la loi argentine 25.326, nous répondons à une demande d’accès dans un délai de dix jours calendaires et procédons à une rectification ou à un effacement justifié dans un délai de cinq jours ouvrables. L’accès est gratuit à intervalles d’au moins six mois, sauf intérêt légitime démontré (article 14, alinéa 3, de la loi 25.326). Si quelque chose ne peut pas être supprimé immédiatement, parce qu’il appartient aussi à une autre personne ou parce que la loi oblige à le conserver, nous vous disons ce que c’est, pourquoi et jusqu’à quand. Les copies d’autres personnes à vos examens ne sont jamais effacées avec votre compte : dans ce cas, le compte est pseudonymisé et les examens sont conservés jusqu’à la fin de leur durée de conservation. Les données d’usage anonymes ne sont pas liées à votre compte ; quand vous le supprimez, ce navigateur oublie son identifiant."
    },
    {
      "k": "p",
      "t": "L'Agence d'accès à l'information publique d'Argentine, en tant qu'autorité de contrôle au sens de la loi 25.326, a compétence pour traiter les plaintes et réclamations déposées par toute personne dont les droits sont affectés par un manquement aux règles de protection des données personnelles en vigueur."
    },
    {
      "k": "h",
      "t": "Résiliation du service et rétractation"
    },
    {
      "k": "p",
      "t": "Sur le premier écran de la page d’accueil, au pied de chaque page publique et dans le menu de contact de l’éditeur se trouvent les boutons « Résilier le service » et « Se rétracter du contrat ici ». Inutile de vous connecter ou de créer un compte : vous laissez votre e-mail, nous vous donnons un code immédiatement et pouvons vous écrire pour confirmer que c’est bien vous. Résilier ou se rétracter ne supprime pas vos données ; c’est le rôle de l’effacement. L’accusé de réception reprend ce que vous avez transmis, avec la date et l’heure, et nous l’envoyons aussi à cette adresse."
    },
    {
      "k": "h",
      "t": "Cookies"
    },
    {
      "k": "p",
      "t": "Nous utilisons le stockage local du navigateur pour votre session et vos préférences, y compris votre choix concernant les cookies publicitaires. Si vous les acceptez, nous ne vous redemandons pas ; si vous les refusez, nous ne vous redemandons qu'après 6 mois. Si vous partagez l'usage anonyme, nous conservons aussi un identifiant d'installation aléatoire, renouvelé tous les 13 mois. Ce n'est que si vous acceptez les cookies publicitaires que ceux-ci sont déposés : stb_visit, le nôtre, qui garde pendant 30 jours d'où vient votre visite (les paramètres du lien et le site d'origine) ; _fbp et _fbc, du pixel de Meta, pendant 90 jours ; _ttp, ttclid et ttcsid, du pixel de TikTok, pendant 13 mois ; _twclid, _twpid et _twsid, du pixel de X, pendant 13 mois ; et _ga et _gcl_au, de Google, jusqu'à 2 ans. Vous pouvez modifier votre choix à tout moment depuis « Cookies publicitaires », en pied de page du site ou dans les réglages de l'éditeur. Si votre navigateur envoie le signal Global Privacy Control, nous le considérons comme un refus. Cela vaut même si vous aviez accepté auparavant : tant que votre navigateur envoie le signal, aucun pixel n’est chargé."
    },
    {
      "k": "h",
      "t": "Si vous êtes dans l'Espace économique européen, au Royaume-Uni ou en Suisse"
    },
    {
      "k": "p",
      "t": "Outre la loi argentine 25.326, vous êtes protégé par le Règlement général sur la protection des données (RGPD) ou la loi équivalente de votre pays. Stabileo SAS est le responsable du traitement. Voici la base légale de chaque usage :"
    },
    {
      "k": "ul",
      "items": [
        "Votre compte, vos projets dans le cloud, vos commentaires et l'assistant d'intelligence artificielle : l'exécution du contrat que vous acceptez avec les conditions (article 6, paragraphe 1, point b).",
        "La sécurité des sessions et la preuve de vos consentements : notre intérêt légitime à protéger le service et à pouvoir démontrer ce que vous avez accepté (article 6, paragraphe 1, point f).",
        "Les données d’usage et l’activité du compte : votre consentement (article 6, paragraphe 1, point a)), que vous retirez dans les Paramètres ou dans votre profil.",
        "L'utilisation de vos projets pour la recherche : votre consentement (article 6, paragraphe 1, point a), que vous retirez depuis votre profil.",
        "Les cookies publicitaires, les pixels de Meta, TikTok et X, Google Tag Manager et les API de conversions de Meta, TikTok et X : votre consentement (article 6, paragraphe 1, point a), que vous retirez depuis « Cookies publicitaires »."
      ]
    },
    {
      "k": "p",
      "t": "Nos serveurs sont en Allemagne. La Commission européenne reconnaît que l'Argentine offre une protection adéquate ; le transfert vers Stabileo SAS ne nécessite donc pas de garanties supplémentaires. Meta et Google peuvent traiter des données aux États-Unis et sont certifiés au titre du cadre de protection des données UE-États-Unis. TikTok conserve des données aux États-Unis, en Malaisie et à Singapour, et X aux États-Unis, en Irlande et dans d'autres pays où il opère ; tous deux s'appuient sur des clauses contractuelles types. Pour ce que collecte le pixel de Meta, Stabileo SAS et Meta Platforms Ireland sont responsables conjoints, selon l'avenant de responsabilité conjointe de Meta. Pour la collecte de ce que nous envoyons à TikTok et la mesure qui en est faite, Stabileo SAS, TikTok Technology Limited (Irlande) et TikTok Information Technologies UK Limited sont responsables conjoints, selon les conditions spécifiques à chaque juridiction de TikTok ; TikTok rapproche pour notre compte l'adresse e-mail hachée de ses utilisateurs, et répond aux demandes concernant les données qu'il détient, comme l'explique sa politique de confidentialité (tiktok.com/legal/page/eea/privacy-policy). X Internet Unlimited Company (Irlande) rapproche pour notre compte les identifiants que nous envoyons de ses utilisateurs, et reçoit les conversions elles-mêmes en tant que responsable de traitement indépendant, selon sa propre politique de confidentialité (x.com/privacy) ; vous pouvez refuser sa publicité ciblée par centres d'intérêt sur help.x.com/en/safety-and-security/privacy-controls-for-tailored-ads."
    },
    {
      "k": "p",
      "t": "Vous pouvez demander l’accès à vos données, leur rectification, leur effacement, la limitation de leur traitement ou une copie dans un format structuré, et vous opposer aux utilisations fondées sur notre intérêt légitime. Le retrait d’un consentement n’affecte pas ce qui a été fait auparavant. Nous répondons dans les meilleurs délais et au plus tard dans un mois à compter de la réception de la demande ; si elle est complexe ou nombreuse, ce délai peut être prolongé de deux mois, et nous vous en expliquons la raison dans le premier mois. Si nous ne donnons pas suite à une demande, nous vous disons pourquoi. Vous pouvez introduire une réclamation auprès de l’autorité de protection des données de votre pays et former un recours juridictionnel."
    }
  ],
  "faqTitle": "Questions fréquentes",
  "faq": []
};

export default body;
