<script lang="ts">
  import { i18n, t, tp } from '../../../lib/i18n';
  import { modelStore, uiStore } from '../../../lib/store';
  import { currentBuilding } from '../../../lib/building/project';
  import { sayLength } from '../../../lib/building/format';
  import { buildingSheets, saveSheets, sheetPicture } from '../../../lib/building/sheets';
  import { issuedSheet, stateOfCopy } from '../../../lib/building/revisions/issue';
  import { issuedSheets } from '../../../lib/building/revisions/issued.svelte';
  import { dateSaid } from '../../../lib/building/works/records';
  import { worksUi, type MarkTool, type Panel, type PlaceRef } from '../../../lib/building/works/ui.svelte';
  import { isPending, lookAgain, openWalk, putMark, stateOf, walkData } from '../../../lib/building/walk/marks';
  import { changedSquares } from '../../../lib/building/walk/page-change';
  import { inkFrom, inkOn, onPlace, planPlace, sheetPlace, spotAt, widthInMetres, type Place } from '../../../lib/building/walk/places';
  import { alignPlan, freePlan, latest, removeVersion } from '../../../lib/building/walk/plans';
  import { refusal, TONE } from '../../../lib/building/walk/say';
  import type { Pt } from '../../../lib/building/walk/types';
  import BuildingPlan from '../BuildingPlan.svelte';
  import { storeyDrawing } from '../../../lib/building/views';
  import PageStage, { type Pin } from './PageStage.svelte';
  import { verdictOf } from './verdict';

  let { at, go, begin }: { at: PlaceRef; go: (p: Panel | null) => void; begin: () => void } = $props();
  const d = $derived(walkData()), b = $derived(currentBuilding()), walk = $derived(openWalk(d));
  const plan = $derived(at.kind === 'plan' ? d.plans.find((p) => p.id === at.id) : undefined);
  const version = $derived(plan && (plan.versions.find((v) => at.kind === 'plan' && v.id === at.version) ?? latest(plan)));
  const copies = $derived(at.kind === 'sheet' ? issuedSheets().issues.filter((i) => i.sheets.some((s) => s.number === at.n)) : []);
  const issue = $derived(at.kind === 'sheet' ? copies.find((i) => i.id === at.id) ?? copies.at(-1) : undefined);
  const sheet = $derived(at.kind === 'sheet' ? issue && issuedSheet(issue, issue.sheets.find((s) => s.number === at.n)!, tp) : at.kind === 'level' ? buildingSheets({ items: [`plan:${at.id}`], format: 'A3', scale: 0, dimensions: true }, tp).find((s) => s.views?.length) : undefined);
  const held = $derived(issue && at.kind === 'sheet' ? stateOfCopy(at.n, issue.code) : null);
  const place = $derived<Place | null>(plan && version ? planPlace(plan.id, version) : sheet ? sheetPlace(sheet, issue?.id) : null);
  const svg = $derived(sheet ? sheetPicture(sheet) : '');
  const title = $derived(plan && version ? [plan.number, plan.title].filter(Boolean).join(' · ') : at.kind === 'sheet' ? `${at.n} · ${issue?.code ?? ''}` : b.levels.find((l) => at.kind === 'level' && l.id === at.id)?.name ?? '');
  const old = $derived(!!plan && !!version && version !== latest(plan));

  let closedToo = $state(false), diff = $state(false);
  const shown = $derived(place ? d.marks.filter((m) => closedToo || isPending(m) || m.walkId === walk?.id || ('id' in (worksUi.panel ?? {}) && (worksUi.panel as { id: string }).id === m.id)).flatMap((m) => { const o = onPlace(m.spot, place, d.plans); return o ? [{ m, ...o }] : []; }) : []);
  const on = $derived(worksUi.panel?.kind === 'mark' ? worksUi.panel.id : '');
  const pins = $derived(shown.map(({ m, at: p, held: h }): Pin => ({ id: m.id, n: String(m.number), at: p, tone: TONE[m.kind === 'progress' ? 'progress' : stateOf(m)], on: m.id === on, look: !!lookAgain(m, d, b), held: h, label: `${m.number}. ${m.text || t(`works.markKind.${m.kind}`)}` })));
  const inks = $derived(place ? shown.map(({ m }) => ({ id: m.id, tone: TONE[m.kind === 'progress' ? 'progress' : stateOf(m)], closed: m.ink?.kind === 'cloud', points: inkOn(m, place, d.plans) })).filter((i) => i.points.length) : []);
  const TOOLS: MarkTool[] = ['pin', 'cloud', 'pencil'];

  function put(p: Pt, ink?: { kind: 'cloud' | 'pencil'; points: Pt[] }) {
    if (!place || !walk) return;
    const spot = spotAt(place, p);
    if (!spot.page && !spot.drawing) { uiStore.toast(t('works.mark.outside'), 'error'); return; }
    const points = ink ? inkFrom(spot, place, ink.points) : [], r = putMark(spot, worksUi.who, ink && points.length === ink.points.length ? { ink: { kind: ink.kind, points } } : {});
    if ('problem' in r) { uiStore.toast(refusal(r.problem), 'error'); return; }
    go({ kind: 'mark', id: r.id });
  }

  let aligning = $state(false), picks = $state.raw<Pt[]>([]), there = $state.raw<Pt[]>([]), level = $state('');
  const levels = $derived(b.levels.filter((l) => b.elements.some((e) => e.levelId === l.id && e.kind !== 'room')));
  function align() { aligning = true; picks = []; there = []; level = version?.align?.levelId ?? levels[0]?.id ?? ''; go(null); }
  const step = $derived(picks.length === there.length ? 'page' : 'building');
  function matched(p: Pt) {
    there = [...there, p];
    if (there.length < 2 || !plan || !version) return;
    const ok = alignPlan(plan.id, version.id, { levelId: level, page: [picks[0]!, picks[1]!], building: [there[0]!, there[1]!] });
    aligning = false;
    uiStore.toast(t(ok ? 'works.align.done' : 'works.align.failed'), ok ? 'success' : 'error');
  }
  const tap = (p: Pt) => { if (aligning) { if (step === 'page') picks = [...picks, p]; return; } if (walk) put(p); else if (on) go(null); };
  const file = () => `${(modelStore.model.name || 'project').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'project'}-${sheet!.number}${issue ? `-${issue.code}` : ''}`;
  function drop() { if (!plan || !version) return; const left = plan.versions.length > 1; if (!removeVersion(plan.id, version.id)) { uiStore.toast(t('works.plans.hasMarks'), 'error'); return; } worksUi.place = left ? { kind: 'plan', id: plan.id } : null; }
  let menu = $state(false);
