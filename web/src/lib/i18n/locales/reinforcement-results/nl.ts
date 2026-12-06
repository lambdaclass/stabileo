import type { Translations } from '../../types';

const messages: Translations = {
  "seisDes.issue.jointUnassessed": "Knoopcontroles niet beschikbaar. Controleer de doorsnede en normaalkrachten van de vermelde kolommen.",
  "seisDes.issue.reinforcementUnassessed": "Het primaire onderdeel kan niet worden gecontroleerd zonder doorsnede en wapening. Controleer de seismische detaillering.",
  "seisDes.issue.confinementUnassessed": "Omsnoering niet geverifieerd. Controleer de vastgelegde normaalkrachten en de beugelindeling voordat je deze kolom detailleert.",
  "detailing.cutoff.unverified": "Ligger {element}, x = {x} m. De lokale dwarskrachtweerstand en wapening tonen niet aan dat de staaf hier mag eindigen.",
  "detailing.schedule.beforeSplice": "{length} m vóór de stoot",
  "detailing.schedule.spliceNote": "Merk {mark} ({length} m) is langer dan de handelslengte van {stock} m en heeft een stoot nodig.",
  "project.adoptedReinforcementIgnored": "Deze build negeert de aangenomen wapening die in het project is opgeslagen en gebruikt de ontworpen wapening.",
  "wall.curtainCover": "De wand kan de kruisende staven niet bevatten met de opgegeven dekking. Controleer dikte, dekking, staafdiameters en aantal gordijnen.",
  "wall.boundaryBarCount": "Voer aan elk uiteinde van de wand een geheel aantal randstaven in, nul of meer.",
  "wall.boundaryOverlap": "De randstaven van de twee uiteinden van de wand overlappen. Gebruik minder of dunnere randstaven, of controleer de lengte van de wand.",
  "wall.tensionAtOpenings": "Trek in de wand bij openingen vereist een netto doorsnede en doorgaande wapening door die doorsnede.",
  "wall.tensionRequiresBarLayout": "Gecombineerde trek en buiging vereisen de indeling van de verticale staven.",
  "wall.tensionShearEdition": "Het wandontwerp kan gecombineerde trek en dwarskracht niet verifiëren voor editie {edition}.",
};

export default messages;
