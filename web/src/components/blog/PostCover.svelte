<script lang="ts">
  import type { PostCover } from '../../lib/blog/cover';
  import Shot from '../landing/Shot.svelte';
  import CoverDrawing from './CoverDrawing.svelte';
  import { theme } from '../../lib/store/theme.svelte';

  let { cover, sizes, eager = false }: { cover: PostCover; sizes: string; eager?: boolean } = $props();
  // A hidden image marked eager still downloads, so only the twin the current theme shows loads up front.
  const eagerDark = $derived(eager && !theme.light);
  const eagerLight = $derived(eager && (cover.kind !== 'image' || !cover.dark || theme.light));
</script>

<div class="post-cover" class:post-cover--photo={cover.kind === 'image' && cover.dir === 'photos'} data-cover={cover.kind}>
  {#if cover.kind === 'image'}
    {#if cover.dark}
      <Shot class="cover-dark" dir={cover.dir} base={cover.dark} w={cover.w} h={cover.h} alt={cover.alt} {sizes} eager={eagerDark} />
    {/if}
    <Shot class={cover.dark ? 'cover-light' : ''} dir={cover.dir} base={cover.base} w={cover.w} h={cover.h} alt={cover.alt} {sizes} eager={eagerLight} />
  {:else if cover.kind === 'poster'}
    <img src={`/videos/${cover.src}-poster.webp`} alt={cover.alt} width={cover.w} height={cover.h} loading={eager ? 'eager' : 'lazy'} decoding="async" />
  {:else}
    <CoverDrawing motif={cover.motif} seed={cover.seed} />
  {/if}
</div>

<style>
  .post-cover {
    aspect-ratio: 16 / 10;
    overflow: hidden;
    background: var(--card);
  }
  .post-cover :global(picture),
  .post-cover :global(img) {
    display: block;
    width: 100%;
    height: 100%;
  }
  .post-cover :global(img) {
    object-fit: cover;
    object-position: center top;
    transition: transform 0.4s ease;
  }
  .post-cover--photo :global(img) {
    object-position: center 30%;
  }
  .post-cover :global(.cover-light) {
    display: none;
  }
  :global(:root[data-theme='light']) .post-cover :global(.cover-light) {
    display: block;
  }
  :global(:root[data-theme='light']) .post-cover :global(.cover-dark) {
    display: none;
  }
</style>
