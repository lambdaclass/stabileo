<script lang="ts">
  /**
   * Renders a post's blocks.
   *
   * Every branch here maps a block kind to an element and prints `.t` as text.
   * Nothing is passed to `{@html}`, so a post cannot inject markup into the
   * page — see the note on the content model in src/lib/blog/types.ts.
   */
  import { findPost, inLocale, type Block } from '../../lib/blog';
  import { findStandingPage } from '../../lib/blog/pages';
  import { publicI18n } from '../../lib/i18n/store.svelte';
  import PostEmbed from './PostEmbed.svelte';
  import CoveragePanel from './CoveragePanel.svelte';
  import GlossaryExplorer from './GlossaryExplorer.svelte';
  import AskCard from './AskCard.svelte';
  import McpInstall from './McpInstall.svelte';
  import Shot from '../landing/Shot.svelte';
  import PublicLink from '../landing/PublicLink.svelte';
  import { smartQuotes as q } from '../../lib/blog/typography';
  import { stabileoPaperPath } from '../../lib/research/stabileo-paper-pages';

  const ZENODO_DOI = /^10\.5281\/zenodo\.\d+$/;

  let { blocks }: { blocks: Block[] } = $props();

  /** A looping clip plays like a GIF, unless the reader asked for less motion: then it waits, with controls. */
  function loop(video: HTMLVideoElement) {
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    video.controls = still;
    if (!still) void video.play().catch(() => (video.controls = true));
  }
</script>

{#each blocks as block}
  {#if block.k === 'h'}
    <h2 class="post-h" id={block.id}>{q(block.t)}</h2>
  {:else if block.k === 'p'}
    <p class="post-p">{q(block.t)}</p>
  {:else if block.k === 'ul'}
    <ul class="post-list">
      {#each block.items as item}<li>{q(item)}</li>{/each}
    </ul>
  {:else if block.k === 'ol'}
    <ol class="post-list post-list--num">
      {#each block.items as item}<li>{q(item)}</li>{/each}
    </ol>
  {:else if block.k === 'quote'}
    <blockquote class="post-quote">{q(block.t)}</blockquote>
  {:else if block.k === 'note'}
    <aside class="post-note">{q(block.t)}</aside>
  {:else if block.k === 'link' && block.slug.startsWith('/')}
    {@const page = findStandingPage(block.slug)}
    {#if page}
      <aside class="post-link">
        <span class="post-link-lead">{q(block.t)}</span>
        <PublicLink to={page.path} class="link-arrow">{inLocale(page.i18n, publicI18n.locale).title}</PublicLink>
      </aside>
    {/if}
  {:else if block.k === 'link'}
    {@const target = findPost(block.slug)}
    <!-- A slug that resolves to nothing renders nothing: the content test
         fails on it long before a reader could meet a dead link. -->
    {#if target}
      <aside class="post-link">
        <span class="post-link-lead">{q(block.t)}</span>
        <PublicLink to={`/blog/${target.slug}`} class="link-arrow">{inLocale(target.i18n, publicI18n.locale).title}</PublicLink>
      </aside>
    {/if}
  {:else if block.k === 'ext'}
    <aside class="post-link">
      <span class="post-link-lead">{q(block.t)}</span>
      <a href={block.href} class="link-arrow" rel="noopener" target="_blank">{block.label}</a>
    </aside>
  {:else if block.k === 'app'}
    <aside class="post-link">
      <span class="post-link-lead">{q(block.t)}</span>
      <a href={`/app/${block.mode ?? 'basic'}?${block.query}`} class="link-arrow" rel="noopener" target="_blank">{block.label}</a>
    </aside>
  {:else if block.k === 'img'}
    <figure class="post-figure post-shot" class:post-shot--cutout={block.cutout}>
      <Shot base={block.base} w={block.w} h={block.h} alt={block.alt} sizes="(max-width: 760px) 92vw, (min-width: 1100px) 960px, 768px" />
      <figcaption>{q(block.caption)}</figcaption>
    </figure>
  {:else if block.k === 'photo'}
    <figure class="post-figure post-photo" class:post-photo--tall={block.h > block.w}>
      <Shot dir="photos" base={block.src} w={block.w} h={block.h} alt={block.alt} sizes="(max-width: 760px) 92vw, 720px" />
      <figcaption>{q(block.caption)}</figcaption>
    </figure>
  {:else if block.k === 'video'}
    <figure class="post-figure post-shot">
      <video
        use:loop
        class="post-video"
        src={`/videos/${block.src}.mp4`}
        poster={`/videos/${block.src}-poster.webp`}
        width={block.w}
        height={block.h}
        aria-label={block.alt}
        muted
        loop
        playsinline
        preload="metadata"
      ></video>
      <figcaption>{q(block.caption)}</figcaption>
    </figure>
  {:else if block.k === 'coverage'}
    <CoveragePanel labels={block.labels} />
  {:else if block.k === 'ask'}
    <AskCard {block} />
  {:else if block.k === 'install'}
    <McpInstall labels={block.labels} />
  {:else if block.k === 'glossary'}
    <GlossaryExplorer {block} />
  {:else if block.k === 'embed'}
    <PostEmbed query={block.query} mode={block.mode} label={block.label} />
  {:else if block.k === 'table'}
    <figure class="post-figure">
      <!-- The scroller, not the page, is what moves when a table is wider
           than a phone. -->
      <div class="post-table-scroll">
        <table class="post-table" class:post-table-text={block.text}>
          <thead>
            <tr>{#each block.head as h}<th scope="col">{h}</th>{/each}</tr>
          </thead>
          <tbody>
            {#each block.rows as row}
              {@const doi = row.find((cell) => ZENODO_DOI.test(cell))}
              {@const paper = doi && /^\d\d$/.test(row[0] ?? '') ? stabileoPaperPath(row[0]) : undefined}
              <tr>
                {#each row as cell, i}
                  <!-- Tables are set for numbers (monospace, right-aligned, one
                       line). A sentence in a cell wraps and reads as prose,
                       or a phone shows only its first words. -->
                  {#if i === 0}<th scope="row">{#if paper}<PublicLink to={paper}>{cell}</PublicLink>{:else if doi && /^\d\d$/.test(cell)}<a href={`https://doi.org/${doi}`} rel="noopener" target="_blank">{cell}</a>{:else}{cell}{/if}</th>
                  {:else}
                    <td class:post-cell-text={block.text || cell.length > 24}>
                      {#if ZENODO_DOI.test(cell)}<a href={`https://doi.org/${cell}`} rel="noopener" target="_blank">{cell}</a>
                      {:else if /^SA-\d{4}-\d+$/.test(row[0] ?? '')}
                        {#each q(cell).split(/(#\d+\b)/) as part}{#if /^#\d+$/.test(part)}<a href={'https://github.com/lambdaclass/stabileo/issues/' + part.slice(1)}>{part}</a>{:else}{part}{/if}{/each}
                      {:else}{q(cell)}{/if}
                    </td>
                  {/if}
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <figcaption>{q(block.caption)}</figcaption>
    </figure>
  {/if}
{/each}
