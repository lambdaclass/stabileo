<script lang="ts">
  import { onDestroy } from 'svelte';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { AGENT_VERIFY_CLI, AUTORESEARCH_URL, PROVER_LOOP_PAID_CLI, PROVER_LOOP_PREVIEW_CLI } from './autoresearch';
  import { PROVER_LOOP_URL, reportClauseUrl } from './hub';
  import { HUB_STRINGS } from './hub-copy';
  import { auditLocale, fill } from './i18n';

  type CopyKey = 'agent' | 'preview' | 'paid';

  const locale = $derived(auditLocale(publicI18n.locale));
  const j = $derived(HUB_STRINGS[locale].join);
  const reportHref = $derived(reportClauseUrl(locale));

  let copyState = $state<Record<CopyKey, 'idle' | 'copied' | 'failed'>>({ agent: 'idle', preview: 'idle', paid: 'idle' });
  let timers: Partial<Record<CopyKey, ReturnType<typeof setTimeout>>> = {};
  let destroyed = false;

  function fallbackCopy(value: string): boolean {
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '0';
    area.style.left = '0';
    area.style.opacity = '0';
    document.body.append(area);
    try {
      area.focus();
      area.select();
      area.setSelectionRange(0, value.length);
      if (area.selectionEnd !== value.length) return false;
      return Boolean(document.execCommand('copy'));
    } catch {
      return false;
    } finally {
      area.remove();
      active?.focus();
    }
  }

  async function copyBlock(key: CopyKey, text: string) {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      ok = fallbackCopy(text);
    }
    if (destroyed) return;
    copyState = { ...copyState, [key]: ok ? 'copied' : 'failed' };
    clearTimeout(timers[key]);
    timers[key] = setTimeout(() => {
      if (!destroyed) copyState = { ...copyState, [key]: 'idle' };
    }, 3000);
  }

  onDestroy(() => {
    destroyed = true;
    clearTimeout(timers.agent);
    clearTimeout(timers.preview);
    clearTimeout(timers.paid);
  });
</script>

