import { buildFeatures } from '../../../../config/public-features.mjs';
import { expect, it } from 'vitest';
import { RESEARCH_GALLERY, RESEARCH_PAPER_PATHS, researchLocales, supportsResearchRoute } from '../locales';
import { STRINGS } from '../i18n';
import { galleryStrings } from '../gallery-i18n';
import { stabileoResearchStrings } from '../stabileo-research-i18n';
import { text as andreassen } from '../andreassen2011/i18n';
import { translations as biggins } from '../biggins2026/strings';
import { translations as riser } from '../gayNeto2014/strings';
import { translations as shape } from '../feher2026/strings';
import { translations as heyman } from '../heyman1966/strings';
import { translations as snap } from '../vella2024/strings';
import { translations as cqc } from '../cqc1981/strings';
import { translations as menunDerKiureghian2000b } from '../menunDerKiureghian2000b/strings';
import { translations as strogatz2005 } from '../strogatz2005/strings';
import { translations as gilbert2003 } from '../gilbert2003/strings';
import { translations as michell1904 } from '../michell1904/strings';
import { translations as schek1974 } from '../schek1974/strings';
import { translations as zheng2014 } from '../zheng2014/strings';
import { translations as kane2014 } from '../kane2014/strings';
import { translations as zienkiewiczZhu1987 } from '../zienkiewiczZhu1987/strings';
import { translations as bathe2000 } from '../bathe2000/strings';
import { translations as chapelle1998 } from '../chapelle1998/strings';
import { translations as batheDvorkin1986 } from '../batheDvorkin1986/strings';
import { translations as bucalem1993 } from '../bucalem1993/strings';
import { translations as batheDvorkin1985 } from '../batheDvorkin1985/strings';
import { translations as batoz1980 } from '../batoz1980/strings';
import { translations as courant1943 } from '../courant1943/strings';
import { translations as calladine1978 } from '../calladine1978/strings';
import { translations as maxwell1864 } from '../maxwell1864/strings';
import { translations as hrennikoff1941 } from '../hrennikoff1941/strings';
import { translations as turner1956 } from '../turner1956/strings';
import { translations as timoshenko } from '../timoshenko1921/strings';
import { translations as marshall } from '../marshall1982/strings';
import { translations as burland } from '../burland2003/strings';
import { translations as park } from '../park2019/strings';
import { translations as jakobsen } from '../jakobsen1994/strings';
import { translations as billah } from '../billah1991/strings';
import { translations as seed } from '../seed1988/strings';
import { translations as cross } from '../cross1932/strings';
import { translations as mander } from '../mander1988/strings';
import { translations as ormondroyd } from '../ormondroyd1928/strings';
import { translations as irvine } from '../irvine1974/strings';
import { translations as fajfar } from '../fajfar2000/strings';
import { translations as westergaard } from '../westergaard1933/strings';
import { translations as bazantZhou } from '../bazantZhou2002/strings';
import { translations as dk1981 } from '../derKiureghian1981/strings';
import { translations as smebyDerKiureghian1985Strings } from '../smebyDerKiureghian1985/strings';
import { translations as wangDerKiureghian2014Strings } from '../wangDerKiureghian2014/strings';
import { translations as igusaDerKiureghian1985Strings } from '../igusaDerKiureghian1985/strings';
import { translations as pozziDerKiureghian2015Strings } from '../pozziDerKiureghian2015/strings';
import { translations as menunDerKiureghianStrings } from '../menunDerKiureghian/strings';
import { translations as msrs1992 } from '../derKiureghianNeuenhofer1992/strings';
import { translations as ferrari } from '../ferrari2025/strings';
import { strings as dadeppo } from '../dadeppo1975/i18n';
import { translations as fairclough } from '../fairclough2026/translations';
import { springTranslations } from '../grossman2026/translations';
import { strings as lee } from '../lee1968/i18n';
import { strings as macneal } from '../macneal1985/i18n';
import { strings as mattiasson } from '../mattiasson1981/i18n';
import { strings as navier } from '../navier1823/strings';
import { translations as newmark } from '../newmark1959/i18n';
import { strings as plastic } from '../plastic-collapse/i18n';
import { translations as riks } from '../riksCrisfield/article';
import { shauerLocales } from '../shauer2025/locales';
import { pastranaLocales } from '../pastrana2026/locales';
import { translations as adielsWilliams } from '../adielsWilliams2025/i18n';
import { strings as shell } from '../shell1985/i18n';
import { translations as shellArticle } from '../shell1985/article';
import { STABILEO_PAPER_CONTENT } from '../stabileo-papers/papers';
import { paperUi } from '../stabileo-papers/ui';
import { stabileoPaperPathOf } from '../../../lib/research/stabileo-paper-pages';
import { firstYieldStrings } from '../stabileo-papers/first-yield-explorer';
import { legendreStrings } from '../stabileo-papers/legendre-explorer';
import { rockingStrings } from '../stabileo-papers/rocking-phase-explorer';
import { frictionStrings } from '../stabileo-papers/friction-pendulum-explorer';
import { pierStrings } from '../stabileo-papers/stone-pier-explorer';
import { davisStrings } from '../stabileo-papers/davis-soil-explorer';
import { noPreviewStrings } from '../stabileo-papers/no-preview-explorer';
import { separationStrings } from '../stabileo-papers/seismic-separation-explorer';
import { poundingStrings } from '../stabileo-papers/pounding-explorer';
import { POWER_LAW_COPY } from '../stabileo-papers/power-law-damping-explorer';
import { PRAGER_COPY } from '../stabileo-papers/prager-synge-explorer';
import { trussCopy } from '../stabileo-papers/truss-buckling-explorer';
import { rareGapCopy } from '../stabileo-papers/rare-gap-buckling-explorer';
import { sensorsCopy } from '../stabileo-papers/spectral-sensors-explorer';

