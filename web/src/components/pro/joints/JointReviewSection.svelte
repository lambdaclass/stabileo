<script lang="ts">
  import InfoTip from '../../InfoTip.svelte';
  import { modelStore, uiStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import { frameSelection } from '../../../lib/pro/design-navigation';
  import type { JointFinding, JointKind } from '../../../lib/model/joints/find';
  import {
    jointReview, pendingJoints, recommendedJoints, refreshJoints, runJointReview, fixJointsNow,
    dismissJoint, restoreJoint, toggleTicked,
  } from '../../../lib/store/joint-review.svelte';
  import { jointFixText, jointReason, jointText } from './joint-text';

  const KINDS: JointKind[] = ['stairOnSlab', 'barToWall', 'freeEnd', 'barsCross', 'nodeOnBar'];

  // The list follows the model while it is open: what an edit fixed or opened is read again, without a sweep.
  let timer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const version = modelStore.modelVersion;
    if (!jointReview.ran || version === jointReview.version) return;
    clearTimeout(timer);
    timer = setTimeout(refreshJoints, 250);
    return () => clearTimeout(timer);
  });

  const pending = $derived(pendingJoints());
  const recommended = $derived(recommendedJoints());
  const dismissed = $derived(jointReview.findings.filter((f) => jointReview.dismissed.includes(f.key)));
  const byKind = $derived(KINDS.map((k) => ({ kind: k, list: pending.filter((f) => f.kind === k) })).filter((g) => g.list.length));
  const ticked = $derived(jointReview.ticked.filter((k) => pending.some((f) => f.key === k && !f.blocked)));
  const allTicked = $derived(pending.filter((f) => !f.blocked).length > 0 && ticked.length === pending.filter((f) => !f.blocked).length);
  const findingOf = (key: string) => jointReview.findings.find((f) => f.key === key);

  function select(f: JointFinding) {
    uiStore.setSelection(new Set(f.nodes), new Set(f.elements), false, new Set(f.shells));
    frameSelection();
  }

  function tickAll() {
    jointReview.ticked = allTicked ? [] : pending.filter((f) => !f.blocked).map((f) => f.key);
  }
</script>

