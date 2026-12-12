<script lang="ts">
  import type { AutoresearchRunProof } from '../lib/api/admin';
  import { adminToast } from './admin-toast.svelte';

  let {
    proof,
    onClose,
    labels,
  }: {
    proof: AutoresearchRunProof | null;
    onClose: () => void;
    labels: {
      proofModalTitle: string;
      proofCopy: string;
      proofCopied: string;
      proofClose: string;
      proofAxioms: string;
      proofZeroSorry: string;
      proofUnavailable: string;
    };
  } = $props();

  let copied = $state(false);

  async function copyProof() {
    if (!proof?.proof_code) return;
    try {
      await navigator.clipboard?.writeText(proof.proof_code);
      copied = true;
      adminToast.push(labels.proofCopied, 'ok');
      setTimeout(() => { copied = false; }, 1800);
    } catch {
      copied = false;
    }
  }

  function onKeydown(e: KeyboardEvent) {
    if (proof && e.key === 'Escape') onClose();
  }
</script>

<svelte:window onkeydown={onKeydown} />

{#if proof}
  <div class="prf-backdrop" role="presentation" onclick={onClose}>
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div
      class="prf-dialog"
      role="dialog"
      aria-modal="true"
      aria-label={`${labels.proofModalTitle} ${proof.problem}`}
      tabindex="-1"
      onclick={(e) => e.stopPropagation()}
      data-testid="ar-proof-modal"
    >
      <div class="prf-head">
        <div>
          <h3>{labels.proofModalTitle}: {proof.problem}</h3>
          <div class="prf-meta">
            <code class="ins-mono">{proof.preset}</code>
            {#if proof.proved}
              <span class="ins-tag ok">{labels.proofZeroSorry}</span>
            {/if}
            {#if proof.output_file}
              <span class="ins-mono">{proof.output_file}</span>
            {/if}
          </div>
        </div>
        <div class="prf-actions">
          {#if proof.proof_code}
            <button type="button" class="ins-btn" onclick={copyProof} data-testid="ar-proof-copy">
              {copied ? labels.proofCopied : labels.proofCopy}
            </button>
          {/if}
          <button type="button" class="ins-btn" onclick={onClose} data-testid="ar-proof-close">
            {labels.proofClose}
          </button>
        </div>
      </div>

      {#if proof.axioms.length > 0}
        <div class="prf-axioms">
          <span class="prf-ax-label">{labels.proofAxioms}:</span>
          {#each proof.axioms as ax (ax)}
            <code class="ins-tag">{ax}</code>
          {/each}
        </div>
      {/if}

      <div class="prf-body">
        {#if proof.proof_code}
          <pre class="prf-code"><code>{proof.proof_code}</code></pre>
        {:else}
          <p class="ins-muted">{labels.proofUnavailable}</p>
        {/if}
      </div>
    </div>
  </div>
{/if}

<style>
  .prf-backdrop {
    position: fixed;
    inset: 0;
    z-index: 75;
    background: rgba(0, 0, 0, 0.6);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
  }
  .prf-dialog {
    width: min(860px, 100%);
    max-height: 85vh;
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius-lg);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.45);
  }
  .prf-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    padding: 14px 16px;
    border-bottom: 1px solid var(--st-hair);
    flex-wrap: wrap;
  }
  .prf-head h3 { margin: 0 0 4px; font-size: 1rem; font-weight: 600; color: var(--st-text); }
  .prf-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .prf-actions { display: flex; gap: 8px; }
  .prf-axioms {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 8px 16px;
    background: var(--st-surface-2);
    border-bottom: 1px solid var(--st-hair);
    font-size: 0.76rem;
  }
  .prf-ax-label { color: var(--st-text-2); font-weight: 500; }
  .prf-body {
    flex: 1;
    overflow: auto;
    padding: 14px 16px;
  }
  .prf-code {
    margin: 0;
    padding: 12px 14px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
    font-family: var(--st-mono);
    font-size: 0.78rem;
    line-height: 1.5;
    color: var(--st-text);
    overflow-x: auto;
    white-space: pre;
  }
</style>
