<script lang="ts">
  import { heldStatus } from '../../../lib/store/combination-gaps.svelte';
  import { t, tp, i18n } from '../../../lib/i18n';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import type { LineLayout } from '../../../lib/rc-sheets/beam-line';
  import type { BeamRow } from '../../../lib/rc-sheets/beam-row';
  import RcLineEditor from './RcLineEditor.svelte';
  import RcLineEdit from './RcLineEdit.svelte';
  import InfoTip from '../../InfoTip.svelte';
  import RcChecks from './RcChecks.svelte';
  import RcCombos from './RcCombos.svelte';
  import RcSteps from './RcSteps.svelte';
  import RcSectionSvg from './RcSectionSvg.svelte';
  import RcMomentCurvature from './RcMomentCurvature.svelte';
  import RcResize from './RcResize.svelte';
  import RcFigureUnverified from './RcFigureUnverified.svelte';
  import { notVerified } from '../../../lib/store/rc-sheets-resize';
  import { barsText, lineSections, sideBarsOf } from '../../../lib/rc-sheets/line-geometry';
  import { lineToBend } from '../../../lib/rc-sheets/moment-curvature/sections';
  import { slabSeat } from '../../../lib/rc-sheets/slab-seat';
  import { rcSheetsData } from '../../../lib/store/rc-sheets.svelte';
  import { cylinderStrengthOf } from '../../../lib/store/rc-curvature.svelte';
  import { designData } from '../../../lib/store/design-data';
  import { modelStore } from '../../../lib/store';
  import type { ChartKind } from '../../../lib/rc-sheets/line-charts';

  let { line, spans, onleave = () => {}, highlight = [] }: { line: LineLayout; spans: BeamRow[]; onleave?: () => void; highlight?: string[] } = $props();
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  let open = $state<string | null>(null);
  const MARKS_KEY = 'stabileo-rc-marks';
  let showMarks = $state((() => { try { return localStorage.getItem(MARKS_KEY) !== '0'; } catch { return true; } })());
  function setMarks(on: boolean) { showMarks = on; try { localStorage.setItem(MARKS_KEY, on ? '1' : '0'); } catch { /* lasts the session */ } }
  const ENV_KEY = 'stabileo-rc-envelope';
  let showEnvelope = $state((() => { try { return localStorage.getItem(ENV_KEY) !== '0'; } catch { return true; } })());
  function setEnvelope(on: boolean) { showEnvelope = on; try { localStorage.setItem(ENV_KEY, on ? '1' : '0'); } catch { /* lasts the session */ } }
  const CHART_KEY = 'stabileo-rc-chart';
  let chart = $state<ChartKind>((() => { try { return localStorage.getItem(CHART_KEY) === 'steel' ? 'steel' : 'moment'; } catch { return 'moment'; } })());
  function setChart(k: ChartKind) { chart = k; try { localStorage.setItem(CHART_KEY, k); } catch { /* lasts the session */ } }
  const ON_BEAM_KEY = 'stabileo-rc-envelope-beam';
  let onBeam = $state((() => { try { return localStorage.getItem(ON_BEAM_KEY) === '1'; } catch { return false; } })());
  function setOnBeam(on: boolean) { onBeam = on; try { localStorage.setItem(ON_BEAM_KEY, on ? '1' : '0'); } catch { /* lasts the session */ } }
  const CUTS_KEY = 'stabileo-rc-cuts';
  let showCuts = $state((() => { try { return localStorage.getItem(CUTS_KEY) !== '0'; } catch { return true; } })());
  function setCuts(on: boolean) { showCuts = on; try { localStorage.setItem(CUTS_KEY, on ? '1' : '0'); } catch { /* lasts the session */ } }
  const kind = (k: string) => t(`rcSheets.line.kind.${k}`);
  const sections = $derived(lineSections(line, spans, fmt, showMarks));
  const bent = $derived.by(() => {
    void modelStore.designData;
    const fc = cylinderStrengthOf(spans.map((s) => s.key)), fy = designData().rebarFy;
    return fc ? lineToBend(line, spans, { fc, fy }, fmt) : [];
  });
  const flangeOn = $derived.by(() => { void modelStore.designData; return rcSheetsData().flange === true; });
  /** How each span's slab meets it, said once where every span is alike. */
  const seats = $derived.by(() => {
    const said = spans.map((r) => { const st = slabSeat(r.demand, r.demand.h); return st ? { name: r.name, text: tp(`rcSheets.seat.${st.kind}`, { d: fmt(st.below * 100, 0) }) + (flangeOn && r.demand.flange ? ' · ' + t('rcSheets.seat.flange') : flangeOn && (st.kind === 'below' || st.kind === 'bottom') ? ' · ' + t('rcSheets.seat.noFlange') : ''), kind: st.kind } : null; });
    const texts = new Set(said.map((x) => x?.text ?? ''));
    return texts.size === 1 ? (said[0] ? [{ name: '', text: said[0].text, kind: said[0].kind }] : []) : said.filter((x): x is NonNullable<typeof x> => !!x);
  });
