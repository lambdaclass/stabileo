import { afterEach, expect, it } from 'vitest';
import { render } from 'svelte/server';
import LandingAi from '../LandingAi.svelte';
import LandingVerification from '../LandingVerification.svelte';
import { aiTranslations } from '../ai-translations';
import { publishedLocale } from '../../../lib/i18n/published';
import { PUBLIC_LOCALES, ensurePublicLocale, publicI18n, setLocale, tPublic, type PublicLocale } from '../../../lib/i18n/store.svelte';

const original = publicI18n.locale;
afterEach(() => setLocale(original));

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const bare = (html: string) => html.replace(/<!--[\s\S]*?-->/g, '').replace(/ class="svelte-[a-z0-9]+"/g, '').replace(/ svelte-[a-z0-9]+/g, '');
const paperLink = (html: string, locale: PublicLocale) => [...html.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/g)].map(([a]) => a).filter((a) => a.includes(`href="/${publishedLocale('/paper', locale)}/paper/"`));

it('links the JAIE 2026 paper from the AI section, below the status note, in every language', async () => {
  for (const locale of PUBLIC_LOCALES) {
    await ensurePublicLocale(locale);
    setLocale(locale);
    const html = bare(render(LandingAi).body);
    const links = paperLink(html, locale);
    expect(links, locale).toHaveLength(1);
    expect(links[0], locale).toContain('class="link-arrow"');
    expect(links[0], locale).toContain(`>${escape(aiTranslations[locale]['landingAi.aiPaper'])}</a>`);
    expect(html.indexOf('class="ai-paper-link"'), locale).toBeGreaterThan(html.indexOf('class="mode-note"'));
  }
});

it('links the JAIE 2026 paper from the verification section, after Research, in every language', async () => {
  for (const locale of PUBLIC_LOCALES) {
    await ensurePublicLocale(locale);
    setLocale(locale);
    const html = bare(render(LandingVerification).body);
    const links = paperLink(html, locale);
    expect(links, locale).toHaveLength(1);
    expect(links[0], locale).toContain(`>${escape(tPublic('landing.navPaper'))} · JAIE 2026</a>`);
    const research = `href="/${publishedLocale('/research', locale)}/research/"`;
    expect(html.indexOf(research), locale).toBeGreaterThan(-1);
    expect(html.indexOf(links[0]), locale).toBeGreaterThan(html.indexOf(research));
  }
});
