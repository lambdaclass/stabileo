<script lang="ts">
  import { t } from '../../../lib/i18n';
  import { setAdopted, type SheetRow } from '../../../lib/store/rc-sheets.svelte';
  import { sideBarsPlaced } from '../../../lib/rc-sheets/side-bars';
  import { SLAB_FACES } from '../../../lib/rc-sheets/slab-row';
  import type { BarGroup, BeamAdopted, ColumnAdopted, MeshBars, SlabAdopted, WallAdopted } from '../../../lib/rc-sheets/types';
  import { modelStore } from '../../../lib/store';
  import { designData } from '../../../lib/store/design-data';
  import { editorDiameters, numberInput } from '../../../lib/rc-sheets/view-helpers';

  import RcRoundEditor from './RcRoundEditor.svelte';

  let { row }: { row: Exclude<SheetRow, { family: 'punching' | 'footing' | 'stair' }> } = $props();

  const dd = $derived.by(() => { void modelStore.designData; return designData(); });
  const held = $derived.by((): { long: number[]; tie: number[]; mesh: number[] } => {
    if (row.family === 'beam') { const a = row.adopted; return { long: [...a.top, ...a.bottom].map((g) => g.dia).concat(a.torsionLong?.dia ?? 0), tie: [a.stirrups.dia], mesh: [] }; }
    if (row.family === 'column') { const a = row.adopted; return { long: [a.corner, a.dx, a.dy, a.inner?.dia ?? 0], tie: [a.tieDia], mesh: [] }; }
    if (row.family === 'slab') { const a = row.adopted; return { long: [], tie: [], mesh: SLAB_FACES.map((f) => a[f].dia) }; }
    const a = row.adopted; return { long: [a.boundary?.diameter ?? 0], tie: [], mesh: [a.vertical.diameter, a.horizontal.diameter] };
  });
  const LONG = $derived(editorDiameters(dd, row.family === 'column' ? 'column' : 'beam', held.long));
  const SMALL = $derived(editorDiameters(dd, 'tie', held.tie));
  const MESH = $derived(editorDiameters(dd, row.family === 'wall' ? 'wall' : 'slab', held.mesh));

  // A number box cleared or typed past its limits takes the nearest limit: a spacing or a count of 0 would stall the drawings.
  const num = (e: Event) => {
    const el = e.currentTarget as HTMLInputElement | HTMLSelectElement;
    const v = Number(el.value);
    if (!(el instanceof HTMLInputElement) || el.type !== 'number') return v;
    const lo = el.min === '' ? -Infinity : Number(el.min), hi = el.max === '' ? Infinity : Number(el.max);
    const c = numberInput(el.value, lo, hi, el.step === '' ? 1 : el.step === 'any' ? undefined : Number(el.step));
    if (Number.isFinite(c) && c !== v) el.value = String(c);
    return c;
  };
  const save = (a: BeamAdopted | ColumnAdopted | SlabAdopted | WallAdopted) => setAdopted(row.key, a);
  function wallPatch(patch: Partial<WallAdopted>) {
    if (row.family !== 'wall') return;
    save({ ...JSON.parse(JSON.stringify(row.adopted)), ...patch });
  }

  function beamGroup(face: 'bottom' | 'top', i: number, patch: Partial<BarGroup>) {
    if (row.family !== 'beam') return;
    const a: BeamAdopted = JSON.parse(JSON.stringify(row.adopted));
    const list = a[face];
    if (i > 0 && !list[i]?.count && patch.count === undefined) return;
    while (list.length <= i) list.push({ count: 0, dia: list[0]?.dia ?? 16 });
    list[i] = { ...list[i]!, ...patch };
    a[face] = list.filter((g, k) => k === 0 || g.count > 0);
    save(a);
  }
  function beamPatch(patch: Partial<BeamAdopted>) {
    if (row.family !== 'beam') return;
    save({ ...JSON.parse(JSON.stringify(row.adopted)), ...patch });
  }
  function sidesPatch(patch: { perSide?: number; dia?: number }) {
    if (row.family !== 'beam') return;
    const { perSide, dia } = { perSide: sideBarsPlaced(row.adopted).perSide, dia: row.adopted.torsionLong?.dia ?? 10, ...patch };
    beamPatch({ torsionLong: { ...row.adopted.torsionLong, perSide, count: 2 * perSide, dia } });
  }
  function columnPatch(patch: Partial<ColumnAdopted>) {
    if (row.family !== 'column') return;
    save({ ...row.adopted, ...patch });
  }
  function meshPatch(face: (typeof SLAB_FACES)[number], patch: Partial<MeshBars>) {
    if (row.family !== 'slab') return;
    const a: SlabAdopted = JSON.parse(JSON.stringify(row.adopted));
    a[face] = { ...a[face], ...patch };
    if (a[face].dia > 0 && !(a[face].spacing > 0)) a[face].spacing = 0.2;
    save(a);
  }
