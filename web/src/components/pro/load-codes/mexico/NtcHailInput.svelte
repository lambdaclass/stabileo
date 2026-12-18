<script lang="ts">
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import { HAIL_HEIGHT } from '../../../../lib/codes/mexico/ntc-hail';

  let { value: _value }: CodeInputProps<Record<string, never>> = $props();
</script>

<div class="al-sub" data-testid="ntc-hail-input">
  <span class="al-sub-title">{t('loads.ntc.hail.title')}</span>
  <p class="pk-hint" data-testid="ntc-hail-summary">{tp('loads.ntc.hail.summary', { a: HAIL_HEIGHT.A, b: HAIL_HEIGHT.B, temporary: HAIL_HEIGHT.temporary })}</p>
</div>
