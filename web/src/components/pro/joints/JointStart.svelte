<script lang="ts">
  /**
   * The two ways to start a joint study, side by side: joints of the model, ticked from a list
   * with what each one is and what the design says of it, or one of the joints a study can be made
   * from scratch from, to change at will.
   */
  import { t, tp } from '../../../lib/i18n';
  import { modelStore } from '../../../lib/store';
  import { jointDesignStore } from '../../../lib/store/joint-design.svelte';
  import { jointStudies, modelJoints, type ModelJoint } from '../../../lib/store/joint-studies.svelte';
  import { JOINT_GROUPS, templateNames, type JointTemplate } from '../../../lib/joint-study/scratch';
  import JointTemplateFigure from './JointTemplateFigure.svelte';
  import { readLibrary, removeTemplate, type SavedJoint } from '../../../lib/joint-study/library';

  let { onstarted, solved, selectedNode = null }: { onstarted: (id: number) => void; solved: boolean; selectedNode?: number | null } = $props();

  let ticked = $state<number[]>([]);
  let filter = $state('');
  const joints = $derived.by(() => { void modelStore.modelVersion; void modelStore.model.jointStudies; return modelJoints(); });
  const shown = $derived(joints.filter((j) => !filter || `N${j.nodeId}`.toLowerCase().includes(filter.toLowerCase()) || describe(j).toLowerCase().includes(filter.toLowerCase())));
  const taken = (j: ModelJoint) => !!jointStudies.ofNode(j.nodeId);
  const kindOf = (j: ModelJoint) => { void modelStore.model.jointDesigns; const k = jointDesignStore.choicesFor(j.nodeId).typology?.kind; return k ? t(`joint.typ.kind.${k}`) : ''; };
  function describe(j: ModelJoint) {
    const names = j.elementIds.map((id) => { const e = modelStore.elements.get(id); return e ? modelStore.sections.get(e.sectionId)?.name ?? '' : ''; }).filter(Boolean);
    return [...new Set(names)].join(' · ');
  }
  const toggle = (id: number) => { ticked = ticked.includes(id) ? ticked.filter((n) => n !== id) : [...ticked, id]; };
  const nodeName = (nodeId: number) => tp('jointStudy.fromNode', { node: nodeId });

  let busy = $state(false);
  let refused = $state<number[]>([]);
  const painted = () => new Promise<void>((done) => requestAnimationFrame(() => setTimeout(done, 0)));

  async function take(list: readonly ModelJoint[]) {
    if (busy || list.length === 0) return;
    busy = true;
    refused = [];
    await painted();
    try {
      const made = jointStudies.addFromModel(list, nodeName);
      refused = list.filter((j) => !jointStudies.ofNode(j.nodeId)).map((j) => j.nodeId);
      const first = made[0] ?? list.map((j) => jointStudies.ofNode(j.nodeId)?.id).find((id) => id !== undefined);
      ticked = [];
      if (first !== undefined) onstarted(first);
    } finally {
      busy = false;
    }
  }
  let library = $state(readLibrary());
  function fromLibrary(saved: SavedJoint) {
    const id = jointStudies.addFromTemplate(saved, saved.name);
    if (id !== null) onstarted(id);
  }
  function forget(saved: SavedJoint) {
    removeTemplate(saved.id);
    library = readLibrary();
  }
  function scratch(template: JointTemplate) {
    const id = jointStudies.addScratch(template, t(`jointStudy.template.${template}`), templateNames(t), tp('jointStudy.forces.default', { n: 1 }));
    onstarted(id);
  }
</script>

