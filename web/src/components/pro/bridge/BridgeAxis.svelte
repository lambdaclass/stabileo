<script lang="ts">
  /** Step 1, the axis: where the bridge starts and points, its plan as tangents and arcs, and its profile. */
  import { t } from '../../../lib/i18n';
  import Hint from '../Hint.svelte';
  import BridgeNum from './BridgeNum.svelte';
  import BridgePlanEditor from './BridgePlanEditor.svelte';
  import { bridgeUi } from '../../../lib/store/bridge.svelte';
  import { axisAt, formatChainage } from '../../../lib/bridge/alignment';
  import { totalLength } from '../../../lib/bridge/spec';

  const a = $derived(bridgeUi.draft.alignment);
  const total = $derived(totalLength(bridgeUi.draft));
  const edit = bridgeUi.edit.bind(bridgeUi);

  let held = $state<{ i: number; lo: number; r: number } | null>(null);
  const profile = $derived.by(() => {
    const n = 60, zs = Array.from({ length: n + 1 }, (_, i) => axisAt(a, (total * i) / n).z);
    const lo = held?.lo ?? Math.min(...zs, ...a.profile.map((p) => p.z)), r = held?.r ?? Math.max(Math.max(...zs, ...a.profile.map((p) => p.z)) - lo, 0.5);
    const X = (s: number) => 10 + (280 * s) / Math.max(total, 1), Y = (z: number) => 70 - ((z - lo) / r) * 50;
    return { line: zs.map((z, i) => `${10 + (280 * i) / n},${Y(z)}`).join(' '), points: a.profile.map((p) => ({ x: X(p.s), y: Y(p.z) })), lo, r };
  });
  function grabPoint(i: number, e: PointerEvent) {
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    held = { i, lo: profile.lo, r: profile.r };
  }
  function dragPoint(e: PointerEvent & { currentTarget: SVGSVGElement }) {
    if (!held) return;
    const box = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - box.left) / box.width) * 300, sy = ((e.clientY - box.top) / box.height) * 80;
    const i = held.i, pr = a.profile;
    const z = Math.round((held.lo + ((70 - sy) / 50) * held.r) * 100) / 100;
    const sRaw = ((sx - 10) / 280) * total;
    const s = i === 0 || i === pr.length - 1 ? pr[i]!.s : Math.round(Math.min(pr[i + 1]!.s - 1, Math.max(pr[i - 1]!.s + 1, sRaw)) * 10) / 10;
    edit((sp) => { sp.alignment.profile[i] = { ...sp.alignment.profile[i]!, s, z }; });
  }
</script>

<section class="pk-card" data-testid="bridge-axis">
  <h5 class="pk-heading">{t('bridge.axis.start')}</h5>
  <div class="ba-grid">
    <BridgeNum label={t('bridge.axis.chainage')} unit="m" value={a.chainage} onchange={(v) => edit((s) => (s.alignment.chainage = v))} testid="bridge-chainage" />
  </div>
  <p class="pk-hint">{formatChainage(a.chainage)} → {formatChainage(a.chainage + total)}</p>
</section>

<section class="pk-card">
  <h5 class="pk-heading">{t('bridge.axis.plan')}</h5>
  <Hint text={t('bridge.axis.planHint')} />
  <BridgePlanEditor />
</section>

<section class="pk-card">
  <h5 class="pk-heading">{t('bridge.axis.profile')}</h5>
  <Hint text={t('bridge.axis.profileHint')} />
  <table class="ba-t" data-testid="bridge-profile">
    <thead><tr><th>{t('bridge.axis.distance')} (m)</th><th>{t('bridge.axis.elevation')} (m)</th><th>{t('bridge.axis.curve')} (m)</th><th></th></tr></thead>
    <tbody>
      {#each a.profile as p, i (i)}
        <tr>
          <td><input type="number" value={p.s} onchange={(e) => edit((s) => (s.alignment.profile[i]!.s = Number(e.currentTarget.value) || 0))} /></td>
          <td><input type="number" value={p.z} onchange={(e) => edit((s) => (s.alignment.profile[i]!.z = Number(e.currentTarget.value) || 0))} data-testid="bridge-profile-z-{i}" /></td>
          <td><input type="number" value={p.curve} disabled={i === 0 || i === a.profile.length - 1} onchange={(e) => edit((s) => (s.alignment.profile[i]!.curve = Math.max(0, Number(e.currentTarget.value) || 0)))} /></td>
          <td>{#if a.profile.length > 2}<button class="pk-btn pk-btn-icon" onclick={() => edit((s) => s.alignment.profile.splice(i, 1))} aria-label={t('bridge.remove')}>×</button>{/if}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <button class="pk-btn" onclick={() => edit((s) => { const pr = s.alignment.profile; const last = pr[pr.length - 1]!; const prev = pr[pr.length - 2]!; if (last.s - prev.s < 2) return; pr.splice(pr.length - 1, 0, { s: (prev.s + last.s) / 2, z: (prev.z + last.z) / 2, curve: 0 }); })}>{t('bridge.axis.addPoint')}</button>
  <svg class="ba-svg ba-drag" viewBox="0 0 300 80" aria-label={t('bridge.axis.profile')} onpointermove={dragPoint} onpointerup={() => (held = null)} data-testid="bridge-profile-canvas">
    <polyline points={profile.line} class="ba-axis" />
    {#each profile.points as p, i (i)}<circle cx={p.x} cy={p.y} r="4" class="ba-pt" role="button" tabindex="-1" aria-label={`${i + 1}`} onpointerdown={(e) => grabPoint(i, e)} data-testid="bridge-profile-point-{i}" />{/each}
  </svg>
</section>

<style>
  .ba-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(6rem, 1fr)); gap: 6px; }
  .ba-t { width: 100%; border-collapse: collapse; font-size: 0.68rem; margin-bottom: 4px; }
  .ba-t th { text-align: left; font-weight: 500; color: var(--st-text-3); padding: 2px; }
  .ba-t td { padding: 1px 2px; }
  .ba-t input, .ba-t select { width: 100%; min-width: 0; font-size: 0.7rem; }
  .ba-svg { width: 100%; height: auto; margin-top: 6px; background: var(--st-surface-2); border-radius: var(--st-radius); }
  .ba-axis { fill: none; stroke: var(--st-accent); stroke-width: 2; }
  .ba-drag { touch-action: none; user-select: none; }
  .ba-pt { fill: var(--st-surface); stroke: var(--st-accent); stroke-width: 1.4; cursor: grab; }
</style>
