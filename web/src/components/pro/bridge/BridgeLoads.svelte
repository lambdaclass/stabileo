<script lang="ts">
  import InfoTip from '../../InfoTip.svelte';
  /** Step 5, the loads and the design data: the code and its vehicle, the superimposed dead loads, pedestrians, traffic, the stirrups and the deck's bars over the piers. */
  import { t, tp } from '../../../lib/i18n';
  import BridgeNum from './BridgeNum.svelte';
  import { bridgeUi } from '../../../lib/store/bridge.svelte';
  import { DEFAULT_SHADE, LIVE_LOAD, bridgeTemperature, ecKey, loadsCitation, temperatureRange } from '../../../lib/bridge/codes';
  import { girderEnd, type BridgeCode, type BridgeSpec } from '../../../lib/bridge/spec';

  const s = $derived(bridgeUi.draft);
  const edit = (fn: (x: BridgeSpec) => void) => bridgeUi.edit(fn);
  const code = $derived(LIVE_LOAD[s.code]);
  const ec = $derived(s.code === 'eurocode');
  const shade = $derived(s.loads.shade ?? DEFAULT_SHADE);
  const temp = $derived(ec ? { ...bridgeTemperature(s), min: shade.min + 8, max: shade.max + 2 } : temperatureRange(s.loads.climate, s.loads.setTemp));
  const cite = $derived(loadsCitation(s.code));
  const end = $derived(girderEnd(s.design));
  const vehicle = $derived.by(() => {
    const k = 260 / 12;
    return code.truck.map((a) => ({ x: 20 + a.offset * k, w: a.weight }));
  });
</script>

