<script lang="ts">
  /** Step 3, the deck: its type and widths, the girders or the box, the cross-beams and the concretes. */
  import { t, tp } from '../../../lib/i18n';
  import Hint from '../Hint.svelte';
  import BridgeNum from './BridgeNum.svelte';
  import BridgeCrossSection from './BridgeCrossSection.svelte';
  import { bridgeUi } from '../../../lib/store/bridge.svelte';
  import { GIRDER_CATALOG, iProps } from '../../../lib/bridge/girders';
  import { fitStrands, girderDims, refitTendons, type DeckSpec, type DeckType } from '../../../lib/bridge/spec';

  const d = $derived(bridgeUi.draft.deck);
  const deck = (fn: (x: DeckSpec) => void) => bridgeUi.edit((s) => fn(s.deck));
  const TYPES: DeckType[] = ['girders', 'slab', 'box'];
  const props = $derived(d.type === 'girders' ? iProps(girderDims(d)) : null);
  const overhang = $derived(d.width / 2 - ((d.girderCount - 1) * d.girderSpacing) / 2);
  /** Spread the girders evenly under the deck with overhangs near 40 % of the spacing. */
  function spread() { deck((x) => { x.girderSpacing = Math.round((x.width / (x.girderCount - 1 + 0.8)) * 100) / 100; }); }
  function setType(v: DeckType) {
    bridgeUi.edit((s) => { const x = s.deck; x.type = v; if (v === 'slab' && x.slab < 0.4) x.slab = 0.6; if (v !== 'slab' && x.slab > 0.4) x.slab = 0.2; refitTendons(s); });
  }
</script>

