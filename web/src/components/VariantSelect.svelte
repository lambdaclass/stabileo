<script lang="ts">
  import LocaleSelect from './LocaleSelect.svelte';
  import { t } from '../lib/i18n';
  import { i18n, setVariant } from '../lib/i18n/store.svelte';
  import { baseVariant, findVariant, variantLabel, variantsFor } from '../lib/i18n/variants/registry';

  interface Props {
    drop?: 'down' | 'up';
    testid?: string;
  }

  let { drop = 'down', testid = 'variant-select' }: Props = $props();

  const options = $derived(variantsFor(i18n.locale).map((v) => v.id));
  const value = $derived(findVariant(i18n.variant)?.locale === i18n.locale ? i18n.variant : (baseVariant(i18n.locale)?.id ?? ''));

  function short(id: string): string {
    const v = findVariant(id);
    return v ? variantLabel(v, i18n.locale) : id;
  }

  function label(id: string): string {
    const isBase = id === baseVariant(i18n.locale)?.id;
    return isBase ? `${short(id)} (${t('app.languageVariantDefault')})` : short(id);
  }
</script>

{#if options.length > 1}
  <LocaleSelect {value} {options} {label} valueLabel={short} {drop} onChange={setVariant} ariaLabel={t('app.languageVariant')} {testid} />
{/if}
