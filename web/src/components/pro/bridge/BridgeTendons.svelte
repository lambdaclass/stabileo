<script lang="ts">
  import InfoTip from '../../InfoTip.svelte';
  /**
   * The post-tensioning of a slab or box deck: how many tendons and of what, the friction and the
   * wedge set, the long-term loss, and the profile along the bridge, drawn over the deck's
   * elevation with the force it keeps at stressing, at transfer and in the end.
   */
  import { t, tp } from '../../../lib/i18n';
  import BridgeNum from './BridgeNum.svelte';
  import BridgeDimsToggle from './BridgeDimsToggle.svelte';
  import BridgeChart, { type Series } from './BridgeChart.svelte';
  import { bridgeUi } from '../../../lib/store/bridge.svelte';
  import { concreteModulus } from '../../../lib/bridge/codes';
  import { boxProps, rectProps } from '../../../lib/bridge/girders';
  import { deckCentroid, deckDepth, refitTendons, totalLength, type BridgeSpec } from '../../../lib/bridge/spec';
  import { tendonArea, tendonForce, tendonHeight, type TendonPoint, type TendonSpec } from '../../../lib/bridge/tendons';

  const s = $derived(bridgeUi.draft);
  const tn = $derived(s.tendons);
  const td = (fn: (x: TendonSpec) => void) => bridgeUi.edit((x) => fn(x.tendons));
  const L = $derived(totalLength(s));
  const h = $derived(deckDepth(s.deck));
  const yc = $derived(deckCentroid(s.deck));
  const KINDS: TendonPoint['kind'][] = ['end', 'low', 'high'];

  const elev = $derived.by(() => {
    const W = 290, kx = W / Math.max(L, 1), ky = 60 / Math.max(h, 0.3);
    const Y = (y: number) => 70 - y * ky;
    const n = 120, pts = Array.from({ length: n + 1 }, (_, i) => (L * i) / n);
    let acc = 0;
    const supports = [0, ...s.spans.map((l) => (acc += l))];
    return { W, top: Y(h), bot: Y(0), cg: Y(yc), line: pts.map((x) => `${5 + x * kx},${Y(tendonHeight(tn.profile, x))}`).join(' '), points: tn.profile.map((p) => ({ x: 5 + p.s * kx, y: Y(p.y), kind: p.kind })), supports: supports.map((x) => 5 + x * kx) };
  });

  const force = $derived.by(() => {
    if (tn.count <= 0 || tn.profile.length < 2) return null;
    const props = s.deck.type === 'box' ? boxProps({ ...s.deck.box, top: s.deck.width }) : rectProps(s.deck.width, s.deck.slab);
    const xs = Array.from({ length: 81 }, (_, i) => (L * i) / 80);
    const e = yc - xs.reduce((n, x) => n + tendonHeight(tn.profile, x), 0) / xs.length;
    const f = tendonForce(tn, xs, (1 / props.a + (e * e) / props.ix) / 1000, concreteModulus(0.8 * s.deck.fcDeck));
    const series: Series[] = [
      { label: t('bridge.tendons.stressed'), ys: f.stressed, tone: 'c' },
      { label: t('bridge.tendons.transfer'), ys: f.transfer, tone: 'a' },
      { label: t('bridge.tendons.final'), ys: f.final, tone: 'b' },
    ];
    const jack = tn.jack * tn.fpu * tendonArea(tn) * 1000;
    const mean = f.final.reduce((n, v) => n + v, 0) / f.final.length;
    return { xs, series, jack, mean, es: f.es, set: f.setLength };
  });

  function refit() { bridgeUi.edit((x: BridgeSpec) => refitTendons(x)); }
</script>

