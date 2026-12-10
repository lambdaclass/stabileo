<script lang="ts">
  /**
   * The joints set apart for the finite element analysis, as a place of design of their own: the
   * list with each one's verdict, the joint in hand drawn large with its analysis, and beside it
   * its typology and the forces it is analysed for. Joints come from the model, or are modelled
   * from scratch as a small frame in a project of their own.
   */
  import { t, tp } from '../../../../lib/i18n';
  import { modelStore, resultsStore } from '../../../../lib/store';
  import { jointDesignStore } from '../../../../lib/store/joint-design.svelte';
  import { apartJoints, feJoints, governingCase, jointFeSetup, jointFeStore, proposeFeJoint, setJointApart, type FeJoint } from '../../../../lib/store/joint-fe.svelte';
  import JointFePanel from '../../connections/JointFePanel.svelte';
  import JointTypologyPanel from '../../connections/JointTypologyPanel.svelte';
  import JointLoadsTable from '../../connections/JointLoadsTable.svelte';
  import JointScratchDialog from './JointScratchDialog.svelte';

  let selected = $state<number | null>(null);
  let adding = $state(false);
  let scratch = $state(false);
  let ticked = $state<number[]>([]);

  const watch = () => { void modelStore.model.jointDesigns; void modelStore.modelVersion; void resultsStore.results3D; void resultsStore.perCombo3D; };
  const all = $derived.by(() => { watch(); return feJoints(); });
  const apart = $derived.by(() => { watch(); return apartJoints(); });
  const offered = $derived(all.filter((j) => !apart.some((a) => a.nodeId === j.nodeId)));
  const current = $derived(apart.find((j) => j.nodeId === selected) ?? apart[0] ?? null);
  const setup = $derived.by(() => { watch(); return current ? jointFeSetup(current.nodeId, current.elementIds) : null; });
  const running = $derived(apart.some((j) => jointFeStore.runOf(j.nodeId)?.status === 'running'));
  const kindOf = (j: FeJoint) => { watch(); const k = jointDesignStore.choicesFor(j.nodeId).typology?.kind; return k ? t(`joint.typ.kind.${k}`) : t('joint.typ.state.none'); };

  function badge(j: FeJoint): { text: string; state: 'ok' | 'bad' | 'none' | 'busy' } {
    const run = jointFeStore.runOf(j.nodeId);
    if (run?.status === 'running') return { text: `${run.cases.filter((c) => c).length}/${run.cases.length}`, state: 'busy' };
    const worst = run ? governingCase(run.cases) : null;
    if (!worst) return { text: '—', state: 'none' };
    if (worst.analysis.loadFactor < 1 - 1e-9) return { text: `${Math.round(100 * worst.analysis.loadFactor)} %`, state: 'bad' };
    return { text: `η ${worst.utilization.toFixed(2)}`, state: worst.passes ? 'ok' : 'bad' };
  }

  function add(joints: readonly FeJoint[]) {
    for (const j of joints) {
      if (!jointDesignStore.choicesFor(j.nodeId).typology) proposeFeJoint(j);
      setJointApart(j.nodeId, true);
    }
    if (joints[0]) selected = joints[0].nodeId;
    ticked = [];
    adding = false;
  }
  function remove(nodeId: number) { setJointApart(nodeId, false); if (selected === nodeId) selected = null; }
  const toggle = (nodeId: number) => { ticked = ticked.includes(nodeId) ? ticked.filter((n) => n !== nodeId) : [...ticked, nodeId]; };
</script>

