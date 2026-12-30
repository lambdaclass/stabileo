<script lang="ts">
  import { fineUnit, fmtAt, fmtFine, toWarping, unitQ, warpingUnit } from '../../../lib/store/display-units.svelte';
  import { plainNumber } from '../../../lib/utils/units';
  /**
   * The live properties of a drawn section, and a row per part.
   *
   * Each value says what it is when it is not the plain geometric property: transformed when the
   * section mixes materials, summed per piece when the parts are not joined. A value the analysis
   * does not give is a dash with the reason in its title, never a zero.
   */
  import { t } from '../../../lib/i18n';
  import type { DrawnProperties } from '../../../lib/section/drawn-properties';

  const { values: p }: { values: DrawnProperties } = $props();

  /** A value that rounds to zero prints as 0, not as -0. */
  const f = (v: number | null | undefined, scale: number, d = 2) => {
    if (v == null || !Number.isFinite(v)) return '—';
    const x = v * scale;
    return plainNumber(x, d);
  };
  const deg = (r: number) => f((r * 180) / Math.PI, 1, 1);
  const rows = $derived<Array<{ k: string; v: string; u: string; note?: string; id: string }>>([
    { id: 'a', k: 'A', v: fmtAt(p.a, 'sectionArea', 2), u: unitQ('sectionArea') },
    { id: 'iy', k: 'Iy', v: fmtAt(p.iy, 'sectionInertia', 2), u: unitQ('sectionInertia') },
    { id: 'iz', k: 'Iz', v: fmtAt(p.iz, 'sectionInertia', 2), u: unitQ('sectionInertia') },
    { id: 'iyz', k: 'Iyz', v: fmtAt(p.iyz, 'sectionInertia', 2), u: unitQ('sectionInertia') },
    { id: 'i1', k: 'I₁', v: fmtAt(p.i1, 'sectionInertia', 2), u: unitQ('sectionInertia') },
    { id: 'i2', k: 'I₂', v: fmtAt(p.i2, 'sectionInertia', 2), u: unitQ('sectionInertia') },
    { id: 'theta', k: 'θ', v: deg(p.thetaP), u: '°' },
    { id: 'g', k: 'yG, zG', v: `${fmtFine(p.yc, 1)}, ${fmtFine(p.zc, 1)}`, u: fineUnit() },
    { id: 'stop', k: t('drawn.sTop'), v: fmtAt(p.sTop, 'sectionModulus', 2), u: unitQ('sectionModulus') },
    { id: 'sbot', k: t('drawn.sBot'), v: fmtAt(p.sBot, 'sectionModulus', 2), u: unitQ('sectionModulus') },
    { id: 'sleft', k: t('drawn.sLeft'), v: fmtAt(p.sLeft, 'sectionModulus', 2), u: unitQ('sectionModulus') },
    { id: 'sright', k: t('drawn.sRight'), v: fmtAt(p.sRight, 'sectionModulus', 2), u: unitQ('sectionModulus') },
    { id: 'zy', k: 'Zy', v: fmtAt(p.zy, 'sectionModulus', 2), u: unitQ('sectionModulus'), note: p.zy == null ? t(p.composite ? 'drawn.noPlastic' : 'drawn.notComputed') : undefined },
    { id: 'zz', k: 'Zz', v: fmtAt(p.zz, 'sectionModulus', 2), u: unitQ('sectionModulus'), note: p.zz == null ? t(p.composite ? 'drawn.noPlastic' : 'drawn.notComputed') : undefined },
    { id: 'j', k: 'J', v: fmtAt(p.j, 'sectionInertia', 3), u: unitQ('sectionInertia'), note: p.jBasis === 'homogenised' ? t('drawn.jHomogenised') : p.pieces > 1 ? t('drawn.jSummed') : undefined },
    { id: 'cw', k: 'Cw', v: p.cw == null ? '—' : String(+toWarping(p.cw).toPrecision(6)), u: warpingUnit(), note: p.cw == null ? t('drawn.noCw') : undefined },
    { id: 'asy', k: 'As,y', v: fmtAt(p.shearAreas?.asY, 'sectionArea', 2), u: unitQ('sectionArea'), note: p.shearAreas ? undefined : t('drawn.noShear') },
    { id: 'asz', k: 'As,z', v: fmtAt(p.shearAreas?.asZ, 'sectionArea', 2), u: unitQ('sectionArea'), note: p.shearAreas ? undefined : t('drawn.noShear') },
    { id: 'sc', k: 'yS, zS', v: p.shearCentre ? `${fmtFine(p.shearCentre[0], 1)}, ${fmtFine(p.shearCentre[1], 1)}` : '—', u: fineUnit(), note: p.shearCentre ? undefined : t('drawn.noShear') },
    { id: 'weight', k: t('drawn.weight'), v: fmtAt(p.massPerM == null ? null : (p.massPerM * 9.80665) / 1000, 'distributedLoad', 3), u: unitQ('distributedLoad') },
    { id: 'mass', k: t('drawn.mass'), v: f(p.massPerM, 1, 1), u: 'kg/m', note: t('drawn.massNote') },
  ]);
</script>

<div class="props" data-testid="drawn-props">
  {#if p.composite}<p class="note" data-testid="drawn-composite-note">{t('drawn.transformedNote')}</p>{/if}
  {#if p.pieces > 1}<p class="note">{t('drawn.piecesNote').replace('{n}', String(p.pieces))}</p>{/if}
  <table>
    <tbody>
      {#each rows as r (r.id)}
        <tr data-testid="drawn-prop-{r.id}" title={r.note ?? ''}>
          <th>{r.k}</th><td>{r.v}</td><td class="u">{r.u}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <details>
    <summary>{t('drawn.perPart')}</summary>
    <table class="parts" data-testid="drawn-part-table">
      <thead><tr><th>#</th><th>A {unitQ('sectionArea')}</th><th>yG {fineUnit()}</th><th>zG {fineUnit()}</th><th>Iy {unitQ('sectionInertia')}</th><th>Iz {unitQ('sectionInertia')}</th><th>n</th></tr></thead>
      <tbody>
        {#each p.parts as r (r.id)}
          <tr class:void={r.void}>
            <td>{r.id}{r.void ? ' ○' : ''}</td><td>{fmtAt(r.a, 'sectionArea', 2)}</td><td>{fmtFine(r.yc, 1)}</td><td>{fmtFine(r.zc, 1)}</td>
            <td>{fmtAt(r.iy, 'sectionInertia', 2)}</td><td>{fmtAt(r.iz, 'sectionInertia', 2)}</td><td>{r.n.toFixed(2)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </details>
</div>

<style>
  .props { font-size: 0.7rem; color: var(--st-text-2); }
  table { border-collapse: collapse; width: 100%; }
  th { text-align: left; font-weight: normal; color: var(--st-text-3); padding: 1px 4px 1px 0; white-space: nowrap; }
  td { text-align: right; font-family: var(--st-mono, monospace); color: var(--st-text); padding: 1px 0 1px 4px; }
  td.u { text-align: left; color: var(--st-text-3); font-family: inherit; }
  .parts th, .parts td { text-align: right; padding: 1px 3px; }
  tr.void td { color: var(--st-text-3); }
  .note { margin: 0 0 4px; font-size: 0.66rem; color: var(--st-text-3); line-height: 1.35; }
  summary { cursor: pointer; padding: 4px 0; }
</style>
