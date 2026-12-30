<script lang="ts">
  import { fromQ, headed, smallUnit, toQ, toSmall, unitQ } from '../../lib/store/display-units.svelte';
  import InfoTip from '../InfoTip.svelte';
  import { supportIsLocal } from '../../lib/model/support-3d';
  import { parseDecimal } from '../../lib/utils/numeric-input';
  /**
   * One editor for everything a support holds: which degrees of freedom are fixed, a spring on
   * the free ones, a multilinear curve where a spring is not linear, and an inclined plane.
   * It replaces the separate restraint row and spring row the table had, which made a free
   * degree with a spring impossible to state.
   *
   * An inclined support holds the node along a normal, typed, from two points picked in the
   * model, or toward another node; its translations are then free and the normal carries the
   * restraint (the solver's penalty on the normal).
   */
  import { modelStore } from '../../lib/store';
  import { t } from '../../lib/i18n';
  import { placementStore } from '../../lib/store/placement.svelte';
  import type { Support } from '../../lib/store/model.svelte';
  import { defaultDofs } from '../../lib/store/support-dofs';
  import { supportDofs3D } from '../../lib/engine/support-dofs-3d';
  import { inclinePatch } from '../../lib/model/edit/support-incline';
  import QuantityInput from './loads/QuantityInput.svelte';
  import { modelIndexOfUser, userVec, XYZ } from '../../lib/axes/display';

  let { support }: { support: Support } = $props();

  const DOF = [
    { key: 'tx', label: 'ux', k: 'kx', q: 'springK', c: 'x' },
    { key: 'ty', label: 'uy', k: 'ky', q: 'springK', c: 'y' },
    { key: 'tz', label: 'uz', k: 'kz', q: 'springK', c: 'z' },
    { key: 'rx', label: 'rx', k: 'krx', q: 'springKr', c: null },
    { key: 'ry', label: 'ry', k: 'kry', q: 'springKr', c: null },
    { key: 'rz', label: 'rz', k: 'krz', q: 'springKr', c: null },
  ] as const;

  const rows = $derived.by(() => {
    if (supportIsLocal(support)) return DOF;
    const order = XYZ.map((_, i) => modelIndexOfUser(i));
    return [
      ...order.map((m, i) => ({ ...DOF[m], label: `u${XYZ[i]}` })),
      ...order.map((m, i) => ({ ...DOF[m + 3], label: `r${XYZ[i]}` })),
    ];
  });
  const shownNormal = $derived(userVec(support.normalX ?? 0, support.normalY ?? 0, support.normalZ ?? 0));

  const isCustom = $derived(support.type === 'custom3d');
  const restraints = $derived(support.dofRestraints ?? defaultDofs('custom3d'));
  /*
   * What the type restrains, read from the same mapping the solver uses. A standard type showed no
   * Fixed column and let a spring be typed on a degree it already restrains; now its restraints
   * are shown, read only, and those degrees take no spring.
   */
  const typeDofs = $derived(isCustom ? undefined : supportDofs3D(support));
  const TYPE_KEY = { tx: 'rx', ty: 'ry', tz: 'rz', rx: 'rrx', ry: 'rry', rz: 'rrz' } as const;
  const fixed = (key: (typeof DOF)[number]['key']) => (isCustom ? restraints[key] : !!typeDofs?.[TYPE_KEY[key]] && !/spring/.test(support.type));

  function setFixed(key: (typeof DOF)[number]['key'], v: boolean) {
    modelStore.updateSupport(support.id, { dofRestraints: { ...restraints, [key]: v } });
  }
  function setSpring(k: string, v: number | null) {
    // Empty clears the spring; text that is not a number changes nothing (it used to become 0).
    const n = v ?? 0;
    modelStore.updateSupport(support.id, { [k]: n } as never);
  }

  /** "d F; d F", in the project's units for a displacement and a force, as typed. */
  const curveText = (c: 'x' | 'y' | 'z') =>
    // Full precision: editing one point rewrites the text of all of them, which must not round them.
    (support.curves?.[c] ?? []).map(([d, f]) => `${+toSmall(d).toPrecision(12)} ${+toQ(f, 'force').toPrecision(12)}`).join('; ');
  function setCurve(c: 'x' | 'y' | 'z', text: string) {
    const pts: Array<[number, number]> = [];
    for (const part of text.split(';').map((x) => x.trim()).filter(Boolean)) {
      const [d, f] = part.split(/\s+/).map((x) => parseDecimal(x) ?? NaN);
      if (!(d! > 0) || !Number.isFinite(f)) return;
      pts.push([d! / toSmall(1), fromQ(f!, 'force')]);
    }
    const next = { ...(support.curves ?? {}) };
    if (pts.length) next[c] = pts.sort((a, b) => a[0] - b[0]); else delete next[c];
    modelStore.updateSupport(support.id, { curves: next });
  }

  // ── Inclined ──
  const inclined = $derived(!!support.isInclined);
  function setNormal(n: [number, number, number] | null) {
    const patch = inclinePatch(support, n);
    if (Object.keys(patch).length > 0) modelStore.updateSupport(support.id, patch as never);
  }
  function normalFromPoints() {
    placementStore.pickPoints(2, (k) => t('support.pickNormal').replace('{k}', String(k)), ([a, b]) => {
      setNormal([b![0] - a![0], b![1] - a![1], b![2] - a![2]]);
    });
  }
  let towardNode = $state('');
  function normalTowardNode() {
    const n = modelStore.nodes.get(Number(towardNode)), me = modelStore.nodes.get(support.nodeId);
    if (!n || !me) return;
    setNormal([n.x - me.x, n.y - me.y, (n.z ?? 0) - (me.z ?? 0)]);
  }
