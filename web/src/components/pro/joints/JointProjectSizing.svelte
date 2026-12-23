<script lang="ts">
  /**
   * Every joint of the project sized at once and brought to a few bolt diameters and plate
   * thicknesses: what each joint would become, the sizes the project keeps, and what keeping them
   * changed, to apply together or leave.
   */
  import { t, tp } from '../../../lib/i18n';
  import { jointStudies } from '../../../lib/store/joint-studies.svelte';
  import { jointSizing } from '../../../lib/store/joint-sizing.svelte';
  import { netChanges } from '../../../lib/joint-study/design/describe';
  import JointPreferencesForm from './JointPreferencesForm.svelte';
  import StudyProgress from '../fe-studies/StudyProgress.svelte';

  let { onclose }: { onclose: () => void } = $props();

  const studies = $derived(jointStudies.list());
  const run = $derived(jointSizing.project());
  const running = $derived(run?.status === 'running');
  const prefs = $derived(jointSizing.preferences());
  const fmt = (v: number, d = 2) => v.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
  const nameOf = (id: number) => studies.find((s) => s.id === id)?.name ?? `#${id}`;
  const rows = $derived(run ? run.ids.map((id) => {
    const outcome = run.outcomes.get(id) ?? null;
    const before = run.before.get(id) ?? null;
    return { id, outcome, changes: outcome && before ? netChanges(before, outcome).length : 0 };
  }) : []);
  const stale = $derived.by(() => { void studies; return run && !running ? jointSizing.staleInProject() : []; });
  const applicable = $derived(!!run && !running && [...run.outcomes.entries()].some(([id, o]) => o.verdict === 'ok' && !stale.includes(id)));
  const steps = $derived(run ? run.ids.map((id, k) => ({ label: nameOf(id), state: (run.at === id ? 'now' : k < run.done || run.outcomes.has(id) ? 'done' : 'next') as 'now' | 'done' | 'next' })) : []);

  function handleKeydown(e: KeyboardEvent) { if (e.key === 'Escape') { e.preventDefault(); close(); } }
  function close() { if (!running) onclose(); }
  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return { destroy() { node.remove(); } };
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
<div class="jps-overlay" use:portal onkeydown={handleKeydown} onclick={close} role="dialog" aria-modal="true" aria-labelledby="jps-title" tabindex="-1">
  <div class="jps-dialog" data-testid="joint-project-sizing" onclick={(e) => e.stopPropagation()}>
    <header>
      <h2 id="jps-title">{t('jointDesign.project.title')}</h2>
      <button class="close" onclick={close} disabled={running} aria-label={t('memo.ui.close')} data-testid="joint-project-sizing-close">&times;</button>
    </header>
    <div class="jps-body">
      <aside>
        <p class="muted">{tp('jointDesign.project.intro', { n: studies.length })}</p>
        <JointPreferencesForm {prefs} onchange={(p) => jointSizing.setPreferences(p)} disabled={running} />
      </aside>
      <main>
        {#if running && run}
          <StudyProgress title={tp('jointDesign.project.running', { done: run.done, total: run.ids.length })} share={run.ids.length ? run.done / run.ids.length : null} since={run.startedAt} {steps} onstop={() => jointSizing.stopProject()} />
        {:else if !run}
          <p class="muted">{t('jointDesign.project.ready')}</p>
          <button type="button" class="go" onclick={() => void jointSizing.sizeProject(studies.map((s) => s.id))} disabled={!studies.length} data-testid="joint-project-sizing-run">{tp('jointDesign.project.run', { n: studies.length })}</button>
        {/if}
        {#if run && !running}
          {#if run.status === 'failed'}<p class="msg" data-tone="error">{tp('jointDesign.failed', { message: run.message ?? '' })}</p>{/if}
          {#if run.sizes}
            <p class="msg" data-tone="ok" data-testid="joint-project-sizes">
              {tp('jointDesign.project.sizes', { bolts: run.sizes.bolts.map((d) => `M${d}`).join(', ') || '—', plates: run.sizes.plates.join(', ') || '—' })}
            </p>
          {/if}
          {#if run.kept.length}<p class="msg" data-tone="warn">{tp('jointDesign.project.kept', { n: run.kept.length })}</p>{/if}
          {#if run.typical.size}<p class="msg" data-tone="info" data-testid="joint-project-groups">{tp('jointDesign.project.groups', { joints: run.ids.length, groups: run.ids.length - run.typical.size })}</p>{/if}
          {#if run.apart.length}<p class="msg" data-tone="warn" data-testid="joint-project-apart">{tp('jointDesign.project.apart', { joints: run.apart.map(nameOf).join(', ') })}</p>{/if}
          {#if stale.length}<p class="msg" data-tone="warn" data-testid="joint-project-stale">{tp('jointDesign.project.stale', { joints: stale.map(nameOf).join(', ') })}</p>{/if}
          <table data-testid="joint-project-table">
            <thead><tr><th>{t('jointDesign.col.joint')}</th><th>{t('jointDesign.col.result')}</th><th class="n">η</th><th class="n">{t('jointDesign.col.changes')}</th></tr></thead>
            <tbody>
              {#each rows as r (r.id)}
                <tr data-testid="joint-project-row" data-verdict={r.outcome?.verdict ?? 'none'}>
                  <td>{nameOf(r.id)}{#if run.typical.has(r.id)}<small class="muted" data-testid="joint-project-typical"> · {tp('jointDesign.project.typical', { joint: nameOf(run.typical.get(r.id)!) })}</small>{/if}</td>
                  <td data-tone={r.outcome?.verdict === 'ok' && !r.outcome.unmet?.length ? 'ok' : 'warn'}>{r.outcome ? t(`jointDesign.short.${r.outcome.verdict}`) : '—'}{#if r.outcome?.unmet?.length}<small data-testid="joint-project-unmet"> · {tp('jointDesign.project.unmet', { n: r.outcome.unmet.length })}</small>{/if}</td>
                  <td class="n">{r.outcome?.utilization !== undefined ? fmt(r.outcome.utilization) : '—'}</td>
                  <td class="n">{r.changes}</td>
                </tr>
              {/each}
            </tbody>
          </table>
          <div class="actions">
            <button type="button" class="go" onclick={() => { void jointSizing.applyProject(); onclose(); }} disabled={!applicable} data-testid="joint-project-sizing-apply">{t('jointDesign.project.apply')}</button>
            <button type="button" class="btn" onclick={() => jointSizing.discardProject()} data-testid="joint-project-sizing-discard">{t('jointDesign.discard')}</button>
          </div>
          <p class="muted">{tp('jointDesign.project.note', { target: fmt(prefs.target) })}</p>
        {/if}
      </main>
    </div>
  </div>
</div>

<style>
  .jps-overlay { position: fixed; inset: 0; z-index: 9999; display: flex; align-items: center; justify-content: center; background: color-mix(in srgb, var(--st-surface) 75%, transparent); }
  .jps-dialog { background: var(--st-surface-2); color: var(--st-text); border: 1px solid var(--st-surface-3); border-radius: 10px; width: min(980px, 96vw); max-height: 92vh; display: flex; flex-direction: column; font-size: 0.8rem; }
  header { display: flex; align-items: center; gap: 0.75rem; padding: 0.6rem 1rem; border-bottom: 1px solid var(--st-surface-3); }
  header h2 { margin: 0; font-size: 1rem; }
  .close { margin-left: auto; background: none; border: none; color: var(--st-text-3); font-size: 1.4rem; cursor: pointer; }
  .close:disabled { opacity: 0.4; cursor: default; }
  .jps-body { display: grid; grid-template-columns: 20rem 1fr; min-height: 0; overflow: hidden; }
  aside { border-right: 1px solid var(--st-surface-3); padding: 0.75rem; overflow: auto; display: flex; flex-direction: column; gap: 0.6rem; }
  main { padding: 0.75rem 1rem; overflow: auto; display: flex; flex-direction: column; gap: 0.6rem; }
  .muted { color: var(--st-text-3); margin: 0; line-height: 1.4; }
  .go { align-self: flex-start; font: inherit; font-weight: 600; padding: 4px 14px; border: 1px solid var(--st-accent-fill); border-radius: 4px; background: var(--st-accent-fill); color: var(--st-text-on-accent); cursor: pointer; }
  .go:disabled { opacity: 0.5; cursor: default; }
  .btn { font: inherit; padding: 4px 12px; border: 1px solid var(--st-hair-strong); border-radius: 4px; background: var(--st-surface-2); color: var(--st-text-2); cursor: pointer; }
  .msg { margin: 0; padding: 6px 8px; border-radius: 4px; border-left: 3px solid var(--st-hair-strong); background: var(--st-surface); }
  .msg[data-tone='ok'] { border-left-color: var(--st-ok); }
  .msg[data-tone='warn'] { border-left-color: var(--st-warn); }
  .msg[data-tone='error'] { border-left-color: var(--st-danger); }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-weight: 600; color: var(--st-text-3); border-bottom: 1px solid var(--st-hair); padding: 3px 6px; }
  td { border-bottom: 1px solid var(--st-hair); padding: 3px 6px; }
  td[data-tone='ok'] { color: var(--st-ok); }
  td[data-tone='warn'] { color: var(--st-warn); }
  .n { text-align: right; font-variant-numeric: tabular-nums; }
  .actions { display: flex; gap: 8px; }
</style>
