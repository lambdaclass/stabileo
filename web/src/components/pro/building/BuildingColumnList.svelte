<script lang="ts">
  /**
   * Every column and wall of the building, as CYPECAD's table of columns but all at once: its
   * name, typology, section, the storeys it spans and its base. A column's span is changed from its
   * row; several rows at once take the same span. Opened, a row lists its pieces storey by storey
   * with their section and their buckling and end data. A row picked selects the element.
   */
  import { modelStore, uiStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import { physicalGroups } from '../../../lib/store/physical';
  import { sortedLevels } from '../../../lib/model/grid';
  import { columnPieces, copyColumnFrom, renumberColumns, setColumnBase, setColumnRange } from '../../../lib/model/building/column-range';
  import { resizeColumnPiece } from '../../../lib/model/building/draw-on-plan';

  const levels = $derived(sortedLevels(modelStore.grid));
  const rows = $derived.by(() => {
    void modelStore.model.groups; void modelStore.modelVersion;
    const cols = physicalGroups().filter((g) => g.physical.kind === 'column').map((g) => {
      const pieces = columnPieces(g.id, levels);
      const secs = [...new Set(pieces.map((p) => modelStore.elements.get(p.id)?.sectionId))].map((id) => (id === undefined ? '' : modelStore.sections.get(id)?.name ?? ''));
      const base = pieces[0] ? modelStore.elements.get(pieces[0].id) : undefined;
      const baseNode = base ? [base.nodeI, base.nodeJ].sort((a, b) => (modelStore.nodes.get(a)?.z ?? 0) - (modelStore.nodes.get(b)?.z ?? 0))[0] : undefined;
      const fixed = baseNode !== undefined && [...modelStore.supports.values()].some((s) => s.nodeId === baseNode);
      return { id: g.id, name: g.name, wall: false, typology: g.physical.typology ?? 'concrete', section: secs.length > 1 ? tp('building.cols.sections', { n: secs.length }) : secs[0] ?? '',
        from: levels[pieces[0]?.lo ?? -1]?.id ?? g.physical.levelFrom ?? '', to: levels[pieces[pieces.length - 1]?.hi ?? -1]?.id ?? g.physical.levelTo ?? '', fixed, pieces, ids: pieces.map((p) => p.id) };
    });
    const walls = new Map<string, { id: number; name: string; wall: true; typology: string; section: string; from: string; to: string; fixed: boolean; pieces: never[]; ids: number[] }>();
    for (const g of physicalGroups().filter((x) => x.physical.kind === 'wall')) {
      const w = walls.get(g.name);
      const lo = levels.findIndex((l) => l.id === g.physical.levelFrom), hi = levels.findIndex((l) => l.id === g.physical.levelTo);
      const thick = (g.physical as { surface?: { thickness?: number } }).surface?.thickness;
      if (!w) walls.set(g.name, { id: g.id, name: g.name, wall: true, typology: g.physical.typology ?? 'concrete', section: thick ? `e ${Math.round(thick * 100)} cm` : '', from: g.physical.levelFrom ?? '', to: g.physical.levelTo ?? '', fixed: false, pieces: [], ids: [] });
      else {
        if (lo >= 0 && lo < levels.findIndex((l) => l.id === w.from)) w.from = g.physical.levelFrom ?? w.from;
        if (hi > levels.findIndex((l) => l.id === w.to)) w.to = g.physical.levelTo ?? w.to;
      }
    }
    const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, undefined, { numeric: true });
    return [...cols.sort(byName), ...[...walls.values()].sort(byName)];
  });

  let open = $state<number | null>(null);
  let picked = $state<number[]>([]);
  let bulkFrom = $state(''), bulkTo = $state('');
  let note = $state<string | null>(null);
  function span(id: number, from: string, to: string) {
    note = setColumnRange(id, from, to) ? null : t('building.cols.badSpan');
  }
  function bulk() {
    let n = 0;
    modelStore.batch(() => { for (const id of picked) if (setColumnRange(id, bulkFrom, bulkTo)) n++; });
    note = tp('building.cols.bulkDone', { n });
    picked = [];
  }
  function select(r: (typeof rows)[number]) {
    const g = modelStore.model.groups.get(r.id);
    uiStore.setSelection(new Set(), new Set(g?.members.elements ?? []), false);
    const base = levels.find((l) => l.id === r.from);
    if (base) uiStore.setActiveLevel(base.z);
  }
  const setK = (id: number, patch: Record<string, unknown>) => modelStore.updateElement(id, patch as never);
  const fixedPointOf = (gid: number) => ((modelStore.model.groups.get(gid)?.data as { fixedPoint?: [number, number] } | undefined)?.fixedPoint ?? [0, 0]) as [number, number];
  /** «30×40» or «30 40», cm. */
  function resize(gid: number, piece: number, text: string) {
    const m = /^\s*(\d+(?:[.,]\d+)?)\s*[x×*\s]\s*(\d+(?:[.,]\d+)?)\s*$/i.exec(text);
    const ok = m && resizeColumnPiece(piece, Number(m[1]!.replace(',', '.')) / 100, Number(m[2]!.replace(',', '.')) / 100, fixedPointOf(gid));
    note = ok ? null : t('building.cols.badSize');
  }
  const isRect = (sectionId: number) => { const sec = modelStore.sections.get(sectionId); return !!sec?.b && !!sec?.h && !sec.composite && (!sec.shape || sec.shape === 'rect'); };
  const cmOf = (sectionId: number) => { const sec = modelStore.sections.get(sectionId); return sec?.b && sec?.h ? `${Math.round(sec.b * 100)}×${Math.round(sec.h * 100)}` : ''; };
  function copyFrom(target: number, source: number) {
    const n = copyColumnFrom(target, source, (id, b, h) => resizeColumnPiece(id, b, h, fixedPointOf(target)));
    note = tp('building.cols.copied', { n });
  }
  function renumber() {
    renumberColumns(picked);
    note = tp('building.cols.renumbered', { n: picked.length });
    picked = [];
  }
  const selected = (ids: number[]) => ids.some((id) => uiStore.selectedElements.has(id));
