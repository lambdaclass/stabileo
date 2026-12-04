<script lang="ts">
  import { t } from '../../../lib/i18n';
  import { bridgeUi } from '../../../lib/store/bridge.svelte';
</script>

<label class="pk-check bdt"><input type="checkbox" checked={bridgeUi.dims} onchange={(e) => bridgeUi.setDims(e.currentTarget.checked)} data-testid="bridge-dims" /> {t('bridge.dims')}</label>

<style>
  .bdt { font-size: 0.64rem; color: var(--st-text-2); margin-left: auto; }
</style>
