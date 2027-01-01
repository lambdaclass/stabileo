<script lang="ts">
  /** A round column's bars by hand: how many stand round the ring, and the hoops or the spiral that hold them. */
  import { t } from '../../../lib/i18n';
  import type { ColumnRow } from '../../../lib/rc-sheets/column-row';
  import type { ColumnAdopted } from '../../../lib/rc-sheets/types';

  let { row, num, long, ties, patch }: { row: ColumnRow; num: (e: Event) => number; long: readonly number[]; ties: readonly number[]; patch: (p: Partial<ColumnAdopted>) => void } = $props();
  const a = $derived(row.adopted);
</script>

<fieldset>
  <legend>{t('rcSheets.col.bars')}</legend>
  <label><span>{t('rcSheets.ed.ring')}</span>
    <input type="number" min="4" max="40" step="1" value={a.ring ?? 0} aria-label={t('rcSheets.ed.count')} data-testid="rc-col-ring" onchange={(e) => patch({ ring: num(e) })} />
    <select value={a.corner} aria-label={t('rcSheets.ed.dia')} data-testid="rc-col-ring-dia" onchange={(e) => patch({ corner: num(e) })}>{#each long.filter((d) => d >= 12) as d (d)}<option value={d}>Ø{d}</option>{/each}</select>
  </label>
  {#if !row.checks.spacingOk}<p class="warn" role="status" data-testid="rc-col-spacing-warn">{t('rcSheets.ed.colSpacingShort')}</p>{/if}
</fieldset>
<fieldset>
  <legend>{t('rcSheets.col.ties')}</legend>
  <label>
    <select value={a.spiral ? 'spiral' : 'hoops'} aria-label={t('rcSheets.ed.winding')} data-testid="rc-col-winding" onchange={(e) => patch({ spiral: e.currentTarget.value === 'spiral' ? true : undefined })}>
      <option value="hoops">{t('rcSheets.ed.winding.hoops')}</option>
      <option value="spiral">{t('rcSheets.ed.winding.spiral')}</option>
    </select>
    <select value={a.tieDia} aria-label={t('rcSheets.ed.dia')} onchange={(e) => patch({ tieDia: num(e) })}>{#each ties as d (d)}<option value={d}>Ø{d}</option>{/each}</select>
    <span>{a.spiral ? 'p =' : 'c/'}</span>
    <input type="number" min={a.spiral ? 2.5 : 5} max={a.spiral ? 10 : 40} step={a.spiral ? 0.5 : 2.5} value={Math.round(a.tieSpacing * 1000) / 10} aria-label={t('rcSheets.ed.spacing')} data-testid="rc-col-winding-pitch" onchange={(e) => patch({ tieSpacing: num(e) / 100 })} />
    <span>cm</span>
  </label>
</fieldset>
