<script lang="ts">
  import './billing.css';
  import { untrack } from 'svelte';
  import { t, tp, i18n } from '../../lib/i18n';
  import InfoTip from '../InfoTip.svelte';
  import { formatCredits, formatDate } from '../../lib/billing/format';
  import { spendStore } from '../../lib/billing/spend.svelte';
  import { browserSyncEnv, whileVisible } from '../../lib/billing/sync';
  import type { ModelTier, SpendOperation } from '../../lib/api/spend';

  const OPERATIONS: SpendOperation[] = ['chat', 'conversation', 'build_model', 'read_plan', 'engineering_review', 'edit_model'];
  const TIERS: ModelTier[] = ['economico', 'intermedio', 'frontera'];
  const c = (micros: number | null | undefined) => (micros == null ? '—' : formatCredits(Math.abs(micros), i18n.locale));
  const up = (micros: number) => Math.ceil(micros / 10_000).toLocaleString(i18n.locale);
  const toCredits = (micros: number | null) => (micros == null ? null : Math.round(micros / 10_000));
  const fromInput = (v: string | number | null | undefined) => (v == null || String(v).trim() === '' ? null : Math.max(0, Math.trunc(Number(v))));

  let limitsOpen = $state(false);
  let confirmAbove = $state('');
  let perOperation = $state('');
  let monthly = $state('');

  $effect(() => {
    untrack(() => {
      void spendStore.load();
      void spendStore.estimateNow();
    });
  });

  $effect(() => whileVisible(() => void spendStore.sync(), browserSyncEnv()));

  $effect(() => {
    const limits = spendStore.summary?.limits;
    if (!limits) return;
    untrack(() => {
      confirmAbove = String(toCredits(limits.confirm_above_micros) ?? '');
      perOperation = String(toCredits(limits.per_operation_cap_micros) ?? '');
      monthly = String(toCredits(limits.monthly_cap_micros) ?? '');
    });
  });

  const s = $derived(spendStore.summary);
  const e = $derived(spendStore.estimate);
  const tone = (cat: string) => (cat === 'granted' || cat === 'restored' || cat === 'released' ? 'ok' : cat === 'expired' || cat === 'taken_back' ? 'warn' : '');
</script>

