<script lang="ts">
  import { onDestroy } from 'svelte';
  import { t, tp } from '../../../lib/i18n';
  import { uiStore } from '../../../lib/store';
  import { worksUi } from '../../../lib/building/works/ui.svelte';
  import { walkData } from '../../../lib/building/walk/marks';
  import { MOST_PAGES, readPlanFile } from '../../../lib/building/walk/page-file';
  import { addPlans, draftOf, latest, nextLabel, type PageDraft } from '../../../lib/building/walk/plans';

  let { onsaved }: { onsaved: (ids: string[]) => void } = $props();
  const plans = $derived(walkData().plans);
  let list = $state.raw<PageDraft[]>([]), busy = $state(''), wrong = $state.raw<{ at: number; problem: string } | null>(null);
  async function read(e: Event & { currentTarget: HTMLInputElement }) {
    const files = [...(e.currentTarget.files ?? [])]; e.currentTarget.value = '';
    for (const f of files) {
      busy = f.name;
      try {
        const { pages, total } = await readPlanFile(f, (n, of) => (busy = `${f.name} · ${n} / ${of}`));
        list = [...list, ...pages.map((p) => draftOf(p))];
        if (total > pages.length) uiStore.toast(tp('works.plans.tooMany', { n: MOST_PAGES, of: total }), 'error');
      } catch { uiStore.toast(tp('works.plans.unread', { f: f.name }), 'error'); }
    }
    busy = '';
  }
  const set = (i: number, patch: Partial<PageDraft>) => { wrong = null; list = list.map((x, k) => (k === i ? { ...x, ...patch } : x)); };
  function of(i: number, id: string) { const p = plans.find((x) => x.id === id); const { of: _o, ...rest } = list[i]!; wrong = null; list = list.map((x, k) => (k !== i ? x : p ? { ...rest, of: p.id, number: p.number, title: p.title, label: nextLabel(latest(p).label) } : { ...rest, number: rest.read.number, title: rest.read.name, label: 'A' })); }
  const out = (i: number) => { URL.revokeObjectURL(list[i]!.read.url); list = list.filter((_, k) => k !== i); wrong = null; };
  async function save(e: SubmitEvent) {
    e.preventDefault(); busy = '…';
    const r = await addPlans(list, worksUi.who); busy = '';
    if ('problem' in r) { wrong = r; uiStore.toast(t(`works.plansRefused.${r.problem}`), 'error'); return; }
    onsaved(r.ids);
  }
  onDestroy(() => { for (const x of list) URL.revokeObjectURL(x.read.url); });
</script>

<form onsubmit={save} data-testid="plans-form">
  <label class="drop"><input type="file" accept=".pdf,application/pdf,image/png,image/jpeg,image/webp" multiple onchange={read} disabled={!!busy} data-testid="plans-file" /><b>{t('works.plans.choose')}</b><span>{t('works.plans.chooseTip')}</span></label>
  {#if busy}<p class="sub" role="status">{busy}</p>{/if}
  {#each list as x, i (x.read.url)}
    <div class="card" class:wrong={wrong?.at === i} data-testid="plan-draft">
      <div class="top"><img src={x.read.url} alt="" /><div>
        {#if plans.length}<label>{t('works.plans.is')}<select value={x.of ?? ''} onchange={(e) => of(i, e.currentTarget.value)} data-testid="draft-of"><option value="">{t('works.plans.new')}</option>{#each plans as p (p.id)}<option value={p.id}>{tp('works.plans.versionOf', { p: [p.number, p.title].filter(Boolean).join(' · ') })}</option>{/each}</select></label>{/if}
        {#if !x.of}<div class="two"><label>{t('works.sheets.number')}<input value={x.number} oninput={(e) => set(i, { number: e.currentTarget.value })} data-testid="draft-number" /></label><label>{t('works.title')}<input value={x.title} oninput={(e) => set(i, { title: e.currentTarget.value })} data-testid="draft-title" /></label></div>{/if}
        <div class="two"><label>{t('works.plans.version')}<input value={x.label} oninput={(e) => set(i, { label: e.currentTarget.value })} maxlength="12" data-testid="draft-label" /></label><label>{t('works.date')}<input type="date" value={x.date} oninput={(e) => set(i, { date: e.currentTarget.value })} /></label></div>
        <button type="button" class="link" onclick={() => out(i)}>{t('works.plans.leaveOut')}</button>
      </div></div>
      {#if wrong?.at === i}<p class="warn">{t(`works.plansRefused.${wrong.problem}`)}</p>{/if}
    </div>
  {/each}
  {#if list.length}<button class="go" disabled={!!busy} data-testid="plans-save">{tp('works.plans.save', { n: list.length })}</button>{/if}
  <p class="sub">{t('works.files.here')}</p>
</form>

<style>
  .drop { position: relative; align-items: center; text-align: center; padding: 22px 14px; border: 2px dashed var(--st-hair-strong); border-radius: var(--st-radius-lg); cursor: pointer; } .drop b { color: var(--st-text); font-size: 0.9rem; } .drop span { display: block !important; } .drop input { position: absolute; inset: 0; width: 100% !important; height: 100%; opacity: 0; cursor: pointer; } .drop:focus-within { border-color: var(--st-interactive); }
  .top { display: grid; grid-template-columns: 92px 1fr; gap: 11px; align-items: start; } .top > div { display: grid; gap: 8px; min-width: 0; } img { width: 92px; max-height: 130px; object-fit: contain; background: white; border: 1px solid var(--st-hair); } .wrong { border-color: var(--st-danger) !important; }
</style>
