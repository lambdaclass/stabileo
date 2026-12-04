<script lang="ts">
  import { t } from '../../lib/i18n';
  import { CATALOGUE_REGIONS, type CatalogueScope } from '../../lib/profiles/catalogue-scope';

  interface Props {
    value: CatalogueScope;
    codes: readonly { id: string; label: string }[];
    onchange: (scope: CatalogueScope) => void;
    testid?: string;
  }
  const { value, codes, onchange, testid = 'catalogue-scope' }: Props = $props();
</script>

<label class="scope">
  <span class="scope-k">{t('cat.scope.label')}</span>
  <select
    {value}
    onchange={(e) => onchange(e.currentTarget.value as CatalogueScope)}
    data-testid={testid}
  >
    <option value="all">{t('cat.scope.all')}</option>
    <optgroup label={t('cat.scope.byCode')}>
      {#each codes as c (c.id)}
        <option value="code:{c.id}">{c.label}</option>
      {/each}
    </optgroup>
    <optgroup label={t('cat.scope.byRegion')}>
      {#each CATALOGUE_REGIONS as r (r.id)}
        <option value="region:{r.id}">{t(`cat.region.${r.id}`)}</option>
      {/each}
    </optgroup>
  </select>
</label>

<style>
  .scope { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  .scope-k {
    font-size: 0.62rem; letter-spacing: 0.06em; text-transform: uppercase; color: var(--st-text-3);
  }
  select {
    width: 100%; min-width: 0; height: 32px; padding: 0 8px;
    background: var(--st-bg); color: var(--st-text);
    border: 1px solid var(--st-hair); border-radius: 4px; font-size: 0.78rem; cursor: pointer;
  }
  select:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
</style>