<div class="jn" data-testid="ca-join">
  <article class="jn-card" data-join-path="engineer">
    <p class="jn-tag">{j.paths.engineer.tag}</p>
    <h3>{j.paths.engineer.title}</h3>
    <p class="jn-summary">{j.paths.engineer.summary}</p>
    <p class="jn-note">{j.paths.engineer.triageNote}</p>
    <p class="jn-subhead">{j.paths.engineer.checklistHeading}</p>
    <ul class="jn-list">
      {#each j.paths.engineer.checklist as item (item)}
        <li>{item}</li>
      {/each}
    </ul>
    <p class="jn-gh-note">{j.paths.engineer.githubNote}</p>
    <a class="btn btn-primary jn-cta" href={reportHref} rel="noreferrer" target="_blank">{j.paths.engineer.cta} <span aria-hidden="true">↗</span></a>
  </article>

  <article class="jn-card" data-join-path="agent">
    <p class="jn-tag">{j.paths.agent.tag}</p>
    <h3>{j.paths.agent.title}</h3>
    <p class="jn-summary">{j.paths.agent.summary}</p>
    <p class="jn-prereq">{j.paths.agent.prereqs}</p>
    <ol class="jn-steps">
      {#each j.paths.agent.steps as step (step)}
        <li>{step}</li>
      {/each}
    </ol>
    <div class="jn-code-head">
      <span>{j.paths.agent.cmdLabel}</span>
      <button
        type="button"
        class="jn-copy"
        class:jn-copied={copyState.agent === 'copied'}
        aria-label={fill(j.copyLabel, { label: j.paths.agent.cmdLabel })}
        data-copy-payload={AGENT_VERIFY_CLI}
        onclick={() => copyBlock('agent', AGENT_VERIFY_CLI)}
      >
        {copyState.agent === 'copied' ? j.copiedCmd : copyState.agent === 'failed' ? j.copyFailed : j.copyCmd}
      </button>
    </div>
    <pre class="jn-pre" lang="en"><code>{AGENT_VERIFY_CLI}</code></pre>
    <p class="jn-live" aria-live="polite">{copyState.agent === 'copied' ? j.copiedCmd : copyState.agent === 'failed' ? j.copyFailed : ''}</p>
    <div class="jn-links">
      <a class="jn-link" href="#open-problems">{j.paths.agent.boardCta} <span aria-hidden="true">↑</span></a>
      <a class="jn-link" href={AUTORESEARCH_URL} rel="noreferrer" target="_blank">{j.paths.agent.cta} <span aria-hidden="true">↗</span></a>
    </div>
  </article>

  <article class="jn-card" data-join-path="loop">
    <p class="jn-tag">{j.paths.loop.tag}</p>
    <h3>{j.paths.loop.title}</h3>
    <p class="jn-summary">{j.paths.loop.summary}</p>
    <p class="jn-guard">{j.paths.loop.guardrails}</p>

    <div class="jn-code-head">
      <span>{j.paths.loop.previewLabel}</span>
      <button
        type="button"
        class="jn-copy"
        class:jn-copied={copyState.preview === 'copied'}
        aria-label={fill(j.copyLabel, { label: j.paths.loop.previewLabel })}
        data-copy-payload={PROVER_LOOP_PREVIEW_CLI}
        onclick={() => copyBlock('preview', PROVER_LOOP_PREVIEW_CLI)}
      >
        {copyState.preview === 'copied' ? j.copiedCmd : copyState.preview === 'failed' ? j.copyFailed : j.copyCmd}
      </button>
    </div>
    <pre class="jn-pre" lang="en"><code>{PROVER_LOOP_PREVIEW_CLI}</code></pre>
    <p class="jn-live" aria-live="polite">{copyState.preview === 'copied' ? j.copiedCmd : copyState.preview === 'failed' ? j.copyFailed : ''}</p>

    <div class="jn-code-head">
      <span>{j.paths.loop.paidLabel}</span>
      <button
        type="button"
        class="jn-copy"
        class:jn-copied={copyState.paid === 'copied'}
        aria-label={fill(j.copyLabel, { label: j.paths.loop.paidLabel })}
        data-copy-payload={PROVER_LOOP_PAID_CLI}
        onclick={() => copyBlock('paid', PROVER_LOOP_PAID_CLI)}
      >
        {copyState.paid === 'copied' ? j.copiedCmd : copyState.paid === 'failed' ? j.copyFailed : j.copyCmd}
      </button>
    </div>
    <p class="jn-paid-note">{j.paths.loop.paidNote}</p>
    <pre class="jn-pre" lang="en"><code>{PROVER_LOOP_PAID_CLI}</code></pre>
    <p class="jn-live" aria-live="polite">{copyState.paid === 'copied' ? j.copiedCmd : copyState.paid === 'failed' ? j.copyFailed : ''}</p>

    <a class="jn-link" href={PROVER_LOOP_URL} rel="noreferrer" target="_blank">{j.paths.loop.cta} <span aria-hidden="true">↗</span></a>
  </article>
</div>

<style>
  .jn {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
    gap: 1rem;
    min-width: 0;
  }
  @media (min-width: 56rem) {
    .jn {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
  .jn-card {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    min-width: 0;
    padding: 1rem 1.1rem 0.85rem;
    border: 1px solid var(--card-hair);
    border-top: 3px solid var(--lp-accent);
    border-radius: 6px;
    background: var(--card);
  }
  .jn-card p,
  .jn-card h3 {
    margin: 0;
  }
  .jn-tag {
    font: 600 0.76rem/1.35 var(--lp-mono);
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--accent-text);
  }
  .jn-card h3 {
    font-size: 1.05rem;
    line-height: 1.3;
    color: var(--fg);
  }
  .jn-summary {
    font-size: 0.9rem;
    line-height: 1.5;
    color: var(--fg-2);
  }
  .jn-note,
  .jn-prereq,
  .jn-gh-note,
  .jn-paid-note {
    font-size: 0.82rem;
    line-height: 1.45;
    color: var(--fg-2);
  }
  .jn-subhead {
    font-size: 0.84rem;
    font-weight: 600;
    color: var(--fg);
    margin-top: 0.1rem;
  }
  .jn-list,
  .jn-steps {
    margin: 0;
    padding-left: 1.2rem;
    display: grid;
    gap: 0.3rem;
    font-size: 0.86rem;
    line-height: 1.45;
    color: var(--fg);
  }
  .jn-guard {
    padding: 0.45rem 0.65rem;
    border-left: 3px solid var(--ok);
    background: var(--st-surface);
    font: 500 0.76rem/1.4 var(--lp-mono);
    color: var(--fg-2);
  }
  .jn-code-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.35rem;
    font: 600 0.76rem/1.3 var(--lp-mono);
    color: var(--fg-2);
  }
  .jn-copy {
    min-height: 44px;
    min-width: 44px;
    padding: 0.25rem 0.75rem;
    border: 1px solid var(--card-hair);
    border-radius: 999px;
    background: transparent;
    color: var(--fg);
    font: 600 0.78rem/1.2 var(--lp-sans);
    cursor: pointer;
  }
  .jn-copy:hover {
    border-color: var(--lp-accent);
  }
  .jn-copy:focus-visible,
  .jn-link:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
  .jn-copied {
    border-color: var(--ok);
    color: var(--ok);
  }
  .jn-pre {
    margin: 0;
    padding: 0.6rem 0.75rem;
    overflow-x: auto;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    border-left: 3px solid var(--card-hair);
    background: var(--st-surface);
    color: var(--fg);
    font: 0.76rem/1.55 var(--lp-mono);
  }
  .jn-live {
    margin: 0;
    min-height: 0;
    font-size: 0.78rem;
    color: var(--fg-2);
  }
  .jn-live:empty {
    display: none;
  }
  .jn-links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.1rem 1rem;
    margin-top: auto;
  }
  .jn-cta {
    align-self: flex-start;
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    min-height: 44px;
    min-width: 44px;
    margin-top: auto;
    box-sizing: border-box;
    white-space: normal;
  }
  .jn-link {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    align-self: flex-start;
    min-height: 44px;
    min-width: 44px;
    margin-top: auto;
    font-size: 0.88rem;
    font-weight: 600;
    color: var(--fg);
    text-decoration: underline;
    text-decoration-color: var(--lp-accent);
    text-underline-offset: 4px;
  }
</style>
