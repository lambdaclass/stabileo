<script lang="ts">
  import { t } from '../../../lib/i18n';
  import { works } from '../../../lib/building/works/records';
  import { worksUi } from '../../../lib/building/works/ui.svelte';
  const people = $derived(works().people);
  const roles = ['director', 'builder', 'designer', 'lab', 'inspector'] as const;
</script>

<fieldset>
  <legend>{t('works.who')}</legend>
  <input placeholder={t('works.name')} bind:value={worksUi.who.name} onchange={() => { const p = people.find((x) => x.name === worksUi.who.name); if (p) worksUi.who.role = p.role; worksUi.remember(); }} list="works-people" autocomplete="name" data-testid="who-name" />
  <select bind:value={worksUi.who.role} onchange={() => worksUi.remember()} aria-label={t('works.role')}>
    <option value="">{t('works.role')}</option>
    {#each roles as r (r)}<option value={t(`works.role.${r}`)}>{t(`works.role.${r}`)}</option>{/each}
    {#if worksUi.who.role && !roles.some((r) => t(`works.role.${r}`) === worksUi.who.role)}<option value={worksUi.who.role}>{worksUi.who.role}</option>{/if}
  </select>
  <datalist id="works-people">{#each [...new Set(people.map((p) => p.name))] as n (n)}<option value={n}></option>{/each}</datalist>
</fieldset>

<style>
  fieldset { border: none; margin: 0; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  legend { padding: 0 0 5px; font-size: 0.76rem; color: var(--st-text-2); }
</style>
