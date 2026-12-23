<script lang="ts">
  import { untrack } from 'svelte';
  import { privacyApi, type ServiceRequestKind, type ServiceRequestReceipt } from '../../lib/api/privacy';
  import { ApiError } from '../../lib/api/client';
  import { receiptText, downloadText } from '../../lib/privacy/receipt';
  import { tPublic as t, publicI18n } from '../../lib/i18n/store.svelte';

  let { kind = $bindable<ServiceRequestKind | null>(null) }: { kind?: ServiceRequestKind | null } = $props();

  let email = $state('');
  let name = $state('');
  let contract = $state('');
  let details = $state('');
  let busy = $state(false);
  let error = $state<string | null>(null);
  let receipt = $state<ServiceRequestReceipt | null>(null);
  let dialog = $state<HTMLDivElement | null>(null);

  $effect(() => {
    if (!kind) return;
    const opener = document.activeElement;
    untrack(() => {
      error = null;
      receipt = null;
      busy = false;
    });
    queueMicrotask(() => dialog?.querySelector<HTMLInputElement>('input')?.focus());
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  });

  // The button that sent it is gone, and the keyboard's focus with it.
  $effect(() => {
    if (receipt) dialog?.focus();
  });

  function close() {
    kind = null;
  }

  // The dialog can open over another one, or a menu, which Escape must not close too.
  function onKeydown(e: KeyboardEvent) {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    close();
  }

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (!kind || busy) return;
    busy = true;
    error = null;
    try {
      receipt = await privacyApi.submitServiceRequest({
        kind,
        email: email.trim(),
        name: name.trim() || undefined,
        contract: contract.trim() || undefined,
        details: details.trim() || undefined,
        locale: publicI18n.locale,
      });
    } catch (err) {
      error = err instanceof ApiError && err.status === 422 ? t('legal.request.errEmail') : t('legal.request.err');
    } finally {
      busy = false;
    }
  }

  // Everything the person sent goes in the receipt, with the moment it arrived.
  function download(r: ServiceRequestReceipt) {
    const sent = [
      [t('legal.request.name'), name.trim()],
      [t('legal.request.contract'), contract.trim()],
      [t('legal.request.details'), details.trim()],
    ]
      .filter(([, value]) => value)
      .map(([label, value]) => `${label}: ${value}`);

    downloadText(
      `stabileo-${r.reference}.txt`,
      receiptText({
        title: t(`legal.request.kind.${r.kind}`),
        reference: r.reference,
        receivedAt: r.received_at,
        email: email.trim(),
        locale: publicI18n.locale,
        extra: [...sent, '', t('legal.request.receiptNote')],
      }),
    );
  }
</script>

{#if kind}
  <!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
  <div class="sr-overlay" onclick={close} onkeydown={onKeydown}>
    <!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
    <div bind:this={dialog} class="sr" onclick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" tabindex="-1" aria-labelledby="sr-title" data-testid="service-request-dialog" data-kind={kind}>
      <h2 class="sr-title" id="sr-title">{t(`legal.request.title.${kind}`)}</h2>
      {#if receipt}
        <p class="sr-lede" role="status" data-testid="service-request-done">{t('legal.request.done')}</p>
        <p class="sr-ref">{t('legal.request.code')} <strong data-testid="service-request-reference">{receipt.reference}</strong></p>
        <p class="sr-hint">{t('legal.request.receiptNote')}</p>
        <div class="sr-actions">
          <button type="button" class="sr-btn" onclick={() => receipt && download(receipt)} data-testid="service-request-download">{t('legal.request.download')}</button>
          <button type="button" class="sr-btn sr-primary" onclick={close}>{t('legal.request.close')}</button>
        </div>
      {:else}
        <p class="sr-lede">{t(`legal.request.lede.${kind}`)}</p>
        <form onsubmit={submit} novalidate>
          <label class="sr-field">
            <span>{t('legal.request.email')}</span>
            <input type="email" bind:value={email} autocomplete="email" required data-testid="service-request-email" />
          </label>
          <label class="sr-field">
            <span>{t('legal.request.name')}</span>
            <input type="text" bind:value={name} autocomplete="name" maxlength="200" data-testid="service-request-name" />
          </label>
          <label class="sr-field">
            <span>{t('legal.request.contract')}</span>
            <input type="text" bind:value={contract} maxlength="200" data-testid="service-request-contract" />
          </label>
          <label class="sr-field">
            <span>{t('legal.request.details')}</span>
            <textarea bind:value={details} rows="3" maxlength="1000" data-testid="service-request-details"></textarea>
          </label>
          <p class="sr-hint">{t('legal.request.dataNote')}</p>
          {#if error}<p class="sr-error" role="alert" data-testid="service-request-error">{error}</p>{/if}
          <div class="sr-actions">
            <button type="button" class="sr-btn" onclick={close}>{t('legal.request.close')}</button>
            <button type="submit" class="sr-btn sr-primary" disabled={busy || !email.trim()} data-testid="service-request-submit">
              {busy ? t('legal.request.sending') : t(`legal.request.submit.${kind}`)}
            </button>
          </div>
        </form>
      {/if}
    </div>
  </div>
{/if}

<style>
  .sr-overlay { position: fixed; inset: 0; z-index: 10050; display: flex; align-items: center; justify-content: center; padding: 16px; background: color-mix(in srgb, var(--lp-ink) 55%, transparent); }
  .sr { width: min(460px, 100%); max-height: calc(100dvh - 32px); overflow-y: auto; padding: 20px; background: var(--lp-paper); color: var(--lp-ink); border-radius: 6px; box-shadow: 0 10px 40px color-mix(in srgb, var(--lp-ink) 40%, transparent); font-family: var(--lp-sans, system-ui, sans-serif); }
  .sr:focus { outline: none; }
  .sr-title { margin: 0 0 8px; font-size: 1.1rem; }
  .sr-lede { margin: 0 0 14px; font-size: 0.9rem; line-height: 1.5; }
  .sr-hint { margin: 8px 0; font-size: 0.78rem; line-height: 1.45; opacity: 0.8; }
  .sr-ref { margin: 0 0 8px; font-size: 0.95rem; }
  .sr-ref strong { font-family: var(--lp-mono, monospace); letter-spacing: 0.05em; }
  .sr-field { display: flex; flex-direction: column; gap: 4px; margin-bottom: 10px; font-size: 0.82rem; }
  .sr-field input, .sr-field textarea { padding: 8px; font: inherit; border: 1px solid var(--lp-hair); border-radius: 4px; background: var(--lp-paper); color: var(--lp-ink); }
  .sr-error { color: var(--st-danger); font-size: 0.82rem; }
  .sr-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; flex-wrap: wrap; }
  .sr-btn { padding: 8px 14px; font: inherit; font-size: 0.85rem; border: 1px solid var(--lp-hair); border-radius: 4px; background: transparent; color: inherit; cursor: pointer; }
  .sr-btn:disabled { opacity: 0.5; cursor: default; }
  .sr-btn:focus-visible, .sr-field input:focus-visible, .sr-field textarea:focus-visible { outline: 2px solid var(--lp-accent); outline-offset: 2px; }
  .sr-primary { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); font-weight: 600; }
</style>
