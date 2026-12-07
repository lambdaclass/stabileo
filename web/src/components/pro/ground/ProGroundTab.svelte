<script lang="ts">
  /**
   * The ground studies of the project in the side panel: what they are, the ones there are with
   * what each last answered, and the ways to start one. A study is worked on in the workspace
   * that takes the whole window.
   */
  import { t, tp } from '../../../lib/i18n';
  import { modelStore } from '../../../lib/store';
  import { groundProgressShare, groundStudies } from '../../../lib/store/ground-studies.svelte';
  import { groundView } from '../../../lib/store/ground-view.svelte';
  import { GROUND_STUDY_KINDS, type GroundStudyKind } from '../../../lib/ground/study';
  import { groundBadge } from '../../../lib/ground/badge';
  import GroundKindFigure from './GroundKindFigure.svelte';
  import GroundWorkspace from './GroundWorkspace.svelte';

  const studies = $derived.by(() => { void modelStore.model.groundStudies; return groundStudies.list(); });
  const footings = $derived.by(() => { void modelStore.modelVersion; return [...modelStore.model.footings.values()].filter((f) => !studies.some((s) => s.kind === 'footing' && s.footingId === f.id)); });

  function add(kind: GroundStudyKind) {
    const id = groundStudies.add(kind, tp('ground.study.default', { kind: t(`ground.kind.${kind}`), n: studies.filter((s) => s.kind === kind).length + 1 }), t('ground.layer.first'));
    groundView.show(id);
  }
  function addFooting(footingId: number) {
    const id = groundStudies.addForFooting(footingId, t('ground.layer.first'));
    if (id !== null) groundView.show(id);
  }
</script>

<div class="gp" data-testid="ground-panel">
  <p class="gp-intro">{t('ground.intro')}</p>

  {#if studies.length}
    <ul class="gp-list" data-testid="ground-panel-list">
      {#each studies as s (s.id)}
        {@const run = groundStudies.runOf(s.id)}
        {@const b = groundBadge(run)}
        <li>
          <button type="button" class="gp-item" onclick={() => groundView.show(s.id)} data-testid="ground-panel-study">
            <GroundKindFigure kind={s.kind} size={40} />
            <span class="gp-name">{s.name}<small>{t(`ground.kind.${s.kind}`)}</small></span>
            {#if b.text}<span class="gp-badge" data-state={b.state}>{b.text}</span>{/if}
          </button>
          {#if run?.status === 'running' && run.progress}
            <progress max="1" value={groundProgressShare(run.progress)} aria-label={t('ground.analyzing')}></progress>
          {/if}
        </li>
      {/each}
    </ul>
    <button type="button" class="gp-btn primary" onclick={() => groundView.show()} data-testid="ground-open">{t('ground.open')}</button>
  {/if}

  <h4>{t('ground.new')}</h4>
  <div class="gp-kinds">
    {#each GROUND_STUDY_KINDS as kind (kind)}
      <button type="button" class="gp-kind" onclick={() => add(kind)} title={t(`ground.kind.${kind}.desc`)} data-testid="ground-panel-new-{kind}">
        <GroundKindFigure {kind} size={64} />
        <span>{t(`ground.kind.${kind}`)}</span>
      </button>
    {/each}
  </div>
  {#if footings.length}
    <label class="gp-from">{t('ground.fromFooting')}
      <select onchange={(e) => { const v = Number(e.currentTarget.value); e.currentTarget.value = ''; if (v) addFooting(v); }} data-testid="ground-panel-from-footing">
        <option value="">{t('ground.fromFooting.pick')}</option>
        {#each footings as f (f.id)}<option value={f.id}>{f.name} · {f.B} × {f.L} m</option>{/each}
      </select>
    </label>
  {/if}
</div>

{#if groundView.open}
  <GroundWorkspace onclose={() => groundView.close()} />
{/if}

<style>
  .gp { display: flex; flex-direction: column; gap: 8px; padding: 8px 10px; }
  .gp-intro { margin: 0; font-size: 0.76rem; line-height: 1.45; color: var(--st-text-2); }
  h4 { margin: 6px 0 0; font-size: 0.7rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: var(--st-text-3); }
  .gp-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 3px; }
  .gp-item { width: 100%; display: flex; align-items: center; gap: 8px; text-align: left; font: inherit; padding: 5px 8px; border: 1px solid var(--st-hair); border-radius: 4px; background: var(--st-surface-2); color: var(--st-text); cursor: pointer; }
  .gp-item:hover, .gp-kind:hover { border-color: var(--st-accent); }
  .gp-name { flex: 1; min-width: 0; display: flex; flex-direction: column; font-size: 0.76rem; }
  .gp-name small { color: var(--st-text-3); font-size: 0.68rem; }
  .gp-badge { font-family: var(--st-mono); font-size: 0.7rem; font-variant-numeric: tabular-nums; color: var(--st-text-2); }
  .gp-badge[data-state='ok'] { color: var(--st-ok); }
  .gp-badge[data-state='bad'] { color: var(--st-danger); }
  progress { width: 100%; height: 4px; appearance: none; border: none; border-radius: 2px; background: var(--st-surface-3); overflow: hidden; }
  progress::-webkit-progress-bar { background: var(--st-surface-3); }
  progress::-webkit-progress-value { background: var(--st-accent); }
  progress::-moz-progress-bar { background: var(--st-accent); }
  .gp-kinds { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .gp-kind { display: flex; flex-direction: column; align-items: center; gap: 4px; font: inherit; font-size: 0.72rem; padding: 8px 4px; border: 1px solid var(--st-hair); border-radius: 4px; background: var(--st-surface-2); color: var(--st-text); cursor: pointer; text-align: center; }
  .gp-from { display: grid; gap: 3px; font-size: 0.72rem; color: var(--st-text-2); }
  select { font: inherit; padding: 2px 4px; border: 1px solid var(--st-hair-strong); border-radius: 3px; background: var(--st-surface); color: var(--st-text); }
  .gp-btn { font: inherit; font-size: 0.74rem; border: 1px solid var(--st-hair); background: var(--st-surface-2); color: var(--st-text); border-radius: 4px; padding: 5px 10px; cursor: pointer; }
  .gp-btn.primary { background: var(--st-accent, var(--st-surface-3)); color: var(--st-on-accent, var(--st-text)); border-color: var(--st-accent); font-weight: 600; }
  button:focus-visible, select:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
</style>
