<script lang="ts">
  import { parseDecimal } from '../../lib/utils/numeric-input';
  import { fromQ, headed, localQ, unitQ } from '../../lib/store/display-units.svelte';
  import { t, tp, i18n } from '../../lib/i18n';
  import { area, dist } from '../../lib/plan-reading/geometry';
  import { ROOM_USES, REGION_KINDS, type PlanItem, type PlanSheet, type Pt, type RegionItem } from '../../lib/plan-reading/types';
  import { PLAN_UNITS, type PlanUnit } from '../../lib/plan-reading/units';
  import { flagShown } from '../../lib/plan-reading/flags';
  import PlanStairCard from './PlanStairCard.svelte';
  import type { TopStair } from '../../lib/plan-reading/stair-study';

  let {
    sheet,
    floors = [],
    topStorey = null,
    roof = null,
    selected,
    calibrating,
    onChange,
    onDelete,
    onCalibrate,
    onCancelCalibration,
    onStartCalibration,
    onRole,
    onUnit,
  }: {
    sheet: PlanSheet;
    floors?: Array<{ name: string; heightM: number }>;
    topStorey?: string | null;
    /** What the top storey's plan says of the selected stair and the roof. */
    roof?: TopStair | null;
    selected: PlanItem[];
    calibrating: [Pt, Pt] | null;
    onChange: (id: string, change: Partial<PlanItem>) => void;
    onDelete: (ids: string[]) => void;
    onCalibrate: (distanceM: number) => void;
    onCancelCalibration: () => void;
    onStartCalibration: () => void;
    onRole: (role: PlanSheet['role']) => void;
    onUnit: (unit: PlanUnit) => void;
  } = $props();

  const k = $derived(sheet.scale.metresPerUnit);
  const typedLength = (s: string) => fromQ(parseDecimal(s) ?? NaN, 'length');
  const fmt = (v: number, d = 2) => v.toLocaleString(i18n.locale, { maximumFractionDigits: d });
  const one = $derived(selected.length === 1 ? selected[0]! : null);
  const rooms = $derived(sheet.items.filter((i): i is RegionItem => i.kind === 'room'));
  const totalM2 = $derived(k ? rooms.reduce((s, r) => s + area(r.outline), 0) * k * k : null);
  let distance = $state('');
  const ROLES: PlanSheet['role'][] = ['plan', 'structure', 'section', 'elevation', 'site', 'other'];

  function applyCalibration(e: SubmitEvent) {
    e.preventDefault();
    const v = typedLength(distance);
    if (v > 0) { onCalibrate(v); distance = ''; }
  }
</script>

