<script lang="ts">
  import { dimSaid } from '../../../lib/store/display-units.svelte';
  /**
   * What the selection holds of the building, and what can be done to it, as CYPECAD's edit
   * commands but on the selection: move and copy by two points, delete (a beam between two slabs
   * asks which slab stays), and for beams extend or trim an end, set a face on a line, split,
   * join, release an end and take the type being drawn; for columns their fixed point; for slabs
   * their system, edited in place, or the type being drawn. A point is taken on the plan with the snaps and aids of the drawing.
   */
  import { t, tp } from '../../../lib/i18n';
  import { modelStore } from '../../../lib/store/model.svelte';
  import { uiStore } from '../../../lib/store/ui.svelte';
  import { planDraw } from '../../../lib/store/plan-draw.svelte';
  import { buildingUi } from '../../../lib/store/building-ui.svelte';
  import { beamAxisZ, typologyFamily } from '../../../lib/model/building/typology-defaults';
  import { sectionForProfile } from '../../../lib/model/building/catalogue-section';
  import type { P2 } from '../../../lib/model/building/draw-on-plan';
  import { slabState } from '../../../lib/model/building/element-edits';
  import SlabSystemFields from './SlabSystemFields.svelte';
  import { kindTypName } from '../../../lib/viewport3d/model-colours.svelte';
  import {
    alignBeamFace, assignType, beamShape, copyBeams, deleteElements, extendBeamTo, joinBeams, moveElements,
    selectedPhysical, selectPhysical, setEndReleased, setFixedPoint, slabsAlong, splitBeamAt, type Picked,
  } from '../../../lib/model/building/edit-physical';

  const picked = $derived.by(() => {
    void modelStore.model.groups; void uiStore.selectedElements; void uiStore.selectedShells; void uiStore.selectedPlates;
    return selectedPhysical();
  });
  const beams = $derived(picked.filter((g) => g.physical.kind === 'beam'));
  const columns = $derived(picked.filter((g) => g.physical.kind === 'column'));
  const walls = $derived(picked.filter((g) => g.physical.kind === 'wall'));
  const slabs = $derived(picked.filter((g) => g.physical.kind === 'slab'));
  const one = $derived(beams.length === 1 && picked.length === 1 ? beams[0]! : null);
  const shape = $derived.by(() => { void modelStore.modelVersion; return one ? beamShape(one) : null; });
  /** A beam that parts two slabs: deleting it asks which of them stays. */
  const parting = $derived.by(() => { void modelStore.modelVersion; return one ? slabsAlong(one) : []; });
  let asking = $state(false);
  let done = $state('');
  /** The selection an edit left, so its message goes when another selection is made, not when the edit replaces the elements. */
  let doneFor = '';
  const pickedKey = $derived(picked.map((g) => g.id).sort((a, b) => a - b).join(','));
  $effect(() => { if (pickedKey !== doneFor) { done = ''; asking = false; } });

  const levelZ = (g: Picked) => modelStore.grid?.levels.find((l) => l.id === (g.physical.levelTo ?? g.physical.levelFrom))?.z ?? uiStore.nodeCreateZ;
  const nameOf = (id: number) => modelStore.model.groups.get(id)?.name ?? `#${id}`;

  /** Select what an edit left: the beams placed again have new bars. */
  const select = (ids: number[]) => selectPhysical(ids);
  const say = (text: string) => { done = text; doneFor = selectedPhysical().map((g) => g.id).sort((a, b) => a - b).join(','); return text; };

  /** Ask for a point on the plan, at the selection's level. */
  function pick(action: string, from: P2 | null, run: (p: P2) => string | null) {
    done = '';
    const z = picked[0] ? levelZ(picked[0]) : uiStore.nodeCreateZ;
    planDraw.startPick({ action, from, z, run });
  }

  function twoPoints(action: 'move' | 'copy') {
    const list = picked;
    pick(`${action}From`, null, (base) => {
      pick(`${action}To`, base, (to) => {
        const d = { x: to.x - base.x, y: to.y - base.y };
        const before = new Set(modelStore.model.groups.keys());
        const n = action === 'move' ? moveElements(list, d) : copyBeams(list, d);
        select(action === 'move' ? list.map((g) => g.id).filter((id) => modelStore.model.groups.has(id)).concat([...modelStore.model.groups.keys()].filter((id) => !before.has(id))) : [...modelStore.model.groups.keys()].filter((id) => !before.has(id)));
        return say(tp(`buildEdit.done.${action}`, { n }));
      });
      return null;
    });
  }

  function onBeam(action: 'extend' | 'align' | 'split', g: Picked) {
    pick(action, null, (p) => {
      const r = action === 'extend' ? extendBeamTo(g, p) : action === 'align' ? alignBeamFace(g, p) : splitBeamAt(g, p);
      if (r === null) { uiStore.toast(t(`buildEdit.refused.${action}`), 'error'); return null; }
      select(Array.isArray(r) ? r : [r]);
      return say(tp(`buildEdit.done.${action}`, { name: g.name }));
    });
  }

  function join() {
    const r = joinBeams(beams);
    if (r === null) { uiStore.toast(t('buildEdit.refused.join'), 'error'); return; }
    select([r]);
    say(tp('buildEdit.done.join', { name: nameOf(r) }));
  }

  function release(which: 0 | 1, on: boolean) {
    if (!one) return;
    setEndReleased(one, which, on);
    say(t(on ? 'buildEdit.done.released' : 'buildEdit.done.fixed'));
  }

  function assign() {
    const b = planDraw.beam, s = planDraw.slab;
    const steel = b.typology === 'steel';
    const sectionId = steel ? sectionForProfile(b.profile) : null;
    if (steel && sectionId === null) { uiStore.toast(t('planDraw.refused.profile'), 'error'); return; }
    const depth = b.typology === 'flat' ? s.thickness : sectionId !== null ? modelStore.sections.get(sectionId)?.h ?? b.height : b.height;
    const width = shape?.width;
    const beam = beams.length ? {
      typology: b.typology, height: depth, axisZ: s.rise + beamAxisZ(b.typology, depth, s.thickness),
      materialId: buildingUi.materialFor(typologyFamily('beam', b.typology), 'beam'),
      ...(sectionId !== null ? { sectionId } : { rect: true as const, ...(width !== undefined ? { width } : {}) }),
    } : null;
    const slab = slabs.length ? { thickness: s.thickness, typology: s.typology, ribs: s.ribs, direction: s.angle, plankWidth: s.plankWidth, materialId: buildingUi.material('slab'), rise: s.rise, deck: s.deck, subgrade: s.subgrade } : null;
    const before = new Set(modelStore.model.groups.keys());
    const keep = picked.filter((g) => g.physical.kind !== 'beam').map((g) => g.id);
    const n = assignType(picked, beam, slab);
    select([...keep, ...[...modelStore.model.groups.keys()].filter((id) => !before.has(id))]);
    say(tp('buildEdit.done.assign', { n }));
  }

  function remove(keep?: number) {
    const n = deleteElements(picked, keep);
    uiStore.clearSelection();
    asking = false;
    say(tp('buildEdit.done.delete', { n }));
  }

  /** The selected slabs' systems, edited in place as in their list. */
  const slabFields = $derived.by(() => {
    void modelStore.model.groups; void modelStore.modelVersion;
    return slabs.slice(0, 8).flatMap((g) => { const st = slabState(g.id); return st ? [{ id: g.id, name: g.name, s: st }] : []; });
  });
  /** What the drawing bar would give: its beam to beams, its slab to slabs. */
  const barType = $derived.by(() => {
    const b = planDraw.beam, s = planDraw.slab;
    const beam = `${kindTypName('beam', b.typology)}${b.typology === 'steel' ? ` ${b.profile}` : ` · ${dimSaid(b.height)}`}`;
    const ribbed = s.typology === 'joist' || s.typology === 'waffle';
    const slab = `${kindTypName('slab', s.typology)} · ${dimSaid(ribbed ? s.ribs.h : s.thickness)}`;
    return beams.length && slabs.length ? null : beams.length ? beam : slabs.length ? slab : null;
  });
  const kinds = $derived([...new Set(picked.map((g) => t(`physical.kind.${g.physical.kind}`)))].join(', '));

  const FP = [-1, 0, 1] as const;
  const fixed = $derived(columns.length === 1 ? columns[0]!.physical.fixedPoint ?? [0, 0] : null);
