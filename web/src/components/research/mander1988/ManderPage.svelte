<script lang="ts">
  import { onMount } from 'svelte';
  import ExperimentShell from '../shell/ExperimentShell.svelte';
  import ExperimentLink from '../shell/ExperimentLink.svelte';
  import StabileoViewer from '../shell/StabileoViewer.svelte';
  import Segmented from '../shell/Segmented.svelte';
  import LineChart from '../shauer2025/LineChart.svelte';
  import type { Series } from '../shauer2025/protocol';
  import { Playback } from '../shell/playback.svelte';
  import { num, qty } from '../shell/format';
  import { rs } from '../i18n';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { manderStrings } from './strings';
  import {
    benchmark, column, curve, defaults, EPS_SP, fibreRatios, fig4Curves, HOOP_DIAMETERS, isDefault, limit, lowestBar, paper, POINTS, RANGES, replayRun, SHAPES, STEEL,
    strengthRatio, stressStrain, sectionGeometry, surfaceStrengths, VARIANTS, wasm,
    type Curve, type Params, type Run, type Shape, type State, type Transverse, type Variant,
  } from './case';
  import validation from '../../../../../research/benchmarks/mander-1988/VALIDATION.json';
  import published from '../../../../../research/benchmarks/mander-1988/reference-results/published_comparison.json';
  import reference from '../../../../../research/benchmarks/mander-1988/reference-results/reference.json';

  const replays: Record<Shape, Run> = { circular: replayRun('circular'), rectangular: replayRun('rectangular') };
  const t = $derived(manderStrings());
  const shared = $derived(rs());

  let params = $state<Params>(defaults('circular'));
  let result = $state.raw<Run>(replays.circular);
  let source = $state<'replay' | 'live'>('replay');
  let variant = $state<Variant>('confined');
  let step = $state(POINTS - 1);
  let busy = $state(false);
  let failed = $state(false);
  let narrow = $state(false);
  let host: HTMLDivElement;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let request = 0;
  const playback = new Playback(120, 2200);

  const replaying = $derived(source === 'replay' && playback.auto && playback.playing);
  const shownStep = $derived(replaying ? playback.shown : step);
  const shownParams = $derived(replaying ? result.params : params);
  const col = $derived(result.col);
  const active = $derived(result.curves[variant]);
  const state = $derived<State | null>(active.points[Math.min(shownStep, active.points.length - 1)] ?? null);

  const geo = $derived(sectionGeometry(col));
  const values = $derived(state ? fibreRatios(col, variant, state) : col.section.fibers.map(() => 0));
  const extent = $derived((col.input.shape === 'circular' ? col.input.diameter : Math.max(col.input.width, col.input.depth)) / 2000);
  const view = $derived.by((): [number, number, number, number] => {
    const [hw, hh] = col.input.shape === 'circular' ? [extent, extent] : [col.input.width / 2000, col.input.depth / 2000];
    const pad = 0.12 * extent;
    return narrow ? [-hw - pad, -hh - 0.6 * extent, hw + pad, hh + pad] : [-hw - pad - 0.5 * extent, -hh - pad, hw + pad + 0.5 * extent, hh + pad];
  });

  const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
  const end = (c: Curve) => c.points[c.points.length - 1] ?? null;
  const ductility = (c: Curve) => (c.phiY && end(c) ? end(c)!.phi / c.phiY : null);
  const peak = (c: Curve) => Math.max(0, ...c.points.map((p) => p.moment));
  const barStrain = (c: Curve) => {
    const e = end(c);
    return e ? e.eps0 - e.phi * lowestBar(col) : null;
  };

  const strengths = surfaceStrengths();
  const biaxial = paper.fig4.biaxial;
  const rms = Math.sqrt(biaxial.reduce((s, [l2, r]) => s + (strengthRatio(0, l2) - r) ** 2, 0) / biaxial.length);
  const familyPoints = Object.values(paper.fig4.families).reduce((n, pts) => n + pts.length, 0);
  const pathEffect = reference.cases.rectangular.unconfined.pathEffect;
  const meshError = Math.max(...(['circular', 'rectangular'] as const).flatMap((k) => VARIANTS.map((v) => reference.cases[k][v].meshError)));
  const circ = benchmark.cases.circular.input;
  const rect = benchmark.cases.rectangular.input;
  const words = $derived({
    nb: num(biaxial.length), rms: num(rms, { dp: 4 }), nf: num(familyPoints), fam: num(benchmark.fig4.familiesDifference, { dp: 3 }), unc: num(paper.fig4.readingUncertainty, { dp: 3 }),
    ex: num(benchmark.fig4.example, { dp: 3 }), ft: num(strengths.tension, { dp: 2 }), fbc: num(strengths.biaxial, { dp: 2 }),
    phiU: num(end(replays.circular.curves.confined)!.phi, { dp: 3 }), mu: num(ductility(replays.circular.curves.confined)!, { dp: 1 }),
    phiU0: num(end(replays.circular.curves.unconfined)!.phi, { dp: 3 }), mu0: num(ductility(replays.circular.curves.unconfined)!, { dp: 1 }),
    muR: num(ductility(replays.rectangular.curves.confined)!, { dp: 1 }), muR0: num(ductility(replays.rectangular.curves.unconfined)!, { dp: 1 }),
    path: num(100 * pathEffect, { dp: 1 }), mesh: num(100 * meshError, { dp: 1 }),
    D: num(circ.diameter), nbr: num(benchmark.cases.rectangular.confinement.bars), db: num(circ.barDiameter), dh: num(circ.hoopDiameter), s: num(circ.spacing),
    B: num(rect.width), H: num(rect.depth), sr: num(rect.spacing), cover: num(circ.cover), fco: num(circ.fco), fyh: num(circ.fyh), n: num(circ.axialRatio, { dp: 2 }),
    fc: num(benchmark.cases.circular.fibers.length), fr: num(benchmark.cases.rectangular.fibers.length), es: num(STEEL.es / 1000), fy: num(STEEL.fy), h: num(100 * STEEL.hardening),
    esp: num(EPS_SP, { dp: 3 }), kr: num(benchmark.springFactor), ka: num(benchmark.axialFactor),
  });
  const modelWords = $derived({ ...words, nb: num(benchmark.cases.circular.confinement.bars) });

  const COLOURS = { confined: 'var(--rs-plot-ours)', unconfined: 'var(--rs-plot-ref)' } as const;
  const momentSeries = $derived.by((): Series[] => [
    ...[variant, ...VARIANTS.filter((v) => v !== variant)].map((v) => ({ name: v === 'confined' ? t.seriesConfined : t.seriesUnconfined, color: COLOURS[v], points: [[0, 0] as [number, number], ...result.curves[v].points.map((p) => [p.phi, p.moment] as [number, number])] })),
    {
      name: t.seriesMarks, color: 'var(--rs-plot-axis)', markers: true,
      points: VARIANTS.flatMap((v) => {
        const c = result.curves[v];
        const out: [number, number][] = [];
        if (c.phiY) {
          const k = c.points.findIndex((p) => p.phi >= c.phiY!);
          const [a, b] = [k > 0 ? c.points[k - 1] : { phi: 0, moment: 0 }, c.points[Math.max(0, k)]];
          if (b) out.push([c.phiY, a.moment + ((c.phiY - a.phi) * (b.moment - a.moment)) / (b.phi - a.phi || 1)]);
        }
        const e = end(c);
        if (e) out.push([e.phi, e.moment]);
        return out;
      }),
    },
  ]);
  const curves = $derived(stressStrain(col));
  const curveSeries = $derived<Series[]>([
    ...(variant === 'confined' ? [] : [{ name: t.seriesCover, color: 'var(--rs-plot-ref)', points: curves.cover }]),
    { name: t.seriesCore, color: 'var(--rs-plot-ours)', points: curves.core },
    ...(variant === 'confined' ? [{ name: t.seriesCover, color: 'var(--rs-plot-ref)', points: curves.cover }] : []),
  ]);
  const edgeStrain = $derived.by(() => {
    if (!state) return null;
    return state.eps0 - state.phi * limit(col, variant).y;
  });
  const curvePoint = $derived.by((): [number, number] | null => {
    if (edgeStrain === null || edgeStrain >= 0) return null;
    const [pts, cap] = variant === 'confined' ? [curves.core, col.conf.epsCU] : [curves.cover, EPS_SP];
    const e = Math.min(-edgeStrain, cap) * 1000;
    const k = pts.findIndex((p) => p[0] >= e);
    return k <= 0 ? pts[Math.max(0, k)] : [e, pts[k - 1][1] + ((e - pts[k - 1][0]) * (pts[k][1] - pts[k - 1][1])) / (pts[k][0] - pts[k - 1][0])];
  });
  const SMALLEST = Array.from({ length: 15 }, (_, k) => k / 50);
  const surfaceLines = fig4Curves(SMALLEST);
  const fig4Series = $derived.by((): Series[] => [
    { name: t.seriesEq29, color: 'var(--rs-plot-exact)', points: Array.from({ length: 31 }, (_, k) => [strengthRatio(k / 100, k / 100), k / 100] as [number, number]) },
    ...surfaceLines.map((c) => ({ name: fill(t.seriesSurface, { l1: num(c.l1, { dp: 2 }) }), color: 'var(--rs-plot-ours)', points: c.points.map(([a, b]) => [b, a] as [number, number]) })),
    { name: t.seriesRead, color: 'var(--rs-plot-ref)', markers: true, points: [...paper.fig4.biaxial, ...Object.values(paper.fig4.families).flat()].map(([a, b]) => [b, a] as [number, number]) },
  ]);
  const columnPoint = $derived<[number, number]>([col.conf.ratio, col.conf.pressures[1] / col.input.fco]);

  const sourceText = $derived(busy ? t.computing : source === 'replay' ? (result.params.shape === 'circular' ? t.sourceReplay : t.sourceReplayRect) : t.sourceLive);
  const passed = validation.checks.filter((c) => c.passed).length;
  const comparison = published.checks;

  async function recompute() {
    playback.interact();
    clearTimeout(debounce);
    const id = ++request;
    const snapshot = $state.snapshot(params) as Params;
    busy = true;
    failed = false;
    try {
      const w = await wasm();
      const c = column(snapshot);
      const stopped = () => id !== request;
      const confined = await curve(w, c, 'confined', stopped);
      const unconfined = confined && (await curve(w, c, 'unconfined', stopped));
      if (id !== request || !confined || !unconfined) return;
      result = { params: snapshot, col: c, curves: { confined, unconfined } };
      source = 'live';
      step = POINTS - 1;
    } catch {
      if (id === request) failed = true;
    } finally {
      if (id === request) busy = false;
    }
  }

  function changed(delay = 0) {
    playback.interact();
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      if (isDefault(params)) {
        request++;
        busy = false;
        result = replays[params.shape];
        source = 'replay';
        step = POINTS - 1;
        return;
      }
      recompute();
    }, delay);
  }

  let shapeChoice = $state<string>('circular');
  let variantChoice = $state<string>('confined');
  let transverseChoice = $state<string>('spiral');
  let hoopChoice = $state<string>('10');
  $effect(() => { shapeChoice = shownParams.shape; });
  $effect(() => { variantChoice = variant; });
  $effect(() => { transverseChoice = shownParams.transverse; });
  $effect(() => { hoopChoice = String(shownParams.hoopDiameter); });

  function goTo(k: number) {
    playback.interact();
    step = Math.max(0, Math.min(active.points.length - 1, k));
  }

  function restart() {
    request++;
    clearTimeout(debounce);
    busy = false;
    failed = false;
    params = defaults('circular');
    result = replays.circular;
    source = 'replay';
    variant = 'confined';
    step = POINTS - 1;
    playback.auto = true;
    playback.startAutoplay({ reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, narrow: matchMedia('(max-width: 600px)').matches });
  }

  function setParams(q: Record<string, number | string | boolean>) {
    playback.interact();
    const shape = SHAPES.find((s) => s === q.shape) ?? params.shape;
    const next: Params = shape === params.shape ? ($state.snapshot(params) as Params) : defaults(shape);
    if (q.transverse === 'spiral' || q.transverse === 'hoops') next.transverse = q.transverse;
    const clamp = (v: unknown, [lo, hi]: readonly [number, number]) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
    next.spacing = clamp(q.spacing, RANGES.spacing) ?? next.spacing;
    next.fco = clamp(q.fco, RANGES.fco) ?? next.fco;
    next.fyh = clamp(q.fyh, RANGES.fyh) ?? next.fyh;
    next.axialRatio = clamp(q.axialRatio, RANGES.axialRatio) ?? next.axialRatio;
    if (typeof q.hoopDiameter === 'number' && HOOP_DIAMETERS.some((d) => d === q.hoopDiameter)) next.hoopDiameter = q.hoopDiameter;
    params = next;
    changed();
  }

  onMount(() => {
    const phone = matchMedia('(max-width: 520px)');
    narrow = phone.matches;
    const onPhone = () => { narrow = phone.matches; };
    phone.addEventListener('change', onPhone);
    playback.setCount(POINTS);
    playback.startAutoplay({ reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, narrow: matchMedia('(max-width: 600px)').matches });
    const observer = new IntersectionObserver(([entry]) => playback.setVisible(entry.isIntersecting));
    if (host) observer.observe(host);
    return () => { request++; clearTimeout(debounce); observer.disconnect(); playback.dispose(); phone.removeEventListener('change', onPhone); };
  });

  const mm = (v: number) => qty(v, 'mm');
  const mpa = (v: number, dp = 1) => qty(v, 'MPa', { dp });
  const perMille = (v: number) => `${num(v * 1000, { dp: 2 })} ‰`;
  const curvatureText = (v: number) => qty(v, 'rad/m', { dp: 4 });