<section class="pk-card" data-testid="bridge-tendons">
  <h5 class="pk-heading">{t('bridge.tendons.title')}<InfoTip text={t('bridge.tendons.hint')} /></h5>
  <div class="bt-grid">
    <BridgeNum label={t('bridge.tendons.count')} value={tn.count} step="1" onchange={(v) => td((x) => (x.count = Math.max(0, Math.round(v))))} testid="bridge-tendon-count" />
    <BridgeNum label={t('bridge.tendons.strands')} value={tn.strands} step="1" onchange={(v) => td((x) => (x.strands = Math.max(1, Math.round(v))))} />
    <label class="bt-l">{t('bridge.strands.diameter')}
      <select value={String(tn.strand)} onchange={(e) => td((x) => (x.strand = Number(e.currentTarget.value)))}>
        <option value="12.7">12.7 mm</option><option value="15.2">15.2 mm</option>
      </select>
    </label>
    <BridgeNum label={t('bridge.strands.fpu')} unit="MPa" value={tn.fpu} onchange={(v) => td((x) => (x.fpu = v))} />
    <BridgeNum label={t('bridge.tendons.jack')} unit="fpu" value={tn.jack} onchange={(v) => td((x) => (x.jack = v))} />
    <BridgeNum label="μ" value={tn.mu} onchange={(v) => td((x) => (x.mu = v))} />
    <BridgeNum label="K" unit="1/m" value={tn.k} digits={5} onchange={(v) => td((x) => (x.k = v))} />
    <BridgeNum label={t('bridge.tendons.set')} unit="mm" value={tn.set} onchange={(v) => td((x) => (x.set = v))} />
    <label class="bt-l">{t('bridge.tendons.ends')}
      <select value={tn.ends} onchange={(e) => td((x) => (x.ends = e.currentTarget.value as 'start' | 'both'))}>
        <option value="start">{t('bridge.tendons.ends.start')}</option><option value="both">{t('bridge.tendons.ends.both')}</option>
      </select>
    </label>
    <BridgeNum label={t('bridge.tendons.longTerm')} unit="MPa" value={tn.longTerm} onchange={(v) => td((x) => (x.longTerm = v))} />
  </div>
  {#if tn.count <= 0}<p class="pk-hint" data-testid="bridge-tendons-none">{t('bridge.tendons.none')}</p>{/if}
</section>

<section class="pk-card">
  <div class="bt-head"><h5 class="pk-heading">{t('bridge.tendons.profile')}</h5><BridgeDimsToggle /></div>
  <svg class="bt-svg" viewBox="0 0 300 80" aria-label={t('bridge.tendons.profile')}>
    <rect x="5" y={elev.top} width={elev.W} height={elev.bot - elev.top} class="bt-deck" />
    <line x1="5" x2={5 + elev.W} y1={elev.cg} y2={elev.cg} class="bt-cg" />
    {#each elev.supports as x, i (i)}<line x1={x} x2={x} y1={elev.bot} y2={elev.bot + 6} class="bt-sup" />{/each}
    <polyline points={elev.line} class="bt-tendon" />
    {#each elev.points as p, i (i)}<circle cx={p.x} cy={p.y} r="2.4" class="bt-pt {p.kind}" />{/each}
    {#if bridgeUi.dims}
      {#each tn.profile as q, i (i)}<text x={elev.points[i]!.x} y={elev.points[i]!.y + (q.kind === 'low' ? 8 : -4)} class="bt-lab" class:hot={bridgeUi.hot === `ty${i}`} text-anchor={i === 0 ? 'start' : i === tn.profile.length - 1 ? 'end' : 'middle'}>{q.y.toFixed(2)}</text>{/each}
    {/if}
  </svg>
  <table class="bt-t" data-testid="bridge-tendon-profile">
    <thead><tr><th>{t('bridge.axis.distance')} (m)</th><th>{t('bridge.tendons.height')} (m)</th><th>{t('bridge.axis.kind')}</th><th></th></tr></thead>
    <tbody>
      {#each tn.profile as p, i (i)}
        <tr>
          <td><input type="number" value={Number(p.s.toFixed(3))} onchange={(e) => td((x) => { x.profile[i]!.s = Number(e.currentTarget.value) || 0; x.profile.sort((a, b) => a.s - b.s); })} /></td>
          <td><input type="number" value={Number(p.y.toFixed(3))} onfocus={() => (bridgeUi.hot = `ty${i}`)} onblur={() => (bridgeUi.hot = null)} onchange={(e) => td((x) => (x.profile[i]!.y = Number(e.currentTarget.value) || 0))} data-testid="bridge-tendon-y-{i}" /></td>
          <td><select value={p.kind} onchange={(e) => td((x) => (x.profile[i]!.kind = e.currentTarget.value as TendonPoint['kind']))}>
            {#each KINDS as k (k)}<option value={k}>{t(`bridge.tendons.kind.${k}`)}</option>{/each}
          </select></td>
          <td>{#if tn.profile.length > 2 && i > 0 && i < tn.profile.length - 1}<button class="pk-btn pk-btn-icon" onclick={() => td((x) => x.profile.splice(i, 1))} aria-label={t('bridge.remove')}>×</button>{/if}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <button class="pk-btn" onclick={refit} data-testid="bridge-tendon-refit">{t('bridge.tendons.refit')}</button>
</section>

{#if force}
  <section class="pk-card" data-testid="bridge-tendon-force">
    <BridgeChart title={t('bridge.tendons.force')} unit="kN" xs={force.xs} series={force.series} marks={elev.supports.map((x) => ((x - 5) / elev.W) * L)} />
    <p class="pk-hint">{tp('bridge.tendons.summary', { aps: (tendonArea(tn) * 1e4).toFixed(1), pj: force.jack.toFixed(0), pe: force.mean.toFixed(0), es: force.es.toFixed(0), set: force.set.toFixed(1) })}</p>
  </section>
{/if}

<style>
  .bt-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr)); gap: 6px; align-items: end; }
  .bt-l { display: flex; flex-direction: column; gap: 2px; font-size: 0.74rem; color: var(--st-text-2); }
  .bt-l select { font-size: 0.74rem; }
  .bt-svg { width: 100%; height: auto; background: var(--st-surface-2); border-radius: var(--st-radius); margin: 4px 0; }
  .bt-deck { fill: var(--st-surface-3); stroke: var(--st-text-3); stroke-width: 0.6; }
  .bt-cg { stroke: var(--st-text-3); stroke-dasharray: 3 2; stroke-width: 0.5; }
  .bt-sup { stroke: var(--st-text-2); stroke-width: 1.2; }
  .bt-tendon { fill: none; stroke: var(--st-vermillion); stroke-width: 1.4; }
  .bt-pt { fill: var(--st-surface); stroke: var(--st-vermillion); stroke-width: 1; }
  .bt-pt.end { fill: var(--st-vermillion); }
  .bt-t { width: 100%; border-collapse: collapse; font-size: 0.74rem; }
  .bt-head { display: flex; align-items: baseline; gap: 6px; }
  .bt-lab { font-size: 5.5px; fill: var(--st-text-2); font-family: var(--st-mono); }
  .bt-lab.hot { fill: var(--st-accent); font-weight: 600; }
  .bt-t th { text-align: left; font-weight: 500; color: var(--st-text-3); padding: 2px; }
  .bt-t input, .bt-t select { width: 100%; min-width: 0; font-size: 0.74rem; }
</style>
