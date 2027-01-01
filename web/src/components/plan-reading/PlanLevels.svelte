<script lang="ts">
  import { parseDecimal } from '../../lib/utils/numeric-input';
  import { fromQ, headed, localQ, unitQ } from '../../lib/store/display-units.svelte';
  import { t, tp, i18n } from '../../lib/i18n';
  import { expandLevels, overlappingLevels } from '../../lib/plan-reading/geometry';
  import { newId } from '../../lib/plan-reading/ops';
  import { DEFAULT_STOREY_M } from '../../lib/plan-reading/levels';
  import type { PlanLevel, PlanSheet } from '../../lib/plan-reading/types';

  let { levels, sheets, onChange }: { levels: PlanLevel[]; sheets: PlanSheet[]; onChange: (levels: PlanLevel[]) => void } = $props();

  const plans = $derived(sheets.filter((s) => s.role === 'plan'));
  const sorted = $derived([...levels].sort((a, b) => a.elevationM - b.elevationM));
  const overlap = $derived(new Set(overlappingLevels(levels)));
  const floors = $derived(expandLevels(levels));
  const top = $derived(floors.length ? floors[floors.length - 1]!.elevationM + floors[floors.length - 1]!.heightM : 0);
  const fmt = (v: number) => localQ(v, 'length', 2, true);
  const num = (s: string) => { const v = parseDecimal(s); return v === null ? null : fromQ(v, 'length'); };

  function set(id: string, change: Partial<PlanLevel>) {
    onChange(levels.map((l) => (l.id === id ? { ...l, ...change } : l)));
  }

  function stack() {
    let z = sorted[0]?.elevationM ?? 0;
    const next = sorted.map((l) => { const out = { ...l, elevationM: Math.round(z * 1000) / 1000 }; z += Math.max(1, l.repeats) * l.heightM; return out; });
    onChange(next);
  }

  function add() {
    const last = sorted.at(-1);
    const elevationM = last ? last.elevationM + Math.max(1, last.repeats) * last.heightM : 0;
    onChange([...levels, { id: newId('l'), name: tp('planRead.lv.newName', { n: levels.length + 1 }), elevationM, heightM: last?.heightM ?? DEFAULT_STOREY_M, sheetId: last?.sheetId ?? plans[0]?.id ?? null, repeats: 1 }]);
  }
</script>

<section class="pk-card levels" data-testid="plan-levels">
  <h3 class="pk-heading">{t('planRead.lv.title')}</h3>
  <p class="pk-hint">{t('planRead.lv.lead')}</p>
  <ol class="rows">
    {#each sorted as l (l.id)}
      <li class:bad={overlap.has(l.id)}>
        <div class="top">
          <input class="name" value={l.name} maxlength="40" aria-label={t('planRead.lv.name')} onchange={(e) => set(l.id, { name: e.currentTarget.value.trim() || l.name })} />
          <button type="button" class="pk-btn pk-btn-icon" aria-label={t('planRead.delete')} title={t('planRead.delete')} onclick={() => onChange(levels.filter((x) => x.id !== l.id))}>×</button>
        </div>
        <div class="grid">
          <label><span>{headed(t('planRead.lv.elevation'), unitQ('length'))}</span><input class="n" inputmode="decimal" value={fmt(l.elevationM)} onchange={(e) => { const v = num(e.currentTarget.value); if (v !== null) set(l.id, { elevationM: v }); else e.currentTarget.value = fmt(l.elevationM); }} /></label>
          <label><span>{headed(t('planRead.lv.height'), unitQ('length'))}</span><input class="n" inputmode="decimal" value={fmt(l.heightM)} onchange={(e) => { const v = num(e.currentTarget.value); if (v !== null && v >= 1.8 && v <= 20) set(l.id, { heightM: v }); else e.currentTarget.value = fmt(l.heightM); }} /></label>
          <label><span>{t('planRead.lv.repeats')}</span><input class="n" type="number" min="1" max="200" step="1" value={l.repeats} onchange={(e) => { const v = Math.floor(Number(e.currentTarget.value)); if (v >= 1 && v <= 200) set(l.id, { repeats: v }); else e.currentTarget.value = String(l.repeats); }} data-testid="plan-level-repeats" /></label>
        </div>
        <label class="plan"><span>{t('planRead.lv.plan')}</span>
          <select value={l.sheetId ?? ''} onchange={(e) => set(l.id, { sheetId: e.currentTarget.value || null })}>
            <option value="">{t('planRead.lv.noPlan')}</option>
            {#each plans as s (s.id)}<option value={s.id}>{s.name}</option>{/each}
          </select>
        </label>
      </li>
    {/each}
  </ol>
  {#if overlap.size}<p class="pk-warn">{t('planRead.lv.overlap')}</p>{/if}
  <div class="pk-row">
    <button type="button" class="pk-btn" onclick={add} data-testid="plan-level-add">{t('planRead.lv.add')}</button>
    <button type="button" class="pk-btn" onclick={stack} disabled={levels.length < 2}>{t('planRead.lv.stack')}</button>
    <span class="pk-grow"></span>
    <span class="pk-label">{tp('planRead.lv.total', { floors: floors.length, height: top.toLocaleString(i18n.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) })}</span>
  </div>
</section>

<style>
  .rows { list-style: none; margin: 0.4rem 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .rows li { display: flex; flex-direction: column; gap: 0.3rem; padding: 0.4rem; border: 1px solid var(--st-hair); border-radius: var(--st-radius); background: var(--st-surface-2); }
  .rows li.bad { border-color: var(--st-warn); }
  .top { display: flex; gap: 0.3rem; }
  .name { flex: 1; min-width: 0; font-weight: 600; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.3rem; }
  label { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  label span { font-size: 0.58rem; color: var(--st-text-3); }
  input, select { width: 100%; box-sizing: border-box; font: inherit; font-size: 0.7rem; padding: 0.2rem 0.3rem; background: var(--st-surface); color: var(--st-text); border: 1px solid var(--st-hair); border-radius: var(--st-radius); }
  input.n { font-family: var(--st-mono); text-align: right; }
</style>
