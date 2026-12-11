import { card as shellCard } from './shell1985/card';
import { ferrariCardCopy } from './ferrari2025/card';
import { archStrings } from './biggins2026/strings';
import { riserTitle } from './gayNeto2014/card';
import { shapeCard } from './feher2026/card';
import { archCard } from './heyman1966/card';
import { snapCard } from './vella2024/card';
import { topoptStrings } from './andreassen2011/i18n';
import { fs } from './fairclough2026/i18n';
import { strings as newmarkStrings } from './newmark1959/i18n';
import { cqcStrings } from './cqc1981/strings';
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
import { strings as dadeppoStrings } from './dadeppo1975/i18n';
import { strings as mattiassonStrings } from './mattiasson1981/i18n';
import { card as macnealCard } from './macneal1985/card';
import { articleStrings as riksStrings } from './riksCrisfield/article';
import { researchLocale, rs } from './i18n';
import { spectraCard } from './spectra/cards';
import type { Experiment } from './experiments';

/** The title a gallery card shows for an experiment, in the reader's current language. */
export function cardTitle(e: Experiment): string {
  const locale = researchLocale();
  const s = rs();
  const spectra = spectraCard(e.paperId, locale);
  if (spectra) return spectra.title;
  switch (e.paperId) {
    case 'dadeppo-arch-1975': return (dadeppoStrings[locale as keyof typeof dadeppoStrings] ?? dadeppoStrings.en).title;
    case 'lee-frame-1968': return (leeStrings[locale as keyof typeof leeStrings] ?? leeStrings.en).title;
    case 'navier-plate': return navierStrings(locale).title;
    case 'horne-1979': return ps().title;
    case 'cqc-1981': return cqcStrings().title;
    case 'bathe-dvorkin-1985': return (batheDvorkin1985Card[locale as keyof typeof batheDvorkin1985Card] ?? batheDvorkin1985Card.en).title;
    case 'batoz-1980': return (batozCard[locale as keyof typeof batozCard] ?? batozCard.en).title;
    case 'courant-1943': return (courantCard[locale as keyof typeof courantCard] ?? courantCard.en).title;
    case 'calladine-1978': return (calladineCard[locale as keyof typeof calladineCard] ?? calladineCard.en).title;
    case 'maxwell-1864': return (maxwellCard[locale as keyof typeof maxwellCard] ?? maxwellCard.en).title;
    case 'hrennikoff-1941': return (hrennikoffCard[locale as keyof typeof hrennikoffCard] ?? hrennikoffCard.en).title;
    case 'turner-1956': return (turnerCard[locale as keyof typeof turnerCard] ?? turnerCard.en).title;
    case 'timoshenko-1921': return (timoshenkoCard[locale as keyof typeof timoshenkoCard] ?? timoshenkoCard.en).title;
    case 'newmark-1959': return newmarkStrings().title;
    case 'fairclough-2026': return fs().title;
    case 'zmyslony-2026': return archStrings().title;
    case 'gay-neto-2014': return riserTitle[locale as keyof typeof riserTitle] ?? riserTitle.en;
    case 'heyman-1966': return (archCard[locale as keyof typeof archCard] ?? archCard.en).title;
    case 'wang-2024': return (snapCard[locale as keyof typeof snapCard] ?? snapCard.en).title;
    case 'feher-sipos-varkonyi-2026': return (shapeCard[locale as keyof typeof shapeCard] ?? shapeCard.en).title;
    case 'andreassen-2011': return topoptStrings(locale).title;
    case 'pastrana-2026': return s.formTitle;
    case 'grossman-2026': return s.springsTitle;
    case 'mattiasson-elastica': return (mattiassonStrings[locale as keyof typeof mattiassonStrings] ?? mattiassonStrings.en).title;
    case 'macneal-harder-1985': return (macnealCard[locale as keyof typeof macnealCard] ?? macnealCard.en).title;
    case 'shell-obstacle-course': return (shellCard[locale as keyof typeof shellCard] ?? shellCard.en).title;
    case 'riks-1979': return riksStrings(locale).arcLengthSnapThroughRiksAndCrisfield;
    case 'ferrari-2025': return ferrariCardCopy().title;
    case 'shauer-2025': return s.shauerTitle;
    default: return e.name;
  }
}
