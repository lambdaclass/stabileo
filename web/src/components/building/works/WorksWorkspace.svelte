<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { i18n, t, tp } from '../../../lib/i18n';
  import { historyStore, modelStore, uiStore } from '../../../lib/store';
  import { downloadText } from '../../../lib/store/file';
  import { unitQ } from '../../../lib/store/display-units.svelte';
  import { figure, saySize, sayStress, sayVolume } from '../../../lib/building/format';
  import { csv } from '../../../lib/building/quantities';
  import { currentBuilding, startBuilding } from '../../../lib/building/project';
  import { storeyDrawing } from '../../../lib/building/views';
  import { buildingMode } from '../../../lib/building/mode.svelte';
  import { today, works } from '../../../lib/building/works/records';
  import { STATES, inForce, statusOf, type ElementState } from '../../../lib/building/works/state';
  import { concretingReport } from '../../../lib/building/works/report';
  import { STATE_COLOUR, worksUi, type Panel, type WorksView } from '../../../lib/building/works/ui.svelte';
  import BuildingPlan from '../BuildingPlan.svelte';
  import BuildingSpace from '../BuildingSpace.svelte';
  import ModeBar from '../ModeBar.svelte';
  import { saveListings } from '../../../lib/building/works/export-listings';
  import { LISTINGS, gist, inLocale, measureListing, worksListing, type WorksListing } from '../../../lib/building/works/listings';
  import { currentSchedule } from '../../../lib/building/works/schedule';
  import type { Measure } from '../../../lib/building/works/types';
  import AgreeForm from './AgreeForm.svelte';
  import AssignForm from './AssignForm.svelte';
  import CriterionForm from './CriterionForm.svelte';
  import DayForm from './DayForm.svelte';
  import ElementPanel from './ElementPanel.svelte';
  import IssueForm from './IssueForm.svelte';
  import SheetsView from './SheetsView.svelte';
  import MeasuresView from './MeasuresView.svelte';
  import PhaseForm from './PhaseForm.svelte';
  import PourForm from './PourForm.svelte';
  import ProgressForm from './ProgressForm.svelte';
  import RebarForm from './RebarForm.svelte';
  import RecordPanel from './RecordPanel.svelte';
  import ScheduleView from './ScheduleView.svelte';
  import { marksOf, openWalk, startWalk, walkData } from '../../../lib/building/walk/marks';
  import { refusal } from '../../../lib/building/walk/say';
  import ReportForm from '../walk/ReportForm.svelte';
  import MarkPanel from '../walk/MarkPanel.svelte';
  import MarksView from '../walk/MarksView.svelte';
  import PlanNameForm from '../walk/PlanNameForm.svelte';
  import PlansForm from '../walk/PlansForm.svelte';
  import WalkPanel from '../walk/WalkPanel.svelte';
  import WhoField from './WhoField.svelte';
  import TestForm from './TestForm.svelte';
  import WorksBoard from './WorksBoard.svelte';

  const b = $derived(currentBuilding()), d = $derived(works());
  const ready = $derived(b.levels.length > 1 && b.elements.length > 0);
  const site = $derived(walkData()), walk = $derived(openWalk(site));
  const without = $derived(!ready && (site.plans.length > 0 || worksUi.view === 'sheets' || worksUi.view === 'marks'));
  const VIEWS = $derived<WorksView[]>(ready ? ['board', 'sheets', 'marks', 'schedule', 'plan', 'space', 'measures', 'records'] : ['sheets', 'marks']);
  $effect(() => { if (without && !VIEWS.includes(worksUi.view)) worksUi.view = 'sheets'; });
  let asking = $state(false);
  /** Opens the round. It takes the name of who walks once, and then goes to the drawings. */
  function begin() {
    if (!walk) {
      if (!worksUi.who.name.trim()) { asking = true; worksUi.panel = null; return; }
      const r = startWalk(worksUi.who);
      if ('problem' in r) { uiStore.toast(refusal(r.problem), 'error'); return; }
      worksUi.remember(); asking = false;
    }
    worksUi.markTool = 'pin';
    if (worksUi.view !== 'sheets') { worksUi.view = 'sheets'; worksUi.panel = null; }
  }
  const status = $derived(worksUi.view === 'plan' || worksUi.view === 'space' ? new Map(b.elements.filter((e) => e.kind !== 'room' && !e.opening).map((e) => [e.uid, statusOf(e.uid, d, b, today()).state])) : new Map<string, ElementState>());
  const paint = (uid: string) => { const s = status.get(uid); return s ? STATE_COLOUR[s] : undefined; };
  const drawing = $derived(storeyDrawing(b, worksUi.levelId));
  const solids = $derived(b.elements.filter((e) => e.kind !== 'room' && !e.opening));
  const counts = $derived.by(() => { const m = new Map<ElementState, number>(); for (const s of status.values()) m.set(s, (m.get(s) ?? 0) + 1); return m; });
  let menu = $state(false), kind = $state('');
  const list = $derived([...d.records].reverse().filter((r) => !kind || r.kind === kind));
  const live = $derived(new Set(inForce(d.records, d.withdrawn).map((r) => r.id)));
  const date = (iso: string) => new Date(iso.length > 10 ? iso : `${iso}T12:00:00`).toLocaleDateString(i18n.locale, { day: '2-digit', month: '2-digit', year: 'numeric' });

  $effect(() => { if (ready && !b.levels.some((l) => l.id === worksUi.levelId)) worksUi.levelId = b.levels[0]!.id; });
  const index = $derived(b.levels.findIndex((l) => l.id === worksUi.levelId));
  const next = $derived(b.levels[index + 1]);
  const turn = (k: 1 | -1) => { const l = b.levels[index + k]; if (l) worksUi.levelId = l.id; };
  const go = (p: Panel | null) => { worksUi.panel = p; };
  const back = (id: string) => go({ kind: 'record', id });
  const title = $derived.by(() => {
    const p = worksUi.panel;
    if (!p) return '';
    if (p.kind === 'element') { const e = b.byUid.get(p.uid); return e ? `${t(`bim.kind.${e.kind}`)} ${e.mark}` : ''; }
    if (p.kind === 'record') { const r = d.records.find((x) => x.id === p.id); return r ? tp(`works.recordN.${r.kind}`, { n: r.number }) : ''; }
    if (p.kind === 'mark') { const m = site.marks.find((x) => x.id === p.id); return m ? tp('works.mark.n', { n: m.number }) : ''; }
    if (p.kind === 'walk') { const w = site.walks.find((x) => x.id === p.id); return w ? tp('works.walk.n', { n: w.number }) : ''; }
    return t(`works.panel.${p.kind}`);
  });
  const pickState = (s: ElementState) => { worksUi.many = true; worksUi.panel = null; const level = worksUi.view === 'plan' ? new Set(drawing.areas.map((a) => a.uid)) : null; worksUi.pick([...status].filter(([u, x]) => x === s && (!level || level.has(u))).map(([u]) => u)); };

  const fileName = () => (modelStore.model.name || 'project').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'project';
  function report() {
    menu = false;
    downloadText(concretingReport(d, b, { project: modelStore.model.name || t('tabBar.newStructure'), tr: tp, locale: i18n.locale, volume: sayVolume, length: saySize, stress: sayStress, date }), `${fileName()}-${t('works.reportFile')}.html`, 'text/html');
  }
  function table() {
    menu = false;
    const rows = b.elements.filter((e) => e.kind !== 'room' && !e.opening).map((e) => { const s = statusOf(e.uid, d, b, today()), p = s.pours.at(-1); return [t(`bim.kind.${e.kind}`), e.mark, b.levels.find((l) => l.id === e.levelId)?.name ?? '', t(`works.state.${s.state}`), p?.date ?? '', p?.deliveries.map((x) => x.ticket).join(' ') ?? '', s.samples.map((x) => x.mark).join(' '), s.samples.map((x) => (x.status.result ? figure(x.status.result.mean, 'stress', 1) : '')).join(' '), s.changed ? t(`works.change.${s.changed}`) : '']; });
    downloadText(csv([t('bim.kindLabel'), t('bim.mark'), t('bim.level'), t('works.state'), t('works.date'), t('works.ticket'), t('works.samples'), `${t('works.result')} (${unitQ('stress')})`, t('works.board.changed')], rows, i18n.locale), `${fileName()}-${t('works.tableFile')}.csv`, 'text/csv');
  }

  let busy = $state(false);
  async function example() {
    busy = true;
    try { const { exampleWorks } = await import('../../../lib/building/examples'); await tick(); exampleWorks(tp); worksUi.view = 'board'; worksUi.pick([]); worksUi.panel = null; }
    finally { busy = false; }
  }
  const words = { tr: tp, date, get today() { return today(); } };
  const printed = { ...words, get today() { return today(); }, figures: (s: string) => inLocale(i18n.locale)(s) };
  const project = () => modelStore.model.name || t('tabBar.newStructure');
  function write(ids: readonly WorksListing[], file: string, format: 'pdf' | 'xlsx') {
    menu = false;
    const plan = currentSchedule();
    void saveListings(`${fileName()}-${t(`works.file.${file}`)}`, ids.map((id) => worksListing(id, d, b, plan, printed)), format, { title: t(`works.list.${ids[0]!}`), project: project(), locale: i18n.locale });
  }
  const writeMeasure = (m: Measure, format: 'pdf' | 'xlsx') => void saveListings(`${fileName()}-${t('works.file.measure')}-${m.number}`, [measureListing(m, printed)], format, { title: tp('works.recordN.measure', { n: m.number }), project: project(), locale: i18n.locale });

  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, select, textarea')) return;
      const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
      if (mod && (k === 'z' || k === 'y')) { e.preventDefault(); e.stopPropagation(); if (k === 'y' || e.shiftKey) historyStore.redo(); else historyStore.undo(); return; }
      if (e.key === 'Escape') { if (menu) menu = false; else if (worksUi.panel) go(null); else if (worksUi.selected.size) worksUi.pick([]); else return; e.stopPropagation(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });
