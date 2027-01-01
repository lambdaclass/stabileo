<script lang="ts">
  import { t } from '../../../lib/i18n';
  import { uiStore } from '../../../lib/store';
  import { recordProgress, today } from '../../../lib/building/works/records';
  import { worksUi } from '../../../lib/building/works/ui.svelte';
  import ElementChips from './ElementChips.svelte';
  import WhoField from './WhoField.svelte';
  let { onsaved }: { onsaved: (id: string) => void } = $props();
  let date = $state(today()), note = $state('');
  function save(state: 'started' | 'done') {
    const r = recordProgress({ elements: [...worksUi.selected], date, state, note }, worksUi.who);
    if ('problem' in r) { uiStore.toast(t(`works.refused.${r.problem}`), 'error'); return; }
    worksUi.remember(); onsaved(r.id);
  }
</script>
<form onsubmit={(e) => e.preventDefault()} data-testid="progress-form">
  <p class="lb">{t('works.elements')}</p>
  <ElementChips />
  <label>{t('works.date')}<input type="date" bind:value={date} max={today()} required /></label>
  <label>{t('works.note')}<textarea rows="2" bind:value={note}></textarea></label>
  <WhoField />
  <div class="two"><button type="button" onclick={() => save('started')}>{t('works.markStarted')}</button><button type="button" class="go" onclick={() => save('done')} data-testid="progress-done">{t('works.markDone')}</button></div>
</form>
