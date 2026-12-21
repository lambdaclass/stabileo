<script lang="ts">
  import './billing.css';
  import { t, tp, i18n } from '../../lib/i18n';
  import { billingStore } from '../../lib/billing/store.svelte';
  import { formatCredits, formatDate, formatMoney } from '../../lib/billing/format';

  const c = (micros: number) => formatCredits(Math.abs(micros), i18n.locale);
  const d = (iso: string | null) => formatDate(iso, i18n.locale);
  function productName(key: string | null): string {
    const product = billingStore.products.find((p) => p.key === key);
    if (product?.kind === 'credit_pack' && product.price) return tp('billing.creditsPack', { n: product.price.credits.toLocaleString(i18n.locale) });
    return product?.name ?? key ?? '';
  }
</script>

<section data-testid="billing-history">
  <h3 class="bl-h4">{t('billing.history.purchases')}</h3>
  {#if billingStore.transactions.length}
    <table class="bl-table">
      <thead>
        <tr><th scope="col">{t('billing.col.date')}</th><th scope="col">{t('billing.col.item')}</th><th scope="col" class="bl-num">{t('billing.col.amount')}</th><th scope="col" class="bl-num">{t('billing.col.receipt')}</th></tr>
      </thead>
      <tbody>
        {#each billingStore.transactions as txn (txn.id)}
          <tr data-testid="billing-purchase">
            <td>{d(txn.billed_at ?? txn.inserted_at)}</td>
            <td>{productName(txn.product)}{#if txn.refunded_amount > 0 && txn.currency}<br /><span class="bl-sub">{tp('billing.refunded', { amount: formatMoney(txn.refunded_amount, txn.currency, i18n.locale) })}</span>{/if}</td>
            <td class="bl-num">{txn.currency ? formatMoney(txn.total, txn.currency, i18n.locale) : ''}</td>
            <td class="bl-num">{#if txn.status === 'completed'}<button class="bl-btn quiet" onclick={() => billingStore.openReceipt(txn.id)}>{t('billing.receipt')}</button>{/if}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}
    <p class="bl-msg info">{t('billing.history.empty')}</p>
  {/if}

  <h3 class="bl-h4">{t('billing.history.credits')}</h3>
  {#if billingStore.credits.length}
    <table class="bl-table">
      <thead>
        <tr><th scope="col">{t('billing.col.date')}</th><th scope="col">{t('billing.col.movement')}</th><th scope="col" class="bl-num">{t('billing.col.change')}</th><th scope="col" class="bl-num bl-hide-sm">{t('billing.col.balance')}</th></tr>
      </thead>
      <tbody>
        {#each billingStore.credits as entry (entry.id)}
          <tr data-testid="billing-credit-entry">
            <td>{d(entry.inserted_at)}</td>
            <td>{t(`billing.kind.${entry.kind}`)}</td>
            <td class="bl-num" class:neg={entry.amount_micros < 0}>{entry.amount_micros < 0 ? '−' : '+'}{c(entry.amount_micros)}</td>
            <td class="bl-num bl-hide-sm bl-sub">{formatCredits(entry.balance_after_micros, i18n.locale)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}
    <p class="bl-msg info">{t('billing.history.empty')}</p>
  {/if}
</section>

<style>
  .neg { color: var(--st-text-2); }
</style>
