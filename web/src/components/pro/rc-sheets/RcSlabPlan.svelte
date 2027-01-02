<script lang="ts">
  import { planAxis, planValue, planPoint } from '../../../lib/axes/plan-names';
  import { heldStatus } from '../../../lib/store/combination-gaps.svelte';
  import InfoTip from '../../InfoTip.svelte';
  import { i18n, t, tp, tpn } from '../../../lib/i18n';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import { meshArea, meshLabel } from '../../../lib/rc-sheets/bars';
  import { planDrawing, sufficientReach, type LevelPlan, type PlanBarDrawing } from '../../../lib/rc-sheets/slab-plan';
  import { offAlong } from '../../../lib/rc-sheets/plan-support';
  import { legLabelBox, placePlanLabels } from '../../../lib/rc-sheets/slab-plan-labels';
  import { localizeCriterion } from '../../../lib/rc-sheets/criteria';
  import ZoomFrame from './ZoomFrame.svelte';

  let { plan, highlight = [] }: { plan: LevelPlan; highlight?: string[] } = $props();
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  let show = $state({ base: true, bottom: true, top: true });
  let width = $state(1100);

  const PAD = 44, LEG_PX = 14, LABEL_PX = 9, CHAR_PX = 5.6, LEG_FONT_PX = 8, LEG_CHAR_PX = 4.9, GAP_PX = 3;
  const W = $derived(Math.max(640, Math.floor(width)));
  const box = $derived.by(() => {
    const xs = [...plan.panels.flatMap((p) => [p.rect.x0, p.rect.x1]), ...plan.beams.flatMap((b) => [b.x1, b.x2])];
    const ys = [...plan.panels.flatMap((p) => [p.rect.y0, p.rect.y1]), ...plan.beams.flatMap((b) => [b.y1, b.y2])];
    return { x0: Math.min(...xs) - 0.5, x1: Math.max(...xs) + 0.5, y0: Math.min(...ys) - 0.5, y1: Math.max(...ys) + 0.5 };
  });
  const k = $derived((W - 2 * PAD) / Math.max(box.x1 - box.x0, 1));
  const H = $derived((box.y1 - box.y0) * k + 2 * PAD);
  const sx = (x: number) => PAD + (x - box.x0) * k;
  const sy = (y: number) => PAD + (box.y1 - y) * k;
  const hMax = $derived(Math.max(0.1, ...plan.panels.map((p) => p.h)));
  const fold = $derived(Math.max(1, LEG_PX / (0.7 * hMax * k)));
  const bars = $derived(planDrawing(plan, show, fmt, fold));
  const cm = (m: number) => fmt(m * 100, 0);
  const minimumMm = (m: number) => Math.ceil(m * 1000);
  const requiredCm = (m: number) => fmt(minimumMm(m) / 10, 1);
  const availableCm = (m: number) => fmt(Math.floor(m * 1000) / 10, 1);
  const pts = (p: Array<[number, number]>) => p.map(([x, y]) => `${sx(x)},${sy(y)}`).join(' ');
  const arrow = (tip: [number, number], from: [number, number]) => {
    const [ax, ay] = [sx(tip[0]), sy(tip[1])], [bx, by] = [sx(from[0]), sy(from[1])];
    const l = Math.hypot(ax - bx, ay - by) || 1, ux = (ax - bx) / l, uy = (ay - by) / l, s = 6;
    return `${ax},${ay} ${ax - ux * s - uy * s / 2},${ay - uy * s + ux * s / 2} ${ax - ux * s + uy * s / 2},${ay - uy * s - ux * s / 2}`;
  };
  const short = $derived(plan.checks.filter((c) => !c.ok));
  const anchorsShort = $derived(plan.packages.filter((pk) => pk.anchor && !pk.anchor.ok));
  const reachShort = $derived(plan.packages.flatMap(pk => pk.reach.flatMap((r, end) => sufficientReach(r) ? [] : [{ pk, r, end }])));
  const has = (which: 'base' | 'bottom' | 'top') => plan.packages.some((pk) => (which === 'base' ? pk.base : pk.layer === which && !pk.base));
  const labelOf = (b: PlanBarDrawing) => `${b.mark} · ${b.label}`;
  const textSize = $derived({ char: CHAR_PX / k, height: LABEL_PX / k, gap: GAP_PX / k, legChar: LEG_CHAR_PX / k, legHeight: LEG_FONT_PX / k });
  const nameBoxes = $derived(plan.panels.map((p) => {
    const w = `${p.name} · h=${cm(p.h)}`.length * CHAR_PX / k, x = (p.rect.x0 + p.rect.x1) / 2, y = p.rect.y1 - 12 / k;
    return { x0: x - w / 2, y0: y - 2 / k, x1: x + w / 2, y1: y + LABEL_PX / k };
  }));
  const places = $derived(placePlanLabels(bars, labelOf, (m) => cm(m), textSize, nameBoxes));
  const corners = $derived(plan.checks.filter((c) => c.kind === 'corner'));
  const integrity = $derived(plan.checks.filter((c) => c.kind === 'integrity'));
  const fraction = (x: number) => `1/${Math.round(1 / x)}`;