<section data-testid="billing-spend">
  {#if s}
    <div class="sp-figures">
      <div><span class="bl-sub">{t('spend.available')}</span><strong data-testid="spend-available">{c(s.available_micros)}</strong></div>
      <div><span class="bl-sub">{t('spend.held')} <InfoTip text={t('spend.heldTip')} /></span><strong>{c(s.held_micros)}</strong></div>
      <div><span class="bl-sub">{t('spend.spentMonth')}</span><strong>{c(s.spent_month_micros)}{#if s.limits.monthly_cap_micros} / {c(s.limits.monthly_cap_micros)}{/if}</strong></div>
    </div>

    {#each s.warnings as w (w.kind)}
      <p class="bl-msg warn" data-testid="spend-warning-{w.kind}">
        {#if w.kind === 'not_enough_for'}{tp('spend.warn.notEnough', { ops: (w.operations ?? []).map((o) => t(`spend.op.${o}`)).join(', ') })}
        {:else if w.kind === 'expiring_soon'}{tp('spend.warn.expiring', { n: c(w.micros) })}
        {:else}{t(`spend.warn.${w.kind}`)}{/if}
      </p>
    {/each}
  {/if}

  <h3 class="bl-h4">{t('spend.estimateTitle')} <InfoTip text={t('spend.estimateTip')} /></h3>
  <div class="sp-form">
    <label>{t('spend.operation')}
      <select value={spendStore.operation} onchange={(ev) => spendStore.choose({ operation: ev.currentTarget.value as SpendOperation })} data-testid="spend-operation">
        {#each OPERATIONS as op (op)}<option value={op}>{t(`spend.op.${op}`)}</option>{/each}
      </select>
    </label>
    {#if spendStore.operation === 'read_plan'}
      <label>{t('spend.sheets')}
        <input type="number" min="1" max="200" value={spendStore.sheets} onchange={(ev) => spendStore.choose({ sheets: Math.max(1, Math.trunc(Number(ev.currentTarget.value))) })} data-testid="spend-sheets" />
      </label>
    {/if}
    <label>{t('spend.tier')}
      <select value={spendStore.tier} onchange={(ev) => spendStore.choose({ tier: ev.currentTarget.value as ModelTier })}>
        {#each TIERS as tier (tier)}<option value={tier}>{t(`spend.tier.${tier}`)}</option>{/each}
      </select>
    </label>
  </div>

  {#if e}
    <p class="sp-estimate" data-testid="spend-estimate">
      {tp('spend.range', { p50: up(e.p50_micros), p95: up(e.p95_micros) })}
      <span class="bl-pill">{t(`spend.source.${e.source}`)}</span>
    </p>
    {#if !e.fits}<p class="bl-msg warn" data-testid="spend-blocked">{t(`spend.blocked.${e.blocked_by}`)}</p>
    {:else if e.needs_confirmation}<p class="bl-msg info">{t('spend.needsConfirmation')}</p>{/if}

    {#if e.alternatives.length}
      <p class="bl-sub">{t('spend.cheaper')}</p>
      <ul class="sp-alts">
        {#each e.alternatives as alt, i (i)}
          <li><button class="bl-btn quiet" onclick={() => spendStore.useAlternative(alt)} data-testid="spend-alternative">
            {t(`spend.alt.${alt.kind}`)}{#if alt.tier} · {t(`spend.tier.${alt.tier}`)}{/if}: {tp('spend.range', { p50: up(alt.p50_micros), p95: up(alt.p95_micros) })}
          </button></li>
        {/each}
      </ul>
    {/if}

    {#if spendStore.step === 'confirm'}
      <div class="bl-msg warn" data-testid="spend-confirm">
        <p>{tp('spend.confirmQuestion', { n: up(e.micros) })}</p>
        <div class="bl-actions">
          <button class="bl-btn primary" disabled={spendStore.busy} onclick={() => spendStore.confirm()} data-testid="spend-confirm-yes">{t('spend.confirmYes')}</button>
          <button class="bl-btn quiet" disabled={spendStore.busy} onclick={() => spendStore.cancel()}>{t('spend.confirmNo')}</button>
        </div>
      </div>
    {:else}
      <div class="bl-actions">
        <button class="bl-btn" disabled={spendStore.busy || !e.fits} onclick={() => spendStore.run()} data-testid="spend-run">{spendStore.busy ? t('spend.running') : t('spend.run')}</button>
        <span class="bl-sub">{t('spend.runNote')}</span>
      </div>
    {/if}

    {#if spendStore.step === 'done' && spendStore.result}
      <p class="bl-msg ok" data-testid="spend-done">{tp('spend.done', { used: c(spendStore.result.used_micros), released: c(spendStore.result.hold.reserved_micros - spendStore.result.used_micros) })}</p>
    {:else if spendStore.step === 'refused' && spendStore.refusal}
      <p class="bl-msg warn" data-testid="spend-refused">{t(`spend.blocked.${spendStore.refusal.reason}`)}</p>
    {:else if spendStore.step === 'stale'}
      <p class="bl-msg warn" data-testid="spend-stale">{t('spend.stale')}</p>
    {:else if spendStore.step === 'error'}
      <p class="bl-msg err">{t('spend.failed')}</p>
    {/if}
  {/if}

  <details class="sp-limits" bind:open={limitsOpen}>
    <summary>{t('spend.limits')}{#if s} · {s.limits.monthly_cap_micros ? tp('spend.capShort', { n: c(s.limits.monthly_cap_micros) }) : t('spend.noCap')}{/if}</summary>
    <div class="sp-form">
      <label>{t('spend.confirmAbove')}<input type="number" min="0" bind:value={confirmAbove} /></label>
      <label>{t('spend.perOperation')}<input type="number" min="1" bind:value={perOperation} placeholder={t('spend.none')} /></label>
      <label>{t('spend.monthly')}<input type="number" min="1" bind:value={monthly} placeholder={t('spend.none')} data-testid="spend-monthly" /></label>
    </div>
    <button class="bl-btn" disabled={spendStore.busy} onclick={() => spendStore.saveLimits({ confirm_above_credits: fromInput(confirmAbove), per_operation_cap_credits: fromInput(perOperation), monthly_cap_credits: fromInput(monthly) })} data-testid="spend-save-limits">{t('spend.save')}</button>
  </details>

  <h3 class="bl-h4">{t('spend.history')}</h3>
  {#if spendStore.history.length}
    <table class="bl-table">
      <tbody>
        {#each spendStore.history as m (m.id)}
          <tr data-testid="spend-movement">
            <td>{formatDate(m.at, i18n.locale)}</td>
            <td><span class="bl-pill {tone(m.category)}">{t(`spend.cat.${m.category}`)}</span>{#if m.operation} <span class="bl-sub">{t(`spend.op.${m.operation}`)}</span>{/if}{#if m.outcome} <span class="bl-sub">· {t(`spend.outcome.${m.outcome}`)}</span>{/if}</td>
            <td class="bl-num">{c(m.micros)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}
    <p class="bl-msg info">{t('billing.history.empty')}</p>
  {/if}
</section>

<style>
  .sp-figures { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-bottom: 10px; }
  .sp-figures div { display: flex; flex-direction: column; gap: 2px; }
  .sp-figures strong { font-size: 1.05rem; }
  .sp-form { display: flex; flex-wrap: wrap; gap: 10px; margin: 6px 0; }
  .sp-form label { display: flex; flex-direction: column; gap: 3px; font-size: 0.78rem; color: var(--st-text-2); }
  .sp-form select, .sp-form input { min-width: 140px; }
  .sp-estimate { font-weight: 600; margin: 6px 0; }
  .sp-alts { list-style: none; padding: 0; margin: 4px 0 8px; display: flex; flex-direction: column; gap: 4px; }
  .sp-limits { margin: 12px 0; }
  .sp-limits summary { cursor: pointer; font-weight: 600; }
  @media (max-width: 560px) { .sp-figures { grid-template-columns: 1fr; } }
</style>
