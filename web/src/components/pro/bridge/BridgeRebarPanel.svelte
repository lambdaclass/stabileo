<script lang="ts">
  import InfoTip from '../../InfoTip.svelte';
  /**
   * Step 8, the reinforcement as the site builds it: every element of the bridge by family (girders,
   * deck, diaphragms, piers, bearings), each with the checks its bars answer and their article, its
   * bars and a drawing; the precaster's strand schedule and the stressing record; the bearing
   * schedule with the pads and the seats; the bending schedule marked and weighed, to CSV, Excel and
   * BVBS. Covers and bar sizes are set here and never send the bridge back to its analysis.
   */
  import { t, tp, i18n } from '../../../lib/i18n';
  import BridgeNum from './BridgeNum.svelte';
  import BridgeRebarDrawing from './BridgeRebarDrawing.svelte';
  import RcBarSketch from '../rc-sheets/RcBarSketch.svelte';
  import { bridgeUi } from '../../../lib/store/bridge.svelte';
  import { bridgeData } from '../../../lib/bridge/apply';
  import { rebarOf, type RebarSpec } from '../../../lib/bridge/spec';
  import { governingRatio, type RebarElement } from '../../../lib/bridge/rebar/types';
  import { ratioStatus } from '../../../lib/bridge/checks';
  import { ecKey } from '../../../lib/bridge/codes';
  import { developedLength } from '../../../lib/rc-sheets/shape';
  import { bridgeRebarNow, downloadBridgeRebar, elementName, supportName } from '../../../lib/store/bridge-rebar.svelte';
  import { uiStore } from '../../../lib/store';

  const now = $derived(bridgeRebarNow());
  const spec = $derived(bridgeData()?.spec ?? null);
  const r = $derived(rebarOf(bridgeUi.draft));
  const FAMILIES: Array<{ key: string; kinds: RebarElement['kind'][] }> = [
    { key: 'girders', kinds: ['girder'] },
    { key: 'deck', kinds: ['deck', 'slabDeck', 'box', 'deckPier'] },
    { key: 'diaphragms', kinds: ['diaphragm'] },
    { key: 'piers', kinds: ['cap', 'column'] },
    { key: 'bearings', kinds: ['pedestal'] },
  ];
  let open = $state<string | null>(null);
  const set = (patch: Partial<RebarSpec>) => bridgeUi.setRebar(patch);
  const fmt = (v: number, unit: string) => (unit === 'mm²' || unit === 'mm' || unit === 'kN' || unit === 'kNm' ? v.toFixed(0) : v.toFixed(2));
  const unitText = (u: string) => (u === 'kNm' ? 'kN·m' : u);
  const ratioText = (v: number) => (Number.isFinite(v) ? v.toFixed(2) : '∞');
  const n0 = $derived(new Intl.NumberFormat(i18n.locale, { maximumFractionDigits: 0 }));
  const worst = (els: RebarElement[]) => Math.max(0, ...els.map(governingRatio));
  function select(e: RebarElement) { if (e.members?.length) uiStore.selectElements([...e.members]); }
</script>

