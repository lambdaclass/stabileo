<script lang="ts">
  import { i18n, t, tp } from '../../../../lib/i18n';
  import { modelStore, uiStore } from '../../../../lib/store';
  import { byRule, sayCheck, setLook, VERDICTS, type PermitReview } from '../../../../lib/building/permit/review';
  import { subjectName } from '../../../../lib/building/permit/say';
  import type { Finding, Verdict } from '../../../../lib/building/permit/rules';
  import { currentBuilding } from '../../../../lib/building/project';
  import { bimUi } from '../../../../lib/building/ui.svelte';
  import { dateSaid } from '../../../../lib/building/works/records';
  import InfoTip from '../../../InfoTip.svelte';

  let { review }: { review: PermitReview } = $props();
  const ui = bimUi.permit, code = $derived(review.code), b = $derived(currentBuilding());
  const only = $derived([...bimUi.selected][0] ?? '');
  const shown = $derived<Verdict>(ui.show || VERDICTS.find((v) => review.count[v]) || 'ok');
  const listed = $derived(review.findings.filter((f) => (only ? f.subject.uids.includes(only) : f.verdict === shown)));
  const groups = $derived(byRule(listed));
  const onlyName = $derived(only ? b.byUid.get(only)?.mark || architectureName(only) : '');
  let busy = $state(false);
  function architectureName(uid: string): string { const s = review.subjects.find((x) => x.uids.includes(uid) && (x.kind === 'room' || x.kind === 'court')); return s ? subjectName(s, b, tp) : ''; }
  function see(f: Finding) { if (f.subject.levelId) bimUi.levelId = f.subject.levelId; if (f.subject.uids.length === 1) bimUi.selected = new Set(f.subject.uids); }
  function look(uid: string) { const e = b.byUid.get(uid); if (e) bimUi.levelId = e.levelId; bimUi.selected = new Set(); }
  const ROOMS = new Set(['purpose', 'dwelling', 'storage', 'stairRoom']), NOWHERE = new Set(['ceiling', 'looks']);
  async function print() {
    busy = true;
    try { const { savePermitReport } = await import('../../../../lib/building/permit/report'); savePermitReport(review, modelStore.model.name?.trim() ?? ''); } catch (e) { uiStore.toast((e as Error).message, 'error'); } finally { busy = false; }
  }
</script>