</script>

<div class="rce" data-testid="rc-editor">
  {#if row.family === 'beam'}
    {#each ['bottom', 'top'] as const as face (face)}
      <fieldset>
        <legend>{t(face === 'bottom' ? 'rcSheets.col.bottom' : 'rcSheets.col.top')}</legend>
        {#each [0, 1] as i (i)}
          {@const g = row.adopted[face][i] ?? { count: 0, dia: row.adopted[face][0]?.dia ?? 16 }}
          <label>
            <span>{t(i === 0 ? 'rcSheets.ed.layer1' : 'rcSheets.ed.layer2')}</span>
            <input type="number" min="0" max="20" step="1" value={g.count} aria-label={t('rcSheets.ed.count')} onchange={(e) => beamGroup(face, i, { count: num(e) })} />
            <select value={g.dia} disabled={i > 0 && !g.count} aria-label={t('rcSheets.ed.dia')} onchange={(e) => beamGroup(face, i, { dia: num(e) })}>
              {#each LONG as d (d)}<option value={d}>Ø{d}</option>{/each}
            </select>
          </label>
        {/each}
      </fieldset>
    {/each}
    <fieldset>
      <legend>{t('rcSheets.col.stirrups')}</legend>
      <label>
        <select value={row.adopted.stirrups.dia} aria-label={t('rcSheets.ed.dia')} onchange={(e) => beamPatch({ stirrups: { ...row.adopted.stirrups, dia: num(e) } })}>
          {#each SMALL as d (d)}<option value={d}>Ø{d}</option>{/each}
        </select>
        <span>{t('rcSheets.ed.legs')}</span>
        <input type="number" min="2" max="8" step="2" value={row.adopted.stirrups.legs} onchange={(e) => beamPatch({ stirrups: { ...row.adopted.stirrups, legs: num(e) } })} />
        <span>c/</span>
        <input type="number" min="5" max="40" step="2.5" value={Math.round(row.adopted.stirrups.spacing * 1000) / 10} aria-label={t('rcSheets.ed.spacing')} onchange={(e) => beamPatch({ stirrups: { ...row.adopted.stirrups, spacing: num(e) / 100 } })} />
        <span>cm</span>
      </label>
    </fieldset>
    <fieldset>
      <legend>{t('rcSheets.col.torsionLong')}</legend>
      <label>
        <span>{t('rcSheets.ed.perSide')}</span>
        <input type="number" min="0" max="12" step="1" value={sideBarsPlaced(row.adopted).perSide} data-testid="rc-beam-per-side" aria-label={t('rcSheets.ed.count')} onchange={(e) => sidesPatch({ perSide: num(e) })} />
        <select value={row.adopted.torsionLong?.dia ?? 10} aria-label={t('rcSheets.ed.dia')} onchange={(e) => sidesPatch({ dia: num(e) })}>
          {#each LONG as d (d)}<option value={d}>Ø{d}</option>{/each}
        </select>
      </label>
    </fieldset>
  {:else if row.family === 'column' && row.demand.round}
    <RcRoundEditor {row} {num} long={LONG} ties={SMALL} patch={columnPatch} />
  {:else if row.family === 'column'}
    <fieldset>
      <legend>{t('rcSheets.col.bars')}</legend>
      <label><span>{t('rcSheets.ed.corner')}</span>
        <select value={row.adopted.corner} onchange={(e) => columnPatch({ corner: num(e) })}>{#each LONG.filter((d) => d >= 12) as d (d)}<option value={d}>Ø{d}</option>{/each}</select>
      </label>
      <label><span>{t('rcSheets.ed.faceB')}</span>
        <input type="number" min="0" max="12" step="1" value={row.adopted.nx} onchange={(e) => columnPatch({ nx: num(e) })} />
        <select value={row.adopted.dx} onchange={(e) => columnPatch({ dx: num(e) })}>{#each LONG.filter((d) => d >= 12) as d (d)}<option value={d}>Ø{d}</option>{/each}</select>
      </label>
      <label><span>{t('rcSheets.ed.faceH')}</span>
        <input type="number" min="0" max="12" step="1" value={row.adopted.ny} onchange={(e) => columnPatch({ ny: num(e) })} />
        <select value={row.adopted.dy} onchange={(e) => columnPatch({ dy: num(e) })}>{#each LONG.filter((d) => d >= 12) as d (d)}<option value={d}>Ø{d}</option>{/each}</select>
      </label>
      <label><span>{t('rcSheets.ed.innerRow')}</span>
        <input type="number" min="0" max="12" step="1" value={row.adopted.inner?.nx ?? 0} aria-label={t('rcSheets.ed.faceB')} data-testid="rc-col-inner-nx" onchange={(e) => columnPatch({ inner: { ...row.adopted.inner, nx: num(e), ny: row.adopted.inner?.ny ?? 0, dia: row.adopted.inner?.dia ?? row.adopted.dx } })} />
        <input type="number" min="0" max="12" step="1" value={row.adopted.inner?.ny ?? 0} aria-label={t('rcSheets.ed.faceH')} data-testid="rc-col-inner-ny" onchange={(e) => columnPatch({ inner: { ...row.adopted.inner, nx: row.adopted.inner?.nx ?? 0, ny: num(e), dia: row.adopted.inner?.dia ?? row.adopted.dy } })} />
        <select value={row.adopted.inner?.dia ?? row.adopted.dx} aria-label={t('rcSheets.ed.dia')} onchange={(e) => columnPatch({ inner: { ...row.adopted.inner, nx: row.adopted.inner?.nx ?? 0, ny: row.adopted.inner?.ny ?? 0, dia: num(e) } })}>{#each LONG.filter((d) => d >= 12) as d (d)}<option value={d}>Ø{d}</option>{/each}</select>
        <input type="number" min="1" max="2" step="1" value={row.adopted.inner?.rows ?? 1} aria-label={t('rcSheets.ed.innerRows')} data-testid="rc-col-inner-rows" onchange={(e) => columnPatch({ inner: { nx: row.adopted.inner?.nx ?? 0, ny: row.adopted.inner?.ny ?? 0, dia: row.adopted.inner?.dia ?? row.adopted.dx, rows: Math.min(2, Math.max(1, num(e))) } })} />
      </label>
      {#if !row.checks.spacingOk}<p class="warn" role="status" data-testid="rc-col-spacing-warn">{t('rcSheets.ed.colSpacingShort')}</p>{/if}
    </fieldset>
    <fieldset>
      <legend>{t('rcSheets.col.ties')}</legend>
      <label>
        <select value={row.adopted.tieDia} onchange={(e) => columnPatch({ tieDia: num(e) })}>{#each SMALL as d (d)}<option value={d}>Ø{d}</option>{/each}</select>
        <span>c/</span>
        <input type="number" min="5" max="40" step="2.5" value={Math.round(row.adopted.tieSpacing * 1000) / 10} onchange={(e) => columnPatch({ tieSpacing: num(e) / 100 })} />
        <span>cm</span>
      </label>
      {#if row.confinement}
        <label><span>{t('rcSheets.ed.confinedTies')}</span>
          <input type="number" min="0" max={row.adopted.nx} step="1" value={row.checks.crossties.confined?.x ?? row.checks.crossties.x} aria-label={t('rcSheets.ed.faceB')} data-testid="rc-col-confined-x" onchange={(e) => columnPatch({ confined: { x: num(e), y: row.checks.crossties.confined?.y ?? row.checks.crossties.y } })} />
          <input type="number" min="0" max={row.adopted.ny} step="1" value={row.checks.crossties.confined?.y ?? row.checks.crossties.y} aria-label={t('rcSheets.ed.faceH')} data-testid="rc-col-confined-y" onchange={(e) => columnPatch({ confined: { x: row.checks.crossties.confined?.x ?? row.checks.crossties.x, y: num(e) } })} />
        </label>
      {/if}
    </fieldset>
  {:else if row.family === 'wall'}
    {#each ['vertical', 'horizontal'] as const as k (k)}
      <fieldset>
        <legend>{t(k === 'vertical' ? 'rcSheets.ed.vertical' : 'rcSheets.ed.horizontal')}</legend>
        <label>
          <select value={row.adopted[k].diameter} aria-label={t('rcSheets.ed.dia')} onchange={(e) => wallPatch({ [k]: { ...row.adopted[k], diameter: num(e) } })}>
            {#each MESH as d (d)}<option value={d}>Ø{d}</option>{/each}
          </select>
          <span>c/</span>
          <input type="number" min="5" max="45" step="2.5" value={Math.round(row.adopted[k].spacing * 1000) / 10} aria-label={t('rcSheets.ed.spacing')} onchange={(e) => wallPatch({ [k]: { ...row.adopted[k], spacing: num(e) / 100 } })} />
          <span>cm</span>
        </label>
      </fieldset>
    {/each}
    <fieldset>
      <legend>{t('rcSheets.ed.curtains')}</legend>
      <label>
        <select value={row.adopted.curtains} onchange={(e) => wallPatch({ curtains: num(e) === 1 ? 1 : 2 })}>
          <option value={1}>1</option><option value={2}>2</option>
        </select>
      </label>
    </fieldset>
    <fieldset>
      <legend>{t('rcSheets.ed.boundary')}</legend>
      <label>
        <input type="number" min="0" max="24" step="2" value={row.adopted.boundary?.count ?? 0} aria-label={t('rcSheets.ed.count')} onchange={(e) => wallPatch({ boundary: { diameter: row.adopted.boundary?.diameter ?? 16, count: num(e) } })} />
        <select value={row.adopted.boundary?.diameter ?? 16} aria-label={t('rcSheets.ed.dia')} onchange={(e) => wallPatch({ boundary: { count: row.adopted.boundary?.count ?? 4, diameter: num(e) } })}>
          {#each LONG.filter((d) => d >= 12) as d (d)}<option value={d}>Ø{d}</option>{/each}
        </select>
      </label>
    </fieldset>
  {:else}
    {#each SLAB_FACES as f (f)}
      <fieldset>
        <legend>{t(`rcSheets.face.${f}`)}</legend>
        <label>
          <select value={row.adopted[f].dia} onchange={(e) => meshPatch(f, { dia: num(e) })}>
            <option value={0}>—</option>
            {#each MESH as d (d)}<option value={d}>Ø{d}</option>{/each}
          </select>
          <span>c/</span>
          <input type="number" min="5" max="40" step="2.5" value={Math.round(row.adopted[f].spacing * 1000) / 10} onchange={(e) => meshPatch(f, { spacing: num(e) / 100 })} />
          <span>cm</span>
        </label>
      </fieldset>
    {/each}
  {/if}
  <div class="rce-actions">
    {#if row.isAdopted}
      <button type="button" class="rcs-btn" onclick={() => setAdopted(row.key, null)}>{t('rcSheets.useProposal')}</button>
    {:else}
      <span class="hint">{t('rcSheets.showingProposal')}</span>
      <button type="button" class="rcs-btn" onclick={() => setAdopted(row.key, row.proposed, false)}>{t('rcSheets.adoptProposal')}</button>
    {/if}
  </div>
</div>

<style>
  .rce { display: flex; flex-wrap: wrap; gap: 8px; align-items: flex-start; }
  .rce :global(fieldset) { border: 1px solid var(--st-hair); border-radius: 6px; padding: 4px 8px 6px; margin: 0; display: flex; flex-direction: column; gap: 4px; }
  .rce :global(legend) { font-size: 0.66rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: var(--st-text-2); padding: 0 4px; }
  .rce :global(label) { display: flex; align-items: center; gap: 4px; font-size: 0.72rem; color: var(--st-text); }
  .rce :global(label span) { color: var(--st-text-2); }
  .rce :global(input[type='number']) { width: 4.2em; }
  .rce :global(input), .rce :global(select) { font-size: 0.72rem; background: var(--st-surface); color: var(--st-text); border: 1px solid var(--st-hair); border-radius: 4px; padding: 1px 3px; }
  .rce-actions { display: flex; align-items: center; gap: 8px; align-self: center; }
  .hint { font-size: 0.7rem; color: var(--st-text-3); }
  .rce :global(.warn) { margin: 0; max-width: 22em; font-size: 0.7rem; color: var(--st-danger); }
  .rcs-btn { font-size: 0.72rem; border: 1px solid var(--st-hair); background: var(--st-surface-2); color: var(--st-text); border-radius: 4px; padding: 3px 8px; cursor: pointer; }
</style>
