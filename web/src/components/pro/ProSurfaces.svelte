<script lang="ts">
  import InfoTip from '../InfoTip.svelte';
  import { signedNamesIn } from '../../lib/axes/typed-frame';
  import { modelStore } from '../../lib/store';
  import { t, tp } from '../../lib/i18n';
  import { placementStore } from '../../lib/store/placement.svelte';
  import { SURFACE_DEFAULTS, SURFACE_KINDS, surfaceFragment, surfaceMesh, type SurfaceKind, type SurfaceParams } from '../../lib/model/edit/surfaces';
  import {
    isVesselKind, SHELL_KINDS, VESSEL_DEFAULTS, VESSEL_KINDS, VESSEL_LENGTH_KEYS, VESSEL_OPTIONS, vesselFragment, vesselGeometry, vesselOutline,
    type ShellKind, type VesselKind, type VesselParams,
  } from '../../lib/model/edit/vessels';
  import { insertFragment } from '../../lib/model/edit/transformed-copy';
  import { compose, cross, dot, norm, rotation, translation, unit, type Vec3 } from '../../lib/model/edit/affine';
  import QuantityInput from './loads/QuantityInput.svelte';
  import { platesForPlacedShells } from '../../lib/store/plates-from-shells';
  import TopologyPreview from './generators/TopologyPreview.svelte';

  let { kind: fixedKind }: { kind?: ShellKind } = $props();

  const LENGTH_KEYS = new Set(['radius', 'topRadius', 'baseRadius', 'bottomRadius', 'height', 'rise', 'size', 'waist', 'waistAt', 'lx', 'ly']);

  let chosen = $state<ShellKind>('cylinder');
  const kind = $derived<ShellKind>(fixedKind ?? chosen);
  let params = $state<Record<SurfaceKind, SurfaceParams>>(Object.fromEntries(SURFACE_KINDS.map((k) => [k, { ...SURFACE_DEFAULTS[k] }])) as Record<SurfaceKind, SurfaceParams>);
  let vesselParams = $state<Record<VesselKind, VesselParams>>(Object.fromEntries(VESSEL_KINDS.map((k) => [k, { ...VESSEL_DEFAULTS[k] }])) as Record<VesselKind, VesselParams>);
  let materialId = $state(1);
  let thickness = $state(0.15);
  let done = $state<string | null>(null);

  const vessel = $derived(isVesselKind(kind) ? vesselGeometry(kind, vesselParams[kind]) : null);
  const mesh = $derived(isVesselKind(kind) ? null : surfaceMesh(kind, params[kind]));
  const valid = $derived(isVesselKind(kind) ? !!vessel : !!mesh);
  const outline = $derived(vessel ? vesselOutline(vessel) : null);

  const names = () => ({ contents: t('surface.contentsCase'), columnSection: t('surface.columnSection') });
  const fragment = () => {
    if (isVesselKind(kind)) return vessel ? vesselFragment(vessel, names()) : null;
    return mesh ? surfaceFragment(mesh, materialId, thickness) : null;
  };

  const doneText = (quads: number, plates: number) => plates > 0 ? tp('surface.doneTri', { quads, plates }) : tp('surface.done', { n: quads });

  const summary = $derived.by(() => {
    const f = valid ? fragment() : null;
    if (!f) return null;
    if (isVesselKind(kind)) return tp('surface.vesselSummary', { shells: f.quads.length + f.plates.length, members: f.elements.length, nodes: f.nodes.length, supports: f.supports.length });
    const quads = f.quads.length, plates = f.plates.length;
    return plates ? tp('surface.summaryTri', { quads, plates, nodes: f.nodes.length }) : tp('surface.summary', { quads, nodes: f.nodes.length });
  });

  function place() {
    const f = fragment();
    if (!f) return;
    placementStore.start({ fragment: f, label: t(`surface.${kind}`), anchors: [[0, 0, 0]], withSupports: true, withLoads: true, onCommit: (r) => { if (r) { platesForPlacedShells(r.quads, r.plates); done = doneText(r.quads.length, r.plates.length); } } });
  }

  function alongAxis() {
    placementStore.pickPoints(2, (k) => tp('surface.pickAxis', { k }), ([p, q]) => {
      const f = fragment();
      if (!f) return;
      const d = unit([q![0] - p![0], q![1] - p![1], q![2] - p![2]] as Vec3);
      const z: Vec3 = [0, 0, 1];
      const ax = cross(z, d);
      const ang = (Math.atan2(norm(ax), dot(z, d)) * 180) / Math.PI;
      const R = norm(ax) > 1e-12 ? rotation([0, 0, 0], ax, ang) : ang > 90 ? rotation([0, 0, 0], [1, 0, 0], 180) : translation([0, 0, 0]);
      const r = insertFragment(f, [compose(translation(p!), R)], { withSupports: true, withLoads: true });
      platesForPlacedShells(r.quads, r.plates);
      done = doneText(r.quads.length, r.plates.length);
    });
  }
