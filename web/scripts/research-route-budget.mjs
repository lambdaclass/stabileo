import { existsSync, readFileSync } from 'node:fs';

export const RESEARCH_ISOLATION_BYTES = 128;
export const ITALIAN_SHIPPED = 'it-shipped';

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
      if (!Number.isInteger(a?.bytes) || a.bytes <= 0 || typeof a.reason !== 'string' || !a.reason.trim() || typeof a.module !== 'string' || !exists(a.module)) {
        throw new Error(`invalid route allowance for ${route}: bytes, reason and an existing module are required`);
      }
      if (a.after !== undefined && (a.after !== ITALIAN_SHIPPED || a.locale !== 'it')) {
        throw new Error(`invalid route allowance for ${route}: "after": "${ITALIAN_SHIPPED}" is only for Italian copy, with "locale": "it"`);
      }
    }
    if (!list.length) throw new Error(`invalid route allowance for ${route}: bytes, reason and an existing module are required`);
    const sum = entries => entries.reduce((n, a) => n + a.bytes, 0);
    const italianBytes = sum(list.filter(a => a.locale === 'it' && a.after === undefined));
    const italianCopyBytes = sum(list.filter(a => a.after === ITALIAN_SHIPPED));
    return [route, { ...(italianBytes ? { italianBytes } : {}), ...(italianCopyBytes ? { italianCopyBytes } : {}), bytes: sum(list), reason: list.map((a) => a.reason).join(' + '), modules: list.map((a) => a.module) }];
  }));
}

function shippedAllowances() {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
  return routeAllowances(read('./research-route-allowances.json'), (module) => existsSync(new URL(`../${module}`, import.meta.url)));
}

export function checkResearchIsolation(rows, allowances = {}) {
  const problems = [];
  for (const row of rows) {
    const allowance = allowances[row.route];
    const totalLimit = RESEARCH_ISOLATION_BYTES + (allowance?.bytes ?? 0);
    const italianLimit = allowance?.italianBytes ?? 0;
    if (italianLimit && !Number.isFinite(row.italianGrowth)) throw new Error(`${row.route} missing Italian byte measurement`);
    const otherGrowth = row.growth - (row.italianGrowth ?? 0);
    if (row.growth > totalLimit || (italianLimit && (row.italianGrowth > italianLimit || otherGrowth > totalLimit - italianLimit))) {
      problems.push(`${row.route} grew: ${row.before} -> ${row.after} bytes (${totalLimit} byte tolerance${allowance ? `, with ${allowance.bytes} allowed for ${allowance.reason}` : ''}, research isolation: ${otherGrowth} bytes outside Italian copy, ${totalLimit - italianLimit} allowed; Italian growth ${row.italianGrowth ?? 0}, ${italianLimit} allowed)`);
    }
  }
  if (problems.length) throw new Error(problems.join('\n'));
}

export function reviewRouteGrowth(baseline, measured, isolation = process.env.RESEARCH_ISOLATION, allowances = shippedAllowances(), italianGrowth = {}) {
  const rows = routeGrowth(baseline, measured);
  if (isolation !== 'false') checkResearchIsolation(rows.map(row => ({ ...row, italianGrowth: italianGrowth[row.route] })), allowances);
  return rows;
}

