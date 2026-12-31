import { parseAst } from 'rollup/parseAst';
import { italianCopyBytes } from './italian-route-bytes.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { checkResearchIsolation, detailKey, routeAllowances, growthTable, overCeilings, reviewRouteGrowth, routeChunkFiles, routeGrowth, BLOG_ROUTE_BOUNDARY, COURSE_ROUTE_BOUNDARY, isBlogPostsChunk, isLazyRouteBoundary } from './research-route-budget.mjs';

const baseline = { '/en/': 1000, '/app/basic': 2000 };

test('a page that moved is measured where the build has it, and one that is nowhere is an error', () => {
  const places = ['studio/span/SpanStudio.svelte', 'CalculatorTool.svelte'], root = 'src/components/tools/';
  const moved = { [`${root}studio/span/SpanStudio.svelte`]: { file: 'a.js' } }, before = { [`${root}CalculatorTool.svelte`]: { file: 'b.js' } };
  assert.equal(detailKey(moved, 'tools', places), `${root}studio/span/SpanStudio.svelte`);
  assert.equal(detailKey(before, 'tools', places), `${root}CalculatorTool.svelte`);
  assert.equal(detailKey({ ...moved, ...before }, 'tools', places), `${root}studio/span/SpanStudio.svelte`);
  assert.equal(detailKey({ '_CalculatorTool-x.js': { name: 'CalculatorTool' } }, 'tools', places), '_CalculatorTool-x.js');
  assert.throws(() => detailKey({}, 'tools', places), /missing manifest entry for studio\/span\/SpanStudio.svelte or CalculatorTool.svelte/);
});