const ALL = ['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'it', 'zh', 'nl', 'ru', 'id', 'ja', 'vi', 'ko', 'pl'];
const defined = (...dictionaries: object[]) => {
  const { research } = buildFeatures();
  return ALL.filter(locale => (locale !== 'hu' || research) && dictionaries.every(dict => locale in dict));
};
const either = (base: object, extra: object) => {
  if (ALL.some((l) => l in base && l in extra)) throw new Error('a page dictionary and its extra languages overlap');
  return { ...base, ...extra };
};

const EXPLORER_STRINGS: Record<string, object> = {
  'carrone-2026-first-yield-collapse': firstYieldStrings,
  'carrone-2026-legendre-shear-envelopes': legendreStrings,
  'carrone-2026-rocking-overturning': rockingStrings,
  'carrone-2026-friction-pendulum': frictionStrings,
  'carrone-2026-frictional-limit-analysis': pierStrings,
  'carrone-2026-geomechanics-limit-analysis': davisStrings,
  'carrone-2026-no-preview-isolation': noPreviewStrings,
  'carrone-2026-seismic-separation': separationStrings,
  'carrone-2026-inelastic-pounding': poundingStrings,
  'carrone-2026-worst-case-seismic-energy': POWER_LAW_COPY,
  'carrone-2026-prager-synge-3d': PRAGER_COPY,
  'carrone-2026-certified-truss-optimization': trussCopy,
  'carrone-2026-rare-gap-buckling': rareGapCopy,
  'carrone-2026-spectral-load-capacity': sensorsCopy,
};

/** Every dictionary a page renders its own copy from: the page is written only in the languages all of them define. */
const DICTIONARIES: Record<string, object[]> = {
  [RESEARCH_GALLERY]: [galleryStrings, STRINGS, stabileoResearchStrings],
  '/research/optimization/andreassen-2011': [andreassen],
  '/research/mechanics/biggins-2026': [biggins],
  '/research/mechanics/gay-neto-2014': [riser],
  '/research/stability/feher-sipos-varkonyi-2026': [shape],
  '/research/mechanics/heyman-1966': [heyman],
  '/research/mechanics/vella-2024': [snap],
  '/research/benchmarks/cqc-1981': [cqc],
  '/research/benchmarks/menun-der-kiureghian-2000b': [menunDerKiureghian2000b],
  '/research/benchmarks/strogatz-2005': [strogatz2005],
  '/research/benchmarks/gilbert-2003': [gilbert2003],
  '/research/benchmarks/michell-1904': [michell1904],
  '/research/benchmarks/schek-1974': [schek1974],
  '/research/benchmarks/zheng-2014': [zheng2014],
  '/research/benchmarks/kane-2014': [kane2014],
  '/research/benchmarks/zienkiewicz-zhu-1987': [zienkiewiczZhu1987],
  '/research/benchmarks/bathe-2000': [bathe2000],
  '/research/benchmarks/chapelle-1998': [chapelle1998],
  '/research/benchmarks/bathe-dvorkin-1986': [batheDvorkin1986],
  '/research/benchmarks/bucalem-1993': [bucalem1993],
  '/research/benchmarks/bathe-dvorkin-1985': [batheDvorkin1985],
  '/research/benchmarks/batoz-1980': [batoz1980],
  '/research/benchmarks/courant-1943': [courant1943],
  '/research/benchmarks/calladine-1978': [calladine1978],
  '/research/benchmarks/maxwell-1864': [maxwell1864],
  '/research/benchmarks/hrennikoff-1941': [hrennikoff1941],
  '/research/benchmarks/turner-1956': [turner1956],
  '/research/benchmarks/timoshenko-1921': [timoshenko],
  '/research/case-studies/marshall-1982': [marshall],
  '/research/case-studies/burland-2003': [burland],
  '/research/case-studies/park-2019': [park],
  '/research/case-studies/jakobsen-1994': [jakobsen],
  '/research/case-studies/billah-1991': [billah],
  '/research/case-studies/seed-1988': [seed],
  '/research/benchmarks/cross-1932': [cross],
  '/research/benchmarks/mander-1988': [mander],
  '/research/benchmarks/ormondroyd-1928': [ormondroyd],
  '/research/benchmarks/irvine-1974': [irvine],
  '/research/benchmarks/fajfar-2000': [fajfar],
  '/research/benchmarks/westergaard-1933': [westergaard],
  '/research/case-studies/bazant-zhou-2002': [bazantZhou],
  '/research/benchmarks/der-kiureghian-1981': [dk1981],
  '/research/benchmarks/smeby-der-kiureghian-1985': [smebyDerKiureghian1985Strings],
  '/research/benchmarks/wang-der-kiureghian-2014': [wangDerKiureghian2014Strings],
  '/research/benchmarks/igusa-der-kiureghian-1985': [igusaDerKiureghian1985Strings],
  '/research/benchmarks/pozzi-der-kiureghian-2015': [pozziDerKiureghian2015Strings],
  '/research/benchmarks/menun-der-kiureghian-2000': [menunDerKiureghianStrings],
  '/research/benchmarks/menun-der-kiureghian-1998': [menunDerKiureghianStrings],
  '/research/benchmarks/der-kiureghian-neuenhofer-1992': [msrs1992],
  '/research/benchmarks/dadeppo-arch-1975': [dadeppo],
  '/research/optimisation/fairclough-2026': [fairclough],
  '/research/stability/ferrari-sigmund-2025': [ferrari],
  '/research/metamaterials/grossman-2026': [either(STRINGS, springTranslations)],
  '/research/benchmarks/lee-frame-1968': [lee],
  '/research/benchmarks/macneal-harder-1985': [macneal],
  '/research/benchmarks/mattiasson-elastica': [mattiasson],
  '/research/benchmarks/navier-plate': [navier],
  '/research/benchmarks/newmark-1959': [newmark],
  '/research/form-finding/pastrana-2026': [either(STRINGS, pastranaLocales)],
  '/research/form-finding/adiels-williams-2025': [adielsWilliams],
  '/research/benchmarks/plastic-collapse': [plastic],
  '/research/benchmarks/riks-crisfield': [riks],
  '/research/fracture/shauer-2025': [either(STRINGS, shauerLocales)],
  '/research/benchmarks/shell-obstacle-course': [shell, shellArticle],
  ...Object.fromEntries(STABILEO_PAPER_CONTENT.map((p) => [stabileoPaperPathOf(p.paperId)!, [paperUi, p.copy, stabileoResearchStrings, ...(EXPLORER_STRINGS[p.paperId] ? [EXPLORER_STRINGS[p.paperId]] : [])]])),
};

it('covers the gallery and every paper page', () => {
  expect(Object.keys(DICTIONARIES).sort()).toEqual([RESEARCH_GALLERY, ...RESEARCH_PAPER_PATHS].sort());
});

it.each(Object.entries(DICTIONARIES))('publishes %s exactly in the languages its own dictionaries define', (path, dictionaries) => {
  expect([...researchLocales(path)]).toEqual(defined(...dictionaries));
});

it('publishes a page without German copy without /de/, and one with it under /de/', () => {
  expect(supportsResearchRoute('/research', 'de')).toBe(false);
  expect(supportsResearchRoute('/research/benchmarks/navier-plate', 'de')).toBe(true);
  expect(supportsResearchRoute('/research/benchmarks/navier-plate/', 'de')).toBe(true);
  expect(researchLocales('/research/unknown-paper')).toEqual(['en']);
  for (const locale of ALL) expect(supportsResearchRoute('/tools', locale)).toBe(true);
});

it('published descriptions identify the statistic, load and model scope', () => {
  const terms = {
    en: ['median', 'checks', 'normalized', 'straight cantilever'],
    es: ['medianas', 'comprobaciones', 'normalizado', 'viga recta'],
    pt: ['medianas', 'verificações', 'normalizado', 'viga reta'],
    de: ['medianen', 'prüfungen', 'normierte', 'kragträger'],
    fr: ['médianes', 'vérification', 'normalisé', 'console droite'],
    tr: ['medyan', 'kontrolü', 'normalize', 'ankastre kiriş'],
    hu: ['mediánja', 'ellenőrzése', 'normált', 'egyenes konzol'],
    zh: ['中位数', '检验', '归一化', '直悬臂梁'],
  };
  for (const locale of Object.keys(terms) as (keyof typeof terms)[]) {
    const [median, heading, normalized, cantilever] = terms[locale];
    expect(shape[locale].tableIntro.toLowerCase()).toContain(median);
    expect(shape[locale].why.items[0].title.toLowerCase()).toContain(heading);
    expect(fairclough[locale].unitWeight.toLowerCase()).toContain(normalized);
    expect(macneal[locale].validationDescription.toLowerCase()).toContain(cantilever);
    expect(lee[locale].description).toContain('{n}');
  }
  expect(shape.de.half).toContain('erste Hälfte der Bogenlänge');
});
