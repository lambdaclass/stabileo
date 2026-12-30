/**
 * The blog's content model.
 *
 * A post is structured data, not a string of HTML. Two reasons, and both are
 * about the same thing — a post has to exist in three languages:
 *
 *  - A translator edits sentences, not markup. Handing them a paragraph at a
 *    time means a Portuguese post cannot end up with an unclosed tag or a lost
 *    table row, and a missing translation is a missing field the tests can see
 *    rather than a page that renders half in English.
 *  - Nothing here is ever passed to `{@html}`. The renderer maps each block to
 *    an element, so a post cannot inject markup into the page even by accident.
 *
 * The block set is deliberately small. It covers what an engineering article
 * needs — prose, headings, lists, a pull quote, a table of numbers — and
 * stops. A post that wants something else is a reason to add a block kind
 * here, with a renderer and a test, not a reason to reach for raw HTML.
 */
import { PUBLIC_LOCALES, type PublicLocale } from '../i18n/store.svelte';
import { BASE_LOCALES } from './base-locales';
import { addTranslations, blogLocaleArrived, offersTranslation } from './translations.svelte';
import type { AreaGroup, CoverageArea } from '../coverage/types';

export type Block =
  /** `id` names the heading, so that a link in the page can lead to it. */
  | { k: 'h'; t: string; id?: string }
  | { k: 'p'; t: string }
  | { k: 'ul'; items: string[] }
  | { k: 'ol'; items: string[] }
  | { k: 'quote'; t: string }
  /** An aside: a caveat, a definition, something set apart from the argument. */
  | { k: 'note'; t: string }
  /** `text`: every cell is a phrase, set as prose rather than as a figure. */
  | { k: 'table'; caption: string; head: string[]; rows: string[][]; text?: boolean }
  /** `src` is the file stem under public/photos, committed at 800 and 1600 px in AVIF and WebP; `w`/`h` are the larger file's pixels. */
  | { k: 'photo'; src: string; w: number; h: number; alt: string; caption: string }
  /**
   * A short silent clip that loops like a GIF: `src` is the file stem under
   * public/videos, committed as `<src>.mp4` (H.264, no audio track) with its
   * first view as `<src>-poster.webp`; `w`/`h` are the clip's pixels. Readers
   * who ask for reduced motion get the poster and the player's controls.
   */
  | { k: 'video'; src: string; w: number; h: number; alt: string; caption: string }
  /**
   * The editor, running on the model the passage is about. `query` is the
   * argument list for /app/basic; `label` says what the reader is opening.
   * It renders as a placeholder until clicked — see PostEmbed.svelte.
   */
  | { k: 'embed'; query: string; label: string; mode?: 'basic' | 'pro' }
  /** The live panel of what Stabileo covers, counted from its registries at build time. `units` carry `{n}`. */
  | { k: 'coverage'; labels: { groups: Record<AreaGroup, string>; areas: Record<CoverageArea, string>; units: Record<CoverageArea, Partial<Record<Intl.LDMLPluralRule, string>> & { one: string; other: string }>; available: string; review: string; planned: string; none: string; map: string; mapNote: string; verifiedShare: string; states: Record<'verified' | 'partial' | 'incomplete' | 'outdated', string> } }
  /** A link that opens the editor on a model in a new tab: `/app/<mode>?<query>`. */
  | { k: 'app'; query: string; label: string; t: string; mode?: 'basic' | 'pro' }
  /**
   * A pointer to another post. `t` is the sentence that says why the reader
   * would follow it; the target's title is looked up in the reader's language
   * and rendered as a real, crawlable link.
   *
   * It exists because no post linked to any other: each one competed alone,
   * reachable only from the index. Posts on neighbouring questions that point
   * at each other are how a reader — and a crawler — finds the next one.
   */
  /** A slug that starts with `/` names a standing page (`pages/`) instead of a post. */
  | { k: 'link'; slug: string; t: string }
  /**
   * A pointer to a document outside the blog: an advisory's full text, a
   * verification report, an issue. `t` says why the reader would follow it;
   * `label` is the link text. Only the project's own repository is allowed
   * (the content test enforces it), so a post cannot send readers anywhere
   * we do not publish.
   */
  | { k: 'ext'; href: string; label: string; t: string }
  /**
   * The regional glossary explorer: the reader picks a language and gets, per concept, the term each
   * country uses. `t` introduces it; the other fields are its labels in the post's language.
   */
  | { k: 'glossary'; t: string; main: string; secondary: string; concept: string; sources: string; words: string; suggest: string; codes: string; site: string }
  /** What an engineer asks an assistant, what comes back, and the figures of the answer: `[value, what it is]`. */
  | { k: 'ask'; t: string; answer: string; figures: [string, string][]; shot?: { base: string; w: number; h: number; alt: string } }
  /** How each assistant installs Stabileo MCP; the commands are in lib/mcp-install.ts. */
  | { k: 'install'; labels: InstallLabels }
  /** `base` must exist under /screenshots as -800/-1600 .avif and .webp; `w`/`h` are the 1600 file's pixels. */
  | { k: 'img'; base: string; w: number; h: number; alt: string; caption: string; cutout?: true };

