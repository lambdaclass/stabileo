<script lang="ts">
  import InfoTip from '../../InfoTip.svelte';
  /**
   * The strands of a precast girder: the rows in the bottom flange (a click on a free slot adds the
   * pair it belongs to, a click on the outermost strand of a row takes it off), how many of each
   * row are sheathed and how far, the harped group, and the steel and the environment the losses
   * depend on. Bridge mode's strands step and a prestressed girder of the model both edit with it.
   */
  import { t, tp } from '../../../lib/i18n';
  import BridgeNum from './BridgeNum.svelte';
  import BridgeDim from './BridgeDim.svelte';
  import BridgeDimsToggle from './BridgeDimsToggle.svelte';
  import { bridgeUi } from '../../../lib/store/bridge.svelte';
  import { iOutline, iProps, strandSlots, type IDims } from '../../../lib/bridge/girders';
  import { STRAND_AREA, type PrestressSpec } from '../../../lib/bridge/spec';
  import { strandAt, totalStrandArea } from '../../../lib/bridge/prestress';

  let { dims, prestress, span, edit }: { dims: IDims; prestress: PrestressSpec; span: number; edit: (fn: (p: PrestressSpec) => void) => void } = $props();

  const p = $derived(prestress);
  const g = $derived(dims);
  const gp = $derived(iProps(dims));
  const slots = $derived(strandSlots(g));
  const ps = (fn: (x: PrestressSpec) => void) => edit(fn);
  const count = $derived(p.rows.reduce((n, r) => n + r.count, 0) + p.harped.count);
  const mid = $derived(strandAt(p, span, span / 2));

  const k = $derived(240 / Math.max(g.h, g.bt, g.bb));
  const X = (x: number) => 130 + x * k;
  const Y = (y: number) => 10 + (g.h - y) * k;
  const outline = $derived(iOutline(g).map(([x, y]) => `${X(x)},${Y(y)}`).join(' '));

  /** The slots of a row filled from the middle outward. */
  function filled(max: number, n: number): number[] {
    const order = Array.from({ length: max }, (_, i) => i).sort((a, b) => Math.abs(a - (max - 1) / 2) - Math.abs(b - (max - 1) / 2) || a - b);
    return order.slice(0, n);
  }
  function rowOf(y: number) { return p.rows.findIndex((r) => Math.abs(r.y - y) < 1e-6); }
  /** The row's count once the pair this slot belongs to is filled, or emptied (odd rows have their middle strand alone). */
  const fillTo = (m: number, rank: number) => (m % 2 === 0 ? rank - (rank % 2) + 2 : rank === 0 ? 1 : rank + (rank % 2 === 1 ? 2 : 1));
  const emptyTo = (m: number, rank: number) => (m % 2 === 0 ? rank - (rank % 2) : rank === 0 ? 0 : rank - (rank % 2 === 1 ? 0 : 1));
  function click(y: number, max: number, slot: number) {
    ps((x) => {
      let i = x.rows.findIndex((r) => Math.abs(r.y - y) < 1e-6);
      if (i < 0) { x.rows.push({ y, count: 0, debondCount: 0, debondLength: 0 }); x.rows.sort((a, b) => a.y - b.y); i = x.rows.findIndex((r) => Math.abs(r.y - y) < 1e-6); }
      const r = x.rows[i]!;
      const rank = filled(max, max).indexOf(slot);
      r.count = Math.min(max, rank < r.count ? emptyTo(max, rank) : fillTo(max, rank));
      r.debondCount = Math.min(r.debondCount, r.count);
      if (r.count === 0) x.rows.splice(i, 1);
    });
  }

  const elev = $derived.by(() => {
    const W = 280, kx = W / span, ky = 40 / g.h;
    const yOf = (y: number) => 52 - y * ky;
    const h = p.harped;
    const harp = h.count > 0 ? [[0, h.yEnd], [h.hold * span, h.yHold], [(1 - h.hold) * span, h.yHold], [span, h.yEnd]].map(([x, y]) => `${10 + x! * kx},${yOf(y!)}`).join(' ') : '';
    const sheaths = p.rows.filter((r) => r.debondCount > 0 && r.debondLength > 0).map((r) => ({ y: yOf(r.y), w: r.debondLength * kx }));
    return { W, harp, sheaths, top: yOf(g.h), bot: yOf(0), kx, yOf };
  });
</script>

