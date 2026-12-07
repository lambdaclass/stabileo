import { afterEach, expect, it } from 'vitest';
import { render } from 'svelte/server';
import PaperPage from '../PaperPage.svelte';
import { ps } from '../i18n';
import { publishedLocale } from '../../../lib/i18n/published';
import { PUBLIC_LOCALES, publicI18n, setLocale } from '../../../lib/i18n/store.svelte';

const original = publicI18n.locale;
afterEach(() => setLocale(original));

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

it('sends the reader on to the 19 Stabileo papers and to the JAIE 2026 talk notes, in every language', () => {
  for (const locale of PUBLIC_LOCALES) {
    setLocale(locale);
    const s = ps();
    const html = render(PaperPage).body.replace(/<!--[\s\S]*?-->/g, '').replace(/ class="svelte-[a-z0-9]+"/g, '');
    const strip = html.match(/<p class="pp-more">([\s\S]*?)<\/p>/)![1];
    expect(html.indexOf('<p class="pp-more">'), locale).toBeGreaterThan(html.indexOf('</article>'));
    expect(strip, locale).toMatch(new RegExp(`<a [^>]*href="/${publishedLocale('/research', locale)}/research/#stabileo-research"[^>]*>${escape(s.more)} →</a>`));
    const talk = '/blog/jaie-2026-talk';
    expect(strip, locale).toMatch(new RegExp(`<a [^>]*href="/${publishedLocale(talk, locale)}${talk}/"[^>]*>${escape(s.talk)} →</a>`));
    expect(strip, locale).toMatch(new RegExp(`<a [^>]*href="/${publishedLocale('/autoresearch', locale)}/autoresearch/"[^>]*>${escape(s.autoresearch)} →</a>`));
    expect(html, locale).toContain('class="pp-crumb"');
    expect(html, locale).toContain('class="pp-toc"');
    expect(html, locale).toContain('@inproceedings{chesta2026stabileo,');
    expect(html, locale).toContain('<span class="pp-num">1</span> Introduction');
    expect(s.more, locale).toContain('19');
    expect(s.more, locale).toContain('Lean 4');
    expect(s.talk, locale).toContain('JAIE 2026');
  }
});
