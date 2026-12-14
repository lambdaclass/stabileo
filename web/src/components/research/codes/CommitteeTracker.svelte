<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { AUDITED_CODES, DOSSIERS, OPENSEES_ISSUE_LABEL, OPENSEES_ISSUE_URL, OPENSEES_REPORT, dossierUrl, errataUrl, type DossierId } from './data';
  import { HUB_STRINGS } from './hub-copy';
  import { AUDIT_STRINGS, auditLocale, fill } from './i18n';

  type TrackerStage = 'drafted' | 'submitted' | 'acknowledged' | 'fixed';
  type TrackerId = DossierId | 'opensees';

  const STAGES: readonly TrackerStage[] = ['drafted', 'submitted', 'acknowledged', 'fixed'];

  type TrackerRow = {
    id: TrackerId;
    stage: TrackerStage;
    href: string;
    issueHref?: string;
    issueLabel?: string;
    isBug?: true;
    lang?: 'es' | 'en';
    counts?: { contradictions: number; proofs: number };
  };

  function dossierCounts(id: DossierId) {
    const codes = AUDITED_CODES.filter((c) => c.dossier === id);
    return {
      contradictions: codes.reduce((n, c) => n + (c.codecheck?.contradictions ?? 0), 0),
      proofs: codes.reduce((n, c) => n + (c.codecheck?.autoProofs ?? 0) + (c.codecheck?.handProofs ?? 0), 0),
    };
  }

  const ROWS: readonly TrackerRow[] = [
    { id: 'inti', stage: 'drafted', href: dossierUrl('inti'), lang: DOSSIERS.inti.lang, counts: dossierCounts('inti') },
    { id: 'aci', stage: 'drafted', href: dossierUrl('aci'), lang: DOSSIERS.aci.lang, counts: dossierCounts('aci') },
    { id: 'aisc', stage: 'drafted', href: dossierUrl('aisc'), lang: DOSSIERS.aisc.lang, counts: dossierCounts('aisc') },
    { id: 'cen', stage: 'drafted', href: dossierUrl('cen'), lang: DOSSIERS.cen.lang, counts: dossierCounts('cen') },
    { id: 'opensees', stage: 'submitted', href: errataUrl(OPENSEES_REPORT), issueHref: OPENSEES_ISSUE_URL, issueLabel: OPENSEES_ISSUE_LABEL, isBug: true, lang: 'en' },
  ];

  const locale = $derived(auditLocale(publicI18n.locale));
  const tr = $derived(HUB_STRINGS[locale].tracker);
  const a = $derived(AUDIT_STRINGS[locale]);
  const stageIndex = (stage: TrackerStage) => STAGES.indexOf(stage);
</script>