<section class="jr" data-testid="joint-review">
  <div class="jr-head">
    <h4>{t('joints.title')}<InfoTip text={t('joints.intro')} /></h4>
    <span class="jr-actions">
      {#if jointReview.ran}
        <label class="jr-marks"><input type="checkbox" bind:checked={jointReview.marks} data-testid="joint-marks" /> {t('joints.marks')}</label>
      {/if}
      <button class="pk-btn" disabled={jointReview.sweep !== null} onclick={() => runJointReview({ sweep: true })} data-testid="joint-run">
        {jointReview.ran ? t('joints.runAgain') : t('joints.run')}
      </button>
    </span>
  </div>

  {#if jointReview.sweep !== null}
    <div class="jr-sweep" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(jointReview.sweep * 100)} data-testid="joint-sweep">
      <span>{t('joints.sweeping')}</span>
      <span class="jr-bar"><span style:width="{Math.round(jointReview.sweep * 100)}%"></span></span>
    </div>
  {:else if jointReview.ran && !pending.length && !dismissed.length}
    <p class="jr-clean" data-testid="joint-clean">{t('joints.none')}</p>
  {:else if jointReview.ran}
    <p class="jr-summary" data-testid="joint-summary">{tp('joints.summary', { n: pending.length, r: recommended.length })}</p>
    <div class="jr-bulk">
      <label><input type="checkbox" checked={allTicked} onchange={tickAll} data-testid="joint-tick-all" /> {t('joints.tickAll')}</label>
      <button class="pk-btn" disabled={!ticked.length} onclick={() => fixJointsNow(ticked)} data-testid="joint-fix-ticked">{tp('joints.fixTicked', { n: ticked.length })}</button>
      <button class="pk-btn pk-btn-primary" disabled={!recommended.length} onclick={() => fixJointsNow(recommended.map((f) => f.key))} data-testid="joint-fix-recommended">{tp('joints.fixRecommended', { n: recommended.length })}</button>
    </div>
    {#each byKind as g (g.kind)}
      <h5 class="jr-kind">{t(`joints.group.${g.kind}`)}</h5>
      <ul class="jr-list">
        {#each g.list as f (f.key)}
          <li class="jr-row" class:hover={jointReview.hovered === f.key}
            onmouseenter={() => (jointReview.hovered = f.key)} onmouseleave={() => (jointReview.hovered = null)} data-testid="joint-row" data-kind={f.kind}>
            <input type="checkbox" checked={jointReview.ticked.includes(f.key)} disabled={!!f.blocked} onchange={() => toggleTicked(f.key)} aria-label={jointText(f)} />
            <button class="jr-text" onclick={() => select(f)} title={jointFixText(f)}>
              <span>{jointText(f)}</span>
              <small>{f.blocked ? jointReason(f.blocked, f) : jointFixText(f)}</small>
            </button>
            <span class="jr-tag" class:block={f.blocking} class:rec={f.recommended && !f.blocking}>
              {f.blocking ? t('joints.blocking') : f.recommended ? t('joints.recommended') : t('joints.optional')}
            </span>
            {#if f.kind === 'stairOnSlab'}
              <select class="jr-stair" value={jointReview.stairs[f.key] ?? 'join'} onchange={(e) => (jointReview.stairs = { ...jointReview.stairs, [f.key]: e.currentTarget.value as 'join' | 'asLoads' })} data-testid="joint-stair-choice">
                <option value="join">{t('joints.stairJoin')}</option>
                <option value="asLoads">{t('joints.stairLoads')}</option>
              </select>
            {/if}
            <span class="jr-row-actions">
              <button class="pk-btn" disabled={!!f.blocked} onclick={() => fixJointsNow([f.key])} data-testid="joint-fix">{t('joints.fix')}</button>
              <button class="pk-btn" onclick={() => dismissJoint(f.key)} data-testid="joint-dismiss">{t('joints.dismiss')}</button>
            </span>
          </li>
        {/each}
      </ul>
    {/each}
  {/if}

  {#if jointReview.report && jointReview.sweep === null}
    <div class="jr-report" role="status" data-testid="joint-report">
      {#if jointReview.report.fixed.length}<p class="ok">{tp('joints.done', { n: jointReview.report.fixed.length })}</p>{/if}
      {#if jointReview.report.failed.length}
        <p class="warn">{tp('joints.failedSome', { n: jointReview.report.failed.length })}</p>
        <ul>{#each jointReview.report.failed as x (x.key)}<li>{findingOf(x.key) ? jointText(findingOf(x.key)!) : x.key} — {jointReason(x.reason, findingOf(x.key))}</li>{/each}</ul>
      {/if}
    </div>
  {/if}

  {#if dismissed.length}
    <details class="jr-dismissed">
      <summary data-testid="joint-dismissed">{tp('joints.dismissedTitle', { n: dismissed.length })}</summary>
      <ul class="jr-list">
        {#each dismissed as f (f.key)}
          <li class="jr-row muted">
            <button class="jr-text" onclick={() => select(f)}><span>{jointText(f)}</span></button>
            <button class="pk-btn" onclick={() => restoreJoint(f.key)} data-testid="joint-restore">{t('joints.restore')}</button>
          </li>
        {/each}
      </ul>
    </details>
  {/if}
</section>

<style>
  .jr { display: flex; flex-direction: column; gap: 6px; margin: 0 0 0.75rem; padding: 0.6rem 0.75rem; background: var(--st-surface-2); border: 1px solid var(--st-hair); border-radius: var(--st-radius-lg); }
  .jr-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
  .jr-head h4 { margin: 0; font-size: 0.78rem; color: var(--st-text); }
  .jr-actions { display: inline-flex; align-items: center; gap: 8px; }
  .jr-marks { display: inline-flex; align-items: center; gap: 4px; font-size: 0.74rem; color: var(--st-text-2); }
  .jr-intro, .jr-clean, .jr-summary { margin: 0; font-size: 0.74rem; line-height: 1.45; color: var(--st-text-2); }
  .jr-clean { color: var(--st-ok); }
  .jr-sweep { display: flex; flex-direction: column; gap: 4px; font-size: 0.74rem; color: var(--st-text-2); }
  .jr-bar { display: block; height: 4px; border-radius: 2px; background: var(--st-surface-3); overflow: hidden; }
  .jr-bar span { display: block; height: 100%; background: var(--st-accent); transition: width 60ms linear; }
  .jr-bulk { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 0.74rem; color: var(--st-text-2); }
  .jr-bulk label { display: inline-flex; align-items: center; gap: 4px; margin-right: auto; }
  .jr-kind { margin: 0.4rem 0 0; font-size: 0.74rem; font-weight: 600; letter-spacing: 0.05em; text-transform: uppercase; color: var(--st-text-3); }
  .jr-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
  .jr-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 4px 6px; border: 1px solid var(--st-hair); border-radius: 4px; background: var(--st-surface); font-size: 0.74rem; }
  .jr-row.hover { border-color: var(--st-accent); }
  .jr-row.muted { opacity: 0.7; }
  .jr-text { flex: 1; min-width: 10rem; display: flex; flex-direction: column; gap: 1px; text-align: left; border: none; background: transparent; color: var(--st-text); padding: 0; cursor: pointer; font: inherit; }
  .jr-text small { color: var(--st-text-3); font-size: 0.74rem; }
  .jr-tag { flex: none; font-size: 0.74rem; font-weight: 600; padding: 1px 6px; border-radius: 8px; color: var(--st-text-3); background: color-mix(in srgb, var(--st-text) 6%, transparent); }
  .jr-tag.rec { color: var(--st-value); background: color-mix(in srgb, var(--st-value) 14%, transparent); }
  .jr-tag.block { color: var(--st-danger); background: color-mix(in srgb, var(--st-danger) 14%, transparent); }
  .jr-stair { font-size: 0.74rem; }
  .jr-row-actions { display: inline-flex; gap: 4px; margin-left: auto; }
  .jr-report p { margin: 0; font-size: 0.74rem; }
  .jr-report .ok { color: var(--st-ok); }
  .jr-report .warn { color: var(--st-warn); }
  .jr-report ul { margin: 2px 0 0; padding-left: 1rem; font-size: 0.74rem; color: var(--st-text-2); }
  .jr-dismissed summary { font-size: 0.74rem; color: var(--st-text-3); cursor: pointer; }
</style>