</script>

<figure class="rsp" data-testid="rc-slab-plan-level" data-level={plan.level}>
  <figcaption>{tp('rcSheets.planFig.title', { level: plan.level || '—' })}<InfoTip text={`${t('rcSheets.planFig.folded')} ${tp('rcSheets.planFig.rules', { interior: fmt(plan.rules.reach.interior, 2), end: fmt(plan.rules.reach.end, 2), clause: plan.rules.clause.topReach })}`} /></figcaption>
  <div class="rsp-toggles" role="group" aria-label={t('rcSheets.slabFig.layers')}>
    {#if plan.baseMesh}<label class="tg tg-base" class:off={!has('base')}><input type="checkbox" bind:checked={show.base} disabled={!has('base')} data-testid="rc-plan-show-base" /> {t('rcSheets.planFig.base')}</label>{/if}
    <label class="tg tg-bottom" class:off={!has('bottom')}><input type="checkbox" bind:checked={show.bottom} disabled={!has('bottom')} data-testid="rc-plan-show-bottom" /> {t(plan.baseMesh ? 'rcSheets.planFig.bottomExtra' : 'rcSheets.planFig.bottom')}</label>
    <label class="tg tg-top" class:off={!has('top')}><input type="checkbox" bind:checked={show.top} disabled={!has('top')} data-testid="rc-plan-show-top" /> {t('rcSheets.planFig.top')}</label>
  </div>
  <div class="rsp-fit" bind:clientWidth={width}><ZoomFrame>
  <svg viewBox="0 0 {W} {H}" width={W} height={H} role="img" aria-label={tp('rcSheets.planFig.title', { level: plan.level || '—' })} data-testid="rc-plan-svg">
    {#each plan.panels as p (p.key)}
      <rect x={sx(p.rect.x0)} y={sy(p.rect.y1)} width={(p.rect.x1 - p.rect.x0) * k} height={(p.rect.y1 - p.rect.y0) * k} class="panel st-{heldStatus(p.status)}" />
      <text x={sx((p.rect.x0 + p.rect.x1) / 2)} y={sy(p.rect.y1) + 12} class="pname">{p.name} · h={cm(p.h)}</text>
    {/each}
    {#each plan.beams as b, i (i)}
      {@const ox = offAlong(b, 'x')}{@const oy = offAlong(b, 'y')}
      <line x1={sx(b.x1 + ox)} y1={sy(b.y1 + oy)} x2={sx(b.x2 + ox)} y2={sy(b.y2 + oy)} class="support {b.kind}" stroke-width={Math.max(2, b.b * k)} />
    {/each}
    {#each plan.columns as c, i (i)}
      <rect x={sx(c.x + offAlong(c, 'x')) - Math.max(3, c.b * k / 2)} y={sy(c.y + offAlong(c, 'y')) - Math.max(3, c.h * k / 2)} width={Math.max(6, c.b * k)} height={Math.max(6, c.h * k)} class="column" />
    {/each}
    {#each bars as b (b.id)}
      {@const main = b.legs.reduce((m, l, j) => (l.length > b.legs[m]!.length ? j : m), 0)}
      {@const at = places.get(b.id)?.at ?? b.at}
      <g class="bar {b.layer}-{b.dir} k-{b.kind}" class:hl={highlight.includes(b.mark)} data-testid="rc-plan-bar" data-layer={b.layer} data-dir={b.dir} data-kind={b.kind} data-mark={b.mark}>
        <line x1={sx(b.band[0][0])} y1={sy(b.band[0][1])} x2={sx(b.band[1][0])} y2={sy(b.band[1][1])} class="band" />
        <polygon points={arrow(b.band[0], b.band[1])} class="tip" />
        <polygon points={arrow(b.band[1], b.band[0])} class="tip" />
        <polyline points={pts(b.pts)} class="rod" />
        {#each b.legs as l, j (j)}
          {#if j !== main}{@const lb = legLabelBox(l, cm(l.length), textSize)}<text x={sx(lb.at[0])} y={sy(lb.at[1])} text-anchor={lb.anchor} class="leg" data-testid="rc-plan-leg">{cm(l.length)}</text>{/if}
        {/each}
        {#if b.dir === 'x'}
          <text x={sx(at[0])} y={sy(at[1])} class="lbl" data-testid="rc-plan-label">{labelOf(b)}</text>
        {:else}
          <text x={sx(at[0])} y={sy(at[1])} class="lbl" transform="rotate(-90 {sx(at[0])} {sy(at[1])})" data-testid="rc-plan-label">{labelOf(b)}</text>
        {/if}
      </g>
    {/each}
  </svg>
  </ZoomFrame></div>
  {#if plan.baseMesh && !show.base}<p class="note" data-testid="rc-plan-base-note">{tp('rcSheets.planFig.baseNote', { mesh: meshLabel(plan.baseMesh) })}</p>{/if}
  {#each plan.cantilevers as c (c.panel + c.dir)}<p class="note" data-testid="rc-plan-cantilever">{tp('rcSheets.planFig.cantilever', { panel: c.panel, length: fmt(c.length, 2) })}</p>{/each}
  <p class="note" class:bad={short.length > 0} data-testid="rc-plan-checks" data-checks={plan.checks.map((c) => `${c.kind ?? "strip"}:${c.layer}${c.dir}:${c.where}`).join("|")}>{tpn('rcSheets.planFig.checks', plan.checks.length, { ok: plan.checks.length - short.length })}</p>
  {#if plan.bent}<p class="note" data-testid="rc-plan-bend">{tp('rcSheets.planFig.bendAt', { oneWay: fraction(plan.rules.bendAt.oneWay), twoWay: fraction(plan.rules.bendAt.twoWay), clause: localizeCriterion(plan.rules.clause.bendAt, t) })}</p>{/if}
  {#if plan.rules.corners && corners.length}<p class="note" data-testid="rc-plan-corners">{tp('rcSheets.planFig.corners', { side: fraction(plan.rules.corners.side), n: corners.length / (2 * plan.rules.corners.faces.length), clause: plan.rules.clause.corners ?? '' })}</p>{/if}
  {#if plan.rules.integrity && integrity.length}<p class="note" data-testid="rc-plan-integrity">{tp('rcSheets.planFig.integrity', { n: plan.rules.integrity.bars, columns: integrity.length / 2, clause: plan.rules.clause.integrity ?? '' })}</p>{/if}
  {#each short as c, i (i)}<p class="note bad" data-testid="rc-plan-short">{c.kind === 'integrity'
    ? tp(c.cut ? 'rcSheets.planFig.integrityShortCut' : 'rcSheets.planFig.integrityShort', { where: planPoint(c.where), dir: planAxis(c.dir), provided: c.provided, required: c.required, cut: c.cut ?? 0 })
    : tp(c.kind === 'corner' ? 'rcSheets.planFig.cornerShort' : 'rcSheets.planFig.short', { where: planPoint(c.where), face: t(`rcSheets.face.${c.layer}${c.dir.toUpperCase()}`), provided: fmt(c.provided), required: fmt(c.required) })}</p>{/each}
  {#each reachShort as { pk, r, end } (pk.id + ':' + end)}
    <p class="note bad" data-testid="rc-plan-short">{tp('rcSheets.planFig.reachShort', {
      mark: pk.mark, station: '#' + (end + 1) + ', ' + planAxis(pk.dir) + ' = ' + fmt(planValue(pk.dir, r.at), 3) + ' m',
      length: availableCm(r.length), needed: requiredCm(r.needed),
    })}</p>
  {/each}
  {#each anchorsShort as pk (pk.id)}{#if pk.anchor!.needed > pk.anchor!.available + 1e-9}<p class="note warn">{tp('rcSheets.planFig.anchorShort', { mark: pk.mark, needed: requiredCm(pk.anchor!.needed), available: availableCm(pk.anchor!.available) })}</p>{/if}{#if !pk.anchor!.hook}<p class="note warn" data-testid="rc-plan-hook-unchecked">{tp('rcSheets.planFig.hookUnchecked', { mark: pk.mark })}</p>{/if}{/each}
  <details>
    <summary>{t('rcSheets.planFig.schedule')} ({plan.packages.length})</summary>
    <table class="sched" data-testid="rc-plan-schedule">
      <thead><tr><th>{t('rcSheets.line.mark')}</th><th>{t('rcSheets.line.kind')}</th><th>Ø · s</th><th class="n">n</th><th class="n">L (m)</th><th class="n">cm²/m</th><th class="n">kg</th></tr></thead>
      <tbody>
        {#each plan.packages as pk (pk.id)}
          <tr><td>{pk.mark}</td><td>{t(`rcSheets.planFig.kind.${pk.kind}`)} ({t(pk.layer === 'top' ? 'rcSheets.col.top' : 'rcSheets.col.bottom')} {planAxis(pk.dir)})</td><td>{pk.kind === 'integrity' ? `Ø${pk.bars.dia}` : meshLabel(pk.bars)}</td><td class="n">{pk.count}</td><td class="n">{fmt(pk.length, 2)}</td><td class="n">{pk.kind === 'integrity' ? '—' : fmt(meshArea(pk.bars))}</td><td class="n">{fmt(pk.weight, 1)}</td></tr>
        {/each}
      </tbody>
    </table>
    <table class="sched">
      <thead><tr><th>Ø</th><th class="n">ld (mm)</th><th class="n">{t('rcSheets.planFig.ldTop')} (mm)</th><th class="n">{t('rcSheets.planFig.ldh')} (mm)</th><th class="n">{t('rcSheets.elev.lap')} (mm)</th></tr></thead>
      <tbody>{#each plan.anchorage as a (a.dia)}<tr><td>{a.dia}</td><td class="n">{minimumMm(a.ld)}</td><td class="n">{minimumMm(a.ldTop)}</td><td class="n">{minimumMm(a.ldh)}</td><td class="n">{minimumMm(a.lap)}</td></tr>{/each}</tbody>
    </table>
  </details>
</figure>

<style>
  .rsp { margin: 0; display: flex; flex-direction: column; gap: 4px; padding: 6px 8px; border: 1px solid var(--st-hair); border-radius: 6px; background: var(--st-surface-2); }
  figcaption { font-size: 0.72rem; font-weight: 600; color: var(--st-text-2); }
  .rsp-toggles { display: flex; gap: 12px; font-size: 0.7rem; color: var(--st-text-2); }
  .tg { display: inline-flex; align-items: center; gap: 4px; cursor: pointer; }
  .tg.off { opacity: 0.5; cursor: default; }
  svg { background: var(--st-surface); border-radius: 4px; }
  .panel { fill: var(--st-surface-3, rgba(128, 128, 128, 0.1)); stroke: var(--st-text-3); stroke-width: 0.8; }
  .panel.st-fail { stroke: var(--st-danger); }
  .pname { font-size: 9px; fill: var(--st-text-3); text-anchor: middle; }
  .support { stroke: var(--st-text-3); opacity: 0.55; stroke-linecap: butt; }
  .support.wall { opacity: 0.8; }
  .column { fill: var(--st-text-2); }
  .rod { fill: none; stroke: var(--c); stroke-width: 1.8; stroke-linejoin: round; }
  .band { stroke: var(--c); stroke-width: 0.8; stroke-dasharray: 4 3; }
  .tip { fill: var(--c); }
  .rsp-fit { width: 100%; min-width: 0; }
  .leg { font-size: 8px; fill: var(--c); font-family: var(--st-mono); }
  .lbl { font-size: 9px; fill: var(--c); text-anchor: middle; font-family: var(--st-mono); font-weight: 600; }
  .bottom-x { --c: var(--st-rc-plan-bx); }
  .bottom-y { --c: var(--st-rc-plan-by); }
  .top-x { --c: var(--st-rc-plan-tx); }
  .top-y { --c: var(--st-rc-plan-ty); }
  .k-bent .rod { stroke-width: 2.2; }
  .k-corner .rod { stroke-dasharray: 6 2; }
  .k-integrity .rod { stroke-width: 2.6; }
  .hl .rod { stroke-width: 4; filter: drop-shadow(0 0 3px var(--st-warn)); }
  .hl .lbl { font-weight: 700; fill: var(--st-warn); }
  .note { margin: 0; font-size: 0.68rem; color: var(--st-text-3); max-width: 110ch; }
  .note.bad { color: var(--st-danger); }
  .note.warn { color: var(--st-warn); }
  summary { cursor: pointer; font-size: 0.72rem; font-weight: 600; color: var(--st-text-2); }
  .sched { border-collapse: collapse; font-size: 0.7rem; margin: 4px 0; }
  .sched th, .sched td { padding: 2px 6px; border-bottom: 1px solid var(--st-hair); text-align: left; white-space: nowrap; }
  .sched .n { text-align: right; font-family: var(--st-mono); }
</style>
