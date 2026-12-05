<script lang="ts">
  /** Step 3, the deck: its type and widths, the girders or the box, the cross-beams and the concretes. */
  import { t, tp } from '../../../lib/i18n';
  import Hint from '../Hint.svelte';
  import BridgeNum from './BridgeNum.svelte';
  import BridgeCrossSection from './BridgeCrossSection.svelte';
  import BridgeDimsToggle from './BridgeDimsToggle.svelte';
  import { bridgeUi } from '../../../lib/store/bridge.svelte';
  import { GIRDER_CATALOG, iProps } from '../../../lib/bridge/girders';
  import { designLanes, evenLanes, fitStrands, setDeckType, girderDims, refitTendons, roadway, type DeckSpec, type DeckType } from '../../../lib/bridge/spec';

  const d = $derived(bridgeUi.draft.deck);
  const deck = (fn: (x: DeckSpec) => void) => bridgeUi.edit((s) => fn(s.deck));
  const TYPES: DeckType[] = ['girders', 'slab', 'box'];
  const props = $derived(d.type === 'girders' ? iProps(girderDims(d)) : null);
  const overhang = $derived(d.width / 2 - ((d.girderCount - 1) * d.girderSpacing) / 2);
  /** Spread the girders evenly under the deck with overhangs near 40 % of the spacing. */
  function spread() { deck((x) => { x.girderSpacing = Math.round((x.width / (x.girderCount - 1 + 0.8)) * 100) / 100; }); }
  const road = $derived(roadway(d));
  const fixedLanes = $derived(!!d.lanes?.length);
  const num = (v: string) => Number(v.replace(',', '.'));
  function setLane(i: number, k: 'center' | 'width', v: number) { if (Number.isFinite(v)) deck((x) => { x.lanes![i]![k] = v; }); }
  function addLane() {
    deck((x) => {
      const ls = x.lanes!, r = roadway(x), last = ls[ls.length - 1];
      const free = last ? last.center - last.width / 2 - r.right : r.width;
      if (free < 3) return;
      const w = Math.min(3.6, free);
      ls.push({ center: Math.round((r.right + w / 2) * 1000) / 1000, width: w });
    });
  }
  function setType(v: DeckType) {
    bridgeUi.edit((s) => { const x = s.deck; setDeckType(s, v); if (v === 'slab' && x.slab < 0.4) x.slab = 0.6; if (v !== 'slab' && x.slab > 0.4) x.slab = 0.2; refitTendons(s); });
  }
</script>

