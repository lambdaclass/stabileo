<script lang="ts">
  /**
   * The joint sized by the program: what it is sized for and from, the rounds as they run, and
   * what it would change, connection by connection with the check that asked, to apply or leave.
   */
  import { t, tp } from '../../../lib/i18n';
  import type { JointStudy } from '../../../lib/joint-study/study';
  import type { Connection } from '../../../lib/joint-study/connections';
  import type { JointPreferences } from '../../../lib/joint-study/design/preferences';
  import type { Lever } from '../../../lib/joint-study/design/levers';
  import { netChanges, sizeOf, type Size } from '../../../lib/joint-study/design/describe';
  import type { SizingRun } from '../../../lib/store/joint-sizing.svelte';
  import StudyProgress from '../fe-studies/StudyProgress.svelte';
  import JointPreferencesForm from './JointPreferencesForm.svelte';

  let { study, run, prefs, onprefs, onsize, onstop, onapply, ondiscard, label, memberName }: {
    study: JointStudy;
    run: SizingRun | null;
    prefs: JointPreferences;
    onprefs: (next: JointPreferences) => void;
    onsize: () => void;
    onstop: () => void;
    onapply: () => void;
    ondiscard: () => void;
    label: (part: string) => string;
    memberName: (id: number) => string | undefined;
  } = $props();

  const running = $derived(run?.status === 'running');
  const outcome = $derived(run?.outcome ?? null);
  const changes = $derived(run && outcome ? netChanges(run.before, outcome) : []);
  const fmt = (v: number, d = 2) => v.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
  const range = (s: readonly number[], name: (v: number) => string) => (s.length > 1 ? `${name(s[0]!)}–${name(s[s.length - 1]!)}` : name(s[0]!));
  const summary = $derived([t(`jointDesign.objective.${prefs.objective}`), `${fmt(prefs.floor)} ≤ η ≤ ${fmt(prefs.target)}`, `${range(prefs.diameters, (d) => `M${d}`)} ${prefs.grade}`, `${range(prefs.thicknesses, (v) => `${v}`)} mm`].join(' · '));
  const connectionName = (c: Connection) => `${t(`jointStudy.kind.${c.kind}`)} · ${memberName(c.member) ?? `#${c.member}`}`;
  const sizeText = (s: Size) => {
    switch (s.kind) {
      case 'plate': return `${s.t} mm`;
      case 'bolts': return `${s.rows} × M${s.d} ${s.grade}`;
      case 'weld': return `${s.leg} mm`;
      case 'anchors': return `${s.n} × M${s.d}`;
      case 'angle': return s.name;
      case 'stiffeners': return t(s.on ? 'jointDesign.with' : 'jointDesign.without');
    }
  };
  const lowSize = (connectionId: number, lever: Lever) => {
    const c = outcome?.study.connections.find((x) => x.id === connectionId);
    const size = c ? sizeOf(c, lever) : null;
    return c ? `${connectionName(c)} · ${t(`jointDesign.lever.${lever.path}`)}${lever.index !== undefined ? ` ${lever.index + 1}` : ''}${size ? ` ${sizeText(size)}` : ''}` : '';
  };
  const stale = $derived(!!run && JSON.stringify([run.before.members, run.before.connections, run.before.cases]) !== JSON.stringify([study.members, study.connections, study.cases]));
  const steps = $derived(run ? [...run.rounds.map((r, k) => ({ label: tp('jointDesign.round', { n: k + 1 }), state: 'done' as const, note: r.within ? t('jointDesign.round.within') : `η ${fmt(Math.min(r.utilization, 9.99))}` })), ...(running ? [{ label: tp('jointDesign.round', { n: run.rounds.length + 1 }), state: 'now' as const }] : [])] : []);
</script>

