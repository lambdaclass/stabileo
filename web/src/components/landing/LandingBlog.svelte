<script lang="ts">
  import { tPublic as t, tpPublic as tp, publicI18n } from '../../lib/i18n/store.svelte';
  import Eyebrow from './Eyebrow.svelte';
  import PublicLink from './PublicLink.svelte';
  import PostCover from '../blog/PostCover.svelte';
  import { postCovers } from '../../lib/blog/cover';
  import { ensureBlogLocale, blogLocaleSettled } from '../../lib/blog/translations.svelte';

  let blog = $state<typeof import('../../lib/blog') | null>(null);
  void import('../../lib/blog').then((m) => (blog = m));

  $effect(() => { void ensureBlogLocale(publicI18n.locale).catch(() => {}); });

  const posts = $derived(blog && blogLocaleSettled(publicI18n.locale) ? blog.POSTS_NEWEST_FIRST.slice(0, 3) : []);
  const covers = $derived(posts.length ? postCovers(posts, publicI18n.locale) : null);
</script>

<section class="sec sec--ink blog" data-section="blog" id="blog" aria-labelledby="blog-cta-title">
  <div class="wrap">
    <div class="blog-head">
      <div>
        <Eyebrow n="F" label={t('landing.blogEyebrow')} />
        <h2 id="blog-cta-title" class="display">{t('landing.blogTitle')}</h2>
      </div>
      <p class="lead">{t('landing.blogBody')}</p>
    </div>

    {#if blog && covers && posts.length}
      <ul class="blog-grid">
        {#each posts as post (post.slug)}
          {@const body = blog.inLocale(post.i18n, publicI18n.locale)}
          {@const cover = covers.get(post.slug)}
          <li class="blog-card">
            <PublicLink to={`/blog/${post.slug}`} class="blog-card-link">
              {#if cover}<div class="blog-card-cover"><PostCover {cover} sizes="(max-width: 760px) 92vw, 30vw" /></div>{/if}
              <div class="blog-card-body">
                <p class="blog-card-meta">
                  {blog.formatPostDate(post.date, publicI18n.locale)}
                  <span aria-hidden="true">·</span>
                  {tp('blog.readingTime', { n: blog.postReadingMinutes(post, publicI18n.locale) })}
                </p>
                <h3>{body.title}</h3>
                <p class="blog-card-excerpt">{body.excerpt}</p>
              </div>
            </PublicLink>
          </li>
        {/each}
      </ul>
    {/if}

    <div class="blog-foot">
      <PublicLink to="/blog" class="btn btn-primary">{t('landing.blogLink')}</PublicLink>
    </div>
  </div>
</section>

<style>
  .blog-head {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
    gap: 1.25rem 3.5rem;
    align-items: end;
  }
  .blog-head h2 { margin: 0; font-size: clamp(2.1rem, 4.4vw, 3.6rem); line-height: 1.03; letter-spacing: -0.025em; max-width: 16ch; }
  .blog-head .lead { margin: 0; }
  .blog-grid {
    list-style: none;
    margin: clamp(2rem, 4vw, 3rem) 0 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.9rem;
  }
  .blog-card {
    display: flex;
    border: 1px solid var(--card-hair);
    border-radius: 16px;
    background: var(--card);
    overflow: hidden;
    transition: transform 0.3s cubic-bezier(0.2, 0.7, 0.2, 1), border-color 0.3s, box-shadow 0.3s;
  }
  .blog-card:hover { transform: translateY(-3px); border-color: var(--hair); box-shadow: 0 16px 36px var(--lp-lift); }
  .blog-card :global(.blog-card-link) {
    display: flex;
    flex-direction: column;
    width: 100%;
    color: inherit;
    text-decoration: none;
  }
  .blog-card-cover { aspect-ratio: 16 / 10; overflow: hidden; border-bottom: 1px solid var(--card-hair); background: var(--bg); }
  .blog-card-cover :global(.post-cover) { width: 100%; height: 100%; aspect-ratio: auto; }
  .blog-card-cover :global(img) { width: 100%; height: 100%; object-fit: cover; object-position: left top; }
  .blog-card-body { display: flex; flex-direction: column; gap: 0.5rem; padding: 1.1rem 1.2rem 1.3rem; }
  .blog-card-meta {
    margin: 0;
    font-family: var(--lp-mono);
    font-size: 0.68rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .blog-card h3 { margin: 0; font-size: 1.15rem; line-height: 1.25; letter-spacing: -0.01em; }
  .blog-card:hover h3 { color: var(--accent-text); }
  .blog-card-excerpt {
    margin: 0;
    font-size: 0.9rem;
    line-height: 1.5;
    color: var(--fg-2);
    display: -webkit-box;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .blog-foot { margin-top: clamp(1.5rem, 3vw, 2.25rem); display: flex; justify-content: center; }
  @media (max-width: 900px) {
    .blog-head { grid-template-columns: 1fr; }
    .blog-grid { grid-template-columns: 1fr; }
  }
</style>
