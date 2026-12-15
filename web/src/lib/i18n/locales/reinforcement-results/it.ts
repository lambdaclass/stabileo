import type { Translations } from '../../types';

const messages: Translations = {
  "seisDes.issue.jointUnassessed": "Verifiche del nodo non disponibili. Controlla la sezione e gli sforzi assiali dei pilastri elencati.",
  "seisDes.issue.reinforcementUnassessed": "L’elemento primario non può essere verificato senza la sua sezione e la sua armatura. Rivedi i dettagli sismici.",
  "seisDes.issue.confinementUnassessed": "Confinamento non verificato. Controlla gli sforzi assiali registrati e la disposizione delle staffe prima di dettagliare questo pilastro.",
  "detailing.cutoff.unverified": "Trave {element}, x = {x} m. La resistenza a taglio locale e l’armatura non dimostrano che la barra possa terminare qui.",
  "detailing.schedule.beforeSplice": "{length} m prima della giunzione",
  "detailing.schedule.spliceNote": "La marca {mark} ({length} m) è più lunga della barra commerciale da {stock} m e richiede una giunzione.",
  'project.adoptedReinforcementIgnored': "Questa versione ignora l’armatura adottata salvata nel progetto e usa l’armatura calcolata.",
  'wall.curtainCover': "La parete non può contenere le barre incrociate con il copriferro specificato. Rivedi spessore, copriferro, diametri delle barre e numero di strati.",
  'wall.boundaryBarCount': "Inserisci un numero intero di barre di bordo, pari o superiore a zero, a ciascuna estremità della parete.",
  'wall.boundaryOverlap': "Le barre di bordo delle due estremità della parete si sovrappongono. Usa meno barre di bordo o più sottili, oppure controlla la lunghezza della parete.",
  'wall.tensionAtOpenings': "La trazione della parete in corrispondenza delle aperture richiede una sezione netta e l’armatura continua attraverso tale sezione.",
  'wall.tensionRequiresBarLayout': "La trazione e la flessione combinate richiedono la disposizione delle barre verticali.",
  'wall.tensionShearEdition': "Il progetto della parete non può verificare trazione e taglio combinati per l’edizione {edition}.",
};

export default messages;