</script>

<div class="sf" data-testid="surfaces">
  {#if !fixedKind}
    <label class="sf-row">{t('surface.kind')}<InfoTip text={signedNamesIn(t('surface.hint'))} />
      <select bind:value={chosen} data-testid="sf-kind">{#each SHELL_KINDS as k (k)}<option value={k}>{t(`surface.${k}`)}</option>{/each}</select>
    </label>
  {:else}
    <p class="sf-hint">{t(`surface.${kind}.desc`)} <InfoTip text={signedNamesIn(t('surface.hint'))} /></p>
  {/if}
  {#if outline}
    <TopologyPreview topology={outline} view="isometric" label={t(`surface.${kind}`)} heightPx={170} mesh />
  {/if}
  <div class="sf-grid">
    {#if isVesselKind(kind)}
      {@const vk = kind}
      {#each Object.keys(vesselParams[vk]) as key (vk + key)}
        <label>{t(`surface.field.${key}`)}
          {#if VESSEL_OPTIONS[key]}
            <select bind:value={vesselParams[vk][key]} data-testid="sf-{key}">{#each VESSEL_OPTIONS[key]! as o (o)}<option value={o}>{key === 'legProfile' ? o : t(`surface.option.${o}`)}</option>{/each}</select>
          {:else if VESSEL_LENGTH_KEYS.has(key)}
            <QuantityInput bind:value={() => Number(vesselParams[vk][key]) || 0, (v) => (vesselParams[vk][key] = v)} quantity="length" cls="sf-num" testid="sf-{key}" />
          {:else}
            <input type="number" step="any" bind:value={vesselParams[vk][key]} data-testid="sf-{key}" />
          {/if}
        </label>
      {/each}
    {:else}
      {@const sk = kind}
      {#each Object.keys(params[sk]) as key (sk + key)}
        <label>{t(`surface.field.${key}`)}
          {#if LENGTH_KEYS.has(key)}<QuantityInput bind:value={() => params[sk][key] ?? 0, (v) => (params[sk][key] = v)} quantity="length" cls="sf-num" testid="sf-{key}" />
          {:else}<input type="number" step="0.5" bind:value={params[sk][key]} data-testid="sf-{key}" />{/if}
        </label>
      {/each}
    {/if}
  </div>
  {#if !isVesselKind(kind)}
    <div class="sf-row">
      <label>{t('pro.thMaterial')} <select bind:value={materialId}>{#each [...modelStore.materials.values()] as m (m.id)}<option value={m.id}>{m.name}</option>{/each}</select></label>
      <label>{t('pro.thicknessLabel')} <QuantityInput min={0.001} bind:value={thickness} quantity="length" cls="sf-num" /></label>
    </div>
  {/if}
  {#if summary}<p class="sf-hint" data-testid="sf-summary">{summary}</p>
  {:else}<p class="sf-warn">{t('surface.invalid')}</p>{/if}
  <div class="sf-row">
    <button class={__PUBLIC_FEATURES__.proPlatesUnified ? 'pk-btn pk-btn-primary' : 'pro-btn pro-btn-accent'} disabled={!valid} onclick={place} data-testid="sf-place">{t('surface.place')}</button>
    {#if !isVesselKind(kind)}<button class={__PUBLIC_FEATURES__.proPlatesUnified ? 'pk-btn' : 'pro-btn'} disabled={!valid} onclick={alongAxis} data-testid="sf-axis">{t('surface.axis')}</button>{/if}
  </div>
  {#if done}<p class="sf-hint" data-testid="sf-done">{done}</p>{/if}
</div>

<style>
  .sf { display: flex; flex-direction: column; gap: 5px; font-size: 0.68rem; color: var(--st-text-2); }
  .sf-row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  .sf-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 3px 8px; }
  .sf-grid label { display: flex; justify-content: space-between; gap: 4px; align-items: center; }
  .sf-grid input, .sf-grid select, .sf-grid :global(input.sf-num), .sf-row :global(input.sf-num) { width: 64px; }
  .sf-grid select { width: 92px; }
  .sf-hint { margin: 0; font-size: 0.62rem; color: var(--st-text-3); }
  .sf-warn { margin: 0; font-size: 0.62rem; color: var(--st-warn); }
</style>
