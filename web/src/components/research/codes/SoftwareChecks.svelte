<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { OPENSEES_ISSUE_LABEL, OPENSEES_ISSUE_URL, OPENSEES_REPORT, errataUrl } from './data';
  import { ENGINEER_STRINGS } from './engineer-copy';
  import { CERTIFY_MATRIX } from './engineer-data';
  import EvidenceBadge from './EvidenceBadge.svelte';
  import { auditLocale } from './i18n';

  let {
    onOpenSolverTargets,
    onReportDisagreement,
  }: {
    onOpenSolverTargets?: () => void;
    onReportDisagreement?: () => void;
  } = $props();

  const locale = $derived(auditLocale(publicI18n.locale));
  const sw = $derived(ENGINEER_STRINGS[locale].sections.software);
  const certifiedItems = CERTIFY_MATRIX.filter((item) => item.status === 'certified');
  const openItems = CERTIFY_MATRIX.filter((item) => item.status === 'open');
</script>

<div class="sw" data-testid="software-checks">
  <div class="sw-grid">
    <article class="sw-card sw-opensees" data-software-card="opensees">
      <div class="sw-head">
        <span class="sw-tag">{sw.opensees.tag}</span>
        <EvidenceBadge kind="repro" />
      </div>
      <h3>{sw.opensees.title}</h3>
      <p class="sw-q">{sw.opensees.question}</p>
      <p class="sw-impact">{sw.opensees.impact}</p>
      <p class="sw-body">{sw.opensees.summary}</p>
      <p class="sw-status">{sw.opensees.statusBadge}</p>
      <div class="sw-links">
        <a class="sw-link" href={OPENSEES_ISSUE_URL} rel="noreferrer" target="_blank">
          {OPENSEES_ISSUE_LABEL} <span aria-hidden="true">↗</span>
        </a>
        <a class="sw-link" href={errataUrl(OPENSEES_REPORT)} rel="noreferrer" target="_blank">
          {sw.opensees.cta} <span aria-hidden="true">↗</span>
        </a>
      </div>
    </article>

    <article class="sw-card sw-certify" data-software-card="certify">
      <div class="sw-head">
        <span class="sw-tag">{sw.certify.tag}</span>
        <EvidenceBadge kind="proved" />
      </div>
      <h3>{sw.certify.title}</h3>
      <p class="sw-q">{sw.certify.question}</p>
      <p class="sw-body">{sw.certify.summary}</p>

      <div class="sw-matrix" data-testid="certify-matrix">
        <p class="sw-matrix-label">{sw.certify.certifiedLabel}</p>
        <ul class="sw-pills">
          {#each certifiedItems as item (item.id)}
            <li class="sw-pill sw-pill-ok" data-certify-item={item.id} data-certify-status="certified">
              <span aria-hidden="true">✓</span> {sw.certify.items[item.id]}
            </li>
          {/each}
        </ul>
        <p class="sw-matrix-label">{sw.certify.openLabel}</p>
        <ul class="sw-pills">
          {#each openItems as item (item.id)}
            <li data-certify-item={item.id} data-certify-status="open">
              <button type="button" class="sw-pill sw-pill-open" onclick={() => onOpenSolverTargets?.()}>
                <span aria-hidden="true">○</span> {sw.certify.items[item.id]}
              </button>
            </li>
          {/each}
        </ul>
      </div>

      <button type="button" class="sw-link-btn" onclick={() => onOpenSolverTargets?.()}>
        {sw.certify.cta} <span aria-hidden="true">↓</span>
      </button>
    </article>
  </div>

  <div class="sw-banner">
    <p>{sw.disagreePrompt}</p>
    <button type="button" class="btn btn-ghost btn-sm sw-cta" onclick={() => onReportDisagreement?.()}>
      {sw.disagreeCta} <span aria-hidden="true">↓</span>
    </button>
  </div>
</div>

<style>
  .sw {
    display: grid;
    gap: 1rem;
  }
  .sw-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
    gap: 1rem;
  }
  .sw-card {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    min-width: 0;
    padding: 1.05rem 1.15rem;
    border: 1px solid var(--card-hair);
    border-top: 3px solid var(--lp-accent);
    border-radius: 6px;
    background: var(--card);
  }
  .sw-certify {
    border-top-color: var(--ok);
  }
  .sw-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.4rem;
  }
  .sw-tag {
    font: 600 0.75rem/1.35 var(--lp-mono);
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--fg-2);
  }
  .sw-card h3 {
    margin: 0;
    font-size: 1.08rem;
    line-height: 1.3;
    color: var(--fg);
  }
  .sw-q {
    margin: 0;
    font-size: 0.88rem;
    font-style: italic;
    color: var(--fg);
  }
  .sw-impact {
    margin: 0;
    padding: 0.45rem 0.65rem;
    border-left: 3px solid var(--lp-accent);
    background: var(--st-surface);
    font: 700 0.84rem/1.4 var(--lp-mono);
    color: var(--accent-text);
  }
  .sw-body {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.5;
    color: var(--fg-2);
  }
  .sw-status {
    margin: 0;
    font: 600 0.76rem/1.4 var(--lp-mono);
    color: var(--rs-warn-text);
  }
  .sw-matrix {
    display: grid;
    gap: 0.4rem;
    padding: 0.65rem 0.75rem;
    border-radius: 5px;
    background: var(--st-surface);
    border: 1px solid var(--card-hair);
  }
  .sw-matrix-label {
    margin: 0;
    font: 600 0.75rem/1.3 var(--lp-mono);
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--fg-2);
  }
  .sw-pills {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    margin: 0 0 0.25rem;
    padding: 0;
    list-style: none;
  }
  .sw-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.2rem 0.6rem;
    border-radius: 999px;
    font: 600 0.76rem/1.35 var(--lp-mono);
  }
  .sw-pill-ok {
    border: 1px solid var(--ok);
    color: var(--ok);
  }
  .sw-pill-open {
    min-height: 44px;
    min-width: 44px;
    border: 1px dashed var(--lp-accent);
    background: transparent;
    color: var(--accent-text);
    cursor: pointer;
  }
  .sw-pill-open:hover {
    background: color-mix(in srgb, var(--lp-accent) 10%, transparent);
  }
  .sw-links {
    margin-top: auto;
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem 1rem;
  }
  .sw-link,
  .sw-link-btn {
    align-self: flex-start;
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    min-height: 44px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--fg);
    font: 600 0.88rem/1.3 var(--lp-sans);
    text-decoration: underline;
    text-decoration-color: var(--lp-accent);
    text-underline-offset: 4px;
    cursor: pointer;
  }
  .sw-link-btn {
    margin-top: auto;
  }
  .sw-link-btn:hover {
    color: var(--lp-accent);
  }
  .sw-banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.65rem 1rem;
    padding: 0.85rem 1rem;
    border: 1px dashed var(--hair);
    border-radius: 6px;
    background: var(--card);
  }
  .sw-banner p {
    margin: 0;
    font-weight: 600;
    font-size: 0.92rem;
    color: var(--fg);
  }
  .sw-cta {
    min-height: 44px;
  }
  .sw-pill-open:focus-visible,
  .sw-link:focus-visible,
  .sw-link-btn:focus-visible,
  .sw-cta:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
</style>
