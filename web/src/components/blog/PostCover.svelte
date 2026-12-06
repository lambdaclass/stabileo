<script lang="ts">
  import type { PostCover } from '../../lib/blog/cover';
  import Shot from '../landing/Shot.svelte';
  import CoverDrawing from './CoverDrawing.svelte';
  import ReleaseCover from './ReleaseCover.svelte';

  let { cover, sizes, eager = false }: { cover: PostCover; sizes: string; eager?: boolean } = $props();
</script>

<div class="post-cover" class:post-cover--photo={cover.kind === 'image' && cover.dir === 'photos'} data-cover={cover.kind}>
  {#if cover.kind === 'image'}
    <Shot dir={cover.dir} base={cover.base} w={cover.w} h={cover.h} alt={cover.alt} {sizes} {eager} />
  {:else if cover.kind === 'poster'}
    <img src={`/videos/${cover.src}-poster.webp`} alt={cover.alt} width={cover.w} height={cover.h} loading={eager ? 'eager' : 'lazy'} decoding="async" />
  {:else if cover.kind === 'release'}
    <ReleaseCover version={cover.version} seed={cover.seed} />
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
</style>
