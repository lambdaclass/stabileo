<script lang="ts">
  /**
   * The joint studies of the project in the side panel: the ones there are with what each last
   * answered, the node selected in the model taken in one click, and the ways to start one from
   * the model or from scratch. A study is worked on in the workspace over the whole window.
   */
  import { t, tp } from '../../../lib/i18n';
  import { modelStore, resultsStore, uiStore } from '../../../lib/store';
  import { jointStudies, modelJoints } from '../../../lib/store/joint-studies.svelte';
  import { jointView } from '../../../lib/store/joint-view.svelte';
  import { jointBadge, jointRunShare } from '../../../lib/joint-study/run';
  import { JOINT_TEMPLATES, type JointTemplate } from '../../../lib/joint-study/scratch';
  import JointTemplateFigure from './JointTemplateFigure.svelte';
  import JointWorkspace from './JointWorkspace.svelte';

  const studies = $derived.by(() => { void modelStore.model.jointStudies; return jointStudies.list(); });
  const solved = $derived(!!resultsStore.results3D);
  const joints = $derived.by(() => { void modelStore.modelVersion; void resultsStore.results3D; return solved ? modelJoints() : []; });
  const selected = $derived(uiStore.selectedNodes.size === 1 ? joints.find((j) => j.nodeId === [...uiStore.selectedNodes][0]) ?? null : null);
  const QUICK: JointTemplate[] = ['beamColumn', 'beamColumnWeb', 'base', 'brace'];

  function takeSelected() {
    if (!selected) return;
    const id = jointStudies.ofNode(selected.nodeId)?.id ?? jointStudies.addFromModel([selected], (node) => tp('jointStudy.fromNode', { node }))[0];
    if (id !== undefined) jointView.show(id);
  }
  function scratch(template: JointTemplate) {
    const id = jointStudies.addScratch(template, t(`jointStudy.template.${template}`), {
      column: t('jointStudy.role.column'), beam: t('jointStudy.role.beam'), brace: t('jointStudy.role.brace'), rafter: t('jointStudy.name.rafter'), girder: t('jointStudy.name.girder'),
    }, tp('jointStudy.forces.default', { n: 1 }));
    jointView.show(id);
  }
</script>

<div class="jp" data-testid="joint-panel">
  <p class="jp-intro">{t('jointStudy.intro')}</p>

  {#if studies.length}
    <ul class="jp-list" data-testid="joint-panel-list">
      {#each studies as s (s.id)}
        {@const run = jointStudies.runOf(s.id)}
        {@const b = jointBadge(run)}
        <li>
          <button type="button" class="jp-item" onclick={() => jointView.show(s.id)} data-testid="joint-panel-study">
            <span class="jp-name">{s.name}<small>{s.source ? tp('jointStudy.panel.node', { node: s.source.nodeId }) : t('jointStudy.panel.scratch')} · {tp('jointStudy.start.members', { n: s.members.length })}</small></span>
            {#if b.text}<span class="jp-badge" data-state={b.state}>{b.text}</span>{/if}
          </button>
          {#if run?.status === 'running'}<progress max="1" value={jointRunShare(run)} aria-label={t('jointStudy.analyzing')}></progress>{/if}
        </li>
      {/each}
    </ul>
    <button type="button" class="jp-btn primary" onclick={() => jointView.show()} data-testid="joint-open">{t('jointStudy.open')}</button>
  {/if}

  <h4>{t('jointStudy.start.model')}</h4>
  {#if !solved}
    <p class="jp-note">{t('jointStudy.start.solveFirst')}</p>
  {:else}
    {#if selected}
      <button type="button" class="jp-btn" onclick={takeSelected} data-testid="joint-panel-selected">{tp('jointStudy.start.selected', { node: selected.nodeId })}</button>
    {:else}
      <p class="jp-note">{t('jointStudy.panel.selectHint')}</p>
    {/if}
    <button type="button" class="jp-btn" onclick={() => jointView.start()} disabled={joints.length === 0} data-testid="joint-panel-pick">{tp('jointStudy.panel.pick', { n: joints.length })}</button>
  {/if}

  <h4>{t('jointStudy.start.scratch')}</h4>
  <div class="jp-kinds">
    {#each QUICK as template (template)}
      <button type="button" class="jp-kind" onclick={() => scratch(template)} data-testid="joint-panel-new-{template}">
        <JointTemplateFigure {template} size={64} />
        <span>{t(`jointStudy.template.${template}`)}</span>
      </button>
    {/each}
  </div>
  <button type="button" class="jp-link" onclick={() => jointView.start()} data-testid="joint-panel-more">{tp('jointStudy.panel.more', { n: JOINT_TEMPLATES.length })}</button>
</div>

{#if jointView.open}
  <JointWorkspace onclose={() => jointView.close()} />
{/if}

<style>
  .jp { display: flex; flex-direction: column; gap: 8px; padding: 8px 10px; }
  .jp-intro { margin: 0; font-size: 0.76rem; line-height: 1.45; color: var(--st-text-2); }
  .jp-note { margin: 0; font-size: 0.7rem; line-height: 1.45; color: var(--st-text-3); }
  h4 { margin: 6px 0 0; font-size: 0.7rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: var(--st-text-3); }
  .jp-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 3px; }
  .jp-item { width: 100%; display: flex; align-items: center; gap: 8px; text-align: left; font: inherit; padding: 5px 8px; border: 1px solid var(--st-hair); border-radius: 4px; background: var(--st-surface-2); color: var(--st-text); cursor: pointer; }
  .jp-item:hover, .jp-kind:hover { border-color: var(--st-accent); }
  .jp-name { flex: 1; min-width: 0; display: flex; flex-direction: column; font-size: 0.76rem; }
  .jp-name small { color: var(--st-text-3); font-size: 0.68rem; }
  .jp-badge { font-family: var(--st-mono); font-size: 0.7rem; font-variant-numeric: tabular-nums; color: var(--st-text-2); }
  .jp-badge[data-state='ok'] { color: var(--st-ok); }
  .jp-badge[data-state='bad'] { color: var(--st-danger); }
  progress { width: 100%; height: 4px; appearance: none; border: none; border-radius: 2px; background: var(--st-surface-3); overflow: hidden; }
  progress::-webkit-progress-bar { background: var(--st-surface-3); }
  progress::-webkit-progress-value { background: var(--st-accent); }
  progress::-moz-progress-bar { background: var(--st-accent); }
  .jp-kinds { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
  .jp-kind { display: flex; flex-direction: column; align-items: center; gap: 4px; font: inherit; font-size: 0.72rem; padding: 8px 4px; border: 1px solid var(--st-hair); border-radius: 4px; background: var(--st-surface-2); color: var(--st-text); cursor: pointer; text-align: center; }
  .jp-btn { font: inherit; font-size: 0.74rem; border: 1px solid var(--st-hair); background: var(--st-surface-2); color: var(--st-text); border-radius: 4px; padding: 5px 10px; cursor: pointer; text-align: left; }
  .jp-btn.primary { background: var(--st-accent, var(--st-surface-3)); color: var(--st-on-accent, var(--st-text)); border-color: var(--st-accent); font-weight: 600; text-align: center; }
  .jp-btn:disabled { opacity: 0.5; cursor: default; }
  .jp-link { align-self: flex-start; font: inherit; font-size: 0.72rem; padding: 0; border: 0; background: none; color: var(--st-text-2); text-decoration: underline; cursor: pointer; }
  button:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
</style>
