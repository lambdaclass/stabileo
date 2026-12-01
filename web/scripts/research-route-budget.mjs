import { existsSync, readFileSync } from 'node:fs';
import { measuredLocales } from './route-locale-bytes.mjs';

export const RESEARCH_ISOLATION_BYTES = 128;

export function routeGrowth(baseline, measured) {
  if (JSON.stringify(Object.keys(baseline).sort()) !== JSON.stringify(Object.keys(measured).sort())) throw new Error('route baseline coverage differs');
  return Object.entries(measured).map(([route, bytes]) => {
    if (!Number.isFinite(baseline[route]) || !Number.isFinite(bytes)) throw new Error(`${route} has no finite measurement`);
    return { route, before: baseline[route], after: bytes, growth: bytes - baseline[route] };
  });
}

export function routeAllowances(text, exists) {
  const { routes } = JSON.parse(text);
  return Object.fromEntries(Object.entries(routes).map(([route, entry]) => {
    const list = Array.isArray(entry) ? entry : [entry];
    for (const a of list) {
      if ((a?.locale !== undefined && !measuredLocales.includes(a.locale)) || !Number.isInteger(a?.bytes) || a.bytes <= 0 || typeof a.reason !== 'string' || !a.reason.trim() || typeof a.module !== 'string' || !exists(a.module)) {
        throw new Error(`invalid route allowance for ${route}: bytes, reason and an existing module are required`);
      }
    }
    if (!list.length) throw new Error(`invalid route allowance for ${route}: bytes, reason and an existing module are required`);
    const localeLimits = Object.fromEntries(measuredLocales.map(locale => [
      locale, list.filter(a => a.locale === locale).reduce((total, a) => total + a.bytes, 0),
    ]));
    return [route, { ...(list.some(a => a.locale) ? { localeLimits } : {}), bytes: list.reduce((n, a) => n + a.bytes, 0), reason: list.map((a) => a.reason).join(' + '), modules: list.map((a) => a.module) }];
  }));
}

let shipped;
function shippedAllowances() {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
  if (!shipped) {
    const data = read('./research-route-allowances.json');
    shipped = routeAllowances(data, module => existsSync(new URL('../' + module, import.meta.url)));
    const { routes, bytes, measurement } = JSON.parse(data).landingPublicDictionaries;
    if (!measurement.trim() || !measuredLocales.every(locale => Number.isSafeInteger(bytes[locale]) && bytes[locale] > 0)) {
      throw new Error('Invalid landing dictionary measurement');
    }
    for (const route of routes) shipped[route].publicDictionaryLimits = bytes;
    for (const allowance of Object.values(shipped)) allowance.introduction = Boolean(allowance.localeLimits);
  }
  return shipped;
}

function checkLocaleGrowth(route, locale, limit, before, after, allowance) {
  const count = (value) => {
    if (!Number.isSafeInteger(value) || value < 0) throw new Error(`Invalid ${route} ${locale} resource measurement`);
    return value;
  };
  const dictionaryLimit = allowance.publicDictionaryLimits?.[locale];
  function outsideDictionary(parts) {
    const total = count(parts?.[locale]);
    if (dictionaryLimit === undefined) return total;
    const dictionary = count(parts.alternatives?.[locale]?.localized[locale] ?? 0);
    if (dictionary > total) throw new Error(`Invalid ${route} ${locale} dictionary measurement`);
    return total - dictionary;
  }
  const offeredBefore = () => before.publicPayload?.[locale] > 0 || Object.hasOwn(before.alternatives ?? {}, locale)
    || (before.additiveLocales ?? []).includes(locale);
  if (dictionaryLimit !== undefined && offeredBefore()) {
    const growth = count(after.publicPayload[locale]) - count(before.publicPayload[locale]);
    if (growth > RESEARCH_ISOLATION_BYTES) throw new Error(`${route} ${locale} dictionary growth ${growth} exceeds the existing footprint`);
  }
  const current = outsideDictionary(after);
  const growth = current - outsideDictionary(before);
  if (allowance.introduction && (before[locale] > 0 || before.alternatives?.[locale]) && growth > RESEARCH_ISOLATION_BYTES) {
    throw new Error(`${route} ${locale} resource growth ${growth} exceeds the existing footprint (research isolation)`);
  }
  if (allowance.introduction && current > limit) {
    throw new Error(`${route} ${locale} resource size ${current} exceeds ${limit} bytes`);
  }
  if (growth > limit) throw new Error(`${route} ${locale} resource growth ${growth} exceeds ${limit} bytes`);
}