</script>

<div class="se" data-testid="sup-editor-{support.id}">
  <table class="se-grid">
    <thead><tr><th></th><th>{t('support.fixed')}</th><th>{t('support.spring')}</th><th>{headed(t('support.curve'), `${smallUnit()} ${unitQ('force')}; …`)}<InfoTip text={t('support.curveHint')} /></th></tr></thead>
    <tbody>
      {#each rows as d (d.key)}
        <tr>
          <!-- The spring's unit beside its DOF: as a placeholder it went away once a value was typed. -->
          <td class="se-dof">{d.label} <span class="se-unit">{unitQ(d.q)}</span></td>
          <td><input type="checkbox" checked={fixed(d.key)} disabled={!isCustom} title={isCustom ? '' : t('support.fixedByType')}
            onchange={(e) => setFixed(d.key, e.currentTarget.checked)} data-testid="sup-fix-{support.id}-{d.key}" aria-label="{t('support.fixed')} {d.label}" /></td>
          <td>
            <QuantityInput nullable cls="se-num" value={(support as unknown as Record<string, number | undefined>)[d.k] ?? null} quantity={d.q} showUnit={false}
                   disabled={fixed(d.key)} onchange={(v) => setSpring(d.k, v)} ariaLabel="{t('support.spring')} {d.label}" />
          </td>
          <td>
            {#if d.c}
              <input type="text" class="se-curve" value={curveText(d.c)} placeholder="{smallUnit()} {unitQ('force')}; …" disabled={fixed(d.key)}
                     onchange={(e) => { if (e.currentTarget.value.trim() !== curveText(d.c!)) setCurve(d.c!, e.currentTarget.value); }} data-testid="sup-curve-{support.id}-{d.c}" aria-label="{headed(t('support.curve'), `${smallUnit()} ${unitQ('force')}; …`)} {d.label}" />
            {/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>

  <div class="se-row">
    <span>{t('support.inclined')}:</span>
    {#if inclined}
      <span class="se-mono">n = ({shownNormal.map((c) => c.toFixed(3)).join(', ')})</span>
      <button type="button" onclick={() => setNormal(null)}>{t('support.inclinedOff')}</button>
    {/if}
    <button type="button" onclick={normalFromPoints} data-testid="sup-normal-points-{support.id}">{t('support.normalPoints')}</button>
    <input type="text" class="se-num" placeholder={t('support.node')} bind:value={towardNode} aria-label={t('support.normalNode')} />
    <button type="button" disabled={!towardNode} onclick={normalTowardNode} data-testid="sup-normal-node-{support.id}">{t('support.normalNode')}</button>
  </div>
</div>

<style>
  .se { display: flex; flex-direction: column; gap: 4px; font-size: 0.64rem; color: var(--st-text-2); }
  .se-grid { border-collapse: collapse; }
  .se-grid th { font-weight: 500; color: var(--st-text-3); text-align: left; padding: 1px 4px; }
  .se-grid td { padding: 1px 4px; }
  .se-dof { font-family: var(--st-mono); }
  .se-num, .se-grid :global(input.se-num) { width: 72px; }
  .se-curve { width: 150px; }
  .se-row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  .se-mono { font-family: var(--st-mono); }
  button { padding: 1px 6px; font-size: 0.62rem; background: transparent; color: var(--st-text-2); border: 1px solid var(--st-hair); border-radius: 3px; cursor: pointer; }
  .se-unit { color: var(--st-text-3); font-size: 0.62rem; white-space: nowrap; }
</style>
