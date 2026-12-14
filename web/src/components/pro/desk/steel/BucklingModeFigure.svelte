<script lang="ts">
  import type { BucklingMode } from '../../../../lib/design-contract/check-row';
  import { t } from '../../../../lib/i18n';

  let { mode }: { mode: BucklingMode } = $props();
  const W = 300, H = 60, PAD = 4;
  const sx = (x: number) => PAD + (x / mode.length) * (W - 2 * PAD);
  const sy = (v: number) => H / 2 - v * (H / 2 - PAD);
  const line = (k: 'u' | 'phi') => mode.points.map((p) => `${sx(p.x).toFixed(1)},${sy(p[k]).toFixed(1)}`).join(' ');
</script>

<figure class="bmf" data-testid="steel-sheet-buckling-mode">
  <svg viewBox="0 0 {W} {H}" role="img" aria-label={t('steelSheet.mode.title')}>
    <rect class="here" x={sx(mode.from)} y="0" width={Math.max(1, sx(mode.to) - sx(mode.from))} height={H} />
    <line class="axis" x1={PAD} y1={H / 2} x2={W - PAD} y2={H / 2} />
    <polyline class="u" points={line('u')} />
    <polyline class="phi" points={line('phi')} />
  </svg>
  <figcaption><span class="k u"></span>{t('steelSheet.mode.lateral')} <span class="k phi"></span>{t('steelSheet.mode.twist')} <span class="k here"></span>{t('steelSheet.mode.here')}</figcaption>
</figure>

<style>
  .bmf { margin: 2px 0 4px; }
  svg { width: 100%; max-width: 420px; height: auto; display: block; }
  .here { fill: var(--st-surface-3); }
  .axis { stroke: var(--st-hair); stroke-width: 1; }
  polyline { fill: none; stroke-width: 1.5; }
  .u { stroke: var(--st-value); }
  .phi { stroke: var(--st-text-2); stroke-dasharray: 3 2; }
  figcaption { font-size: 0.62rem; color: var(--st-text-3); display: flex; gap: 4px; align-items: center; flex-wrap: wrap; }
  .k { display: inline-block; width: 12px; height: 0; border-top: 2px solid; margin-left: 6px; }
  .k.u { border-color: var(--st-value); }
  .k.phi { border-color: var(--st-text-2); border-top-style: dashed; }
  .k.here { height: 8px; border: none; background: var(--st-surface-3); }
</style>