{#if !now}
  <section class="pk-card" data-testid="bridge-rebar">
    <h5 class="pk-heading">{t('bridge.rebar.title')}</h5>
    <p class="pk-hint">{t('bridge.rebar.none')}</p>
  </section>
{:else}
  {@const rb = now.rb}
  {@const s = now.schedule}
  <section class="pk-card" data-testid="bridge-rebar">
    <h5 class="pk-heading">{t('bridge.rebar.title')}<InfoTip text={t('bridge.rebar.hint')} /></h5>
    <p class="br-total" data-testid="bridge-rebar-total">{tp('bridge.rebar.total', { kg: n0.format(s.total.kg), waste: n0.format(s.total.withWaste), pct: Math.round(s.waste * 100) })}</p>
    <p class="pk-hint">{s.byDiameter.map((d) => `Ø${d.dia}: ${n0.format(d.kg)} kg`).join(' · ')}</p>
    <div class="pk-row br-exp">
      <button class="pk-btn" onclick={() => downloadBridgeRebar('xlsx')} data-testid="bridge-rebar-xlsx">{t('bridge.rebar.xlsx')}</button>
      <button class="pk-btn" onclick={() => downloadBridgeRebar('csv')} data-testid="bridge-rebar-csv">{t('bridge.rebar.csv')}</button>
      <button class="pk-btn" onclick={() => downloadBridgeRebar('bvbs')} data-testid="bridge-rebar-bvbs">{t('rcSheets.bbs.bvbs')}</button>
    </div>
  </section>

  <details class="pk-card br-d" data-testid="bridge-rebar-settings">
    <summary>{t('bridge.rebar.settings')} <span class="br-sum">{tp('bridge.rebar.settingsSummary', { top: Math.round(r.coverTop * 1000), bot: Math.round(r.coverBottom * 1000), sub: Math.round(r.coverSub * 1000) })}</span></summary>
    <div class="br-grid">
      <BridgeNum label={t('bridge.rebar.coverTop')} unit="mm" scale={1000} digits={0} value={r.coverTop} onchange={(v) => set({ coverTop: v })} testid="bridge-rebar-cover-top" />
      <BridgeNum label={t('bridge.rebar.coverBottom')} unit="mm" scale={1000} digits={0} value={r.coverBottom} onchange={(v) => set({ coverBottom: v })} />
      <BridgeNum label={t('bridge.rebar.coverSub')} unit="mm" scale={1000} digits={0} value={r.coverSub} onchange={(v) => set({ coverSub: v })} />
      {#each [['deckBar', 'bridge.rebar.deckBar'], ['capBar', 'bridge.rebar.capBar'], ['columnBar', 'bridge.rebar.columnBar'], ['tieBar', 'bridge.rebar.tieBar']] as const as [k, label] (k)}
        <label class="br-l">{t(label)}
          <select value={String(r[k])} onchange={(ev) => set({ [k]: Number(ev.currentTarget.value) })} data-testid="bridge-rebar-{k}">
            {#each [10, 12, 16, 20, 25, 32] as d (d)}<option value={String(d)}>Ø{d}</option>{/each}
          </select>
        </label>
      {/each}
      <BridgeNum label={t('bridge.rebar.elastomerG')} unit="MPa" value={r.elastomerG} onchange={(v) => set({ elastomerG: v })} />
    </div>
  </details>

  {#each FAMILIES as f (f.key)}
    {@const els = rb.elements.filter((e) => f.kinds.includes(e.kind))}
    {#if els.length}
      {@const w = worst(els)}
      <details class="pk-card br-d" data-testid="bridge-rebar-family-{f.key}">
        <summary>{t(`bridge.rebar.family.${f.key}`)} <span class="br-sum">{els.length} · η <span class="br-r {ratioStatus(w)}">{ratioText(w)}</span></span></summary>
        <table class="br-t">
          <tbody>
            {#each els as e (e.key)}
              {@const g = governingRatio(e)}
              <tr class:on={open === e.key}>
                <td><button class="br-link" onclick={() => { open = open === e.key ? null : e.key; select(e); }} data-testid="bridge-rebar-el-{e.key}">{elementName(e, now.ranks)}</button></td>
                <td class="br-bars">{e.bars.slice(0, 3).map((b) => `${b.count} Ø${b.dia}${b.spacing ? ` @ ${Math.round(b.spacing * 1000)}` : ''}`).join(' · ')}</td>
                <td><span class="br-r {ratioStatus(g)}" data-testid="bridge-rebar-ratio-{e.key}">{ratioText(g)}</span></td>
              </tr>
              {#if open === e.key}
                <tr><td colspan="3" class="br-detail" data-testid="bridge-rebar-detail">
                  <BridgeRebarDrawing {e} />
                  <table class="br-t inner">
                    <thead><tr><th>{t('bridge.wb.check')}</th><th>{t('bridge.wb.demand')}</th><th>{t('bridge.wb.capacity')}</th><th>η</th></tr></thead>
                    <tbody>
                      {#each e.checks as c, i (i)}
                        <tr>
                          <td>{t(`bridge.rebar.check.${c.key}`)} <span class="br-art">{c.clause}</span></td>
                          <td>{fmt(c.demand, c.unit)} {unitText(c.unit)}</td><td>{fmt(c.capacity, c.unit)}</td>
                          <td><span class="br-r {ratioStatus(c.ratio)}">{ratioText(c.ratio)}</span></td>
                        </tr>
                      {/each}
                    </tbody>
                  </table>
                  <table class="br-t inner">
                    <thead><tr><th>{t('bridge.rebar.bar')}</th><th>n</th><th>Ø</th><th>s (mm)</th><th>L (m)</th></tr></thead>
                    <tbody>
                      {#each e.bars as b, i (i)}
                        <tr><td>{t(`bridge.rebar.bar.${b.role}`)}</td><td>{b.count}</td><td>{b.dia}</td><td>{b.spacing ? Math.round(b.spacing * 1000) : '—'}</td><td>{developedLength(b.shape).toFixed(2)}</td></tr>
                      {/each}
                    </tbody>
                  </table>
                  {#if e.zones}
                    <p class="pk-hint">{e.zones.map((z) => `${z.from.toFixed(2)}–${z.to.toFixed(2)} m: Ø${z.dia} × ${z.legs} @ ${Math.round(z.spacing * 1000)}`).join(' · ')}</p>
                  {/if}
                  {#each e.notes as n (n)}<p class="pk-hint">{t(n)}</p>{/each}
                </td></tr>
              {/if}
            {/each}
          </tbody>
        </table>
        {#if f.key === 'bearings'}
          <h6 class="br-sub">{t('bridge.rebar.bearingSchedule')}<InfoTip text={t('bridge.rebar.bearingHint')} /></h6>
          <table class="br-t" data-testid="bridge-rebar-bearings">
            <thead><tr><th>{t('bridge.results.support')}</th><th>{t('bridge.rebar.type')}</th><th>{t(ecKey('bridge.rebar.vertical', spec?.code))}</th><th>{t('bridge.rebar.horizontal')}</th><th>Δ (mm)</th><th>{t('bridge.rebar.pad')}</th><th>η</th></tr></thead>
            <tbody>
              {#each rb.bearings as b, i (i)}
                {@const g = Math.max(0, ...b.checks.map((c) => c.ratio))}
                <tr>
                  <td>{supportName(b.support)} · {now.ranks.get(b.line)}</td><td>{t(`bridge.bearing.${b.kind}`)}{b.count > 1 ? ` ×${b.count}` : ''}</td>
                  <td>{b.serviceMax.toFixed(0)} / {b.serviceMin.toFixed(0)} · {b.strength.toFixed(0)}</td><td>{b.horizontal.toFixed(0)}</td><td>{b.movement.toFixed(1)}</td>
                  <td>{b.pad ? `${Math.round(b.pad.L * 1000)}×${Math.round(b.pad.W * 1000)}, ${b.pad.layers}×${Math.round(b.pad.hri * 1000)}` : '—'}</td>
                  <td>{#if b.checks.length}<span class="br-r {ratioStatus(g)}" title={b.checks.map((c) => `${t(`bridge.rebar.check.${c.key}`)} ${ratioText(c.ratio)}`).join('\n')}>{ratioText(g)}</span>{:else}—{/if}</td>
                </tr>
              {/each}
            </tbody>
          </table>
          {#if rb.seats.length}
          <h6 class="br-sub">{t('bridge.rebar.seats')}</h6>
          <table class="br-t" data-testid="bridge-rebar-seats">
            <tbody>
              {#each rb.seats as st (st.support)}
                <tr><td>{supportName(st.support)}</td><td>N ≥ {Math.round(st.required * 1000)} mm</td><td>{st.provided === null ? t('bridge.rebar.seatAbutment') : `${Math.round(st.provided * 1000)} mm`}</td>
                  <td>{#if st.check}<span class="br-r {ratioStatus(st.check.ratio)}">{ratioText(st.check.ratio)}</span>{/if}</td></tr>
              {/each}
            </tbody>
          </table>
          {/if}
        {/if}
      </details>
    {/if}
  {/each}

  {#if rb.strands.length}
    <details class="pk-card br-d" data-testid="bridge-rebar-strands">
      <summary>{t('bridge.rebar.strandSchedule')} <span class="br-sum">{rb.strands.length}</span></summary>
      {#each rb.strands as st, i (i)}
        <p class="pk-hint">{tp(ecKey('bridge.rebar.strandHead', spec?.code), { n: st.girders.length, L: st.length.toFixed(2), count: st.count, d: st.strand, P: st.jackPerStrand.toFixed(1), total: Math.round(st.jackTotal), dl: Math.round(st.elongation * 1000), fci: st.fci })}</p>
        <table class="br-t">
          <thead><tr><th>{t('bridge.strands.row')} (mm)</th><th>{t('bridge.strands.count')}</th><th>{t('bridge.strands.debond')}</th><th>{t('bridge.strands.debondLength')} (m)</th></tr></thead>
          <tbody>
            {#each st.rows as row (row.y)}<tr><td>{Math.round(row.y * 1000)}</td><td>{row.count}</td><td>{row.debonded}</td><td>{row.debondLength.toFixed(2)}</td></tr>{/each}
            {#if st.harped}<tr><td>{Math.round(st.harped.yEnd * 1000)} → {Math.round(st.harped.yHold * 1000)}</td><td>{st.harped.count}</td><td colspan="2">{tp('bridge.rebar.holdDown', { x: st.harped.holdFromEnd.toFixed(2) })}</td></tr>{/if}
          </tbody>
        </table>
      {/each}
    </details>
  {/if}

  {#if rb.stressing}
    {@const st = rb.stressing}
    <details class="pk-card br-d" data-testid="bridge-rebar-stressing">
      <summary>{t('bridge.rebar.stressing')} <span class="br-sum">{st.tendons} × {st.strands} Ø{st.strand}</span></summary>
      <p class="pk-hint">{tp('bridge.rebar.stressingHead', { P: Math.round(st.jackForce), a: Math.round(st.elongation.start * 1000), b: st.elongation.end === null ? '—' : Math.round(st.elongation.end * 1000), set: st.setLength.toFixed(1) })}</p>
      <table class="br-t">
        <thead><tr><th>s (m)</th><th>y (m)</th><th>{t('bridge.rebar.forceStressed')}</th><th>{t('bridge.rebar.forceTransfer')}</th><th>{t('bridge.rebar.forceFinal')}</th></tr></thead>
        <tbody>{#each st.stations as x (x.s)}<tr><td>{x.s.toFixed(1)}</td><td>{x.height.toFixed(3)}</td><td>{x.stressed.toFixed(0)}</td><td>{x.transfer.toFixed(0)}</td><td>{x.final.toFixed(0)}</td></tr>{/each}</tbody>
      </table>
    </details>
  {/if}

  <details class="pk-card br-d" data-testid="bridge-rebar-schedule">
    <summary>{t('bridge.rebar.schedule')} <span class="br-sum">{s.rows.length} · {s.clause}</span></summary>
    <table class="br-t">
      <thead><tr><th>{t('bridge.rebar.mark')}</th><th>{t('bridge.rebar.element')}</th><th>Ø</th><th>n</th><th>L (m)</th><th>kg</th><th></th></tr></thead>
      <tbody>
        {#each s.rows as row, i (i)}
          <tr>
            <td>{row.mark}</td><td class="br-el">{row.element}</td><td>{row.dia}</td><td>{row.total}</td><td>{row.unitLength.toFixed(2)}</td><td>{row.kg.toFixed(0)}</td>
            <td class="br-sk"><RcBarSketch shape={row.shape} /></td>
          </tr>
        {/each}
      </tbody>
    </table>
  </details>
{/if}

<style>
  .br-total { font-size: 0.76rem; margin: 4px 0 2px; }
  .br-exp { gap: 4px; }
  .br-d > summary { cursor: pointer; font-size: 0.74rem; font-weight: 600; display: flex; gap: 6px; align-items: baseline; }
  .br-sum { font-weight: 400; color: var(--st-text-3); font-size: 0.74rem; }
  .br-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr)); gap: 6px; align-items: end; margin-top: 6px; }
  .br-l { display: flex; flex-direction: column; gap: 2px; font-size: 0.74rem; color: var(--st-text-2); }
  .br-t { width: 100%; border-collapse: collapse; font-size: 0.74rem; margin-top: 4px; }
  .br-t th { text-align: left; font-weight: 500; color: var(--st-text-3); padding: 2px; }
  .br-t td { padding: 2px; border-top: 1px solid var(--st-hair); vertical-align: top; }
  .br-t.inner { margin: 4px 0; }
  .br-t tr.on > td { background: var(--st-surface-3); }
  .br-bars { color: var(--st-text-3); font-family: var(--st-mono); font-size: 0.74rem; }
  .br-el { max-width: 9rem; }
  .br-sk { width: 120px; }
  .br-detail { background: var(--st-surface-2); }
  .br-link { background: none; border: none; padding: 0; color: var(--st-interactive); cursor: pointer; font-size: inherit; text-align: left; }
  .br-art { display: block; color: var(--st-text-3); font-size: 0.74rem; }
  .br-r { font-family: var(--st-mono); }
  .br-r.ok { color: var(--st-ok); }
  .br-r.near { color: var(--st-warn); }
  .br-r.fail { color: var(--st-danger); font-weight: 600; }
  .br-sub { margin: 8px 0 2px; font-size: 0.74rem; font-weight: 500; color: var(--st-text-3); text-transform: uppercase; letter-spacing: 0.04em; }
</style>
