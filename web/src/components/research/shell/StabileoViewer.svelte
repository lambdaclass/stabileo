<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { rs } from '../i18n';
  import { researchAssetBase } from './assets';
  /**
   * Stabileo's viewer on a research page: the app's ScalarFieldViewer from its own bundle
   * (research-wasm/viewer/, built by research/fracture/shauer-2025/wasm/build.sh), mounted here and
   * fed with this component's props. Takes the props of ScalarFieldViewer, plain data only, and
   * requires `plane`.
   */
  import { viewerInteraction } from './viewer-interaction';
  import { holdPrerender } from '../../../lib/prerender-hold';
  import { onDestroy, onMount, tick, untrack } from 'svelte';
  import { theme } from '../../../lib/store/theme.svelte';
  import type { ScalarFieldPlane } from '../../viewport/scalar-field-plane';

  type Props = Record<string, unknown> & {
    /** The plane the paper draws the model in: 'elevation' for anything standing (arches, frames, beams, specimens), 'plan' for plates and slabs seen from above. */
    plane: ScalarFieldPlane;
    oninteract?: () => void;
  };
  let { oninteract = () => {}, plane, ...props }: Props = $props();
  const diagnostics = import.meta.env.VITE_E2E === '1';
  const viewerProps = () => ({ locale: publicI18n.locale, renderDiagnostics: diagnostics, ...props, plane });
  let host: HTMLDivElement;
  let handle: { update(p: Record<string, unknown>): void; destroy(): void } | null = null;
  let failed = $state(false);
  const BASE = `${researchAssetBase}viewer/`;

  onMount(() => {
    if (!document.querySelector(`link[data-research-viewer]`)) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = `${BASE}viewer.css`;
      link.dataset.researchViewer = '';
      document.head.appendChild(link);
      const script = document.createElement('link');
      script.rel = 'modulepreload';
      script.href = `${BASE}viewer.js`;
      script.dataset.researchViewer = '';
      document.head.appendChild(script);
    }
    let cancelled = false;
    holdPrerender(import(/* @vite-ignore */ `${BASE}viewer.js`))
      .then((m: { mountScalarFieldViewer: (el: HTMLElement, p: Record<string, unknown>) => typeof handle }) => {
        if (cancelled) return;
        mountViewer = () => {
          mountedTheme = untrack(() => theme.current);
          return m.mountScalarFieldViewer(host, untrack(viewerProps));
        };
        handle = mountViewer();
      })
      .catch((err) => {
        console.warn('research: the viewer bundle could not be loaded', err);
        failed = true;
      });
    return () => {
      cancelled = true;
    };
  });

  $effect(() => {
    const next = viewerProps();
    handle?.update(next);
  });

  let mountViewer: (() => typeof handle) | null = null;
  let mountedTheme: string | null = null;
  $effect(() => {
    const t = theme.current;
    if (t === mountedTheme || !mountViewer) return;
    void tick().then(() => {
      handle?.destroy();
      handle = mountViewer!();
    });
  });

  onDestroy(() => handle?.destroy());
  const strings = $derived(rs());
</script>

<div class="rs-viewer-host" bind:this={host} use:viewerInteraction={() => oninteract()}>
  {#if failed}<p class="rs-viewer-failed">{strings.viewerUnavailable}</p>{/if}
</div>

<style>
  .rs-viewer-host :global(button), .rs-viewer-host :global(input) { min-width: 44px; min-height: 44px; }
  .rs-viewer-host :global(.sfv-wrap *) { font-size: max(12px, 0.75rem); }
  .rs-viewer-host :global(.sfv-toolbar) { flex-wrap: wrap; }
  .rs-viewer-host :global(.shell-legend) { max-width: calc(100% - 24px); }

  .rs-viewer-failed {
    color: var(--fg-2);
    font-size: 0.9rem;
    padding: 2rem 1rem;
    text-align: center;
    border: 1px dashed var(--hair);
  }
</style>
