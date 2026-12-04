<script lang="ts">
  /** Step 1, the axis: where the bridge starts and points, its plan as tangents and arcs, and its profile. */
  import { t } from '../../../lib/i18n';
  import Hint from '../Hint.svelte';
  import BridgeNum from './BridgeNum.svelte';
  import { bridgeUi } from '../../../lib/store/bridge.svelte';
  import { axisAt, formatChainage, planLength } from '../../../lib/bridge/alignment';
  import { totalLength } from '../../../lib/bridge/spec';

  const a = $derived(bridgeUi.draft.alignment);
  const total = $derived(totalLength(bridgeUi.draft));
  const planLen = $derived(planLength(a));
  const edit = bridgeUi.edit.bind(bridgeUi);

  const plan = $derived.by(() => {
    const n = 60, pts = Array.from({ length: n + 1 }, (_, i) => axisAt(a, (total * i) / n));
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const size = Math.max(maxX - minX, maxY - minY, 1);
    const map = (x: number, y: number) => [10 + ((x - minX) / size) * 280, 110 - ((y - minY) / size) * 100] as const;
    let s = 0;
    const supports = bridgeUi.draft.spans.reduce<number[]>((acc, l) => { s += l; acc.push(s); return acc; }, [0]).map((v) => { const p = axisAt(a, v); return map(p.x, p.y); });
    return { line: pts.map((p) => map(p.x, p.y).join(',')).join(' '), supports };
  });
  const profile = $derived.by(() => {
    const n = 60, zs = Array.from({ length: n + 1 }, (_, i) => axisAt(a, (total * i) / n).z);
    const lo = Math.min(...zs), hi = Math.max(...zs), r = Math.max(hi - lo, 0.5);
    return zs.map((z, i) => `${10 + (280 * i) / n},${70 - ((z - lo) / r) * 50}`).join(' ');
  });
</script>

<section class="pk-card" data-testid="bridge-axis">
  <h5 class="pk-heading">{t('bridge.axis.start')}</h5>
  <div class="ba-grid">
    <BridgeNum label={t('bridge.axis.chainage')} unit="m" value={a.chainage} onchange={(v) => edit((s) => (s.alignment.chainage = v))} testid="bridge-chainage" />
    <BridgeNum label="X" unit="m" value={a.x0} onchange={(v) => edit((s) => (s.alignment.x0 = v))} />
    <BridgeNum label="Y" unit="m" value={a.y0} onchange={(v) => edit((s) => (s.alignment.y0 = v))} />
    <BridgeNum label={t('bridge.axis.bearing')} unit="°" value={a.bearing} onchange={(v) => edit((s) => (s.alignment.bearing = v))} testid="bridge-bearing" />
  </div>
  <p class="pk-hint">{formatChainage(a.chainage)} → {formatChainage(a.chainage + total)}</p>
</section>

<section class="pk-card">
  <h5 class="pk-heading">{t('bridge.axis.plan')}</h5>
  <Hint text={t('bridge.axis.planHint')} />
  <table class="ba-t" data-testid="bridge-plan">
    <thead><tr><th>#</th><th>{t('bridge.axis.kind')}</th><th>{t('bridge.axis.length')} (m)</th><th>R (m)</th><th></th></tr></thead>
    <tbody>
      {#each a.plan as seg, i (i)}
        <tr>
          <td>{i + 1}</td>
          <td><select value={seg.kind} onchange={(e) => edit((s) => { const k = e.currentTarget.value as 'tangent' | 'arc'; s.alignment.plan[i]!.kind = k; if (k === 'arc' && !s.alignment.plan[i]!.radius) s.alignment.plan[i]!.radius = 300; })} data-testid="bridge-plan-kind-{i}">
            <option value="tangent">{t('bridge.axis.tangent')}</option><option value="arc">{t('bridge.axis.arc')}</option>
          </select></td>
          <td><input type="number" value={seg.length} onchange={(e) => edit((s) => (s.alignment.plan[i]!.length = Math.max(0, Number(e.currentTarget.value) || 0)))} data-testid="bridge-plan-length-{i}" /></td>
          <td>{#if seg.kind === 'arc'}<input type="number" value={seg.radius ?? 0} onchange={(e) => edit((s) => (s.alignment.plan[i]!.radius = Number(e.currentTarget.value) || 0))} data-testid="bridge-plan-radius-{i}" />{:else}—{/if}</td>
          <td>{#if a.plan.length > 1}<button class="pk-btn pk-btn-icon" onclick={() => edit((s) => s.alignment.plan.splice(i, 1))} aria-label={t('bridge.remove')}>×</button>{/if}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <div class="pk-row">
    <button class="pk-btn" onclick={() => edit((s) => s.alignment.plan.push({ kind: 'arc', length: 20, radius: 300 }))} data-testid="bridge-plan-add">{t('bridge.axis.addSegment')}</button>
    {#if planLen + 1e-6 < total}<span class="pk-warn">{t('bridge.axis.short')}</span>{/if}
  </div>
  <svg class="ba-svg" viewBox="0 0 300 120" aria-label={t('bridge.axis.plan')}>
    <polyline points={plan.line} class="ba-axis" />
    {#each plan.supports as [x, y], i (i)}<circle cx={x} cy={y} r="3" class="ba-sup" />{/each}
  </svg>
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
  <button class="pk-btn" onclick={() => edit((s) => { const pr = s.alignment.profile; const last = pr[pr.length - 1]!; pr.splice(pr.length - 1, 0, { s: last.s / 2, z: last.z, curve: 0 }); pr.sort((u, v) => u.s - v.s); })}>{t('bridge.axis.addPoint')}</button>
  <svg class="ba-svg" viewBox="0 0 300 80" aria-label={t('bridge.axis.profile')}><polyline points={profile} class="ba-axis" /></svg>
</section>

<style>
  .ba-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(6rem, 1fr)); gap: 6px; }
  .ba-t { width: 100%; border-collapse: collapse; font-size: 0.68rem; margin-bottom: 4px; }
  .ba-t th { text-align: left; font-weight: 500; color: var(--st-text-3); padding: 2px; }
  .ba-t td { padding: 1px 2px; }
  .ba-t input, .ba-t select { width: 100%; min-width: 0; font-size: 0.7rem; }
  .ba-svg { width: 100%; height: auto; margin-top: 6px; background: var(--st-surface-2); border-radius: var(--st-radius); }
  .ba-axis { fill: none; stroke: var(--st-accent); stroke-width: 2; }
  .ba-sup { fill: var(--st-surface); stroke: var(--st-text-2); stroke-width: 1.2; }
</style>
