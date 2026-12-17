<script lang="ts">
  import InfoTip from '../../InfoTip.svelte';
  /**
   * Step 2, the spans and what stands under each support: abutments at the ends, piers between,
   * each with its skew, its bearings and, for a pier, whether the deck runs continuous over it.
   */
  import { t } from '../../../lib/i18n';
  import BridgeNum from './BridgeNum.svelte';
  import BridgeElevation from './BridgeElevation.svelte';
  import BridgeDimsToggle from './BridgeDimsToggle.svelte';
  import { bridgeUi } from '../../../lib/store/bridge.svelte';
  import { fitStraightPlan, pierHeights, refitTendons, totalLength, type BearingKind, type BridgeSpec, type SupportSpec } from '../../../lib/bridge/spec';

  const s = $derived(bridgeUi.draft);
  const BEARINGS: BearingKind[] = ['fixed', 'guided', 'free', 'elastomeric'];

  /** Spans changed: a single tangent, the profile's last point and a ground line that reached the end follow the new length. */
  function spans(fn: (sp: BridgeSpec) => void) {
    bridgeUi.edit((sp) => {
      const before = totalLength(sp);
      fn(sp);
      const L = totalLength(sp);
      fitStraightPlan(sp);
      const pr = sp.alignment.profile, gr = sp.alignment.ground;
      if (pr.length >= 2) pr[pr.length - 1]!.s = L;
      if (gr && gr.length >= 2 && Math.abs(gr[gr.length - 1]!.s - before) < 1e-6 && L > gr[gr.length - 2]!.s + 2) gr[gr.length - 1]!.s = L;
      if (sp.tendons.count === 0) refitTendons(sp);
    });
  }
  function addSpan() {
    spans((sp) => {
      sp.spans.push(sp.spans[sp.spans.length - 1] ?? 30);
      const last = sp.supports[sp.supports.length - 1]!;
      sp.supports.splice(sp.supports.length - 1, 0, { ...JSON.parse(JSON.stringify(last)) as SupportSpec, kind: 'pier', bearing: 'fixed', continuous: true });
    });
  }
  function removeSpan(i: number) {
    spans((sp) => { sp.spans.splice(i, 1); sp.supports.splice(Math.max(1, Math.min(i + 1, sp.supports.length - 2)), 1); });
  }
  const sup = (i: number, fn: (x: SupportSpec) => void) => bridgeUi.edit((sp) => fn(sp.supports[i]!));

  const heights = $derived(pierHeights(s));
  const onGround = $derived(!!s.alignment.ground?.length);
</script>

<section class="pk-card" data-testid="bridge-spans">
  <div class="bs-head"><h5 class="pk-heading">{t('bridge.spans.title')}<InfoTip text={t('bridge.spans.hint')} /></h5><BridgeDimsToggle /></div>
  <BridgeElevation mode="spans" />
  <div class="bs-spans">
    {#each s.spans as l, i (i)}
      <div class="bs-span">
        <BridgeNum label={`${t('bridge.spans.span')} ${i + 1}`} unit="m" value={l} onchange={(v) => spans((sp) => (sp.spans[i] = v))} testid="bridge-span-{i}" dim="span{i}" />
        {#if s.spans.length > 1}<button class="pk-btn pk-btn-icon" onclick={() => removeSpan(i)} aria-label={t('bridge.remove')} data-testid="bridge-span-remove-{i}">×</button>{/if}
      </div>
    {/each}
    <button class="pk-btn" onclick={addSpan} data-testid="bridge-span-add">{t('bridge.spans.add')}</button>
  </div>
</section>

{#each s.supports as sp, i (i)}
  <section class="pk-card" data-testid="bridge-support-{i}">
    <h5 class="pk-heading">{i === 0 || i === s.supports.length - 1 ? t('bridge.spans.abutment') : t('bridge.spans.pier')} {i + 1}</h5>
    <div class="bs-grid">
      <BridgeNum label={t('bridge.spans.skew')} unit="°" value={sp.skew} onchange={(v) => sup(i, (x) => (x.skew = v))} testid="bridge-skew-{i}" />
      <label class="bs-l">{t('bridge.spans.bearing')}
        <select value={sp.bearing} onchange={(e) => sup(i, (x) => (x.bearing = e.currentTarget.value as BearingKind))} data-testid="bridge-bearing-{i}">
          {#each BEARINGS as b (b)}<option value={b}>{t(`bridge.bearing.${b}`)}</option>{/each}
        </select>
      </label>
      {#if sp.bearing === 'elastomeric'}
        <BridgeNum label={t('bridge.spans.bearingK')} unit="kN/m" value={sp.bearingK} onchange={(v) => sup(i, (x) => (x.bearingK = v))} />
      {/if}
      {#if sp.kind === 'pier'}
        <label class="pk-check bs-l"><input type="checkbox" checked={sp.continuous} onchange={(e) => sup(i, (x) => (x.continuous = e.currentTarget.checked))} data-testid="bridge-continuous-{i}" /> {t('bridge.spans.continuous')}</label>
      {/if}
    </div>
    {#if sp.kind === 'pier'}
      <div class="bs-grid">
        <BridgeNum label={onGround ? t('bridge.spans.heightGround') : t('bridge.spans.height')} unit="m" value={heights[i] ?? sp.pier.height} disabled={onGround} onchange={(v) => sup(i, (x) => (x.pier.height = v))} testid="bridge-pier-height-{i}" dim="ph{i}" />
        <BridgeNum label={t('bridge.spans.columns')} value={sp.pier.columns} step="1" onchange={(v) => sup(i, (x) => (x.pier.columns = Math.max(1, Math.round(v))))} />
        <BridgeNum label={t('bridge.spans.columnB')} unit="m" value={sp.pier.columnB} onchange={(v) => sup(i, (x) => (x.pier.columnB = v))} />
        <BridgeNum label={t('bridge.spans.columnH')} unit="m" value={sp.pier.columnH} onchange={(v) => sup(i, (x) => (x.pier.columnH = v))} />
        <BridgeNum label={t('bridge.spans.capWidth')} unit="m" value={sp.pier.capWidth} onchange={(v) => sup(i, (x) => (x.pier.capWidth = v))} />
        <BridgeNum label={t('bridge.spans.capDepth')} unit="m" value={sp.pier.capDepth} onchange={(v) => sup(i, (x) => (x.pier.capDepth = v))} />
      </div>
    {/if}
  </section>
{/each}

<style>
  .bs-spans { display: flex; flex-wrap: wrap; gap: 6px; align-items: flex-end; }
  .bs-span { display: flex; gap: 2px; align-items: flex-end; width: 7rem; }
  .bs-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr)); gap: 6px; margin-top: 4px; align-items: end; }
  .bs-l { display: flex; flex-direction: column; gap: 2px; font-size: 0.68rem; color: var(--st-text-2); }
  .bs-l select { font-size: 0.72rem; }
  .bs-head { display: flex; align-items: baseline; gap: 6px; }
</style>