<section class="pk-card" data-testid="bridge-deck">
  <h5 class="pk-heading">{t('bridge.deck.type')}</h5>
  <div class="pk-tabs" role="radiogroup" aria-label={t('bridge.deck.type')}>
    {#each TYPES as k (k)}
      <button class:on={d.type === k} role="radio" aria-checked={d.type === k} onclick={() => setType(k)} data-testid="bridge-deck-type-{k}">{t(`bridge.deck.kind.${k}`)}</button>
    {/each}
  </div>
  <Hint text={t(`bridge.deck.kind.${d.type}.hint`)} />
  <BridgeCrossSection deck={d} />
</section>

<section class="pk-card">
  <h5 class="pk-heading">{t('bridge.deck.widths')}</h5>
  <div class="bd-grid">
    <BridgeNum label={t('bridge.deck.width')} unit="m" value={d.width} onchange={(v) => deck((x) => (x.width = v))} testid="bridge-deck-width" />
    <BridgeNum label={t('bridge.deck.barrierLeft')} unit="m" value={d.barrierLeft} onchange={(v) => deck((x) => (x.barrierLeft = v))} />
    <BridgeNum label={t('bridge.deck.barrierRight')} unit="m" value={d.barrierRight} onchange={(v) => deck((x) => (x.barrierRight = v))} />
    <BridgeNum label={t('bridge.deck.sidewalkLeft')} unit="m" value={d.sidewalkLeft} onchange={(v) => deck((x) => (x.sidewalkLeft = v))} testid="bridge-sidewalk-left" />
    <BridgeNum label={t('bridge.deck.sidewalkRight')} unit="m" value={d.sidewalkRight} onchange={(v) => deck((x) => (x.sidewalkRight = v))} />
    <BridgeNum label={d.type === 'slab' ? t('bridge.deck.slabDepth') : t('bridge.deck.slab')} unit="m" value={d.slab} onchange={(v) => deck((x) => (x.slab = v))} testid="bridge-slab" />
    {#if d.type === 'girders'}<BridgeNum label={t('bridge.deck.haunch')} unit="m" value={d.haunch} onchange={(v) => deck((x) => (x.haunch = v))} />{/if}
  </div>
</section>

{#if d.type === 'girders'}
  <section class="pk-card" data-testid="bridge-girders">
    <h5 class="pk-heading">{t('bridge.deck.girders')}</h5>
    <div class="bd-grid">
      <label class="bd-l">{t('bridge.deck.girderType')}
        <select value={d.girderType} onchange={(e) => { const v = e.currentTarget.value; bridgeUi.edit((s) => { s.deck.girderType = v; fitStrands(s); }); }} data-testid="bridge-girder-type">
          {#each Object.keys(GIRDER_CATALOG) as k (k)}<option value={k}>{k}</option>{/each}
          <option value="custom">{t('bridge.deck.custom')}</option>
        </select>
      </label>
      <BridgeNum label={t('bridge.deck.girderCount')} value={d.girderCount} step="1" onchange={(v) => deck((x) => (x.girderCount = Math.max(2, Math.round(v))))} testid="bridge-girder-count" />
      <BridgeNum label={t('bridge.deck.girderSpacing')} unit="m" value={d.girderSpacing} onchange={(v) => deck((x) => (x.girderSpacing = v))} testid="bridge-girder-spacing" />
    </div>
    <div class="pk-row bd-row">
      <span class="pk-label">{tp('bridge.deck.overhang', { m: overhang.toFixed(2) })}</span>
      <button class="pk-btn" onclick={spread} data-testid="bridge-girder-spread">{t('bridge.deck.spread')}</button>
    </div>
    {#if d.girderType === 'custom'}
      <div class="bd-grid">
        <BridgeNum label={t('bridge.deck.dim.h')} unit="mm" scale={1000} digits={0} value={d.custom.h} onchange={(v) => deck((x) => (x.custom.h = v))} testid="bridge-custom-h" />
        <BridgeNum label={t('bridge.deck.dim.bt')} unit="mm" scale={1000} digits={0} value={d.custom.bt} onchange={(v) => deck((x) => (x.custom.bt = v))} />
        <BridgeNum label={t('bridge.deck.dim.tt')} unit="mm" scale={1000} digits={0} value={d.custom.tt} onchange={(v) => deck((x) => (x.custom.tt = v))} />
        <BridgeNum label={t('bridge.deck.dim.bw')} unit="mm" scale={1000} digits={0} value={d.custom.bw} onchange={(v) => deck((x) => (x.custom.bw = v))} />
        <BridgeNum label={t('bridge.deck.dim.bb')} unit="mm" scale={1000} digits={0} value={d.custom.bb} onchange={(v) => deck((x) => (x.custom.bb = v))} />
        <BridgeNum label={t('bridge.deck.dim.tb')} unit="mm" scale={1000} digits={0} value={d.custom.tb} onchange={(v) => deck((x) => (x.custom.tb = v))} />
        <BridgeNum label={t('bridge.deck.dim.topTaper')} unit="mm" scale={1000} digits={0} value={d.custom.topTaper[0]?.[1] ?? 0} onchange={(v) => deck((x) => (x.custom.topTaper = [[(x.custom.bt - x.custom.bw) / 2, v]]))} />
        <BridgeNum label={t('bridge.deck.dim.bottomTaper')} unit="mm" scale={1000} digits={0} value={d.custom.bottomTaper[1]} onchange={(v) => deck((x) => (x.custom.bottomTaper = [(x.custom.bb - x.custom.bw) / 2, v]))} />
      </div>
    {/if}
    {#if props}
      <p class="pk-hint" data-testid="bridge-girder-props">{tp('bridge.deck.props', { a: props.a.toFixed(4), i: props.ix.toFixed(4), yb: props.yb.toFixed(3) })}</p>
    {/if}
    <div class="bd-grid">
      <BridgeNum label={t('bridge.deck.diaphragms')} value={d.diaphragms} step="1" onchange={(v) => deck((x) => (x.diaphragms = Math.max(0, Math.round(v))))} />
      <BridgeNum label={t('bridge.deck.diaphragmThickness')} unit="m" value={d.diaphragmThickness} onchange={(v) => deck((x) => (x.diaphragmThickness = v))} />
    </div>
  </section>
{:else if d.type === 'box'}
  <section class="pk-card" data-testid="bridge-box">
    <h5 class="pk-heading">{t('bridge.deck.box')}</h5>
    <div class="bd-grid">
      <BridgeNum label={t('bridge.deck.dim.h')} unit="m" value={d.box.h} onchange={(v) => deck((x) => (x.box.h = v))} testid="bridge-box-h" />
      <BridgeNum label={t('bridge.deck.box.bottom')} unit="m" value={d.box.bottom} onchange={(v) => deck((x) => (x.box.bottom = v))} />
      <BridgeNum label={t('bridge.deck.box.tWeb')} unit="m" value={d.box.tWeb} onchange={(v) => deck((x) => (x.box.tWeb = v))} />
      <BridgeNum label={t('bridge.deck.box.tTop')} unit="m" value={d.box.tTop} onchange={(v) => deck((x) => (x.box.tTop = v))} />
      <BridgeNum label={t('bridge.deck.box.tBottom')} unit="m" value={d.box.tBottom} onchange={(v) => deck((x) => (x.box.tBottom = v))} />
      <BridgeNum label={t('bridge.deck.box.tTip')} unit="m" value={d.box.tTip} onchange={(v) => deck((x) => (x.box.tTip = v))} />
    </div>
  </section>
{/if}

<section class="pk-card">
  <h5 class="pk-heading">{t('bridge.deck.concrete')}</h5>
  <div class="bd-grid">
    {#if d.type === 'girders'}
      <BridgeNum label={t('bridge.deck.fcGirder')} unit="MPa" value={d.fcGirder} onchange={(v) => deck((x) => (x.fcGirder = v))} testid="bridge-fc-girder" />
      <BridgeNum label={t('bridge.deck.fciGirder')} unit="MPa" value={d.fciGirder} onchange={(v) => deck((x) => (x.fciGirder = v))} testid="bridge-fci-girder" />
    {/if}
    <BridgeNum label={t('bridge.deck.fcDeck')} unit="MPa" value={d.fcDeck} onchange={(v) => deck((x) => (x.fcDeck = v))} />
  </div>
</section>

<style>
  .bd-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr)); gap: 6px; margin-top: 4px; align-items: end; }
  .bd-l { display: flex; flex-direction: column; gap: 2px; font-size: 0.68rem; color: var(--st-text-2); }
  .bd-l select { font-size: 0.72rem; }
  .bd-row { margin-top: 4px; }
</style>