</script>

<ExperimentShell paperId="mander-1988" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale}
  sourcePath="research/benchmarks/mander-1988"
  referenceLabel={t.referenceLabel} publishedLabel={t.publishedLabel}
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' } }}
  {comparison} comparisonNames={t.comparisonNames}
  actions={{ goToStep: (k: number) => goTo(k), setParams, showTab: () => host?.scrollIntoView({ behavior: 'smooth' }) }}>
  {#snippet article()}
    <h2>{t.paperTitle}</h2><p>{t.paperText}</p>
    <h2>{t.curveTitle}</h2><p>{t.curveText}</p>
    <h2>{t.pressureTitle}</h2><p>{t.pressureText}</p>
    <h2>{t.surfaceTitle}</h2><p>{fill(t.surfaceText, words)}</p>
    <p><ExperimentLink params={{ shape: 'rectangular' }}>{t.tryRect}</ExperimentLink></p>
    <h2>{t.ultimateTitle}</h2><p>{t.ultimateText}</p>
    <h2>{t.cyclicTitle}</h2><p>{t.cyclicText}</p>
    <h2>{t.engineTitle}</h2><p>{t.engineText}</p>
    <h2>{t.sectionTitle}</h2><p>{fill(t.sectionText, words)}</p>
    <h2>{t.tryTitle}</h2><p>{t.tryText}</p>
    <p><ExperimentLink params={{ shape: 'circular', transverse: 'spiral', spacing: 50, axialRatio: 0.2 }}>{t.tryTight}</ExperimentLink> · <ExperimentLink params={{ shape: 'circular', transverse: 'spiral', spacing: 150, axialRatio: 0.2 }}>{t.tryLoose}</ExperimentLink> · <ExperimentLink params={{ shape: 'circular', transverse: 'hoops', spacing: 75 }}>{t.tryHoops}</ExperimentLink> · <ExperimentLink params={{ shape: 'circular', transverse: 'spiral', spacing: 75, axialRatio: 0.4 }}>{t.tryAxial}</ExperimentLink></p>
    <h2>{t.modelTitle}</h2><p>{fill(t.modelText, modelWords)}</p>
    <h2 id="checks">{t.checksTitle}</h2><p>{fill(t.checksText, words)}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as x (x.id)}<tr><td>{t.checkNames[x.id] ?? x.metric}</td><td>{num(x.observed, { sig: 2 })}</td><td>{num(x.tolerance, { sig: 2 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{t.limitsText}</p>
    <h2>{t.sourcesTitle}</h2><p>{t.sourcesText}</p>
  {/snippet}
  {#snippet app()}
    <div bind:this={host} class="mander" role="group" aria-label={t.title}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{sourceText}</p>
      <Segmented label={t.shapeLabel} options={SHAPES.map((s) => ({ id: s, label: t.shapes[s] }))} bind:value={shapeChoice} onchange={() => { const next = defaults(shapeChoice as Shape); params = next; changed(); }} />
      <StabileoViewer plane="plan" editorButton={false} xy={geo.xy} cells={geo.cells} cellSize={4} {values} perCell
        range={{ min: -1.2, max: 1.2 }} colourMap="diverging" title={t.viewerTitle} unit="" showMesh={!narrow} {view}
        status={[{ label: t.statusPoint, value: fill(t.pointOf, { n: num(shownStep + 1), total: num(active.points.length) }) }, { label: t.statusCurvature, value: state ? curvatureText(state.phi) : '—' }, { label: t.statusMoment, value: state ? qty(state.moment, 'kN·m', { dp: 1 }) : '—' }]}
        height="clamp(18rem, 44dvh, 26rem)" ariaLabel={t.alt} oninteract={() => playback.interact()} />
      <p class="hint">{t.viewerNote}</p>
      <section>
        <Segmented label={t.variantLabel} options={VARIANTS.map((v) => ({ id: v, label: t.variants[v] }))} bind:value={variantChoice} onchange={() => { playback.interact(); variant = variantChoice as Variant; step = Math.min(step, result.curves[variant].points.length - 1); }} />
        <label class="param"><span>{t.pointLabel} <strong data-testid="point">{state ? curvatureText(state.phi) : '—'}</strong></span>
          <input type="range" min="0" max={Math.max(0, active.points.length - 1)} step="1" value={shownStep} aria-label={t.pointLabel} oninput={(e) => goTo(Number(e.currentTarget.value))} /></label>
        <div class="row">
          <button onclick={() => goTo(shownStep - 1)} disabled={shownStep === 0}>{t.prev}</button>
          <button onclick={() => goTo(shownStep + 1)} disabled={shownStep >= active.points.length - 1}>{t.next}</button>
        </div>
        <dl class="readout" data-testid="state">
          <dt>{t.statusMoment}</dt><dd>{state ? qty(state.moment, 'kN·m', { dp: 1 }) : '—'}</dd>
          {#if variant === 'confined'}<dt>{t.rEdge}</dt><dd data-testid="edge">{edgeStrain === null ? '—' : perMille(edgeStrain)}</dd>
          {:else}<dt>{t.rOuter}</dt><dd>{edgeStrain === null ? '—' : perMille(edgeStrain)}</dd>{/if}
        </dl>
      </section>
      <section>
        <h3>{t.readoutTitle}</h3>
        <dl class="readout" data-testid="confinement">
          <dt>{t.rKe}</dt><dd data-testid="ke">{num(col.conf.ke, { dp: 3 })}</dd>
          <dt>{t.rRhoS}</dt><dd>{num(100 * col.conf.rhoS, { dp: 2 })} %</dd>
          {#if col.input.shape === 'circular'}<dt>{t.rPressure}</dt><dd>{mpa(col.conf.pressures[0], 2)}</dd>
          {:else}<dt>{t.rPressures}</dt><dd>{mpa(col.conf.pressures[0], 2)}; {mpa(col.conf.pressures[1], 2)}</dd>{/if}
          <dt>{t.rFcc}</dt><dd data-testid="fcc">{mpa(col.conf.fcc)} ({num(col.conf.ratio, { dp: 3 })} f′co)</dd>
          <dt>{t.rEpsCC}</dt><dd>{perMille(col.conf.epsCC)}</dd>
          <dt>{t.rEpsCU}</dt><dd data-testid="epscu">{perMille(col.conf.epsCU)}</dd>
          <dt>{t.rLoad}</dt><dd>{qty(col.conf.axialLoad, 'kN', { dp: 0 })}</dd>
        </dl>
      </section>
      <section>
        <h3>{t.resultsTitle}</h3>
        <div class="rs-table-scroll"><table class="checks" data-testid="results">
          <thead><tr><th></th><th>{t.variants.confined}</th><th>{t.variants.unconfined}</th></tr></thead>
          <tbody>
            <tr><td>{t.rYield}</td>{#each VARIANTS as v (v)}<td>{result.curves[v].phiY ? curvatureText(result.curves[v].phiY!) : t.noYield}</td>{/each}</tr>
            <tr><td>{t.rEnd}</td>{#each VARIANTS as v (v)}<td>{end(result.curves[v]) ? curvatureText(end(result.curves[v])!.phi) : '—'}{#if result.curves[v].end === 'limit'}<br /><span class="muted">{t.endLimit[v]}</span>{/if}</td>{/each}</tr>
            <tr><td>{t.rDuctility}</td>{#each VARIANTS as v (v)}<td data-testid={`ductility-${v}`}>{ductility(result.curves[v]) ? num(ductility(result.curves[v])!, { dp: 1 }) : '—'}</td>{/each}</tr>
            <tr><td>{t.rPeak}</td>{#each VARIANTS as v (v)}<td>{qty(peak(result.curves[v]), 'kN·m', { dp: 0 })}</td>{/each}</tr>
            <tr><td>{t.rBar}</td>{#each VARIANTS as v (v)}<td>{barStrain(result.curves[v]) === null ? '—' : perMille(barStrain(result.curves[v])!)}</td>{/each}</tr>
          </tbody>
        </table></div>
        {#each VARIANTS as v (v)}
          {#if result.curves[v].end !== 'limit'}<p class="hint">{t.variants[v]}: {fill(result.curves[v].end === 'axial' ? t.endAxial : t.endFailed, { phi: end(result.curves[v]) ? num(end(result.curves[v])!.phi, { dp: 4 }) : '0' })}</p>{/if}
        {/each}
      </section>
      <section>
        {#if shownParams.shape === 'circular'}
          <Segmented label={t.transverseLabel} options={(['spiral', 'hoops'] as Transverse[]).map((s) => ({ id: s, label: t.transverse[s] }))} bind:value={transverseChoice} onchange={() => { params.transverse = transverseChoice as Transverse; changed(); }} />
        {/if}
        <label class="param"><span>{t.spacingLabel} <strong data-testid="spacing">{mm(shownParams.spacing)}</strong></span>
          <input type="range" min={RANGES.spacing[0]} max={RANGES.spacing[1]} step="5" value={shownParams.spacing} aria-label={t.spacingLabel} oninput={(e) => { params.spacing = Number(e.currentTarget.value); changed(250); }} /></label>
        <Segmented label={t.hoopLabel} options={HOOP_DIAMETERS.map((d) => ({ id: String(d), label: `${num(d)} mm` }))} bind:value={hoopChoice} onchange={() => { params.hoopDiameter = Number(hoopChoice); changed(); }} />
        <label class="param"><span>{t.fcoLabel} <strong>{mpa(shownParams.fco, 0)}</strong></span>
          <input type="range" min={RANGES.fco[0]} max={RANGES.fco[1]} step="1" value={shownParams.fco} aria-label={t.fcoLabel} oninput={(e) => { params.fco = Number(e.currentTarget.value); changed(250); }} /></label>
        <label class="param"><span>{t.fyhLabel} <strong>{mpa(shownParams.fyh, 0)}</strong></span>
          <input type="range" min={RANGES.fyh[0]} max={RANGES.fyh[1]} step="10" value={shownParams.fyh} aria-label={t.fyhLabel} oninput={(e) => { params.fyh = Number(e.currentTarget.value); changed(250); }} /></label>
        <label class="param"><span>{t.axialLabel} <strong>{num(shownParams.axialRatio, { dp: 2 })}</strong></span>
          <input type="range" min={RANGES.axialRatio[0]} max={RANGES.axialRatio[1]} step="0.05" value={shownParams.axialRatio} aria-label={t.axialLabel} oninput={(e) => { params.axialRatio = Number(e.currentTarget.value); changed(250); }} /></label>
        <div class="row">
          <button class="primary" onclick={recompute} disabled={busy}>{t.recompute}</button>
          <button onclick={restart}>{t.restart}</button>
          <button onclick={() => { params = defaults(params.shape); changed(); }} disabled={isDefault(params)}>{t.resetParams}</button>
        </div>
        {#if failed}<p role="alert" class="alert">{t.failed}</p>{/if}
      </section>
      <section>
        <h3>{t.momentTitle}</h3>
        {#snippet marks(s: Series, sx: (v: number) => number, sy: (v: number) => number)}
          {#each s.points as q}<circle cx={sx(q[0])} cy={sy(q[1])} r="4" style:fill={s.color} fill-opacity="0.9" />{/each}
        {/snippet}
        <LineChart series={momentSeries} scatter={marks} dataTable xLabel={t.momentX} yLabel={t.momentY} height={240} point={state ? [state.phi, state.moment] : null} nearest="xy" />
        <p class="hint">{t.momentNote}</p>
      </section>
      <section>
        <h3>{t.curveChartTitle}</h3>
        <LineChart series={curveSeries} dataTable xLabel={t.curveX} yLabel={t.curveY} height={220} point={curvePoint} />
        <p class="hint">{t.curveNote}</p>
      </section>
      <section>
        <h3>{t.fig4Title}</h3>
        {#snippet dots(s: Series, sx: (v: number) => number, sy: (v: number) => number)}
          {#each s.points as q}<circle cx={sx(q[0])} cy={sy(q[1])} r="2.5" style:fill={s.color} fill-opacity="0.85" />{/each}
        {/snippet}
        <LineChart series={fig4Series} scatter={dots} xLabel={t.fig4X} yLabel={t.fig4Y} height={260} point={columnPoint} nearest="xy" xFrom={1} />
        <p class="hint">{t.fig4Note}</p>
      </section>
      <section>
        <h3>{t.exportTitle}</h3>
        <p class="hint">{t.exportNote}</p>
      </section>
    </div>
  {/snippet}
</ExperimentShell>

<style>
  .mander { min-width: 0; font-size: 0.9rem; }
  .notice { font-weight: 700; margin: 0.2rem 0; }
  .source { color: var(--fg-2); margin: 0.2rem 0 0.5rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin: 0.5rem 0; }
  section { border-top: 1px solid var(--hair); margin-top: 0.75rem; padding-top: 0.5rem; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.4rem; }
  h3 { font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--fg-2); margin: 0.25rem 0; }
  .param { display: flex; flex-direction: column; font-size: 0.85rem; }
  .param input { width: 100%; min-height: 44px; margin: 0; }
  .hint { font-size: 0.8rem; color: var(--fg-2); margin: 0.2rem 0; }
  .muted { color: var(--fg-2); font-size: 0.8rem; }
  .alert { color: var(--st-warning, #b7791f); font-weight: 600; }
  .readout { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.2rem 0.75rem; margin: 0; font-size: 0.85rem; }
  .readout dt { color: var(--fg-2); }
  .readout dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; }
  button { min-height: 44px; }
  button.primary:not(:disabled) { border-color: var(--fg); font-weight: 600; }
  .checks { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
  .checks th, .checks td { border-bottom: 1px solid var(--hair); padding: 0.3rem 0.4rem; text-align: right; font-variant-numeric: tabular-nums; }
  .checks th { font-weight: 600; white-space: normal; vertical-align: bottom; }
  .checks td:first-child, .checks th:first-child { text-align: left; }
  .rs-table-scroll { max-width: 100%; overflow-x: auto; }
</style>
