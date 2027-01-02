<script lang="ts">
  import { t } from '../../../lib/i18n';
  import { uiStore } from '../../../lib/store';
  import { walkData } from '../../../lib/building/walk/marks';
  import { renamePlan } from '../../../lib/building/walk/plans';

  let { id, onsaved }: { id: string; onsaved: () => void } = $props();
  const was = walkData().plans.find((p) => p.id === id);
  let number = $state(was?.number ?? ''), title = $state(was?.title ?? '');
  function save(e: SubmitEvent) { e.preventDefault(); if (renamePlan(id, number, title)) onsaved(); else uiStore.toast(t('works.plansRefused.taken'), 'error'); }
</script>

<form onsubmit={save}><label>{t('works.sheets.number')}<input bind:value={number} /></label><label>{t('works.title')}<input bind:value={title} required /></label><button class="go">{t('works.save')}</button></form>