test('product growth of any size is reported, never refused', () => {
  const rows = routeGrowth(baseline, { '/en/': 1000, '/app/basic': 90000 });
  assert.deepEqual(rows, [{ route: '/en/', before: 1000, after: 1000, growth: 0 }, { route: '/app/basic', before: 2000, after: 90000, growth: 88000 }]);
  assert.match(growthTable(rows), /\| \/app\/basic \| 2000 \| 90000 \| \+88000 \|/);
});
test('a change touching research may grow a route by 128 bytes and no more', () => {
  for (const route of Object.keys(baseline)) {
    checkResearchIsolation(routeGrowth(baseline, { ...baseline, [route]: baseline[route] + 128 }));
    assert.throws(() => checkResearchIsolation(routeGrowth(baseline, { ...baseline, [route]: baseline[route] + 129 })), /128 byte tolerance, research isolation/);
  }
});
test('RESEARCH_ISOLATION enforces 128 bytes unless it is exactly false', () => {
  for (const [mode, growth, status] of [
    ['false', 90000, 0], ['true', 128, 0], ['true', 129, 1], [undefined, 129, 1], ['', 129, 1],
  ]) {
    const env = { ...process.env };
    delete env.RESEARCH_ISOLATION;
    if (mode !== undefined) env.RESEARCH_ISOLATION = mode;
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', `
      import { reviewRouteGrowth } from ${JSON.stringify(new URL('./research-route-budget.mjs', import.meta.url).href)};
      reviewRouteGrowth({ '/de/': 1000 }, { '/de/': ${1000 + growth} });
    `], { env, encoding: 'utf8' });
    assert.equal(result.status, status, `${mode} ${growth}: ${result.stderr}`);
    if (status) assert.match(result.stderr, /research isolation/);
  }
  assert.equal(reviewRouteGrowth({ '/en/': 1000 }, { '/en/': 5000 }, 'false')[0].growth, 4000);
});
test('a recorded allowance widens only its own route, and an unlisted route still fails at 129 bytes', () => {
  const allowances = { '/en/': { bytes: 600, reason: 'r', module: 'm' } };
  checkResearchIsolation(routeGrowth(baseline, { ...baseline, '/en/': 1000 + 728 }), allowances);
  assert.throws(() => checkResearchIsolation(routeGrowth(baseline, { ...baseline, '/en/': 1000 + 729 }), allowances), /728 byte tolerance, with 600 allowed for r/);
  assert.throws(() => checkResearchIsolation(routeGrowth(baseline, { ...baseline, '/app/basic': 2000 + 129 }), allowances), /\/app\/basic grew: 2000 -> 2129 bytes \(128 byte tolerance, research/);
});
test('allowances need bytes, a reason and an existing module', () => {
  const entry = { bytes: 600, reason: '#447 containment messages', module: 'src/x.ts' };
  const parse = (e, exists = () => true) => routeAllowances(JSON.stringify({ routes: { '/en/tools/': e } }), exists);
  assert.equal(parse(entry)['/en/tools/'].bytes, 600);
  for (const bad of [{ ...entry, bytes: 0 }, { ...entry, bytes: 1.5 }, { ...entry, reason: ' ' }, { ...entry, module: undefined }]) assert.throws(() => parse(bad), /invalid route allowance/);
  assert.throws(() => parse(entry, () => false), /invalid route allowance/);
  assert.equal(parse([entry, { ...entry, bytes: 100 }])['/en/tools/'].bytes, 700);
  assert.throws(() => parse([]), /invalid route allowance/);
  assert.throws(() => parse([entry, { ...entry, reason: '' }]), /invalid route allowance/);
});
test('the shipped allowances are the #1483 related links on research and tools, the #1619 riser card and #2257 masonry arch card on research, the #447 containment messages on tools, the viewer plane on the two calculators, #818 Rayleigh refinement on the app, #1916 Hungarian, #2256 Chinese and #2595 Italian on the measured routes, #2613 Dutch and its Italian copy fixes, the #2681 light theme on the landings, the Autoresearch header link and gallery card, the #2697 Der Kiureghian series, and the #3049 Italian copy of the cancellation and withdrawal buttons', () => {
  const routes = routeAllowances(readFileSync(new URL('./research-route-allowances.json', import.meta.url), 'utf8'), () => true);
  assert.deepEqual(Object.keys(routes).sort(), ['/app/basic', '/app/education', '/app/pro', '/en/', '/en/research/', '/en/tools/', '/en/tools/beam-frame/', '/en/tools/continuous-beam/', '/en/tools/mohr-2d/', '/en/tools/simply-supported-beam/', '/es/', '/pt/']);
  for (const route of ['/en/', '/es/', '/pt/']) {
    assert.deepEqual(routes[route], {"italianBytes":821,"italianCopyBytes":1400,"bytes":43269,"reason":"#1916 Hungarian, the seventh offered language: its name and lazy loader + #2256 Chinese, the eighth offered language: its name and lazy loader + #2595 Italian, the ninth offered language: its name and lazy loader + #2681 the light theme on the public pages: its palette, the theme preference and the header toggle + #2613 Dutch, the tenth offered language: its name and lazy loader + #2613 Dutch, the tenth offered language: its lazily loaded landing dictionary + #2671 Russian, the eleventh offered language: its name, lazy loader and landing dictionary + the Autoresearch link in the site header, in eleven languages, and the header spacing that keeps it on one row from 1081 px + #2697 Der Kiureghian response-spectrum series: eight research routes in the published-locale table + #2673 Japanese, the thirteenth offered language: its name, lazy loader and landing dictionary + #2675 Korean, the fifteenth offered language: its name, lazy loader and landing dictionary + #1927 the exam address /app/exam/<code> in the app-mode router that every page loads + #3049 Italian copy of the cancellation and withdrawal buttons, their request form and its receipt","modules":["src/lib/i18n/offered.ts","src/lib/i18n/offered.ts","src/lib/i18n/offered.ts","src/components/ThemeToggle.svelte","src/lib/i18n/offered.ts","src/lib/i18n/locales/nl.ts","src/lib/i18n/locales/ru.ts","src/components/site/site-nav.ts","src/lib/i18n/research-routes.ts","src/lib/i18n/locales/ja.ts","src/lib/i18n/locales/ko.ts","src/lib/app-mode.ts","src/lib/i18n/locales/it.ts"]});
  }
  for (const route of ['/app/basic', '/app/education', '/app/pro']) {
    assert.deepEqual(routes[route], {"italianBytes":1337360,"italianCopyBytes":16800,"bytes":13673263,"reason":"#818 original-pencil Rayleigh refinement + #1916 Hungarian, the seventh offered language: its lazily loaded app dictionary + #2256 Chinese, the eighth offered language: its lazily loaded app dictionaries + #2595 Italian, the ninth offered language: its lazily loaded app dictionaries + #2613 Dutch, the tenth offered language: its lazily loaded app dictionaries + #2613 Italian copy aligned with the English in the Dutch review + #2671 Russian, the eleventh offered language: its lazily loaded app dictionaries + the Autoresearch link in the site header, in eleven languages, and the header spacing that keeps it on one row from 1081 px + #2697 Der Kiureghian response-spectrum series: eight research routes in the published-locale table + #2672 Indonesian, the twelfth offered language: its lazily loaded app dictionaries + #2673 Japanese, the thirteenth offered language: its lazily loaded app dictionaries + #2674 Vietnamese, the fourteenth offered language: its lazily loaded app dictionaries + #2675 Korean, the fifteenth offered language: its lazily loaded app dictionaries + #2680 Polish, the sixteenth offered language: its lazily loaded app dictionaries + #1927 the exam address /app/exam/<code> in the app-mode router that every page loads + #1927 education: exams, parametric exercises, homework assignments and free-body steps in the app, with their styles and the plastic and second-order result panels + #1927 the education, exam and plastic strings in the eager English, Spanish and Portuguese app dictionaries + #1927 result-change notices for the plastic, second-order, rotary-inertia and education changes in the applicability registry + #1927 the solver bridge for the plastic and second-order results and the rotary-inertia notice + #1927 German, French, Turkish, Hungarian and Chinese copy for the education, exam and plastic strings + #1927 Dutch copy for the education, exam and plastic strings + #1927 Russian copy for the education, exam and plastic strings + #1927 the keys of the education, exam and plastic strings in the Italian app dictionary + #1927 Italian copy for the education, exam and plastic strings","modules":["src/lib/engine/second-order/dense.ts","src/lib/i18n/locales/hu.ts","src/lib/i18n/locales/zh.ts","src/lib/i18n/locales/it.ts","src/lib/i18n/locales/nl.ts","src/lib/i18n/locales/it.ts","src/lib/i18n/locales/ru.ts","src/components/site/site-nav.ts","src/lib/i18n/research-routes.ts","src/lib/i18n/locales/id.ts","src/lib/i18n/locales/ja.ts","src/lib/i18n/locales/vi.ts","src/lib/i18n/locales/ko.ts","src/lib/i18n/locales/pl.ts","src/lib/app-mode.ts","src/components/edu/ExamPanel.svelte","src/lib/i18n/locales/en.ts","src/lib/provenance/applicability.ts","src/lib/engine/wasm-solver.ts","src/lib/i18n/locales/de.ts","src/lib/i18n/locales/nl.ts","src/lib/i18n/locales/ru.ts","src/lib/i18n/locales/it.ts","src/lib/i18n/locales/it.ts"]});
  }
  assert.deepEqual(routes['/en/research/'], {"italianBytes":90677,"italianCopyBytes":5100,"bytes":5807983,"reason":"#1483 related links styled as theme chips + #1619 riser gallery card and catalogue entry, with its own lead in seven languages + #2257 masonry arch gallery card and catalogue entry + #1916 Hungarian copy of the research gallery and catalogue + #2256 Chinese copy of the research gallery and catalogue + #2595 Italian copy of the research gallery and catalogue + #2613 Dutch copy of the research gallery and catalogue + #2754 Stabileo's own papers as their own gallery section, filtered by track, with its copy in eleven languages + #2759 gallery link buttons at 44 px and summaries tagged with their language + the JAIE 2026 English and original Spanish PDFs, linked from the gallery as downloads: the meter counts every public file a route's code names, though a reader fetches these only on request + the JAIE 2026 paper card, the Reproduced literature and Original research tabs, and the figures and Interactive badges on the 19 Stabileo papers, with their copy in eleven languages + the Autoresearch link in the site header, in eleven languages, and the header spacing that keeps it on one row from 1081 px + the Autoresearch card in the Original research tab, with its lead in eleven languages + #2697 Der Kiureghian response-spectrum series: eight research routes in the published-locale table + #2697 Der Kiureghian response-spectrum series: gallery cards and catalogue summaries of eight pages in ten languages + #2697 Der Kiureghian response-spectrum series: Italian gallery cards of the eight pages + #2672 Indonesian, the twelfth offered language: its copy of the research gallery and catalogue + #2673 Japanese, the thirteenth offered language: its copy of the research gallery and catalogue + #2674 Vietnamese, the fourteenth offered language: its copy of the research gallery and catalogue + #2675 Korean, the fifteenth offered language: its copy of the research gallery and catalogue + #2680 Polish, the sixteenth offered language: its copy of the research gallery and catalogue + #1927 the exam address /app/exam/<code> in the app-mode router that every page loads + #2900 Cross (1932) research page: its Italian gallery card + #2904 Mander, Priestley and Park (1988) research page: its Italian gallery card + #2909 Ormondroyd and Den Hartog (1928) research page: its Italian gallery card + #2911 Irvine (1974) research page: its Italian gallery card + #3049 Italian copy of the cancellation and withdrawal buttons, their request form and its receipt","modules":["src/components/research/RelatedLinks.svelte","src/components/research/gayNeto2014/card.ts","src/components/research/heyman1966/card.ts","src/components/research/gallery-i18n.ts","src/components/research/gallery-i18n.ts","src/components/research/gallery-i18n.ts","src/components/research/gallery-i18n.ts","src/components/research/stabileo-research-i18n.ts","src/components/research/catalogue-summaries.ts","src/lib/paper/pdfs.ts","src/components/research/stabileo-research-i18n.ts","src/components/site/site-nav.ts","src/components/research/stabileo-research-i18n.ts","src/lib/i18n/research-routes.ts","src/components/research/spectra/summaries.ts","src/components/research/spectra/cards.ts","src/components/research/gallery-i18n.ts","src/components/research/gallery-i18n.ts","src/components/research/gallery-i18n.ts","src/components/research/gallery-i18n.ts","src/components/research/gallery-i18n.ts","src/lib/app-mode.ts","src/components/research/cross1932/card.ts","src/components/research/mander1988/card.ts","src/components/research/ormondroyd1928/card.ts","src/components/research/irvine1974/card.ts","src/lib/i18n/locales/it.ts"]});
  assert.deepEqual(routes['/en/tools/'], {"italianBytes":59133,"italianCopyBytes":1600,"bytes":517809,"reason":"#1483 related links styled as theme chips + #447 containment messages + #1916 Hungarian copy of the free calculators + #2256 Chinese copy of the free calculators + #2595 Italian copy of the free calculators + #2613 Dutch copy of the free calculators + #2613 Italian copy aligned with the English in the Dutch review + #2671 Russian, the eleventh offered language: its copy of the free calculators + the Autoresearch link in the site header, in eleven languages, and the header spacing that keeps it on one row from 1081 px + #2697 Der Kiureghian response-spectrum series: eight research routes in the published-locale table + #2672 Indonesian, the twelfth offered language: its copy of the free calculators + #2673 Japanese, the thirteenth offered language: its copy of the free calculators + #2674 Vietnamese, the fourteenth offered language: its copy of the free calculators + #2675 Korean, the fifteenth offered language: its copy of the free calculators + #2680 Polish, the sixteenth offered language: its copy of the free calculators + #1927 the exam address /app/exam/<code> in the app-mode router that every page loads + #1927 the rotary-inertia notice naming its frames and curved beams, in the engine known-issue messages the tools load + #3049 Italian copy of the cancellation and withdrawal buttons, their request form and its receipt","modules":["src/components/research/RelatedLinks.svelte","src/lib/engine/known-issue-message.ts","src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/components/site/site-nav.ts","src/lib/i18n/research-routes.ts","src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/lib/app-mode.ts","src/lib/engine/known-issue-message.ts","src/lib/i18n/locales/it.ts"]});
  for (const route of ['/en/tools/continuous-beam/', '/en/tools/simply-supported-beam/']) {
    assert.deepEqual(routes[route], {"italianBytes":59196,"italianCopyBytes":1600,"bytes":518397,"reason":"#1483 related links styled as theme chips + #447 containment messages + #1916 Hungarian copy of the free calculators + the shared scalar-field viewer's plan/elevation plane and unlit category colours (calculators keep plan) + #2256 Chinese copy of the free calculators + #2595 Italian copy of the free calculators + #2613 Dutch copy of the free calculators + #2613 Italian copy aligned with the English in the Dutch review + #2671 Russian, the eleventh offered language: its copy of the free calculators + the Autoresearch link in the site header, in eleven languages, and the header spacing that keeps it on one row from 1081 px + #2697 Der Kiureghian response-spectrum series: eight research routes in the published-locale table + #2672 Indonesian, the twelfth offered language: its copy of the free calculators + #2673 Japanese, the thirteenth offered language: its copy of the free calculators + #2674 Vietnamese, the fourteenth offered language: its copy of the free calculators + #2675 Korean, the fifteenth offered language: its copy of the free calculators + #2680 Polish, the sixteenth offered language: its copy of the free calculators + #1927 the exam address /app/exam/<code> in the app-mode router that every page loads + #1927 the rotary-inertia notice naming its frames and curved beams, in the engine known-issue messages the tools load + #3049 Italian copy of the cancellation and withdrawal buttons, their request form and its receipt","modules":["src/components/research/RelatedLinks.svelte","src/lib/engine/known-issue-message.ts","src/components/tools/batch-i18n.ts","src/components/viewport/scalar-field-plane.ts","src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/components/site/site-nav.ts","src/lib/i18n/research-routes.ts","src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/lib/app-mode.ts","src/lib/engine/known-issue-message.ts","src/lib/i18n/locales/it.ts"]});
  }
  assert.deepEqual(routes['/en/tools/beam-frame/'], {"italianBytes":71952,"italianCopyBytes":1700,"bytes":629950,"reason":"#2256 Chinese copy of the free calculators + #2595 Italian copy of the free calculators + #2613 Dutch copy of the free calculators + #2613 Italian copy aligned with the English in the Dutch review + #2671 Russian, the eleventh offered language: its copy of the free calculators + #2697 Der Kiureghian response-spectrum series: eight research routes in the published-locale table + #2672 Indonesian, the twelfth offered language: its copy of the free calculators + #2673 Japanese, the thirteenth offered language: its copy of the free calculators + #2674 Vietnamese, the fourteenth offered language: its copy of the free calculators + #2675 Korean, the fifteenth offered language: its copy of the free calculators + #2680 Polish, the sixteenth offered language: its copy of the free calculators + #1927 the exam address /app/exam/<code> in the app-mode router that every page loads + #1927 the beam-and-frame tool's solver path: the rotary-inertia notice and the guided-Z support type, now in its own shared chunk + #3049 Italian copy of the cancellation and withdrawal buttons, their request form and its receipt","modules":["src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/lib/i18n/research-routes.ts","src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/components/tools/batch-i18n.ts","src/lib/app-mode.ts","src/lib/model/support-types.ts","src/lib/i18n/locales/it.ts"]});
  assert.deepEqual(routes['/en/tools/mohr-2d/'], {"italianBytes":65369,"italianCopyBytes":1600,"bytes":573199,"reason":"#2256 Chinese copy of the free calculators and the Mohr tools + #2595 Italian copy of the free calculators and the Mohr tools + #2613 Dutch copy of the free calculators and the Mohr tools + #2613 Italian copy aligned with the English in the Dutch review + #2671 Russian, the eleventh offered language: its copy of the free calculators and the Mohr tools + the Autoresearch link in the site header, in eleven languages, and the header spacing that keeps it on one row from 1081 px + #2697 Der Kiureghian response-spectrum series: eight research routes in the published-locale table + #2672 Indonesian, the twelfth offered language: its copy of the free calculators and the Mohr tools + #2673 Japanese, the thirteenth offered language: its copy of the free calculators and the Mohr tools + #2674 Vietnamese, the fourteenth offered language: its copy of the free calculators and the Mohr tools + #2675 Korean, the fifteenth offered language: its copy of the free calculators and the Mohr tools + #2680 Polish, the sixteenth offered language: its copy of the free calculators and the Mohr tools + #1927 the exam address /app/exam/<code> in the app-mode router that every page loads + #1927 the rotary-inertia notice naming its frames and curved beams, in the engine known-issue messages the tools load + #3049 Italian copy of the cancellation and withdrawal buttons, their request form and its receipt","modules":["src/components/mohr/i18n.ts","src/components/mohr/i18n.ts","src/components/mohr/i18n.ts","src/components/mohr/i18n.ts","src/components/mohr/i18n.ts","src/components/site/site-nav.ts","src/lib/i18n/research-routes.ts","src/components/mohr/i18n.ts","src/components/mohr/i18n.ts","src/components/mohr/i18n.ts","src/components/mohr/i18n.ts","src/components/mohr/i18n.ts","src/lib/app-mode.ts","src/lib/engine/known-issue-message.ts","src/lib/i18n/locales/it.ts"]});
});
test('missing and non-finite measurements fail', () => {
  assert.throws(() => routeGrowth({ '/en/': 1000 }, {}), /coverage/);
  assert.throws(() => routeGrowth({ '/en/': 1000 }, { '/en/': NaN }), /finite/);
});
test('a route over its absolute ceiling is named; at the ceiling it is not', () => {
  assert.deepEqual(overCeilings({ '/en/': 100, '/app/pro': 200 }, { '/en/': 100, '/app/pro': 199 }), [{ route: '/app/pro', bytes: 200, ceiling: 199 }]);
  assert.throws(() => overCeilings({ '/en/': 100 }, {}), /missing or invalid ceiling/);
});
test('the ceiling check builds the site with the heap the build itself is given', () => {
  const built = /NODE_OPTIONS=(--max-old-space-size=\d+) vite build/.exec(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).scripts['build:only']);
  assert.ok(built, 'build:only gives vite build a heap in NODE_OPTIONS');
  const heap = built[1];
  const measured = /- name: Measure against the ceilings\n([\s\S]*?)(?=\n      - |\s*$)/.exec(readFileSync(new URL('../../.github/workflows/route-size.yml', import.meta.url), 'utf8'));
  assert.ok(measured, 'route-size.yml has the step "Measure against the ceilings"');
  const step = measured[1];
  assert.match(step, /check-research-route-size\.mjs --ceiling/);
  assert.ok(step.includes(`        env:\n          NODE_OPTIONS: ${heap}\n`), `the step sets NODE_OPTIONS: ${heap}`);
  const recipe = /^check\.web\.route-size:\n((?:\t.*\n?)+)/m.exec(readFileSync(new URL('../../Makefile', import.meta.url), 'utf8'));
  assert.ok(recipe, 'the Makefile has check.web.route-size');
  assert.ok(recipe[1].includes(`NODE_OPTIONS=${heap} node scripts/check-research-route-size.mjs --ceiling`), `the target runs the check with NODE_OPTIONS=${heap}`);
});
test('the shipped ceilings cover every measured route', () => {
  const { routes } = JSON.parse(readFileSync(new URL('./route-size-ceilings.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(routes).sort(), ['/app/basic', '/app/education', '/app/pro', '/en/', '/en/research/', '/en/tools/', '/en/tools/beam-frame/', '/en/tools/continuous-beam/', '/en/tools/mohr-2d/', '/en/tools/simply-supported-beam/', '/es/', '/pt/']);
  for (const bytes of Object.values(routes)) assert.ok(Number.isInteger(bytes) && bytes > 0);
});

const manifest = {
  'index.html': { file: 'index.html', dynamicImports: [BLOG_ROUTE_BOUNDARY, 'src/load-app.ts'] },
  'src/load-app.ts': { file: 'load-app.js', dynamicImports: ['src/App.svelte'] },
  'src/App.svelte': { file: 'App.js', imports: ['_shared.js'], dynamicImports: [BLOG_ROUTE_BOUNDARY, 'src/components/paper/PaperPage.svelte', 'src/components/research/load-page.ts'] },
  [BLOG_ROUTE_BOUNDARY]: { file: 'BlogPage.js', imports: ['_shared.js', '_blog-only.js'], css: ['BlogPage.css'] },
  '_shared.js': { file: 'shared.js' },
  '_blog-only.js': { file: 'blog-only.js' },
  'src/components/paper/PaperPage.svelte': { file: 'PaperPage.js' },
  'src/components/research/load-page.ts': { file: 'research.js' },
};
const appRoots = [['index.html', false], ['src/App.svelte', true], ['src/load-app.ts', true]];

test('the blog route boundary and what only it reaches leave the app footprint', () => {
  const files = routeChunkFiles(manifest, appRoots);
  for (const file of ['BlogPage.js', 'BlogPage.css', 'blog-only.js', 'research.js']) assert.ok(!files.has(file), file);
});
test('a chunk the blog shares with App and an ordinary lazy chunk still count', () => {
  const files = routeChunkFiles(manifest, appRoots);
  for (const file of ['App.js', 'shared.js', 'PaperPage.js', 'load-app.js']) assert.ok(files.has(file), file);
});
test('only the named blog entry is a boundary, not every blog module', () => {
  const lazyBlogPart = { ...manifest, 'src/App.svelte': { ...manifest['src/App.svelte'], dynamicImports: ['src/components/blog/ChangelogView.svelte'] },
    'src/components/blog/ChangelogView.svelte': { file: 'ChangelogView.js' } };
  assert.ok(routeChunkFiles(lazyBlogPart, appRoots).has('ChangelogView.js'));
});
test('the posts chunk the landing teaser loads lazily leaves the app footprint; imported statically it counts', () => {
  const posts = { ...manifest, 'index.html': { ...manifest['index.html'], dynamicImports: [...manifest['index.html'].dynamicImports, '_posts.js'] },
    'src/App.svelte': { ...manifest['src/App.svelte'], imports: ['_shared.js', 'index.html'] }, '_posts.js': { file: 'posts.js' } };
  const boundary = (key) => isLazyRouteBoundary(key) || key === '_posts.js';
  assert.ok(routeChunkFiles(posts, appRoots).has('posts.js'));
  assert.ok(!routeChunkFiles(posts, appRoots, () => {}, boundary).has('posts.js'));
  const staticPosts = { ...posts, 'src/App.svelte': { ...posts['src/App.svelte'], imports: ['_shared.js', 'index.html', '_posts.js'] } };
  assert.ok(routeChunkFiles(staticPosts, appRoots, () => {}, boundary).has('posts.js'));
});
test('only a chunk of nothing but the blog posts and their index is the posts boundary', () => {
  assert.ok(isBlogPostsChunk(['/w/src/lib/blog/index.ts', '/w/src/lib/blog/posts/a.ts', '/w/src/lib/blog/translations/de/a.ts']));
  assert.ok(isBlogPostsChunk(['\0virtual:blog-translations/de', '/w/src/lib/blog/translations/de/a.ts', '/w/src/lib/blog/flexure-example.ts']));
  assert.ok(!isBlogPostsChunk(['\0virtual:blog-translations/de', '/w/src/lib/store/model.svelte.ts']));
  assert.ok(!isBlogPostsChunk(['\0virtual:blog-translations', '/w/src/lib/blog/translations.svelte.ts']));
  assert.ok(!isBlogPostsChunk([]));
  assert.ok(!isBlogPostsChunk(['/w/src/lib/blog/posts/a.ts']));
  assert.ok(!isBlogPostsChunk(['/w/src/lib/blog/index.ts', '/w/src/lib/store/model.svelte.ts']));
});
test('the landing footprint takes no lazy chunk', () => {
  assert.deepEqual([...routeChunkFiles(manifest, [['index.html', false]])], ['index.html']);
});

test('the course route boundary and what only it reaches leave the app footprint; what App shares with it stays', () => {
  const withCourse = { ...manifest,
    'src/App.svelte': { ...manifest['src/App.svelte'], dynamicImports: [...manifest['src/App.svelte'].dynamicImports, COURSE_ROUTE_BOUNDARY] },
    [COURSE_ROUTE_BOUNDARY]: { file: 'course-route.js', imports: ['_shared.js', '_course-only.js'], dynamicImports: ['src/lib/course/locale-de.ts'] },
    '_course-only.js': { file: 'course-only.js' },
    'src/lib/course/locale-de.ts': { file: 'course-de.js' } };
  const files = routeChunkFiles(withCourse, appRoots);
  for (const file of ['course-route.js', 'course-only.js', 'course-de.js']) assert.ok(!files.has(file), file);
  assert.ok(files.has('shared.js'));
});

test('the games page loader is a route boundary: the hub, the game and what only they reach leave the app footprint', () => {
  const loader = 'src/components/games/load-page.ts';
  const withGame = { ...manifest,
    'src/App.svelte': { ...manifest['src/App.svelte'], dynamicImports: [...manifest['src/App.svelte'].dynamicImports, loader] },
    [loader]: { file: 'game-loader.js', dynamicImports: ['src/components/games/GamesPage.svelte', 'src/components/diagram-game/DiagramGamePage.svelte'] },
    'src/components/games/GamesPage.svelte': { file: 'games.js', imports: ['_shared.js'] },
    'src/components/diagram-game/DiagramGamePage.svelte': { file: 'game.js', imports: ['_shared.js'] } };
  assert.ok(isLazyRouteBoundary(loader));
  const files = routeChunkFiles(withGame, appRoots);
  for (const file of ['game-loader.js', 'games.js', 'game.js']) assert.ok(!files.has(file), file);
  assert.ok(files.has('shared.js'));
});

test('known wrong result: #2595 — Italian copy cannot fund unrelated route growth', () => {
  const route = '/app/basic';
  const allowances = { [route]: { bytes: 660, italianBytes: 600, reason: 'previous growth and Italian copy' } };
  const row = (growth, italianGrowth) => [{ route, before: 1000, after: 1000 + growth, growth, italianGrowth }];
  checkResearchIsolation(row(788, 600), allowances);
  assert.throws(() => checkResearchIsolation(row(788, 599), allowances), /grew/);
  assert.throws(() => checkResearchIsolation(row(601, 601), allowances), /grew/);
  assert.throws(() => checkResearchIsolation(row(789, 601), allowances), /grew/);
  assert.throws(() => checkResearchIsolation(row(188, -1), allowances), /grew/);
});

test('credits only literal Italian copy in the emitted chunk', () => {
  const data = '"è"';
  const mixed = `export const labels = {en:{text:"shared"},it:{text:${data},run:()=>"logic"}};`;
  assert.equal(italianCopyBytes(mixed, { '/app/src/components/tools/hub-i18n.ts': { code: mixed } }, parseAst), Buffer.byteLength(data));
  assert.equal(italianCopyBytes('export const obj = {it:"unrelated"}', { 'other.ts': {} }, parseAst), 0);
  const dedicated = `export default {title:${data},values:[${data}]};`;
  assert.equal(italianCopyBytes(dedicated, { '/app/src/lib/i18n/locales/steel/it.ts': { code: dedicated } }, parseAst), 2 * Buffer.byteLength(data));
  const helper = 'const extra = {debug:"other"};';
  const modules = { '/app/src/lib/i18n/locales/steel/it.ts': { code: dedicated }, 'other.ts': { code: helper } };
  assert.equal(italianCopyBytes(dedicated + helper, modules, parseAst), 2 * Buffer.byteLength(data));
});

test('known wrong result: #2595 — a static Italian dictionary binding is counted once', () => {
  const copy = '"città"';
  for (const map of ['{en, it}', '{en, it:it}']) {
    const source = `const en={}, it={label:${copy}}; export const a=${map}, b=${map};`;
    assert.equal(italianCopyBytes(source, { '/app/src/components/tools/hub-i18n.ts': { code: source } }, parseAst), Buffer.byteLength(copy));
  }
});

test('known wrong result: #2595 — shared bytes inside the largest public chunk retain their own budget', async () => {
  const { comparePartitions } = await import('./research-route-budget.mjs');
  const route = '/en/';
  const snapshot = (total, copy) => ({
    routes: { [route]: total }, italian: { [route]: total - 90000 },
    publicLocales: { en: { total: 90000, italian: 0 }, es: { total, italian: copy } },
  });
  const base = snapshot(100000, 40000);
  const allowances = { [route]: { bytes: 20000, italianBytes: 20000 } };
  const check = candidate => comparePartitions(base, candidate, 'true', allowances);
  check(snapshot(110000, 50000));
  assert.throws(() => check(snapshot(100000, 60001)), /Italian copy/);
  check(snapshot(100128, 40000));
  assert.throws(() => check(snapshot(100129, 40000)), /research isolation/);
  assert.throws(() => check(snapshot(110000, 40000)), /research isolation/);
});

test('known wrong result: #2595 — legacy route baselines require measuring the base revision', async () => {
  const { comparePartitions } = await import('./research-route-budget.mjs');
  assert.throws(() => comparePartitions({ routes: baseline }, { routes: baseline }), /base revision.*--update/i);
});

test('the app footprint counts a separate lazy import of the games registry and its thumbnail', () => {
  const registry = 'src/components/games/games.ts';
  const thumbnail = 'src/components/games/DiagramGameThumb.svelte';
  const files = routeChunkFiles({
    ...manifest,
    'src/App.svelte': { ...manifest['src/App.svelte'], dynamicImports: [registry] },
    [registry]: { file: 'registry.js', imports: [thumbnail] },
    [thumbnail]: { file: 'thumbnail.js', css: ['thumbnail.css'] },
  }, appRoots);
  for (const file of ['registry.js', 'thumbnail.js', 'thumbnail.css']) assert.ok(files.has(file), file);
});

test('the app footprint counts diagram game strings loaded separately from the games page loader', () => {
  const strings = 'src/components/diagram-game/strings.ts';
  const loader = 'src/components/games/load-page.ts';
  const files = routeChunkFiles({
    ...manifest,
    'src/App.svelte': { ...manifest['src/App.svelte'], dynamicImports: [loader, strings] },
    [loader]: { file: 'game-loader.js', dynamicImports: ['src/components/diagram-game/DiagramGamePage.svelte'] },
    'src/components/diagram-game/DiagramGamePage.svelte': { file: 'game.js', imports: [strings] },
    [strings]: { file: 'strings.js' },
  }, appRoots);
  assert.ok(files.has('strings.js'));
  assert.ok(!files.has('game-loader.js'));
  assert.ok(!files.has('game.js'));
});

test('known wrong result: #2595 — Italian rollout bytes cannot be spent twice', async () => {
  const { comparePartitions } = await import('./research-route-budget.mjs');
  const route = '/app/basic';
  const snapshot = copy => ({
    routes: { [route]: 10000 + copy }, italian: { [route]: copy },
    publicLocales: { 'es+it': { total: 1000 + copy, italian: copy } },
  });
  const check = growth => comparePartitions(snapshot(2000), snapshot(2000 + growth), 'true');
  const copy = routeAllowances(readFileSync(new URL('./research-route-allowances.json', import.meta.url), 'utf8'), () => true)[route].italianCopyBytes ?? 0;
  check(128 + copy);
  assert.throws(() => check(129 + copy), /research isolation/);
});

test('known wrong result: #2595 — regrouped Spanish bytes are compared with the Spanish footprint', async () => {
  const { comparePartitions } = await import('./research-route-budget.mjs');
  const route = '/en/';
  const snapshot = (spanish, group) => ({
    routes: { [route]: 90000 }, italian: { [route]: 0 },
    publicLocales: { en: { total: 90000, italian: 0 }, [group]: { total: spanish, italian: 0 } },
  });
  const check = size => comparePartitions(snapshot(10000, 'es'), snapshot(size, 'es+it'), 'true', {});
  check(10128);
  assert.throws(() => check(10129), /research isolation/);
  assert.throws(() => check(70000), /research isolation/);
});

test('known wrong result: #2595 — credits UTF-8 template text without interpolation code', () => {
  const code = 'export default {en:"hi",it:`edizione ${edition + "logic"}: città`}';
  assert.equal(italianCopyBytes(code, { '/app/src/components/tools/hub-i18n.ts': { code } }, parseAst), Buffer.byteLength('edizione : città'));
});

test('known wrong result: #2595 — rejects invalid public chunks on either side of a comparison', async () => {
  const { comparePartitions } = await import('./research-route-budget.mjs');
  const snapshot = chunk => ({ routes: baseline, italian: { '/en/': 0, '/app/basic': 0 },
    publicLocales: { en: { total: 90000, italian: 0 }, es: chunk } });
  const base = snapshot({ total: 10000, italian: 0 });
  for (const bad of [{ total: 70000 }, { total: NaN, italian: 0 }, { total: Infinity, italian: 0 },
    { total: 1, italian: -1 }, { total: 1, italian: 2 }, { total: 1.5, italian: 1 }, { total: -1, italian: 0 }]) {
    for (const mode of ['true', 'false']) {
      assert.throws(() => comparePartitions(base, snapshot(bad), mode, {}), /invalid public chunk.*es/);
      assert.throws(() => comparePartitions(snapshot(bad), base, mode, {}), /invalid public chunk.*es/);
    }
  }
  for (const italian of [0, 10000]) comparePartitions(snapshot({ total: 10000, italian }), snapshot({ total: 10000, italian }), 'true', {});
});

test('known wrong result: #2595 — missing Spanish measurement blocks a flat route total', async () => {
  const { comparePartitions } = await import('./research-route-budget.mjs');
  const en = { total: 200, italian: 0 }, es = { total: 100, italian: 0 };
  const snapshot = publicLocales => ({ routes: baseline, italian: { '/en/': 0, '/app/basic': 0 }, publicLocales });
  assert.throws(() => comparePartitions(snapshot({ en, es }), snapshot({ en }), 'true', {}), /missing.*es/);
});

test('known wrong result: #2595 — mixed chunk retains only its emitted Italian dictionary literals', () => {
  const dictionary = 'const d={label:"città"};', helper = 'const h={label:"helper"};';
  const modules = { '/app/src/lib/i18n/locales/it.ts': { code: dictionary }, 'helper.js': { code: helper } };
  assert.equal(italianCopyBytes(dictionary + helper, modules, parseAst), Buffer.byteLength('"città"'));
});

test('known wrong result: #2595 — only the exclusive Italian dynamic import earns app dictionary credit', async () => {
  const { italianAppFiles } = await import('./research-route-budget.mjs');
  const key = 'src/lib/i18n/locales/browser/it.ts';
  const graph = {
    'index.html': { file: 'entry.js', dynamicImports: ['App'] },
    App: { file: 'app.js', dynamicImports: [key, 'fr'] },
    [key]: { file: 'it.js', imports: ['dictionary'] },
    fr: { file: 'fr.js' },
    dictionary: { file: 'dictionary.js' },
  };
  assert.ok(italianAppFiles(graph).has('dictionary.js'));
  for (const consumer of ['App', 'fr', 'index.html']) {
    const eager = { ...graph, [consumer]: { ...graph[consumer], imports: ['dictionary'] } };
    assert.ok(!italianAppFiles(eager).has('dictionary.js'), consumer);
  }
});

test('known wrong result: #2595 — a new standalone locale does not inherit unused English bytes', async () => {
  const { comparePartitions } = await import('./research-route-budget.mjs');
  const en = { total: 90000, italian: 0 };
  const base = { routes: baseline, italian: { '/en/': 0, '/app/basic': 0 }, publicLocales: { en } };
  const compare = total => comparePartitions(base, { ...base, publicLocales: { en, it: { total, italian: 0 } } }, 'true', {});
  compare(128);
  assert.throws(() => compare(129), /research isolation/);
  assert.throws(() => compare(70000), /research isolation/);
});

test('known wrong result: #2595 — a static app dictionary fails even within ordinary route growth', async () => {
  const { italianAppFiles, comparePartitions } = await import('./research-route-budget.mjs');
  const key = 'src/lib/i18n/locales/browser/it.ts', route = '/app/basic';
  const base = { routes: { [route]: 90000 }, italian: { [route]: 0 }, publicLocales: {} };
  const budget = { [route]: { bytes: 3784248, italianBytes: 1337360 } };
  const compare = (imports, dynamicImports) => {
    const graph = { 'index.html': { file: 'index.js', dynamicImports: ['App'] }, App: { file: 'app.js', imports, dynamicImports }, [key]: { file: 'it.js' } };
    const files = italianAppFiles(graph);
    comparePartitions(base, { ...base, routes: { [route]: 90000 + 1337360 }, italian: { [route]: files.has('it.js') ? 1337360 : 0 } }, 'true', budget);
  };
  compare([], [key]);
  assert.throws(() => compare([key], []), /eager|static/);
});

test('known wrong result: #2595 — a locale-keyed asset configuration is ordinary code', () => {
  const code = 'export const assets={en:{image:"en.png"},it:{image:"data:image/png;base64,AA=="}}';
  assert.equal(italianCopyBytes(code, { '/app/src/config/assets.ts': { code } }, parseAst), 0);
});

test('a new public dictionary gets its measured wrapper and keys, with the ordinary growth boundary', async () => {
  const { comparePartitions } = await import('./research-route-budget.mjs');
  const { publicLoaderBytes } = await import('./italian-route-bytes.mjs');
  const code = 'const t={title:"Città"};export{t as default};';
  const copy = Buffer.byteLength('"Città"');
  const loaderBytes = publicLoaderBytes(code, parseAst);
  assert.equal(loaderBytes, Buffer.byteLength(code) - copy);
  assert.equal(publicLoaderBytes('console.log("app");' + code, parseAst), 0);
  const base = { routes: baseline, italian: { '/en/': 0, '/app/basic': 0 }, publicLocales: { en: { total: 90000, italian: 0 } } };
  const check = extra => comparePartitions(base, { ...base, publicLocales: {
    ...base.publicLocales, it: { total: copy + loaderBytes + extra, italian: copy, loaderBytes },
  } }, 'true', {});
  check(128);
  assert.throws(() => check(129), /research isolation/);
});

test('an eager app dictionary merged by the bundler still fails isolation', async () => {
  const { italianAppFiles } = await import('./research-route-budget.mjs');
  assert.throws(() => italianAppFiles({ 'index.html': { file: 'entry.js' } }, ['entry.js']), /eager/);
});

test('a route total cannot drop an offered locale dictionary', async () => {
  const { largestPublicChunk } = await import('./research-route-budget.mjs');
  const sizes = { 'es.js': 10000, 'it.js': 12000 };
  const size = file => sizes[file];
  const italian = file => (file === 'it.js' ? 3000 : 0);
  assert.deepEqual(largestPublicChunk(new Map([['es.js', 'es'], ['it.js', 'it']]), ['es', 'it'], size, italian), { total: 12000, other: 10000 });
  assert.deepEqual(largestPublicChunk(new Map([['es.js', 'es+it']]), ['es', 'it'], size, italian), { total: 10000, other: 10000 });
  assert.deepEqual(largestPublicChunk(new Map(), [], size, italian), { total: 0, other: 0 });
  assert.throws(() => largestPublicChunk(new Map(), ['es', 'it'], size, italian), /missing public dictionary chunk for es, it/);
  assert.throws(() => largestPublicChunk(new Map([['es.js', 'es']]), ['es', 'it'], size, italian), /missing public dictionary chunk for it/);
});

test('an incomplete manifest names the missing Italian dictionary entry', async () => {
  const { italianAppFiles } = await import('./research-route-budget.mjs');
  const key = 'src/lib/i18n/locales/browser/it.ts';
  assert.throws(() => italianAppFiles({ 'index.html': { file: 'entry.js', dynamicImports: ['App'] } }), /missing manifest entry App/);
  assert.throws(() => italianAppFiles({ 'index.html': { file: 'entry.js' }, [key]: { file: 'it.js', imports: ['dictionary'] } }), /missing manifest entry dictionary/);
  assert.ok(italianAppFiles({ 'index.html': { file: 'entry.js' }, [key]: { file: 'it.js' } }).has('it.js'));
});

const shippedItalian = (route, growth = 0, copy = growth) => ({
  routes: { [route]: 12000 + growth }, italian: { [route]: 2000 + copy },
  publicLocales: { 'es+it': { total: 3000 + copy, italian: 2000 + copy } },
});
const italianEntries = (route, ...entries) => routeAllowances(JSON.stringify({ routes: { [route]: entries.map(e => ({ reason: '#2613 Italian steel-check messages', module: 'src/x.ts', ...e })) } }), () => true);

test('after Italian ships, a reviewed Italian copy allowance covers its bytes and not one more', async () => {
  const { comparePartitions } = await import('./research-route-budget.mjs');
  const route = '/app/basic';
  const allowances = italianEntries(route, { bytes: 300, locale: 'it', after: 'it-shipped' });
  assert.deepEqual(allowances[route], { italianCopyBytes: 300, bytes: 300, reason: '#2613 Italian steel-check messages', modules: ['src/x.ts'] });
  const check = growth => comparePartitions(shippedItalian(route), shippedItalian(route, growth), 'true', allowances);
  check(428);
  assert.throws(() => check(429), /\/app\/basic grew: 12000 -> 12429 bytes \(428 byte tolerance, with 300 allowed for #2613/);
  const shrunk = copy => comparePartitions(shippedItalian(route), shippedItalian(route, copy - 200, copy), 'true', allowances);
  shrunk(428);
  assert.throws(() => shrunk(429), /exceeds the accepted Italian footprint by more than 428 bytes/);
});

test('an Italian copy allowance is not spent on code outside the Italian copy', async () => {
  const { comparePartitions } = await import('./research-route-budget.mjs');
  const route = '/app/basic';
  const allowances = italianEntries(route, { bytes: 300, locale: 'it', after: 'it-shipped' });
  const check = growth => comparePartitions(shippedItalian(route), shippedItalian(route, growth, 0), 'true', allowances);
  check(128);
  assert.throws(() => check(129), /grew 129 bytes outside Italian copy, 128 allowed/);
});

test('an Italian copy allowance sits beside ordinary allowances without lending them bytes', async () => {
  const { comparePartitions } = await import('./research-route-budget.mjs');
  const route = '/app/basic';
  const allowances = italianEntries(route, { bytes: 300, locale: 'it', after: 'it-shipped' }, { bytes: 500 });
  const check = (growth, copy) => comparePartitions(shippedItalian(route), shippedItalian(route, growth, copy), 'true', allowances);
  check(500 + 428, 428);
  assert.throws(() => check(500 + 429, 429), /928 byte tolerance/);
  assert.throws(() => check(629 + 299, 299), /grew 629 bytes outside Italian copy, 628 allowed/);
  assert.throws(() => check(499 + 429, 429), /more than 428 bytes/);
});

test('the pre-ship Italian rollout allowances stay zeroed once Italian ships', async () => {
  const { comparePartitions } = await import('./research-route-budget.mjs');
  const route = '/app/basic';
  const preShip = italianEntries(route, { bytes: 300, locale: 'it' });
  assert.deepEqual(preShip[route], { italianBytes: 300, bytes: 300, reason: '#2613 Italian steel-check messages', modules: ['src/x.ts'] });
  const check = (growth, allowances) => comparePartitions(shippedItalian(route), shippedItalian(route, growth), 'true', allowances);
  check(128, preShip);
  assert.throws(() => check(129, preShip), /grew: 12000 -> 12129 bytes \(128 byte tolerance, with 0 allowed/);
  const shrunk = (copy, allowances) => comparePartitions(shippedItalian(route), shippedItalian(route, copy - 200, copy), 'true', allowances);
  shrunk(128, preShip);
  assert.throws(() => shrunk(129, preShip), /exceeds the accepted Italian footprint by more than 128 bytes/);
});

test('the checked-in #2595 Italian rollout allowances grant nothing once Italian ships', async () => {
  const { comparePartitions, ITALIAN_SHIPPED } = await import('./research-route-budget.mjs');
  const text = readFileSync(new URL('./research-route-allowances.json', import.meta.url), 'utf8');
  const rollout = Object.entries(JSON.parse(text).routes)
    .map(([route, list]) => [route, list.filter(a => a.locale === 'it' && /^#2595\b/.test(a.reason))])
    .filter(([, list]) => list.length);
  assert.ok(rollout.some(([route]) => route === '/app/basic'));
  const shipped = routeAllowances(text, () => true);
  for (const [route, list] of rollout) {
    for (const entry of list) assert.notEqual(entry.after, ITALIAN_SHIPPED, `${route}: ${entry.reason}`);
    const postShip = JSON.parse(text).routes[route].filter(a => a.after === ITALIAN_SHIPPED).reduce((total, a) => total + a.bytes, 0);
    assert.equal(shipped[route].italianCopyBytes ?? 0, postShip, route);
    const only = routeAllowances(JSON.stringify({ routes: { [route]: list } }), () => true);
    const check = growth => comparePartitions(shippedItalian(route), shippedItalian(route, growth), 'true', only);
    check(128);
    assert.throws(() => check(129), /exceeds the accepted Italian footprint by more than 128 bytes|128 byte tolerance, with 0 allowed/, route);
    const shrunk = copy => comparePartitions(shippedItalian(route), shippedItalian(route, copy - 200, copy), 'true', only);
    shrunk(128);
    assert.throws(() => shrunk(129), /exceeds the accepted Italian footprint by more than 128 bytes/, route);
  }
});

test('Italian copy split between the route and a public dictionary is counted once against the allowance', async () => {
  const { comparePartitions } = await import('./research-route-budget.mjs');
  const route = '/app/basic';
  const allowances = italianEntries(route, { bytes: 300, locale: 'it', after: 'it-shipped' });
  const snapshot = (routeCopy, publicCopy) => ({
    routes: { [route]: 12000 + routeCopy }, italian: { [route]: 2000 + routeCopy },
    publicLocales: { en: { total: 90000, italian: 0 }, 'es+it': { total: 3000 + publicCopy, italian: 2000 + publicCopy } },
  });
  const check = (routeCopy, publicCopy) => comparePartitions(snapshot(0, 0), snapshot(routeCopy, publicCopy), 'true', allowances);
  check(214, 214);
  check(428, 0);
  assert.throws(() => check(214, 215), /\/app\/basic: research isolation: es exceeds the accepted Italian footprint by more than 428 bytes/);
});

test('without an Italian copy allowance a shipped base keeps the 128-byte Italian boundary', async () => {
  const { comparePartitions } = await import('./research-route-budget.mjs');
  const route = '/app/basic';
  const check = growth => comparePartitions(shippedItalian(route), shippedItalian(route, growth), 'true', {});
  check(128);
  assert.throws(() => check(129), /\/app\/basic grew: 12000 -> 12129 bytes \(128 byte tolerance, research isolation/);
  const shrunk = copy => comparePartitions(shippedItalian(route), shippedItalian(route, copy - 200, copy), 'true', {});
  shrunk(128);
  assert.throws(() => shrunk(129), /\/app\/basic: research isolation: es exceeds the accepted Italian footprint by more than 128 bytes/);
});

test('an Italian copy allowance needs Italian and a base that already ships it', async () => {
  const { comparePartitions } = await import('./research-route-budget.mjs');
  const route = '/app/basic';
  for (const bad of [{ bytes: 300, after: 'it-shipped' }, { bytes: 300, locale: 'hu', after: 'it-shipped' }, { bytes: 300, locale: 'it', after: 'shipped' }, { bytes: 300, locale: 'it', after: '' }]) {
    assert.throws(() => italianEntries(route, bad), /invalid route allowance.*it-shipped/);
  }
  const allowances = italianEntries(route, { bytes: 300, locale: 'it', after: 'it-shipped' });
  const unshipped = { routes: { [route]: 12000 }, italian: { [route]: 0 }, publicLocales: { en: { total: 90000, italian: 0 }, es: { total: 1000, italian: 0 } } };
  assert.throws(() => comparePartitions(unshipped, unshipped, 'true', allowances), /needs a base that ships Italian/);
});
