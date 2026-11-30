import { describe, expect, it } from 'vitest';
import { allDictFor } from '../locales/all';

const LOCALES = ['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'zh', 'it'] as const;

const SPRING: Record<(typeof LOCALES)[number], RegExp> = {
  en: /spring/i, es: /resorte/i, pt: /mola/i, de: /Feder/i, fr: /ressort/i, tr: /yay/i, hu: /rugó/i, zh: /弹簧/, it: /molla/i,
};

describe.each(LOCALES)('%s engineering copy (#2595)', (locale) => {
  const dict = allDictFor(locale);

  it('plastic note does not claim axial yielding at Np', () => {
    expect(dict['plastic.note']).not.toMatch(/Np = fy·A/);
    expect(dict['plastic.note']).toMatch(/λ/);
  });

  it('force-method hinge note says all k hinged ends release only k − 1', () => {
    expect(dict['fm.mx.hinges']).toMatch(/k − 1/);
  });

  it('k − 1 hinge releases holds only where no support or spring holds the joint rotation', () => {
    expect(dict['fm.mx.hinges']).toMatch(SPRING[locale]);
    expect(dict['fm.mx.hinges']).toMatch(/k − 1[^]*\bk\b/);
  });

  it('displacement-method axial force subtracts the free thermal strain', () => {
    expect(dict['course.kinematics.dm.introStates']).toContain('N = EA·(ΔL/L − αΔT)');
    expect(dict['course.kinematics.dm.introStates']).not.toMatch(/\(EA\/L\)·ΔL|\s$/);
  });

  it.each(['course.statics.vw.why.disp', 'course.statics.vw.why.rot', 'course.statics.vw.extrasWhy', 'course.statics.vw.settleLead'])('%s gives the prescribed-displacement term the −r·c sign of the worksheet equation', (key) => {
    expect(dict[key]).toContain('−r·c');
  });

  it('small-displacement warning names the chord rotation |Δu|/L', () => {
    expect(dict['knownIssue.LIN-SMALL-DISPLACEMENT']).toContain('|Δu|/L');
    expect(dict['knownIssue.LIN-SMALL-DISPLACEMENT']).toMatch(/0[.,]1 rad/);
  });
});

it('underlay opacity is not labelled as strength', () => {
  expect(allDictFor('en')['underlay.opacity']).toBe('Opacity');
  expect(allDictFor('it')['underlay.opacity']).toBe('Opacità');
  expect(allDictFor('hu')['underlay.opacity']).not.toBe('Erősség');
  expect(allDictFor('zh')['underlay.opacity']).not.toBe('强度');
});

const AXIAL: Record<(typeof LOCALES)[number], RegExp> = {
  en: /axial/i, es: /axil/i, pt: /axia/i, de: /Längs|Dehn/i, fr: /axial/i, tr: /eksenel/i, hu: /normál|nyúl/i, zh: /轴向/, it: /assial/i,
};
const TORSION: Record<(typeof LOCALES)[number], RegExp> = {
  en: /torsion/i, es: /torsi/i, pt: /tor[çc]/i, de: /Torsion|Verdrill/i, fr: /torsion/i, tr: /burul/i, hu: /csavar/i, zh: /扭转/, it: /torsion/i,
};

describe.each(LOCALES)('%s rigid-member and shear copy (#2595)', (locale) => {
  const dict = allDictFor(locale);

  it('axially rigid members keep their length apart from the imposed thermal elongation', () => {
    for (const key of ['dm.introRigid', 'gic.switchToRigid', 'gic.transCountRigid', 'dsm.rigid.help']) {
      expect(dict[`course.kinematics.${key}`], key).toMatch(/αΔTL|α·ΔT·L/);
    }
  });

  it('rigid members have zero mechanical elongation, not zero elongation', () => {
    for (const key of ['gic.transRigid', 'dsm.rigid.reduce', 'dsm.rigid.axial']) {
      expect(dict[`course.kinematics.${key}`], key).toMatch(/αΔTL|α·ΔT·L/);
    }
  });

  it('turning shear deformation off keeps axial and torsional deformation', () => {
    expect(dict['spec.analysis.shearHint']).toMatch(AXIAL[locale]);
    expect(dict['spec.analysis.shearHint']).toMatch(TORSION[locale]);
  });
});

const STATIONARY: Record<(typeof LOCALES)[number], RegExp> = {
  en: /stationary/i, es: /estacionari/i, pt: /estacionári/i, de: /stationär/i, fr: /stationnaire/i, tr: /durağan/i, hu: /stacionárius/i, zh: /驻点/, it: /stazionari/i,
};

describe.each(LOCALES)('%s method-of-sections table (#2595)', (locale) => {
  const dict = allDictFor(locale);

  it('interior points where V = 0 are called stationary points, not maxima or minima', () => {
    for (const key of ['steps.cuts.tab.title', 'steps.cuts.tab.caption', 'steps.m.cuts.help']) {
      expect(dict[key], key).toMatch(STATIONARY[locale]);
    }
  });
});

it.each(LOCALES)('%s publishes no stale 2D-only force-method or 3D-truss claim', (locale) => {
  const dict = allDictFor(locale);
  expect(dict['fm.err.only2d']).toBeUndefined();
  expect(dict['tour.examplesDesc3D']).toBeUndefined();
});

it.each(LOCALES)('%s drift title cites the INPRES-CIRSOC 103 clause the drift report uses', (locale) => {
  const dict = allDictFor(locale);
  const clause = /INPRES-CIRSOC 103 §6\.4/;
  expect(dict['report.driftTitle']).toMatch(clause);
  expect(dict['pro.driftTitle']).toMatch(clause);
});

describe.each(LOCALES)('%s influence-line loading help (#2595)', (locale) => {
  const dict = allDictFor(locale);

  it('an optional point load adds max(0, Pηmax) or min(0, Pηmin), not always P at the extreme ordinate', () => {
    for (const key of ['course.influence.load.help', 'course.influence.load.PTip']) {
      expect(dict[key], key).toContain('max(0, Pηmax)');
      expect(dict[key], key).toContain('min(0, Pηmin)');
    }
  });
});

const DEAD_LOAD_ON_LOAD_PATH: Record<string, string> = {
  en: 'covers all members on the load path',
  es: 'va en todas las barras del recorrido',
  pt: 'vai em todas as barras do percurso',
  de: 'wirkt auf allen Stäben des Lastwegs',
  fr: 'couvre toutes les barres du trajet',
  tr: 'yük yolundaki tüm çubuklara',
  hu: 'a teherút összes rúdját fedi',
  zh: '布置在所有允许加载的杆件上',
  it: 'copre tutte le aste del percorso di carico',
};

function expectDeadLoadOnLoadPath(locale: string) {
  const dict = allDictFor(locale);
  const phrase = DEAD_LOAD_ON_LOAD_PATH[locale];
  expect(dict['course.influence.doc.use.worst.zones']).toContain(phrase);
  expect(dict['course.influence.load.help']).toContain(phrase);
}

it.fails.each(Object.keys(DEAD_LOAD_ON_LOAD_PATH).filter(locale => locale !== 'it'))('known wrong result: #2595 — the %s loading help puts g where the influence-line document does, on the load path', expectDeadLoadOnLoadPath);

it('the Italian loading help puts g on the load path, as its influence-line document does', () => expectDeadLoadOnLoadPath('it'));
