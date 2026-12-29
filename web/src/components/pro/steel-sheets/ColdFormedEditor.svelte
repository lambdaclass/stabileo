<script lang="ts">
  /**
   * What the cold-formed code needs of the members of a piece and the model cannot say: whether
   * the twist of a C is restrained, how each flange is held and where it bears. Nothing is assumed: a field left as it is stays undeclared, and
   * the check that needs it says so. Writes `Element.coldFormed`, one undo step.
   */
  import { modelStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import { steelSheets } from '../../../lib/store/steel-sheets.svelte';
  import { COLD_FORMED_CODES, coldFormedCodeOf, type ColdFormedClause } from '../../../lib/engine/codes/cold-formed-codes';
  import { coldFormedGeometryOf, type ColdFormedDeclarations, type FlangeRestraint } from '../../../lib/engine/codes/argentina/cirsoc303';

  let { ids }: { ids: readonly number[] } = $props();

  const members = $derived(ids.filter((id) => coldFormedGeometryOf(modelStore.sections.get(modelStore.elements.get(id)?.sectionId ?? -1))));
  const first = $derived(members.length ? modelStore.elements.get(members[0]!)?.coldFormed ?? {} : {});

  const code = $derived(coldFormedCodeOf(steelSheets.code));
  const label = $derived.by(() => {
    const info = code && COLD_FORMED_CODES[code];
    return (key: string, on: ColdFormedClause = 'torsion') => (info?.clauses ? tp(`s100.ui.${key}`, { cl: info.clauses[on], code: info.name }) : t(`c303.ui.${key}`));
  });

  type Kind = FlangeRestraint['kind'];
  const KINDS: Kind[] = ['none', 'continuous', 'throughFastened', 'screwedInValleys'];

  let torsion = $state<'unset' | 'yes' | 'no'>('unset');
  let top = $state<Kind>('none');
  let bottom = $state<Kind>('none');
  let panel = $state(false);
  let continuous = $state(false);
  let spanRatio = $state<number | null>(null);
  let insulation = $state<number | null>(null);
  const byWorkingStress = $derived(!!code && COLD_FORMED_CODES[code].workingStress === true);
  const kindsFor = (now: Kind) => KINDS.filter((k) => now === k || (k === 'screwedInValleys' ? code === 'cirsoc303-2009' : k !== 'throughFastened' || (!byWorkingStress && code !== 'nbr14762-2010')));
  const kindText = (k: Kind) => (k === 'throughFastened' || k === 'screwedInValleys' ? label(`restraint.${k}`, 'throughFastened') : t(`c303.ui.restraint.${k}`));
  let spacing = $state(300);
  let d321 = $state(false);
  let bearingN = $state<number | null>(null);
  let fastened = $state(true);
  let method = $state<'general' | 'simplified'>('general');
  let connections = $state(false);

  $effect(() => {
    const d = first as ColdFormedDeclarations;
    torsion = d.torsionRestrained === undefined ? 'unset' : d.torsionRestrained ? 'yes' : 'no';
    top = d.topFlange?.kind ?? 'none';
    bottom = d.bottomFlange?.kind ?? 'none';
    const tf = [d.topFlange, d.bottomFlange].find((f) => f?.kind === 'throughFastened');
    panel = tf?.kind === 'throughFastened' ? tf.panelConditions : false;
    continuous = tf?.kind === 'throughFastened' ? tf.continuous ?? false : false;
    spanRatio = tf?.kind === 'throughFastened' ? tf.spanRatio ?? null : null;
    insulation = tf?.kind === 'throughFastened' ? tf.insulationMm ?? null : null;
    const sv = [d.topFlange, d.bottomFlange].find((f) => f?.kind === 'screwedInValleys');
    spacing = sv?.kind === 'screwedInValleys' ? sv.spacingMm : 300;
    d321 = sv?.kind === 'screwedInValleys' ? sv.bracingD321 : false;
    connections = d.connectionsChecked ?? false;
    bearingN = d.bearings?.[0]?.nMm ?? null;
    fastened = d.bearings?.[0]?.fastened ?? true;
    method = d.ltbMethod ?? 'general';
  });

  const positive = (v: number | null) => (v !== null && Number.isFinite(v) && v > 0 ? v : undefined);
  const valleysOk = $derived((top !== 'screwedInValleys' && bottom !== 'screwedInValleys') || positive(spacing) !== undefined);
  const restraint = (k: Kind): FlangeRestraint => (k === 'throughFastened'
    ? { kind: k, panelConditions: panel, continuous, ...(continuous && positive(spanRatio) ? { spanRatio: positive(spanRatio) } : {}), ...(!continuous && positive(insulation) ? { insulationMm: positive(insulation) } : {}) }
    : k === 'screwedInValleys' ? { kind: k, spacingMm: spacing, bracingD321: d321 } : { kind: k });

  function apply() {
    const d: ColdFormedDeclarations = {
      topFlange: restraint(top), bottomFlange: restraint(bottom), ltbMethod: method,
      ...(torsion === 'unset' ? {} : { torsionRestrained: torsion === 'yes' }),
      ...(connections ? { connectionsChecked: true } : {}),
      ...(bearingN && bearingN > 0 ? { bearings: [
        { position: 'end', nMm: bearingN, fastened, at: 'start' },
        { position: 'end', nMm: bearingN, fastened, at: 'end' },
      ] } : {}),
    };
    void steelSheets.setColdFormed(members, d);
  }
</script>

{#if members.length && code}
  <div class="cfe" data-testid="cold-formed-editor">
    <h5>{label('title')}</h5>
    <label>{label('torsion')}
      <select bind:value={torsion} data-testid="cfe-torsion">
        <option value="unset">{t('c303.ui.unset')}</option>
        <option value="yes">{t('c303.ui.torsionYes')}</option>
        <option value="no">{t('c303.ui.torsionNo')}</option>
      </select>
    </label>
    {#each [['top', 'c303.part.topFlange'], ['bottom', 'c303.part.bottomFlange']] as [which, part] (which)}
      <label><span class="cap">{t(part)}</span>
        {#if which === 'top'}
          <select bind:value={top} data-testid="cfe-top">{#each kindsFor(top) as k (k)}<option value={k}>{kindText(k)}</option>{/each}</select>
        {:else}
          <select bind:value={bottom} data-testid="cfe-bottom">{#each kindsFor(bottom) as k (k)}<option value={k}>{kindText(k)}</option>{/each}</select>
        {/if}
      </label>
    {/each}
    {#if top === 'throughFastened' || bottom === 'throughFastened'}
      <label class="chk"><input type="checkbox" bind:checked={panel} data-testid="cfe-panel" /> {label('panel', 'throughFastened')}</label>
      <label class="chk"><input type="checkbox" bind:checked={continuous} data-testid="cfe-continuous" /> {t('c303.ui.continuous')}</label>
      {#if continuous}
        <label>{t('c303.ui.spanRatio')} <input type="number" min="1" step="0.05" bind:value={spanRatio} placeholder="—" data-testid="cfe-span-ratio" /></label>
      {:else}
        <label>{t('c303.ui.insulation')} <span><input type="number" min="0" step="5" bind:value={insulation} placeholder="0" data-testid="cfe-insulation" /> mm</span></label>
      {/if}
    {/if}
    {#if top === 'screwedInValleys' || bottom === 'screwedInValleys'}
      <label>{t('c303.ui.spacing')} <input type="number" min="1" step="10" bind:value={spacing} data-testid="cfe-spacing" /> mm</label>
      <label class="chk"><input type="checkbox" bind:checked={d321} data-testid="cfe-d321" /> {t('c303.ui.d321')}</label>
    {/if}
    <label>{t('c303.ui.bearing')} <input type="number" min="0" step="5" bind:value={bearingN} placeholder="—" data-testid="cfe-bearing" /> mm</label>
    {#if bearingN}<label class="chk"><input type="checkbox" bind:checked={fastened} data-testid="cfe-fastened" /> {t('c303.ui.fastened')}</label>{/if}
    <label class="chk"><input type="checkbox" bind:checked={connections} data-testid="cfe-connections" /> {label('connections', 'connections')}</label>
    {#if !byWorkingStress}<label>{t('c303.ui.method')}
      <select bind:value={method} data-testid="cfe-method">
        <option value="general">{label('methodGeneral', 'ltb')}</option>
        <option value="simplified">{label('methodSimplified', 'ltb')}</option>
      </select>
    </label>{/if}
    <button type="button" class="spd-btn" onclick={apply} disabled={steelSheets.busy || !valleysOk} data-testid="cfe-apply">{t('c303.ui.apply')}</button>
  </div>
{/if}

<style>
  .cfe { display: grid; gap: 0.35rem; margin: 0.5rem 0; font-size: 0.8rem; }
  .cfe h5 { margin: 0; font-size: 0.8rem; font-weight: 600; }
  .cfe label { display: flex; gap: 0.4rem; align-items: center; justify-content: space-between; }
  .cfe label.chk { justify-content: flex-start; }
  .spd-btn { font: inherit; font-size: 0.72rem; border: 1px solid var(--st-hair-strong); background: var(--st-surface); color: var(--st-text); border-radius: 4px; padding: 3px 9px; cursor: pointer; justify-self: start; }
  .spd-btn:disabled { opacity: 0.5; cursor: default; }
  .spd-btn:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .cap { display: inline-block; }
  .cap::first-letter { text-transform: uppercase; }
  .cfe select, .cfe input[type='number'] { max-width: 12rem; }
</style>
