<script lang="ts">
  import { t } from '../../../../lib/i18n';
  import { frameOf } from '../../../../lib/building/permit/shapes';
  import { permitData, rectangleOf, setLot, setPermit, setRectangle, type Ask } from '../../../../lib/building/permit/review';
  import type { PermitCode } from '../../../../lib/building/permit/rules';
  import { sayLength } from '../../../../lib/building/format';
  import { bimUi } from '../../../../lib/building/ui.svelte';
  import UnitInput from '../../../UnitInput.svelte';

  let { code, asks }: { code: PermitCode; asks: readonly Ask[] } = $props();
  const d = $derived(permitData()), lot = $derived(d.lot), rect = $derived(rectangleOf(lot)), frame = $derived(lot ? frameOf(lot.outline, lot.front) : null);
  let width = $state(NaN), depth = $state(NaN);
  const asked = (k: string) => asks.some((x) => x.what === k);
  const FLAGS = ['blockSpecial', 'corner', 'nearCorner'] as const, LENGTHS = ['street', 'blockDepth', 'inner', 'basement'] as const;
  function size(w: number, h: number) { width = w; depth = h; if (w > 1 && h > 1) setRectangle(w, h); }
  const answer = (v: string) => (v === 'yes' ? true : v === 'no' ? false : undefined);
</script>

<div class="lot-form">
  <p class="code"><strong>{code.place}</strong></p>
  {#if !lot || rect}
    <label><span>{t('bim.permit.width')}</span><UnitInput value={rect?.width ?? width} qty="length" onchange={(v) => size(v, rect?.depth ?? depth)} testid="lot-width" /></label>
    <label><span>{t('bim.permit.depth')}</span><UnitInput value={rect?.depth ?? depth} qty="length" onchange={(v) => size(rect?.width ?? width, v)} testid="lot-depth" /></label>
  {:else if frame}<dl><dt>{t('bim.permit.width')}</dt><dd>{sayLength(frame.width)}</dd><dt>{t('bim.permit.depth')}</dt><dd>{sayLength(frame.depth)}</dd></dl>{/if}
  <button onclick={() => (bimUi.permit.corners = [])} data-testid="lot-draw">{t('bim.permit.draw')}</button>
  {#if lot}
    <label class:ask={asked('unit')}><span>{t('bim.permit.ask.unit')}</span><select value={lot.unit ?? ''} onchange={(e) => setLot({ unit: e.currentTarget.value || undefined })} data-testid="lot-unit"><option value="">{t('bim.permit.unknown')}</option>{#each Object.entries(code.units) as [k, name] (k)}<option value={k}>{name}</option>{/each}</select></label>
    {#each LENGTHS.slice(0, 2) as k (k)}<label class:ask={asked(k)}><span>{t(`bim.permit.ask.${k}`)}</span><UnitInput value={lot[k] ?? NaN} qty="length" onchange={(v) => setLot({ [k]: v > 0 ? v : undefined })} onempty={() => setLot({ [k]: undefined })} testid="lot-{k}" /></label>{/each}
    {#each FLAGS as k (k)}<label class:ask={asked(k)}><span>{t(`bim.permit.ask.${k}`)}</span><select value={lot[k] === undefined ? '' : lot[k] ? 'yes' : 'no'} onchange={(e) => setLot({ [k]: answer(e.currentTarget.value) })} data-testid="lot-{k}"><option value="">{t('bim.permit.unknown')}</option><option value="no">{t('bim.permit.no')}</option><option value="yes">{t('bim.permit.yes')}</option></select></label>{/each}
    {#each LENGTHS.slice(2) as k (k)}<label class:ask={asked(`${k}Act`)}><span>{t(`bim.permit.ask.${k}Act`)}</span><UnitInput value={lot[k] ?? NaN} qty="length" onchange={(v) => setLot({ [k]: v > 0 ? v : undefined })} onempty={() => setLot({ [k]: undefined })} testid="lot-{k}" /></label>{/each}
    <label><span>{t('bim.permit.field.datum')}</span><UnitInput value={lot.datum} qty="length" onchange={(v) => setLot({ datum: v })} /></label>
  {/if}
  <h3>{t('bim.permit.doors')}</h3>
  {#each ['width', 'height'] as const as k (k)}<label class:ask={asked('doorLoss')}><span>{t(`bim.permit.field.door.${k}`)}</span><UnitInput value={d.doorLoss?.[k] ?? NaN} qty="length" onchange={(v) => setPermit({ doorLoss: { ...d.doorLoss, [k]: Math.max(0, v) } })} onempty={() => setPermit({ doorLoss: { ...d.doorLoss, [k]: undefined } })} testid="door-{k}" /></label>{/each}
  <button class="next" onclick={() => (bimUi.permit.tab = 'rooms')}>{t('bim.permit.toRooms')}</button>
</div>

<style>
  .lot-form { display: flex; flex-direction: column; gap: 9px; font-size: 0.79rem; }
  p { margin: 0; } h3 { margin: 10px 0 0; font-size: 0.82rem; }
  label { display: grid; grid-template-columns: 1fr 104px 24px; align-items: center; gap: 8px; color: var(--st-text-2); padding-left: 8px; border-left: 3px solid transparent; }
  label:has(select) { grid-template-columns: 1fr 166px; }
  .ask { border-left-color: var(--st-warn); color: var(--st-text); }
  .lot-form :global(input), select { width: 100%; min-width: 0; box-sizing: border-box; height: 30px; padding: 0 7px; font: inherit; color: var(--st-text); background: var(--st-surface-3); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); }
  button { min-height: 32px; padding: 5px 11px; font: inherit; color: var(--st-text); background: var(--st-surface-3); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); cursor: pointer; } button:hover { border-color: var(--st-interactive); }
  .next { margin-top: 8px; }
  dl { display: grid; grid-template-columns: 1fr auto; gap: 5px 8px; margin: 0; } dt { color: var(--st-text-2); } dd { margin: 0; font-variant-numeric: tabular-nums; }
  @media (max-width: 767px) { .lot-form :global(input), select { height: 40px; font-size: 16px; } button { min-height: 44px; } }
</style>
