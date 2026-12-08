<script lang="ts">
  import { onDestroy } from 'svelte';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { DOSSIERS, dossierUrl, type DossierId } from './data';
  import { ENGINEER_STRINGS } from './engineer-copy';
  import {
    ROLE_TABS,
    SUBMISSION_CATEGORIES,
    buildPrefilledIssueUrl,
    formatEngineerReport,
    type ReportDraft,
    type RoleTabId,
    type SubmissionCategory,
  } from './engineer-data';
  import { HUB_STRINGS } from './hub-copy';
  import { auditLocale, fill } from './i18n';
  import JoinAutoresearch from './JoinAutoresearch.svelte';
  import { submitAutoresearchReport } from './live-status';

  let {
    activeRole = $bindable<RoleTabId>('engineer'),
    draft = $bindable<ReportDraft>({
      category: 'code_clause',
      target: '',
      inputs: '',
      expectedVsActual: '',
      contactEmail: '',
    }),
    onOpenProofLab,
    onSubmitted,
  }: {
    activeRole?: RoleTabId;
    draft?: ReportDraft;
    onOpenProofLab?: () => void;
    onSubmitted?: () => void;
  } = $props();

  const locale = $derived(auditLocale(publicI18n.locale));
  const help = $derived(ENGINEER_STRINGS[locale].sections.help);
  const tracker = $derived(HUB_STRINGS[locale].tracker);
  const dossierIds: readonly DossierId[] = ['inti', 'aci', 'aisc', 'cen'];

  let copyState = $state<'idle' | 'copied' | 'failed'>('idle');
  let submitState = $state<'idle' | 'submitting' | 'sent' | 'validation' | 'rate_limited' | 'offline'>('idle');
  let submittedRef = $state('');
  let honeypot = $state('');
  let timer: ReturnType<typeof setTimeout> | undefined;
  let destroyed = false;

  const currentCategory = $derived<SubmissionCategory>(draft.category ?? 'code_clause');

  async function submitToQueue(event: SubmitEvent) {
    event.preventDefault();
    if (submitState === 'submitting') return;
    const target = draft.target.trim();
    const inputs = draft.inputs.trim();
    const expected = draft.expectedVsActual.trim();
    if (target.length < 3 || (!inputs && !expected)) {
      submitState = 'validation';
      return;
    }

    submitState = 'submitting';
    const result = await submitAutoresearchReport({
      category: currentCategory,
      target,
      inputs,
      expected_vs_actual: expected,
      contact_email: (draft.contactEmail ?? '').trim(),
      locale,
      ar_company_fax_check: honeypot,
    });
    if (destroyed) return;

    if (result.ok) {
      submittedRef = result.receipt.id.slice(0, 8) || 'queued';
      submitState = 'sent';
      draft = {
        category: currentCategory,
        target: '',
        inputs: '',
        expectedVsActual: '',
        contactEmail: draft.contactEmail ?? '',
      };
      onSubmitted?.();
    } else if (result.kind === 'validation') {
      submitState = 'validation';
    } else if (result.kind === 'rate_limited') {
      submitState = 'rate_limited';
    } else {
      submitState = 'offline';
    }
  }

  const reportLabels = $derived({
    target: help.engineer.targetLabel,
    inputs: help.engineer.inputsLabel,
    expected: help.engineer.expectedLabel,
  });

  const issueHref = $derived(buildPrefilledIssueUrl(help.engineer.issuePrefix, draft, reportLabels));

  async function copyReport() {
    const text = formatEngineerReport(draft, reportLabels);
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.append(area);
      try {
        area.focus();
        area.select();
        ok = Boolean(document.execCommand('copy'));
      } catch {
        ok = false;
      } finally {
        area.remove();
      }
    }
    if (destroyed) return;
    copyState = ok ? 'copied' : 'failed';
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!destroyed) copyState = 'idle';
    }, 3000);
  }

  function prefillCommittee(bodyName: string, codes: string) {
    draft = {
      ...draft,
      category: 'committee_reply',
      target: `${bodyName} (${codes})`,
    };
    activeRole = 'engineer';
  }

  function keyed(event: KeyboardEvent) {
    const idx = ROLE_TABS.indexOf(activeRole);
    const next = event.key === 'ArrowRight' ? idx + 1 : event.key === 'ArrowLeft' ? idx - 1 : null;
    if (next === null) return;
    event.preventDefault();
    activeRole = ROLE_TABS[(next + ROLE_TABS.length) % ROLE_TABS.length];
    (event.currentTarget as HTMLElement).parentElement?.querySelector<HTMLElement>(`[data-role-tab="${activeRole}"]`)?.focus();
  }

  onDestroy(() => {
    destroyed = true;
    clearTimeout(timer);
  });
