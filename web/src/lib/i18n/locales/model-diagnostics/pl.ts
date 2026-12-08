import type { Translations } from '../../types';

const messages: Translations = {
  "foundation.inconsistentPlateSprings": "Sprężyny węzłowe muszą odpowiadać sztywności podłoża, ustawieniu odrywania i więzom poziomym każdej płyty. Przejrzyj płyty i ponownie zastosuj ich ustawienia fundamentowe.",
  "foundation.mixedSoilSelection": "Pojedyncza powłoka i cała płyta na sprężynach mają wspólny węzeł fundamentowy. Rozdziel ich przypisania lub wybierz zgodne całe płyty.",
  "diag.model.flangeTwice": "Belki o przekroju teowym pod płytą, która również jest zamodelowana: półka liczy się podwójnie w ich sztywności. Zamodeluj środnik jako prostokąt, a płytę jako powłoki; półkę uwzględnia się w wymiarowaniu z Danych do wymiarowania.",
  "diag.tooltip.MODEL_FLANGE_TWICE": "Przekrój teowy i zamodelowana płyta: półka liczy się podwójnie",
  "pro.plates.diag.looseCorner": "Płyta z węzłami niepołączonymi z niczym innym (bez pręta, podpory ani innej płyty): w tym miejscu nie jest przekazywane żadne obciążenie",
  "plates.meshedAtAnalysisKept": "{n} płyt objęto siatką przed analizą ({cells} elementów); pozostałe {kept} zachowały swoją siatkę.",
  "svc.engine.conflictingConstraints": "Stopień swobody {dof} (węzeł {node}) jest związany {n} więzami; obowiązuje tylko ostatni",
  "diag.detail.nodes": "węzły",
  "diag.detail.cases": "przypadki",
  "diag.detail.computed": "obliczone",
  "diag.detail.limit": "granica",
  "diag.detail.ratio": "stosunek",
  "diag.detail.value": "wartość",
  "diag.detail.dofIndices": "stopnie swobody",
  "diag.detail.n": "liczba",
  "diag.detail.add": "do dodania",
  "diag.detail.change": "do zmiany",
  "diag.detail.remove": "do usunięcia",
  "plates.analysisStale": "Te płyty obliczono na nieaktualnej siatce: {names}. Siatka nadal jest poprawna, ale nie uwzględnia najnowszych zmian modelu; wygeneruj ich siatkę lub włącz «Generuj siatkę przed analizą», aby ją uwzględniała.",
  "xls.err.duplicatePhysicalColumn": "Słup fizyczny {k} występuje więcej niż raz.",
  "xls.err.duplicateLoadSheet": "Dozwolony jest tylko jeden arkusz o nazwie {sheet}.",
  "plates.diag.looseCorner": "Płyta z węzłami niepołączonymi z niczym innym (bez pręta, podpory ani innej płyty): w tym miejscu nie jest przekazywane żadne obciążenie",
};

export default messages;
