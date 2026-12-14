<script lang="ts">
  /**
   * /paper: the JAIE 2026 paper in full, in English, set as its LaTeX article is (`lib/paper/`), with
   * that PDF and the Spanish original. Its own chunk (Root.svelte, App.svelte), so KaTeX is not
   * loaded by the landing or the blog.
   */
  import { applyPageMeta, restorePageMeta } from '../../lib/page-meta';
  import { publicI18n } from '../../lib/i18n/store.svelte';
  import LandingFooter from '../landing/LandingFooter.svelte';
  import PublicLink from '../landing/PublicLink.svelte';
  import PaperText from './PaperText.svelte';
  import { PAPER, BODY, REFERENCES, LABELS, PDF_HREF, ORIGINAL_PDF_HREF } from '../../lib/paper/jaie-2026';
  import { ps } from './i18n';
  import { PAPER_LOCALES } from './locales';
  import katex from 'katex';
  import '../landing/landing.css';
  import './paper.css';

  const s = $derived(ps());
  const sections = BODY.filter((b): b is Extract<(typeof BODY)[number], { k: 'h1' }> => b.k === 'h1');
  const jaieBibtex = [
    '@inproceedings{chesta2026stabileo,',
    `  author    = {${PAPER.authors.map((a) => {
      const parts = a.name.split(' ');
      return `${parts.slice(-1)[0]}, ${parts.slice(0, -1).join(' ')}`;
    }).join(' and ')}},`,
    `  title     = {{${PAPER.title}}},`,
    '  booktitle = {Proceedings of the 29th Argentine Structural Engineering Conference (JAIE 2026)},',
    '  year      = {2026},',
    '  note      = {Work 86N; English translation of Spanish original},',
    '  url       = {https://stabileo.com/en/paper/}',
    '}',
  ].join('\n');

  let copied = $state<'idle' | 'done' | 'failed'>('idle');
  let showCite = $state(false);
  let reset: ReturnType<typeof setTimeout> | undefined;

  async function copyCite() {
    clearTimeout(reset);
    try {
      await navigator.clipboard.writeText(jaieBibtex);
      copied = 'done';
    } catch {
      copied = 'failed';
      showCite = true;
    }
    reset = setTimeout(() => (copied = 'idle'), 2500);
  }

  $effect(() => {
    applyPageMeta({ title: s.metaTitle, description: s.metaDescription, locale: publicI18n.locale, path: '/paper', written: PAPER_LOCALES });
    return () => restorePageMeta();
  });
  $effect(() => () => {
    clearTimeout(reset);
    document.querySelectorAll('script[data-paper-ld]').forEach((el) => el.remove());
  });
  const display = (tex: string) => katex.renderToString(tex, { displayMode: true, throwOnError: false, output: 'htmlAndMathml' });
  const url = (r: string) => r.match(/https?:\/\/\S+$/)?.[0];
</script>

