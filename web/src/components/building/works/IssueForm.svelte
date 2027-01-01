<script lang="ts">
  import { t } from '../../../lib/i18n';
  import { uiStore } from '../../../lib/store';
  import { recordIssue } from '../../../lib/building/works/records';
  import type { IssueKind } from '../../../lib/building/works/types';
  import { worksUi } from '../../../lib/building/works/ui.svelte';
  import ElementChips from './ElementChips.svelte';
  import WhoField from './WhoField.svelte';

  let { onsaved }: { onsaved: (id: string) => void } = $props();
  let kind = $state<IssueKind>('query'), title = $state(''), text = $state(''), to = $state(''), due = $state(''), blocks = $state(false);
  function save(e: SubmitEvent) {
    e.preventDefault();
    const r = recordIssue({ kind, title, text, to, due, elements: [...worksUi.selected], blocks }, worksUi.who);
    if ('problem' in r) { uiStore.toast(t(`works.refused.${r.problem}`), 'error'); return; }
    worksUi.remember(); onsaved(r.id);
  }
</script>

<form onsubmit={save} data-testid="issue-form">
  <div class="seg3" role="radiogroup" aria-label={t('works.kind')}>{#each ['query', 'order', 'request'] as const as k (k)}<button type="button" role="radio" aria-checked={kind === k} class:on={kind === k} onclick={() => (kind = k)}>{t(`works.kind.${k}`)}</button>{/each}</div>
  <p class="sub">{t(`works.kindTip.${kind}`)}</p>
  <p class="lb">{t('works.elements')}</p>
  <ElementChips />
  <label>{t('works.title')}<input bind:value={title} required data-testid="issue-title" /></label>
  <label>{t('works.detail')}<textarea rows="4" bind:value={text} data-testid="issue-text"></textarea></label>
  <div class="two"><label>{t('works.to')}<input bind:value={to} /></label><label>{t('works.due')}<input type="date" bind:value={due} /></label></div>
  <label class="ck"><input type="checkbox" bind:checked={blocks} />{t('works.blocks')}</label>
  <WhoField />
  <button class="go" data-testid="issue-save">{t('works.send')}</button>
</form>

<style>
  .seg3 { display: flex; } .seg3 button { flex: 1; border-radius: 0; } .seg3 button + button { border-left: none; }
  .on { background: var(--st-selected-bg); color: var(--st-accent); font-weight: 600; }
</style>
