<script lang="ts">
  /**
   * Every column and wall of the building, as CYPECAD's table of columns but all at once, each a
   * fold. Folded: its name, typology, section and the storeys it spans. Opened: its name, typology,
   * profile or material, fixed point, span and base, and its pieces storey by storey with their
   * section and their buckling and end data; a wall its typology, thickness and material. Several
   * columns picked by their boxes take one span at once or are numbered again.
   */
  import { modelStore, uiStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import { physicalGroups } from '../../../lib/store/physical';
  import { buildingUi } from '../../../lib/store/building-ui.svelte';
  import { planDraw } from '../../../lib/store/plan-draw.svelte';
  import { elementFold } from '../../../lib/store/element-fold.svelte';
  import { sortedLevels } from '../../../lib/model/grid';
  import { TYPOLOGIES } from '../../../lib/model/physical';
  import { columnPieces, copyColumnFrom, renumberColumns, setColumnBase, setColumnRange } from '../../../lib/model/building/column-range';
  import { resizeColumnPiece } from '../../../lib/model/building/draw-on-plan';
  import { COLUMN_PROFILE_FAMILIES, COMPOSITE_FAMILIES } from '../../../lib/model/building/catalogue-section';
  import { typologyFamily } from '../../../lib/model/building/typology-defaults';
  import { deleteElements, selectPhysical, setFixedPoint } from '../../../lib/model/building/edit-physical';
  import { editColumn, editWall, wallThickness } from '../../../lib/model/building/element-edits';
  import { setWallOpenings, wallStorey } from '../../../lib/model/building/wall-on-plan';
  import type { WallOpening } from '../../../lib/model/building/build-on-grid';
  import ElementList from './elements/ElementList.svelte';
  import ElementItem from './elements/ElementItem.svelte';
  import MaterialSelect from './elements/MaterialSelect.svelte';
  import ProfilePick from '../../viewport/ProfilePick.svelte';
  import { profileByName } from '../../../lib/data/steel-profiles';

  const levels = $derived(sortedLevels(modelStore.grid));
  const levelName = (id: string) => levels.find((l) => l.id === id)?.name ?? '';
  const rows = $derived.by(() => {
    void modelStore.model.groups; void modelStore.modelVersion;
    const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, undefined, { numeric: true });
    const cols = physicalGroups().filter((g) => g.physical.kind === 'column').map((g) => {
      const pieces = columnPieces(g.id, levels);
      const els = pieces.map((p) => modelStore.elements.get(p.id)).filter((e): e is NonNullable<typeof e> => !!e);
      const secs = [...new Set(els.map((e) => e.sectionId))].map((id) => modelStore.sections.get(id)?.name ?? '');
      const base = els[0];
      const baseNode = base ? [base.nodeI, base.nodeJ].sort((a, b) => (modelStore.nodes.get(a)?.z ?? 0) - (modelStore.nodes.get(b)?.z ?? 0))[0] : undefined;
      const fixed = baseNode !== undefined && [...modelStore.supports.values()].some((s) => s.nodeId === baseNode);
      return { id: g.id, name: g.name, wall: false as const, typology: g.physical.typology ?? 'concrete', section: secs.length > 1 ? tp('building.cols.sections', { n: secs.length }) : secs[0] ?? '',
        profile: base ? modelStore.sections.get(base.sectionId)?.composite?.profile ?? modelStore.sections.get(base.sectionId)?.name ?? '' : '',
        materialId: base?.materialId, fixedPoint: (g.physical.fixedPoint ?? [0, 0]) as [number, number],
        from: levels[pieces[0]?.lo ?? -1]?.id ?? g.physical.levelFrom ?? '', to: levels[pieces[pieces.length - 1]?.hi ?? -1]?.id ?? g.physical.levelTo ?? '', fixed, pieces };
    });
    const walls = physicalGroups().filter((g) => g.physical.kind === 'wall').map((g) => {
      const q = (g.members.quads ?? [])[0];
      return { id: g.id, name: g.name, wall: true as const, typology: g.physical.typology ?? 'concrete', thickness: wallThickness(g.id), materialId: q !== undefined ? modelStore.quads.get(q)?.materialId : undefined,
        from: g.physical.levelFrom ?? '', to: g.physical.levelTo ?? '', openings: g.physical.openings ?? [], length: wallStorey(g.id)?.length ?? 0 };
    });
    return { cols: cols.sort(byName), walls: walls.sort(byName) };
  });
  const fold = elementFold(() => [...rows.cols, ...rows.walls].map((r) => r.id));

  let picked = $state<number[]>([]);
  let bulkFrom = $state(''), bulkTo = $state('');
  let note = $state<string | null>(null);
  const say = (ok: boolean, why: string) => { note = ok ? null : t(why); };
  /** A storey of a wall with these openings; the fold stays open on it, though it is meshed again. */
  function openings(id: number, list: WallOpening[]) {
    const r = setWallOpenings(id, list);
    if (typeof r === 'string') { note = t(r === 'fit' ? 'planDraw.refused.openingFit' : 'building.elements.refused.wall'); return; }
    note = null;
    fold.toggle(r, true);
  }
  /** One more door or window, in the first stretch of the wall it fits. */
  function addOpening(id: number, list: WallOpening[], length: number, sill: number, height: number) {
    const width = sill > 0 ? 1.2 : 0.9;
    const taken = [...list].sort((a, b) => a.offset - b.offset);
    let at = 0.3;
    for (const o of taken) { if (at + width + 0.1 <= o.offset) break; at = Math.max(at, o.offset + o.width + 0.3); }
    if (at + width >= length - 0.1) { note = t('planDraw.refused.openingFit'); return; }
    openings(id, [...list, { offset: at, width, sill, height }]);
  }
  const cmv = (m: number) => Math.round(m * 1000) / 10;
  function bulk() {
    let n = 0;
    modelStore.batch(() => { for (const id of picked) if (setColumnRange(id, bulkFrom, bulkTo)) n++; });
    note = tp('building.cols.bulkDone', { n });
    picked = [];
  }
  function select(id: number, from: string) {
    selectPhysical([id]);
    const base = levels.find((l) => l.id === from);
    if (base) uiStore.setActiveLevel(base.z);
  }
  function remove(id: number) {
    const g = physicalGroups().find((x) => x.id === id);
    if (g) deleteElements([g]);
  }
  /** «30×40» or «30 40», cm. */
  function resize(fixedPoint: [number, number], piece: number, text: string) {
    const m = /^\s*(\d+(?:[.,]\d+)?)\s*[x×*\s]\s*(\d+(?:[.,]\d+)?)\s*$/i.exec(text);
    say(!!m && resizeColumnPiece(piece, Number(m[1]!.replace(',', '.')) / 100, Number(m[2]!.replace(',', '.')) / 100, fixedPoint), 'building.cols.badSize');
  }
  const isRect = (sectionId: number) => { const sec = modelStore.sections.get(sectionId); return !!sec?.b && !!sec?.h && !sec.composite && (!sec.shape || sec.shape === 'rect'); };
  const cmOf = (sectionId: number) => { const sec = modelStore.sections.get(sectionId); return sec?.b && sec?.h ? `${Math.round(sec.b * 100)}×${Math.round(sec.h * 100)}` : ''; };
  /** Another typology; a column turned steel takes the profile it has, or the one being drawn. */
  function retype(id: number, typology: string, profile: string) {
    const materialId = buildingUi.materialFor(typologyFamily('column', typology), 'column');
    const c = planDraw.column;
    const ok = typology === 'steel' ? editColumn(id, { typology, materialId, profile: profileByName(profile) ? profile : c.profile })
      : typology === 'composite' ? editColumn(id, { typology, materialId, composite: { ...c.composite, concreteId: buildingUi.material('column') } })
      : editColumn(id, { typology, materialId });
    say(ok, 'building.elements.refused.column');
  }
  function reprofile(id: number, typology: string, profile: string) {
    const ok = typology === 'composite'
      ? editColumn(id, { typology, composite: { kind: planDraw.column.composite.kind, profile, concreteId: buildingUi.material('column') } })
      : editColumn(id, { typology: 'steel', profile });
    say(ok, 'building.elements.refused.column');
  }
  const setK = (id: number, patch: Record<string, unknown>) => modelStore.updateElement(id, patch as never);
  const FP = [-1, 0, 1] as const;
