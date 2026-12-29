<script module lang="ts">
  import { registerFeatureDictionaries } from '../../lib/i18n/store.svelte';

  if (__PUBLIC_FEATURES__.proPlatesUnified) {
    void import('virtual:mesher-i18n').then(({ default: dictionaries }) => registerFeatureDictionaries(dictionaries));
  }
</script>

<script lang="ts">
  import InfoTip from '../InfoTip.svelte';
  import { displayLengthPoint, originPoint, readLengthPoint, type LengthPoint } from '../../lib/model/edit/length-point';
  /**
   * The shell mesher (`model/edit/mesher.ts`): an outline through nodes or a circle, holes as
   * node polygons or circles, divisions and bias per side, quadrilaterals or triangles, and the
   * mesh drawn flat before it goes in. It replaces the four-corner generator: four nodes are
   * simply an outline with four sides.
   */
  import { modelStore, uiStore } from '../../lib/store';
  import { t, tp } from '../../lib/i18n';
  import { generateMesh, type Loop2, type MeshInput, type SideSpec } from '../../lib/model/edit/mesher';
  import { applyMesh, modelPoints } from '../../lib/model/edit/mesh-apply';
  import type { Vec3 } from '../../lib/model/edit/affine';
  import { unitLabel } from '../../lib/utils/units';
  import QuantityInput from './loads/QuantityInput.svelte';

  type OuterKind = 'polygon' | 'circle';
  let outerKind = $state<OuterKind>('polygon');
  let outlineText = $state('');
  let circleCenter = $state(originPoint);
  let circleRadius = $state(3);
  let invalidCircleRadius = $state<string | null>(null);
  let holes = $state<Array<{ kind: 'polygon' | 'circle'; nodes: string; center: LengthPoint; radius: number; invalidRadius: string | null }>>([]);
  let size = $state(0.5);
  let element = $state<'quad' | 'tri'>('quad');
  let sides = $state<SideSpec[]>([]);
  let materialId = $state(1);
  let thickness = $state(0.2);
  let splitBeams = $state(true);
  let message = $state<string | null>(null);

  function polygon(text: string): { ids: number[]; loop: Loop2 } | null {
    const tokens = text.trim().split(/\s*[,;]\s*|\s+/);
    if (tokens.length < 3 || tokens.some(token => !/^[+-]?\d+$/.test(token))) return null;
    const ids = tokens.map(Number);
    if (new Set(ids).size !== ids.length || ids.some(id => !Number.isSafeInteger(id))) return null;
    const points: Vec3[] = [];
    for (const id of ids) {
      const node = modelStore.nodes.get(id);
      if (!node) return null;
      points.push([node.x, node.y, node.z ?? 0]);
    }
    return { ids, loop: { kind: 'polygon', points } };
  }

  function circle(draft: LengthPoint, radius: number, invalidRadius: string | null): Loop2 | null {
    if (!draft.position || invalidRadius !== null || !Number.isFinite(radius) || radius <= 0) return null;
    return { kind: 'circle', center: draft.position, radius };
  }
  const lenUnit = $derived(unitLabel('length', uiStore.unitSystem));

  function fromSelection() { outlineText = [...uiStore.selectedNodes].join(', '); }

  const outlinePolygon = $derived(outerKind === 'polygon' ? polygon(outlineText) : null);
  const outlineIds = $derived(outlinePolygon?.ids ?? []);
  // One row per side; keep what was typed when the outline changes length.
  $effect(() => {
    const n = outerKind === 'polygon' ? outlineIds.length : 0;
    if (n > 0 && sides.length !== n) sides = Array.from({ length: n }, (_, i) => sides[i] ?? {});
  });

  const parsed = $derived.by((): { input: MeshInput } | { hole: number } | null => {
    const outer = outerKind === 'polygon' ? outlinePolygon?.loop : circle(circleCenter, circleRadius, invalidCircleRadius);
    if (!outer) return null;
    const loops: Loop2[] = [];
    for (const [i, hole] of holes.entries()) {
      const loop = hole.kind === 'polygon' ? polygon(hole.nodes)?.loop : circle(hole.center, hole.radius, hole.invalidRadius);
      if (!loop) return { hole: i + 1 };
      loops.push(loop);
    }
    return { input: { outer, holes: loops, size, element, sides: outerKind === 'polygon' ? sides : undefined } };
  });
  const input = $derived(parsed && 'input' in parsed ? parsed.input : null);
  const inputError = $derived(!parsed
    ? (outerKind === 'circle' || outlineText.trim() ? t('mesher.invalidOutline') : null)
    : 'hole' in parsed ? tp('mesher.invalidHole', { n: parsed.hole }) : null);
  const proposal = $derived.by(() => {
    if (!input || !(size > 0)) return null;
    const mesh = generateMesh({ ...input, fixedPoints: modelPoints() });
    return mesh && { input, mesh };
  });
  const mesh = $derived(proposal?.mesh ?? null);

  function apply() {
    if (!proposal) return;
    const r = applyMesh(proposal.input, { materialId, thickness, splitBeams }, proposal.mesh);
    if (!r) return;
    if (r.occupied) { message = t('mesher.occupied'); return; }
    message = tp('mesher.applied', { quads: r.quads.length, plates: r.plates.length, nodes: r.newNodes, split: r.splitCount });
  }

  // ── Flat preview ──
  const W = 260, H = 180, PAD = 8;
  const preview = $derived.by(() => {
    if (!mesh || mesh.cells.length > 20000) return null;
    const { o, u, v } = mesh.plane;
    const p2 = mesh.points.map((p) => { const d = [p[0] - o[0], p[1] - o[1], p[2] - o[2]]; return [d[0]! * u[0] + d[1]! * u[1] + d[2]! * u[2], d[0]! * v[0] + d[1]! * v[1] + d[2]! * v[2]]; });
    const xs = p2.map((p) => p[0]!), ys = p2.map((p) => p[1]!);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const k = Math.min((W - 2 * PAD) / Math.max(x1 - x0, 1e-9), (H - 2 * PAD) / Math.max(y1 - y0, 1e-9));
    const X = (x: number) => (PAD + (x - x0) * k).toFixed(1), Y = (y: number) => (H - PAD - (y - y0) * k).toFixed(1);
    return mesh.cells.map((c) => c.map((i, n) => `${n ? 'L' : 'M'}${X(p2[i]![0]!)},${Y(p2[i]![1]!)}`).join('') + 'Z').join('');
  });