<div class="js" data-testid="joint-start">
  <section class="js-model">
    <h2>{t('jointStudy.start.model')}</h2>
    {#if !solved}
      <p class="js-dim" data-testid="joint-start-unsolved">{t('jointStudy.start.solveFirst')}</p>
    {:else if joints.length === 0}
      <p class="js-dim">{t('jointStudy.start.noJoints')}</p>
    {:else}
      <p class="js-dim">{t('jointStudy.start.modelHint')}</p>
      {#if selectedNode !== null && joints.some((j) => j.nodeId === selectedNode)}
        <button type="button" class="js-btn primary" onclick={() => take(joints.filter((j) => j.nodeId === selectedNode))} disabled={busy} data-testid="joint-start-selected">{tp('jointStudy.start.selected', { node: selectedNode })}</button>
      {/if}
      <input class="js-filter" type="search" placeholder={t('jointStudy.start.filter')} bind:value={filter} aria-label={t('jointStudy.start.filter')} />
      <ul class="js-list" data-testid="joint-start-list">
        {#each shown as j (j.nodeId)}
          <li class:taken={taken(j)}>
            <label>
              <input type="checkbox" checked={ticked.includes(j.nodeId)} disabled={taken(j)} onchange={() => toggle(j.nodeId)} data-testid="joint-start-node" data-node={j.nodeId} />
              <strong>N{j.nodeId}</strong>
              <span class="js-members">{tp('jointStudy.start.members', { n: j.elementIds.length })} · {describe(j)}</span>
              {#if kindOf(j)}<span class="js-kind">{kindOf(j)}</span>{/if}
              {#if taken(j)}<span class="js-kind">{t('jointStudy.start.taken')}</span>{/if}
            </label>
          </li>
        {/each}
      </ul>
      {#if busy}<p class="js-busy" role="status" data-testid="joint-start-busy"><span class="js-spin" aria-hidden="true"></span>{t('jointStudy.start.busy')}</p>{/if}
      {#if refused.length}<p class="js-refused" role="alert" data-testid="joint-start-refused">{tp('jointStudy.start.refused', { nodes: refused.map((n) => `N${n}`).join(', ') })}</p>{/if}
      <div class="js-actions">
        <button type="button" class="js-btn primary" onclick={() => take(joints.filter((j) => ticked.includes(j.nodeId)))} disabled={ticked.length === 0 || busy} data-testid="joint-start-take">{tp('jointStudy.start.take', { n: ticked.length })}</button>
        <button type="button" class="js-btn" onclick={() => take(joints.filter((j) => !taken(j)))} disabled={joints.every(taken) || busy} data-testid="joint-start-take-all">{tp('jointStudy.start.takeAll', { n: joints.filter((j) => !taken(j)).length })}</button>
      </div>
    {/if}
  </section>
  <section class="js-scratch">
    <h2>{t('jointStudy.start.scratch')}</h2>
    <p class="js-dim">{t('jointStudy.start.scratchHint')}</p>
    {#if library.length}
      <h3 class="js-group">{t('jointStudy.group.mine')}</h3>
      <div class="js-cards" data-testid="joint-group-mine">
        {#each library as saved (saved.id)}
          <div class="js-mine">
            <button type="button" class="js-card" onclick={() => fromLibrary(saved)} data-testid="joint-new-mine" title={new Date(saved.saved).toLocaleString()}>
              <strong>{saved.name}</strong>
              <small class="js-dim">{tp('jointStudy.mine.parts', { members: saved.study.members.length, connections: saved.study.connections.length })}</small>
            </button>
            <button type="button" class="js-forget" onclick={() => forget(saved)} aria-label={t('jointStudy.mine.forget')} title={t('jointStudy.mine.forget')} data-testid="joint-mine-forget">×</button>
          </div>
        {/each}
      </div>
    {/if}
    {#each Object.entries(JOINT_GROUPS) as [group, templates] (group)}
      <h3 class="js-group">{t(`jointStudy.group.${group}`)}</h3>
      <div class="js-cards" data-testid="joint-group-{group}">
        {#each templates as template (template)}
          <button type="button" class="js-card" onclick={() => scratch(template)} data-testid="joint-new-{template}">
            <JointTemplateFigure {template} />
            <strong>{t(`jointStudy.template.${template}`)}</strong>
          </button>
        {/each}
      </div>
    {/each}
  </section>
</div>

<style>
  .js-busy { display: flex; align-items: center; gap: 8px; margin: 6px 0; font-size: 0.8rem; color: var(--st-text-2); }
  .js-spin { width: 12px; height: 12px; border: 2px solid var(--st-hair-strong); border-top-color: var(--st-accent); border-radius: 50%; animation: js-spin 0.8s linear infinite; }
  @keyframes js-spin { to { transform: rotate(360deg); } }
  .js-refused { margin: 6px 0; font-size: 0.78rem; color: var(--st-warn); }
  .js { flex: 1; overflow: auto; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 24px; padding: 24px max(16px, calc(50% - 38rem)); align-content: start; }
  h2 { margin: 0 0 4px; font-family: var(--st-display); font-size: 1rem; }
  .js-dim { margin: 0 0 10px; color: var(--st-text-2); line-height: 1.5; }
  .js-filter { width: 100%; margin-bottom: 6px; }
  .js-list { list-style: none; margin: 0; padding: 0; max-height: 50vh; overflow: auto; border: 1px solid var(--st-hair); border-radius: 6px; }
  .js-list li { border-bottom: 1px solid var(--st-hair); }
  .js-list li:last-child { border-bottom: 0; }
  .js-list li.taken { opacity: 0.6; }
  .js-list label { display: flex; align-items: center; gap: 8px; padding: 6px 10px; cursor: pointer; }
  .js-members { flex: 1; min-width: 0; color: var(--st-text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .js-kind { flex: none; font-size: 0.68rem; padding: 0 6px; border: 1px solid var(--st-hair-strong); border-radius: 3px; color: var(--st-text-2); }
  .js-actions { display: flex; gap: 8px; margin-top: 10px; flex-wrap: wrap; }
  .js-btn { font: inherit; padding: 5px 12px; border: 1px solid var(--st-hair-strong); border-radius: 4px; background: var(--st-surface-2); color: var(--st-text); cursor: pointer; margin-bottom: 8px; }
  .js-btn.primary { background: var(--st-accent, var(--st-surface-3)); color: var(--st-on-accent, var(--st-text)); border-color: var(--st-accent); font-weight: 600; }
  .js-btn:disabled { opacity: 0.5; cursor: default; }
  .js-group { margin: 14px 0 6px; font-size: 0.72rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: var(--st-text-3); }
  .js-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr)); gap: 10px; }
  .js-card { display: flex; flex-direction: column; align-items: center; gap: 6px; font: inherit; padding: 12px 8px; border: 1px solid var(--st-hair-strong); border-radius: 6px; background: var(--st-surface-2); color: var(--st-text); cursor: pointer; text-align: center; }
  .js-card:hover { border-color: var(--st-accent); }
  .js-mine { position: relative; display: flex; }
  .js-mine .js-card { flex: 1; min-height: 4.5rem; justify-content: center; }
  .js-forget { position: absolute; top: 2px; right: 4px; border: 0; background: none; color: var(--st-text-3); cursor: pointer; font-size: 1rem; line-height: 1; }
  .js-forget:hover { color: var(--st-danger); }
  input { font: inherit; padding: 3px 6px; border: 1px solid var(--st-hair-strong); border-radius: 3px; background: var(--st-surface); color: var(--st-text); }
  button:focus-visible, input:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
  @media (max-width: 900px) { .js { grid-template-columns: 1fr; } }
</style>
