<script lang="ts">
  import { t } from '../../lib/i18n';
  import InfoTip from '../InfoTip.svelte';
  import { projectSetup } from '../../lib/store/project-setup.svelte';
  import { fmtQ, fmtSmall, sigQ, smallUnit, unitQ } from '../../lib/store/display-units.svelte';
  import { MAX_DECIMALS } from '../../lib/model/project-setup';
  import { chosenUnits, UNIT_OPTIONS, type UnitKind } from '../../lib/utils/unit-choice';
  import { ownDecimals } from '../../lib/utils/unit-format';
  import type { Quantity } from '../../lib/utils/units';

  /** One magnitude: its unit, its decimals and how a value of a small building reads with them. */
  let { kind }: { kind: UnitKind | 'rotation' } = $props();

  /** What each row shows: the quantity its decimals belong to, and an SI value. */
  const ROWS: Record<UnitKind | 'rotation', readonly [Quantity, number]> = {
    length: ['length', 6], force: ['force', 42.5], distributedLoad: ['distributedLoad', 12.75], areaLoad: ['areaLoad', 2], moment: ['moment', 57.375], stress: ['stress', 8.4],
    displacement: ['displacement', 0.0123], sectionDim: ['sectionDim', 0.3], sectionProps: ['sectionInertia', 8.36e-5], density: ['density', 25], springK: ['springK', 5000],
    springKr: ['springKr', 1200], temperature: ['temperatureDelta', 20], speed: ['speed', 45], rotation: ['rotation', 0.0021],
  };
  const row = $derived(ROWS[kind]);
  const q = $derived(row[0]);
  const sample = $derived(row[1]);
  const chosen = $derived(chosenUnits(projectSetup.units));
  const unit = $derived(kind === 'rotation' ? 'rad' : chosen[kind]);
  const options = $derived(kind === 'rotation' ? ['rad'] : UNIT_OPTIONS[kind].includes(unit) ? UNIT_OPTIONS[kind] : [unit, ...UNIT_OPTIONS[kind]]);
  const own = $derived(kind !== 'rotation' && !!projectSetup.units.per?.[kind]);
  /** The same value in the smaller unit some results tables use, where the chosen decimals count too. */
  const inTables = $derived.by(() => {
    const d = projectSetup.decimals[q];
    if (d === undefined) return '';
    if (kind === 'rotation') return `${ownDecimals(sample * 1000, d, d)} mrad`;
    return kind === 'displacement' && smallUnit() !== unitQ(q) ? `${fmtSmall(sample)} ${smallUnit()}` : '';
  });
  const name = $derived(t(`view.qty.${kind}`));

  function choose(u: string) {
    if (kind === 'length' || kind === 'force') projectSetup.setBase({ [kind]: u });
    else if (kind !== 'rotation') projectSetup.setUnit(kind, u);
  }
</script>

<tr class:own data-testid="pu-row-{kind}">
  <th scope="row">{name}{#if kind === 'temperature'}<InfoTip text={t('projectUnits.temperatureTip')} />{:else if kind === 'force'}<InfoTip text={t('projectUnits.massTip')} />{/if}</th>
  <td colspan={kind === 'sectionProps' ? 2 : 1}>
    {#if kind === 'rotation' || kind === 'length' || kind === 'force'}<span class="ur-fixed" data-testid="pu-unit-{kind}">{unit}</span>
    {:else}<select value={unit} onchange={(e) => choose(e.currentTarget.value)} aria-label="{name}: {t('projectUnits.unit')}" data-testid="pu-unit-{kind}">
      {#each options as u (u)}<option value={u}>{kind === 'sectionProps' ? `${u}², ${u}³, ${u}⁴` : u}</option>{/each}
    </select>{/if}
  </td>
  {#if kind !== 'sectionProps'}<td>
    <input type="number" min="0" max={MAX_DECIMALS} step="1" placeholder={t('view.decimalsAuto')} value={projectSetup.decimals[q] ?? ''} aria-label="{name}: {t('projectUnits.decimals')}"
      onchange={(e) => projectSetup.setDecimals(q, e.currentTarget.value === '' ? null : Number(e.currentTarget.value))} data-testid="pu-dec-{kind}" />
  </td>{/if}
  <td class="ur-read" data-testid="pu-read-{kind}">{kind === 'sectionProps' ? sigQ(sample, q) : fmtQ(sample, q)} {unitQ(q)}{#if inTables}<span class="ur-small">{inTables}</span>{/if}</td>
</tr>

<style>
  th, td { padding: 3px 8px 3px 0; border-bottom: 1px solid var(--st-hair); text-align: left; font-weight: 400; color: var(--st-text-2); }
  tr.own th { color: var(--st-text); font-weight: 600; }
  .ur-fixed { padding-left: 7px; color: var(--st-text); }
  .ur-small { display: block; }
  select, input {
    height: 28px;
    padding: 0 6px;
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text);
    font: inherit;
  }
  select { min-width: 92px; max-width: 132px; }
  input { width: 56px; text-align: right; }
  select:focus-visible, input:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
  td.ur-read { padding-right: 0; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; color: var(--st-text); }
  @media (max-width: 480px) {
    th, td { padding-right: 6px; }
    th { overflow-wrap: anywhere; hyphens: auto; }
    td:not([colspan='2']) select { width: 86px; min-width: 0; padding: 0 2px; }
    input { width: 46px; padding: 0 4px; }
    td.ur-read { white-space: normal; }
  }
  @media (pointer: coarse) { select, input { min-height: 40px; } }
</style>
