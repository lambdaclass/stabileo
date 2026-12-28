<script lang="ts">
  import InfoTip from '../../InfoTip.svelte';
  /** Step 1, the axis: its chainage, its plan as drawn vertices, its profile and the ground under it. */
  import { t } from '../../../lib/i18n';
  import BridgeNum from './BridgeNum.svelte';
  import BridgePlanEditor from './BridgePlanEditor.svelte';
  import BridgeElevation from './BridgeElevation.svelte';
  import BridgeDimsToggle from './BridgeDimsToggle.svelte';
  import { bridgeUi } from '../../../lib/store/bridge.svelte';
  import { formatChainage, profileAt } from '../../../lib/bridge/alignment';
  import { BEARING_H, soffitDepth, totalLength, type BridgeSpec } from '../../../lib/bridge/spec';

  const a = $derived(bridgeUi.draft.alignment);
  const total = $derived(totalLength(bridgeUi.draft));
  const edit = bridgeUi.edit.bind(bridgeUi);
  const num = (v: string) => Number(v.replace(',', '.'));
  const light = (k: string | null) => (bridgeUi.hot = k);

  /** Between the last two points, refused when they are closer than the 2 m the profile keeps. */
  function addBetween(pts: Array<{ s: number; z: number }>, make: (s: number, z: number) => { s: number; z: number }) {
    const last = pts[pts.length - 1]!, prev = pts[pts.length - 2]!;
    if (last.s - prev.s < 4) return;
    pts.splice(pts.length - 1, 0, make(Math.round(((prev.s + last.s) / 2) * 10) / 10, Math.round(((prev.z + last.z) / 2) * 100) / 100));
  }
  /** A ground line level with the feet of the piers as they stand now. */
  function addGround(sp: BridgeSpec) {
    const pier = sp.supports.find((x) => x.kind === 'pier')?.pier ?? { height: 6, capDepth: 1.2 };
    const L = totalLength(sp), depth = soffitDepth(sp.deck) + BEARING_H + pier.capDepth + pier.height;
    sp.alignment.ground = [0, L].map((v) => ({ s: v, z: Math.round((profileAt(sp.alignment, v) - depth) * 100) / 100 }));
  }
</script>

<section class="pk-card" data-testid="bridge-axis">
  <h5 class="pk-heading">{t('bridge.axis.start')}<InfoTip text={t('bridge.explain')} /></h5>
  <div class="ba-grid">
    <BridgeNum label={t('bridge.axis.chainage')} unit="m" value={a.chainage} onchange={(v) => edit((s) => (s.alignment.chainage = v))} testid="bridge-chainage" />
  </div>
  <p class="pk-hint">{formatChainage(a.chainage)} → {formatChainage(a.chainage + total)}</p>
</section>

<section class="pk-card">
  <h5 class="pk-heading">{t('bridge.axis.plan')}<InfoTip text={t('bridge.axis.planHint')} /></h5>
  <BridgePlanEditor />
</section>

<section class="pk-card" data-testid="bridge-profile-card">
  <div class="ba-head"><h5 class="pk-heading">{t('bridge.axis.profile')}<InfoTip text={t('bridge.axis.profileHint')} /></h5><BridgeDimsToggle /></div>
  <BridgeElevation mode="profile" />
  <table class="ba-t" data-testid="bridge-profile">
    <thead><tr><th>{t('bridge.axis.distance')} (m)</th><th>{t('bridge.axis.elevation')} (m)</th><th>{t('bridge.axis.curve')} (m)</th><th></th></tr></thead>
    <tbody>
      {#each a.profile as p, i (i)}
        <tr>
          <td><input type="number" value={p.s} disabled={i === a.profile.length - 1} onfocus={() => light(`ps${i}`)} onblur={() => light(null)} onchange={(e) => edit((s) => (s.alignment.profile[i]!.s = num(e.currentTarget.value) || 0))} data-testid="bridge-profile-s-{i}" /></td>
          <td><input type="number" value={p.z} onfocus={() => light(`pz${i}`)} onblur={() => light(null)} onchange={(e) => edit((s) => (s.alignment.profile[i]!.z = num(e.currentTarget.value) || 0))} data-testid="bridge-profile-z-{i}" /></td>
          <td><input type="number" value={p.curve} disabled={i === 0 || i === a.profile.length - 1} onchange={(e) => edit((s) => (s.alignment.profile[i]!.curve = Math.max(0, num(e.currentTarget.value) || 0)))} /></td>
          <td>{#if a.profile.length > 2 && i > 0 && i < a.profile.length - 1}<button class="pk-btn pk-btn-icon" onclick={() => edit((s) => s.alignment.profile.splice(i, 1))} aria-label={t('bridge.remove')}>×</button>{/if}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <button class="pk-btn" onclick={() => edit((s) => addBetween(s.alignment.profile, (v, z) => ({ s: v, z, curve: 0 })))} data-testid="bridge-profile-add">{t('bridge.axis.addPoint')}</button>
</section>

<section class="pk-card" data-testid="bridge-ground">
  <label class="pk-check"><input type="checkbox" checked={!!a.ground?.length} onchange={(e) => { const on = e.currentTarget.checked; edit((s) => { if (on) addGround(s); else delete s.alignment.ground; }); }} data-testid="bridge-ground-on" /> {t('bridge.axis.ground')}<InfoTip text={t('bridge.axis.groundHint')} /></label>
  {#if a.ground?.length}
    <table class="ba-t" data-testid="bridge-ground-table">
      <thead><tr><th>{t('bridge.axis.distance')} (m)</th><th>{t('bridge.axis.elevation')} (m)</th><th></th></tr></thead>
      <tbody>
        {#each a.ground as g, i (i)}
          <tr>
            <td><input type="number" value={g.s} onchange={(e) => edit((s) => (s.alignment.ground![i]!.s = num(e.currentTarget.value) || 0))} data-testid="bridge-ground-s-{i}" /></td>
            <td><input type="number" value={g.z} onfocus={() => light(`gz${i}`)} onblur={() => light(null)} onchange={(e) => edit((s) => (s.alignment.ground![i]!.z = num(e.currentTarget.value) || 0))} data-testid="bridge-ground-z-{i}" /></td>
            <td>{#if a.ground.length > 2}<button class="pk-btn pk-btn-icon" onclick={() => edit((s) => s.alignment.ground!.splice(i, 1))} aria-label={t('bridge.remove')}>×</button>{/if}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <button class="pk-btn" onclick={() => edit((s) => addBetween(s.alignment.ground!, (v, z) => ({ s: v, z })))} data-testid="bridge-ground-add">{t('bridge.axis.addGround')}</button>
  {/if}
</section>

<style>
  .ba-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(6rem, 1fr)); gap: 6px; }
  .ba-t { width: 100%; border-collapse: collapse; font-size: 0.74rem; margin-bottom: 4px; }
  .ba-t th { text-align: left; font-weight: 500; color: var(--st-text-3); padding: 2px; }
  .ba-t td { padding: 1px 2px; }
  .ba-t input { width: 100%; min-width: 0; font-size: 0.74rem; }
  .ba-head { display: flex; align-items: baseline; gap: 6px; }
</style>