</script>

<ModeBar mode="works">
  {#if ready || without}
    <div class="seg" role="tablist" aria-label={t('bim.views')}>{#each VIEWS as v (v)}<button role="tab" aria-selected={worksUi.view === v} class:on={worksUi.view === v} onclick={() => (worksUi.view = v)} data-testid="works-view-{v}">{t(`works.view.${v}`)}</button>{/each}</div>
    <div class="grow"></div>
    {#if ready}<div class="menu">
      <button class="main" onclick={() => (menu = !menu)} aria-expanded={menu} aria-label={t('bim.actions')} data-testid="works-menu"><span class="long">{t('bim.actions')} ▾</span><span class="short" aria-hidden="true">⋯</span></button>
      {#if menu}<div class="pop" role="menu">
        <button role="menuitem" onclick={() => { menu = false; go({ kind: 'issue' }); }}>{t('works.act.issue')}</button>
        <button role="menuitem" onclick={() => { menu = false; go({ kind: 'day' }); }} data-testid="menu-day">{t('works.panel.day')}</button>
        <hr />
        <button role="menuitem" onclick={() => { menu = false; go({ kind: 'report' }); }} data-testid="menu-report">{t('works.panel.report')}</button>
        <button role="menuitem" onclick={() => write(['log'], 'log', 'pdf')} data-testid="log-pdf">{t('works.list.log')} (PDF)</button>
        <button role="menuitem" onclick={() => write(LISTINGS, 'dossier', 'pdf')} data-testid="dossier-pdf">{t('works.dossier')} (PDF)</button>
        <button role="menuitem" onclick={() => write(LISTINGS, 'dossier', 'xlsx')} data-testid="dossier-xlsx">{t('works.dossier')} (XLSX)</button>
        <button role="menuitem" onclick={report} data-testid="works-report">{t('works.exportReport')}</button>
        <button role="menuitem" onclick={table}>{t('works.exportTable')}</button>
        <hr />
        <button role="menuitem" onclick={() => { menu = false; go({ kind: 'criterion' }); }}>{t('works.panel.criterion')}</button>
      </div>{/if}
    </div>{/if}
  {/if}
</ModeBar>
{#if walk}<div class="round" data-testid="walk-bar"><i></i><span>{tp('works.walk.on', { n: walk.number, m: marksOf(walk.id, site).length })}</span><button onclick={() => go({ kind: 'walk', id: walk.id })} data-testid="walk-open">{t('works.walk.review')}</button></div>{/if}
{#if asking}<form class="round wf" onsubmit={(e) => { e.preventDefault(); begin(); }} data-testid="walk-who"><WhoField /><button class="go" data-testid="walk-who-go">{t('works.walk.start')}</button></form>{/if}

{#if !ready && !without}
  <div class="none">
    <div><h2>{t('works.startTitle')}</h2><p>{t(b.elements.length ? 'works.startLevels' : 'works.startText')}</p>
      {#if b.elements.length || modelStore.elements.size}<button class="go" onclick={() => startBuilding({ storeys: 1, height: 3, baseName: t('bim.groundFloor'), storeyName: (n) => tp('bim.storeyN', { n }) }, t)} data-testid="works-begin">{t('bim.begin')}</button>
      {:else}<button class="go" onclick={() => buildingMode.enter('bim')}>{t('works.goDraw')}</button>{/if}
      <button onclick={() => { worksUi.view = 'sheets'; go({ kind: 'plans' }); }} data-testid="works-plans">{t('works.plans.add')}</button>
      <button onclick={example} disabled={busy} data-testid="works-example">{busy ? '…' : t('works.example.open')}</button>
    </div>
  </div>
{:else}
  <div class="body" class:paneled={!!worksUi.panel}>
    <div class="centre">
      {#if worksUi.view === 'board'}<WorksBoard {go} />
      {:else if worksUi.view === 'schedule'}<div class="fill wf"><ScheduleView {go} save={(f) => write(['schedule'], 'schedule', f)} /></div>
      {:else if worksUi.view === 'measures'}<div class="fill wf"><MeasuresView {go} save={writeMeasure} /></div>
      {:else if worksUi.view === 'sheets'}<div class="fill wf"><SheetsView {go} {begin} /></div>
      {:else if worksUi.view === 'marks'}<div class="fill wf"><MarksView {go} {begin} /></div>
      {:else if worksUi.view === 'records'}
        <div class="list">
          <div class="strip"><select bind:value={kind} aria-label={t('works.kind')}><option value="">{t('works.allKinds')}</option>{#each ['day', 'pour', 'rebar', 'query', 'order', 'request', 'progress', 'measure'] as k (k)}<option value={k}>{t(`works.kinds.${k}`)}</option>{/each}</select><button onclick={() => go({ kind: 'day' })} data-testid="new-day">{t('works.panel.day')}</button></div>
          <div class="scroll">
            {#each list as r (r.id)}<button class="line" class:off={!live.has(r.id)} onclick={() => back(r.id)} data-testid="record-row"><span>{tp(`works.recordN.${r.kind}`, { n: r.number })}<small class="gist">{gist(r, d, words)}</small></span><em>{live.has(r.id) ? date('date' in r ? r.date : r.at) : t('works.notInForce')}</em></button>{/each}
            {#if !list.length}<p class="sub">{t('works.noRecords')}</p>{/if}
          </div>
        </div>
      {:else}
        <div class="strip">
          {#if worksUi.view === 'plan'}<div class="level"><button class="ic" onclick={() => turn(-1)} disabled={index <= 0} aria-label={t('bim.levelDown')}>▾</button><select bind:value={worksUi.levelId} aria-label={t('bim.level')} data-testid="works-level">{#each b.levels as l, i (l.id)}<option value={l.id}>{l.name}{b.levels[i + 1] ? ` → ${b.levels[i + 1]!.name}` : ''}</option>{/each}</select><button class="ic" onclick={() => turn(1)} disabled={!next} aria-label={t('bim.levelUp')}>▴</button></div>{/if}
          <label class="ck"><input type="checkbox" bind:checked={worksUi.many} onchange={() => { if (!worksUi.many) worksUi.pick([]); }} data-testid="works-many" />{t('works.many')}</label>
        </div>
        <div class="legend">{#each STATES.filter((s) => counts.get(s)) as s (s)}<button onclick={() => pickState(s)} title={t('works.pickThese')}><i style:background={STATE_COLOUR[s]}></i>{t(`works.state.${s}`)} <b>{counts.get(s)}</b></button>{/each}</div>
        <div class="stage">
          {#if worksUi.view === 'plan'}<BuildingPlan {drawing} {paint} selected={worksUi.selected} frame={worksUi.levelId} axes={modelStore.grid?.axes ?? []} label={t('works.view.plan')} onrelease={(_p, uid, e, moved) => { if (!moved) worksUi.tap(uid, e.shiftKey || e.metaKey || e.ctrlKey); }} />
          {:else}<BuildingSpace elements={solids} {paint} selected={worksUi.selected} frame="works" label={t('bim.view.space')} onpick={(uid, add) => worksUi.tap(uid, add)} />{/if}
          {#if worksUi.selected.size && !worksUi.panel}
            <div class="actions" data-testid="works-actions"><span>{tp('bim.selected', { n: worksUi.selected.size })}</span><button onclick={() => go({ kind: 'rebar' })} data-testid="many-rebar">{t('works.act.rebar')}</button><button class="go" onclick={() => go({ kind: 'pour' })} data-testid="many-pour">{t('works.act.pour')}</button><button onclick={() => go({ kind: 'progress' })} data-testid="many-progress">{t('works.act.progress')}</button><button onclick={() => go({ kind: 'issue' })}>{t('works.act.issue')}</button><button onclick={() => go({ kind: 'assign' })} data-testid="many-assign">{t('works.plan.phase')}</button></div>
          {/if}
        </div>
      {/if}
    </div>
    {#if worksUi.panel}
      {@const p = worksUi.panel}
      <aside class="panel wf" class:low={p.kind === 'mark' && worksUi.view === 'sheets' && !!worksUi.place} data-testid="works-panel">
        <header><strong>{title}</strong><button class="x" onclick={() => go(null)} aria-label={t('account.close')}>×</button></header>
        {#key `${p.kind}${'uid' in p ? p.uid : 'id' in p ? p.id : 'sampleId' in p ? p.sampleId : ''}`}
          {#if p.kind === 'element'}<ElementPanel uid={p.uid} {go} />
          {:else if p.kind === 'record'}<RecordPanel id={p.id} {go} />
          {:else if p.kind === 'pour'}<PourForm {...p.replaces ? { replaces: p.replaces } : {}} onsaved={back} />
          {:else if p.kind === 'rebar'}<RebarForm onsaved={back} />
          {:else if p.kind === 'progress'}<ProgressForm onsaved={back} />
          {:else if p.kind === 'issue'}<IssueForm onsaved={back} />
          {:else if p.kind === 'test'}<TestForm sampleId={p.sampleId} onsaved={back} />
          {:else if p.kind === 'day'}<DayForm {...p.replaces ? { replaces: p.replaces } : {}} onsaved={back} />
          {:else if p.kind === 'phase'}<PhaseForm {...p.id ? { id: p.id } : {}} onsaved={() => go(null)} onclosed={() => go(null)} />
          {:else if p.kind === 'mark'}<MarkPanel id={p.id} done={() => go(null)} />
          {:else if p.kind === 'report'}<ReportForm walkId={p.walkId ?? ''} {ready} />
          {:else if p.kind === 'walk'}<WalkPanel id={p.id} {go} />
          {:else if p.kind === 'plans'}<PlansForm onsaved={(ids) => { go(null); worksUi.view = 'sheets'; if (ids.length === 1) worksUi.place = { kind: 'plan', id: ids[0]! }; }} />
          {:else if p.kind === 'planName'}<PlanNameForm id={p.id} onsaved={() => go(null)} />
          {:else if p.kind === 'agree'}<AgreeForm onsaved={() => go(null)} />
          {:else if p.kind === 'assign'}<AssignForm onsaved={() => { go(null); worksUi.view = 'schedule'; }} />
          {:else}<CriterionForm onsaved={() => go(null)} />{/if}
        {/key}
      </aside>
    {/if}
  </div>
{/if}

<style>
  .short { display: none; } .grow { flex: 1; } .seg { display: flex; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); overflow: hidden; flex: none; }
  button, select { min-height: 30px; padding: 3px 11px; font: inherit; font-size: 0.78rem; color: var(--st-text); background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); cursor: pointer; }
  button:hover:not(:disabled) { background: var(--st-surface-3); } button:disabled { opacity: 0.4; cursor: default; }
  .seg button { border: none; border-radius: 0; color: var(--st-text-2); } .seg button + button { border-left: 1px solid var(--st-hair); } .seg .on { background: var(--st-selected-bg); color: var(--st-accent); font-weight: 600; }
  .menu { position: relative; } .main { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); font-weight: 600; } .main:hover { background: var(--st-accent-fill-hover) !important; }
  .pop { position: absolute; right: 0; top: 36px; z-index: 20; min-width: 250px; padding: 6px; display: flex; flex-direction: column; background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius-lg); box-shadow: 0 12px 30px rgba(0, 0, 0, 0.3); } .pop button { border: none; background: none; text-align: left; min-height: 36px; font-size: 0.8rem; }
  .body { flex: 1; display: flex; min-height: 0; position: relative; } .centre { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .strip { display: flex; align-items: center; gap: 12px; padding: 7px 12px; border-bottom: 1px solid var(--st-hair); background: var(--st-surface); overflow-x: auto; flex: none; }
  .level { display: flex; } .level select { border-radius: 0; border-left: none; border-right: none; } .ic { width: 32px; padding: 0; } .ck { display: flex; align-items: center; gap: 6px; font-size: 0.78rem; white-space: nowrap; }
  .legend { display: flex; gap: 6px; padding: 7px 12px; overflow-x: auto; flex: none; border-bottom: 1px solid var(--st-hair); } .legend button { display: flex; align-items: center; gap: 7px; border-radius: 99px; white-space: nowrap; font-size: 0.74rem; background: none; } .legend i { width: 12px; height: 12px; border-radius: 3px; border: 1px solid var(--st-hair-strong); } .legend b { font-variant-numeric: tabular-nums; }
  .fill { flex: 1; min-height: 0; display: flex; } .pop hr { width: 100%; margin: 4px 0; border: none; border-top: 1px solid var(--st-hair); } .gist { display: -webkit-box !important; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; }
  .stage { flex: 1; min-height: 0; display: flex; position: relative; }
  .actions { position: absolute; left: 50%; bottom: 14px; transform: translateX(-50%); display: flex; align-items: center; gap: 6px; padding: 8px 10px; max-width: calc(100% - 20px); box-sizing: border-box; overflow-x: auto; background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius-lg); box-shadow: 0 8px 24px rgba(0, 0, 0, 0.3); } .actions span { font-size: 0.78rem; color: var(--st-text-2); white-space: nowrap; margin-right: 4px; } .actions button { white-space: nowrap; }
  .list { display: flex; flex-direction: column; flex: 1; min-height: 0; } .scroll { flex: 1; overflow: auto; padding: 12px; display: grid; gap: 6px; align-content: start; grid-auto-rows: max-content; max-width: 860px; } .off { opacity: 0.55; text-decoration: line-through; }
  .round { display: flex; align-items: center; gap: 10px; padding: 6px 12px; font-size: 0.82rem; background: var(--st-selected-bg); border-bottom: 1px solid var(--st-hair); flex: none; } .round > i { width: 10px; height: 10px; border-radius: 50%; background: var(--st-danger); flex: none; } .round > span { flex: 1; } form.round { flex-wrap: wrap; align-items: end; }
  .none { flex: 1; display: grid; place-items: center; padding: 20px; } .none div { max-width: 430px; text-align: center; display: grid; gap: 13px; justify-items: center; } .none h2 { margin: 0; font-family: var(--st-display); } .none p { margin: 0; color: var(--st-text-2); font-size: 0.86rem; line-height: 1.5; }
  .panel { width: 400px; flex: none; overflow-y: auto; border-left: 1px solid var(--st-hair); background: var(--st-surface); padding: 0 16px 24px; display: flex; flex-direction: column; gap: 10px; }
  .panel header { position: sticky; top: 0; z-index: 2; background: var(--st-surface); display: flex; justify-content: space-between; align-items: center; padding: 12px 0 9px; border-bottom: 1px solid var(--st-hair); } .panel header strong { font-size: 0.95rem; font-family: var(--st-display); } .x { border: none; background: none; font-size: 1.3rem; min-width: 32px; padding: 0; }
  :global(.building-mode .go) { background: var(--st-accent-fill) !important; border-color: var(--st-accent-fill) !important; color: var(--st-text-on-accent) !important; font-weight: 600; } :global(.building-mode .go:hover:not(:disabled)) { background: var(--st-accent-fill-hover) !important; }
  :global(.building-mode .no) { color: var(--st-danger) !important; border-color: var(--st-danger) !important; }
  .body :global(section button:not(.line):not(.info-tip)) { min-height: 30px; padding: 3px 11px; font: inherit; font-size: 0.76rem; color: var(--st-text); background: var(--st-surface-3); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); cursor: pointer; }
  .body :global(.line) { display: flex; align-items: center; gap: 10px; width: 100%; box-sizing: border-box; text-align: left; min-height: 38px; padding: 6px 10px; font: inherit; font-size: 0.8rem; color: var(--st-text); background: var(--st-surface-2); border: 1px solid var(--st-hair); border-radius: var(--st-radius); cursor: pointer; } .body :global(.line:hover:not(:disabled)) { border-color: var(--st-interactive); }
  .body :global(.line span) { min-width: 0; } .body :global(.line em) { margin-left: auto; font-style: normal; font-size: 0.74rem; color: var(--st-text-2); text-align: right; } .body :global(.line small) { display: block; color: var(--st-text-2); font-size: 0.72rem; overflow: hidden; text-overflow: ellipsis; }
  .body :global(em.ok) { color: var(--st-ok) !important; } .body :global(em.low), .body :global(em.late) { color: var(--st-danger) !important; } .body :global(em.due), .body :global(em.void) { color: var(--st-warn) !important; }
  .body :global(.sub) { margin: 0; color: var(--st-text-2); font-size: 0.77rem; line-height: 1.45; } .body :global(.lb) { margin: 6px 0 0; font-size: 0.79rem; font-weight: 600; } .body :global(.warn:not(em)) { margin: 0; padding: 8px 10px; font-size: 0.78rem; background: var(--st-warn-bg); color: var(--st-warn); border-radius: var(--st-radius); }
  .wf :global(form) { display: flex; flex-direction: column; gap: 10px; } .wf :global(label) { display: flex; flex-direction: column; gap: 4px; font-size: 0.76rem; color: var(--st-text-2); min-width: 0; } .wf :global(label.ck) { flex-direction: row; align-items: center; color: var(--st-text); gap: 7px; }
  .wf :global(label > span) { display: flex; align-items: center; gap: 4px; }
  .wf :global(input:not([type='checkbox']):not([type='radio'])), .wf :global(select), .wf :global(textarea) { width: 100%; min-width: 0; box-sizing: border-box; min-height: 34px; padding: 5px 9px; font: inherit; font-size: 0.82rem; color: var(--st-text); background: var(--st-surface-3); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); color-scheme: inherit; } .wf :global(textarea) { resize: vertical; }
  .wf :global(button:not(.line):not(.x):not(.link):not(.mini):not(.info-tip)) { min-height: 34px; padding: 5px 12px; font: inherit; font-size: 0.8rem; color: var(--st-text); background: var(--st-surface-3); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); cursor: pointer; } .wf :global(button:disabled) { opacity: 0.45; cursor: default; }
  .wf :global(.link) { align-self: flex-start; border: none; background: none; padding: 2px 0; font: inherit; font-size: 0.77rem; color: var(--st-interactive); text-decoration: underline; cursor: pointer; }
  .wf :global(.two) { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; align-items: end; } .wf :global(.three) { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 9px; align-items: end; } .wf :global(.card) { padding: 10px 11px; border: 1px solid var(--st-hair); border-radius: var(--st-radius); background: var(--st-surface-2); display: grid; gap: 8px; margin: 0; } .wf :global(.head) { display: flex; justify-content: space-between; align-items: center; font-size: 0.8rem; } .wf :global(.row) { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; } .wf :global(.pick) { display: flex; flex-wrap: wrap; gap: 6px 14px; }
  .wf :global(dl) { margin: 0; display: grid; grid-template-columns: 38% 1fr; gap: 5px 8px; font-size: 0.8rem; } .wf :global(dt) { color: var(--st-text-2); } .wf :global(dd) { margin: 0; }
  @media (max-width: 767px) {
    button, select { min-height: 42px; font-size: 0.84rem; } .seg { order: 5; flex: 1 1 100%; } .seg button { flex: 1; } .ic { width: 42px; } .strip, .legend { padding: 6px 8px; }
    .panel { position: absolute; inset: 0; width: auto; border: none; z-index: 12; padding: 0 14px calc(30px + env(safe-area-inset-bottom, 0px)); } .x { min-width: 44px; }
    .wf :global(input:not([type='checkbox']):not([type='radio'])), .wf :global(select), .wf :global(textarea) { min-height: 44px; font-size: 16px; } .wf :global(button:not(.line):not(.x):not(.link):not(.mini):not(.info-tip)) { min-height: 46px; font-size: 0.88rem; } .wf :global(.link) { min-height: 36px; } .body :global(.line) { min-height: 50px; } .wf :global(.three) { grid-template-columns: 1fr 1fr; } .wf :global(input[type='checkbox']) { width: 20px; height: 20px; }
    .panel.low { top: auto; max-height: 64%; border-top: 1px solid var(--st-hair-strong); border-radius: 14px 14px 0 0; box-shadow: 0 -8px 26px rgba(0, 0, 0, 0.35); }
    .actions { left: 8px; right: 8px; bottom: 8px; transform: none; max-width: none; display: grid; grid-template-columns: 1fr 1fr; } .actions span { grid-column: 1 / -1; }
    .long { display: none; } .short { display: inline; } .main { width: 46px; padding: 0; } .grow { display: none; } .menu { order: 6; } .seg { flex: 1 1 0; min-width: 0; } .seg { overflow-x: auto; } .seg button { padding: 3px 11px; flex: 1 0 auto; }
  }
</style>
