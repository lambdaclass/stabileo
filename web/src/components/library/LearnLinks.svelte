<script lang="ts">
  import { t } from '../../lib/i18n';
  import { publicI18n } from '../../lib/i18n/store.svelte';
  import { guideUrl, workbookHref } from '../../lib/learn/links';

  let { place }: { place: 'help' | 'tutorials' | 'start' } = $props();
</script>

<a class="learn-link" href={workbookHref(publicI18n.locale)} target="_blank" rel="noopener" data-testid="{place}-exercises">{t('appShell.exercises')} ↗</a>
<a class="learn-link" href={guideUrl(publicI18n.locale)} target="_blank" rel="noopener noreferrer" data-testid="{place}-user-guide">{t('appShell.userGuide')} ↗</a>

<style>
  .learn-link { color: var(--st-accent); font-size: 0.76rem; text-decoration: none; }
  .learn-link:hover { text-decoration: underline; }
  .learn-link:focus-visible { outline: 2px solid var(--st-accent); outline-offset: 1px; }
</style>