</script>

{#if rows.length}
  <section class="pk-card cl" data-testid="building-column-list">
    <h4 class="pk-heading">{tp('building.cols.title', { n: rows.length })}</h4>
    <table class="cl-t">
      <thead><tr><th></th><th>{t('building.cols.name')}</th><th>{t('building.cols.section')}</th><th>{t('planDraw.from')}</th><th>{t('planDraw.to')}</th><th title={t('building.fixBase')}>{t('building.cols.base')}</th><th></th></tr></thead>
      <tbody>
        {#each rows as r (r.id)}
          <tr class:cl-sel={selected(r.ids)} data-testid="column-row-{r.name}">
            <td>{#if !r.wall}<input type="checkbox" bind:group={picked} value={r.id} aria-label={r.name} />{/if}</td>
            <td><button class="cl-name" onclick={() => select(r)} title={t(`physical.typ.${r.typology}`)}>{r.name}</button>{#if r.wall}<span class="cl-tag">{t('planDraw.wall')}</span>{/if}</td>
            <td class="cl-sec">{r.section}</td>
            <td>{#if r.wall}{levels.find((l) => l.id === r.from)?.name ?? ''}{:else}
              <select value={r.from} onchange={(e) => span(r.id, e.currentTarget.value, r.to)} aria-label={tp('building.cols.fromOf', { name: r.name })} data-testid="column-from-{r.name}">
                {#each levels.slice(0, -1) as l (l.id)}<option value={l.id}>{l.name}</option>{/each}
              </select>{/if}</td>
            <td>{#if r.wall}{levels.find((l) => l.id === r.to)?.name ?? ''}{:else}
              <select value={r.to} onchange={(e) => span(r.id, r.from, e.currentTarget.value)} aria-label={tp('building.cols.toOf', { name: r.name })} data-testid="column-to-{r.name}">
                {#each levels.slice(1) as l (l.id)}<option value={l.id}>{l.name}</option>{/each}
              </select>{/if}</td>
            <td class="cl-c">{#if r.wall}{r.fixed ? '▣' : ''}{:else}<input type="checkbox" checked={r.fixed} onchange={(e) => setColumnBase(r.id, e.currentTarget.checked)} aria-label={tp('building.cols.baseOf', { name: r.name })} data-testid="column-base-{r.name}" />{/if}</td>
            <td>{#if !r.wall}<button class="cl-open" onclick={() => (open = open === r.id ? null : r.id)} aria-expanded={open === r.id} aria-label={t('building.cols.pieces')} data-testid="column-open-{r.name}">{open === r.id ? '▾' : '▸'}</button>{/if}</td>
          </tr>
          {#if open === r.id}
            <tr class="cl-detail"><td colspan="7">
              <table class="cl-p">
                <thead><tr><th>{t('building.cols.storey')}</th><th>{t('building.cols.section')}</th><th>{t('building.col.kStrong')}</th><th>{t('building.col.kWeak')}</th><th>{t('building.col.pinnedHead')}</th></tr></thead>
                <tbody>
                  {#each r.pieces as p (p.id)}
                    {@const e = modelStore.elements.get(p.id)}
                    {#if e}
                      <tr>
                        <td>{levels[p.lo]?.name ?? ''}</td>
                        <td>{#if isRect(e.sectionId)}<input class="cl-size" value={cmOf(e.sectionId)} onchange={(ev) => resize(r.id, p.id, ev.currentTarget.value)} aria-label={tp('building.cols.sizeOf', { name: r.name, storey: levels[p.lo]?.name ?? '' })} data-testid="column-size-{r.name}-{p.lo}" />{:else}{modelStore.sections.get(e.sectionId)?.name ?? ''}{/if}</td>
                        <td><input class="cl-num" type="number" step="0.05" min="0.5" value={e.kStrong ?? 1} onchange={(ev) => setK(p.id, { kStrong: Number(ev.currentTarget.value) })} /></td>
                        <td><input class="cl-num" type="number" step="0.05" min="0.5" value={e.kWeak ?? 1} onchange={(ev) => setK(p.id, { kWeak: Number(ev.currentTarget.value) })} /></td>
                        <td><input type="checkbox" checked={!!(e.releaseJ?.my && e.releaseJ?.mz)} onchange={(ev) => setK(p.id, { releaseJ: ev.currentTarget.checked ? { my: true, mz: true, t: false } : undefined })} /></td>
                      </tr>
                    {/if}
                  {/each}
                </tbody>
              </table>
              <label class="cl-copy">{t('building.cols.copyFrom')}
                <select value="" onchange={(ev) => { const v = Number(ev.currentTarget.value); if (v) copyFrom(r.id, v); ev.currentTarget.value = ''; }} data-testid="column-copy-{r.name}">
                  <option value="">—</option>
                  {#each rows.filter((x) => !x.wall && x.id !== r.id) as o (o.id)}<option value={o.id}>{o.name}</option>{/each}
                </select>
              </label>
            </td></tr>
          {/if}
        {/each}
      </tbody>
    </table>
    {#if picked.length}
      <div class="cl-bulk" data-testid="column-bulk">
        <span>{tp('building.cols.picked', { n: picked.length })}</span>
        <button class="pk-btn" onclick={renumber} title={t('building.cols.renumberHint')} data-testid="column-renumber">{t('building.cols.renumber')}</button>
        <select bind:value={bulkFrom} aria-label={t('planDraw.from')}>{#each levels.slice(0, -1) as l (l.id)}<option value={l.id}>{l.name}</option>{/each}</select>
        <select bind:value={bulkTo} aria-label={t('planDraw.to')}>{#each levels.slice(1) as l (l.id)}<option value={l.id}>{l.name}</option>{/each}</select>
        <button class="pk-btn" disabled={!bulkFrom || !bulkTo} onclick={bulk} data-testid="column-bulk-apply">{t('building.cols.bulk')}</button>
      </div>
    {/if}
    {#if note}<p class="pk-hint" role="status">{note}</p>{/if}
  </section>
{/if}

<style>
  .cl-t { width: 100%; border-collapse: collapse; font-size: 0.68rem; }
  .cl-t th { text-align: left; font-weight: 500; color: var(--st-text-3); padding: 1px 3px; }
  .cl-t td { padding: 1px 3px; border-top: 1px solid var(--st-hair); }
  .cl-t select { font: inherit; max-width: 4.6rem; }
  .cl-name { border: none; background: none; color: var(--st-text); font: inherit; font-weight: 600; cursor: pointer; padding: 0; }
  .cl-tag { margin-left: 4px; font-size: 0.6rem; color: var(--st-text-3); }
  .cl-sec { color: var(--st-text-2); max-width: 6rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cl-c { text-align: center; color: var(--st-text-3); }
  .cl-open { border: none; background: none; color: var(--st-text-3); cursor: pointer; }
  .cl-detail td { background: var(--st-surface-2); }
  .cl-p { border-collapse: collapse; font-size: 0.64rem; }
  .cl-p th { font-weight: 500; color: var(--st-text-3); padding: 0 4px; text-align: left; }
  .cl-p td { padding: 0 4px; }
  .cl-num { width: 3.6em; font: inherit; }
  .cl-size { width: 4.6em; font: inherit; }
  .cl-sel td { background: var(--st-surface-3); }
  .cl-copy { display: inline-flex; align-items: center; gap: 4px; margin-top: 4px; font-size: 0.64rem; color: var(--st-text-2); }
  .cl-bulk { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin-top: 6px; font-size: 0.68rem; }
</style>