function publicDictionaryCredit(route, parts, limits, enforceCap = true) {
  if (!limits) return 0;
  if (!parts?.alternatives) throw new Error(`Missing ${route} public dictionary measurements`);
  for (const [locale, cap] of Object.entries(limits)) {
    const size = parts.publicPayload?.[locale];
    if (!Number.isSafeInteger(size) || size < 0) throw new Error(`Invalid ${route} ${locale} public dictionary measurement`);
    if (enforceCap && size > cap) throw new Error(`${route} ${locale} public dictionary size ${size} exceeds ${cap} bytes`);
  }
  let largest = 0, largestWithoutCopy = 0;
  for (const [locale, chunk] of Object.entries(parts.alternatives)) {
    const copy = Object.hasOwn(limits, locale) ? chunk.localized?.[locale] : 0;
    if (![copy, chunk.bytes].every(n => Number.isSafeInteger(n) && n >= 0) || copy > chunk.bytes) {
      throw new Error(`Invalid ${route} ${locale} dictionary measurement`);
    }
    if (enforceCap && copy > limits[locale]) throw new Error(`${route} ${locale} public dictionary size ${copy} exceeds ${limits[locale]} bytes`);
    largest = Math.max(largest, chunk.bytes);
    largestWithoutCopy = Math.max(largestWithoutCopy, chunk.bytes - copy);
  }
  return largest - largestWithoutCopy;
}

export function checkResearchIsolation(rows, allowances = {}, beforeLocales, afterLocales) {
  const limit = (route) => RESEARCH_ISOLATION_BYTES + (allowances[route]?.bytes ?? 0);
  const grown = rows.filter(r => {
    const caps = allowances[r.route]?.publicDictionaryLimits;
    const credit = publicDictionaryCredit(r.route, afterLocales?.[r.route], caps)
      - publicDictionaryCredit(r.route, beforeLocales?.[r.route], caps, false);
    return r.growth - credit > limit(r.route);
  });
  if (grown.length) {
    throw new Error(grown.map((r) => `${r.route} grew: ${r.before} -> ${r.after} bytes (${limit(r.route)} byte tolerance${allowances[r.route] ? `, with ${allowances[r.route].bytes} allowed for ${allowances[r.route].reason}` : ''}, research isolation: the change touches research code shipped to the browser)`).join('\n'));
  }
  for (const row of rows) {
    const allowance = allowances[row.route];
    if (!allowance?.localeLimits) continue;
    const before = beforeLocales?.[row.route];
    const after = afterLocales?.[row.route];
    const limits = Object.entries(allowance.localeLimits);
    for (const [locale, limit] of limits) {
      checkLocaleGrowth(row.route, locale, limit, before, after, allowance);
    }
    const shared = (total, parts) => parts.shared ?? total - limits.reduce((sum, [locale]) => sum + parts[locale], 0);
    const sharedBefore = shared(row.before, before);
    const sharedAfter = shared(row.after, after);
    const sharedLimit = allowance.bytes - limits.reduce((sum, [, limit]) => sum + limit, 0);
    if (![sharedBefore, sharedAfter].every(Number.isSafeInteger) || sharedBefore > row.before || sharedAfter > row.after) throw new Error(`Invalid shared measurement for ${row.route}`);
    if (sharedBefore < 0 || sharedAfter < 0) throw new Error(`Locale data exceeds total bytes for ${row.route}`);
    if (after.alternatives || before.alternatives) {
      if (!after.alternatives || !before.alternatives) throw new Error('Missing public dictionary measurements');
      const sharedIn = chunk => chunk.bytes - measuredLocales.reduce((sum, locale) => sum + chunk.localized[locale], 0);
      const commonGrowth = (sharedAfter - after.sharedAlternative) - (sharedBefore - before.sharedAlternative);
      for (const [locale, chunk] of Object.entries(after.alternatives)) {
        const previous = before.alternatives[locale];
        const growth = commonGrowth + sharedIn(chunk) - (previous ? sharedIn(previous) : 0);
        if (growth > sharedLimit + RESEARCH_ISOLATION_BYTES) {
          throw new Error(row.route + ' ' + locale + ' shared bytes grew by ' + growth + ' (research isolation)');
        }
      }
    }
    if (sharedAfter - sharedBefore > sharedLimit + RESEARCH_ISOLATION_BYTES) {
      throw new Error(`${row.route} shared bytes grew: ${sharedBefore} -> ${sharedAfter} (research isolation limit ${sharedLimit + RESEARCH_ISOLATION_BYTES})`);
    }
  }
}

