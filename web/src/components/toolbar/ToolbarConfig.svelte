<script lang="ts">
  import InfoTip from '../InfoTip.svelte';
  import { axialColors } from '../../lib/theme/axial-colors.svelte';
  import NoticeSettings from '../notices/NoticeSettings.svelte';
  import { axesStore } from '../../lib/axes/axes.svelte';
  import { projectSettings } from '../../lib/store/project-settings.svelte';
  import { upLabel } from '../../lib/axes/frame';
  import { uiStore, resultsStore } from '../../lib/store';
  import LocaleSelect from '../LocaleSelect.svelte';
  import VariantSelect from '../VariantSelect.svelte';
  import { theme } from '../../lib/store/theme.svelte';
  import ModelColoursConfig from './ModelColoursConfig.svelte';

  /**
   * The floor sizes worth offering, in metres.
   *
   * Round numbers an order of magnitude apart: a test frame, a building, a
   * site, a district. `updateGrid` draws only a patch around the view, and drops
   * the finest lines when zoomed far out, so a 10 km floor does not ask for
   * twenty thousand line segments.
   */
  const GRID_EXTENTS = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
  import { authStore } from '../../lib/store/auth.svelte';
  import { usageConsent } from '../../lib/telemetry/consent.svelte';
  import { adConsent } from '../../lib/tracking/ad-consent.svelte';
  import '../../lib/tracking/ad-consent-i18n';
  import { legalHref, PRIVACY_PATH, USAGE_DATA_PATH } from '../../lib/legal/legal';
  import { t } from '../../lib/i18n';
  import { setLocale, OFFERED_LOCALES, i18n } from '../../lib/i18n/store.svelte';
  import { LOCALE_NAMES } from '../../lib/i18n/offered';
  import UnitInput from '../UnitInput.svelte';
  import { toQ, unitQ, unitsInUse } from '../../lib/store/display-units.svelte';
  import { announceDesignOn, DESIGN_LIMITS } from '../../lib/store/design-presence';
  import { designStageOffered } from '../../lib/features';
  import { diagramSides } from '../../lib/store/diagram-sides.svelte';
  import DiagramSideChips from '../results/DiagramSideChips.svelte';

  const gridSizeLabel = () => `${t('config.gridSpacing')} (${unitQ('length')})`;
  /** A floor extent in whole units: they are round numbers of metres, 20 to 10 000. */
  const extentLabel = (m: number) => String(Math.round(toQ(m, 'length')));

  function setUsageSharing(granted: boolean) {
    usageConsent.set(granted ? 'granted' : 'denied');
    if (authStore.isAuthenticated) void authStore.recordConsent('usage_analytics', granted).catch(() => {});
  }
  const axesSummary = $derived(t('axes.configSummary')
    .replace('{up}', upLabel(axesStore.frame).replace('+', ''))
    .replace('{hand}', t(axesStore.choice.hand === 'right' ? 'axes.right' : 'axes.left'))
    .replace('{local}', t(uiStore.axisConvention3D === 'leftHand' ? 'axes.left' : 'axes.right')));
  const is3D = $derived(uiStore.is3DWorkspace);
  const isPro = $derived(uiStore.appMode === 'pro');
  /** Options whose name says what they do: their tip is on hover, without a mark. */
  const PLAIN = $derived(new Set(['showAxes', 'showGrid', 'snapGrid', 'nodeIds', 'elementIds', 'shellIds', 'lengths', 'showLoads', 'showSupports', 'showValues', 'showReactions', 'hideLoadsWithDiagram', 'panelScrollbars', 'memberDims'].map((k) => t(`config.tip.${k}`))));
  const gridVisible = $derived(is3D ? uiStore.showGrid3D : uiStore.showGrid);
</script>