<div class="review">
  <div class="counts" role="tablist">{#each VERDICTS as v (v)}<button class={v} role="tab" aria-selected={!only && shown === v} class:on={!only && shown === v} onclick={() => { ui.show = v; bimUi.selected = new Set(); }} data-testid="verdict-{v}"><b>{review.count[v]}</b>{t(`bim.permit.verdict.${v}`)}</button>{/each}</div>
  <div class="line"><span>{tp('bim.permit.edition', { d: dateSaid(Object.values(code.docs)[0]!.read, i18n.locale) })}<InfoTip text={t('bim.permit.about')} /></span><button onclick={print} disabled={busy} data-testid="permit-pdf">{busy ? '…' : t('bim.permit.report')}</button></div>
  {#if only}<div class="only"><strong>{onlyName}</strong><button onclick={() => (bimUi.selected = new Set())}>{t('bim.permit.seeAll')}</button></div>{/if}

  {#if shown === 'missing' && !only}
    {#each review.asks as k (k.what)}
      <article data-testid="ask-{k.what}">
        <h4>{t(`bim.permit.ask.${k.what}`)}</h4><p class="sub">{tp('bim.permit.unlocks', { n: k.count })}</p>
        {#if k.what === 'looks'}
          {#each k.windows as w (w)}<div class="look"><button class="link" onclick={() => look(w)}>{t('bim.kind.window')} {b.byUid.get(w)?.mark} · {b.levels.find((l) => l.id === b.byUid.get(w)?.levelId)?.name}</button><button onclick={() => setLook(w, 'urban')}>{t('bim.permit.looks.urban')}</button><button onclick={() => setLook(w, 'court')}>{t('bim.permit.looks.court')}</button></div>{/each}
        {:else if !NOWHERE.has(k.what)}<button onclick={() => (ui.tab = ROOMS.has(k.what) ? 'rooms' : 'lot')}>{t('bim.permit.answer')}</button>{/if}
      </article>
    {/each}
  {:else}
    {#each groups as [id, list] (id)}
      {@const src = list[0]!.rule.source}
      <article class={only ? '' : shown} data-testid="rule-{id}">
        <h4>{code.words.rules[id]}</h4><p class="sub"><a href="{code.docs[src.doc]!.url}#page={parseInt(src.page)}" target="_blank" rel="noreferrer">{code.docs[src.doc]!.title}, {src.article}</a></p>
        {#each list as f, i (i)}
          <button class="finding {f.verdict}" onclick={() => see(f)}>
            <span class="who">{subjectName(f.subject, b, tp)}{#if only}<em>{t(`bim.permit.verdict.${f.verdict}`)}</em>{/if}</span>
            {#if f.why}<span class="why">{code.words.person[f.why]}</span>{/if}
            {#each f.checks.filter((c) => f.verdict === 'ok' || c.verdict !== 'ok') as c, k (k)}{@const s = sayCheck(c)}{#if s.value}<span class="check"><span>{code.words.measures[c.as]}</span><b>{s.value}</b><span class="lim">{s.limits.map((l) => tp(`bim.permit.${l.kind}`, { v: l.text })).join(' · ')}</span></span>{/if}{/each}
            {#if f.verdict === 'missing'}<span class="why">{f.missing.map((m) => t(`bim.permit.ask.${m}`)).join(' · ')}</span>{/if}
          </button>
        {/each}
      </article>
    {:else}<p class="sub">{t('bim.permit.nothing')}</p>{/each}
  {/if}
</div>

<style>
  .review { display: flex; flex-direction: column; gap: 10px; font-size: 0.79rem; }
  .counts { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
  .counts button { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; height: auto; padding: 7px 8px; font-size: 0.68rem; line-height: 1.25; text-align: left; color: var(--st-text-2); border-top: 3px solid var(--tone); } .counts b { font-size: 1.15rem; color: var(--st-text); font-variant-numeric: tabular-nums; } .counts .on { background: var(--st-selected-bg); color: var(--st-text); }
  .ok { --tone: var(--st-ok); } .fail { --tone: var(--st-danger); } .missing { --tone: var(--st-warn); } .person { --tone: var(--st-info); }
  .line, .only { display: flex; justify-content: space-between; align-items: center; gap: 8px; color: var(--st-text-2); } .only { padding: 6px 9px; background: var(--st-selected-bg); border-radius: var(--st-radius); color: var(--st-text); }
  button { min-height: 30px; padding: 4px 10px; font: inherit; color: var(--st-text); background: var(--st-surface-3); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); cursor: pointer; } button:hover { border-color: var(--st-interactive); } button:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
  article { padding-top: 10px; border-top: 1px solid var(--st-hair); } h4 { margin: 0; font-size: 0.82rem; } .sub { margin: 2px 0 7px; color: var(--st-text-2); font-size: 0.73rem; } .sub a { color: inherit; }
  .finding { display: flex; flex-direction: column; gap: 3px; width: 100%; margin-top: 5px; padding: 7px 10px; text-align: left; border: none; border-left: 3px solid var(--tone); border-radius: 0 var(--st-radius) var(--st-radius) 0; background: var(--st-surface-2); }
  .who { font-weight: 600; display: flex; justify-content: space-between; } em { font-style: normal; font-weight: 400; color: var(--tone); } .why { color: var(--st-text-2); }
  .check { display: grid; grid-template-columns: 1fr auto; gap: 1px 8px; font-variant-numeric: tabular-nums; } .lim { grid-column: 1 / -1; color: var(--st-text-2); font-size: 0.72rem; }
  .look { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; } .link { flex: 1 1 100%; text-align: left; border: none; background: none; padding: 0; font-weight: 600; min-height: 22px; }
  @media (max-width: 767px) { button { min-height: 44px; } .link { min-height: 32px; } }
</style>
