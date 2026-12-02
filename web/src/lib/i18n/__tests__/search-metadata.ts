import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import toolReviews from '../../../../../research/tools/batches/VALIDATION.json';
import { TOOLS, findTool, toolLastmod } from '../../../components/tools/registry';
import { buildPublicFeatures } from '../../../../scripts/build-public-features';
import { isMainToolPath } from '../../../lib/main-tool-routes';
import { EXPERIMENTS } from '../../../components/research/experiments';
import { STABILEO_PAPER_PATHS } from '../../research/stabileo-paper-pages';
import { RESEARCH_SECTION_PATHS } from '../../../components/research/locales';
import { webpSize } from '../../../../scripts/research-card';
import { displayWidth as width } from './display-width';

const ORIGIN = 'https://stabileo.com';
const ORGANIZATION = 'https://stabileo.com/#organization';
const WEBSITE = 'https://stabileo.com/#website';
const ERGODIC = 'https://ergodicgroup.com/#organization';
const LAMBDACLASS = 'https://lambdaclass.com/#organization';

type Node = Record<string, unknown>;
type Page = { url: string; locale: string; path: string; html: string; head: string; body: string };

const decode = (s: string) =>
  s.replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const stripTags = (s: string) => decode(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

function graphOf(page: Page): Node[] {
  return [...page.html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(([, json]) => {
    const parsed = JSON.parse(json) as Node;
    return (parsed['@graph'] as Node[] | undefined) ?? [parsed];
  });
}

function walk(value: unknown, visit: (node: Node) => void) {
  if (Array.isArray(value)) value.forEach((v) => walk(v, visit));
  else if (value && typeof value === 'object') {
    visit(value as Node);
    Object.values(value).forEach((v) => walk(v, visit));
  }
}

const types = (node: Node) => ([] as unknown[]).concat(node['@type'] ?? []);
const isA = (node: Node, type: string) => types(node).includes(type);
const idOf = (value: unknown) => (value && typeof value === 'object' ? (value as Node)['@id'] : undefined);

/** The checks every page in the sitemap must pass for search engines, run over a prerendered build in `dist`. */
export function searchMetadataSuite(dist: string) {
  describe('search metadata', () => {
    let cache: Page[] | undefined;
    const pages = (): Page[] =>
      (cache ??= [...readFileSync(join(dist, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => {
        const [, locale, rest] = new URL(url).pathname.match(/^\/([a-z]{2})(\/.*)$/)!;
        const html = readFileSync(join(dist, new URL(url).pathname, 'index.html'), 'utf8');
        return {
          url,
          locale,
          path: rest === '/' ? '/' : rest.replace(/\/$/, ''),
          html,
          head: html.split('</head>')[0],
          body: html.match(/<div id="prerender">([\s\S]*)<div id="app">/)?.[1] ?? '',
        };
      }));
    const ownPages = () => pages().filter((p) => !p.path.startsWith('/research'));
    const title = (p: Page) => decode(p.head.match(/<title>([^<]*)<\/title>/)?.[1] ?? '');
    const description = (p: Page) => decode(p.head.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '');
    const h1 = (p: Page) => stripTags(p.body.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? '');
    const report = (problems: string[]) => problems.join('\n');

    it('gives every page one title and one description of a length a result page shows', () => {
      const problems = ownPages().flatMap((p) => {
        const out: string[] = [];
        if ((p.head.match(/<title>/g) ?? []).length !== 1) out.push(`${p.url}: ${(p.head.match(/<title>/g) ?? []).length} <title> elements`);
        if ((p.head.match(/<meta name="description"/g) ?? []).length !== 1) out.push(`${p.url}: not exactly one meta description`);
        // Measured in the width a result page gives it: a Chinese character takes the room of two Latin letters.
        const t = width(title(p)), d = width(description(p));
        if (t < 25 || t > 120) out.push(`${p.url}: title is ${t} characters wide: ${title(p)}`);
        if (d < 90 || d > 300) out.push(`${p.url}: description is ${d} characters wide: ${description(p)}`);
        return out;
      });
      expect(problems, report(problems)).toEqual([]);
    });

    it('never repeats a title or a description within a language', () => {
      const problems: string[] = [];
      for (const read of [title, description]) {
        const seen = new Map<string, string>();
        for (const p of pages()) {
          const key = `${p.locale}\n${read(p)}`;
          if (seen.has(key)) problems.push(`${p.url} repeats ${seen.get(key)}: ${read(p)}`);
          else seen.set(key, p.url);
        }
      }
      expect(problems, report(problems)).toEqual([]);
    });

    it('titles each translated page in its own language', () => {
      const english = new Map(pages().filter((p) => p.locale === 'en').map((p) => [p.path, title(p)]));
      const problems = ownPages()
        .filter((p) => p.locale !== 'en' && english.get(p.path) === title(p))
        .map((p) => `${p.url} keeps the English title: ${title(p)}`);
      expect(problems, report(problems)).toEqual([]);
    });

    it('ships JSON-LD that parses and refers only to nodes it defines', () => {
      const problems = pages().flatMap((p) => {
        let graph: Node[];
        try {
          graph = graphOf(p);
        } catch (e) {
          return [`${p.url}: JSON-LD does not parse (${(e as Error).message})`];
        }
        if (graph.length === 0) return [`${p.url}: no JSON-LD`];
        if (p.path.startsWith('/research')) return [];
        const defined = new Set<unknown>();
        const referenced = new Set<unknown>();
        walk(graph, (n) => (Object.keys(n).length === 1 && '@id' in n ? referenced : defined).add(n['@id']));
        return [...referenced].filter((id) => !defined.has(id)).map((id) => `${p.url}: refers to ${id} without defining it`);
      });
      expect(problems, report(problems)).toEqual([]);
    });

    it('names Stabileo, Ergodic Group as its publisher and LambdaClass as its developer on every page', () => {
      const problems = pages().flatMap((p) => {
        const graph = graphOf(p);
        const out: string[] = [];
        const org = graph.find((n) => n['@id'] === ORGANIZATION);
        if (!org || !isA(org, 'Organization')) out.push(`${p.url}: no Stabileo Organization`);
        else if (idOf(org.parentOrganization) !== ERGODIC) out.push(`${p.url}: the Organization is not part of Ergodic Group`);
        const site = graph.find((n) => n['@id'] === WEBSITE);
        if (!site || idOf(site.publisher) !== ERGODIC) out.push(`${p.url}: no WebSite published by Ergodic Group`);
        if (!graph.some((n) => n['@id'] === LAMBDACLASS && n.name === 'LambdaClass')) out.push(`${p.url}: LambdaClass is not credited`);
        return out;
      });
      expect(problems, report(problems)).toEqual([]);
    });

    it('positions Stabileo as open-source structural engineering software, its AI as in development', () => {
      const positioning: Record<string, string[]> = {
        en: ['open-source structural engineering software'],
        es: ['software de ingeniería estructural de código abierto'],
        pt: ['software de engenharia estrutural de código aberto'],
        de: ['quelloffene', 'software für die tragwerksplanung'],
        fr: ['logiciel open source d’ingénierie des structures'],
        tr: ['açık kaynaklı yapı mühendisliği yazılımı'],
        hu: ['nyílt forráskódú szerkezettervező szoftver'],
        it: ['open source', 'ingegneria strutturale'],
        zh: ['开源结构工程软件'],
        nl: ['open-source constructiesoftware'],
        ru: ["для расчёта конструкций", "открытым исходным кодом"],
        id: ["perangkat lunak", "struktur sumber terbuka"],
        ja: ["オープンソースの構造", "ソフトウェア"],
        vi: ["phần mềm kỹ thuật kết cấu mã nguồn mở"],
        ko: ["오픈 소스 구조공학 소프트웨어"],
        pl: ['otwartoźródłow', 'oprogramowani', 'konstrukcji'],
      };
      const aiInDevelopment: Record<string, string> = {
        en: 'AI assistant in development',
        es: 'asistente de IA en desarrollo',
        pt: 'assistente de IA em desenvolvimento',
        de: 'KI-Assistent in Entwicklung',
        fr: 'assistant IA en développement',
        tr: 'geliştirilmekte olan yapay zekâ asistanı',
        hu: 'AI-asszisztens fejlesztés alatt áll',
        it: 'Assistente AI in sviluppo',
        zh: 'AI 助手开发中',
        nl: 'AI-assistent in ontwikkeling',
        ru: 'ИИ-ассистент в разработке',
        id: 'Asisten AI dalam pengembangan',
        ja: 'AI アシスタントは開発中',
        vi: 'Trợ lý AI đang phát triển',
        ko: 'AI 어시스턴트 개발 중',
        pl: 'AI w przygotowaniu',
      };
      const problems = ownPages()
        .filter((p) => p.path === '/' || p.path === '/tools')
        .flatMap((p) => {
          const out: string[] = [];
          const text = p.path === '/' ? title(p) : description(p);
          if (!positioning[p.locale].every((words) => text.toLocaleLowerCase(p.locale).includes(words))) out.push(`${p.url}: "${text}" does not say "${positioning[p.locale].join(' … ')}"`);
          if (p.path === '/') {
            if (!description(p).includes(aiInDevelopment[p.locale])) out.push(`${p.url}: the description does not say the AI assistant is in development`);
            if (/Claude|OpenAI/.test(description(p))) out.push(`${p.url}: the description offers an AI provider key, which the app does not take yet`);
            for (const tag of ['og:title', 'twitter:title']) {
              if (decode(p.head.match(new RegExp(`(?:property|name)="${tag}" content="([^"]*)"`))?.[1] ?? '') !== title(p)) out.push(`${p.url}: ${tag} is not the title`);
            }
            const app = graphOf(p).find((n) => isA(n, 'SoftwareApplication'));
            if (app?.applicationCategory !== 'EngineeringApplication' || !String(app?.license).includes('agpl') || app?.sameAs !== 'https://github.com/lambdaclass/stabileo') {
              out.push(`${p.url}: the SoftwareApplication lacks its category, licence or repository`);
            }
          }
          return out;
        });
      expect(problems, report(problems)).toEqual([]);
    });

    it('describes the software honestly: free, offered at no price, from Ergodic Group, built by LambdaClass', () => {
      const problems = ownPages().flatMap((p) =>
        graphOf(p)
          .filter((n) => isA(n, 'SoftwareApplication') || isA(n, 'WebApplication'))
          .flatMap((app) => {
            const out: string[] = [];
            const offers = ([] as Node[]).concat((app.offers as Node[] | undefined) ?? []);
            if (offers.length === 0) out.push(`${p.url}: ${app.name} states no offer`);
            for (const o of offers) if (o.price !== '0') out.push(`${p.url}: ${app.name} states a price of ${o.price}`);
            if (app.isAccessibleForFree !== true) out.push(`${p.url}: ${app.name} is not marked free`);
            if (idOf(app.publisher) !== ERGODIC) out.push(`${p.url}: ${app.name} is not published by Ergodic Group`);
            if (idOf(app.author) !== LAMBDACLASS) out.push(`${p.url}: ${app.name} is not credited to LambdaClass`);
            return out;
          }),
      );
      expect(problems, report(problems)).toEqual([]);
    });

    it('gives every page below the landing a breadcrumb that ends at itself', () => {
      const problems = ownPages()
        .filter((p) => p.path !== '/')
        .flatMap((p) => {
          const crumbs = graphOf(p).find((n) => isA(n, 'BreadcrumbList'));
          const items = (crumbs?.itemListElement as Node[] | undefined) ?? [];
          if (items.length < 2) return [`${p.url}: no breadcrumb`];
          const out: string[] = [];
          if (items[0].item !== `${ORIGIN}/${p.locale}/`) out.push(`${p.url}: breadcrumb starts at ${items[0].item}`);
          if (items.at(-1)!.item !== p.url) out.push(`${p.url}: breadcrumb ends at ${items.at(-1)!.item}`);
          if (items.some((item, i) => item.position !== i + 1 || !item.name)) out.push(`${p.url}: breadcrumb items are unnumbered or unnamed`);
          return out;
        });
      expect(problems, report(problems)).toEqual([]);
    });

    it('states each calculator as a free web application named in its title, linked from every other calculator', () => {
      const tools = ownPages().filter((p) => p.path.startsWith('/tools/'));
      expect(tools.length).toBeGreaterThan(0);
      const problems = tools.flatMap((p) => {
        const out: string[] = [];
        const name = h1(p);
        if (!title(p).toLowerCase().includes(name.toLowerCase())) out.push(`${p.url}: the title "${title(p)}" does not name the calculator "${name}"`);
        const app = graphOf(p).find((n) => isA(n, 'WebApplication'));
        if (!app) return [...out, `${p.url}: no WebApplication`];
        if (app['@id'] !== `${p.url}#calculator`) out.push(`${p.url}: WebApplication @id is ${app['@id']}`);
        if (app.url !== p.url) out.push(`${p.url}: WebApplication url is ${app.url}`);
        if (app.name !== name) out.push(`${p.url}: WebApplication is named "${app.name}", the page "${name}"`);
        if (app.description !== description(p)) out.push(`${p.url}: WebApplication description differs from the meta description`);
        if (app.inLanguage !== p.locale) out.push(`${p.url}: WebApplication inLanguage is ${app.inLanguage}`);
        if (app.applicationCategory !== 'EngineeringApplication') out.push(`${p.url}: WebApplication category is ${app.applicationCategory}`);
        if ('sameAs' in app) out.push(`${p.url}: the calculator claims to be the same thing as ${JSON.stringify(app.sameAs)}`);
        if (idOf(app.isPartOf) !== 'https://stabileo.com/#software') out.push(`${p.url}: the calculator is not part of Stabileo`);
        if (!graphOf(p).some((n) => isA(n, 'SoftwareApplication') && n['@id'] === 'https://stabileo.com/#software')) out.push(`${p.url}: the Stabileo node the calculator is part of is not on the page`);
        for (const other of tools.filter((o) => o.locale === p.locale && o !== p)) {
          if (!p.body.includes(`href="${new URL(other.url).pathname}"`)) out.push(`${p.url} does not link ${other.url}`);
        }
        return out;
      });
      expect(problems, report(problems)).toEqual([]);
    });

    it('lists every calculator from the tools index', () => {
      const problems = ownPages()
        .filter((p) => p.path === '/tools')
        .flatMap((p) => {
          const list = graphOf(p).find((n) => isA(n, 'ItemList'));
          const listed = new Set(((list?.itemListElement as Node[] | undefined) ?? []).map((i) => i.url));
          return ownPages()
            .filter((t) => t.locale === p.locale && t.path.startsWith('/tools/'))
            .filter((t) => !listed.has(t.url) || !p.body.includes(`href="${new URL(t.url).pathname}"`))
            .map((t) => `${p.url} does not list ${t.url}`);
        });
      expect(problems, report(problems)).toEqual([]);
    });

    it('dates the blog index by its newest post and each tool by its latest review or stated change, not by the build', () => {
      const lastmod = new Map(
        [...readFileSync(join(dist, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)].map(([, url, day]) => [url, day]),
      );
      const reviewed = (path: string) => path === '/tools'
        ? TOOLS.filter(tool => buildPublicFeatures().tools || isMainToolPath(`/tools/${tool.id}`)).map((tool) => toolLastmod(tool, toolReviews.batches)).sort().at(-1)
        : toolLastmod(findTool(path)!, toolReviews.batches);
      const problems = ownPages().flatMap((p) => {
        const day = lastmod.get(p.url);
        if (p.path === '/blog') {
          const newest = ownPages().filter((o) => o.path.startsWith('/blog/')).map((o) => lastmod.get(o.url)!).sort().at(-1);
          return day === newest ? [] : [`${p.url}: lastmod ${day}, newest post ${newest}`];
        }
        if (p.path.startsWith('/tools')) return day === reviewed(p.path) ? [] : [`${p.url}: lastmod ${day}, latest review ${reviewed(p.path)}`];
        return [];
      });
      expect(problems, report(problems)).toEqual([]);
    });

    it('states the paper as a scholarly article with its authors', () => {
      const papers = ownPages().filter((p) => p.path === '/paper');
      expect(papers.length).toBeGreaterThan(0);
      const problems = papers.flatMap((p) => {
        const article = graphOf(p).find((n) => isA(n, 'ScholarlyArticle'));
        if (!article) return [`${p.url}: no ScholarlyArticle`];
        const authors = ([] as Node[]).concat((article.author as Node[] | undefined) ?? []);
        const out: string[] = [];
        if (article.headline !== h1(p).replace(/\*$/, '')) out.push(`${p.url}: headline "${article.headline}" is not the paper's title "${h1(p)}"`);
        if (authors.length === 0 || authors.some((a) => !a.name)) out.push(`${p.url}: no named authors`);
        if (article.inLanguage !== 'en') out.push(`${p.url}: the paper is in English, not ${article.inLanguage}`);
        return out;
      });
      expect(problems, report(problems)).toEqual([]);
    });

    it('cards each research page with its own raster thumbnail at its real size, and the rest with the site card', () => {
      const meta = (p: Page, prop: string) => decode(p.head.match(new RegExp(`(?:property|name)="${prop}" content="([^"]*)"`))?.[1] ?? '');
      const research = pages().filter((p) => p.path.startsWith('/research/'));
      expect(research.length).toBeGreaterThan(0);
      let own = 0;
      const problems = research.flatMap((p) => {
        const experiment = EXPERIMENTS.find((e) => e.path === p.path);
        if (!experiment && !STABILEO_PAPER_PATHS.includes(p.path) && !RESEARCH_SECTION_PATHS.includes(p.path)) return [`${p.url}: no experiment`];
        const out: string[] = [];
        if (!experiment?.thumbnail.endsWith('.webp')) {
          if (meta(p, 'og:image') !== `${ORIGIN}/og/stabileo-social.png`) out.push(`${p.url}: a vector thumbnail must leave the site card, got ${meta(p, 'og:image')}`);
          return out;
        }
        own++;
        const file = readFileSync(join(dist, experiment.thumbnail));
        const size = webpSize(file);
        if (meta(p, 'og:image') !== `${ORIGIN}/${experiment.thumbnail}` || meta(p, 'twitter:image') !== meta(p, 'og:image')) out.push(`${p.url}: og/twitter image is ${meta(p, 'og:image')}`);
        if (meta(p, 'og:image:type') !== 'image/webp') out.push(`${p.url}: og:image:type is ${meta(p, 'og:image:type')}`);
        if (meta(p, 'og:image:width') !== String(size.width) || meta(p, 'og:image:height') !== String(size.height)) out.push(`${p.url}: declared ${meta(p, 'og:image:width')}x${meta(p, 'og:image:height')}, file is ${size.width}x${size.height}`);
        if (meta(p, 'og:image:alt') !== experiment.thumbnailAlt) out.push(`${p.url}: og:image:alt is "${meta(p, 'og:image:alt')}"`);
        return out;
      });
      expect(own).toBeGreaterThan(0);
      expect(problems, report(problems)).toEqual([]);
      const landing = pages().find((p) => p.path === '/' && p.locale === 'en')!;
      expect([meta(landing, 'og:image'), meta(landing, 'og:image:type'), meta(landing, 'og:image:width'), meta(landing, 'og:image:height')])
        .toEqual([`${ORIGIN}/og/stabileo-social.png`, 'image/png', '1200', '630']);
    });
  });
}