export type InstallLabels = { desktop: string[]; download: string; terminal: string; cursor: string; file: string; copy: string; copied: string; check: string; other: string; otherText: string };

export type Localized<T> = Record<(typeof BASE_LOCALES)[number], T> & Partial<Record<PublicLocale, T>>;

export function inLocale<T>(texts: Localized<T>, locale: PublicLocale): T {
  const awaited = offersTranslation(texts, locale) && !blogLocaleArrived(locale);
  return (awaited ? undefined : texts[locale]) ?? texts.en;
}

export function writtenIn(texts: Localized<unknown>): PublicLocale[] {
  return PUBLIC_LOCALES.filter((l) => texts[l] || offersTranslation(texts, l));
}

export { addTranslations };

/** One post in one language. */
export type PostBody = {
  title: string;
  /** One or two sentences. The index card and the meta description use it. */
  excerpt: string;
  blocks: Block[];
};

export type Post = {
  /**
   * The URL segment, and the same in every language: `/blog/<slug>`. A link
   * that changes when the reader changes language is a link that breaks when
   * it is shared, so the slug is English and stable even on the Spanish page.
   */
  slug: string;
  /** ISO date (YYYY-MM-DD). Publication, not last edit. */
  date: string;
  /**
   * ISO date of the last substantive edit, when there was one after publication: search engines
   * read it as `dateModified` / `article:modified_time`, and the sitemap as the page's lastmod.
   */
  updated?: string;
  /**
   * Where the post sits in the series, lowest first. NOT the date.
   *
   * The index used to sort newest-first, which is right for a blog that
   * accumulates and wrong for four posts that build on each other: the one
   * that frames the whole argument is the oldest, so recency order buried it
   * at the bottom and opened with the most specialised piece instead.
   *
   * The dates still run in the same direction, so nothing looks shuffled —
   * this is what decides, and the dates are free to stop agreeing later.
   */
  order: number;
  /** People, not dictionary keys — names are not translated. */
  authors: string[];
  /** `blog.tag.*` dictionary keys, so the tags themselves translate. */
  tagKeys: string[];
  /**
   * The post's card picture: the stem of one of its own picture blocks, or a 1600×1000 cover of its
   * own under /screenshots (`shot`, with a `<shot>-dark` twin for the dark theme). Without it, its first picture.
   */
  cover?: string | { shot: string };
  i18n: Localized<PostBody>;
};

/**
 * Every word the post renders, for the reading-time estimate.
 *
 * A link block renders its lead and the target post's title; the title lives
 * in the other post, so the caller resolves it (`postReadingMinutes` does).
 */
export function wordCount(body: PostBody, linkTitle?: (slug: string) => string | undefined): number {
  const parts: string[] = [body.title, body.excerpt];
  for (const b of body.blocks) {
    if (b.k === 'link') parts.push(b.t, linkTitle?.(b.slug) ?? '');
    else if (b.k === 'ext' || b.k === 'app') parts.push(b.t, b.label);
    else if (b.k === 'p' || b.k === 'h' || b.k === 'quote' || b.k === 'note') parts.push(b.t);
    else if (b.k === 'glossary') parts.push(b.t);
    else if (b.k === 'ul' || b.k === 'ol') parts.push(...b.items);
    else if (b.k === 'embed') parts.push(b.label);
    else if (b.k === 'img') parts.push(b.caption);
    else if (b.k === 'photo' || b.k === 'video') parts.push(b.caption);
    else if (b.k === 'coverage') parts.push(...Object.values(b.labels.areas));
    else if (b.k === 'ask') parts.push(b.t, b.answer, ...b.figures.flat());
    else if (b.k === 'install') parts.push(...b.labels.desktop);
    else parts.push(b.caption, ...b.head, ...b.rows.flat());
  }
  const text = parts.join(' ');
  const han = text.match(/\p{Script=Han}/gu)?.length ?? 0;
  const words = text.replace(/\p{Script=Han}+/gu, ' ').split(/\s+/).filter(Boolean).length;
  return (VIETNAMESE.test(text) ? Math.round(words / VI_SYLLABLES_PER_WORD) : words) + Math.round(han / HAN_PER_WORD);
}

const HAN_PER_WORD = 2;
/** Vietnamese writes every syllable apart; an English word takes about one and a half of them. */
const VI_SYLLABLES_PER_WORD = 1.5;
const VIETNAMESE = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;

/** Reading time in whole minutes, never zero. 200 wpm, the usual estimate. */
export function readingMinutes(body: PostBody, linkTitle?: (slug: string) => string | undefined): number {
  return Math.max(1, Math.round(wordCount(body, linkTitle) / 200));
}
