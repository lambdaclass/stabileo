<script lang="ts" module>
  export interface ProgressStep {
    label: string;
    state: 'done' | 'now' | 'next';
    /** What the step under way has got to, in words: «62 %», «holds at 1.32». */
    note?: string;
  }

</script>

<script lang="ts">
  /**
   * An analysis under way: a bar with how much of it is behind, the steps it goes through with
   * the one it is on, the time it has taken and, when it can be told, the time left.
   */
  import { i18n, t, tp } from '../../../lib/i18n';
  import { secondsLeft } from '../../../lib/fe-study/progress';

  let { title, share, since, steps = [], compact = false, onstop }: {
    title: string;
    /** From zero to one; null while how much is left cannot be told. */
    share: number | null;
    /** `performance.now()` when the analysis began. */
    since: number;
    steps?: ProgressStep[];
    compact?: boolean;
    onstop?: () => void;
  } = $props();

  let now = $state(performance.now());
  $effect(() => {
    const id = setInterval(() => { now = performance.now(); }, 250);
    return () => clearInterval(id);
  });
  const elapsed = $derived(Math.max(0, (now - since) / 1000));
  const left = $derived(secondsLeft(share, elapsed));
  const secs = (s: number) => Math.ceil(s).toLocaleString(i18n.locale);
  const current = $derived(steps.find((s) => s.state === 'now'));
</script>

<div class="pg" class:compact role="status" aria-live="polite" data-testid="study-progress">
  <div class="pg-top">
    <strong>{title}</strong>
    {#if share !== null}<span class="pg-pct" data-testid="study-progress-percent">{Math.round(100 * share)} %</span>{/if}
    {#if onstop}<button type="button" class="pg-stop" onclick={onstop} data-testid="study-progress-stop">{t('feStudy.stop')}</button>{/if}
  </div>
  {#if share === null}
    <div class="pg-bar pg-any" aria-hidden="true"><span></span></div>
  {:else}
    <progress max="1" value={share}></progress>
  {/if}
  <div class="pg-time">
    <span data-testid="study-progress-elapsed">{tp('feStudy.elapsed', { s: secs(elapsed) })}</span>
    {#if left !== null}<span data-testid="study-progress-left">{tp('feStudy.left', { s: secs(left) })}</span>{/if}
  </div>
  {#if compact}
    {#if current}<p class="pg-now" data-testid="study-progress-now">{current.label}{current.note ? ` · ${current.note}` : ''}</p>{/if}
  {:else if steps.length}
    <ol class="pg-steps" data-testid="study-progress-steps">
      {#each steps as s, i (i)}
        <li data-state={s.state}>
          <span class="pg-mark" aria-hidden="true">{s.state === 'done' ? '✓' : s.state === 'now' ? '▸' : '·'}</span>
          <span class="pg-label">{s.label}</span>
          {#if s.note}<span class="pg-note">{s.note}</span>{/if}
        </li>
      {/each}
    </ol>
  {/if}
</div>

<style>
  .pg { display: flex; flex-direction: column; gap: 6px; min-width: 15rem; max-width: 26rem; padding: 12px 14px; border: 1px solid var(--st-hair-strong); border-radius: 6px; background: var(--st-surface-2); color: var(--st-text); font-size: 0.76rem; box-shadow: 0 6px 24px color-mix(in srgb, var(--st-text) 22%, transparent); }
  .pg.compact { min-width: 0; max-width: none; padding: 0; border: 0; background: none; box-shadow: none; font-size: 0.7rem; gap: 3px; }
  .pg-top { display: flex; align-items: baseline; gap: 8px; }
  .pg-top strong { flex: 1; font-weight: 600; }
  .pg-pct { font-family: var(--st-mono); font-variant-numeric: tabular-nums; color: var(--st-text-2); }
  .pg-stop { font: inherit; font-size: 0.7rem; padding: 1px 8px; border: 1px solid var(--st-hair-strong); border-radius: 4px; background: var(--st-surface-3); color: var(--st-text); cursor: pointer; }
  .pg-stop:hover { border-color: var(--st-danger); }
  .pg-stop:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 2px; }
  progress, .pg-bar { width: 100%; height: 6px; appearance: none; border: none; border-radius: 3px; background: var(--st-surface-3); overflow: hidden; }
  progress::-webkit-progress-bar { background: var(--st-surface-3); border-radius: 3px; }
  progress::-webkit-progress-value { background: var(--st-accent); border-radius: 3px; transition: width 0.2s; }
  progress::-moz-progress-bar { background: var(--st-accent); border-radius: 3px; }
  .pg-any { position: relative; }
  .pg-any span { position: absolute; top: 0; bottom: 0; width: 30%; border-radius: 3px; background: var(--st-accent); animation: pg-slide 1.4s ease-in-out infinite; }
  @keyframes pg-slide { 0% { left: -30%; } 100% { left: 100%; } }
  @media (prefers-reduced-motion: reduce) { .pg-any span { animation: none; left: 0; width: 100%; opacity: 0.5; } }
  .pg-time { display: flex; justify-content: space-between; gap: 8px; color: var(--st-text-2); font-variant-numeric: tabular-nums; }
  .pg-now { margin: 0; color: var(--st-text-2); }
  .pg-steps { list-style: none; margin: 4px 0 0; padding: 0; display: flex; flex-direction: column; gap: 2px; max-height: 14rem; overflow: auto; }
  .pg-steps li { display: flex; align-items: baseline; gap: 6px; color: var(--st-text-3); }
  .pg-steps li[data-state='done'] { color: var(--st-text-2); }
  .pg-steps li[data-state='now'] { color: var(--st-text); font-weight: 600; }
  .pg-mark { flex: none; width: 1em; text-align: center; }
  .pg-steps li[data-state='done'] .pg-mark { color: var(--st-ok); }
  .pg-label { flex: 1; min-width: 0; }
  .pg-note { flex: none; font-family: var(--st-mono); font-weight: 400; font-variant-numeric: tabular-nums; color: var(--st-text-2); }
</style>
