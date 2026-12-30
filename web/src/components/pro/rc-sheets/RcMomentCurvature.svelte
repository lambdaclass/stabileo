<script lang="ts">
  /** The moment–curvature of an adopted section, computed by the engine once the panel is opened. */
  import InfoTip from '../../InfoTip.svelte';
  import { t, tp, i18n } from '../../../lib/i18n';
  import { sectionMomentCurvature } from '../../../lib/engine/wasm-solver';
  import type { MomentCurvature } from '../../../lib/engine/moment-curvature-types';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import { ASSUMPTION_RANGES, curveInput, type CurveAssumptions, type CurveInput } from '../../../lib/rc-sheets/moment-curvature/input';
  import { DIRECTION, type BendingPlane, type NamedSection } from '../../../lib/rc-sheets/moment-curvature/sections';
  import { curveTable, eventsOf, readingOf } from '../../../lib/rc-sheets/moment-curvature/view';
  import { curveAssumptions, resetCurveAssumptions, setCurveAssumptions } from '../../../lib/store/rc-curvature.svelte';
  import RcCurvaturePlot from './RcCurvaturePlot.svelte';

  let { sections, planes, axial = 0, demand }: {
    sections: readonly NamedSection[];
    planes: readonly BendingPlane[];
    /** Of the chosen combination, kN, compression positive. */
    axial?: number;
    demand?: Partial<Record<BendingPlane, number>>;
  } = $props();

  /** Shown in thousandths. */
  const STRAINS = new Set<string>(['epsSh', 'epsSu']);
  const FIELDS = Object.keys(ASSUMPTION_RANGES) as Array<keyof typeof ASSUMPTION_RANGES>;
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  let open = $state(false);
  let picked = $state('');
  let plane = $state<BendingPlane | null>(null);
  let own = $state<number | null>(null);
  let copied = $state(false);
  const shown = $derived(sections.find((s) => s.key === picked) ?? sections[0]);
  const at = $derived(plane && planes.includes(plane) ? plane : planes[0]!);
  const n = $derived(own ?? Math.round(axial * 10) / 10);
  const assumed = $derived(curveAssumptions());
  const result = $derived.by((): { made: CurveInput; curve: MomentCurvature } | { failed: true } | null => {
    if (!open || !shown) return null;
    try {
      const made = curveInput(shown.section, assumed, n, DIRECTION[at]);
      return { made, curve: sectionMomentCurvature(made.input) };
    } catch { return { failed: true }; }
  });
  const curve = $derived(result && 'curve' in result ? result.curve : null);
  const events = $derived(curve ? eventsOf(curve) : []);
  const reading = $derived(curve ? readingOf(curve) : null);
  const core = $derived(result && 'made' in result ? result.made.confinement : null);
  const factor = (k: keyof CurveAssumptions) => (STRAINS.has(k) ? 1000 : 1);
  function read(k: keyof typeof ASSUMPTION_RANGES, e: Event & { currentTarget: HTMLInputElement }) {
    if (Number.isFinite(e.currentTarget.valueAsNumber)) setCurveAssumptions({ [k]: e.currentTarget.valueAsNumber / factor(k) });
    e.currentTarget.value = String(Math.round(curveAssumptions()[k] * factor(k) * 1e4) / 1e4);
  }
  async function copy() {
    if (!curve) return;
    await navigator.clipboard.writeText(curveTable(curve, ['φ (10⁻³/m)', 'M (kN·m)', 'εc (‰)', 'εs (‰)', 'c (cm)'], (v, d) => fmt(v, d)));
    copied = true;
    setTimeout(() => (copied = false), 1600);
  }
</script>

