import type { Translations } from '../../types';

const messages: Translations = {
  "seisDes.issue.jointUnassessed": "Nœud non vérifié. Contrôlez la section et les efforts normaux des poteaux indiqués.",
  "seisDes.issue.reinforcementUnassessed": "Le contrôle de l’élément primaire exige sa section et ses armatures. Vérifiez les dispositions parasismiques.",
  "seisDes.issue.confinementUnassessed": "Confinement non vérifié. Vérifiez les efforts axiaux enregistrés et la disposition des cadres avant de détailler le poteau.",
  "detailing.cutoff.unverified": "Poutre {element}, x = {x} m. La résistance locale au cisaillement et les armatures ne justifient pas un arrêt de barre ici.",
  "detailing.schedule.beforeSplice": "{length} m avant raccordement",
  "detailing.schedule.spliceNote": "La position {mark} ({length} m) dépasse la barre commerciale de {stock} m et nécessite une jonction.",
  'project.adoptedReinforcementIgnored': "Cette version ignore les armatures adoptées enregistrées dans le projet et utilise les armatures de dimensionnement.",
  'wall.curtainCover': "Les barres croisées ne tiennent pas dans le voile avec cet enrobage. Vérifiez l’épaisseur, l’enrobage, les diamètres et le nombre de nappes.",
  'wall.boundaryBarCount': "Saisissez un nombre entier positif ou nul de barres de rive à chaque extrémité du voile.",
  'wall.boundaryOverlap': "Les barres de rive des deux extrémités du voile se chevauchent. Utilisez des barres de rive moins nombreuses ou plus fines, ou vérifiez la longueur du voile.",
  'wall.tensionAtOpenings': "La traction au droit des ouvertures exige la section nette et les armatures continues qui la traversent.",
  'wall.tensionRequiresBarLayout': "La traction combinée à la flexion exige la disposition des barres verticales.",
  'wall.tensionShearEdition': "La vérification du voile en traction et cisaillement combinés est indisponible pour l’édition {edition}.",
};

export default messages;