</script>

<div class="hr" data-testid="help-by-role" data-active-role={activeRole}>
  <div class="hr-tabs" role="tablist" aria-label={help.tabsLabel}>
    {#each ROLE_TABS as role (role)}
      {@const info = help.tabs[role]}
      <button
        type="button"
        class="hr-tab"
        role="tab"
        id="hr-tab-{role}"
        aria-selected={activeRole === role}
        aria-controls="hr-panel"
        tabindex={activeRole === role ? 0 : -1}
        data-role-tab={role}
        onclick={() => (activeRole = role)}
        onkeydown={keyed}
      >
        <strong>{info.label}</strong>
        <span>{info.time}</span>
      </button>
    {/each}
  </div>

  <div class="hr-panel" id="hr-panel" role="tabpanel" aria-labelledby="hr-tab-{activeRole}">
    {#if activeRole === 'engineer'}
      <div class="hr-card" data-role-panel="engineer">
        <h3>{help.engineer.title}</h3>
        <p class="hr-summary">{help.engineer.summary}</p>
        <p class="hr-badge-note">{help.engineer.noGithubNote}</p>

        <form class="hr-form" onsubmit={submitToQueue} novalidate>
          <label class="hr-field">
            <span>{help.engineer.categoryLabel}</span>
            <select
              value={currentCategory}
              onchange={(e) => {
                draft = { ...draft, category: e.currentTarget.value as SubmissionCategory };
                if (submitState !== 'idle' && submitState !== 'submitting') submitState = 'idle';
              }}
              data-testid="report-category"
            >
              {#each SUBMISSION_CATEGORIES as cat (cat)}
                <option value={cat}>{help.engineer.categories[cat]}</option>
              {/each}
            </select>
          </label>
          <label class="hr-field">
            <span>{help.engineer.targetLabel}</span>
            <input
              type="text"
              maxlength="240"
              bind:value={draft.target}
              oninput={() => { if (submitState !== 'idle' && submitState !== 'submitting') submitState = 'idle'; }}
              placeholder={help.engineer.targetPlaceholder}
              data-testid="report-target"
            />
          </label>
          <label class="hr-field">
            <span>{help.engineer.inputsLabel}</span>
            <textarea
              rows="2"
              maxlength="4000"
              bind:value={draft.inputs}
              oninput={() => { if (submitState !== 'idle' && submitState !== 'submitting') submitState = 'idle'; }}
              placeholder={help.engineer.inputsPlaceholder}
              data-testid="report-inputs"
            ></textarea>
          </label>
          <label class="hr-field">
            <span>{help.engineer.expectedLabel}</span>
            <textarea
              rows="2"
              maxlength="4000"
              bind:value={draft.expectedVsActual}
              oninput={() => { if (submitState !== 'idle' && submitState !== 'submitting') submitState = 'idle'; }}
              placeholder={help.engineer.expectedPlaceholder}
              data-testid="report-expected"
            ></textarea>
          </label>
          <label class="hr-field">
            <span>{help.engineer.emailLabel}</span>
            <input
              type="email"
              maxlength="254"
              autocomplete="email"
              value={draft.contactEmail ?? ''}
              oninput={(e) => {
                draft = { ...draft, contactEmail: e.currentTarget.value };
                if (submitState !== 'idle' && submitState !== 'submitting') submitState = 'idle';
              }}
              placeholder={help.engineer.emailPlaceholder}
              data-testid="report-email"
            />
          </label>

          <div class="hr-hp" aria-hidden="true">
            <input
              type="text"
              name="ar_company_fax_check"
              tabindex="-1"
              autocomplete="new-password"
              bind:value={honeypot}
            />
          </div>

          <div class="hr-actions">
            <button
              type="submit"
              class="btn btn-primary hr-btn"
              disabled={submitState === 'submitting'}
              data-testid="report-submit"
            >
              {submitState === 'submitting' ? help.engineer.submittingBtn : help.engineer.submitBtn}
            </button>
            <button type="button" class="btn btn-ghost hr-btn" onclick={copyReport} data-testid="report-copy">
              {copyState === 'copied' ? help.engineer.copiedBtn : copyState === 'failed' ? help.engineer.copyFailed : help.engineer.copyBtn}
            </button>
            <a class="btn btn-ghost hr-btn" href={issueHref} rel="noreferrer" target="_blank" data-testid="report-github">
              {help.engineer.githubBtn} <span aria-hidden="true">↗</span>
            </a>
          </div>

          {#if submitState === 'sent'}
            <p class="hr-live" role="status" data-testid="report-submit-status">
              {fill(help.engineer.submitSuccess, { ref: submittedRef })}
            </p>
          {:else if submitState === 'validation'}
            <p class="hr-live hr-live-warn" role="alert" data-testid="report-submit-status">
              {help.engineer.submitValidation}
            </p>
          {:else if submitState === 'rate_limited'}
            <p class="hr-live hr-live-warn" role="alert" data-testid="report-submit-status">
              {help.engineer.submitRateLimited}
            </p>
          {:else if submitState === 'offline'}
            <p class="hr-live hr-live-warn" role="alert" data-testid="report-submit-status">
              {help.engineer.submitOffline}
            </p>
          {/if}

          <p class="hr-live" aria-live="polite">
            {copyState === 'copied' ? help.engineer.copiedBtn : copyState === 'failed' ? help.engineer.copyFailed : ''}
          </p>
        </form>
      </div>
    {:else if activeRole === 'committee'}
      <div class="hr-card" data-role-panel="committee">
        <h3>{help.committee.title}</h3>
        <p class="hr-summary">{help.committee.summary}</p>
        <p class="hr-badge-note">{help.committee.dossierNote}</p>
        <ul class="hr-dossiers">
          {#each dossierIds as id (id)}
            {@const item = tracker.items[id]}
            <li>
              <div>
                <strong>{item.body}</strong>
                <span class="hr-codes">{item.codes}</span>
                <p>{item.note}</p>
              </div>
              <div class="hr-d-actions">
                <a class="btn btn-ghost btn-sm hr-btn" href={dossierUrl(id)} rel="noreferrer" target="_blank">
                  {tracker.openDoc} ({DOSSIERS[id].lang.toUpperCase()}) ↗
                </a>
                <button
                  type="button"
                  class="hr-text-btn"
                  onclick={() => prefillCommittee(item.body, item.codes)}
                >
                  {help.committee.replyCta} →
                </button>
              </div>
            </li>
          {/each}
        </ul>
      </div>
    {:else if activeRole === 'researcher'}
      <div class="hr-card" data-role-panel="researcher">
        <h3>{help.researcher.title}</h3>
        <p class="hr-summary">{help.researcher.summary}</p>
        <ul class="hr-bullets">
          {#each help.researcher.bullets as item (item)}
            <li>{item}</li>
          {/each}
        </ul>
        <div class="hr-actions">
          <button type="button" class="btn btn-primary hr-btn" onclick={() => onOpenProofLab?.()}>
            {help.researcher.labCta} ↓
          </button>
          <a class="btn btn-ghost hr-btn" href="#reproduce">
            {help.researcher.citeCta} ↓
          </a>
        </div>
      </div>
    {:else}
      <div class="hr-card" data-role-panel="ai">
        <h3>{help.ai.title}</h3>
        <p class="hr-summary">{help.ai.summary}</p>
        <JoinAutoresearch />
      </div>
    {/if}
  </div>
</div>

<style>
  .hr {
    display: grid;
    gap: 0.9rem;
    min-width: 0;
  }
  .hr-tabs {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 11.5rem), 1fr));
    gap: 0.5rem;
  }
  .hr-tab {
    display: grid;
    gap: 0.15rem;
    align-content: center;
    min-height: 56px;
    padding: 0.6rem 0.85rem;
    border: 1px solid var(--card-hair);
    border-radius: 6px;
    background: var(--card);
    color: var(--fg);
    text-align: start;
    cursor: pointer;
  }
  .hr-tab strong {
    font-size: 0.9rem;
    line-height: 1.25;
  }
  .hr-tab span {
    font: 500 0.75rem/1.3 var(--lp-mono);
    color: var(--fg-2);
  }
  .hr-tab[aria-selected='true'] {
    border-color: var(--lp-accent);
    border-top: 3px solid var(--lp-accent);
  }
  .hr-tab[aria-selected='true'] strong {
    color: var(--accent-text);
  }
  .hr-tab:focus-visible,
  .hr-btn:focus-visible,
  .hr-text-btn:focus-visible,
  .hr-field input:focus-visible,
  .hr-field textarea:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
  .hr-card {
    display: grid;
    gap: 0.7rem;
    padding: 1.1rem 1.2rem;
    border: 1px solid var(--card-hair);
    border-radius: 6px;
    background: var(--card);
  }
  .hr-card h3 {
    margin: 0;
    font-size: 1.08rem;
    color: var(--fg);
  }
  .hr-summary {
    margin: 0;
    font-size: 0.9rem;
    line-height: 1.5;
    color: var(--fg-2);
  }
  .hr-badge-note {
    margin: 0;
    padding: 0.45rem 0.7rem;
    border-left: 3px solid var(--ok);
    background: var(--st-surface);
    font: 600 0.78rem/1.4 var(--lp-mono);
    color: var(--fg);
  }
  .hr-form {
    display: grid;
    gap: 0.75rem;
  }
  .hr-field {
    display: grid;
    gap: 0.3rem;
  }
  .hr-field span {
    font-size: 0.84rem;
    font-weight: 600;
    color: var(--fg);
  }
  .hr-field input,
  .hr-field select,
  .hr-field textarea {
    width: 100%;
    padding: 0.6rem 0.75rem;
    border: 1px solid var(--hair);
    border-radius: 5px;
    background: var(--st-surface);
    color: var(--fg);
    font: 500 0.9rem/1.45 var(--lp-sans);
    box-sizing: border-box;
    resize: vertical;
  }
  .hr-field input,
  .hr-field select {
    min-height: 44px;
  }
  .hr-hp {
    display: none;
  }
  .hr-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.55rem;
  }
  .hr-btn {
    min-height: 44px;
    white-space: normal;
  }
  .hr-live {
    margin: 0;
    font-size: 0.84rem;
    color: var(--ok);
  }
  .hr-live-warn {
    color: var(--rs-warn-text);
  }
  .hr-live:empty {
    display: none;
  }
  .hr-dossiers {
    display: grid;
    gap: 0.75rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .hr-dossiers li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.65rem 1rem;
    padding: 0.8rem 0.9rem;
    border: 1px solid var(--card-hair);
    border-radius: 5px;
    background: var(--st-surface);
  }
  .hr-dossiers li > div:first-child {
    display: grid;
    gap: 0.2rem;
    flex: 1 1 20rem;
    min-width: 0;
  }
  .hr-codes {
    font: 600 0.76rem/1.3 var(--lp-mono);
    color: var(--accent-text);
  }
  .hr-dossiers p {
    margin: 0;
    font-size: 0.84rem;
    line-height: 1.45;
    color: var(--fg-2);
  }
  .hr-d-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.45rem 0.85rem;
  }
  .hr-bullets {
    margin: 0;
    padding-left: 1.25rem;
    display: grid;
    gap: 0.4rem;
    font-size: 0.9rem;
    line-height: 1.5;
    color: var(--fg);
  }
  .hr-text-btn {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--fg);
    font: 600 0.84rem/1.3 var(--lp-sans);
    text-decoration: underline;
    text-decoration-color: var(--lp-accent);
    text-underline-offset: 4px;
    cursor: pointer;
  }
  .hr-text-btn:hover {
    color: var(--lp-accent);
  }
</style>
