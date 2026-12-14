import type { Translations } from '../../types';

const messages: Translations = {
  "seisDes.issue.jointUnassessed": "Knoten nicht nachgewiesen. Prüfen Sie Querschnitt und Normalkräfte der aufgeführten Stützen.",
  "seisDes.issue.reinforcementUnassessed": "Das primäre Bauteil kann ohne Querschnitt und Bewehrung nicht geprüft werden. Prüfen Sie die Erdbebendetails.",
  "seisDes.issue.confinementUnassessed": "Umschnürung ungeprüft. Prüfen Sie die erfassten Normalkräfte und die Bügelanordnung vor der Bewehrungsplanung der Stütze.",
  "detailing.cutoff.unverified": "Träger {element}, x = {x} m. Der örtliche Querkraftwiderstand und die Bewehrung weisen das Stabende hier nicht nach.",
  "detailing.schedule.beforeSplice": "{length} m vor dem Stoß",
  "detailing.schedule.spliceNote": "Position {mark} ({length} m) ist länger als der Handelsstab von {stock} m und braucht einen Stoß.",
  'project.adoptedReinforcementIgnored': "Diese Version ignoriert die im Projekt gespeicherte übernommene Bewehrung und verwendet die bemessene Bewehrung.",
  'wall.curtainCover': "Die gekreuzten Stäbe passen bei der vorgegebenen Betondeckung nicht in die Wand. Dicke, Deckung, Durchmesser und Anzahl der Bewehrungslagen prüfen.",
  'wall.boundaryBarCount': "Geben Sie für jedes Wandende eine ganze Anzahl Randstäbe ab null ein.",
  'wall.boundaryOverlap': "Die Randstäbe der beiden Wandenden überschneiden sich. Verwenden Sie weniger oder dünnere Randstäbe oder prüfen Sie die Wandlänge.",
  'wall.tensionAtOpenings': "Für Zug an Wandöffnungen werden der Nettoquerschnitt und die durchlaufende Bewehrung benötigt.",
  'wall.tensionRequiresBarLayout': "Für Zug mit Biegung ist die Lage der vertikalen Stäbe erforderlich.",
  'wall.tensionShearEdition': "Der Wandnachweis für Zug mit Querkraft ist für die Ausgabe {edition} nicht verfügbar.",
};

export default messages;
