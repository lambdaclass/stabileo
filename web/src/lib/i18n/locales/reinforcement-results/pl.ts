import type { Translations } from '../../types';

const messages: Translations = {
  "seisDes.issue.jointUnassessed": "Sprawdzenia węzłów niedostępne. Zweryfikuj przekrój i siły osiowe wymienionych słupów.",
  "seisDes.issue.reinforcementUnassessed": "Prętu głównego nie można sprawdzić bez jego przekroju i zbrojenia. Przejrzyj konstruowanie zbrojenia sejsmicznego.",
  "seisDes.issue.confinementUnassessed": "Skrępowanie niezweryfikowane. Sprawdź zapisane siły osiowe i układ strzemion przed konstruowaniem zbrojenia tego słupa.",
  "detailing.cutoff.unverified": "Belka {element}, x = {x} m. Lokalna nośność na ścinanie i zbrojenie nie potwierdzają, że pręt może się tu kończyć.",
  "detailing.schedule.beforeSplice": "{length} m przed zakładem",
  "detailing.schedule.spliceNote": "Pozycja {mark} ({length} m) jest dłuższa niż pręt handlowy {stock} m i wymaga zakładu.",
  "project.adoptedReinforcementIgnored": "Ta wersja ignoruje zbrojenie przyjęte zapisane w projekcie i używa zbrojenia wymiarowanego.",
  "wall.curtainCover": "Ściana nie mieści krzyżujących się prętów przy podanej otulinie. Przejrzyj grubość, otulinę, średnice prętów i liczbę warstw.",
  "wall.boundaryBarCount": "Wprowadź liczbę całkowitą prętów brzegowych, zero lub więcej, na każdym końcu ściany.",
  "wall.boundaryOverlap": "Pręty brzegowe obu końców ściany nachodzą na siebie. Użyj mniejszej liczby lub cieńszych prętów brzegowych albo sprawdź długość ściany.",
  "wall.tensionAtOpenings": "Rozciąganie ściany przy otworach wymaga przekroju netto i ciągłego zbrojenia przechodzącego przez ten przekrój.",
  "wall.tensionRequiresBarLayout": "Rozciąganie ze zginaniem wymaga układu prętów pionowych.",
  "wall.tensionShearEdition": "Wymiarowanie ścian nie może zweryfikować rozciągania ze ścinaniem dla wydania {edition}.",
};

export default messages;
