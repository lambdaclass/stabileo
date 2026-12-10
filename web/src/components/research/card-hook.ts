import { publicI18n } from '../../lib/i18n/store.svelte';
import { ferrariCardCopy } from './ferrari2025/card';
import { archStrings } from './biggins2026/strings';
import { riserHook } from './gayNeto2014/card';
import { shapeCard } from './feher2026/card';
import { archCard } from './heyman1966/card';
import { snapCard } from './vella2024/card';
import { topoptStrings } from './andreassen2011/i18n';
import { fs } from './fairclough2026/i18n';
import { strings as newmarkStrings } from './newmark1959/i18n';
import { cqcStrings } from './cqc1981/strings';
import { chapelleCard } from './chapelle1998/card';
import { batheDvorkin1986Card } from './batheDvorkin1986/card';
import { bucalemCard } from './bucalem1993/card';
import { batheDvorkin1985Card } from './batheDvorkin1985/card';
import { batozCard } from './batoz1980/card';
import { courantCard } from './courant1943/card';
import { calladineCard } from './calladine1978/card';
import { maxwellCard } from './maxwell1864/card';
import { hrennikoffCard } from './hrennikoff1941/card';
import { turnerCard } from './turner1956/card';
import { timoshenkoCard } from './timoshenko1921/card';
import { ps } from './plastic-collapse/i18n';
import { navierStrings } from './navier1823/strings';
import { strings as leeStrings } from './lee1968/i18n';
import { archStrings as dadeppoStrings } from './dadeppo1975/i18n';
import { strings as mattiassonStrings } from './mattiasson1981/i18n';
import { card as macnealCard } from './macneal1985/card';
import { card as shellCard } from './shell1985/card';
import { articleStrings as riksStrings } from './riksCrisfield/article';
import { researchLocale, rs } from './i18n';
import { spectraCard } from './spectra/cards';
import type { Experiment } from './experiments';

const pick = <T>(dictionary: Record<string, T>, locale: string): T => dictionary[locale] ?? dictionary.en;

/** The lead a gallery card shows for an experiment, in the reader's current language. */
export function cardHook(e: Experiment): string {
  const locale = publicI18n.locale;
  const spectra = spectraCard(e.paperId, locale);
  if (spectra) return spectra.hook;
  const s = rs();
  switch (e.paperId) {
    case 'dadeppo-arch-1975': return dadeppoStrings(locale).hook;
    case 'lee-frame-1968': return pick(leeStrings, locale).lead;
    case 'navier-plate': return navierStrings(researchLocale()).lead;
    case 'horne-1979': return ps().lead;
    case 'cqc-1981': return cqcStrings().lead;
    case 'chapelle-1998': return pick(chapelleCard, locale).hook;
    case 'bathe-dvorkin-1986': return pick(batheDvorkin1986Card, locale).hook;
    case 'bucalem-1993': return pick(bucalemCard, locale).hook;
    case 'bathe-dvorkin-1985': return pick(batheDvorkin1985Card, locale).hook;
    case 'batoz-1980': return pick(batozCard, locale).hook;
    case 'courant-1943': return pick(courantCard, locale).hook;
    case 'calladine-1978': return pick(calladineCard, locale).hook;
    case 'maxwell-1864': return pick(maxwellCard, locale).hook;
    case 'hrennikoff-1941': return pick(hrennikoffCard, locale).hook;
    case 'turner-1956': return pick(turnerCard, locale).hook;
    case 'timoshenko-1921': return pick(timoshenkoCard, locale).hook;
    case 'newmark-1959': return newmarkStrings().lead;
    case 'fairclough-2026': return fs().lead;
    case 'zmyslony-2026': return archStrings().lead;
    case 'andreassen-2011': return topoptStrings(locale).hook;
    case 'pastrana-2026': return s.formLead;
    case 'grossman-2026': return s.springsHook;
    case 'shauer-2025': return s.shauerHook;
    case 'ferrari-2025': return ferrariCardCopy().lead;
    case 'mattiasson-elastica': return pick(mattiassonStrings, locale).hook;
    case 'macneal-harder-1985': return pick(macnealCard, locale).hook;
    case 'shell-obstacle-course': return pick(shellCard, locale).hook;
    case 'heyman-1966': return pick(archCard, locale).hook;
    case 'wang-2024': return pick(snapCard, locale).hook;
    case 'feher-sipos-varkonyi-2026': return pick(shapeCard, locale).hook;
    case 'gay-neto-2014': return pick(riserHook, locale);
    case 'riks-1979': return locale === 'en' ? e.hook : riksStrings(locale).lead;
    default: return e.hook;
  }
}