<section class="pk-card" data-testid="bridge-deck">
  <div class="bd-head"><h5 class="pk-heading">{t('bridge.deck.type')}</h5><BridgeDimsToggle /></div>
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
    <BridgeNum label={t('bridge.deck.width')} unit="m" value={d.width} onchange={(v) => deck((x) => (x.width = v))} testid="bridge-deck-width" dim="width" />
    <BridgeNum label={t('bridge.deck.barrierLeft')} unit="m" value={d.barrierLeft} onchange={(v) => deck((x) => (x.barrierLeft = v))} dim="barrierLeft" />
    <BridgeNum label={t('bridge.deck.barrierRight')} unit="m" value={d.barrierRight} onchange={(v) => deck((x) => (x.barrierRight = v))} dim="barrierRight" />
    <BridgeNum label={t('bridge.deck.sidewalkLeft')} unit="m" value={d.sidewalkLeft} onchange={(v) => deck((x) => (x.sidewalkLeft = v))} testid="bridge-sidewalk-left" dim="sidewalkLeft" />
    <BridgeNum label={t('bridge.deck.sidewalkRight')} unit="m" value={d.sidewalkRight} onchange={(v) => deck((x) => (x.sidewalkRight = v))} dim="sidewalkRight" />
    <BridgeNum label={d.type === 'slab' ? t('bridge.deck.slabDepth') : t('bridge.deck.slab')} unit="m" value={d.slab} onchange={(v) => deck((x) => (x.slab = v))} testid="bridge-slab" dim="slab" />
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
      <BridgeNum label={t('bridge.deck.girderSpacing')} unit="m" value={d.girderSpacing} onchange={(v) => deck((x) => (x.girderSpacing = v))} testid="bridge-girder-spacing" dim="girderSpacing" />
    </div>
    <div class="pk-row bd-row">
      <span class="pk-label" class:bd-hot={bridgeUi.hot === 'overhang'} role="note" onpointerenter={() => (bridgeUi.hot = 'overhang')} onpointerleave={() => (bridgeUi.hot = null)}>{tp('bridge.deck.overhang', { m: overhang.toFixed(2) })}</span>
      <button class="pk-btn" onclick={spread} data-testid="bridge-girder-spread">{t('bridge.deck.spread')}</button>
    </div>
    {#if d.girderType === 'custom'}
      <div class="bd-grid">
        <BridgeNum label={t('bridge.deck.dim.h')} unit="mm" scale={1000} digits={0} value={d.custom.h} onchange={(v) => deck((x) => (x.custom.h = v))} testid="bridge-custom-h" dim="girderType" />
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
      <BridgeNum label={t('bridge.deck.dim.h')} unit="m" value={d.box.h} onchange={(v) => deck((x) => (x.box.h = v))} testid="bridge-box-h" dim="boxH" />
      <BridgeNum label={t('bridge.deck.box.bottom')} unit="m" value={d.box.bottom} onchange={(v) => deck((x) => (x.box.bottom = v))} dim="boxBottom" />
      <BridgeNum label={t('bridge.deck.box.tWeb')} unit="m" value={d.box.tWeb} onchange={(v) => deck((x) => (x.box.tWeb = v))} />
      <BridgeNum label={t('bridge.deck.box.tTop')} unit="m" value={d.box.tTop} onchange={(v) => deck((x) => (x.box.tTop = v))} />
      <BridgeNum label={t('bridge.deck.box.tBottom')} unit="m" value={d.box.tBottom} onchange={(v) => deck((x) => (x.box.tBottom = v))} />
      <BridgeNum label={t('bridge.deck.box.tTip')} unit="m" value={d.box.tTip} onchange={(v) => deck((x) => (x.box.tTip = v))} />
    </div>
  </section>
{/if}

<section class="pk-card" data-testid="bridge-lanes">
  <h5 class="pk-heading">{t('bridge.lanes.title')}</h5>
  <div class="pk-tabs" role="radiogroup" aria-label={t('bridge.lanes.title')}>
    <button class:on={!fixedLanes} role="radio" aria-checked={!fixedLanes} onclick={() => deck((x) => { delete x.lanes; })} data-testid="bridge-lanes-code">{t('bridge.lanes.code')}</button>
    <button class:on={fixedLanes} role="radio" aria-checked={fixedLanes} onclick={() => deck((x) => { if (!x.lanes?.length) x.lanes = evenLanes(x); })} data-testid="bridge-lanes-fixed">{t('bridge.lanes.fixed')}</button>
  </div>
  {#if !fixedLanes}
    <Hint text={tp('bridge.lanes.codeHint', { n: designLanes(road.width), w: road.width.toFixed(2) })} />
  {:else}
    <Hint text={t('bridge.lanes.fixedHint')} />
    <table class="bd-t" data-testid="bridge-lane-table">
      <thead><tr><th>{t('bridge.lanes.lane')}</th><th>{t('bridge.lanes.center')} (m)</th><th>{t('bridge.lanes.width')} (m)</th><th></th></tr></thead>
      <tbody>
        {#each d.lanes ?? [] as l, i (i)}
          <tr onpointerenter={() => (bridgeUi.hot = `lane${i}`)} onpointerleave={() => (bridgeUi.hot = null)}>
            <td>{i + 1}</td>
            <td><input type="number" step="0.05" value={l.center} onchange={(e) => setLane(i, 'center', num(e.currentTarget.value))} data-testid="bridge-lane-center-{i}" /></td>
            <td><input type="number" step="0.05" value={l.width} onchange={(e) => setLane(i, 'width', num(e.currentTarget.value))} data-testid="bridge-lane-width-{i}" /></td>
            <td>{#if (d.lanes?.length ?? 0) > 1}<button class="pk-btn pk-btn-icon" onclick={() => deck((x) => x.lanes!.splice(i, 1))} aria-label={t('bridge.remove')}>×</button>{/if}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <div class="pk-row">
      <button class="pk-btn" onclick={addLane} data-testid="bridge-lane-add">{t('bridge.lanes.add')}</button>
      <button class="pk-btn" onclick={() => deck((x) => (x.lanes = evenLanes(x)))} data-testid="bridge-lane-even">{t('bridge.lanes.even')}</button>
    </div>
  {/if}
</section>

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
  .bd-head { display: flex; align-items: baseline; gap: 6px; }
  .bd-hot { color: var(--st-accent); }
  .bd-t { width: 100%; border-collapse: collapse; font-size: 0.68rem; margin: 4px 0; }
  .bd-t th { text-align: left; font-weight: 500; color: var(--st-text-3); padding: 2px; }
  .bd-t td { padding: 1px 2px; }
  .bd-t input { width: 100%; min-width: 0; font-size: 0.7rem; }
</style>
