<script lang="ts">
  /** A column's section in the workspace: the drawing its sheets carry (`columnSectionOf`), with the bars, the ties and the crossties written under it. */
  import { t, i18n } from '../../../lib/i18n';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import { columnLabel, crosstiesText, sectionSize, tieLabel, type ColumnRow } from '../../../lib/rc-sheets/column-row';
  import { columnSectionOf } from '../../../lib/rc-sheets/plans/column-elevation';
  import type { SheetCode } from '../../../lib/rc-sheets/types';
  import type { ColumnAdopted } from '../../../lib/rc-sheets/types';
  import { editorDiameters } from '../../../lib/rc-sheets/view-helpers';
  import { modelStore } from '../../../lib/store';
  import { designData } from '../../../lib/store/design-data';
  import { setAdopted } from '../../../lib/store/rc-sheets.svelte';
  import RcBarStepper from './RcBarStepper.svelte';
  import RcSectionSvg from './RcSectionSvg.svelte';

  let { row, all, code, endZones = false }: { row: ColumnRow; all: readonly ColumnRow[]; code: SheetCode; endZones?: boolean } = $props();
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  const drawing = $derived(columnSectionOf(row, all, { code, endZones }));
  const notes = $derived([
    columnLabel(row.adopted),
    row.adopted.ring ? tieLabel(row.adopted, fmt) : `${tieLabel(row.adopted, fmt)} · ${t('rcSheets.col.crossties')} ${crosstiesText(row.checks.crossties)}`,
    ...(drawing.zone === 'lo' ? [t('rcSheets.sec.loTies')] : []),
    ...(drawing.crossties?.length ? [t('rcSheets.sec.alternate')] : []),
  ]);
  const title = $derived(`${row.name} · ${sectionSize(row, (m) => fmt(m * 100, 0))}`);
  const dias = $derived.by(() => { void modelStore.designData; const a = row.adopted; return editorDiameters(designData(), 'column', [a.corner, a.dx, a.dy, a.inner?.dia ?? 0]).filter((d) => d >= 12); });
  const save = (patch: Partial<ColumnAdopted>) => setAdopted(row.key, { ...row.adopted, ...patch });
</script>

{#if row.adopted.ring}
  <div class="rcf ring" data-testid="rc-column-faces">
    <div class="b"><RcBarStepper label={t('rcSheets.ed.ring')} count={row.adopted.ring} least={4} most={40} dia={row.adopted.corner} {dias} testid="rc-step-ring" onchange={(p) => save({ ring: p.count ?? row.adopted.ring, corner: p.dia ?? row.adopted.corner })} /></div>
    <div class="s"><RcSectionSvg {drawing} {title} {notes} /></div>
  </div>
{:else}
  <div class="rcf" data-testid="rc-column-faces">
    <div class="b"><RcBarStepper label={t('rcSheets.ed.faceB')} count={row.adopted.nx} dia={row.adopted.dx} {dias} testid="rc-step-b" onchange={(p) => save({ nx: p.count ?? row.adopted.nx, dx: p.dia ?? row.adopted.dx })} /></div>
    <div class="h"><RcBarStepper label={t('rcSheets.ed.faceH')} count={row.adopted.ny} dia={row.adopted.dy} {dias} testid="rc-step-h" onchange={(p) => save({ ny: p.count ?? row.adopted.ny, dy: p.dia ?? row.adopted.dy })} /></div>
    <div class="s"><RcSectionSvg {drawing} {title} {notes} /></div>
    <div class="c"><span>{t('rcSheets.ed.corner')}</span><RcBarStepper label={t('rcSheets.ed.corner')} dia={row.adopted.corner} {dias} testid="rc-step-corner" onchange={(p) => save({ corner: p.dia ?? row.adopted.corner })} /></div>
  </div>
{/if}

<style>
  .rcf { display: grid; grid-template: '. b' auto 'h s' auto '. c' auto / 1.6rem auto; gap: 4px; justify-items: center; align-items: center; }
  .rcf.ring { grid-template: 'b' auto 's' auto / auto; }
  .b { grid-area: b; }
  .h { grid-area: h; position: relative; width: 1.6rem; height: 9rem; }
  .h :global(.rbs) { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%) rotate(-90deg); }
  .s { grid-area: s; }
  .c { grid-area: c; display: flex; align-items: center; gap: 6px; font-size: 0.7rem; color: var(--st-text-2); }
  @media (pointer: coarse) { .rcf { grid-template-columns: 2.7rem auto; } .h { width: 2.7rem; height: 15rem; } }
</style>
