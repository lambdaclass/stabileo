<script lang="ts">
  import { onMount } from 'svelte';
  import { i18n, t, tp } from '../../lib/i18n';
  import { modelStore, uiStore } from '../../lib/store';
  import { architecture } from '../../lib/store/architecture';
  import { nameWeights, ownTheWeights, syncWeights, weightsOn } from '../../lib/building/weights';
  import { sceneCover } from '../../lib/viewport3d/scene-cover.svelte';
  import { ownThePasses } from '../../lib/building/network/passes';
  import { ownTheStoreys } from '../../lib/building/storey-height';
  import { buildingMode, BUILDING_MODES, ensureBuildingTexts, type BuildingMode } from '../../lib/building/mode.svelte';
  import { modeName } from '../../lib/building/mode-names';
  import { deskUi } from '../../lib/store/design-desk-ui.svelte';

  let top = $state(0);

  ownTheWeights();
  ownThePasses();
  ownTheStoreys();
  // The dictionary of the two modes loads with them, and a calculation may come first.
  nameWeights((mark) => { const s = tp('bim.weightOf', { mark }); return s.startsWith('bim.') ? mark : s; });
  // The calculation brings the weight up to date by itself; this only shows it as the drawing changes.
  $effect(() => { void modelStore.modelVersion; void architecture(); if (!weightsOn()) return; const wait = setTimeout(syncWeights, 200); return () => clearTimeout(wait); });

  onMount(() => {
    const asked = new URLSearchParams(location.search).get('building');
    if (asked && (BUILDING_MODES as readonly string[]).includes(asked)) void buildingMode.enter(asked as BuildingMode);
    const header = document.querySelector('.app-header');
    const measure = () => { top = header?.getBoundingClientRect().bottom ?? 0; };
    measure();
    const seen = new ResizeObserver(measure);
    if (header) seen.observe(header);
    window.addEventListener('resize', measure);
    return () => { seen.disconnect(); window.removeEventListener('resize', measure); };
  });

  $effect(() => { if (buildingMode.current) void ensureBuildingTexts(i18n.locale); });
  $effect(() => { if (buildingMode.current && uiStore.appMode !== 'pro') buildingMode.leave(); });
  // On a phone PRO's panel and its design desk cover the whole screen: turning the device would put them in front of the mode.
  $effect(() => {
    if (!buildingMode.current || !uiStore.isMobile) return;
    if (deskUi.open) deskUi.open = false;
    if (uiStore.rightDrawerOpen && uiStore.proActiveTab !== 'ai' && uiStore.proActiveTab !== 'settings') uiStore.rightDrawerOpen = false;
  });
  $effect(() => { if (buildingMode.failed) uiStore.toast(t('landing.loadFailed'), 'error'); });
  $effect(() => {
    const name = buildingMode.current ? modeName(buildingMode.current, i18n.locale) : '';
    const root = document.documentElement;
    if (name) { root.dataset.buildingMode = ''; root.style.setProperty('--building-mode', JSON.stringify(name)); } else { delete root.dataset.buildingMode; root.style.removeProperty('--building-mode'); }
  });

  const View = $derived(buildingMode.view);
  $effect(() => { sceneCover.on = !!View; return () => { sceneCover.on = false; }; });
</script>

{#if View}
  <div class="building-mode" style:top="{top}px" role="dialog" aria-modal="true" aria-label={buildingMode.current ? modeName(buildingMode.current, i18n.locale) : ''} data-testid="building-mode-{buildingMode.current}">
    <View />
  </div>
{/if}

<style>
  .building-mode { position: fixed; inset: 0; z-index: 60; background: var(--st-bg); color: var(--st-text); font-family: var(--st-sans); display: flex; flex-direction: column; overflow: hidden; }
  :global(html[data-building-mode] .msm-face) { font-size: 0 !important; }
  :global(html[data-building-mode] .mts-trigger .mts-badge), :global(html[data-building-mode] .mts-row.active .mts-badge) { font-size: 0 !important; }
  :global(html[data-building-mode] .mts-trigger .mts-badge::after), :global(html[data-building-mode] .mts-row.active .mts-badge::after) { content: var(--building-mode); font-size: 0.6rem; }
  @media (min-width: 768px) { :global(html[data-building-mode] .toast-container) { right: auto; left: 16px; bottom: 16px; } }
  :global(html[data-building-mode] .msm-face::after) { content: var(--building-mode); font-size: 0.8rem; }
</style>
