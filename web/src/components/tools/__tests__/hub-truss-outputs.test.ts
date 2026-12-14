import { expect, it } from 'vitest';
import { hubTranslations } from '../hub-i18n';

const trussOutputs: Record<string, string> = {
  en: 'axial member forces and nodal displacements of trusses',
  es: 'esfuerzos axiales en las barras y desplazamientos nodales de cerchas',
  pt: 'esforços axiais nas barras e deslocamentos nodais de treliças',
  de: 'Stabnormalkräfte und Knotenverschiebungen von Fachwerken',
  fr: 'efforts normaux dans les barres et déplacements nodaux de treillis',
  tr: 'kafes sistemler için çubuk eksenel kuvvetleri ve düğüm yer değiştirmeleri',
  hu: 'rácsok rúderői és csomóponti elmozdulásai',
  it: 'Per le travature reticolari si calcolano sforzi assiali e spostamenti nodali',
  zh: '桁架的杆件轴力与节点位移',
  nl: 'normaalkrachten in de staven en knoopverplaatsingen van vakwerken',
};

it.each(Object.keys(trussOutputs))('%s tools overview gives trusses their own outputs', (locale) => {
  expect(hubTranslations[locale]['tools.topic.beams.lead']).toContain(trussOutputs[locale]);
});
