<script lang="ts">
  import { t, tp } from '../../../lib/i18n';
  import { uiStore } from '../../../lib/store';
  import { architecture } from '../../../lib/store/architecture';
  import { ROOM_CATEGORY_LOADS } from '../../../lib/cad/rooms';
  import { constructionProps } from '../../../lib/engine/architecture/architecture';
  import { sayArea, sayLength, saySize, sayVolume } from '../../../lib/building/format';
  import { currentBuilding } from '../../../lib/building/project';
  import { directionOf } from '../../../lib/building/wall-bodies';
  import { roomMeasure } from '../../../lib/building/building';
  import { moveCorner, updateFloor, updateOpening, updateRoof, updateRoom, updateSection, updateWall } from '../../../lib/building/edit-architecture';
  import { makeBearing, makePartition, resizeStructure, sizeOf } from '../../../lib/building/edit-structure';
  import { bimUi } from '../../../lib/building/ui.svelte';
  import UnitInput from '../../UnitInput.svelte';
  import InfoTip from '../../InfoTip.svelte';

  let { onremove, onclose }: { onremove: () => void; onclose: () => void } = $props();
  const a = $derived(architecture());
  const b = $derived(currentBuilding());
  const ids = $derived([...bimUi.selected]);
  const e = $derived(ids.length === 1 ? b.byUid.get(ids[0]!) : undefined);
  const section = $derived(ids.length === 1 ? a.sections?.find((s) => s.id === ids[0]) : undefined);
  const many = $derived(ids.map((id) => b.byUid.get(id)).filter((x): x is NonNullable<typeof x> => !!x));
  const levelName = (id: string | undefined) => b.levels.find((l) => l.id === id)?.name ?? '—';
  const ok = (r: string | null) => { if (r) uiStore.toast(t(`bim.refused.${r}`), 'error'); };
  const of = (kind: 'wall' | 'floor' | 'roof') => a.constructions.filter((c) => c.kind === kind);
  const door = $derived(e?.opening ? a.walls.flatMap((w) => w.openings ?? []).find((o) => o.id === e.uid) : undefined);
  const types = $derived((a.openingTypes ?? []).filter((x) => x.kind === e?.kind));

  function setLength(L: number) {
    const w = e!.wall!, { u } = directionOf(w);
    ok(moveCorner(w.levelId, w.b, { x: w.a.x + u.x * L, y: w.a.y + u.y * L }));
  }
  function bearing(on: boolean) {
    const r = on ? makeBearing(e!.uid) : makePartition(e!.uid, of('wall').find((c) => Math.abs(constructionProps(c).thickness - e!.line!.thickness) < 0.006)?.id ?? of('wall')[0]!.id, (k, w) => `${k === 'door' ? 'P' : 'V'}${Math.round(w * 100)}`);
    if ('problem' in r) uiStore.toast(t(`bim.refused.${r.problem}`), 'error'); else bimUi.pick([r.uid]);
  }
  const size = $derived(e?.source === 'structure' ? sizeOf(e) : null);
  function resize(next: Parameters<typeof resizeStructure>[1]) { const was = e!.uid; ok(resizeStructure(e!, next)); if (currentBuilding().byUid.has(was)) bimUi.pick([was]); }
  const finishes = ['floor', 'walls', 'ceiling'] as const;
</script>