<section class="ct-wrap" id="tracker" aria-labelledby="ct-heading" data-testid="ca-tracker">
  <h3 id="ct-heading">{tr.heading}</h3>
  <p class="ct-intro">{tr.intro}</p>

  <ol class="ct-legend" aria-label={tr.stageLabel}>
    {#each STAGES as st, i (st)}
      <li><span class="ct-step-n">{i + 1}</span><span>{tr.stages[st]}</span></li>
    {/each}
  </ol>

  <ul class="ct-grid">
    {#each ROWS as row (row.id)}
      {@const item = tr.items[row.id]}
      {@const idx = stageIndex(row.stage)}
      <li class="ct-card" id="tracker-{row.id}" data-tracker={row.id} data-tracker-stage={row.stage}>
        <div class="ct-top">
          <div class="ct-head">
            <h4 class="ct-body">{item.body}</h4>
            <p class="ct-codes">{item.codes}</p>
          </div>
          <span class="ct-pill">{tr.stages[row.stage]}</span>
        </div>

        <ol
          class="ct-bar"
          aria-label={fill(tr.stageOf, { i: idx + 1, n: STAGES.length, stage: tr.stages[row.stage] })}
        >
          {#each STAGES as st, i (st)}
            <li class:ct-done={i <= idx} class:ct-current={i === idx} title={tr.stages[st]}>
              <span class="sr-only">{tr.stages[st]}</span>
            </li>
          {/each}
        </ol>

        <p class="ct-note">{item.note}</p>

        <div class="ct-foot">
          {#if row.counts}
            <span class="ct-counts">{fill(tr.evidenceCounts, { c: row.counts.contradictions, p: row.counts.proofs })}</span>
          {/if}
          <a href={row.href} rel="noreferrer" target="_blank" data-kind="dossier">
            {`${row.isBug ? tr.openBug : tr.openDoc}${row.lang ? ` (${a.audit.dossierLang[row.lang]})` : ''} ↗`}
          </a>
          {#if row.issueHref && row.issueLabel}
            <a href={row.issueHref} rel="noreferrer" target="_blank" data-kind="upstream-issue">
              {row.issueLabel} ↗
            </a>
          {/if}
        </div>
      </li>
    {/each}
  </ul>
</section>

<style>
  .ct-wrap {
    margin: 1.5rem 0 1.25rem;
    scroll-margin-top: 5rem;
  }
  h3 {
    font-size: 1.05rem;
    margin: 0 0 0.4rem;
    color: var(--fg);
  }
  .ct-intro {
    max-width: 48rem;
    margin: 0 0 0.9rem;
    font-size: 0.95rem;
    line-height: 1.55;
    color: var(--fg-2);
  }
  .ct-legend {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem 1.1rem;
    list-style: none;
    margin: 0 0 0.9rem;
    padding: 0;
    font: 500 0.8rem/1.4 var(--lp-mono);
    color: var(--fg-2);
  }
  .ct-legend li {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }
  .ct-step-n {
    display: inline-grid;
    place-items: center;
    width: 1.35rem;
    height: 1.35rem;
    border-radius: 999px;
    border: 1px solid var(--card-hair);
    color: var(--fg);
    font-size: 0.75rem;
    font-weight: 600;
  }
  .ct-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr));
    gap: 0.85rem;
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .ct-card {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
    min-width: 0;
    padding: 0.95rem 1.05rem 0.65rem;
    border: 1px solid var(--card-hair);
    border-radius: 6px;
    background: var(--card);
    scroll-margin-top: 5rem;
  }
  .ct-top {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.35rem 0.6rem;
  }
  .ct-head {
    min-width: 0;
    flex: 1 1 12rem;
  }
  .ct-body {
    margin: 0;
    font-size: 0.98rem;
    line-height: 1.3;
    color: var(--fg);
  }
  .ct-codes {
    margin: 0.15rem 0 0;
    font: 500 0.78rem/1.35 var(--lp-mono);
    color: var(--fg-2);
    overflow-wrap: anywhere;
  }
  .ct-pill {
    flex: none;
    padding: 0.15rem 0.55rem;
    border: 1px solid var(--lp-accent);
    border-radius: 999px;
    font: 600 0.76rem/1.4 var(--lp-mono);
    color: var(--accent-text);
  }
  .ct-bar {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0.3rem;
    list-style: none;
    margin: 0.1rem 0;
    padding: 0;
  }
  .ct-bar li {
    height: 0.35rem;
    border-radius: 999px;
    background: var(--card-hair);
  }
  .ct-bar li.ct-done {
    background: var(--ok);
  }
  .ct-bar li.ct-current {
    background: var(--lp-accent);
  }
  .ct-note {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.48;
    color: var(--fg-2);
  }
  .ct-foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.2rem 0.75rem;
    margin-top: auto;
    padding-top: 0.35rem;
    border-top: 1px solid var(--card-hair);
  }
  .ct-counts {
    font: 500 0.76rem/1.35 var(--lp-mono);
    color: var(--fg-2);
  }
  .ct-foot a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    min-width: 44px;
    font-size: 0.86rem;
    font-weight: 500;
    color: var(--fg);
    text-decoration: underline;
    text-decoration-color: var(--lp-accent);
    text-underline-offset: 4px;
  }
  .ct-foot a:hover {
    color: var(--lp-accent);
  }
</style>