<section class="pk-card" data-testid="bridge-strands">
  <div class="bt-head"><h5 class="pk-heading">{t('bridge.strands.layout')}<InfoTip text={t('bridge.strands.hint')} /></h5><BridgeDimsToggle /></div>
  <svg class="bt-svg" viewBox="0 0 260 {Y(0) + 12}" aria-label={t('bridge.strands.layout')}>
    <polygon points={outline} class="bt-girder" />
    {#each slots as row (row.y)}
      {@const r = p.rows[rowOf(row.y)]}
      {@const on = filled(row.max, r?.count ?? 0)}
      {@const sheathed = filled(row.max, r?.count ?? 0).slice(-(r?.debondCount ?? 0) || on.length)}
      {#each Array.from({ length: row.max }, (_, i) => i) as i (i)}
        {@const x = (i - (row.max - 1) / 2) * 0.05}
        <circle cx={X(x)} cy={Y(row.y)} r={Math.max(2, 0.007 * k)} class="bt-slot" class:on={on.includes(i)} class:sheathed={(r?.debondCount ?? 0) > 0 && sheathed.includes(i)}
                role="button" tabindex="0" aria-label={`${Math.round(row.y * 1000)} mm`} onclick={() => click(row.y, row.max, i)} onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); click(row.y, row.max, i); } }} data-testid="bridge-slot-{Math.round(row.y * 1000)}-{i}" />
      {/each}
    {/each}
    {#if p.harped.count > 0}
      <circle cx={X(0)} cy={Y(p.harped.yHold)} r={Math.max(3, 0.01 * k)} class="bt-harp" />
      <circle cx={X(0)} cy={Y(p.harped.yEnd)} r={Math.max(3, 0.01 * k)} class="bt-harp end" />
    {/if}
    <line x1={X(-g.bb / 2) - 6} y1={Y(gp.yb)} x2={X(g.bb / 2) + 6} y2={Y(gp.yb)} class="bt-cg" />
    {#if bridgeUi.dims}
      <BridgeDim x1={X(g.bt / 2) + 14} y1={Y(g.h)} x2={X(g.bt / 2) + 14} y2={Y(0)} off={-6} size={6} label={`h ${Math.round(g.h * 1000)}`} />
      <text x={X(-g.bb / 2) - 8} y={Y(gp.yb) + 2} class="bt-lab end">yb {Math.round(gp.yb * 1000)}</text>
      {#each p.rows as r (r.y)}<text x={X(g.bb / 2) + 4} y={Y(r.y) + 2} class="bt-lab">{Math.round(r.y * 1000)}</text>{/each}
    {/if}
  </svg>
  <p class="pk-hint" data-testid="bridge-strand-summary">{tp('bridge.strands.summary', { n: count, aps: (totalStrandArea(p) * 1e4).toFixed(2), e: (gp.yb - mid.yps).toFixed(3) })}</p>

  <table class="bt-t" data-testid="bridge-rows">
    <thead><tr><th>{t('bridge.strands.row')} (mm)</th><th>{t('bridge.strands.count')}</th><th>{t('bridge.strands.debond')}</th><th>{t('bridge.strands.debondLength')} (m)</th></tr></thead>
    <tbody>
      {#each p.rows as r, i (r.y)}
        <tr>
          <td>{Math.round(r.y * 1000)}</td>
          <td><input type="number" min="0" value={r.count} onchange={(e) => ps((x) => (x.rows[i]!.count = Math.max(0, Math.round(Number(e.currentTarget.value) || 0))))} data-testid="bridge-row-count-{i}" /></td>
          <td><input type="number" min="0" value={r.debondCount} onchange={(e) => ps((x) => (x.rows[i]!.debondCount = Math.max(0, Math.round(Number(e.currentTarget.value) || 0))))} data-testid="bridge-row-debond-{i}" /></td>
          <td><input type="number" min="0" value={r.debondLength} onchange={(e) => ps((x) => (x.rows[i]!.debondLength = Math.max(0, Number(e.currentTarget.value) || 0)))} /></td>
        </tr>
      {/each}
    </tbody>
  </table>
</section>

<section class="pk-card">
  <h5 class="pk-heading">{t('bridge.strands.harped')}</h5>
  <div class="bt-grid">
    <BridgeNum label={t('bridge.strands.count')} value={p.harped.count} step="1" onchange={(v) => ps((x) => (x.harped.count = Math.max(0, Math.round(v))))} testid="bridge-harped-count" />
    <BridgeNum label={t('bridge.strands.yEnd')} unit="m" value={p.harped.yEnd} onchange={(v) => ps((x) => (x.harped.yEnd = v))} dim="yEnd" />
    <BridgeNum label={t('bridge.strands.yHold')} unit="m" value={p.harped.yHold} onchange={(v) => ps((x) => (x.harped.yHold = v))} dim="yHold" />
    <BridgeNum label={t('bridge.strands.hold')} unit="L" value={p.harped.hold} onchange={(v) => ps((x) => (x.harped.hold = v))} dim="hold" />
  </div>
  <svg class="bt-svg" viewBox="0 0 300 70" aria-label={t('bridge.strands.harped')}>
    <rect x="10" y={elev.top} width={elev.W} height={elev.bot - elev.top} class="bt-girder" />
    {#each elev.sheaths as sh, i (i)}
      <line x1="10" y1={sh.y} x2={10 + sh.w} y2={sh.y} class="bt-sheath" />
      <line x1={10 + elev.W - sh.w} y1={sh.y} x2={10 + elev.W} y2={sh.y} class="bt-sheath" />
    {/each}
    {#if elev.harp}<polyline points={elev.harp} class="bt-harpline" />{/if}
    {#if bridgeUi.dims && p.harped.count > 0}
      <BridgeDim x1={10} y1={elev.bot} x2={10} y2={elev.yOf(p.harped.yEnd)} off={-5} size={5.5} dim="yEnd" label={p.harped.yEnd.toFixed(2)} />
      <BridgeDim x1={10 + p.harped.hold * span * elev.kx} y1={elev.bot} x2={10 + p.harped.hold * span * elev.kx} y2={elev.yOf(p.harped.yHold)} off={5} size={5.5} dim="yHold" label={p.harped.yHold.toFixed(2)} />
      <BridgeDim x1={10} y1={elev.bot + 5} x2={10 + p.harped.hold * span * elev.kx} y2={elev.bot + 5} off={0} size={5.5} dim="hold" label={`${p.harped.hold.toFixed(2)} L = ${(p.harped.hold * span).toFixed(2)} m`} />
    {/if}
  </svg>
</section>

<section class="pk-card">
  <h5 class="pk-heading">{t('bridge.strands.steel')}</h5>
  <div class="bt-grid">
    <label class="bt-l">{t('bridge.strands.diameter')}
      <select value={String(p.strand)} onchange={(e) => ps((x) => (x.strand = Number(e.currentTarget.value)))} data-testid="bridge-strand-diameter">
        {#each Object.keys(STRAND_AREA) as dmm (dmm)}<option value={dmm}>{dmm} mm</option>{/each}
      </select>
    </label>
    <BridgeNum label={t('bridge.strands.fpu')} unit="MPa" value={p.fpu} onchange={(v) => ps((x) => (x.fpu = v))} />
    <BridgeNum label={t('bridge.strands.jack')} unit="fpu" value={p.jack} onchange={(v) => ps((x) => (x.jack = v))} testid="bridge-jack" />
    <BridgeNum label={t('bridge.strands.humidity')} unit="%" value={p.humidity} onchange={(v) => ps((x) => (x.humidity = v))} />
    <label class="bt-l">{t('bridge.strands.corrosion')}
      <select value={p.corrosion} onchange={(e) => ps((x) => (x.corrosion = e.currentTarget.value as 'moderate' | 'severe'))}>
        <option value="moderate">{t('bridge.strands.corrosion.moderate')}</option><option value="severe">{t('bridge.strands.corrosion.severe')}</option>
      </select>
    </label>
    <label class="pk-check bt-l"><input type="checkbox" checked={p.topSteel} onchange={(e) => ps((x) => (x.topSteel = e.currentTarget.checked))} /> {t('bridge.strands.topSteel')}</label>
  </div>
</section>

<style>
  .bt-svg { width: 100%; height: auto; max-height: 300px; background: var(--st-surface-2); border-radius: var(--st-radius); margin: 4px 0; }
  .bt-girder { fill: var(--st-surface-3); stroke: var(--st-text-3); stroke-width: 0.8; }
  .bt-slot { fill: transparent; stroke: var(--st-hair-strong); stroke-width: 0.6; cursor: pointer; }
  .bt-slot.on { fill: var(--st-accent); stroke: var(--st-accent); }
  .bt-slot.on.sheathed { fill: var(--st-surface); stroke: var(--st-accent); stroke-width: 1.4; }
  .bt-harp { fill: var(--st-vermillion); }
  .bt-harp.end { fill: none; stroke: var(--st-vermillion); stroke-width: 1; }
  .bt-harpline { fill: none; stroke: var(--st-vermillion); stroke-width: 1.4; }
  .bt-sheath { stroke: var(--st-amber); stroke-width: 3; }
  .bt-cg { stroke: var(--st-text-3); stroke-dasharray: 3 2; stroke-width: 0.6; }
  .bt-head { display: flex; align-items: baseline; gap: 6px; }
  .bt-lab { font-size: 6px; fill: var(--st-text-3); font-family: var(--st-mono); }
  .bt-lab.end { text-anchor: end; }
  .bt-t { width: 100%; border-collapse: collapse; font-size: 0.74rem; }
  .bt-t th { text-align: left; font-weight: 500; color: var(--st-text-3); padding: 2px; }
  .bt-t input { width: 100%; min-width: 0; font-size: 0.74rem; }
  .bt-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr)); gap: 6px; align-items: end; }
  .bt-l { display: flex; flex-direction: column; gap: 2px; font-size: 0.74rem; color: var(--st-text-2); }
  .bt-l select { font-size: 0.74rem; }
</style>
