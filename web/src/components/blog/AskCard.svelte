<script lang="ts">
  import type { Block } from '../../lib/blog/types';
  import { smartQuotes as q } from '../../lib/blog/typography';
  import Shot from '../landing/Shot.svelte';

  let { block }: { block: Extract<Block, { k: 'ask' }> } = $props();
</script>

<section class="ask">
  <blockquote>{q(block.t)}</blockquote>
  <div class="ask-answer">
    <p>{q(block.answer)}</p>
    <div class:ask-pair={block.shot}>
      <dl class:ask-rows={!block.shot}>
        {#each block.figures as [value, label]}
          <div><dt>{value}</dt><dd>{label}</dd></div>
        {/each}
      </dl>
      {#if block.shot}
        <Shot base={block.shot.base} w={block.shot.w} h={block.shot.h} alt={block.shot.alt} sizes="(max-width: 760px) 92vw, 480px" />
      {/if}
    </div>
  </div>
</section>

<style>
  .ask {
    margin: 2rem 0;
    overflow: hidden;
    border: 1px solid var(--card-hair);
    border-radius: var(--lp-radius);
    background: var(--card);
  }
  blockquote {
    margin: 0;
    padding: 1.25rem;
    border-left: 3px solid var(--lp-accent);
    background: var(--bg);
    color: var(--fg);
    font-size: 1.05rem;
    line-height: 1.5;
  }
  .ask-answer { padding: 1.25rem; }
  .ask-answer p { margin: 0; font-size: 1rem; }
  dl {
    display: grid;
    align-content: start;
    gap: 1rem;
    margin: 0;
  }
  dt {
    color: var(--fg);
    font-size: 1.3rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    line-height: 1.25;
  }
  dd {
    margin: 0.15rem 0 0;
    color: var(--fg-2);
    font-size: 0.92rem;
    line-height: 1.4;
  }
  dl.ask-rows { display: block; }
  .ask-rows div {
    display: flex;
    align-items: baseline;
    gap: 1.25rem;
    padding: 0.45rem 0;
    border-top: 1px solid var(--card-hair);
  }
  .ask-rows dt { min-width: 4rem; font-size: 1.05rem; }
  .ask-rows dd { margin: 0; font-variant-numeric: tabular-nums; }
  .ask-pair, .ask-rows { margin-top: 1.1rem; }
  .ask-pair { display: grid; gap: 1.25rem 1.5rem; }
  @media (min-width: 760px) {
    .ask-pair { grid-template-columns: 13rem minmax(0, 1fr); }
  }
  .ask-answer :global(img) {
    display: block;
    width: 100%;
    height: auto;
    border: 1px solid var(--card-hair);
    border-radius: calc(var(--lp-radius) - 2px);
  }
</style>
