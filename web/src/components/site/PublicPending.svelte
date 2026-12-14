<script lang="ts">
  import { tPublic as t } from '../../lib/i18n/store.svelte';

  let { kind, failed = false }: { kind: string; failed?: boolean } = $props();
  const KEYS: Record<string, string> = { tools: 'landing.navTools', blog: 'landing.navBlog', paper: 'landing.navPaper', map: 'landing.navMap', prices: 'landing.navPricing' };
</script>

<div class="landing blog" aria-busy={!failed} data-public-pending>
  <main class="sec sec--ink"><div class="wrap">
    <h1 class:quiet={!failed}>Stabileo{kind === 'landing' || (__PUBLIC_FEATURES__.accounts && kind === 'register') || (__PUBLIC_FEATURES__.diagramGame && kind === 'game') ? '' : ` ${t(KEYS[kind] ?? 'landing.navResearch')}`}</h1>
    {#if failed}
      <p role="alert" data-public-load-failed>{t('landing.loadFailed')}</p>
      <button type="button" class="btn btn-primary" onclick={() => location.reload()}>{t('landing.reload')}</button>
    {/if}
  </div></main>
</div>

<style>
  [data-public-pending] {
    position: fixed;
    inset: var(--lp-nav-h) 0 0;
    background: var(--lp-ground);
    color: var(--lp-on-ground);
    font-family: var(--lp-sans);
  }
  .wrap {
    max-width: var(--lp-max);
    margin: 0 auto;
    padding: 7rem var(--lp-gut) 0;
  }
  .quiet {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
</style>