</script>

{#if picked.length && !planDraw.picking}
  <section class="pk-card bs" data-testid="building-selection">
    <header class="bs-head">
      <span class="pk-heading" data-testid="building-selection-names">{picked.slice(0, 6).map((g) => g.name).join(' · ')}{picked.length > 6 ? ` +${picked.length - 6}` : ''}</span>
      <span class="bs-names">{kinds}</span>
    </header>

    {#each slabFields as sl (sl.id)}
      {#if slabFields.length > 1}<p class="bs-slab">{sl.name}</p>{/if}
      <SlabSystemFields id={sl.id} name={sl.name} s={sl.s} />
    {/each}
    {#if slabs.length > 8}<p class="pk-hint">{tp('spec.plateSystem.more', { n: slabs.length - 8 })}</p>{/if}

    <div class="bs-row bs-actions">
      {#if columns.length || walls.length || beams.length}
        <button class="pk-btn" onclick={() => twoPoints('move')} title={t('buildEdit.moveHint')} data-testid="edit-move">{t('buildEdit.move')}</button>
      {/if}
      {#if beams.length}<button class="pk-btn" onclick={() => twoPoints('copy')} title={t('buildEdit.copyHint')} data-testid="edit-copy">{t('buildEdit.copy')}</button>{/if}
      {#if beams.length || slabs.length}
        <button class="pk-btn" onclick={assign} title={t('buildEdit.assignHint')} data-testid="edit-assign">{barType ? tp('buildEdit.assignTo', { what: barType }) : t('buildEdit.assign')}</button>
      {/if}
      <button class="pk-btn bs-del" onclick={() => (parting.length === 2 ? (asking = true) : remove())} data-testid="edit-delete">{t('buildEdit.delete')}</button>
    </div>

    {#if asking}
      <div class="bs-ask" role="group" aria-label={t('buildEdit.whichSlab')} data-testid="edit-which-slab">
        <span>{t('buildEdit.whichSlab')}</span>
        {#each parting as id (id)}<button class="pk-btn" onclick={() => remove(id)} data-testid="edit-keep-{nameOf(id)}">{nameOf(id)}</button>{/each}
        <button class="pk-btn" onclick={() => (asking = false)}>{t('buildEdit.cancel')}</button>
      </div>
    {/if}

    {#if beams.length}
      <div class="bs-row">
        {#if one}
          <button class="pk-btn" onclick={() => onBeam('extend', one)} title={t('buildEdit.extendHint')} data-testid="edit-extend">{t('buildEdit.extend')}</button>
          <button class="pk-btn" onclick={() => onBeam('align', one)} title={t('buildEdit.alignHint')} data-testid="edit-align">{t('buildEdit.align')}</button>
          <button class="pk-btn" onclick={() => onBeam('split', one)} title={t('buildEdit.splitHint')} data-testid="edit-split">{t('buildEdit.split')}</button>
        {/if}
        {#if beams.length >= 2}<button class="pk-btn" onclick={join} title={t('buildEdit.joinHint')} data-testid="edit-join">{t('buildEdit.join')}</button>{/if}
      </div>
      {#if one && shape}
        <div class="bs-row" role="group" aria-label={t('buildEdit.ends')}>
          <span class="bs-label">{t('buildEdit.ends')}</span>
          {#each [0, 1] as const as k (k)}
            <label class="bs-check"><input type="checkbox" checked={shape.released[k]} onchange={(e) => release(k, e.currentTarget.checked)} data-testid="edit-release-{k}" /> {t(k === 0 ? 'buildEdit.releaseStart' : 'buildEdit.releaseEnd')}</label>
          {/each}
        </div>
      {/if}
    {/if}

    {#if fixed}
      <div class="bs-row">
        <span class="bs-label" title={t('buildEdit.fixedPointHint')}>{t('buildEdit.fixedPoint')}</span>
        <span class="bs-fp" role="radiogroup" aria-label={t('buildEdit.fixedPoint')}>
          {#each FP.toReversed() as fy (fy)}{#each FP as fx (fx)}
            <button class:on={fixed[0] === fx && fixed[1] === fy} role="radio" aria-checked={fixed[0] === fx && fixed[1] === fy} aria-label="{fx}, {fy}"
                    onclick={() => { setFixedPoint(columns, [fx, fy]); say(t('buildEdit.done.fixedPoint')); }} data-testid="edit-fp-{fx}-{fy}"></button>
          {/each}{/each}
        </span>
      </div>
    {/if}

    {#if done}<p class="pk-hint bs-done" role="status" data-testid="edit-done">✓ {done}</p>{/if}
  </section>
{/if}

<style>
  .bs { margin-bottom: 8px; }
  .bs-head { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; margin-bottom: 4px; }
  .bs-names { font-size: 0.68rem; color: var(--st-text-2); }
  .bs-row { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin: 3px 0; }
  .bs-row .pk-btn { font-size: 0.68rem; padding: 2px 8px; }
  .bs-del { color: var(--st-danger, var(--st-text)); }
  .bs-label { font-size: 0.66rem; color: var(--st-text-3); margin-right: 2px; }
  .bs-check { display: inline-flex; align-items: center; gap: 3px; font-size: 0.68rem; color: var(--st-text-2); }
  .bs-ask { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; padding: 4px 6px; margin: 4px 0; font-size: 0.68rem;
    border: 1px solid var(--st-warn, var(--st-hair-strong)); border-radius: var(--st-radius); }
  .bs-fp { display: inline-grid; grid-template-columns: repeat(3, 11px); gap: 2px; }
  .bs-fp button { width: 11px; height: 11px; padding: 0; border: 1px solid var(--st-hair-strong); border-radius: 2px; background: var(--st-surface); cursor: pointer; }
  .bs-fp button.on { background: var(--st-accent); border-color: var(--st-accent); }
  .bs-actions { margin-top: 6px; }
  .bs-slab { margin: 6px 0 2px; font-size: 0.7rem; font-weight: 600; color: var(--st-text); }
  .bs-done { margin: 2px 0 0; color: var(--st-ok); font-size: 0.66rem; }
</style>