export function reviewRouteGrowth(baseline, measured, isolation = process.env.RESEARCH_ISOLATION, allowances = shippedAllowances(), beforeLocales, afterLocales) {
  const rows = routeGrowth(baseline, measured);
  if (isolation !== 'false') checkResearchIsolation(rows, allowances, beforeLocales, afterLocales);
  return rows;
}

export function reviewPartitionedBaseline(previous, measured, localized, isolation, allowances) {
  if (previous.version !== 3) throw new Error('Measure the base revision with this meter and --update');
  for (const route of Object.keys(previous.routes)) {
    for (const parts of [previous.localized?.[route], localized?.[route]]) {
      if (!parts?.alternatives || !parts.publicPayload || !Number.isSafeInteger(parts.sharedAlternative) || !Number.isSafeInteger(parts.shared)) {
        throw new Error('Invalid ' + route + ' resource measurement');
      }
      for (const [locale, chunk] of Object.entries(parts.alternatives)) {
        const counts = measuredLocales.map(locale => chunk.localized?.[locale]);
        if (![chunk.bytes, ...counts].every(n => Number.isSafeInteger(n) && n >= 0) || counts.reduce((a, b) => a + b, 0) > chunk.bytes) {
          throw new Error(`Invalid ${route} ${locale} dictionary measurement`);
        }
      }
    }
  }
  for (const route of Object.keys(previous.routes)) {
    const before = previous.localized[route], after = localized[route];
    const offered = new Set([...Object.keys(after.alternatives), ...(after.additiveLocales ?? [])]);
    for (const locale of [...Object.keys(before.alternatives), ...(before.additiveLocales ?? [])]) {
      if (!offered.has(locale)) throw new Error('missing public locale measurement for ' + locale);
    }
  }
  return reviewRouteGrowth(previous.routes, measured, isolation, allowances, previous.localized, localized);
}

export function reviewRouteBaseline(previous, measured, localized, isolation = process.env.RESEARCH_ISOLATION, allowances = shippedAllowances()) {
  if (previous.version !== undefined) return reviewPartitionedBaseline(previous, measured, localized, isolation, allowances);
  if (isolation !== 'false') for (const route of Object.keys(measured)) {
    const allowance = allowances[route];
    const candidate = localized?.[route];
    publicDictionaryCredit(route, candidate, allowance?.publicDictionaryLimits);
    for (const [locale, limit] of Object.entries(allowance?.localeLimits ?? {})) {
      checkLocaleGrowth(route, locale, limit, { [locale]: 0 }, candidate, allowance);
    }
  }
  const sharedOnly = Object.fromEntries(Object.entries(allowances).map(([route, entry]) => [
    route, { ...entry, publicDictionaryLimits: undefined, localeLimits: undefined, bytes: entry.bytes - Object.values(entry.localeLimits ?? {}).reduce((sum, n) => sum + n, 0) },
  ]));
  return reviewRouteGrowth(previous.routes, measured, isolation, sharedOnly);
}

