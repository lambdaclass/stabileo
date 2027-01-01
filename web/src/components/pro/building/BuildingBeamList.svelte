<script lang="ts">
  import { dimSaid, dimText, fromQ, lengthSaid, unitQ } from '../../../lib/store/display-units.svelte';
  /**
   * The beams of the building, level by level (the active storey's ceiling open), each a fold.
   * Folded: its name, typology, section and length. Opened: its name, typology, width and depth or
   * profile, material and whether each end is pinned, placed again and fitted to the slabs along it
   * on each change. The lines of support with no beam are listed with them.
   */
  import { modelStore, uiStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import { physicalGroups } from '../../../lib/store/physical';
  import { elementFold } from '../../../lib/store/element-fold.svelte';
  import { sortedLevels } from '../../../lib/model/grid';
  import { storeyAt } from '../../../lib/model/storeys';
  import { boundariesAt, deleteBoundary } from '../../../lib/model/building/boundary-on-plan';
  import { beamShape, deleteElements, selectPhysical, setEndReleased, slabsAlong, type Picked } from '../../../lib/model/building/edit-physical';
  import { editBeam } from '../../../lib/model/building/element-edits';
  import { typologyFamily } from '../../../lib/model/building/typology-defaults';
  import { BEAM_PROFILE_FAMILIES } from '../../../lib/model/building/catalogue-section';
  import { buildingUi } from '../../../lib/store/building-ui.svelte';
  import ElementList from './elements/ElementList.svelte';
  import ElementItem from './elements/ElementItem.svelte';
  import MaterialSelect from './elements/MaterialSelect.svelte';
  import ProfilePick from '../../viewport/ProfilePick.svelte';

  /** The typologies a drawn beam can take again; the foundation's and the lines of support have tools of their own. */
  const EDITABLE = ['dropped', 'flat', 'inverted', 'below', 'postTensioned', 'steel', 'timber'];
  const levels = $derived(sortedLevels(modelStore.grid));
  const active = $derived.by(() => storeyAt(levels, uiStore.nodeCreateZ).ceiling?.id ?? null);
  const groups = $derived.by(() => {
    void modelStore.model.groups; void modelStore.modelVersion;
    const beams = physicalGroups().filter((g) => g.physical.kind === 'beam');
    return levels.map((l) => {
      const rows = beams.filter((g) => (g.physical.levelTo ?? g.physical.levelFrom) === l.id).flatMap((g) => {
        const sh = beamShape(g);
        if (!sh) return [];
        const els = (g.members.elements ?? []).map((id) => modelStore.elements.get(id)).filter((e): e is NonNullable<typeof e> => !!e);
        const first = els[0], last = els[els.length - 1];
        const sec = modelStore.sections.get(sh.sectionId);
        const steel = sh.typology === 'steel';
        return [{ g, id: g.id, name: g.name, sh, typology: sh.typology ?? 'dropped', size: steel ? sec?.name ?? '' : `${dimText(sh.width)}×${dimText(sh.height)}`, len: Math.hypot(sh.b.x - sh.a.x, sh.b.y - sh.a.y), spans: els.length,
          pinI: !!(first?.releaseI?.my || first?.releaseI?.mz), pinJ: !!(last?.releaseJ?.my || last?.releaseJ?.mz) }];
      }).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      const bounds = boundariesAt(l.z).map((b) => { const [p, q] = b.nodes.map((n) => modelStore.nodes.get(n)!); return { ...b, len: Math.hypot(q!.x - p!.x, q!.y - p!.y) }; });
      return { level: l, rows, bounds };
    }).filter((x) => x.rows.length || x.bounds.length);
  });
  const total = $derived(groups.reduce((n, x) => n + x.rows.length + x.bounds.length, 0));
  const fold = elementFold(() => groups.flatMap((x) => x.rows.map((r) => r.id)));
  const nameOf = (id: number) => modelStore.model.groups.get(id)?.name ?? '';

  /** Place the beam again with a change, keeping it open and picked if it was. */
  function edit(id: number, change: Parameters<typeof editBeam>[1]) {
    const was = fold.isPicked(id);
    const next = editBeam(id, change);
    if (next === null) { uiStore.toast(t('building.elements.refused.beam'), 'error'); return; }
    fold.moved(id, next);
    if (was) selectPhysical([next]);
  }
  function retype(r: { id: number; typology: string }, typology: string) {
    const fam = typologyFamily('beam', typology);
    const changed = fam !== typologyFamily('beam', r.typology);
    edit(r.id, { typology, ...(changed ? { materialId: buildingUi.materialFor(fam, 'beam') } : {}) });
  }
  /** «20×50» or «20 50», in the project's unit for sections. */
  function resize(id: number, text: string) {
    const m = /^\s*(\d+(?:[.,]\d+)?)\s*[x×*\s]\s*(\d+(?:[.,]\d+)?)\s*$/i.exec(text);
    if (!m) { uiStore.toast(t('building.cols.badSize'), 'error'); return; }
    edit(id, { width: fromQ(Number(m[1]!.replace(',', '.')), 'sectionDim'), height: fromQ(Number(m[2]!.replace(',', '.')), 'sectionDim') });
  }
  function info(g: Picked, len: number, spans: number): string {
    const along = slabsAlong(g).map(nameOf);
    return [lengthSaid(len), ...(spans > 1 ? [tp('building.beams.spans', { n: spans })] : []), ...(along.length ? [tp('building.elements.slabsAlong', { names: along.join(', ') })] : [])].join(' · ');
  }
  const pin = (g: Picked, end: 0 | 1, on: boolean) => setEndReleased(g, end, on);
</script>

<ElementList title={t('building.elements.beams')} count={total} testid="building-beam-list">
  {#each groups as grp (grp.level.id)}
    <details class="bl-lv" open={grp.level.id === active} data-testid="beam-level-{grp.level.name}">
      <summary>{grp.level.name} <span>{grp.rows.length + grp.bounds.length}</span></summary>
      {#each grp.rows as r (r.id)}
        <ElementItem id={r.id} name={r.name} kind="beam" meta={`${t(`physical.typ.${r.typology}`)} · ${r.size} · ${lengthSaid(r.len)}`}
          selected={fold.isPicked(r.id)} open={fold.open === r.id} ontoggle={(o) => fold.toggle(r.id, o)} onselect={() => selectPhysical([r.id])} ondelete={() => deleteElements([r.g])}>
          <div class="ei-grid">
            <label>{t('physical.typology')}
              <select value={r.typology} onchange={(e) => retype(r, e.currentTarget.value)} data-testid="beam-typology-{r.name}">
                {#each EDITABLE.includes(r.typology) ? EDITABLE : [r.typology, ...EDITABLE] as ty (ty)}<option value={ty}>{t(`physical.typ.${ty}`)}</option>{/each}
              </select>
            </label>
            {#if r.typology !== 'steel'}
              <label title={r.typology === 'flat' ? t('planDraw.flatHint') : ''}>b × h ({unitQ('sectionDim')})<input value="{dimText(r.sh.width)}×{dimText(r.sh.height)}" onchange={(e) => resize(r.id, e.currentTarget.value)} data-testid="beam-size-{r.name}" /></label>
            {/if}
            <MaterialSelect value={r.sh.materialId} family={typologyFamily('beam', r.typology)} onpick={(m) => edit(r.id, { materialId: m })} testid="beam-material-{r.name}" />
          </div>
          {#if r.typology === 'steel'}
            <div class="ei-row">{t('planDraw.profile')}<ProfilePick value={r.size} families={BEAM_PROFILE_FAMILIES} onpick={(p) => edit(r.id, { typology: 'steel', profile: p })} testid="beam-profile-{r.name}" /></div>
          {/if}
          <div class="ei-row">
            <label class="bl-chk" title={t('building.beams.pinHint')}><input type="checkbox" checked={r.pinI} onchange={(e) => pin(r.g, 0, e.currentTarget.checked)} data-testid="beam-pin-i-{r.name}" /> {t('building.beams.pinI')}</label>
            <label class="bl-chk" title={t('building.beams.pinHint')}><input type="checkbox" checked={r.pinJ} onchange={(e) => pin(r.g, 1, e.currentTarget.checked)} data-testid="beam-pin-j-{r.name}" /> {t('building.beams.pinJ')}</label>
          </div>
          <p class="ei-info">{info(r.g, r.len, r.spans)}</p>
        </ElementItem>
      {/each}
      {#each grp.bounds as b (b.groupId)}
        <ElementItem id={b.groupId} name={b.name} kind="boundary" meta={`${t('physical.typ.boundary')} · ${b.width ? dimSaid(b.width) : '—'} · ${lengthSaid(b.len)}`}
          selected={fold.isPicked(b.groupId)} open={fold.open === b.groupId} ontoggle={(o) => fold.toggle(b.groupId, o)} onselect={() => selectPhysical([b.groupId])} ondelete={() => deleteBoundary(b.groupId)}>
          <p class="ei-info">{t('physical.desc.beam.boundary')}</p>
        </ElementItem>
      {/each}
    </details>
  {/each}
</ElementList>

<style>
  .bl-lv { margin: 2px 0; }
  .bl-lv > summary { display: flex; align-items: center; gap: 6px; padding: 2px 0; font-size: 0.64rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: var(--st-text-2); cursor: pointer; }
  .bl-lv > summary span { font-weight: 400; color: var(--st-text-3); }
  .bl-lv > :global(.ei) { margin-left: 6px; }
  .bl-chk { display: inline-flex; align-items: center; gap: 4px; }
</style>
