import { publicLocaleEnabled, publicFeatures, researchBuilt, type PublicFeatures } from '../features';
import { BASE_LOCALES } from '../blog/base-locales';

export { RESEARCH_GALLERY, isResearchRoute } from './research-path';

const ALL = ['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'it', 'zh', 'nl', 'ru', 'id', 'ja', 'vi', 'ko', 'pl'] as const;
const BASE = ['en', 'es', 'pt', 'hu', 'it', 'zh', 'nl', 'ru', 'id', 'ja', 'vi', 'ko', 'pl'] as const;

/** The languages main wrote the response-spectrum pages of #2697 in. The languages offered after them show their
 * gallery card and summary, and link to the page in English until it is translated. */
const SPECTRA = ['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'it', 'zh', 'nl', 'ru'] as const;

/** The languages each research page is written in; `research-locales.test.ts` holds this to every page's own dictionaries. */
const PUBLISHED: Record<string, readonly string[]> = {
  '/research': BASE,
  '/research/optimization/andreassen-2011': ALL,
  '/research/mechanics/biggins-2026': ALL,
  '/research/mechanics/gay-neto-2014': ALL,
  '/research/benchmarks/cqc-1981': ALL,
  '/research/benchmarks/menun-der-kiureghian-2000b': ALL,
  '/research/benchmarks/strogatz-2005': ALL,
  '/research/benchmarks/gilbert-2003': ALL,
  '/research/benchmarks/michell-1904': ALL,
  '/research/benchmarks/schek-1974': ALL,
  '/research/benchmarks/zheng-2014': ALL,
  '/research/benchmarks/kane-2014': ALL,
  '/research/benchmarks/zienkiewicz-zhu-1987': ALL,
  '/research/benchmarks/bathe-2000': ALL,
  '/research/benchmarks/chapelle-1998': ALL,
  '/research/benchmarks/bathe-dvorkin-1986': ALL,
  '/research/benchmarks/bucalem-1993': ALL,
  '/research/benchmarks/bathe-dvorkin-1985': ALL,
  '/research/benchmarks/batoz-1980': ALL,
  '/research/benchmarks/courant-1943': ALL,
  '/research/benchmarks/calladine-1978': ALL,
  '/research/benchmarks/maxwell-1864': ALL,
  '/research/benchmarks/hrennikoff-1941': ALL,
  '/research/benchmarks/turner-1956': ALL,
  '/research/benchmarks/timoshenko-1921': ALL,
  '/research/case-studies/marshall-1982': ALL,
  '/research/case-studies/burland-2003': ALL,
  '/research/case-studies/park-2019': ALL,
  '/research/case-studies/jakobsen-1994': ALL,
  '/research/case-studies/billah-1991': ALL,
  '/research/case-studies/seed-1988': ALL,
  '/research/benchmarks/cross-1932': ALL,
  '/research/benchmarks/mander-1988': ALL,
  '/research/benchmarks/ormondroyd-1928': ALL,
  '/research/benchmarks/irvine-1974': ALL,
  '/research/benchmarks/fajfar-2000': ALL,
  '/research/benchmarks/westergaard-1933': ALL,
  '/research/case-studies/bazant-zhou-2002': ALL,
  '/research/benchmarks/dadeppo-arch-1975': ALL,
  '/research/benchmarks/der-kiureghian-1981': SPECTRA,
  '/research/benchmarks/smeby-der-kiureghian-1985': SPECTRA,
  '/research/benchmarks/wang-der-kiureghian-2014': SPECTRA,
  '/research/benchmarks/igusa-der-kiureghian-1985': SPECTRA,
  '/research/benchmarks/pozzi-der-kiureghian-2015': SPECTRA,
  '/research/benchmarks/menun-der-kiureghian-2000': SPECTRA,
  '/research/benchmarks/menun-der-kiureghian-1998': SPECTRA,
  '/research/benchmarks/der-kiureghian-neuenhofer-1992': SPECTRA,
  '/research/optimisation/fairclough-2026': ALL,
  '/research/stability/feher-sipos-varkonyi-2026': ALL,
  '/research/mechanics/heyman-1966': ALL,
  '/research/mechanics/vella-2024': ALL,
  '/research/stability/ferrari-sigmund-2025': ALL,
  '/research/metamaterials/grossman-2026': ALL,
  '/research/benchmarks/lee-frame-1968': ALL,
  '/research/benchmarks/macneal-harder-1985': ALL,
  '/research/benchmarks/mattiasson-elastica': ALL,
  '/research/benchmarks/navier-plate': ALL,
  '/research/benchmarks/newmark-1959': ALL,
  '/research/form-finding/pastrana-2026': ALL,
  '/research/form-finding/adiels-williams-2025': ALL,
  '/research/benchmarks/plastic-collapse': ALL,
  '/research/benchmarks/riks-crisfield': ALL,
  '/research/fracture/shauer-2025': ALL,
  '/research/benchmarks/shell-obstacle-course': ALL,
  '/autoresearch': BASE_LOCALES,
};

/** The languages a research route is published in: the sitemap, the prerender and the hreflang set all read this. */
export function researchLocales(path: string, flags?: PublicFeatures): readonly string[] {
  const route = path.replace(/\/+$/, '') || '/';
  const locales = PUBLISHED[route] ?? (route.startsWith('/research/papers/') ? BASE_LOCALES : ['en']);
  return !researchBuilt()
    ? locales.filter(locale => locale !== 'hu')
    : locales.filter(locale => publicLocaleEnabled(route, locale, flags ?? publicFeatures()));
}