</script>

<RcResize row={line} {spans} {onleave} />
{#each seats as st, i (i)}<p class="rcd-seat" class:assumed={st.kind === 'assumed'} data-testid="rc-line-seat" data-kind={st.kind}>{#if st.name}<strong>{st.name}</strong> · {/if}{st.text}</p>{/each}
<RcLineEditor {line} />
{#each line.bentNotes as n, i (i)}<p class="rcd-note" data-testid="rc-line-bent-note" data-reason={n.reason}>{tp(`rcSheets.line.noBent.${n.reason}`, { span: n.span !== undefined ? line.spans[n.span]?.name ?? '' : '', clause: n.clause ?? '' })}</p>{/each}
<div class="rcd-toggles">
  <label class="rcd-marks"><input type="checkbox" checked={showMarks} onchange={(e) => setMarks(e.currentTarget.checked)} data-testid="rc-marks-toggle" /> {t('rcSheets.line.showTracks')}</label>
  <label class="rcd-marks"><input type="checkbox" checked={showEnvelope} onchange={(e) => setEnvelope(e.currentTarget.checked)} data-testid="rc-envelope-toggle" /> {t('rcSheets.line.showEnvelope')}</label>
  <select class="rcd-chart" value={chart} disabled={!showEnvelope} onchange={(e) => setChart(e.currentTarget.value as ChartKind)} aria-label={t('rcSheets.line.showEnvelope')} data-testid="rc-chart-kind">
    <option value="moment">{t('rcSheets.line.chart.moment')}</option>
    <option value="steel">{t('rcSheets.line.chart.steel')}</option>
  </select>
  <label class="rcd-marks"><input type="checkbox" checked={onBeam} onchange={(e) => setOnBeam(e.currentTarget.checked)} data-testid="rc-envelope-beam-toggle" /> {t('rcSheets.line.showOnBeam')}</label>
  <label class="rcd-marks"><input type="checkbox" checked={showCuts} onchange={(e) => setCuts(e.currentTarget.checked)} data-testid="rc-cuts-toggle" /> {t('rcSheets.line.showCuts')}</label>
  <InfoTip text={t('rcSheets.edit.hint')} testid="rc-line-edit-hint" />
</div>
{#if notVerified(line, spans)}<RcFigureUnverified />{/if}
{#key line.key}<RcLineEdit {line} marks={showMarks || highlight.length > 0} {highlight} envelope={showEnvelope} {chart} {onBeam} cuts={showCuts ? sections.flatMap((g) => g.at.map((x) => ({ x, label: g.label }))) : []} />{/key}
<h5 class="rcd-h">{t('rcSheets.sections')}</h5>
<div class="rcd-secs">
  {#each sections as g (g.key)}
    <RcSectionSvg drawing={g.drawing} title={g.title} notes={g.notes} marks={showMarks ? g.marks : undefined} />
  {/each}
</div>
<RcMomentCurvature sections={bent} planes={['sagging', 'hogging']} />
<table class="rcd" data-testid="rc-schedule">
  <thead><tr><th>{t('rcSheets.line.mark')}</th><th>{t('rcSheets.line.kind')}</th><th>{t('rcSheets.col.bars')}</th><th class="n">{t('rcSheets.line.from')}</th><th class="n">{t('rcSheets.line.to')}</th><th class="n">{t('rcSheets.line.length')}</th><th class="n">kg</th></tr></thead>
  <tbody>
    {#each [...line.bars, ...sideBarsOf(line)] as b (b.mark)}
      <tr class:hl={highlight.includes(b.mark)} data-testid="rc-line-bar" data-mark={b.mark}><td>{b.mark}</td><td>{kind(b.kind)}{b.kind === 'side' ? '' : ` (${t(b.face === 'top' ? 'rcSheets.col.top' : 'rcSheets.col.bottom')})`}</td><td>{barsText(b)}{b.hooks[0] || b.hooks[1] ? ' ⌐' : ''}</td>
        <td class="n">{fmt(b.from)}</td><td class="n">{fmt(b.to)}</td><td class="n">{fmt(b.length)}</td><td class="n">{fmt(b.weight, 1)}</td></tr>
    {/each}
  </tbody>
</table>
<RcChecks lines={line.verifications} kind="beam" />
<details>
  <summary>{t('rcSheets.steps')}</summary>
  <RcSteps groups={line.steps} />
</details>
<h5 class="rcd-h">{t('rcSheets.line.spanChecks')}</h5>
{#each spans as s (s.key)}
  <div class="rcd-span st-{heldStatus(s.status)}">
    <button type="button" class="rcd-toggle" onclick={() => (open = open === s.key ? null : s.key)} data-testid="rc-span-toggle">
      <strong>{s.name}</strong> <span>{t(`rcSheets.status.${heldStatus(s.status)}`)}</span>
    </button>
    {#if open === s.key}
      <RcChecks lines={s.verifications} kind="beam" />
      <details open={s.status === 'fail'}>
        <summary>{t('rcSheets.combo.title')} ({s.combos.rows.length})</summary>
        <RcCombos table={s.combos} />
      </details>
      <details>
        <summary>{t('rcSheets.steps')}</summary>
        <RcSteps groups={s.steps} />
      </details>
    {/if}
  </div>
{/each}

<style>
  tr.hl td { background: color-mix(in srgb, var(--st-warn) 22%, transparent); font-weight: 600; }
  .rcd { width: 100%; border-collapse: collapse; font-size: 0.72rem; margin-bottom: 8px; }
  th { text-align: left; font-weight: 600; color: var(--st-text-2); padding: 3px 6px; border-bottom: 1px solid var(--st-hair); background: var(--st-surface-2); }
  td { padding: 2px 6px; border-bottom: 1px solid var(--st-hair); color: var(--st-text); }
  .n { text-align: right; font-family: var(--st-mono); }
  details { margin: 4px 0 8px; }
  summary { cursor: pointer; font-size: 0.72rem; font-weight: 600; color: var(--st-text-2); margin-bottom: 4px; }
  .rcd-h { margin: 8px 0 4px; font-size: 0.68rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: var(--st-text-2); }
  .rcd-span { border: 1px solid var(--st-hair); border-radius: 6px; padding: 4px 8px; margin-bottom: 4px; }
  .rcd-toggle { background: none; border: none; color: var(--st-text); font-size: 0.74rem; cursor: pointer; display: flex; gap: 8px; padding: 2px 0; }
  .st-ok .rcd-toggle span { color: var(--st-ok); }
  .st-held .rcd-toggle span { color: var(--st-warn); }
  .st-warn .rcd-toggle span { color: var(--st-text-2); }
  .st-fail .rcd-toggle span { color: var(--st-danger); }
  .rcd-secs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; }
  .rcd-note { margin: 2px 0 4px; font-size: 0.7rem; color: var(--st-text-2); }
  .rcd-toggles { display: flex; flex-wrap: wrap; gap: 4px 14px; }
  .rcd-chart { font-size: 0.7rem; padding: 0 4px; background: var(--st-surface-2); color: var(--st-text-2); border: 1px solid var(--st-hair); border-radius: 4px; }
  .rcd-marks { display: inline-flex; align-items: center; gap: 4px; font-size: 0.7rem; color: var(--st-text-2); margin: 2px 0 4px; cursor: pointer; }
  .rcd-seat { font-size: 0.72rem; color: var(--st-text-2); margin: 0 0 6px; }
  .rcd-seat.assumed { color: var(--st-warn, var(--st-text-2)); }
</style>
