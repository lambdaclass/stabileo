<script lang="ts">
  import { i18n, t, tp } from '../../../lib/i18n';
  import { uiStore } from '../../../lib/store';
  import { works } from '../../../lib/building/works/records';
  import { currentSchedule, setBaseline } from '../../../lib/building/works/schedule';
  import { worksUi } from '../../../lib/building/works/ui.svelte';
  import WhoField from './WhoField.svelte';
  let { onsaved }: { onsaved: () => void } = $props();
  const d = $derived(works()), plan = $derived(currentSchedule());
  const date = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(i18n.locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
  function agree() {
    const p = setBaseline(worksUi.who);
    if (p) { uiStore.toast(t(`works.refused.${p}`), 'error'); return; }
    worksUi.remember(); uiStore.toast(t('works.plan.agreedDone'), 'success'); onsaved();
  }
</script>

<p class="sub">{t('works.plan.agreeText')}</p>
{#if plan}<dl><dt>{t('works.plan.phases')}</dt><dd>{plan.rows.length}</dd><dt>{t('works.plan.start')}</dt><dd>{date(plan.rows[0]!.phase.start)}</dd><dt>{t('works.plan.end')}</dt><dd>{date(plan.end)}</dd></dl>{/if}
{#if d.baseline}<p class="warn">{tp('works.plan.agreeAsk', { d: date(d.baseline.at) })}</p>{/if}
<WhoField />
<button class="go" onclick={agree} data-testid="agree-save">{t('works.plan.agree')}</button>
