<script lang="ts">
  /**
   * The beams of the active storey's ceiling: name, section, length, and whether each end is
   * pinned (its bars' end releases). A row picked selects the beam.
   */
  import { modelStore, uiStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import { physicalGroups } from '../../../lib/store/physical';
  import { sortedLevels } from '../../../lib/model/grid';
  import { storeyAt } from '../../../lib/model/storeys';
  import { boundariesAt, deleteBoundary } from '../../../lib/model/building/boundary-on-plan';

  const PIN = { my: true, mz: true, t: false };
  const ceiling = $derived.by(() => {
    const levels = sortedLevels(modelStore.grid);
    const s = storeyAt(levels, uiStore.nodeCreateZ);
    return s.ceiling ?? levels.find((l) => Math.abs(l.z - uiStore.nodeCreateZ) < 1e-6) ?? null;
  });
  const rows = $derived.by(() => {
    void modelStore.model.groups; void modelStore.modelVersion;
    if (!ceiling) return [];
    return physicalGroups().filter((g) => g.physical.kind === 'beam' && g.physical.levelFrom === ceiling.id).map((g) => {
      const els = (g.members.elements ?? []).map((id) => modelStore.elements.get(id)).filter((e): e is NonNullable<typeof e> => !!e);
      const len = els.reduce((s, e) => { const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!; return s + Math.hypot(b.x - a.x, b.y - a.y); }, 0);
      const first = els[0], lastE = els[els.length - 1];
      return { id: g.id, name: g.name, section: first ? modelStore.sections.get(first.sectionId)?.name ?? '' : '', len, spans: els.length,
        pinI: !!(first?.releaseI?.my && first.releaseI.mz), pinJ: !!(lastE?.releaseJ?.my && lastE.releaseJ.mz), first: first?.id, last: lastE?.id, ids: els.map((e) => e.id) };
    }).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  });
  const bounds = $derived.by(() => {
    void modelStore.model.groups; void modelStore.modelVersion;
    return ceiling ? boundariesAt(ceiling.z).map((b) => { const [p, q] = b.nodes.map((n) => modelStore.nodes.get(n)!); return { ...b, len: Math.hypot(q!.x - p!.x, q!.y - p!.y) }; }) : [];
  });
  const pin = (id: number | undefined, end: 'releaseI' | 'releaseJ', on: boolean) => { if (id !== undefined) modelStore.updateElement(id, { [end]: on ? PIN : undefined } as never); };
</script>

{#if rows.length || bounds.length}
  <section class="pk-card bl" data-testid="building-beam-list">
    <h4 class="pk-heading">{tp('building.beams.title', { n: rows.length + bounds.length, level: ceiling?.name ?? '' })}</h4>
    <table class="bl-t">
      <thead><tr><th>{t('building.cols.name')}</th><th>{t('building.cols.section')}</th><th>L</th><th title={t('building.beams.pinHint')}>{t('building.beams.pinI')}</th><th title={t('building.beams.pinHint')}>{t('building.beams.pinJ')}</th></tr></thead>
      <tbody>
        {#each rows as r (r.id)}
          <tr data-testid="beam-row-{r.name}">
            <td><button class="bl-name" onclick={() => uiStore.setSelection(new Set(), new Set(r.ids), false)}>{r.name}</button>{#if r.spans > 1}<span class="bl-tag">{tp('building.beams.spans', { n: r.spans })}</span>{/if}</td>
            <td class="bl-sec">{r.section}</td>
            <td>{r.len.toFixed(2)}</td>
            <td><input type="checkbox" checked={r.pinI} onchange={(e) => pin(r.first, 'releaseI', e.currentTarget.checked)} aria-label={tp('building.beams.pinIOf', { name: r.name })} /></td>
            <td><input type="checkbox" checked={r.pinJ} onchange={(e) => pin(r.last, 'releaseJ', e.currentTarget.checked)} aria-label={tp('building.beams.pinJOf', { name: r.name })} /></td>
          </tr>
        {/each}
        {#each bounds as b (b.groupId)}
          <tr data-testid="boundary-row-{b.name}">
            <td><span class="bl-name">{b.name}</span><span class="bl-tag">{t('physical.typ.boundary')}</span></td>
            <td class="bl-sec">{b.width ? `${Math.round(b.width * 100)} cm` : '—'}</td>
            <td>{b.len.toFixed(2)}</td>
            <td colspan="2"><button class="pk-btn bl-del" onclick={() => deleteBoundary(b.groupId)} aria-label={tp('building.stairs.deleteOf', { name: b.name })} data-testid="boundary-delete-{b.name}">×</button></td>
          </tr>
        {/each}
      </tbody>
    </table>
  </section>
{/if}

<style>
  .bl-t { width: 100%; border-collapse: collapse; font-size: 0.68rem; }
  .bl-t th { text-align: left; font-weight: 500; color: var(--st-text-3); padding: 1px 3px; }
  .bl-t td { padding: 1px 3px; border-top: 1px solid var(--st-hair); }
  .bl-name { border: none; background: none; color: var(--st-text); font: inherit; font-weight: 600; cursor: pointer; padding: 0; }
  .bl-tag { margin-left: 4px; font-size: 0.6rem; color: var(--st-text-3); }
  .bl-sec { color: var(--st-text-2); }
  .bl-del { padding: 0 6px; }
</style>
