<script lang="ts">
  import { tPublic as t, tpPublic as tp, publicI18n } from '../../lib/i18n/store.svelte';
  import { POSTS_NEWEST_FIRST, formatPostDate, postReadingMinutes, inLocale } from '../../lib/blog';
  import { postCovers } from '../../lib/blog/cover';
  import { indexLayout, type Slot } from '../../lib/blog/layout';
  import { browse, isDefaultQuery, months, monthLabel, topics, NO_QUERY, type BlogQuery } from '../../lib/blog/browse';
  import type { Post } from '../../lib/blog/types';
  import PublicLink from '../landing/PublicLink.svelte';
  import PostCover from './PostCover.svelte';

  const VIEW_KEY = 'stabileo-blog-view';

  let query = $state<BlogQuery>({ ...NO_QUERY });
  let view = $state<'cards' | 'list'>(readView());

  function readView(): 'cards' | 'list' {
    try {
      return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'cards';
    } catch {
      return 'cards';
    }
  }

  function setView(next: 'cards' | 'list') {
    view = next;
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      return;
    }
  }

  const covers = $derived(postCovers(POSTS_NEWEST_FIRST, publicI18n.locale));
  const allTopics = topics(POSTS_NEWEST_FIRST);
  const allMonths = months(POSTS_NEWEST_FIRST);
  const filtering = $derived(!isDefaultQuery(query));
  const found = $derived(browse(POSTS_NEWEST_FIRST, publicI18n.locale, query, t));
  const slots = $derived<Slot<Post>[]>(
    filtering ? found.map((item) => ({ item, variant: 'medium', span: 4, wide: false })) : indexLayout(found),
  );

  const sizes = (variant: string, featured: boolean) =>
    featured ? '(max-width: 52rem) 92vw, 620px' : variant === 'large' ? '(max-width: 40rem) 92vw, 540px' : variant === 'list' ? '(max-width: 40rem) 40vw, 220px' : '(max-width: 40rem) 92vw, 360px';
</script>

<section class="sec sec--ink blog-head">
  <div class="wrap">
    <p class="eyebrow">
      <span class="eyebrow-rule" aria-hidden="true"></span>
      <span class="eyebrow-label">{t('blog.eyebrow')}</span>
    </p>
    <h1 class="display">{t('blog.title')}</h1>
    <p class="lead">{t('blog.lead')}</p>
    <p class="link-row"><PublicLink to="/changelog" class="link-arrow">{t('landing.footChangelog')}</PublicLink></p>
  </div>
</section>

<section class="sec sec--ink blog-list">
  <div class="wrap">
    {#if POSTS_NEWEST_FIRST.length === 0}
      <p class="lead">{t('blog.empty')}</p>
    {:else}
      <div class="blog-tools" role="search" aria-label={t('blog.searchLabel')} data-testid="blog-tools">
        <label class="bt-search">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
          <span class="sr-only">{t('blog.searchLabel')}</span>
          <input type="search" bind:value={query.text} placeholder={t('blog.searchPlaceholder')} data-testid="blog-search" />
        </label>
        <select bind:value={query.tag} aria-label={t('blog.filterTopic')} data-testid="blog-topic">
          <option value="">{t('blog.allTopics')}</option>
          {#each allTopics as [key, n] (key)}<option value={key}>{t(key)} ({n})</option>{/each}
        </select>
        <select bind:value={query.month} aria-label={t('blog.filterDate')} data-testid="blog-month">
          <option value="">{t('blog.anyDate')}</option>
          {#each allMonths as m (m)}<option value={m}>{monthLabel(m, publicI18n.locale)}</option>{/each}
        </select>
        <select bind:value={query.order} aria-label={t('blog.sort')} data-testid="blog-order">
          <option value="newest">{t('blog.sortNewest')}</option>
          <option value="oldest">{t('blog.sortOldest')}</option>
        </select>
        <div class="bt-view" role="group" aria-label={t('blog.view')}>
          <button type="button" aria-pressed={view === 'cards'} onclick={() => setView('cards')} data-testid="blog-view-cards" title={t('blog.viewCards')}>
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="4" y="4" width="7" height="7" /><rect x="13" y="4" width="7" height="7" /><rect x="4" y="13" width="7" height="7" /><rect x="13" y="13" width="7" height="7" /></svg>
            <span>{t('blog.viewCards')}</span>
          </button>
          <button type="button" aria-pressed={view === 'list'} onclick={() => setView('list')} data-testid="blog-view-list" title={t('blog.viewList')}>
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
            <span>{t('blog.viewList')}</span>
          </button>
        </div>
      </div>

      {#if filtering}
        <p class="bt-count" aria-live="polite" data-testid="blog-count">
          {tp('blog.resultsCount', { n: found.length })}
          <button type="button" class="bt-clear" onclick={() => (query = { ...NO_QUERY })}>{t('blog.clearFilters')}</button>
        </p>
      {/if}

      {#if found.length === 0}
        <p class="bt-empty" data-testid="blog-empty">{t('blog.noMatch')}</p>
      {:else if view === 'list'}
        <ol class="post-rows" data-testid="blog-rows">
          {#each found as p (p.slug)}
            {@const b = inLocale(p.i18n, publicI18n.locale)}
            <li class="post-row" data-slug={p.slug}>
              <time datetime={p.date}>{formatPostDate(p.date, publicI18n.locale)}</time>
              <PublicLink to={`/blog/${p.slug}`} class="post-row-title">{b.title}</PublicLink>
              <span class="post-row-tag">{p.tagKeys[0] ? t(p.tagKeys[0]) : ''}</span>
              <span class="post-row-min">{tp('blog.readingTime', { n: postReadingMinutes(p, publicI18n.locale) })}</span>
            </li>
          {/each}
        </ol>
      {:else}
        <ul class="post-cards">
          {#each slots as { item: p, variant, span, wide }, i (p.slug)}
            {@const b = inLocale(p.i18n, publicI18n.locale)}
            {@const featured = variant === 'featured'}
            <li class:featured class:wide-on-tablet={wide} style:--span={span}>
              <article class="post-card post-card--{variant}" data-slug={p.slug}>
                <PostCover cover={covers.get(p.slug)!} sizes={sizes(variant, featured)} eager={i === 0} />
                <div class="post-card-body">
                  <p class="post-card-kicker">
                    {#if featured}<span>{t('landing.blogLatestKicker')}</span><span aria-hidden="true">·</span>{/if}
                    {#if p.tagKeys[0]}<span>{t(p.tagKeys[0])}</span>{/if}
                  </p>
                  <h2>
                    <PublicLink to={`/blog/${p.slug}`} class="post-card-title">{b.title}</PublicLink>
                  </h2>
                  {#if variant !== 'small' && variant !== 'list'}<p class="post-card-excerpt">{b.excerpt}</p>{/if}
                  <div class="post-card-meta">
                    <time datetime={p.date}>{formatPostDate(p.date, publicI18n.locale)}</time>
                    <span>{tp('blog.readingTime', { n: postReadingMinutes(p, publicI18n.locale) })}</span>
                  </div>
                  {#if featured}<PublicLink to={`/blog/${p.slug}`} class="link-arrow">{t('blog.readMore')}</PublicLink>{/if}
                </div>
              </article>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  </div>
</section>
