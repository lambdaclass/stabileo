<script lang="ts">
  /**
   * A joint modelled from scratch: its kind, its profiles and the forces the connected member
   * brings to it, case by case. It becomes the smallest frame that has that joint, in a project of
   * its own, solved, with its typology proposed and the joint set apart for the analysis.
   */
  import { t } from '../../../../lib/i18n';
  import { ALL_PROFILES } from '../../../../lib/data/steel-profiles';
  import { SCRATCH_KINDS, scratchDefaults, type ScratchForces, type ScratchKind, type ScratchSpec } from '../../../../lib/connection/fe/scratch';
  import { createScratchJoint } from '../../../../lib/store/joint-scratch';
  import { openDeskAt } from '../../../../lib/pro/design-navigation';

  let { onclose, oncreated }: { onclose: () => void; oncreated: (nodeId: number) => void } = $props();
  let spec = $state<ScratchSpec>(scratchDefaults('beamColumn'));
  let problem = $state<string | null>(null);
  let busy = $state(false);

  const FORCES = ['N', 'Vy', 'Vz', 'Mx', 'My', 'Mz'] as const;
  const needsSupport = $derived(spec.kind === 'beamColumn' || spec.kind === 'knee' || spec.kind === 'brace');
  const sloped = $derived(spec.kind === 'knee' || spec.kind === 'apex' || spec.kind === 'brace');
  const profiles = ALL_PROFILES.filter((p) => p.family !== 'CHS').map((p) => p.name);

  function setKind(kind: ScratchKind) { spec = { ...scratchDefaults(kind), fy: spec.fy, fu: spec.fu }; problem = null; }
  function addCase() { spec.cases = [...spec.cases, { name: `C${spec.cases.length + 1}`, forces: [0, 0, 0, 0, 0, 0] }]; }
  function removeCase(k: number) { spec.cases = spec.cases.filter((_, i) => i !== k); }
  function setForce(k: number, i: number, value: number) {
    const forces = [...spec.cases[k]!.forces] as ScratchForces;
    forces[i] = value;
    spec.cases[k] = { ...spec.cases[k]!, forces };
  }

  async function create() {
    busy = true;
    problem = null;
    try {
      const made = await createScratchJoint($state.snapshot(spec) as ScratchSpec, t(`jointFe.scratch.kind.${spec.kind}`));
      if ('problemKey' in made) { problem = made.problemKey; return; }
      openDeskAt('jointFe');
      oncreated(made.nodeId);
      if (made.noteKey) problem = made.noteKey; else onclose();
    } finally { busy = false; }
  }

  function atBody(node: HTMLElement) {
    document.body.appendChild(node);
    return { destroy: () => node.remove() };
  }
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape' && !busy) onclose(); }} />

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
<div class="js-overlay" use:atBody onclick={() => { if (!busy) onclose(); }}>
  <!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
  <div class="js" role="dialog" tabindex="-1" aria-modal="true" aria-label={t('jointFe.scratch.title')} data-testid="joint-scratch" onclick={(e) => e.stopPropagation()}>
    <h3>{t('jointFe.scratch.title')}</h3>
    <p class="js-n">{t('jointFe.scratch.intro')}</p>

    <div class="js-kinds" role="radiogroup" aria-label={t('jointFe.scratch.kind')}>
      {#each SCRATCH_KINDS as k (k)}
        <button type="button" role="radio" aria-checked={spec.kind === k} class:on={spec.kind === k} onclick={() => setKind(k)} data-testid="joint-scratch-kind-{k}">{t(`jointFe.scratch.kind.${k}`)}</button>
      {/each}
    </div>

    <div class="js-grid">
      <label>{t(`jointFe.scratch.member.${spec.kind}`)}
        <select bind:value={spec.member} data-testid="joint-scratch-member">{#each profiles as p (p)}<option value={p}>{p}</option>{/each}</select>
      </label>
      {#if needsSupport}
        <label>{t('jointFe.scratch.support')}
          <select bind:value={spec.support} data-testid="joint-scratch-support">{#each profiles as p (p)}<option value={p}>{p}</option>{/each}</select>
        </label>
      {/if}
      {#if sloped}
        <label>{t('jointFe.scratch.slope')}<input type="number" min="0" max="60" step="1" bind:value={spec.slope} /></label>
      {/if}
      {#if spec.kind === 'base'}
        <label class="js-check"><input type="checkbox" bind:checked={spec.fixed} /> {t('jointFe.scratch.fixed')}</label>
      {/if}
      <label>fy (MPa)<input type="number" min="100" step="5" bind:value={spec.fy} /></label>
      <label>fu (MPa)<input type="number" min="100" step="5" bind:value={spec.fu} /></label>
    </div>

    <table class="js-t" data-testid="joint-scratch-cases">
      <caption>{t('jointFe.scratch.forces')}</caption>
      <thead><tr><th>{t('jointFe.scratch.case')}</th>{#each FORCES as f (f)}<th class="num">{f}</th>{/each}<th></th></tr></thead>
      <tbody>
        {#each spec.cases as c, k (k)}
          <tr>
            <td><input class="js-name" bind:value={spec.cases[k]!.name} aria-label={t('jointFe.scratch.case')} /></td>
            {#each c.forces as v, i (i)}
              <td class="num"><input type="number" step="any" value={v} onchange={(e) => setForce(k, i, +e.currentTarget.value)} aria-label={`${c.name} ${FORCES[i]}`} data-testid="joint-scratch-force-{k}-{i}" /></td>
            {/each}
            <td><button type="button" class="js-x" onclick={() => removeCase(k)} disabled={spec.cases.length === 1} aria-label={t('jointFe.scratch.removeCase')}>×</button></td>
          </tr>
        {/each}
      </tbody>
    </table>
    <button type="button" class="js-link" onclick={addCase} data-testid="joint-scratch-add-case">+ {t('jointFe.scratch.addCase')}</button>
    <p class="js-n">{t('jointFe.scratch.signs')}</p>

    {#if problem}<p class="js-why" role="alert" data-testid="joint-scratch-problem">{t(problem)}</p>{/if}
    <div class="js-actions">
      <button type="button" class="js-btn" onclick={onclose} disabled={busy}>{t('jointFe.scratch.cancel')}</button>
      <button type="button" class="js-btn js-go" onclick={create} disabled={busy} data-testid="joint-scratch-create">{t(busy ? 'jointFe.scratch.creating' : 'jointFe.scratch.create')}</button>
    </div>
  </div>
</div>

<style>
  .js-overlay { position: fixed; inset: 0; z-index: 9999; background: rgba(0, 0, 0, 0.55); display: flex; align-items: center; justify-content: center; padding: 16px; }
  .js { width: min(720px, 100%); max-height: 100%; overflow: auto; background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius-lg); box-shadow: 0 18px 40px -12px rgba(0, 0, 0, 0.6); padding: 14px 16px; color: var(--st-text); font-size: 0.78rem; }
  h3 { margin: 0 0 4px; font-size: 0.9rem; }
  .js-n { margin: 4px 0; color: var(--st-text-2); }
  .js-why { margin: 6px 0; color: var(--st-warn); }
  .js-kinds { display: flex; flex-wrap: wrap; gap: 4px; margin: 8px 0; }
  .js-kinds button { font: inherit; padding: 3px 10px; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); background: var(--st-surface-2); color: var(--st-text-2); cursor: pointer; }
  .js-kinds button.on { border-color: var(--st-accent); color: var(--st-text); }
  .js-grid { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: flex-end; margin-bottom: 8px; }
  label { display: flex; flex-direction: column; gap: 2px; color: var(--st-text-2); font-size: 0.7rem; }
  label.js-check { flex-direction: row; align-items: center; }
  input, select { font: inherit; font-size: 0.76rem; padding: 2px 4px; background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: 3px; color: var(--st-text); }
  .js-grid input[type='number'] { width: 5.5rem; }
  input[type='checkbox'] { width: auto; }
  .js-t { border-collapse: collapse; width: 100%; font-variant-numeric: tabular-nums; }
  .js-t caption { text-align: left; color: var(--st-text-2); padding-bottom: 2px; }
  .js-t th, .js-t td { padding: 2px 3px; text-align: left; font-weight: 400; }
  .js-t .num { text-align: right; }
  .js-t .num input { width: 4.6rem; text-align: right; }
  .js-name { width: 5rem; }
  .js-x { border: 0; background: none; color: var(--st-text-2); cursor: pointer; font-size: 1rem; }
  .js-x:disabled { opacity: 0.3; cursor: default; }
  .js-link { font: inherit; padding: 0; margin: 4px 0; border: 0; background: none; color: var(--st-interactive); cursor: pointer; text-decoration: underline; }
  .js-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 10px; }
  .js-btn { font: inherit; padding: 4px 12px; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); background: var(--st-surface-3); color: var(--st-text); cursor: pointer; }
  .js-go { border-color: var(--st-accent); }
  .js-btn:disabled { opacity: 0.5; cursor: default; }
  button:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid var(--st-value); outline-offset: 1px; }
</style>
