<script lang="ts">
  import './billing.css';
  import { t } from '../../lib/i18n';
  import '../../lib/billing/i18n';
</script>

<a class="bpl" href="/app/basic?billing=plans" data-testid="billing-pricing-link">{t('billing.seePlans')}</a>

<style>
  .bpl { display: inline-block; margin-top: 12px; color: var(--st-interactive, var(--st-accent)); font-weight: 600; text-decoration: underline; }
</style>