{#if shown}
<details class="rmc" bind:open data-testid="rc-curvature">
  <summary>{t('rcSheets.mc.title')} <InfoTip text={t('rcSheets.mc.hint')} /></summary>
  <div class="row">
    {#if sections.length > 1}
      <label>{t('rcSheets.mc.section')} <select value={shown.key} onchange={(e) => (picked = e.currentTarget.value)} data-testid="rc-curvature-section">{#each sections as s (s.key)}<option value={s.key}>{s.title}</option>{/each}</select></label>
    {/if}
    {#if planes.length > 1}
      <label>{t('rcSheets.mc.bending')} <select value={at} onchange={(e) => (plane = e.currentTarget.value as BendingPlane)} data-testid="rc-curvature-plane">{#each planes as p (p)}<option value={p}>{t(`rcSheets.mc.plane.${p}`)}</option>{/each}</select></label>
    {/if}
    <label>{t('rcSheets.mc.axial')} <input type="number" step="10" value={n} onchange={(e) => (own = Number.isFinite(e.currentTarget.valueAsNumber) ? e.currentTarget.valueAsNumber : null)} data-testid="rc-curvature-axial" /></label>
    {#if own !== null && axial}<button type="button" onclick={() => (own = null)} data-testid="rc-curvature-follow">{t('rcSheets.mc.follow')}</button>{/if}
  </div>
  {#if result && 'failed' in result}
    <p class="note bad" role="status" data-testid="rc-curvature-failed">{t('rcSheets.mc.unavailable')}</p>
  {:else if curve?.status === 'axialTooLarge'}
    <p class="note warn" role="status" data-testid="rc-curvature-axial-too-large">{t('rcSheets.mc.axialTooLarge')}</p>
  {:else if curve && reading}
    {#if curve.status === 'unfinished'}<p class="note warn" role="status">{t('rcSheets.mc.unfinished')}</p>{/if}
    <div class="body">
      <RcCurvaturePlot {curve} demand={demand?.[at] ?? null} title={`${t('rcSheets.mc.title')} · ${shown.title}`} />
      <div class="read">
        <dl>
          <dt>{t('rcSheets.mc.ductility')}</dt><dd data-testid="rc-curvature-ductility">{reading.ductility === null ? '—' : fmt(reading.ductility, 1)}</dd>
          <dt>{t('rcSheets.mc.idealMoment')}</dt><dd>{reading.moment === null ? '—' : `${fmt(reading.moment, 1)} kN·m`}</dd>
          <dt>{t('rcSheets.mc.stiffness')}</dt><dd data-testid="rc-curvature-stiffness">{reading.stiffnessShare === null ? '—' : tp('rcSheets.mc.stiffnessShare', { share: fmt(reading.stiffnessShare * 100, 0) })}</dd>
        </dl>
        <div class="scroll">
          <table data-testid="rc-curvature-events">
            <thead><tr><th></th><th></th><th class="n">φ 10⁻³/m</th><th class="n">M kN·m</th><th class="n">εc ‰</th><th class="n">εs ‰</th></tr></thead>
            <tbody>
              {#each events as e, i (e.event)}
                <tr data-event={e.event}><td class="n">{i + 1}</td><td>{t(`rcSheets.mc.event.${e.event}`)}{#if e.event === 'ultimate' && curve.ultimate}: {t(`rcSheets.mc.cause.${curve.ultimate.cause}`)}{/if}</td><td class="n">{fmt(e.point.curvature * 1000, 2)}</td><td class="n">{fmt(e.point.moment, 1)}</td><td class="n">{fmt(e.point.edgeStrain * 1000, 2)}</td><td class="n">{fmt(e.point.barStrain * 1000, 2)}</td></tr>
              {/each}
            </tbody>
          </table>
        </div>
        <button type="button" onclick={copy} data-testid="rc-curvature-copy">{t(copied ? 'rcSheets.mc.copied' : 'rcSheets.mc.copy')}</button>
      </div>
    </div>
  {/if}
  {#if core}<p class="note" data-testid="rc-curvature-core">{tp('rcSheets.mc.core', { fcc: fmt(core.fcc, 1), eps: fmt(core.epsCU * 1000, 1), ke: fmt(core.ke, 2) })}</p>{/if}
  {#if result && 'made' in result && result.made.fc > 55}<p class="note" data-testid="rc-curvature-high-strength">{t('rcSheets.mc.highStrength')}</p>{/if}
  <details class="mat">
    <summary>{t('rcSheets.mc.materials')} <InfoTip text={t('rcSheets.mc.materialsHint')} /></summary>
    <div class="row">
      <label><input type="checkbox" checked={assumed.confined} onchange={(e) => setCurveAssumptions({ confined: e.currentTarget.checked })} data-testid="rc-curvature-confined" /> {t('rcSheets.mc.confined')}</label>
      {#each FIELDS as k (k)}
        <label>{t(`rcSheets.mc.${k}`)} <input type="number" min={ASSUMPTION_RANGES[k][0] * factor(k)} max={ASSUMPTION_RANGES[k][1] * factor(k)} step={STRAINS.has(k) ? 1 : 0.05} value={Math.round(assumed[k] * factor(k) * 1e4) / 1e4} onchange={(e) => read(k, e)} data-testid="rc-curvature-{k}" /></label>
      {/each}
      <button type="button" onclick={resetCurveAssumptions}>{t('rcSheets.mc.reset')}</button>
    </div>
  </details>
</details>
{/if}

<style>
  .rmc { margin: 4px 0 8px; min-width: 0; }
  summary { cursor: pointer; font-size: 0.72rem; font-weight: 600; color: var(--st-text-2); margin-bottom: 4px; }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; margin: 4px 0; font-size: 0.72rem; color: var(--st-text-2); }
  label { display: inline-flex; align-items: center; gap: 5px; }
  input[type='number'] { width: 5.5rem; }
  input[type='number'], select { font-size: 0.72rem; padding: 2px 4px; border: 1px solid var(--st-hair); border-radius: 4px; background: var(--st-surface-2); color: var(--st-text); max-width: 16rem; }
  button { font-size: 0.72rem; border: 1px solid var(--st-hair); background: var(--st-surface-2); color: var(--st-text); border-radius: 4px; padding: 3px 8px; cursor: pointer; }
  .body { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 8px 16px; min-width: 0; }
  .read { min-width: 0; max-width: 100%; }
  .scroll { overflow-x: auto; max-width: 100%; }
  dl { display: grid; grid-template-columns: auto auto; justify-content: start; gap: 2px 12px; margin: 0 0 6px; font-size: 0.72rem; color: var(--st-text-2); }
  dd { margin: 0; font-family: var(--st-mono); color: var(--st-text); }
  table { border-collapse: collapse; font-size: 0.7rem; margin-bottom: 6px; }
  th, td { padding: 2px 8px 2px 0; text-align: left; border-bottom: 1px solid var(--st-hair); color: var(--st-text); }
  th { color: var(--st-text-3); font-weight: 500; }
  .n { text-align: right; font-family: var(--st-mono); white-space: nowrap; }
  .note { font-size: 0.7rem; color: var(--st-text-2); margin: 4px 0; }
  .note.warn { color: var(--st-warn); }
  .note.bad { color: var(--st-danger); }
  .mat { margin-top: 4px; }
</style>