</script>

<ElementList title={t('building.elements.columns')} count={rows.cols.length + rows.walls.length} testid="building-column-list">
  {#each rows.cols as r (r.id)}
    <ElementItem id={r.id} name={r.name} kind="column" meta={`${t(`physical.typ.${r.typology}`)} · ${r.section} · ${levelName(r.from)} → ${levelName(r.to)}`}
      selected={fold.isPicked(r.id)} open={fold.open === r.id} ontoggle={(o) => fold.toggle(r.id, o)} onselect={() => select(r.id, r.from)} ondelete={() => remove(r.id)}>
      {#snippet lead()}<input type="checkbox" bind:group={picked} value={r.id} aria-label={tp('building.elements.pickOf', { name: r.name })} data-testid="column-pick-{r.name}" />{/snippet}
      <div class="ei-grid">
        <label>{t('physical.typology')}
          <select value={r.typology} onchange={(e) => retype(r.id, e.currentTarget.value, r.profile)} data-testid="column-typology-{r.name}">
            {#each TYPOLOGIES.column ?? [] as ty (ty)}<option value={ty}>{t(`physical.typ.${ty}`)}</option>{/each}
          </select>
        </label>
        <MaterialSelect value={r.materialId} family={typologyFamily('column', r.typology)} onpick={(m) => say(editColumn(r.id, { materialId: m }), 'building.elements.refused.column')} testid="column-material-{r.name}" />
        <label>{t('planDraw.from')}
          <select value={r.from} onchange={(e) => say(setColumnRange(r.id, e.currentTarget.value, r.to), 'building.cols.badSpan')} data-testid="column-from-{r.name}">
            {#each levels.slice(0, -1) as l (l.id)}<option value={l.id}>{l.name}</option>{/each}
          </select>
        </label>
        <label>{t('planDraw.to')}
          <select value={r.to} onchange={(e) => say(setColumnRange(r.id, r.from, e.currentTarget.value), 'building.cols.badSpan')} data-testid="column-to-{r.name}">
            {#each levels.slice(1) as l (l.id)}<option value={l.id}>{l.name}</option>{/each}
          </select>
        </label>
      </div>
      {#if r.typology === 'steel' || r.typology === 'composite'}
        <div class="ei-row">{t('planDraw.profile')}
          <ProfilePick value={r.profile} families={r.typology === 'composite' ? COMPOSITE_FAMILIES[planDraw.column.composite.kind] : COLUMN_PROFILE_FAMILIES} onpick={(p) => reprofile(r.id, r.typology, p)} testid="column-profile-{r.name}" />
        </div>
      {/if}
      <div class="ei-row">
        <label class="cl-chk"><input type="checkbox" checked={r.fixed} onchange={(e) => setColumnBase(r.id, e.currentTarget.checked)} data-testid="column-base-{r.name}" /> {t('building.fixBase')}</label>
        <span class="cl-fp" role="radiogroup" aria-label={t('buildEdit.fixedPoint')} title={t('buildEdit.fixedPointHint')}>
          {#each FP.toReversed() as fy (fy)}{#each FP as fx (fx)}<button class:on={r.fixedPoint[0] === fx && r.fixedPoint[1] === fy} role="radio" aria-checked={r.fixedPoint[0] === fx && r.fixedPoint[1] === fy}
            onclick={() => { const g = physicalGroups().find((x) => x.id === r.id); if (g) setFixedPoint([g], [fx, fy]); }} aria-label="{fx}, {fy}" data-testid="column-fp-{r.name}-{fx}-{fy}"></button>{/each}{/each}
        </span>
        <span class="cl-fp-l">{t('buildEdit.fixedPoint')}</span>
      </div>
      <p class="ei-sub">{t('building.cols.pieces')}</p>
      <table class="cl-p">
        <thead><tr><th>{t('building.cols.storey')}</th><th>{t('building.cols.section')}</th><th>{t('building.col.kStrong')}</th><th>{t('building.col.kWeak')}</th><th>{t('building.col.pinnedHead')}</th></tr></thead>
        <tbody>
          {#each r.pieces as p (p.id)}
            {@const e = modelStore.elements.get(p.id)}
            {#if e}
              <tr>
                <td>{levels[p.lo]?.name ?? ''}</td>
                <td>{#if isRect(e.sectionId)}<input class="cl-size" value={cmOf(e.sectionId)} onchange={(ev) => resize(r.fixedPoint, p.id, ev.currentTarget.value)} aria-label={tp('building.cols.sizeOf', { name: r.name, storey: levels[p.lo]?.name ?? '' })} data-testid="column-size-{r.name}-{p.lo}" />{:else}{modelStore.sections.get(e.sectionId)?.name ?? ''}{/if}</td>
                <td><input class="cl-num" type="number" step="0.05" min="0.5" value={e.kStrong ?? 1} onchange={(ev) => setK(p.id, { kStrong: Number(ev.currentTarget.value) })} /></td>
                <td><input class="cl-num" type="number" step="0.05" min="0.5" value={e.kWeak ?? 1} onchange={(ev) => setK(p.id, { kWeak: Number(ev.currentTarget.value) })} /></td>
                <td><input type="checkbox" checked={!!(e.releaseJ?.my && e.releaseJ?.mz)} onchange={(ev) => setK(p.id, { releaseJ: ev.currentTarget.checked ? { my: true, mz: true, t: false } : undefined })} /></td>
              </tr>
            {/if}
          {/each}
        </tbody>
      </table>
      <label class="ei-row">{t('building.cols.copyFrom')}
        <select value="" onchange={(ev) => { const v = Number(ev.currentTarget.value); if (v) note = tp('building.cols.copied', { n: copyColumnFrom(r.id, v, (id, b, h) => resizeColumnPiece(id, b, h, r.fixedPoint)) }); ev.currentTarget.value = ''; }} data-testid="column-copy-{r.name}">
          <option value="">—</option>
          {#each rows.cols.filter((x) => x.id !== r.id) as o (o.id)}<option value={o.id}>{o.name}</option>{/each}
        </select>
      </label>
    </ElementItem>
  {/each}
  {#each rows.walls as w (w.id)}
    <ElementItem id={w.id} name={w.name} kind="wall" meta={`${t(`physical.typ.${w.typology}`)} · ${w.thickness ? `e ${Math.round(w.thickness * 100)} cm` : ''} · ${levelName(w.from)} → ${levelName(w.to)}`}
      selected={fold.isPicked(w.id)} open={fold.open === w.id} ontoggle={(o) => fold.toggle(w.id, o)} onselect={() => select(w.id, w.from)} ondelete={() => remove(w.id)}>
      <div class="ei-grid">
        <label>{t('physical.typology')}
          <select value={w.typology} onchange={(e) => editWall(w.id, { typology: e.currentTarget.value })} data-testid="wall-typology-{w.name}">
            {#each TYPOLOGIES.wall ?? [] as ty (ty)}<option value={ty}>{t(`physical.typ.${ty}`)}</option>{/each}
          </select>
        </label>
        <label>{t('planDraw.thickness')} (cm)<input type="number" min="5" step="1" value={w.thickness ? Math.round(w.thickness * 100) : ''} onchange={(e) => say(editWall(w.id, { thickness: Number(e.currentTarget.value) / 100 }), 'building.elements.refused.wall')} data-testid="wall-thickness-{w.name}" /></label>
        <MaterialSelect value={w.materialId} family={null} onpick={(m) => editWall(w.id, { materialId: m })} testid="wall-material-{w.name}" />
      </div>
      <div class="cl-op" data-testid="wall-openings-{w.name}-{levelName(w.from)}">
        <span class="cl-op-h">{t('building.wall.openings')}</span>
        {#if w.openings.length}
          <table class="cl-p">
            <thead><tr><th></th><th title={t('building.wall.offsetHint')}>{t('building.wall.offset')}</th><th>{t('building.wall.width')}</th><th>{t('planDraw.sill')}</th><th>{t('planDraw.openingHeight')}</th><th></th></tr></thead>
            <tbody>
              {#each w.openings as o, k (k)}
                {@const put = (patch: Partial<WallOpening>) => openings(w.id, w.openings.map((x, i) => (i === k ? { ...x, ...patch } : x)))}
                <tr>
                  <td>{t(o.sill > 1e-6 ? 'planDraw.window' : 'planDraw.door')}</td>
                  <td><input class="cl-num" type="number" step="1" value={cmv(o.offset)} onchange={(e) => put({ offset: Number(e.currentTarget.value) / 100 })} data-testid="wall-opening-offset-{w.name}-{k}" /></td>
                  <td><input class="cl-num" type="number" min="10" step="1" value={cmv(o.width)} onchange={(e) => put({ width: Number(e.currentTarget.value) / 100 })} data-testid="wall-opening-width-{w.name}-{k}" /></td>
                  <td><input class="cl-num" type="number" min="0" step="1" value={cmv(o.sill)} onchange={(e) => put({ sill: Number(e.currentTarget.value) / 100 })} data-testid="wall-opening-sill-{w.name}-{k}" /></td>
                  <td><input class="cl-num" type="number" min="10" step="1" value={cmv(o.height)} onchange={(e) => put({ height: Number(e.currentTarget.value) / 100 })} data-testid="wall-opening-height-{w.name}-{k}" /></td>
                  <td><button class="pk-btn" onclick={() => openings(w.id, w.openings.filter((_, i) => i !== k))} aria-label={t('building.wall.removeOpening')} title={t('building.wall.removeOpening')} data-testid="wall-opening-remove-{w.name}-{k}">×</button></td>
                </tr>
              {/each}
            </tbody>
          </table>
        {/if}
        <div class="cl-op-add">
          <button class="pk-btn" onclick={() => addOpening(w.id, w.openings, w.length, 0, 2.1)} data-testid="wall-add-door-{w.name}">+ {t('planDraw.door')}</button>
          <button class="pk-btn" onclick={() => addOpening(w.id, w.openings, w.length, 1, 1.2)} data-testid="wall-add-window-{w.name}">+ {t('planDraw.window')}</button>
        </div>
        <p class="ei-info">{t('building.wall.openingsHint')}</p>
      </div>
      <p class="ei-info">{levelName(w.from)} → {levelName(w.to)}</p>
    </ElementItem>
  {/each}
  {#snippet foot()}
    {#if picked.length}
      <div class="cl-bulk" data-testid="column-bulk">
        <span>{tp('building.cols.picked', { n: picked.length })}</span>
        <button class="pk-btn" onclick={() => { renumberColumns(picked); note = tp('building.cols.renumbered', { n: picked.length }); picked = []; }} title={t('building.cols.renumberHint')} data-testid="column-renumber">{t('building.cols.renumber')}</button>
        <select bind:value={bulkFrom} aria-label={t('planDraw.from')}>{#each levels.slice(0, -1) as l (l.id)}<option value={l.id}>{l.name}</option>{/each}</select>
        <select bind:value={bulkTo} aria-label={t('planDraw.to')}>{#each levels.slice(1) as l (l.id)}<option value={l.id}>{l.name}</option>{/each}</select>
        <button class="pk-btn" disabled={!bulkFrom || !bulkTo} onclick={bulk} data-testid="column-bulk-apply">{t('building.cols.bulk')}</button>
      </div>
    {/if}
    {#if note}<p class="pk-hint" role="status">{note}</p>{/if}
  {/snippet}
</ElementList>

<style>
  .cl-chk { display: inline-flex; align-items: center; gap: 4px; }
  .cl-fp { display: inline-grid; grid-template-columns: repeat(3, 10px); gap: 2px; padding: 2px; border: 1px solid var(--st-hair-strong); border-radius: 3px; }
  .cl-fp button { width: 10px; height: 10px; padding: 0; border: 1px solid var(--st-text-3); border-radius: 50%; background: none; cursor: pointer; }
  .cl-fp button.on { background: var(--st-accent); border-color: var(--st-accent); }
  .cl-fp-l { color: var(--st-text-3); }
  .cl-p { border-collapse: collapse; font-size: 0.64rem; }
  .cl-p th { font-weight: 500; color: var(--st-text-3); padding: 0 4px; text-align: left; }
  .cl-p td { padding: 1px 4px; }
  .cl-num { width: 3.6em; font: inherit; }
  .cl-size { width: 4.6em; font: inherit; }
  .cl-op { margin-top: 6px; display: flex; flex-direction: column; gap: 4px; }
  .cl-op-h { font-size: 0.64rem; font-weight: 600; color: var(--st-text-2); }
  .cl-op-add { display: flex; gap: 4px; }
  .cl-op-add .pk-btn { font-size: 0.64rem; }
  .cl-bulk { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin-top: 6px; font-size: 0.68rem; }
</style>