{#snippet check(tip: string | null, label: string, checked: boolean, set: (v: boolean) => void, testid?: string, disabled = false)}
  {@const plain = tip !== null && PLAIN.has(tip)}
  <label class="cfg-check" class:cfg-disabled={disabled} title={plain ? tip : undefined}>
    <input type="checkbox" {checked} {disabled} data-testid={testid} onchange={(e) => set(e.currentTarget.checked)} />
    <span>{label}{#if tip && !plain}<InfoTip text={tip} />{/if}</span>
  </label>
{/snippet}

<div class="cfg" data-tour="config-section">
  {#if uiStore.isMobile}
    <section class="cfg-sec">
      <h4 class="cfg-heading cfg-mobile-heading">{t('config.mobileSection')}</h4>
      <div class="cfg-field">
        <label for="cfg-phone-bar" title={t('config.tip.phoneBar')}>{t('config.phoneBar')}</label>
        <select id="cfg-phone-bar" bind:value={uiStore.phoneBarSide} data-testid="cfg-phone-bar">
          <option value="top">{t('config.phoneBarTop')}</option>
          <option value="bottom">{t('config.phoneBarBottom')}</option>
        </select>
      </div>
      <div class="cfg-field cfg-density">
        <label for="cfg-density">{t('config.touchDensity')}<InfoTip text={t('config.tip.touchDensity')} /></label>
        <select id="cfg-density" bind:value={uiStore.touchDensity} data-testid="cfg-density-select">
          <option value="compact">{t('config.densityCompact')}</option>
          <option value="comfortable">{t('config.densityComfortable')}</option>
        </select>
      </div>
    </section>
  {/if}

  <section class="cfg-sec" data-tour="cfg-view">
    <h4 class="cfg-heading">{t('config.view')}</h4>
    <div class="cfg-field">
      <label for="cfg-theme" title={t('config.tip.theme')}>{t('config.theme')}</label>
      <select id="cfg-theme" bind:value={theme.pref} data-testid="cfg-theme">
        <option value="dark">{t('config.themeDark')}</option>
        <option value="light">{t('config.themeLight')}</option>
        <option value="system">{t('config.themeSystem')}</option>
      </select>
    </div>
    {@render check(t('config.tip.showAxes'), t('config.showAxes'), is3D ? uiStore.showAxes3D : uiStore.showAxes,
      (v) => { if (is3D) uiStore.showAxes3D = v; else uiStore.showAxes = v; })}
    <div class="cfg-field">
      <label for="cfg-local-axes">{isPro ? t('config.localAxesMembers') : t('config.localAxes')}<InfoTip text={t('config.tip.localAxes')} /></label>
      <select id="cfg-local-axes" bind:value={uiStore.localAxesMode3D}>
        <option value="selected">{t('config.localAxesSelected')}</option>
        <option value="always">{t('config.localAxesAlways')}</option>
        <option value="never">{t('config.localAxesNever')}</option>
      </select>
    </div>
    {#if isPro}
      <div class="cfg-field">
        <label for="cfg-shell-axes">{t('config.localAxesShells')}<InfoTip text={t('config.tip.localAxesShells')} /></label>
        <select id="cfg-shell-axes" bind:value={uiStore.shellAxesMode3D}>
          <option value="selected">{t('config.localAxesSelected')}</option>
          <option value="always">{t('config.localAxesAlways')}</option>
          <option value="never">{t('config.localAxesNever')}</option>
        </select>
      </div>
    {/if}
    {#if is3D}
      <div class="cfg-field">
        <label for="cfg-render" title={t('config.tip.renderMode')}>{t('config.renderMode')}</label>
        <select id="cfg-render" bind:value={uiStore.renderMode3D}>
          <option value="wireframe">{t('config.wireframe')}</option>
          <option value="solid">{t('config.solid')}</option>
          <option value="sections">{t('config.sections')}</option>
        </select>
      </div>
      <div class="cfg-field">
        <label for="cfg-node-style">{t('config.nodeStyle')}<InfoTip text={t('config.tip.nodeStyle')} /></label>
        <select id="cfg-node-style" bind:value={uiStore.nodeStyle3D} data-testid="cfg-node-style">
          <option value="auto">{t('config.nodeStyleAuto')}</option>
          <option value="points">{t('config.nodeStylePoints')}</option>
          <option value="spheres">{t('config.nodeStyleSpheres')}</option>
        </select>
      </div>
      <div class="cfg-field">
        <label for="cfg-moments" title={t('config.tip.momentStyle')}>{t('config.momentStyle')}</label>
        <select id="cfg-moments" bind:value={uiStore.momentStyle3D}>
          <option value="double-arrow">{t('config.momentArrowDouble')}</option>
          <option value="curved">{t('config.momentArrowCurved')}</option>
        </select>
      </div>
      {#if uiStore.analysisMode === 'pro'}<ModelColoursConfig />{/if}
    {:else}
      <div class="cfg-field">
        <label for="cfg-color">{t('config.color')}<InfoTip text={t('config.tip.color')} /></label>
        <select id="cfg-color" bind:value={uiStore.elementColorMode}>
          <option value="uniform">{t('config.uniform')}</option>
          <option value="byMaterial">{t('config.byMaterial')}</option>
          <option value="bySection">{t('config.bySection')}</option>
          <option value="byGroup">{t('config.byGroup')}</option>
        </select>
      </div>
    {/if}
    {#if isPro}
      {@render check(t('config.smoothOrbitHint'), t('config.smoothOrbit'), uiStore.smoothOrbit3D, (v) => { uiStore.smoothOrbit3D = v; })}
    {/if}
  </section>

  <section class="cfg-sec" data-tour="cfg-grid">
    <h4 class="cfg-heading">{t('config.grid')}</h4>
    {@render check(t('config.tip.showGrid'), t('config.showGrid'), gridVisible,
      (v) => { if (is3D) uiStore.showGrid3D = v; else uiStore.showGrid = v; })}
    <div class="cfg-dependent" class:cfg-disabled={!gridVisible}>
      {@render check(t('config.tip.snapGrid'), t('config.snapGrid'), is3D ? uiStore.snapToGrid3D : uiStore.snapToGrid,
        (v) => { if (is3D) uiStore.snapToGrid3D = v; else uiStore.snapToGrid = v; })}
      <div class="cfg-field">
        <label title={t('config.tip.gridSize')}>{gridSizeLabel()}</label>
        <div class="cfg-num">
          <UnitInput
            value={is3D ? uiStore.gridSize3D : uiStore.gridSize}
            qty="length"
            unit={false}
            live
            min={0.001}
            onchange={(v) => { if (v > 0) { if (is3D) uiStore.gridSize3D = v; else uiStore.gridSize = v; } }}
          />
        </div>
      </div>
      {#if is3D}
        <div class="cfg-slider">
          <label for="cfg-grid-extent" title={t('config.tip.gridExtent')}>{t('config.gridExtent')}</label>
          <input
            id="cfg-grid-extent"
            type="range"
            min="0"
            max={GRID_EXTENTS.length - 1}
            step="1"
            value={Math.max(0, GRID_EXTENTS.indexOf(uiStore.gridExtent3D))}
            oninput={(e) => { uiStore.gridExtent3D = GRID_EXTENTS[parseInt(e.currentTarget.value)]; }}
            data-testid="cfg-grid-extent"
          />
          <span class="cfg-slider-val">{extentLabel(uiStore.gridExtent3D)} {unitQ('length')}</span>
        </div>
      {/if}
    </div>
  </section>

  <section class="cfg-sec" data-tour="cfg-model">
    <h4 class="cfg-heading">{t('config.model')}</h4>
    {@render check(t('config.tip.nodeIds'), t('config.nodeIds'), is3D ? uiStore.showNodeLabels3D : uiStore.showNodeLabels,
      (v) => { if (is3D) uiStore.showNodeLabels3D = v; else uiStore.showNodeLabels = v; }, 'cfg-node-ids')}
    {@render check(t('config.tip.elementIds'), t('config.elementIds'), is3D ? uiStore.showElementLabels3D : uiStore.showElementLabels,
      (v) => { if (is3D) uiStore.showElementLabels3D = v; else uiStore.showElementLabels = v; }, 'cfg-element-ids')}
    {#if is3D}
      {@render check(t('config.tip.shellIds'), t('config.shellIds'), uiStore.showShellLabels3D, (v) => { uiStore.showShellLabels3D = v; }, 'cfg-shell-ids')}
    {/if}
    {@render check(t('config.tip.lengths'), t('config.lengths'), is3D ? uiStore.showLengths3D : uiStore.showLengths,
      (v) => { if (is3D) uiStore.showLengths3D = v; else uiStore.showLengths = v; })}
    {@render check(t('config.tip.showLoads'), t('config.showLoads'), is3D ? uiStore.showLoads3D : uiStore.showLoads,
      (v) => { if (is3D) uiStore.showLoads3D = v; else uiStore.showLoads = v; })}
    {@render check(t('config.tip.showSupports'), t('config.showSupports'), uiStore.showSupports, (v) => { uiStore.showSupports = v; }, 'cfg-show-supports')}
    <div class="cfg-slider">
      <label for="cfg-label-size" title={t('config.tip.labelSize')}>{t('config.labelSize')}</label>
      <input id="cfg-label-size" type="range" data-testid="cfg-label-size"
        min={uiStore.labelScaleRange[0]} max={uiStore.labelScaleRange[1]} step="0.1"
        value={uiStore.labelScale}
        oninput={(e) => { uiStore.labelScale = parseFloat(e.currentTarget.value); }} />
      <span class="cfg-slider-val">{Math.round(uiStore.labelScale * 100)} %</span>
    </div>
    <!-- PRO sets the same factor from its load cases panel. -->
    {#if !isPro}
      <div class="cfg-slider">
        <label for="cfg-load-size" title={t('config.tip.loadSize')}>{t('config.loadSize')}</label>
        <input id="cfg-load-size" type="range" data-testid="cfg-load-size"
          min={uiStore.loadArrowScaleRange[0]} max={uiStore.loadArrowScaleRange[1]} step="0.1"
          value={uiStore.loadArrowScale}
          oninput={(e) => { uiStore.loadArrowScale = parseFloat(e.currentTarget.value); }} />
        <span class="cfg-slider-val">{Math.round(uiStore.loadArrowScale * 100)} %</span>
      </div>
    {/if}
    {#if !is3D}
      {@render check(t('config.tip.memberDims'), t('config.memberDims'), uiStore.showMemberDimensions, (v) => { uiStore.showMemberDimensions = v; }, 'cfg-member-dims')}
      {@render check(t('config.tip.autoSplit'), t('config.autoSplitElements'), uiStore.autoSplitOnNodePlace, (v) => { uiStore.autoSplitOnNodePlace = v; })}
    {/if}
  </section>

  <section class="cfg-sec" data-tour="cfg-results">
    <h4 class="cfg-heading">{t('config.resultsSection')}</h4>
    {@render check(t('config.tip.showValues'), t('config.showValues'), resultsStore.showDiagramValues, (v) => { resultsStore.showDiagramValues = v; })}
    {@render check(t('config.tip.showReactions'), t('config.showReactions'), resultsStore.showReactions, (v) => { resultsStore.showReactions = v; })}
    {@render check(t('config.tip.showConstraintForces'), t('config.showConstraintForces'), resultsStore.showConstraintForces, (v) => { resultsStore.showConstraintForces = v; })}
    {@render check(t('config.tip.hideLoadsWithDiagram'), t('config.hideLoadsWithDiagram'), uiStore.hideLoadsWithDiagram, (v) => { uiStore.hideLoadsWithDiagram = v; })}
    {@render check(t('config.tip.axialColorsSwapped'), t('config.axialColorsSwapped'), axialColors.swapped, (v) => { axialColors.swapped = v; }, 'cfg-axial-swapped')}
    {@render check(t('config.tip.drawPositiveTowardLocalAxes'), t('config.drawPositiveTowardLocalAxes'), diagramSides.towardLocal, (v) => { diagramSides.towardLocal = v; })}
    <DiagramSideChips />
    {@render check(t('config.tip.showPrimarySelector'), t('config.showPrimarySelector'), uiStore.showPrimarySelector, (v) => { uiStore.showPrimarySelector = v; })}
    <div class="cfg-dependent">
      {@render check(t('config.tip.showSecondarySelector'), t('config.showSecondarySelector'), uiStore.showSecondarySelector,
        (v) => { uiStore.showSecondarySelector = v; }, undefined, !uiStore.showPrimarySelector)}
    </div>
    {#if __PUBLIC_FEATURES__.proPlatesUnified}<NoticeSettings />{/if}
  </section>

  <section class="cfg-sec" data-tour="cfg-general">
    <h4 class="cfg-heading">{t('config.general')}</h4>
    <div class="cfg-field cfg-lang">
      <label for="cfg-lang" title={t('config.tip.language')}>{t('app.language')}</label>
      <div class="cfg-lang-pair">
        <LocaleSelect
          value={i18n.locale}
          options={OFFERED_LOCALES}
          label={(c) => LOCALE_NAMES[c as keyof typeof LOCALE_NAMES]}
          onChange={(c) => setLocale(c)}
          ariaLabel={t('app.language')}
          testid="cfg-lang"
        />
        <VariantSelect testid="cfg-variant" />
      </div>
    </div>
    <div class="cfg-field">
      <label for="cfg-units">{t('config.units')}<InfoTip text={t('config.tip.units')} /></label>
      <div class="cfg-axes">
        <span class="cfg-axes-summary" data-testid="cfg-units-now">{unitsInUse()}</span>
        <button type="button" id="cfg-units" class="cfg-btn" data-testid="cfg-units" onclick={() => projectSettings.show('units')}>{t('projectUnits.edit')}</button>
      </div>
    </div>
    {#if __PUBLIC_FEATURES__.globalAxes}
      <div class="cfg-field">
        <label for="cfg-axes-open">{t('axes.configLabel')}<InfoTip text={t('axes.configTip')} /></label>
        <div class="cfg-axes">
          <span class="cfg-axes-summary" data-testid="cfg-axes-summary">{axesSummary}</span>
          <button type="button" id="cfg-axes-open" class="cfg-btn" data-testid="cfg-axes-open" onclick={() => { axesStore.pickerOpen = true; }}>{t('axes.configOpen')}</button>
        </div>
      </div>
    {:else}
      <div class="cfg-field">
        <label for="cfg-axis-conv">{t('config.localAxes')}<InfoTip text={t('config.tip.axisConvention')} /></label>
        <select id="cfg-axis-conv" bind:value={uiStore.axisConvention3D} title={t('config.axisConventionHelp')}>
          <option value="rightHand">{t('config.rightHand')}</option>
          <option value="leftHand">{t('config.leftHand')}</option>
        </select>
      </div>
    {/if}
    {@render check(t('config.liveCalcTooltip'), t('config.liveCalc'), uiStore.liveCalc, (v) => { uiStore.liveCalc = v; }, 'cfg-live-calc')}
    {#if !uiStore.isMobile}
      {@render check(t('config.tip.panelScrollbars'), t('config.panelScrollbars'), uiStore.panelScrollbars, (v) => { uiStore.panelScrollbars = v; }, 'cfg-panel-scrollbars')}
    {/if}
    {#if uiStore.appMode === 'basico'}
      {@render check(t('config.eduInBasicHint'), t('config.eduInBasic'), uiStore.eduInBasic, (v) => { uiStore.eduInBasic = v; }, 'cfg-edu-in-basic')}
    {/if}
    {#if isPro && designStageOffered()}
      {@render check(t('config.designInProSummary'), t('config.designInPro'), uiStore.designInPro,
        (v) => { uiStore.designInPro = v; if (v) announceDesignOn(); }, 'cfg-design-in-pro')}
      <details class="cfg-limits" data-testid="cfg-design-limits">
        <summary>{t('config.designLimits.title')}</summary>
        <p>{t('config.designLimits.rule')}</p>
        <ul>
          {#each DESIGN_LIMITS as key (key)}<li>{t(`config.designLimits.${key}`)}</li>{/each}
        </ul>
      </details>
    {/if}
  </section>

  {#if __PUBLIC_FEATURES__.accounts && (authStore.usageTelemetryEnabled || adConsent.available)}
    <section class="cfg-sec" data-testid="cfg-privacy">
      <h4 class="cfg-heading">{t('usage.settingsHeading')}</h4>
      {#if authStore.usageTelemetryEnabled}
        {@render check(null, t('usage.share'), usageConsent.granted, setUsageSharing, 'cfg-usage-sharing')}
        <p class="cfg-hint">{t('usage.settingsHint')} <a href={legalHref(USAGE_DATA_PATH, i18n.locale)} target="_blank" rel="noopener noreferrer">{t('usage.whatIsSent')}</a></p>
      {/if}
      {#if adConsent.available}
        {@render check(null, t('adConsent.label'), adConsent.granted, (v) => adConsent.decide(v ? 'granted' : 'denied', { reload: false }), 'cfg-ad-cookies')}
        <p class="cfg-hint">{t('adConsent.settingHint')} <a href={legalHref(PRIVACY_PATH, i18n.locale)} target="_blank" rel="noopener noreferrer">{t('adConsent.privacy')}</a></p>
      {/if}
    </section>
  {/if}
</div>

<style>
  .cfg {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    padding: 0 0.2rem 0.6rem;
    font-size: 0.8rem;
    color: var(--st-text);
  }

  .cfg-sec {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }

  .cfg-heading {
    margin: 0 0 0.15rem;
    padding: 0.35rem 0 0.25rem;
    border-bottom: 1px solid var(--st-hair);
    font-family: var(--st-mono);
    font-size: 0.66rem;
    font-weight: 400;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--st-text-2);
  }

  .cfg-check {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 22px;
    cursor: pointer;
  }
  .cfg-check :global(.ht-wrap) { gap: 0.5rem; }
  .cfg-check input { margin: 0; flex: none; }

  .cfg-disabled {
    opacity: 0.4;
    pointer-events: none;
  }

  .cfg-dependent {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  .cfg-dependent > .cfg-check { padding-left: 1.35rem; }

  .cfg-field {
    display: grid;
    grid-template-columns: minmax(6.5rem, 38%) minmax(0, 1fr);
    align-items: center;
    gap: 0.6rem;
    min-height: 26px;
  }
  .cfg-field label { color: var(--st-text-2); }
  .cfg-lang-pair { display: flex; flex-wrap: wrap; gap: 0.35rem; min-width: 0; }

  .cfg-field select {
    width: 100%;
    min-width: 0;
    height: 26px;
    padding: 0 0.35rem;
    font-size: 0.75rem;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text);
    cursor: pointer;
  }

  .cfg-num :global(input) {
    width: 80px;
    height: 26px;
    padding: 0 0.35rem;
    font-size: 0.75rem;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text);
  }

  .cfg-slider {
    display: grid;
    grid-template-columns: minmax(6.5rem, 38%) minmax(0, 1fr) 5.5em;
    align-items: center;
    gap: 0.6rem;
    min-height: 26px;
  }
  .cfg-slider label { color: var(--st-text-2); }
  .cfg-slider input[type="range"] { width: 100%; min-width: 0; margin: 0; accent-color: var(--st-accent); }
  .cfg-slider-val {
    text-align: right;
    font-variant-numeric: tabular-nums;
    font-size: 0.72rem;
    color: var(--st-text-3);
    white-space: nowrap;
  }

  .cfg-axes {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
  }
  .cfg-axes-summary { flex: 1; min-width: 0; font-size: 0.72rem; color: var(--st-text-2); }
  .cfg-btn {
    flex: none;
    height: 24px;
    padding: 0 10px;
    font: inherit;
    font-size: 0.72rem;
    color: var(--st-interactive);
    background: var(--st-surface-3);
    border: 1px solid var(--st-border);
    border-radius: var(--st-radius);
    cursor: pointer;
  }

  .cfg-hint {
    margin: -0.25rem 0 0.15rem 1.35rem;
    font-size: 0.68rem;
    line-height: 1.4;
    color: var(--st-text-3);
  }
  .cfg-hint a { color: var(--st-interactive, var(--st-accent)); }

  .cfg-limits {
    margin-left: 1.35rem;
    font-size: 0.7rem;
    color: var(--st-text-2);
  }
  .cfg-limits summary { cursor: pointer; }
  .cfg-limits p { margin: 0.3rem 0 0; color: var(--st-text-3); line-height: 1.4; }
  .cfg-limits ul { margin: 0.3rem 0 0; padding-left: 1rem; display: flex; flex-direction: column; gap: 3px; line-height: 1.4; }

  input[type="checkbox"] { accent-color: var(--st-accent); }
</style>
