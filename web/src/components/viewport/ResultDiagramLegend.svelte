<script lang="ts">
  /** The key to what the 3D viewport draws for the result on screen: its diagram's colour and name, or the two of an axial colouring, a free body or a utilisation map. */
  import { canvasTheme } from '../../lib/canvas/theme';
  import { t } from '../../lib/i18n';
  import { resultsStore, verificationStore } from '../../lib/store';
  import { COLORS, verificationColor, VERIFICATION_UNAVAILABLE_COLOR } from '../../lib/three/selection-helpers';
  import { DESPIECE_COL } from '../../lib/three/despiece-3d';
  import { diagramColors, envelopeColors, shapeColors } from '../../lib/three/result-colors';
  import type { Diagram3DKind } from '../../lib/engine/diagrams-3d';

  const DIAGRAM_LABEL_KEYS: Record<string, string> = {
    momentZ: 'viewport3d.momentZ',
    momentY: 'viewport3d.momentY',
    shearY:  'viewport3d.shearY',
    shearZ:  'viewport3d.shearZ',
    axial:   'viewport3d.axial',
    torsion: 'viewport3d.torsion',
    deformed:    'viewport3d.deformed',
    modeShape:   'viewport3d.modeShape',
    bucklingMode:'viewport3d.bucklingMode',
  };


  const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
  /** The colour the viewport paints the diagram in, from the same source the painters read. */
  function paintOf(dt: string): string | null {
    if (dt === 'deformed') return hex(COLORS.deformed);
    if (dt === 'modeShape') return hex(shapeColors().mode);
    if (dt === 'bucklingMode') return hex(shapeColors().buckling);
    if (dt in DIAGRAM_LABEL_KEYS) return diagramColors(dt as Diagram3DKind).text;
    return null;
  }
  /** The utilisation map's bands, read from the colour function that paints them. */
  const UTIL_BANDS: Array<[number, string]> = [[0.5, '≤ 0.5'], [0.9, '≤ 0.9'], [0.95, '≤ 0.95'], [1.0, '≤ 1.0 ⚠'], [1.1, '≤ 1.1 ✗'], [2, '> 1.1 ✗']];
  const diagramLegend = $derived.by(() => {
    const dt = resultsStore.screen.diagram;
    if (dt === 'none' || dt === 'axialColor' || dt === 'colorMap' || dt === 'verification') return null;
    const color = paintOf(dt);
    const key = DIAGRAM_LABEL_KEYS[dt];
    if (!color || !key) return null;
    return { name: t(key), color };
  });
</script>

{#if diagramLegend && resultsStore.screen.results3D}
  <div class="diagram-legend">
    {#if resultsStore.screen.envelopeActive && resultsStore.screen.envelope3D}
      <span class="legend-color" style:background={envelopeColors('pos').text}></span>
      <span class="legend-text">{t('viewport3d.envPlus')}</span>
      <span class="legend-color" style:background={envelopeColors('neg').text} style:margin-left="8px"></span>
      <span class="legend-text">{t('viewport3d.envMinus')}</span>
    {:else}
      <span class="legend-color" style="background: {diagramLegend.color};"></span>
      <span class="legend-text">{diagramLegend.name}</span>
    {/if}
    {#if resultsStore.overlayResults3D && resultsStore.overlayLabel}
      <span class="legend-color" style:background={hex(shapeColors().overlayLine)} style:margin-left="8px"></span>
      <span class="legend-text">{t('viewport3d.overlay').replace('{label}', resultsStore.overlayLabel)}</span>
    {/if}
  </div>
{/if}

<!--
  Axial-as-member-colour legend.
  
  Two colours with no key tell a reader nothing until somebody says which is
  which; the same pair of strings the 2D viewport paints.
-->
{#if resultsStore.screen.diagram === 'axialColor' && resultsStore.screen.results3D}
  {@const ink = canvasTheme()}
  <div class="diagram-legend">
    <span class="legend-color" style:background={ink.tension}></span>
    <span class="legend-text">{t('viewport.tension')}</span>
    <span class="legend-color" style:background={ink.compression} style:margin-left="8px"></span>
    <span class="legend-text">{t('viewport.compression')}</span>
  </div>
{/if}

{#if resultsStore.diagramType === 'despiece' && resultsStore.results3D}
  <div class="diagram-legend">
    <span class="legend-color" style:background={DESPIECE_COL.axial}></span>
    <span class="legend-text">{t('despiece.legendAxial')}</span>
    <span class="legend-color" style:background={DESPIECE_COL.shear} style:margin-left="8px"></span>
    <span class="legend-text">{t('despiece.legendShear')}</span>
    <span class="legend-color" style:background={DESPIECE_COL.moment} style:margin-left="8px"></span>
    <span class="legend-text">{t('despiece.legendMoment')}</span>
    <span class="legend-color" style:background={DESPIECE_COL.reaction} style:margin-left="8px"></span>
    <span class="legend-text">{t('despiece.legendReaction')}</span>
    <span class="legend-text" style="margin-left: 10px; opacity: 0.7; font-style: italic;">{t('despiece.legendNote')}</span>
  </div>
{/if}

<!-- Verification color legend: utilization is demand/capacity, plus the three
     honest display states (current / stale / unavailable). -->
{#if resultsStore.diagramType === 'verification' && (verificationStore.hasResults || verificationStore.hasDemandData)}
  <div class="diagram-legend verification-legend" data-testid="overlay-legend">
    <span class="legend-text legend-util-label">u = D/C</span>
    {#each UTIL_BANDS as [r, label], i (label)}
      <span class="legend-color" style:background={hex(verificationColor(r))} style:margin-left={i ? '6px' : null}></span>
      <span class="legend-text">{label}</span>
    {/each}
    <span class="legend-sep">|</span>
    <span class="legend-color legend-current" data-testid="overlay-legend-current" style:background={hex(verificationColor(0.3))}></span>
    <span class="legend-text">{t('design.overlay.current')}</span>
    <span class="legend-color legend-stale" data-testid="overlay-legend-stale"></span>
    <span class="legend-text">&#8987; {t('design.overlay.stale')}</span>
    <span class="legend-color legend-unavailable" data-testid="overlay-legend-unavailable" style:background={hex(VERIFICATION_UNAVAILABLE_COLOR)}></span>
    <span class="legend-text">&#9675; {t('design.overlay.unavailable')}</span>
  </div>
{/if}

<style>
  .diagram-legend {
    display: flex;
    align-items: center;
    gap: 6px;
    background: color-mix(in srgb, var(--st-bg) 85%, transparent);
    padding: 5px 12px;
    border-radius: 5px;
    border: 1px solid var(--st-hair-strong);
    pointer-events: none;
    z-index: 10;
  }

  .legend-color {
    width: 12px;
    height: 12px;
    border-radius: 2px;
    flex-shrink: 0;
  }

  .legend-text {
    color: var(--st-text-2);
    font-size: 0.78rem;
    font-family: monospace;
  }

  .legend-util-label { opacity: 0.75; margin-right: 2px; }
  .legend-sep { color: var(--st-hair-strong); margin: 0 6px; font-size: 0.78rem; }
  /* Stale = desaturated status colour + diagonal hatch, so "not current" reads
     without relying on hue alone. */
  .legend-stale {
    margin-left: 6px;
    background: repeating-linear-gradient(45deg, var(--st-text-3) 0 3px, var(--st-hair-strong) 3px 6px);
  }
  .legend-unavailable { margin-left: 6px; }
  .legend-current { margin-left: 0; }
</style>