<aside class="insp" data-testid="bim-inspector">
  <header>
    <strong>{e ? `${t(`bim.kind.${e.kind}`)} ${e.mark}` : section ? `${t('bim.kind.section')} ${section.name}` : many.length ? tp('bim.selected', { n: many.length }) : ids.length ? t('bim.kind.separator') : t('bim.nothing')}</strong>
    <button class="x" onclick={onclose} aria-label={t('account.close')}>×</button>
  </header>

  {#if e}
    <dl>
      <dt>{t('bim.level')}</dt><dd>{levelName(e.levelId)}</dd>
      {#if e.source === 'structure' && !e.opening}<dt>{t('bim.belongs')}</dt><dd>{t('bim.structure')}<InfoTip text={t('bim.structureTip')} /></dd>{/if}
      {#if e.typeName && e.source === 'structure'}<dt>{t('bim.typeLabel')}</dt><dd>{e.typeName}</dd>{/if}
      {#if e.material}<dt>{t('bim.material')}</dt><dd>{e.material}</dd>{/if}
    </dl>

    {#if e.wall}
      {@const w = e.wall}
      <label>{t('bim.mark')}<input value={w.name} onchange={(x) => ok(updateWall(w.id, { name: x.currentTarget.value.trim() || w.name }))} /></label>
      <label>{t('bim.typeLabel')}<select value={w.constructionId} onchange={(x) => ok(updateWall(w.id, { constructionId: x.currentTarget.value }))} data-testid="insp-type">{#each of('wall') as c (c.id)}<option value={c.id}>{c.name} · {saySize(constructionProps(c).thickness)}</option>{/each}</select></label>
      <label>{t('bim.length')}<span><UnitInput value={directionOf(w).length} qty="length" onchange={setLength} testid="insp-length" /></span></label>
      <label>{t('bim.top')}<select value={w.topLevelId ?? ''} onchange={(x) => ok(updateWall(w.id, { topLevelId: x.currentTarget.value || undefined, height: e.line!.z1 - e.line!.z0 }))}><option value="">{t('bim.ownHeight')}</option>{#each b.levels.filter((l) => l.z > (b.levels.find((q) => q.id === w.levelId)?.z ?? 0)) as l (l.id)}<option value={l.id}>{l.name}</option>{/each}</select></label>
      {#if !w.topLevelId}<label>{t('bim.height')}<span><UnitInput value={w.height} qty="length" onchange={(v) => ok(updateWall(w.id, { height: v }))} /></span></label>{/if}
      <label class="row"><input type="checkbox" checked={!!w.exterior} onchange={(x) => ok(updateWall(w.id, { exterior: x.currentTarget.checked || undefined }))} />{t('bim.exterior')}</label>
      <label class="row"><input type="checkbox" checked={w.toRoof ?? !!w.exterior} onchange={(x) => ok(updateWall(w.id, { toRoof: x.currentTarget.checked }))} />{t('bim.toRoof')}</label>
    {/if}
    {#if e.kind === 'wall' && e.line && (e.wall || e.piece?.groupId !== undefined)}
      <label class="row"><input type="checkbox" checked={e.source === 'structure'} onchange={(x) => bearing(x.currentTarget.checked)} data-testid="insp-bearing" />{t('bim.bearing')}<InfoTip text={t('bim.bearingTip')} /></label>
    {/if}

    {#if size}
      {#if 'thickness' in size}<label>{t('bim.thickness')}<span><UnitInput value={size.thickness} qty="sectionDim" onchange={(v) => resize({ thickness: v })} testid="insp-thickness" /></span></label>
      {:else}<label>{t('bim.width')}<span><UnitInput value={size.b} qty="sectionDim" onchange={(v) => resize({ b: v, h: size.h })} testid="insp-b" /></span></label>
        <label>{t(e.kind === 'column' ? 'bim.depth' : 'bim.height')}<span><UnitInput value={size.h} qty="sectionDim" onchange={(v) => resize({ b: size.b, h: v })} testid="insp-h" /></span></label>{/if}
    {/if}

    {#if door}
      <label>{t('bim.mark')}<input value={door.mark ?? ''} onchange={(x) => ok(updateOpening(door.id, { mark: x.currentTarget.value.trim() }))} /></label>
      <label>{t('bim.typeLabel')}<select value={door.typeId} onchange={(x) => ok(updateOpening(door.id, { typeId: x.currentTarget.value, sill: undefined }))} data-testid="insp-opening-type">{#each types as x (x.id)}<option value={x.id}>{x.name} · {saySize(x.width)} × {saySize(x.height)}</option>{/each}</select></label>
      <label>{t('bim.sill')}<span><UnitInput value={e.opening!.z0 - e.line!.z0} qty="length" onchange={(v) => ok(updateOpening(door.id, { sill: v }))} /></span></label>
      {#if e.kind === 'door'}<div class="btns"><button onclick={() => ok(updateOpening(door.id, { flipHand: !door.flipHand }))}>{t('bim.flipHand')}</button><button onclick={() => ok(updateOpening(door.id, { flipSide: !door.flipSide }))}>{t('bim.flipSide')}</button></div>{/if}
    {/if}

    {#if e.room}
      {@const r = e.room}{@const m = roomMeasure(e)}
      {#if e.space === null}<p class="warn" role="status">{t('bim.roomOpen')}</p>{/if}
      <label>{t('bim.number')}<input value={r.number ?? ''} onchange={(x) => updateRoom(r.id, { number: x.currentTarget.value.trim() })} /></label>
      <label>{t('bim.name')}<input value={r.name} onchange={(x) => updateRoom(r.id, { name: x.currentTarget.value.trim() || r.name })} data-testid="insp-room-name" /></label>
      <label>{t('arch.col.use')}<select value={r.use ?? ''} onchange={(x) => updateRoom(r.id, { use: x.currentTarget.value || undefined })}><option value="">—</option>{#each Object.keys(ROOM_CATEGORY_LOADS) as u (u)}<option value={u}>{t(`cad.assume.roomCat.${u}`)}</option>{/each}</select></label>
      <label>{t('bim.height')}<span><UnitInput value={r.height} qty="length" onchange={(v) => updateRoom(r.id, { height: v })} /></span></label>
      {#each finishes as k (k)}<label>{t(`bim.finish.${k}`)}<input value={r.finishes?.[k] ?? ''} onchange={(x) => updateRoom(r.id, { finishes: { ...r.finishes, [k]: x.currentTarget.value.trim() || undefined } })} /></label>{/each}
      <dl><dt>{t('bim.area')}</dt><dd>{sayArea(m.area)}</dd><dt>{t('bim.perimeter')}</dt><dd>{sayLength(m.perimeter)}</dd></dl>
    {/if}

    {#if e.floor}
      {@const f = e.floor}
      <label>{t('bim.typeLabel')}<select value={f.constructionId} onchange={(x) => updateFloor(f.id, { constructionId: x.currentTarget.value })}>{#each of('floor') as c (c.id)}<option value={c.id}>{c.name}</option>{/each}</select></label>
      <label>{t(f.role === 'ceiling' ? 'bim.clear' : 'bim.topAt')}<span><UnitInput value={f.offset} qty="length" onchange={(v) => updateFloor(f.id, { offset: v })} /></span></label>
    {/if}

    {#if e.roof}
      {@const r = e.roof}
      <label>{t('bim.typeLabel')}<select value={r.constructionId} onchange={(x) => updateRoof(r.id, { constructionId: x.currentTarget.value })}>{#each of('roof') as c (c.id)}<option value={c.id}>{c.name}</option>{/each}</select></label>
      <label>{t('bim.eaves')}<span><UnitInput value={r.offset} qty="length" onchange={(v) => updateRoof(r.id, { offset: v })} /></span></label>
      <p class="sub">{t('bim.sideSlopes')}</p>
      <div class="slopes">{#each r.slopes as s, i (i)}<label>{i + 1}<input type="number" min="0" max="79" value={s} onchange={(x) => { const v = Number(x.currentTarget.value), p = updateRoof(r.id, { slopes: r.slopes.map((q, k) => (k === i ? v : q)) }); if (p) { uiStore.toast(t('bim.refused.shape'), 'error'); x.currentTarget.value = String(s); } }} /></label>{/each}</div>
    {/if}

    <dl>
      {#if e.area !== undefined && !e.room}<dt>{t('bim.area')}</dt><dd>{sayArea(e.area)}</dd>{/if}
      {#if e.volume > 0}<dt>{t('bim.volume')}</dt><dd data-testid="insp-volume">{sayVolume(e.volume)}</dd>{/if}
    </dl>
  {:else if section}
    <label>{t('bim.name')}<input value={section.name} onchange={(x) => updateSection(section.id, { name: x.currentTarget.value.trim() || section.name })} /></label>
    <label>{t('bim.depth')}<span><UnitInput value={section.depth} qty="length" onchange={(v) => updateSection(section.id, { depth: v })} /></span></label>
    <div class="btns"><button onclick={() => { bimUi.sectionId = section.id; bimUi.view = 'section'; }}>{t('bim.seeSection')}</button><button onclick={() => updateSection(section.id, { a: section.b, b: section.a })}>{t('bim.lookOther')}</button></div>
  {:else if many.length}
    <dl><dt>{t('bim.volume')}</dt><dd>{sayVolume(many.reduce((s, x) => s + x.volume, 0))}</dd></dl>
  {:else}<p class="sub">{t('bim.pickHint')}</p>{/if}
  {#if ids.length}<button class="del" onclick={onremove} data-testid="bim-delete">{t('bim.delete')}</button>{/if}
</aside>

<style>
  .insp { width: 280px; flex: none; border-left: 1px solid var(--st-hair); background: var(--st-surface); overflow-y: auto; padding: 0 14px 16px; font-size: 0.78rem; display: flex; flex-direction: column; gap: 9px; }
  header { position: sticky; top: 0; background: var(--st-surface); padding: 11px 0 9px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--st-hair); z-index: 1; }
  header strong { font-size: 0.86rem; }
  .x { border: none; background: none; color: var(--st-text-2); font-size: 1.2rem; line-height: 1; width: 28px; height: 28px; cursor: pointer; }
  label { display: grid; grid-template-columns: 40% 1fr; align-items: center; gap: 8px; color: var(--st-text-2); }
  label:has(> [data-testid='insp-type']) { grid-template-columns: 1fr; gap: 4px; }
  label.row { display: flex; color: var(--st-text); }
  input:not([type='checkbox']), select, .insp :global(input[type='number']) { width: 100%; box-sizing: border-box; min-width: 0; height: 28px; padding: 0 7px; font: inherit; color: var(--st-text); background: var(--st-surface-3); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); }
  label > span { display: flex; align-items: center; gap: 4px; min-width: 0; }
  label > span :global(input) { flex: 1; }
  dl { display: grid; grid-template-columns: 40% 1fr; gap: 5px 8px; margin: 0; }
  dt { color: var(--st-text-2); } dd { margin: 0; color: var(--st-text); font-variant-numeric: tabular-nums; }
  .sub { margin: 0; color: var(--st-text-2); }
  .warn { margin: 0; padding: 7px 9px; background: var(--st-warn-bg); color: var(--st-warn); border-radius: var(--st-radius); }
  .btns { display: flex; gap: 6px; } .btns button { flex: 1; }
  button:not(.x) { min-height: 30px; padding: 4px 10px; font: inherit; color: var(--st-text); background: var(--st-surface-3); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); cursor: pointer; }
  button:not(.x):hover { border-color: var(--st-interactive); }
  .del { margin-top: 6px; color: var(--st-danger) !important; }
  .slopes { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; } .slopes label { grid-template-columns: 14px 1fr; }
  @media (max-width: 767px) { .insp { position: absolute; left: 0; right: 0; bottom: 0; width: auto; max-height: 52%; border-left: none; border-top: 1px solid var(--st-hair-strong); z-index: 5; box-shadow: 0 -8px 24px rgba(0, 0, 0, 0.25); } input:not([type='checkbox']), select, .insp :global(input[type='number']) { height: 38px; font-size: 16px; } button:not(.x) { min-height: 42px; } .x { width: 42px; height: 42px; } }
</style>