export function comparePartitions(base, candidate, isolation = process.env.RESEARCH_ISOLATION, allowances = shippedAllowances()) {
  if (!base.italian || !base.publicLocales) {
    throw new Error("Measure the base revision with this meter and --update before comparing the candidate.");
  }
  const byLocale = groups => new Map(Object.entries(groups).flatMap(([group, chunk]) => {
    if (!Number.isSafeInteger(chunk?.total) || !Number.isSafeInteger(chunk?.italian)
      || chunk.italian < 0 || chunk.italian > chunk.total
      || !Number.isSafeInteger(chunk.loaderBytes ?? 0) || (chunk.loaderBytes ?? 0) < 0
      || (chunk.loaderBytes ?? 0) > chunk.total - chunk.italian) {
      throw new Error(`invalid public chunk byte counts for ${group}`);
    }
    return group.split('+').map(locale => [locale, chunk]);
  }));
  const baseLocales = byLocale(base.publicLocales);
  const candidateLocales = byLocale(candidate.publicLocales);
  for (const locale of baseLocales.keys()) {
    if (!candidateLocales.has(locale)) throw new Error(`missing public locale measurement for ${locale}`);
  }
  const shipped = baseLocales.has('it');
  if (!shipped) {
    const early = Object.keys(allowances).find(route => allowances[route].italianCopyBytes);
    if (early) throw new Error(`${early}: an Italian copy allowance "after": "${ITALIAN_SHIPPED}" needs a base that ships Italian`);
  }
  const remaining = Object.fromEntries(Object.entries(allowances).map(([route, allowance]) =>
    [route, shipped ? { ...allowance, bytes: allowance.bytes - (allowance.italianBytes ?? 0), italianBytes: 0 } : allowance]));
  const copyGrowth = Object.fromEntries(routeGrowth(base.italian, candidate.italian).map(row => [row.route, row.growth]));
  const rows = reviewRouteGrowth(base.routes, candidate.routes, isolation, remaining, copyGrowth);
  if (isolation === 'false') return rows;

  function maxima(locales) {
    const chunks = Object.values(locales);
    return {
      total: Math.max(0, ...chunks.map(chunk => chunk.total)),
      other: Math.max(0, ...chunks.map(chunk => chunk.total - chunk.italian)),
    };
  }
  const before = maxima(base.publicLocales);
  const after = maxima(candidate.publicLocales);
  for (const [locale, chunk] of candidateLocales) {
    const previous = baseLocales.get(locale) ?? [...candidateLocales].flatMap(([peer, group]) =>
      group === chunk && baseLocales.has(peer) ? [baseLocales.get(peer)] : [])[0];
    const beforeOther = previous ? previous.total - previous.italian : (chunk.loaderBytes ?? 0);
    const publicOtherGrowth = chunk.total - chunk.italian - beforeOther;
    const marginalCopy = previous ? chunk.italian - previous.italian
      : Math.min(chunk.italian, Math.max(0, chunk.total - before.total));
    for (const row of rows) {
      const restOtherGrowth = row.growth - copyGrowth[row.route] - (after.other - before.other);
      const italianLimit = allowances[row.route]?.italianBytes ?? 0;
      const copyLimit = RESEARCH_ISOLATION_BYTES + (allowances[row.route]?.italianCopyBytes ?? 0);
      const restCopyGrowth = copyGrowth[row.route] - ((after.total - after.other) - (before.total - before.other));
      if (shipped && (copyGrowth[row.route] > copyLimit || restCopyGrowth + marginalCopy > copyLimit)) {
        throw new Error(`${row.route}: research isolation: ${locale} exceeds the accepted Italian footprint by more than ${copyLimit} bytes`);
      }
      if (!shipped && italianLimit && restCopyGrowth + marginalCopy > italianLimit) {
        throw new Error(`${row.route}: research isolation: ${locale} Italian copy exceeds ${italianLimit} bytes`);
      }
      const limit = RESEARCH_ISOLATION_BYTES + (allowances[row.route]?.bytes ?? 0) - (allowances[row.route]?.italianBytes ?? 0) - (allowances[row.route]?.italianCopyBytes ?? 0);
      if (restOtherGrowth + publicOtherGrowth > limit) {
        throw new Error(`${row.route}: research isolation: ${locale} grew ${restOtherGrowth + publicOtherGrowth} bytes outside Italian copy, ${limit} allowed`);
      }
    }
  }
  return rows;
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

/** Manifest key of the first of these pages the build has. A branch is measured with its base's script, so a page that moves is listed at both places. */
export function detailKey(manifest, feature, details) {
  for (const detail of [details].flat()) {
    const path = `src/components/${feature}/${detail}`, name = detail.replace(/\.svelte$/, '');
    const key = manifest[path] ? path : Object.keys(manifest).find((k) => manifest[k].name === name && manifest[k].src === undefined);
    if (key) return key;
  }
  throw new Error(`missing manifest entry for ${[details].flat().join(' or ')}`);
}

export function isLazyRouteBoundary(key) {
  return /components\/research\//.test(key)
    || /components\/(tools|examples)\//.test(key)
    || key === BLOG_ROUTE_BOUNDARY
    || key === COURSE_ROUTE_BOUNDARY
    || key === GAMES_ROUTE_BOUNDARY;
}

export function isBlogPostsChunk(moduleIds) {
  const language = (id) => id.startsWith('\0virtual:blog-translations/');
  return moduleIds.some((id) => language(id) || id.endsWith('/src/lib/blog/index.ts')) && moduleIds.every((id) => language(id) || id.includes('/src/lib/blog/'));
}

function manifestChunk(manifest, key) {
  const chunk = manifest[key];
  if (!chunk) throw new Error(`missing manifest entry ${key}`);
  return chunk;
}

export function routeChunkFiles(manifest, roots, check = () => {}, isBoundary = isLazyRouteBoundary) {
  const files = new Set(['index.html']);
  const seen = new Set();
  function visit(key, lazy) {
    const visitKey = `${key}:${lazy}`;
    if (seen.has(visitKey)) return;
    seen.add(visitKey);
    const chunk = manifestChunk(manifest, key);
    check(key, chunk);
    files.add(chunk.file);
    for (const file of [...(chunk.css ?? []), ...(chunk.assets ?? [])]) files.add(file);
    for (const dep of chunk.imports ?? []) visit(dep, lazy);
    if (lazy) for (const dep of chunk.dynamicImports ?? []) if (!isBoundary(dep)) visit(dep, true);
  }
  for (const [key, lazy] of roots) visit(key, lazy);
  return files;
}

export function largestPublicChunk(publicLocaleChunks, expectedLocales, size, italianBytes) {
  const covered = new Set([...publicLocaleChunks.values()].flatMap(group => group.split('+')));
  const missing = expectedLocales.filter(locale => !covered.has(locale));
  if (missing.length) throw new Error(`missing public dictionary chunk for ${missing.join(', ')}`);
  const files = [...publicLocaleChunks.keys()];
  return {
    total: Math.max(0, ...files.map(size)),
    other: Math.max(0, ...files.map(file => size(file) - italianBytes(file))),
  };
}

export function italianAppFiles(manifest, dictionaryFiles = []) {
  const italian = key => key === 'src/lib/i18n/locales/browser/it.ts' || key === 'virtual:app-i18n/it';
  const reachable = (roots, skipItalian) => {
    const files = new Set(), seen = new Set();
    function visit(key) {
      if (seen.has(key)) return;
      seen.add(key);
      const chunk = manifestChunk(manifest, key);
      files.add(chunk.file);
      for (const dep of chunk.imports ?? []) visit(dep);
      for (const dep of chunk.dynamicImports ?? []) if (!skipItalian || !italian(dep)) visit(dep);
    }
    roots.forEach(visit);
    return files;
  };
  const other = reachable(['index.html'], true);
  const entries = Object.keys(manifest).filter(italian);
  for (const file of [...entries.map(key => manifest[key].file), ...dictionaryFiles]) {
    if (other.has(file)) throw new Error(`Italian app dictionary is eager outside its locale loader: ${file}`);
  }
  return new Set([...reachable(entries, false)].filter(file => !other.has(file)));
}
