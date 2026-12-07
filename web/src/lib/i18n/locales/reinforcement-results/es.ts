import type { Translations } from '../../types';

const messages: Translations = {
  "seisDes.issue.jointUnassessed": "Nudo sin verificar. Compruebe la sección y los esfuerzos axiales de las columnas indicadas.",
  "seisDes.issue.reinforcementUnassessed": "No se puede verificar el miembro primario sin su sección y armadura. Revisá el detallado sísmico.",
  "seisDes.issue.confinementUnassessed": "Confinamiento sin verificar. Revisá los esfuerzos axiales registrados y la disposición de los estribos antes de detallar la columna.",
  "detailing.cutoff.unverified": "Viga {element}, x = {x} m. La resistencia local al corte y la armadura no justifican terminar la barra aquí.",
  "detailing.schedule.beforeSplice": "{length} m antes del empalme",
  "detailing.schedule.spliceNote": "La marca {mark} ({length} m) excede la barra comercial de {stock} m y requiere empalme.",
  'project.adoptedReinforcementIgnored': "Esta versión ignora la armadura adoptada guardada en el proyecto y usa la armadura de diseño.",
  'wall.curtainCover': "Las barras cruzadas no caben en el muro con el recubrimiento especificado. Revisá el espesor, el recubrimiento, los diámetros y el número de cortinas.",
  'wall.boundaryBarCount': "Ingresá una cantidad entera de barras de borde, mayor o igual que cero, en cada extremo del tabique.",
  'wall.boundaryOverlap': "Las barras de borde de los dos extremos del tabique se superponen. Usá menos barras de borde o más finas, o revisá el largo del tabique.",
  'wall.tensionAtOpenings': "La tracción en un tabique con aberturas requiere la sección neta y la armadura continua que la atraviesa.",
  'wall.tensionRequiresBarLayout': "La tracción combinada con flexión requiere la disposición de las barras verticales.",
  'wall.tensionShearEdition': "No se puede verificar el tabique a tracción y corte combinados para la edición {edition}.",
};

export default messages;