export function overCeilings(measured, ceilings) {
  return Object.entries(measured).map(([route, bytes]) => {
    const ceiling = ceilings[route];
    if (!Number.isFinite(ceiling) || ceiling <= 0) throw new Error(`missing or invalid ceiling for ${route}`);
    return { route, bytes, ceiling };
  }).filter((r) => r.bytes > r.ceiling);
}

export function growthTable(rows) {
  const lines = ['| Route | main | this change | growth |', '|---|---:|---:|---:|'];
  for (const r of rows) lines.push(`| ${r.route} | ${r.before} | ${r.after} | ${r.growth > 0 ? '+' : ''}${r.growth} |`);
  return lines.join('\n');
}

export const BLOG_ROUTE_BOUNDARY = 'src/components/blog/BlogPage.svelte';
export const COURSE_ROUTE_BOUNDARY = 'src/lib/course/course-route.ts';
const GAMES_ROUTE_BOUNDARY = 'src/components/games/load-page.ts';

export function isLazyRouteBoundary(key) {
  return /components\/research\//.test(key)
    || /components\/(tools|examples)\//.test(key)
    || key === BLOG_ROUTE_BOUNDARY
    || key === COURSE_ROUTE_BOUNDARY
    || key === GAMES_ROUTE_BOUNDARY;
}

export function isBlogPostsChunk(moduleIds) {
  return moduleIds.some((id) => id.endsWith('/src/lib/blog/index.ts')) && moduleIds.every((id) => id.includes('/src/lib/blog/'));
}

export function routeChunkFiles(manifest, roots, check = () => {}, isBoundary = isLazyRouteBoundary) {
  const files = new Set(['index.html']);
  const seen = new Set();
  function visit(key, lazy) {
    const visitKey = `${key}:${lazy}`;
    if (seen.has(visitKey)) return;
    seen.add(visitKey);
    const chunk = manifest[key];
    if (!chunk) throw new Error(`missing manifest entry ${key}`);
    check(key, chunk);
    files.add(chunk.file);
    for (const file of [...(chunk.css ?? []), ...(chunk.assets ?? [])]) files.add(file);
    for (const dep of chunk.imports ?? []) visit(dep, lazy);
    if (lazy) for (const dep of chunk.dynamicImports ?? []) if (!isBoundary(dep)) visit(dep, true);
  }
  for (const [key, lazy] of roots) visit(key, lazy);
  return files;
}

export function isAppDictionaryEntry(key, locale) {
  return key === 'src/lib/i18n/locales/browser/' + locale + '.ts' || key.replace(/^\0/, '') === 'virtual:app-i18n/' + locale;
}

export function exclusiveAppFiles(manifest, locale) {
  const dictionary = key => isAppDictionaryEntry(key, locale);
  const reachable = (roots, skipDictionary) => {
    const files = new Set(), seen = new Set();
    function visit(key) {
      if (seen.has(key)) return;
      seen.add(key);
      const chunk = manifest[key];
      files.add(chunk.file);
      for (const dep of chunk.imports ?? []) visit(dep);
      for (const dep of chunk.dynamicImports ?? []) if (!skipDictionary || !dictionary(dep)) visit(dep);
    }
    roots.forEach(visit);
    return files;
  };
  const other = reachable(['index.html'], true);
  return new Set([...reachable(Object.keys(manifest).filter(dictionary), false)].filter(file => !other.has(file)));
}