</script>

<div class="place">
  <div class="bar">
    <button onclick={() => { worksUi.place = null; go(null); }} data-testid="works-sheet-back" aria-label={t('works.view.sheets')}>‹</button><strong>{title}</strong>
    {#if plan && version}<select value={version.id} onchange={(e) => (worksUi.place = { kind: 'plan', id: plan.id, version: e.currentTarget.value })} aria-label={t('works.plans.version')} data-testid="plan-version">{#each [...plan.versions].reverse() as v (v.id)}<option value={v.id}>{v.label} · {dateSaid(v.date, i18n.locale)}</option>{/each}</select>
    {:else if issue && at.kind === 'sheet'}<select value={issue.id} onchange={(e) => (worksUi.place = { kind: 'sheet', n: at.n, id: e.currentTarget.value })} aria-label={t('bim.rev.title')} data-testid="works-sheet-copy">{#each copies as i (i.id)}<option value={i.id}>{i.code} · {dateSaid(i.date, i18n.locale)}</option>{/each}</select>{/if}
    <div class="menu"><button onclick={() => (menu = !menu)} aria-expanded={menu} aria-label={t('bim.actions')} data-testid="place-menu">⋯</button>{#if menu}<div class="pop">
      <label class="ck"><input type="checkbox" bind:checked={closedToo} />{t('works.mark.closedToo')}</label>
      {#if version?.changed !== undefined}<label class="ck"><input type="checkbox" bind:checked={diff} data-testid="plan-diff" />{t('works.plans.diff')}</label>{/if}
      {#if sheet}<button onclick={() => { menu = false; saveSheets(file(), [sheet], 'pdf'); }}>PDF</button>{/if}
      {#if plan && version}
        {#if levels.length}<button onclick={() => { menu = false; align(); }} data-testid="plan-align">{t('works.align.start')}</button>{/if}
        {#if version.align}<button onclick={() => { menu = false; freePlan(plan.id, version.id); }}>{t('works.align.free')}</button>{/if}
        <button onclick={() => { menu = false; go({ kind: 'planName', id: plan.id }); }}>{t('works.plans.rename')}</button>
        <button class="no" onclick={() => { menu = false; drop(); }} data-testid="plan-drop">{t('works.plans.drop')}</button>
      {/if}
    </div>{/if}</div>
  </div>
  {#if held && issue && at.kind === 'sheet'}<p class="verdict {held.state}" role="status" data-testid="works-sheet-state">{verdictOf(held, at.n, issue.code)}</p>{/if}
  {#if old && plan}<p class="verdict replaced" role="status" data-testid="plan-old">{tp('works.plans.old', { c: latest(plan).label })}</p>{/if}
  {#if version?.align && !aligning}<p class="sub said">{tp('works.align.is', { l: b.levels.find((l) => l.id === version.align!.levelId)?.name ?? '', w: sayLength(widthInMetres(version.align)) })}</p>{/if}
  {#if aligning}<div class="guide" role="status"><p>{tp(`works.align.${step}`, { n: step === 'page' ? picks.length + 1 : there.length + 1 })}</p>{#if step === 'page' && !picks.length}<select bind:value={level} aria-label={t('bim.level')}>{#each levels as l (l.id)}<option value={l.id}>{l.name}</option>{/each}</select>{/if}<button onclick={() => (aligning = false)}>{t('account.close')}</button></div>{/if}

  {#if aligning && step === 'building'}
    <BuildingPlan drawing={storeyDrawing(b, level)} selected={new Set()} frame={`align-${level}`} axes={modelStore.grid?.axes ?? []} label={t('works.view.plan')} cursor="crosshair" onrelease={(p, _u, _e, moved) => { if (!moved) matched(p); }} />
  {:else if place}
    <PageStage ratio={place.ratio} frame={`${at.kind}-${'id' in at ? at.id : ''}-${at.kind === 'sheet' ? at.n : ''}`} label={title} {svg} picture={version?.picture ?? ''} pdf={version ? { file: version.file, page: version.page } : null} missing={t('works.plans.elsewhere')}
      pins={aligning ? [] : pins} inks={aligning ? [] : inks} squares={diff && version?.changed ? changedSquares(version.changed) : []} picks={aligning ? picks : []} draw={walk && !aligning && worksUi.markTool !== 'pin' ? worksUi.markTool : null} cursor={walk || aligning ? 'crosshair' : 'default'}
      covered={uiStore.isMobile && worksUi.panel?.kind === 'mark' ? window.innerHeight * 0.52 : 0} ontap={tap} ondraw={(kind, points) => put(kind === 'cloud' ? { x: (points[0]!.x + points[1]!.x) / 2, y: points[0]!.y } : points.at(-1)!, { kind, points })} onpin={(id) => go({ kind: 'mark', id })} />
  {:else}<p class="sub said">{t('works.sheets.gone')}</p>{/if}

  {#if !aligning && place && !(worksUi.panel?.kind === 'mark' && uiStore.isMobile)}
    <div class="dock">
      {#if walk}<span class="hint">{t(`works.markTool.${worksUi.markTool}Tip`)}</span>{#each TOOLS as k (k)}<button class:on={worksUi.markTool === k} aria-pressed={worksUi.markTool === k} onclick={() => (worksUi.markTool = k)} data-testid="mark-tool-{k}">{t(`works.markTool.${k}`)}</button>{/each}
      {:else}<button class="go" onclick={begin} data-testid="walk-start">{t('works.walk.start')}</button>{/if}
    </div>
  {/if}
</div>

<style>
  .place { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; } .bar { display: flex; align-items: center; gap: 8px; padding: 7px 12px; border-bottom: 1px solid var(--st-hair); background: var(--st-surface); flex: none; } .bar strong { flex: 1; min-width: 0; font-size: 0.86rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .bar select { width: auto !important; max-width: 46%; }
  .verdict { margin: 0; padding: 8px 12px; font-size: 0.82rem; line-height: 1.4; background: var(--st-danger-bg); color: var(--st-danger); flex: none; } .inForce { background: color-mix(in srgb, var(--st-ok) 14%, transparent); color: var(--st-ok); } .unknown { background: var(--st-warn-bg); color: var(--st-warn); } .said { padding: 6px 12px; flex: none; }
  .menu { position: relative; } .pop { position: absolute; right: 0; top: 40px; z-index: 20; min-width: 230px; padding: 8px; display: flex; flex-direction: column; gap: 6px; background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius-lg); box-shadow: 0 12px 30px rgba(0, 0, 0, 0.3); } .pop button { text-align: left; border: none !important; background: none !important; }
  .guide { display: flex; align-items: center; gap: 10px; padding: 8px 12px; background: var(--st-selected-bg); flex: none; } .guide p { margin: 0; flex: 1; font-size: 0.84rem; } .guide select { width: auto !important; }
  .dock { display: flex; align-items: center; gap: 7px; padding: 8px 12px calc(8px + env(safe-area-inset-bottom, 0px)); border-top: 1px solid var(--st-hair); background: var(--st-surface); flex: none; } .dock .go { flex: 1; } .hint { flex: 1; font-size: 0.78rem; color: var(--st-text-2); } .on { background: var(--st-selected-bg) !important; color: var(--st-accent) !important; font-weight: 600; }
</style>
