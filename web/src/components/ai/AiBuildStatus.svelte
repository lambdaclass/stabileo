<script lang="ts">
  import { t } from '../../lib/i18n';
  import { buildReplay, finishReplay } from '../../lib/ai/build-replay.svelte';
  import type { DraftCounts } from '../../lib/ai/stream-progress';

  let { waiting, phase, counts, startedAt }: {
    waiting: boolean;
    phase: 'thinking' | 'writing' | null;
    counts: DraftCounts;
    startedAt: number;
  } = $props();

  let now = $state(Date.now());
  $effect(() => {
    if (!waiting) return;
    const id = setInterval(() => (now = Date.now()), 500);
    return () => clearInterval(id);
  });

  const KINDS = ['levels', 'columns', 'walls', 'beams', 'slabs', 'stairs', 'nodes', 'elements'] as const;
  const countLine = $derived(KINDS.filter((k) => counts[k] > 0).map((k) => `${counts[k]} ${t(`ai.live.kind.${k}`)}`).join(' · '));
  const seconds = $derived(Math.max(0, Math.round((now - startedAt) / 1000)));
  const title = $derived(
    buildReplay.playing ? t('ai.live.replay')
      : !buildReplay.live ? t('ai.live.loading')
      : phase === 'writing' ? t('ai.live.writing')
      : t('ai.live.reading'),
  );
  const pct = $derived(buildReplay.total ? Math.round((100 * buildReplay.shown) / buildReplay.total) : 0);
</script>

{#if waiting || buildReplay.playing}
  <div class="ai-build-status" role="status" aria-live="polite" data-testid="ai-build-status">
    <span class="spinner" aria-hidden="true"></span>
    <div class="body">
      <div class="title">
        {title}
        {#if waiting}<span class="secs">{seconds} s</span>{/if}
      </div>
      {#if buildReplay.playing}
        <div class="bar"><div class="fill" style:width="{pct}%"></div></div>
        <div class="sub" data-testid="ai-build-status-progress">{buildReplay.shown} / {buildReplay.total}</div>
      {:else if buildReplay.live && countLine}
        <div class="sub" data-testid="ai-build-status-counts">{countLine}</div>
      {/if}
    </div>
    {#if buildReplay.playing}
      <button class="skip" onclick={finishReplay} data-testid="ai-build-show-all">{t('ai.live.showAll')}</button>
    {/if}
  </div>
{/if}

<style>
  .ai-build-status {
    position: fixed;
    left: 50%;
    bottom: 104px;
    transform: translateX(-50%);
    z-index: 60;
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 280px;
    max-width: min(560px, calc(100vw - 32px));
    padding: 10px 14px;
    border-radius: 10px;
    border: 1px solid var(--st-border, rgba(255, 255, 255, 0.12));
    background: var(--st-surface-2, rgba(14, 22, 32, 0.94));
    color: var(--st-text, #e8eef4);
    box-shadow: 0 8px 28px rgba(0, 0, 0, 0.35);
    font-size: 13px;
    pointer-events: auto;
  }
  .spinner {
    flex: none;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    border: 2px solid rgba(78, 205, 196, 0.25);
    border-top-color: #4ecdc4;
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin { to { transform: rotate(360deg); } }
  .body { flex: 1; min-width: 0; }
  .title { font-weight: 600; display: flex; gap: 8px; align-items: baseline; }
  .secs { font-weight: 400; color: var(--st-text-2, #9fb0bf); font-variant-numeric: tabular-nums; }
  .sub { margin-top: 3px; color: var(--st-text-2, #9fb0bf); font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }
  .bar { margin-top: 6px; height: 4px; border-radius: 2px; background: rgba(255, 255, 255, 0.08); overflow: hidden; }
  .fill { height: 100%; background: #4ecdc4; transition: width 40ms linear; }
  .skip {
    flex: none;
    padding: 5px 10px;
    border-radius: 6px;
    border: 1px solid rgba(78, 205, 196, 0.4);
    background: rgba(78, 205, 196, 0.12);
    color: #4ecdc4;
    font-size: 12px;
    cursor: pointer;
  }
  .skip:hover { background: rgba(78, 205, 196, 0.22); }
  @media (prefers-reduced-motion: reduce) { .spinner { animation: none; } }
</style>
