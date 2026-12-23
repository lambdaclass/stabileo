<script lang="ts">
  /** What joins two parts that lie flat on each other: bolts through both, with their size, grade and rows, or a fillet along the edges. */
  import { t } from '../../../lib/i18n';
  import { BOLT_GRADES, type BoltGrade } from '../../../lib/connection/bolted-joint';
  import { BOLT_DIAMETERS, bolts, weldedLap, type Fastening } from '../../../lib/joint-study/connections';
  import Segmented from './Segmented.svelte';

  let { label, value, onchange, testid, rowsLabel, weldable = true }: {
    label: string;
    value: Fastening;
    onchange: (next: Fastening) => void;
    testid: string;
    /** What a row of bolts is in this seam: «rows in tension», «bolts», «rows each side». */
    rowsLabel?: string;
    weldable?: boolean;
  } = $props();

  let lastBolts = $state<Fastening>(bolts());
  let lastWeld = $state<Fastening>(weldedLap());
  function pick(by: string) {
    if (value.by === by) return;
    if (value.by === 'bolts') lastBolts = value; else lastWeld = value;
    onchange(by === 'bolts' ? lastBolts : lastWeld);
  }
  const num = (e: Event) => Number((e.currentTarget as HTMLInputElement | HTMLSelectElement).value);
</script>

<div class="ff" data-testid={testid}>
  <span class="ff-label">{label}</span>
  {#if weldable}
    <Segmented value={value.by} options={[{ value: 'bolts', label: t('jointStudy.by.bolts') }, { value: 'weld', label: t('jointStudy.by.weld') }]} onchange={pick} testid="{testid}-by" />
  {/if}
  {#if value.by === 'bolts'}
    {@const b = value}
    <label>Ø
      <select value={b.d} onchange={(e) => onchange({ ...b, d: num(e) })} data-testid="{testid}-d">
        {#each BOLT_DIAMETERS as d (d)}<option value={d}>{d}</option>{/each}
      </select><small>mm</small>
    </label>
    <label>{t('jointStudy.bolt.grade')}
      <select value={b.grade} onchange={(e) => onchange({ ...b, grade: (e.currentTarget as HTMLSelectElement).value as BoltGrade })} data-testid="{testid}-grade">
        {#each BOLT_GRADES as g (g)}<option value={g}>{g}</option>{/each}
      </select>
    </label>
    <label>{rowsLabel ?? t('jointStudy.bolt.rows')}
      <input type="number" min="1" max="12" step="1" value={b.rows} onchange={(e) => { const v = Math.round(num(e)); if (v >= 1) onchange({ ...b, rows: v }); }} data-testid="{testid}-rows" />
    </label>
  {:else}
    {@const w = value}
    <label title={t('jointStudy.weld.leg.hint')}>{t('jointStudy.weld.leg')}
      <input type="number" min="3" max="25" step="1" value={w.leg} onchange={(e) => { const v = num(e); if (v > 0) onchange({ ...w, leg: v }); }} data-testid="{testid}-leg" /><small>mm</small>
    </label>
    <span class="ff-note">{t('jointStudy.by.weldNote')}</span>
  {/if}
</div>

<style>
  .ff { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; }
  .ff-label { flex: 0 0 100%; color: var(--st-text-2); font-size: 0.7rem; }
  label { display: inline-flex; align-items: center; gap: 4px; color: var(--st-text-2); font-size: 0.72rem; }
  input { width: 3.4rem; }
  small { color: var(--st-text-3); }
  .ff-note { flex: 0 0 100%; color: var(--st-text-3); font-size: 0.68rem; }
  input, select { font: inherit; padding: 2px 4px; border: 1px solid var(--st-hair-strong); border-radius: 3px; background: var(--st-surface); color: var(--st-text); font-variant-numeric: tabular-nums; }
  input:focus-visible, select:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
</style>
