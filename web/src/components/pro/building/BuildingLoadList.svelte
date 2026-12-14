<script lang="ts">
  /**
   * The loads drawn on the plan, level by level, each a fold. Folded: its name, kind, value and
   * case. Opened: its name, value and case to change; the area load it spreads as follows.
   */
  import { modelStore, uiStore } from '../../../lib/store';
  import { t } from '../../../lib/i18n';
  import { sortedLevels } from '../../../lib/model/grid';
  import { storeyAt } from '../../../lib/model/storeys';
  import { caseNameShown } from '../../../lib/axes/case-names';
  import { deletePlanLoad, editPlanLoad, planLoads, UNIT } from '../../../lib/model/building/load-on-plan';
  import ElementList from './elements/ElementList.svelte';
  import ElementItem from './elements/ElementItem.svelte';

  const levels = $derived(sortedLevels(modelStore.grid));
  const active = $derived.by(() => storeyAt(levels, uiStore.nodeCreateZ).ceiling?.id ?? null);
  const groups = $derived.by(() => {
    void modelStore.model.groups; void modelStore.modelVersion;
    const all = planLoads();
    return levels.map((l) => ({ level: l, rows: all.filter((x) => Math.abs(x.z - l.z) < 1e-6).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })) })).filter((x) => x.rows.length);
  });
  const total = $derived(groups.reduce((n, x) => n + x.rows.length, 0));
  let open = $state<number | null>(null);
  const caseName = (id: number) => { const lc = modelStore.model.loadCases.find((c) => c.id === id); return lc ? caseNameShown(lc) : ''; };
  const KIND = { point: 'planDraw.loadMode.point', line: 'planDraw.loadMode.line', area: 'planDraw.loadMode.polygon' } as const;
</script>

<ElementList title={t('building.elements.loads')} count={total} testid="building-load-list">
  {#each groups as grp (grp.level.id)}
    <details class="ll-lv" open={grp.level.id === active} data-testid="load-level-{grp.level.name}">
      <summary>{grp.level.name} <span>{grp.rows.length}</span></summary>
      {#each grp.rows as r (r.id)}
        <ElementItem id={r.id} name={r.name} kind="load" meta={`${t(KIND[r.kind])} · ${r.value} ${UNIT[r.kind]} · ${caseName(r.caseId)}`}
          open={open === r.id} ontoggle={(o) => (open = o ? r.id : open === r.id ? null : open)} ondelete={() => deletePlanLoad(r.id)}>
          <div class="ei-grid">
            <label>{t('building.elements.value')} ({UNIT[r.kind]})<input type="number" step="0.5" value={r.value} onchange={(e) => { if (!editPlanLoad(r.id, { value: Number(e.currentTarget.value) })) { uiStore.toast(t('planDraw.refused.load.value'), 'error'); e.currentTarget.value = String(r.value); } }} data-testid="load-value-{r.name}" /></label>
            <label>{t('building.elements.case')}
              <select value={r.caseId} onchange={(e) => editPlanLoad(r.id, { caseId: Number(e.currentTarget.value) })} data-testid="load-case-{r.name}">
                {#each modelStore.model.loadCases as lc (lc.id)}<option value={lc.id}>{caseNameShown(lc)}</option>{/each}
              </select>
            </label>
          </div>
        </ElementItem>
      {/each}
    </details>
  {/each}
</ElementList>

<style>
  .ll-lv { margin: 2px 0; }
  .ll-lv > summary { display: flex; align-items: center; gap: 6px; padding: 2px 0; font-size: 0.64rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: var(--st-text-2); cursor: pointer; }
  .ll-lv > summary span { font-weight: 400; color: var(--st-text-3); }
  .ll-lv > :global(.ei) { margin-left: 6px; }
</style>