<div class="jc" data-testid="joint-calculator">
  <aside class="jc-list">
    <h3>{t('jointFe.calc.title')}</h3>
    <div class="jc-actions">
      <button class="jc-btn" class:on={adding} onclick={() => (adding = !adding)} disabled={offered.length === 0} data-testid="jc-add">{t('jointFe.calc.add')}</button>
      <button class="jc-btn" onclick={() => (scratch = true)} data-testid="jc-scratch">{t('jointFe.calc.scratch')}</button>
      <button class="jc-btn jc-go" onclick={() => void jointFeStore.analyzeAll(apart)} disabled={apart.length === 0 || running} data-testid="jc-analyze-all">{t('jointFe.calc.analyzeAll')}</button>
    </div>

    {#if adding}
      <div class="jc-pick" data-testid="jc-picker">
        <p class="jc-n">{t('jointFe.calc.pickFromModel')}</p>
        <ul>
          {#each offered as j (j.nodeId)}
            <li><label><input type="checkbox" checked={ticked.includes(j.nodeId)} onchange={() => toggle(j.nodeId)} /> N{j.nodeId} · {kindOf(j)}</label></li>
          {/each}
        </ul>
        <div class="jc-actions">
          <button class="jc-btn" onclick={() => add(offered.filter((j) => ticked.includes(j.nodeId)))} disabled={ticked.length === 0} data-testid="jc-add-ticked">{tp('jointFe.calc.addTicked', { n: ticked.length })}</button>
          <button class="jc-btn" onclick={() => add(offered)} data-testid="jc-add-all">{tp('jointFe.calc.addAll', { n: offered.length })}</button>
        </div>
      </div>
    {/if}

    {#if apart.length === 0}
      <p class="jc-n" data-testid="jc-empty">{t(all.length ? 'jointFe.calc.empty' : 'jointFe.calc.noJoints')}</p>
    {:else}
      <ul class="jc-items" data-testid="jc-list">
        {#each apart as j (j.nodeId)}
          {@const b = badge(j)}
          <li class:on={current?.nodeId === j.nodeId}>
            <button class="jc-item" onclick={() => (selected = j.nodeId)} data-testid="jc-item-{j.nodeId}">
              <span>N{j.nodeId} · {kindOf(j)}</span>
              <span class="jc-badge" data-state={b.state}>{b.text}</span>
            </button>
            <button class="jc-x" onclick={() => remove(j.nodeId)} title={t('jointFe.calc.remove')} aria-label={`${t('jointFe.calc.remove')} N${j.nodeId}`}>×</button>
          </li>
        {/each}
      </ul>
    {/if}
  </aside>

  <main class="jc-main">
    {#if current}
      {#key current.nodeId}<JointFePanel nodeId={current.nodeId} elementIds={current.elementIds} viewerHeight="max(15rem, calc(100cqh - 8rem))" embedded />{/key}
    {:else}
      <p class="jc-n">{t('jointFe.calc.pick')}</p>
    {/if}
  </main>

  <aside class="jc-side">
    {#if current}
      {#key current.nodeId}<JointTypologyPanel nodeId={current.nodeId} elementIds={current.elementIds} />{/key}
      {#if setup && 'input' in setup}<JointLoadsTable input={setup.input} />{/if}
    {/if}
  </aside>
</div>

{#if scratch}<JointScratchDialog onclose={() => (scratch = false)} oncreated={(nodeId) => (selected = nodeId)} />{/if}

<style>
  .jc { display: grid; grid-template-columns: minmax(13rem, 16rem) minmax(0, 1fr) minmax(16rem, 22rem); gap: 10px; height: 100%; min-height: 0; padding: 8px; font-size: 0.74rem; color: var(--st-text); }
  .jc-list, .jc-main, .jc-side { min-height: 0; overflow: auto; }
  .jc-main { container-type: size; }
  h3 { margin: 0 0 6px; font-size: 0.8rem; }
  .jc-actions { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 6px; }
  .jc-btn { font: inherit; font-size: 0.7rem; padding: 2px 8px; border: 1px solid var(--st-hair-strong); border-radius: 4px; background: var(--st-surface-3); color: var(--st-text); cursor: pointer; }
  .jc-btn.on, .jc-go { border-color: var(--st-accent); }
  .jc-btn:disabled { opacity: 0.5; cursor: default; }
  .jc-n { margin: 4px 0; color: var(--st-text-2); }
  .jc-pick { border: 1px solid var(--st-hair); border-radius: 4px; padding: 6px; margin-bottom: 6px; }
  .jc-pick ul { list-style: none; margin: 4px 0; padding: 0; max-height: 14rem; overflow: auto; }
  .jc-pick label { display: flex; gap: 4px; align-items: center; color: var(--st-text-2); }
  .jc-items { list-style: none; margin: 0; padding: 0; }
  .jc-items li { display: flex; align-items: stretch; border-top: 1px solid var(--st-hair); }
  .jc-items li.on { background: var(--st-surface-2); }
  .jc-item { flex: 1; display: flex; justify-content: space-between; gap: 6px; font: inherit; padding: 3px 4px; border: 0; background: none; color: var(--st-text); cursor: pointer; text-align: left; }
  .jc-badge { font-variant-numeric: tabular-nums; color: var(--st-text-2); }
  .jc-badge[data-state='bad'] { color: var(--st-danger); }
  .jc-x { border: 0; background: none; color: var(--st-text-2); cursor: pointer; font-size: 0.9rem; padding: 0 6px; }
  button:focus-visible, input:focus-visible { outline: 2px solid var(--st-value); outline-offset: 1px; }
  @media (max-width: 900px) { .jc { grid-template-columns: 1fr; height: auto; } }
</style>