<section class="js" data-testid="joint-sizing">
  <p class="js-intro">{t('jointDesign.intro')}</p>
  <details class="js-prefs" open={!run}>
    <summary>{t('jointDesign.criteria')} <small data-testid="joint-sizing-summary">{summary}</small></summary>
    <JointPreferencesForm {prefs} onchange={onprefs} disabled={running} />
  </details>

  {#if running && run}
    <StudyProgress title={t('jointDesign.running')} share={null} since={run.startedAt} {steps} onstop={onstop} />
  {:else}
    <button type="button" class="js-go" onclick={onsize} data-testid="joint-sizing-run">{run ? t('jointDesign.again') : t('jointDesign.run')}</button>
  {/if}

  {#if run && !running}
    {#if run.status === 'failed'}
      <p class="js-msg" data-tone="error" data-testid="joint-sizing-verdict">{tp('jointDesign.failed', { message: run.message ?? '' })}</p>
    {:else if outcome}
      <p class="js-msg" data-tone={outcome.verdict === 'ok' ? 'ok' : outcome.verdict === 'stopped' ? 'info' : 'warn'} data-verdict={outcome.verdict} data-testid="joint-sizing-verdict">
        {tp(`jointDesign.verdict.${outcome.verdict}`, { target: fmt(prefs.target), rounds: outcome.rounds.length, seconds: fmt(run.seconds, 0) })}
        {#if outcome.verdict === 'ok' && outcome.utilization !== undefined}<span data-testid="joint-sizing-reached">{tp('jointDesign.reached', { utilization: fmt(outcome.utilization) })}</span>{/if}
      </p>
      {#if outcome.unmet?.length}
        <div class="js-msg" data-tone="warn" data-testid="joint-sizing-unmet">
          <p class="js-unmet-head">{t('jointDesign.unmet')}</p>
          <ul>
            {#each outcome.unmet as u (`${u.lever.connection}|${u.lever.path}|${u.lever.index ?? ''}|${u.rule}`)}
              <li data-rule={u.rule}>{lowSize(u.lever.connection, u.lever)} · <span class="js-why">{t(`jointDesign.unmet.${u.rule}`)}</span></li>
            {/each}
          </ul>
        </div>
      {/if}
      {#if outcome.low?.length}
        <div class="js-low" data-testid="joint-sizing-low">
          <p class="js-dim">{tp('jointDesign.low', { floor: fmt(prefs.floor) })}</p>
          <ul>
            {#each outcome.low as l (`${l.lever.connection}|${l.lever.path}|${l.lever.index ?? ''}`)}
              <li data-why={l.why}>{lowSize(l.lever.connection, l.lever)} · <span class="js-why">{t(`jointDesign.low.${l.why}`)}</span></li>
            {/each}
          </ul>
        </div>
      {/if}
      {#if outcome.stuck.length}
        <ul class="js-stuck" data-testid="joint-sizing-stuck">
          {#each outcome.stuck as r (`${r.part}|${r.kind}`)}<li>{label(r.part)} · {t(`jointFe.check.${r.kind}`)}{Number.isFinite(r.ratio) ? ` · η ${fmt(r.ratio)}` : ''}</li>{/each}
        </ul>
      {/if}
      {#if changes.length}
        <table class="js-table" data-testid="joint-sizing-changes">
          <thead><tr><th>{t('jointDesign.col.connection')}</th><th>{t('jointDesign.col.what')}</th><th class="n">{t('jointDesign.col.before')}</th><th class="n">{t('jointDesign.col.after')}</th><th>{t('jointDesign.col.why')}</th></tr></thead>
          <tbody>
            {#each changes as c (`${c.connection.id}|${c.lever.path}|${c.lever.index ?? ''}`)}
              <tr data-testid="joint-sizing-change" data-path={c.lever.path}>
                <td>{connectionName(c.connection)}</td>
                <td>{t(`jointDesign.lever.${c.lever.path}`)}{c.lever.index !== undefined ? ` ${c.lever.index + 1}` : ''}</td>
                <td class="n">{sizeText(c.from)}</td>
                <td class="n" data-dir={c.why ? 'up' : 'down'}>{sizeText(c.to)}</td>
                <td class="js-why">{c.why ? `${t(`jointFe.check.${c.why.kind}`)}${Number.isFinite(c.why.ratio) ? ` η ${fmt(c.why.ratio)}` : ''}` : t('jointDesign.lighter')}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      {:else if outcome.verdict === 'ok'}
        <p class="js-dim" data-testid="joint-sizing-none">{t('jointDesign.none')}</p>
      {/if}
      {#if stale}<p class="js-msg" data-tone="warn">{t('jointDesign.stale')}</p>{/if}
      <div class="js-actions">
        <button type="button" class="js-go" onclick={onapply} disabled={!changes.length || stale || outcome.verdict === 'unbuildable'} data-testid="joint-sizing-apply">{t('jointDesign.apply')}</button>
        <button type="button" class="js-btn" onclick={ondiscard} data-testid="joint-sizing-discard">{t('jointDesign.discard')}</button>
      </div>
    {/if}
  {/if}
</section>

<style>
  .js { display: flex; flex-direction: column; gap: 10px; padding: 10px; font-size: 0.78rem; }
  .js-intro, .js-dim { color: var(--st-text-3); margin: 0; line-height: 1.4; }
  .js-prefs summary { cursor: pointer; font-weight: 600; color: var(--st-text); display: flex; flex-direction: column; gap: 2px; }
  .js-prefs summary small { font-weight: 400; color: var(--st-text-3); font-variant-numeric: tabular-nums; }
  .js-prefs[open] summary { margin-bottom: 8px; }
  .js-go { align-self: flex-start; font: inherit; font-weight: 600; padding: 4px 14px; border: 1px solid var(--st-accent-fill); border-radius: 4px; background: var(--st-accent-fill); color: var(--st-text-on-accent); cursor: pointer; }
  .js-go:disabled { opacity: 0.5; cursor: default; }
  .js-btn { font: inherit; padding: 4px 12px; border: 1px solid var(--st-hair-strong); border-radius: 4px; background: var(--st-surface-2); color: var(--st-text-2); cursor: pointer; }
  .js-msg { margin: 0; padding: 6px 8px; border-radius: 4px; border-left: 3px solid var(--st-hair-strong); background: var(--st-surface-2); line-height: 1.4; }
  .js-msg[data-tone='ok'] { border-left-color: var(--st-ok); }
  .js-msg[data-tone='warn'] { border-left-color: var(--st-warn); }
  .js-msg[data-tone='error'] { border-left-color: var(--st-danger); }
  .js-stuck { margin: 0; padding-left: 18px; color: var(--st-text-2); }
  .js-low ul, .js-msg ul { margin: 4px 0 0; padding-left: 18px; color: var(--st-text-2); }
  .js-unmet-head { margin: 0; }
  .js-table { width: 100%; border-collapse: collapse; font-size: 0.74rem; }
  .js-table th { text-align: left; font-weight: 600; color: var(--st-text-3); border-bottom: 1px solid var(--st-hair); padding: 3px 4px; }
  .js-table td { border-bottom: 1px solid var(--st-hair); padding: 3px 4px; vertical-align: top; }
  .js-table .n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .js-table td[data-dir='up'] { color: var(--st-text); font-weight: 600; }
  .js-why { color: var(--st-text-3); }
  .js-actions { display: flex; gap: 8px; }
</style>