<div class="landing paper-site">
  <main class="pp-wrap">
    <nav class="pp-crumb" aria-label={s.research}>
      <PublicLink to="/research">{s.research}</PublicLink>
      <span aria-hidden="true">›</span>
      <PublicLink to="/research#stabileo-research">{s.own}</PublicLink>
      <span class="pp-crumb-spacer" aria-hidden="true"></span>
      <PublicLink to="/autoresearch" class="pp-crumb-auto">{s.autoresearchShort} →</PublicLink>
    </nav>

    <div class="pp-bar">
      <p class="pp-venue">{s.venue}{#if s.language}<br /><span class="pp-lang">{s.language}</span>{/if}</p>
      <div class="pp-actions">
        <a class="pp-download" href={PDF_HREF} download data-testid="paper-download">{s.download}</a>
        <a class="pp-original" href={ORIGINAL_PDF_HREF} download data-testid="paper-original">{s.original}</a>
        <button type="button" class="pp-bibtex-btn" onclick={copyCite} aria-describedby="pp-copy-status">{s.copyBibtex}</button>
        <span id="pp-copy-status" class="pp-copy-status" class:pp-copy-error={copied === 'failed'} role="status">{copied === 'done' ? s.copied : copied === 'failed' ? s.copyFailed : ''}</span>
      </div>
    </div>

    <details class="pp-cite" open={showCite} ontoggle={(event) => (showCite = event.currentTarget.open)}>
      <summary>{s.bibtex}</summary>
      <pre lang="en">{jaieBibtex}</pre>
    </details>

    <article class="pp-sheet" lang="en" data-testid="paper">
      <header class="pp-front">
        <h1 class="pp-title">{PAPER.title}<sup class="pp-thanks">*</sup></h1>
        <p class="pp-authors">
          {#each PAPER.authors as a, i (a.email)}{#if i > 0}{', '}{/if}<span class="pp-author">{a.name}<sup>{a.marks}</sup></span>{/each}
        </p>
        {#each PAPER.affiliations as [mark, name] (mark)}<p class="pp-affiliation"><sup>{mark}</sup>{name}</p>{/each}
        <p class="pp-emails">{#each PAPER.authors as a, i (a.email)}{#if i > 0}{', '}{/if}<a href="mailto:{a.email}">{a.email}</a>{/each}</p>
      </header>

      <section class="pp-abstract" id="abstract">
        <h2 class="pp-abstract-h">{LABELS.abstract}</h2>
        <p>{PAPER.abstract}</p>
        <p class="pp-keywords"><strong>{LABELS.keywords}</strong> {PAPER.keywords}</p>
      </section>

      <nav class="pp-toc" aria-label={LABELS.contents}>
        <p class="pp-toc-title">{LABELS.contents}</p>
        <ol class="pp-toc-list">
          {#each sections as sec (sec.n)}
            <li><a href="#sec-{sec.n}"><span class="pp-toc-n">{sec.n}</span> <PaperText t={sec.t} /></a></li>
          {/each}
          <li><a href="#references"><span class="pp-toc-n">—</span> {LABELS.references}</a></li>
        </ol>
      </nav>

      {#each BODY as b, i (i)}
        {#if b.k === 'h1'}
          <h2 class="pp-h1" id="sec-{b.n}"><span class="pp-num">{b.n}</span>{' '}<PaperText t={b.t} /></h2>
        {:else if b.k === 'h2'}
          <h3 class="pp-h2" id="sec-{b.n}"><span class="pp-num">{b.n}</span>{' '}<PaperText t={b.t} /></h3>
        {:else if b.k === 'p'}
          <p><PaperText t={b.t} /></p>
        {:else if b.k === 'ol'}
          <ol class="pp-list">{#each b.items as item, j (j)}<li><PaperText t={item} /></li>{/each}</ol>
        {:else if b.k === 'eq'}
          <div class="pp-eq" id="eq-{b.n}">
            <div class="pp-eq-body">{@html display(b.tex)}</div>
            <span class="pp-eq-n">({b.n})</span>
          </div>
        {:else if b.k === 'table'}
          <figure class="pp-table" id="table-{b.n}">
            <figcaption><strong>{LABELS.table} {b.n}:</strong> <PaperText t={b.caption} /></figcaption>
            <div class="pp-table-scroll">
              <table>
                <thead><tr>{#each b.head as h, j (j)}<th><PaperText t={h} /></th>{/each}</tr></thead>
                <tbody>{#each b.rows as row, r (r)}<tr>{#each row as cell, j (j)}<td><PaperText t={cell} /></td>{/each}</tr>{/each}</tbody>
              </table>
            </div>
          </figure>
        {:else if b.k === 'figure'}
          <figure class="pp-figure" id="figure-{b.n}">
            <img src={b.src} width={b.width} height={b.height} alt={b.caption} loading="lazy" decoding="async" />
            <figcaption><strong>{LABELS.figure} {b.n}:</strong> <PaperText t={b.caption} /></figcaption>
          </figure>
        {/if}
      {/each}

      <h2 class="pp-h1 pp-unnumbered" id="references">{LABELS.references}</h2>
      <ol class="pp-refs">
        {#each REFERENCES as r, i (i)}
          {@const link = url(r)}
          <li id="ref-{i + 1}"><span class="pp-ref-n">[{i + 1}]</span><span>{#if link}{r.slice(0, r.length - link.length)}<a href={link} rel="noopener">{link}</a>{:else}{r}{/if}</span></li>
        {/each}
      </ol>

      <p class="pp-footnote"><sup>*</sup>{PAPER.note}</p>
    </article>

    <p class="pp-more">
      <PublicLink to="/research#stabileo-research">{s.more} →</PublicLink>
      <PublicLink to="/blog/jaie-2026-talk">{s.talk} →</PublicLink>
      <PublicLink to="/autoresearch">{s.autoresearch} →</PublicLink>
    </p>
  </main>
  <LandingFooter />
</div>
