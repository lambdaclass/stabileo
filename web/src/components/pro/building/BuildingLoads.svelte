<script lang="ts">
  /**
   * The building's loads, before the review: two ways that live together. The simple one, as
   * CYPECAD has it, a dead and a live load per storey over its slabs, where the live load can be
   * taken from the use of the floor (CIRSOC 101-2025, Tabla 4.1). The precise one, the loads by
   * code from the auto-generator, and the zones of each use and the loads drawn on the plan, all
   * of which add to the storey's.
   */
  import { t, tp } from '../../../lib/i18n';
  import { modelStore } from '../../../lib/store/model.svelte';
  import { sortedLevels, type Level } from '../../../lib/model/grid';
  import { setStoreyLoad, storeyLoad, type StoreyLoad } from '../../../lib/model/building/storey-loads';
  import { OCCUPANCY_TABLE_2025 } from '../../../lib/codes/cirsoc101/live-loads';
  import { planDraw } from '../../../lib/store/plan-draw.svelte';
  import ProAutoLoadsDialog from '../ProAutoLoadsDialog.svelte';
  import Hint from '../Hint.svelte';

  const storeys = $derived(sortedLevels(modelStore.grid).slice(1).reverse());
  const uses = OCCUPANCY_TABLE_2025.filter((o) => o.uniformKNm2 !== null);
  let autoOpen = $state(false);
  let note = $state<string | null>(null);

  const loadOf = (l: Level, k: StoreyLoad) => { void modelStore.model.groups; return storeyLoad(l, k); };
  function set(l: Level, k: StoreyLoad, text: string) {
    const v = text.trim() === '' ? null : Number(text.replace(',', '.'));
    if (v !== null && !Number.isFinite(v)) return;
    note = setStoreyLoad(l, k, v) ? null : t(`building.storeys.noCase.${k}`);
  }
  function byUse(l: Level, key: string) {
    const row = uses.find((o) => o.key === key);
    if (row?.uniformKNm2 != null) set(l, 'live', String(row.uniformKNm2));
  }
  /** The same dead and live load on every storey, from the top one's row. */
  function sameForAll() {
    const top = storeys[0];
    if (!top) return;
    const d = loadOf(top, 'dead'), q = loadOf(top, 'live');
    modelStore.batch(() => { for (const l of storeys.slice(1)) { setStoreyLoad(l, 'dead', d); setStoreyLoad(l, 'live', q); } });
  }
  const drawn = $derived.by(() => { void modelStore.model.groups; return [...modelStore.model.groups.values()].filter((g) => g.kind === 'floorLoad' && (g.data as { drawn?: unknown } | undefined)?.drawn).length; });
</script>

<section class="pk-card bl" data-testid="building-loads">
  <h4 class="pk-heading">{t('building.loads.title')}</h4>
  <Hint text={t('building.loads.hint')} />

  <h5 class="bl-h">{t('building.loads.simple')}</h5>
  <table class="bl-t">
    <thead><tr><th>{t('building.storeys.name')}</th><th title={t('building.loads.deadHint')}>CM <span class="bl-u">kN/m²</span></th><th title={t('building.loads.liveHint')}>Q <span class="bl-u">kN/m²</span></th><th>{t('building.loads.use')}</th></tr></thead>
    <tbody>
      {#each storeys as l (l.id)}
        <tr data-testid="storey-loads-{l.name}">
          <td>{l.name}</td>
          <td><input class="bl-num" value={loadOf(l, 'dead') ?? ''} placeholder="0" onchange={(e) => set(l, 'dead', e.currentTarget.value)} aria-label={tp('building.storeys.deadOf', { name: l.name })} data-testid="storey-dead-{l.name}" /></td>
          <td><input class="bl-num" value={loadOf(l, 'live') ?? ''} placeholder="0" onchange={(e) => set(l, 'live', e.currentTarget.value)} aria-label={tp('building.storeys.liveOf', { name: l.name })} data-testid="storey-live-{l.name}" /></td>
          <td><select value="" onchange={(e) => { byUse(l, e.currentTarget.value); e.currentTarget.value = ''; }} aria-label={tp('building.loads.useOf', { name: l.name })} data-testid="storey-use-{l.name}">
            <option value="">{t('building.loads.byUse')}</option>
            {#each uses as o (o.key)}<option value={o.key}>{t(o.labelKey)} · {o.uniformKNm2}</option>{/each}
          </select></td>
        </tr>
      {/each}
    </tbody>
  </table>
  {#if storeys.length > 1}<button class="pk-btn bl-all" onclick={sameForAll} data-testid="storey-loads-same">{t('building.loads.sameForAll')}</button>{/if}
  {#if note}<p class="pk-warn" role="status">{note}</p>{/if}

  <h5 class="bl-h">{t('building.loads.precise')}</h5>
  <div class="bl-row">
    <button class="pk-btn" onclick={() => (autoOpen = true)} data-testid="building-loads-auto">{t('autoLoad.autoGenBtn')}</button>
    <button class="pk-btn" onclick={() => planDraw.start('load')} data-testid="building-loads-draw">{t('building.slab.loads')}</button>
    {#if drawn}<span class="pk-hint">{tp('building.loads.drawnN', { n: drawn })}</span>{/if}
  </div>
  <p class="pk-hint">{t('building.loads.preciseHint')}</p>
</section>

<ProAutoLoadsDialog open={autoOpen} onclose={() => (autoOpen = false)} />

<style>
  .bl-h { margin: 8px 0 4px; font-size: 0.66rem; font-weight: 600; color: var(--st-text-2); text-transform: uppercase; letter-spacing: 0.04em; }
  .bl-t { width: 100%; border-collapse: collapse; font-size: 0.68rem; }
  .bl-t th { text-align: left; font-weight: 500; color: var(--st-text-3); padding: 1px 3px; }
  .bl-t td { padding: 1px 3px; }
  .bl-t select { font: inherit; max-width: 9rem; }
  .bl-u { font-weight: 400; color: var(--st-text-3); }
  .bl-num { width: 3.6em; text-align: right; font: inherit; }
  .bl-all { margin-top: 4px; font-size: 0.66rem; }
  .bl-row { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
</style>
