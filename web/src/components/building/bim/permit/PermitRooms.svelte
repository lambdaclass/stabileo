<script lang="ts">
  import { t, tp } from '../../../../lib/i18n';
  import { architecture } from '../../../../lib/store/architecture';
  import { addRoomsEverywhere } from '../../../../lib/building/edit-architecture';
  import { markRooms, permitData, setPermit } from '../../../../lib/building/permit/review';
  import { COMMON, PERMANENT, PURPOSES } from '../../../../lib/building/permit/types';
  import { sayArea } from '../../../../lib/building/format';
  import { currentBuilding } from '../../../../lib/building/project';
  import { bimUi } from '../../../../lib/building/ui.svelte';

  const ui = bimUi.permit, b = $derived(currentBuilding()), d = $derived(permitData());
  const rooms = $derived(architecture().rooms.filter((r) => r.levelId === bimUi.levelId)), common = $derived(COMMON.has(ui.purpose));
  const loose = $derived(architecture().rooms.filter((r) => !r.purpose || (!COMMON.has(r.purpose) && !d.oneDwelling && !r.dwelling)).length);
</script>

<div class="rooms">
  <p>{t('bim.permit.paint')}</p>
  <label>{t('bim.permit.purpose')}<select bind:value={ui.purpose} data-testid="brush-purpose">{#each PURPOSES as p (p)}<option value={p}>{t(`bim.purpose.${p}`)}</option>{/each}</select></label>
  {#if !d.oneDwelling}<label class:off={common}>{t('bim.permit.dwelling')}<input bind:value={ui.dwelling} maxlength="4" disabled={common} data-testid="brush-dwelling" /></label>{/if}
  <label class="ck"><input type="checkbox" checked={!!d.oneDwelling} onchange={(e) => setPermit({ oneDwelling: e.currentTarget.checked || undefined })} />{t('bim.permit.oneDwelling')}</label>
  {#if loose}<p class="warn" role="status" data-testid="rooms-loose">{tp('bim.permit.unset', { n: loose })}</p>{/if}
  {#if !rooms.length}<button onclick={() => addRoomsEverywhere(bimUi.levelId, t('bim.roomName'))}>{t('bim.allRooms')}</button>{/if}
  <ul>
    {#each rooms as r (r.id)}
      <li class:on={bimUi.selected.has(r.id)}>
        <button class="name" onclick={() => (bimUi.selected = new Set([r.id]))}>{[r.number, r.name].filter(Boolean).join(' ')}<small>{sayArea(b.byUid.get(r.id)?.area ?? 0)}</small></button>
        <div class="row">
          <select value={r.purpose ?? ''} onchange={(e) => { const p = e.currentTarget.value; markRooms([r.id], { purpose: p || undefined, dwelling: COMMON.has(p) ? undefined : r.dwelling, roomClass: PERMANENT.has(p) ? r.roomClass ?? '1' : undefined }); }} aria-label={t('bim.permit.purpose')}><option value="">—</option>{#each PURPOSES as p (p)}<option value={p}>{t(`bim.purpose.${p}`)}</option>{/each}</select>
          {#if r.purpose && !COMMON.has(r.purpose) && !d.oneDwelling}<input value={r.dwelling ?? ''} maxlength="4" onchange={(e) => markRooms([r.id], { dwelling: e.currentTarget.value.trim() || undefined })} aria-label={t('bim.permit.dwelling')} />{/if}
          {#if PERMANENT.has(r.purpose ?? '')}<select class="k" value={r.roomClass ?? '1'} onchange={(e) => markRooms([r.id], { roomClass: e.currentTarget.value as '1' | '3' })} aria-label={tp('bim.permit.classN', { n: r.roomClass ?? '1' })}><option value="1">{tp('bim.permit.classN', { n: 1 })}</option><option value="3">{tp('bim.permit.classN', { n: 3 })}</option></select>{/if}
        </div>
      </li>
    {/each}
  </ul>
  <button class="next" onclick={() => (bimUi.permit.tab = 'review')}>{t('bim.permit.toReview')}</button>
</div>

<style>
  .rooms { display: flex; flex-direction: column; gap: 9px; font-size: 0.79rem; }
  p { margin: 0; color: var(--st-text-2); } .warn { padding: 7px 9px; background: var(--st-warn-bg); color: var(--st-warn); border-radius: var(--st-radius); }
  label { display: grid; grid-template-columns: 1fr 170px; align-items: center; gap: 8px; color: var(--st-text-2); } .off { opacity: 0.45; }
  .ck { display: flex; color: var(--st-text); }
  select, input:not([type='checkbox']) { min-width: 0; box-sizing: border-box; height: 30px; padding: 0 7px; font: inherit; color: var(--st-text); background: var(--st-surface-3); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); }
  ul { list-style: none; margin: 4px 0 0; padding: 0; } li { padding: 8px; border-top: 1px solid var(--st-hair); } li.on { background: var(--st-selected-bg); }
  .name { display: flex; justify-content: space-between; align-items: center; width: 100%; padding: 0 0 6px; border: none; background: none; font: inherit; font-weight: 600; color: var(--st-text); text-align: left; cursor: pointer; } small { font-weight: 400; color: var(--st-text-2); font-variant-numeric: tabular-nums; }
  .row { display: flex; gap: 6px; } .row select { flex: 1; } .row input { width: 52px; } .row .k { flex: 0 0 96px; }
  button:not(.name) { min-height: 32px; padding: 5px 11px; font: inherit; color: var(--st-text); background: var(--st-surface-3); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); cursor: pointer; }
  @media (max-width: 767px) { select, input:not([type='checkbox']) { height: 40px; font-size: 16px; } button:not(.name) { min-height: 44px; } .name { padding: 8px 0; } }
</style>