<section class="pk-card" data-testid="bridge-loads">
  <h5 class="pk-heading">{t('bridge.loads.code')}<InfoTip text={t(ecKey('bridge.loads.codeHint', s.code))} /></h5>
  <div class="pk-tabs" role="radiogroup" aria-label={t('bridge.loads.code')}>
    {#each Object.keys(LIVE_LOAD) as k (k)}
      <button class:on={s.code === k} role="radio" aria-checked={s.code === k} onclick={() => edit((x) => (x.code = k as BridgeCode))} data-testid="bridge-code-{k}">{t(`bridge.code.${k}`)}</button>
    {/each}
  </div>
  <p class="pk-hint" data-testid="bridge-vehicle">{ec ? t('bridge.loads.vehicle.ec') : tp('bridge.loads.vehicle', { name: code.designation, axles: code.truck.map((a) => a.weight).join(' + '), tandem: code.tandem.map((a) => a.weight).join(' + '), lane: code.lane })}</p>
  <svg class="bl-svg" viewBox="0 0 300 54" aria-label={code.designation}>
    <rect x="12" y="14" width="210" height="18" rx="2" class="bl-truck" />
    {#each vehicle as a, i (i)}
      <circle cx={a.x} cy="38" r="5" class="bl-wheel" />
      <text x={a.x} y="52" class="bl-t">{a.w}</text>
    {/each}
    <text x="250" y="27" class="bl-t">{ec ? '+ 9 kN/m²' : `+ ${code.lane} kN/m`}</text>
  </svg>
</section>

<section class="pk-card">
  <h5 class="pk-heading">{t('bridge.loads.dead')}</h5>
  <div class="bl-grid">
    <BridgeNum label={t('bridge.loads.wearing')} unit="mm" scale={1000} digits={0} value={s.loads.wearing} onchange={(v) => edit((x) => (x.loads.wearing = v))} testid="bridge-wearing" />
    <BridgeNum label={t('bridge.loads.barrier')} unit="kN/m" value={s.loads.barrier} onchange={(v) => edit((x) => (x.loads.barrier = v))} testid="bridge-barrier" />
    <BridgeNum label={t('bridge.loads.utilities')} unit="kN/m²" value={s.loads.utilities} onchange={(v) => edit((x) => (x.loads.utilities = v))} />
  </div>
</section>

<section class="pk-card">
  <h5 class="pk-heading">{t('bridge.loads.live')}<InfoTip text={ec ? t('bridge.loads.liveHint.ec') : tp('bridge.loads.liveHint', { code: cite.code })} /></h5>
  <div class="bl-grid">
    {#if !ec}
      <BridgeNum label={t('bridge.loads.pedestrian')} unit="kN/m²" value={s.loads.pedestrian} onchange={(v) => edit((x) => (x.loads.pedestrian = v))} />
      <BridgeNum label={t('bridge.loads.adtt')} value={s.loads.adtt} step="1" onchange={(v) => edit((x) => (x.loads.adtt = Math.max(0, Math.round(v))))} testid="bridge-adtt" />
    {/if}
  </div>
</section>

<section class="pk-card" data-testid="bridge-horizontal">
  <h5 class="pk-heading">{t('bridge.loads.horizontal')}</h5>
  <div class="bl-grid">
    {#if ec}
      <BridgeNum label={t('bridge.loads.shadeMin')} unit="°C" value={shade.min} onchange={(v) => edit((x) => (x.loads.shade = { ...(x.loads.shade ?? DEFAULT_SHADE), min: v }))} testid="bridge-shade-min" />
      <BridgeNum label={t('bridge.loads.shadeMax')} unit="°C" value={shade.max} onchange={(v) => edit((x) => (x.loads.shade = { ...(x.loads.shade ?? DEFAULT_SHADE), max: v }))} testid="bridge-shade-max" />
    {:else}
      <label class="bl-l">{t('bridge.loads.climate')}
        <select value={s.loads.climate} onchange={(e) => edit((x) => (x.loads.climate = e.currentTarget.value as 'moderate' | 'cold'))} data-testid="bridge-climate">
          <option value="moderate">{t('bridge.loads.climate.moderate')}</option><option value="cold">{t('bridge.loads.climate.cold')}</option>
        </select>
      </label>
    {/if}
    <BridgeNum label={t('bridge.loads.setTemp')} unit="°C" value={s.loads.setTemp} onchange={(v) => edit((x) => (x.loads.setTemp = v))} />
    <label class="pk-check bl-l"><input type="checkbox" checked={s.loads.braking} onchange={(e) => edit((x) => (x.loads.braking = e.currentTarget.checked))} data-testid="bridge-braking" /> {t('bridge.loads.braking')}</label>
  </div>
  <p class="pk-hint" data-testid="bridge-temp-range">{tp(ecKey('bridge.loads.tempRange', s.code), { min: temp.min, max: temp.max, rise: temp.rise, fall: temp.fall, ref: cite.temperature, braking: cite.braking })}</p>
</section>

<section class="pk-card">
  <h5 class="pk-heading">{t('bridge.loads.design')}</h5>
  <div class="bl-grid">
    <BridgeNum label={t('bridge.loads.stirrupLegs')} value={s.design.stirrupLegs} step="1" onchange={(v) => edit((x) => (x.design.stirrupLegs = Math.max(1, Math.round(v))))} testid="bridge-stirrup-legs" />
    <BridgeNum label={t('bridge.loads.stirrupBar')} unit="mm" value={s.design.stirrupBar} onchange={(v) => edit((x) => (x.design.stirrupBar = v))} testid="bridge-stirrup-bar" />
    <BridgeNum label={t('bridge.loads.stirrupSpacing')} unit="m" value={s.design.stirrupSpacing} onchange={(v) => edit((x) => (x.design.stirrupSpacing = v))} testid="bridge-stirrup-spacing" />
    <BridgeNum label="fy" unit="MPa" value={s.design.fy} onchange={(v) => edit((x) => (x.design.fy = v))} />
    {#if s.deck.type === 'girders'}
      <BridgeNum label={t('bridge.loads.deckSteelNeg')} unit="cm²/m" value={s.design.deckSteelNeg} onchange={(v) => edit((x) => (x.design.deckSteelNeg = v))} testid="bridge-deck-steel" />
      <BridgeNum label={t('bridge.loads.endOverhang')} unit="m" value={end.overhang} onchange={(v) => edit((x) => (x.design.endOverhang = v))} testid="bridge-end-overhang" />
      <BridgeNum label={t('bridge.loads.bearingLength')} unit="m" value={end.bearing} onchange={(v) => edit((x) => (x.design.bearingLength = v))} testid="bridge-bearing-length" />
      <BridgeNum label={t('bridge.loads.endSteel')} unit="cm²" value={end.steel} onchange={(v) => edit((x) => (x.design.endSteel = v))} testid="bridge-end-steel" />
    {:else}
      <BridgeNum label={`${t('bridge.loads.slabSteel')}: ${t('bridge.loads.steelBottom')}`} unit="cm²/m" value={s.design.slabSteelBottom} onchange={(v) => edit((x) => (x.design.slabSteelBottom = v))} testid="bridge-slab-steel-bottom" />
      <BridgeNum label={`${t('bridge.loads.slabSteel')}: ${t('bridge.loads.steelTop')}`} unit="cm²/m" value={s.design.slabSteelTop} onchange={(v) => edit((x) => (x.design.slabSteelTop = v))} testid="bridge-slab-steel-top" />
    {/if}
  </div>
</section>

<section class="pk-card">
  <h5 class="pk-heading">{t('bridge.loads.mesh')}<InfoTip text={t('bridge.loads.meshHint')} /></h5>
  <BridgeNum label={t('bridge.loads.perSpan')} value={s.perSpan} step="1" onchange={(v) => edit((x) => (x.perSpan = Math.round(v)))} testid="bridge-per-span" />
</section>

<style>
  .bl-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr)); gap: 6px; align-items: end; }
  .bl-l { display: flex; flex-direction: column; gap: 2px; font-size: 0.68rem; color: var(--st-text-2); }
  .bl-l select { font-size: 0.72rem; }
  .bl-svg { width: 100%; height: auto; background: var(--st-surface-2); border-radius: var(--st-radius); margin: 4px 0; }
  .bl-truck { fill: var(--st-surface-3); stroke: var(--st-text-3); stroke-width: 0.8; }
  .bl-wheel { fill: var(--st-text-2); }
  .bl-t { font-size: 8px; fill: var(--st-text-2); text-anchor: middle; }
</style>