<div class="insp" data-testid="plan-inspector">
  {#if calibrating}
    <form class="pk-card cal" onsubmit={applyCalibration}>
      <h3 class="pk-heading">{t('planRead.cal.title')}</h3>
      <p class="pk-hint">{t('planRead.cal.lead')}</p>
      <div class="pk-row">
        <!-- svelte-ignore a11y_autofocus -->
        <input class="num pk-grow" inputmode="decimal" bind:value={distance} placeholder={localQ(5, 'length', 2, true)} autofocus data-testid="plan-cal-distance" />
        <span class="pk-label">{unitQ('length')}</span>
      </div>
      <div class="pk-row pk-row-end">
        <button type="button" class="pk-btn" onclick={onCancelCalibration}>{t('planRead.cancel')}</button>
        <button type="submit" class="pk-btn pk-btn-primary" data-testid="plan-cal-apply">{t('planRead.cal.apply')}</button>
      </div>
    </form>
  {:else if one}
    <section class="pk-card">
      <h3 class="pk-heading">{t(`planRead.kind.${one.kind}`)}</h3>
      {#if 'outline' in one}
        <label class="field"><span class="pk-label">{t('planRead.f.kind')}</span>
          <select value={one.kind} onchange={(e) => onChange(one.id, { kind: e.currentTarget.value as RegionItem['kind'] })}>
            {#each REGION_KINDS as kd (kd)}<option value={kd}>{t(`planRead.kind.${kd}`)}</option>{/each}
          </select>
        </label>
        {#if one.kind === 'room' || one.kind === 'stair' || one.kind === 'elevator'}
          <label class="field"><span class="pk-label">{t('planRead.f.name')}</span>
            <input value={one.name ?? ''} maxlength="60" onchange={(e) => onChange(one.id, { name: e.currentTarget.value.trim() || undefined })} data-testid="plan-insp-name" />
          </label>
        {/if}
        {#if one.kind === 'stair'}
          <PlanStairCard {sheet} region={one} {floors} {topStorey} {roof} onEdit={(edit) => onChange(one.id, { stairEdit: edit })} />
        {/if}
        {#if one.kind === 'room'}
          <label class="field"><span class="pk-label">{t('planRead.f.use')}</span>
            <select value={one.use ?? 'unknown'} onchange={(e) => { const use = e.currentTarget.value as RegionItem['use']; onChange(one.id, use === 'stair' ? { use, kind: 'stair' } : { use }); }} data-testid="plan-insp-use">
              {#each ROOM_USES as u (u)}<option value={u}>{t(`planRead.use.${u}`)}</option>{/each}
            </select>
          </label>
        {/if}
        {#if one.kind === 'room' && one.useBy?.length && one.source !== 'user'}
          <p class="pk-hint" data-testid="plan-insp-use-by">{t('planRead.useBy')}: {one.useBy.map((r) => t(`planRead.rule.${r}`)).join(' · ')}</p>
        {/if}
        {#if one.kind === 'step'}
          <label class="field"><span class="pk-label">{headed(t('planRead.f.drop'), unitQ('length'))}</span>
            <input class="num" inputmode="decimal" value={one.dropM !== undefined ? localQ(one.dropM, 'length', 2) : ''} placeholder={localQ(0.45, 'length', 2)} onchange={(e) => { const v = typedLength(e.currentTarget.value); onChange(one.id, { dropM: e.currentTarget.value.trim() && Number.isFinite(v) && Math.abs(v) <= 10 ? v : undefined }); }} data-testid="plan-insp-drop" />
          </label>
          <p class="pk-hint">{t('planRead.f.dropHint')}</p>
        {/if}
        <dl>
          <dt>{t('planRead.f.area')}</dt><dd>{k ? `${localQ(area(one.outline) * k * k, 'planArea', 1)} ${unitQ('planArea')}` : t('planRead.noScaleShort')}</dd>
          <dt>{t('planRead.f.vertices')}</dt><dd>{one.outline.length}</dd>
        </dl>
      {:else if one.kind === 'wall'}
        <label class="field"><span class="pk-label">{t('planRead.f.bearing')}</span>
          <select value={one.bearing} onchange={(e) => onChange(one.id, { bearing: e.currentTarget.value as 'unknown' })}>
            {#each ['unknown', 'bearing', 'nonBearing'] as b (b)}<option value={b}>{t(`planRead.bearing.${b}`)}</option>{/each}
          </select>
        </label>
        <label class="pk-check"><input type="checkbox" checked={!!one.exterior} onchange={(e) => onChange(one.id, { exterior: e.currentTarget.checked || undefined })} />{t('planRead.f.exterior')}</label>
        <dl><dt>{t('planRead.f.length')}</dt><dd>{k ? `${localQ(dist(one.a, one.b) * k, 'length', 2)} ${unitQ('length')}` : t('planRead.noScaleShort')}</dd></dl>
      {:else if one.kind === 'door' || one.kind === 'window'}
        <label class="field"><span class="pk-label">{t('planRead.f.kind')}</span>
          <select value={one.kind} onchange={(e) => onChange(one.id, { kind: e.currentTarget.value as 'door' })}>
            <option value="door">{t('planRead.kind.door')}</option><option value="window">{t('planRead.kind.window')}</option>
          </select>
        </label>
        <dl><dt>{t('planRead.f.length')}</dt><dd>{k ? `${localQ(dist(one.a, one.b) * k, 'length', 2)} ${unitQ('length')}` : t('planRead.noScaleShort')}</dd></dl>
      {:else if one.kind === 'column'}
        <label class="field"><span class="pk-label">{t('planRead.f.label')}</span>
          <input value={one.label ?? ''} maxlength="12" onchange={(e) => onChange(one.id, { label: e.currentTarget.value.trim() || undefined })} />
        </label>
      {:else if one.kind === 'dimension'}
        <label class="field"><span class="pk-label">{headed(t('planRead.f.value'), unitQ('length'))}</span>
          <input class="num" inputmode="decimal" value={localQ(one.valueM, 'length', 3)} onchange={(e) => { const v = typedLength(e.currentTarget.value); if (v > 0) onChange(one.id, { valueM: v }); }} />
        </label>
        <dl><dt>{t('planRead.f.measured')}</dt><dd>{k ? `${localQ(dist(one.a, one.b) * k, 'length', 2)} ${unitQ('length')}` : t('planRead.noScaleShort')}</dd></dl>
      {:else if one.kind === 'grid'}
        <label class="field"><span class="pk-label">{t('planRead.f.label')}</span>
          <input value={one.label ?? ''} maxlength="6" onchange={(e) => onChange(one.id, { label: e.currentTarget.value.trim() || undefined })} />
        </label>
      {/if}
      <div class="certainty">
        <span class="pk-label">{t('planRead.f.certainty')}</span>
        <div class="pk-tabs">
          {#each ['read', 'inferred', 'uncertain'] as c (c)}
            <button type="button" class:on={one.certainty === c} onclick={() => onChange(one.id, { certainty: c as 'read' })}>{t(`planRead.certainty.${c}`)}</button>
          {/each}
        </div>
        <span class="pk-hint">{t(`planRead.source.${one.source}`)}</span>
        {#if one.note?.startsWith('planRead.')}<span class="pk-hint why" data-testid="plan-item-note">{flagShown(one.note)}</span>{/if}
      </div>
      <div class="pk-row pk-row-end"><button type="button" class="pk-btn" onclick={() => onDelete([one.id])} data-testid="plan-insp-delete">{t('planRead.delete')}</button></div>
    </section>
  {:else if selected.length > 1}
    <section class="pk-card">
      <h3 class="pk-heading">{tp('planRead.manySelected', { n: selected.length })}</h3>
      <div class="pk-row pk-row-end"><button type="button" class="pk-btn" onclick={() => onDelete(selected.map((i) => i.id))}>{t('planRead.delete')}</button></div>
    </section>
  {:else}
    <section class="pk-card">
      <h3 class="pk-heading">{t('planRead.sheet')}</h3>
      <label class="field"><span class="pk-label">{t('planRead.f.role')}</span>
        <select value={sheet.role} onchange={(e) => onRole(e.currentTarget.value as PlanSheet['role'])} data-testid="plan-sheet-role">
          {#each ROLES as r (r)}<option value={r}>{t(`planRead.role.${r}`)}</option>{/each}
        </select>
      </label>
      {#if sheet.source.kind === 'dxf'}
        <label class="field"><span class="pk-label">{t('planRead.f.unit')}</span>
          <select value={sheet.scale.unit ?? 'm'} onchange={(e) => onUnit(e.currentTarget.value as PlanUnit)} data-testid="plan-sheet-unit">
            {#each PLAN_UNITS as u (u)}<option value={u}>{t(`planRead.unit.${u}`)}</option>{/each}
          </select>
        </label>
        {#if sheet.scale.suggestedUnit}
          <div class="suggest" role="status" data-testid="plan-unit-suggest">
            <span>{tp('planRead.unit.suggest', { unit: t(`planRead.unit.${sheet.scale.suggestedUnit}`).toLowerCase() })}</span>
            <button type="button" class="pk-btn" onclick={() => onUnit(sheet.scale.suggestedUnit!)}>{tp('planRead.unit.use', { unit: t(`planRead.unit.${sheet.scale.suggestedUnit}`).toLowerCase() })}</button>
          </div>
        {/if}
      {/if}
      <dl>
        {#if sheet.source.readBy}<dt>{t('planRead.f.readBy')}</dt><dd data-testid="plan-read-by">{t(`planRead.readBy.${sheet.source.readBy}`)}</dd>{/if}
        <dt>{t('planRead.f.scale')}</dt>
        <dd class:missing={!k} data-testid="plan-scale">{k ? t(`planRead.scaleBy.${sheet.scale.by === 'dxf' && sheet.source.format === 'dwg' ? 'dwg' : sheet.scale.by}`) : t('planRead.noScaleShort')}</dd>
        {#if sheet.scale.spread !== undefined}<dt>{t('planRead.f.spread')}</dt><dd class:missing={sheet.scale.spread > 0.05}>{fmt(sheet.scale.spread * 100, 1)} %</dd>{/if}
        <dt>{t('planRead.f.rooms')}</dt><dd>{rooms.length}</dd>
        {#if totalM2 !== null}<dt>{t('planRead.f.roomArea')}</dt><dd>{localQ(totalM2, 'planArea', 1)} {unitQ('planArea')}</dd>{/if}
        <dt>{t('planRead.f.walls')}</dt><dd>{sheet.items.filter((i) => i.kind === 'wall').length}</dd>
      </dl>
      {#if sheet.source.kind !== 'dxf'}
        <button type="button" class="pk-btn" onclick={onStartCalibration} data-testid="plan-cal-start">{k ? t('planRead.cal.redo') : t('planRead.cal.start')}</button>
      {/if}
      <p class="pk-hint">{t('planRead.inspectorHint')}</p>
    </section>
  {/if}
</div>

<style>
  .insp { display: flex; flex-direction: column; gap: 0.6rem; }
  .field { display: flex; flex-direction: column; gap: 0.2rem; margin-bottom: 0.45rem; }
  .field select, .field input, .num { font: inherit; font-size: 0.72rem; padding: 0.28rem 0.4rem; background: var(--st-surface); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); }
  .num { font-family: var(--st-mono); }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 0.2rem 0.6rem; margin: 0.25rem 0 0.6rem; font-size: 0.7rem; }
  dt { color: var(--st-text-3); }
  dd { margin: 0; color: var(--st-text); font-family: var(--st-mono); text-align: right; }
  dd.missing { color: var(--st-warn); }
  .certainty { display: flex; flex-direction: column; gap: 0.25rem; margin: 0.4rem 0 0.6rem; }
  .why { color: var(--st-warn); }
  .cal .pk-row { margin-top: 0.4rem; }
  .suggest { display: flex; flex-direction: column; gap: 0.3rem; padding: 0.4rem; margin-bottom: 0.45rem; border: 1px solid var(--st-warn); border-radius: var(--st-radius); background: var(--st-warn-bg); font-size: 0.7rem; color: var(--st-text); }
  .suggest .pk-btn { align-self: flex-start; }
</style>