</script>

<div class="ms" data-testid="mesher">
  <div class="ms-row">
    <InfoTip text={t('mesher.hint')} />
    <label><input type="radio" bind:group={outerKind} value="polygon" /> {t('mesher.polygon')}</label>
    <label><input type="radio" bind:group={outerKind} value="circle" data-testid="ms-circle" /> {t('mesher.circle')}</label>
  </div>
  {#if outerKind === 'polygon'}
    <div class="ms-row">
      <input class="ms-wide" placeholder={t('mesher.outlinePlaceholder')} bind:value={outlineText} data-testid="ms-outline" />
      <button class="pro-btn" disabled={uiStore.selectedNodes.size < 3} onclick={fromSelection}>{t('mesher.fromSelection')}</button>
    </div>
    {#if sides.length > 0}
      <table class="ms-sides">
        <thead><tr><th>{t('mesher.side')}</th><th>{t('mesher.divisions')}</th><th>{t('mesher.bias')}</th></tr></thead>
        <tbody>
          {#each sides as s, i (i)}
            <tr>
              <td>{outlineIds[i]}–{outlineIds[(i + 1) % outlineIds.length]}</td>
              <td><input type="number" min="1" step="1" placeholder={t('mesher.auto')} value={s.divisions ?? ''} onchange={(e) => { const v = Number(e.currentTarget.value); sides[i] = { ...sides[i], divisions: v >= 1 ? Math.floor(v) : undefined }; }} data-testid="ms-div-{i}" /></td>
              <td><input type="number" min="0.1" step="0.1" placeholder="1" value={s.bias ?? ''} onchange={(e) => { const v = Number(e.currentTarget.value); sides[i] = { ...sides[i], bias: v > 0 ? v : undefined }; }} /></td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  {:else}
    <div class="ms-row">
      <label>{t('mesher.center')} <input value={displayLengthPoint(circleCenter, uiStore.unitSystem)} oninput={e => circleCenter = readLengthPoint(e.currentTarget.value, uiStore.unitSystem)} placeholder="x; y; z" data-testid="ms-center" /> <span class="ms-unit">{lenUnit}</span></label>
      <label>R <QuantityInput min={0.1} bind:value={circleRadius} quantity="length" cls="ms-num" testid="ms-radius" bind:invalidText={invalidCircleRadius} /></label>
    </div>
  {/if}

  <div class="ms-row"><span>{t('mesher.holes')}</span>
    <button class="pro-btn" onclick={() => (holes = [...holes, { kind: 'circle', nodes: '', center: originPoint, radius: 0.5, invalidRadius: null }])} data-testid="ms-add-hole">+</button>
  </div>
  {#each holes as h, i (h)}
    <div class="ms-row ms-hole">
      <select bind:value={h.kind}><option value="circle">{t('mesher.circle')}</option><option value="polygon">{t('mesher.polygon')}</option></select>
      {#if h.kind === 'polygon'}<input class="ms-wide" bind:value={h.nodes} placeholder={t('mesher.outlinePlaceholder')} />
      {:else}<input value={displayLengthPoint(h.center, uiStore.unitSystem)} oninput={e => h.center = readLengthPoint(e.currentTarget.value, uiStore.unitSystem)} placeholder="x; y; z" data-testid="ms-hole-center-{i}" /> <span class="ms-unit">{lenUnit}</span> R <QuantityInput min={0.05} bind:value={h.radius} quantity="length" cls="ms-num" testid="ms-hole-r-{i}" bind:invalidText={h.invalidRadius} />{/if}
      <button class="pro-btn" onclick={() => (holes = holes.filter((_, k) => k !== i))}>×</button>
    </div>
  {/each}

  <div class="ms-row">
    <label>{t('mesher.size')} <QuantityInput min={0.05} bind:value={size} quantity="length" cls="ms-num" testid="ms-size" /></label>
    <select bind:value={element} data-testid="ms-element">
      <option value="quad">{t('mesher.quads')}</option>
      <option value="tri">{t('mesher.tris')}</option>
    </select>
  </div>
  <div class="ms-row">
    <label>{t('pro.thMaterial')} <select bind:value={materialId}>{#each [...modelStore.materials.values()] as m (m.id)}<option value={m.id}>{m.name}</option>{/each}</select></label>
    <label>{t('pro.thicknessLabel')} <QuantityInput min={0.001} bind:value={thickness} quantity="length" cls="ms-num" /></label>
  </div>
  <label class="ms-row"><input type="checkbox" bind:checked={splitBeams} /> {t('pro.meshSplitBeams')}</label>

  {#if mesh}
    {#if preview}<svg viewBox="0 0 {W} {H}" class="ms-preview" role="img" aria-label={t('mesher.preview')}><path d={preview} /></svg>{/if}
    <p class="ms-hint" data-testid="ms-summary">{tp(mesh.structured ? 'mesher.summaryStructured' : 'mesher.summary', { cells: mesh.cells.length, points: mesh.points.length })}</p>
  {:else if inputError}
    <p class="ms-warn" role="status" data-testid="ms-input-error">{inputError}</p>
  {:else if input}
    <p class="ms-warn">{t('mesher.failed')}</p>
  {/if}
  <button class="pro-btn pro-btn-accent" disabled={!mesh} onclick={apply} data-testid="ms-apply">{t('pro.generateMesh')}</button>
  {#if message && mesh}<p class="ms-hint" data-testid="ms-done">{message}</p>{/if}
</div>

<style>
  .ms { display: flex; flex-direction: column; gap: 5px; font-size: 0.68rem; color: var(--st-text-2); }
  .ms-row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  .ms-row :global(input.ms-num) { width: 60px; }
  .ms-unit { font-size: 0.66rem; color: var(--st-text-3); }
  .ms-wide { flex: 1; min-width: 120px; }
  .ms-hint { margin: 0; font-size: 0.62rem; color: var(--st-text-3); }
  .ms-warn { margin: 0; font-size: 0.62rem; color: var(--st-warn); }
  .ms-sides { border-collapse: collapse; font-size: 0.64rem; }
  .ms-sides th { font-weight: 500; color: var(--st-text-3); text-align: left; padding: 1px 4px; }
  .ms-sides td { padding: 1px 4px; }
  .ms-sides input { width: 56px; }
  .ms-preview { width: 100%; max-width: 300px; background: var(--st-surface-3); border-radius: var(--st-radius); }
  .ms-preview path { fill: color-mix(in srgb, var(--st-accent) 12%, transparent); stroke: var(--st-accent); stroke-width: 0.6; }
</style>
