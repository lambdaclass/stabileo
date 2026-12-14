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
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { rs } from '../i18n';
  import { seedStrings } from './strings';
  import {
    benchmark, buildingWith, columnSide, defaults, DEPTHS, editorModel, G, geometry, isLake, layeredPeriod, paper, presetOf, recordedRatio, replay, replayBuilding,
    replayLayered, replaySoil, replaySweep, REPLAY_STOREYS, SITES, soilWith, spectralAcceleration, STOREYS, sweepWith, VELOCITIES, wasm,
    type Building, type Lake, type Params, type Site, type Soil, type SweepRow,
  } from './case';
  import { openInEditor } from '../shell/editor-link';
  import validation from '../../../../../research/case-studies/seed-1988/VALIDATION.json';
  import published from '../../../../../research/case-studies/seed-1988/reference-results/published_comparison.json';

  const COLOURS: Record<Site, string> = { unam: 'var(--rs-plot-axis)', sct: 'var(--rs-plot-ref)', caf: 'var(--rs-plot-variant)', cao: 'var(--rs-plot-exact)' };
  const BAND = paper.event.damageStoreys.value as [number, number];
  const DAMPING = benchmark.soil.damping * 100;

  const t = $derived(seedStrings());
  const shared = $derived(rs());
  let params = $state<Params>(defaults());
  let building = $state.raw<Building>(replayBuilding(defaults().storeys));
  let soil = $state.raw<Soil | null>(replaySoil('sct'));
  let layered = $state<number | null>(replayLayered('sct'));
  let sweep = $state.raw<{ cracked: boolean; rows: SweepRow[]; live: boolean }>({ cracked: false, rows: replaySweep(false), live: false });
  let source = $state<'replay' | 'live'>('replay');
  let busy = $state(false);
  let sweeping = $state(false);
  let failed = $state(false);
  let exportFailed = $state(false);
  let narrow = $state(false);
  let host: HTMLDivElement;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let request = 0;
  let sweepRequest = 0;
  let sweepTarget: boolean | null = null;
  const playback = new Playback(380, 1800);

  const replaying = $derived(source === 'replay' && playback.auto && playback.playing);
  const shown = $derived(replaying ? replayBuilding(REPLAY_STOREYS[playback.shown % REPLAY_STOREYS.length]) : building);
  const storeysShown = $derived(replaying ? shown.storeys : params.storeys);
  const site = $derived<Site>(replaying ? 'sct' : building.site);
  const soilShown = $derived(isLake(site) ? (replaying ? replaySoil('sct') : soil) : null);
  const preset = $derived(presetOf(params.depth, params.vs));
  const height = $derived(shown.storeys * benchmark.frame.storeyHeight);
  const peakUx = $derived(Math.max(1e-9, ...shown.ux.map(Math.abs)));
  const scale = $derived(Math.max(1, Math.round((0.1 * height) / peakUx)));
  const geo = $derived(geometry(shown, soilShown, scale, soilShown ? 0.12 * soilShown.depth : 0));
  const topMoment = $derived(Math.max(1, ...shown.moment));
  const t1 = $derived(shown.periods[0]);
  const ts = $derived(soilShown ? soilShown.periods[0] : null);
  const coefficient = $derived(shown.baseShear / (shown.mass * G));
  const roof = $derived(shown.ux[shown.ux.length - (benchmark.frame.bays + 1)]);
  const peakAmp = $derived(soilShown ? Math.max(...soilShown.amplification.map(([, a]) => a)) : null);
  const view = $derived.by((): [number, number, number, number] => {
    const depth = soilShown ? soilShown.depth : 0;
    const width = benchmark.frame.bays * benchmark.frame.bay;
    const top = height + 0.12 * (height + depth + 8);
    return narrow ? [-6, -depth - 4, width + 48, top + 0.08 * (height + depth)] : [-16, -depth - 4, width + 16, top];
  });

  const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
  const g = (v: number, dp = 2) => num(v, { dp });
  const sec = (v: number, dp = 2) => qty(v, 's', { dp });
  const peakOf = (rows: SweepRow[], s: Site) => rows.reduce((best, r) => (r[s] > best[s] ? r : best), rows[0]);
  const sctSpectrum = benchmark.spectra.sct as [number, number][];
  const sctPeak = sctSpectrum.reduce((best, p) => (p[1] > best[1] ? p : best), sctSpectrum[0]);
  const ratioPeak = Math.max(...recordedRatio('sct').map(([, r]) => r));
  const records = paper.records;
  const sites = paper.sites;
  const words = $derived({
    distance: num(paper.event.sourceDistanceKm.value), deaths: new Intl.NumberFormat(publicI18n.locale).format(paper.casualties.deaths),
    injured: new Intl.NumberFormat(publicI18n.locale).format(paper.casualties.injured), aftershock: num(paper.event.aftershockMagnitude.value, { dp: 1 }),
    vsLo: num(paper.soils.clayVsRange.value[0]), vsHi: num(paper.soils.clayVsRange.value[1]), hard: num(paper.soils.hardLayerVs.value),
    dLo: num(paper.event.damageZoneDepthM.value[0]), dHi: num(paper.event.damageZoneDepthM.value[1]), sLo: num(BAND[0]), sHi: num(BAND[1]),
    hillPga: g(records.hill.pgaG), hillSa: g(records.hill.peakSaG), sctPga: g(records.sct.pgaG), sctSa: num(records.sct.peakSaG, { dp: 1 }), sctT: num(records.sct.periodS),
    caoSa: g(records.cao.peakSaG), caoT: num(records.cao.periodS, { dp: 1 }), unc: g(paper.spectra.uncertaintyG),
    sctPeak: g(sctPeak[1]), sctPeakT: num(sctPeak[0], { dp: 1 }), unamAt: g(spectralAcceleration('unam', sctPeak[0])), times: num(sctPeak[1] / spectralAcceleration('unam', sctPeak[0]), { dp: 1 }), ratio: num(ratioPeak, { dp: 1 }),
    sctDepth: num(sites.sct.depthM), sctVs: num(sites.sct.clayVs), cafDepth: num(sites.caf.depthM), cafVs: num(sites.caf.clayVs), caoDepth: num(sites.cao.depthM), caoVs: num(sites.cao.clayVs),
    sctT1: g(replay.columns.sct.periods[0]), caoT1: g(replay.columns.cao.periods[0]), sctLayered: g(replay.columns.sct.layeredPeriod), caoLayered: g(replay.columns.cao.layeredPeriod),
    damping: num(DAMPING), peak: num(Math.max(...replay.columns.sct.amplification.map(([, a]) => a)), { dp: 0 }),
    lo: num(STOREYS[0]), hi: num(STOREYS[1]),
    peakU: num(peakOf(replaySweep(false), 'sct').storeys), peakUv: g(peakOf(replaySweep(false), 'sct').sct, 3), peakC: num(peakOf(replaySweep(true), 'sct').storeys), peakCv: g(peakOf(replaySweep(true), 'sct').sct, 3),
    unamMax: g(Math.max(...[...replaySweep(false), ...replaySweep(true)].map((r) => r.unam)), 3),
    rho: num(benchmark.soil.density, { dp: 1 }), bay: num(benchmark.frame.bay), height: num(benchmark.frame.storeyHeight), floor: num(benchmark.frame.floorMass, { dp: 1 }), spacing: num(benchmark.frame.spacing),
    stress: num(benchmark.frame.columnStress / 1000), cmin: g(benchmark.frame.columnMin), cLo: g(columnSide(STOREYS[0], 1)), cHi: g(columnSide(STOREYS[1], 1)),
    bw: g(benchmark.frame.beam[0]), bd: g(benchmark.frame.beam[1]), e: num(benchmark.frame.e / 1000), fc: g(benchmark.frame.cracked.column), fb: g(benchmark.frame.cracked.beam),
    reduction: num(paper.soils.modulusReduction.value * 100), strain: g(paper.soils.modulusReduction.strainPercent),
  });

  const spectraChart = $derived.by((): Series[] => {
    const out: Series[] = SITES.map((s) => ({ name: t.siteNames[s], color: COLOURS[s], points: benchmark.spectra[s] as [number, number][] }));
    if (ts !== null) out.push({ name: t.seriesSoil, color: 'var(--fg-2)', points: [[ts, 0], [ts, 0.8]], dashed: true });
    return out;
  });
  const sweepChart = $derived.by((): Series[] => {
    const out: Series[] = SITES.map((s) => ({ name: t.siteNames[s], color: COLOURS[s], points: sweep.rows.map((r) => [r.storeys, r[s]] as [number, number]), markers: s === site }));
    out.push({ name: t.seriesBand, color: 'var(--fg-2)', points: [[BAND[0], 0], [BAND[0], 0.6], [NaN, NaN], [BAND[1], 0], [BAND[1], 0.6]], dashed: true });
    return out;
  });
  const sweepPoint = $derived.by((): [number, number] | null => {
    const row = sweep.rows.find((r) => r.storeys === storeysShown);
    return row && sweep.cracked === (replaying ? false : params.cracked) ? [row.storeys, row[site]] : null;
  });
  const ampChart = $derived.by((): Series[] => {
    if (!soilShown || !isLake(site)) return [];
    return [
      { name: fill(t.seriesHarmonic, { d: num(DAMPING) }), color: 'var(--rs-plot-ours)', points: soilShown.amplification },
      { name: fill(t.seriesRatio, { site: t.siteNames[site] }), color: COLOURS[site], points: recordedRatio(site) },
    ];
  });

  const sourceText = $derived(busy ? t.computing : source === 'replay' ? t.sourceReplay : t.sourceLive);
  const passed = validation.checks.filter((c) => c.passed).length;
  const comparison = published.checks;

  async function recompute(fresh = false) {
    playback.interact();
    clearTimeout(debounce);
    const id = ++request;
    const p = $state.snapshot(params);
    busy = true;
    failed = false;
    try {
      const w = await wasm();
      const b = buildingWith(w, p.storeys, p.cracked, p.site);
      const lake = isLake(p.site);
      const s = lake ? soilWith(w, p.depth, p.vs) : null;
      const match = presetOf(p.depth, p.vs);
      const lay = lake && match ? layeredPeriod(w, match) : null;
      if (id !== request) return;
      building = b;
      soil = s;
      layered = lay;
      source = 'live';
      if (!fresh && sweep.cracked === p.cracked) {
        if (sweeping) {
          sweepRequest++;
          sweeping = false;
          sweepTarget = null;
        }
      } else if (fresh || !sweeping || sweepTarget !== p.cracked) void resweep(w, p.cracked);
    } catch {
      if (id === request) failed = true;
    } finally {
      if (id === request) busy = false;
    }
  }

  async function resweep(w: Awaited<ReturnType<typeof wasm>>, cracked: boolean) {
    const id = ++sweepRequest;
    sweeping = true;
    sweepTarget = cracked;
    try {
      const rows = await sweepWith(w, cracked, () => id !== sweepRequest);
      if (rows && id === sweepRequest) sweep = { cracked, rows, live: true };
    } catch {
      if (id === sweepRequest) failed = true;
    } finally {
      if (id === sweepRequest) {
        sweeping = false;
        sweepTarget = null;
      }
    }
  }

  function changed(delay = 0) {
    playback.interact();
    clearTimeout(debounce);
    debounce = setTimeout(recompute, delay);
  }

  let siteChoice = $state<string>(defaults().site);
  let sectionChoice = $state<string>('uncracked');
  $effect(() => {
    siteChoice = site;
  });
  $effect(() => {
    sectionChoice = (replaying ? false : params.cracked) ? 'cracked' : 'uncracked';
  });

  function pickSite() {
    const s = siteChoice as Site;
    params.site = s;
    if (isLake(s)) {
      params.depth = benchmark.soil.sites[s].depth;
      params.vs = benchmark.soil.sites[s].vs;
    }
    changed();
  }

  function pickSections() {
    params.cracked = sectionChoice === 'cracked';
    changed();
  }

  function restart() {
    request++;
    sweepRequest++;
    clearTimeout(debounce);
    busy = false;
    sweeping = false;
    sweepTarget = null;
    failed = false;
    exportFailed = false;
    params = defaults();
    building = replayBuilding(defaults().storeys);
    soil = replaySoil('sct');
    layered = replayLayered('sct');
    sweep = { cracked: false, rows: replaySweep(false), live: false };
    source = 'replay';
    playback.auto = true;
    playback.startAutoplay({ reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, narrow: matchMedia('(max-width: 600px)').matches });
  }

  function setParams(q: Record<string, number | string | boolean>) {
    playback.interact();
    const next = { ...$state.snapshot(params) };
    if (typeof q.site === 'string' && SITES.some((s) => s === q.site)) {
      next.site = q.site as Site;
      if (isLake(next.site)) {
        next.depth = benchmark.soil.sites[next.site].depth;
        next.vs = benchmark.soil.sites[next.site].vs;
      }
    }
    if (typeof q.storeys === 'number' && Number.isFinite(q.storeys)) next.storeys = Math.min(STOREYS[1], Math.max(STOREYS[0], Math.round(q.storeys)));
    if (typeof q.cracked === 'boolean') next.cracked = q.cracked;
    if (typeof q.depth === 'number' && Number.isFinite(q.depth)) next.depth = Math.min(DEPTHS[1], Math.max(DEPTHS[0], Math.round(q.depth)));
    if (typeof q.vs === 'number' && Number.isFinite(q.vs)) next.vs = Math.min(VELOCITIES[1], Math.max(VELOCITIES[0], Math.round(q.vs)));
    params = next;
    recompute();
  }

  async function openEditor() {
    playback.interact();
    exportFailed = false;
    try {
      const n = storeysShown;
      await openInEditor(editorModel(n, replaying ? false : params.cracked, { model: `${shared.notDesign} · ${fill(t.modelName, { n: num(n) })}`, load: t.loadCase, material: t.material, column: t.column, beam: t.beam }));
    } catch {
      exportFailed = true;
    }
  }

  onMount(() => {
    const phone = matchMedia('(max-width: 520px)');
    narrow = phone.matches;
    const onPhone = () => { narrow = phone.matches; };
    phone.addEventListener('change', onPhone);
    playback.setCount(REPLAY_STOREYS.length);
    playback.startAutoplay({ reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, narrow: matchMedia('(max-width: 600px)').matches });
    const observer = new IntersectionObserver(([entry]) => playback.setVisible(entry.isIntersecting));
    if (host) observer.observe(host);
    return () => { request++; sweepRequest++; clearTimeout(debounce); observer.disconnect(); playback.dispose(); phone.removeEventListener('change', onPhone); };
  });
</script>

<ExperimentShell paperId="seed-1988" name={t.title} lead={t.lead} introInArticle compactHeader locale={publicI18n.locale} citationRelation={t.citation}
  sourcePath="research/case-studies/seed-1988"
  referenceLabel={t.referenceLabel} publishedLabel={t.publishedLabel}
  verification={{ reference: { kind: 'checks', passed, total: validation.checks.length, href: '#checks' } }}
  {comparison} comparisonNames={t.comparisonNames}
  actions={{ goToStep: () => playback.interact(), setParams, showTab: () => host?.scrollIntoView({ behavior: 'smooth' }) }}>
  {#snippet article()}
    <h2>{t.eventTitle}</h2><p>{fill(t.eventText, words)}</p>
    <h2>{t.lakeTitle}</h2><p>{fill(t.lakeText, words)}</p>
    <h2>{t.recordsTitle}</h2><p>{fill(t.recordsText, words)}</p>
    <h2>{t.periodTitle}</h2><p>{fill(t.periodText, words)}</p>
    <p><ExperimentLink params={{ site: 'cao' }}>{t.tryCao}</ExperimentLink> · <ExperimentLink params={{ site: 'sct', depth: 25 }}>{t.tryShallow}</ExperimentLink></p>
    <h2>{t.ampTitle}</h2><p>{fill(t.ampText, words)}</p>
    <h2>{t.buildingsTitle}</h2><p>{fill(t.buildingsText, words)}</p>
    <p><ExperimentLink params={{ site: 'sct', storeys: 22, cracked: false }}>{t.tryTall}</ExperimentLink> · <ExperimentLink params={{ site: 'sct', storeys: 10, cracked: true }}>{t.tryCracked}</ExperimentLink> · <ExperimentLink params={{ site: 'unam' }}>{t.tryUnam}</ExperimentLink></p>
    <h2>{t.modelTitle}</h2><p>{fill(t.modelText, words)}</p>
    <h2>{t.tryTitle}</h2><p>{t.tryText}</p>
    <h2 id="checks">{t.checksTitle}</h2><p>{t.checksText}</p>
    <div class="rs-table-scroll"><table class="checks">
      <thead><tr><th>{t.check}</th><th>{t.observed}</th><th>{t.tolerance}</th></tr></thead>
      <tbody>{#each validation.checks as x (x.id)}<tr><td>{t.checkNames[x.id] ?? x.metric}</td><td>{num(x.observed, { sig: 2 })}</td><td>{num(x.tolerance, { sig: 2 })}</td></tr>{/each}</tbody>
    </table></div>
    <h2>{t.limitsTitle}</h2><p>{fill(t.limitsText, words)}</p>
    <h2>{t.sourcesTitle}</h2><p>{t.sourcesText}</p>
  {/snippet}
  {#snippet app()}
    <div bind:this={host} class="mexico" role="group" aria-label={t.title}>
      <p class="notice">{shared.notDesign}.</p>
      <p class="source" aria-live="polite" data-testid="source">{sourceText}</p>
      <Segmented label={t.siteLabel} options={SITES.map((s) => ({ id: s, label: t.sites[s] }))} bind:value={siteChoice} onchange={pickSite} />
      <StabileoViewer plane="elevation" editorButton={false} xy={geo.xy} cells={geo.cells} cellSize={2} values={geo.values} perCell
        range={{ min: 0, max: topMoment }} colourMap="sequential" title={t.viewerTitle} unit="kN·m" displacement={geo.displacement} deformScale={1} lineWidth={3} {view}
        status={[{ label: t.statusStoreys, value: num(shown.storeys) }, { label: t.statusPeriod, value: sec(t1) }, ...(ts !== null ? [{ label: t.statusSite, value: sec(ts) }] : [])]}
        height="clamp(18rem, 46dvh, 28rem)" ariaLabel={t.alt} oninteract={() => playback.interact()} />
      <p class="hint">{fill(soilShown ? t.viewerNote : t.viewerNoteHill, { scale: num(scale) })}</p>
      <section>
        <label class="param"><span>{t.storeysLabel} <strong data-testid="storeys">{num(storeysShown)}</strong></span>
          <input type="range" min={STOREYS[0]} max={STOREYS[1]} step="1" value={storeysShown} oninput={(e) => { params.storeys = Number(e.currentTarget.value); changed(120); }} /></label>
        <Segmented label={t.sectionsLabel} options={['uncracked', 'cracked'].map((s) => ({ id: s, label: t.sections[s] }))} bind:value={sectionChoice} onchange={pickSections} />
        <label class="param"><span>{t.depthLabel} <strong data-testid="depth">{qty(replaying ? benchmark.soil.sites.sct.depth : params.depth, 'm', { dp: 0 })}</strong></span>
          <input type="range" min={DEPTHS[0]} max={DEPTHS[1]} step="1" value={replaying ? benchmark.soil.sites.sct.depth : params.depth} disabled={!isLake(site)} oninput={(e) => { params.depth = Number(e.currentTarget.value); changed(120); }} /></label>
        <label class="param"><span>{t.vsLabel} <strong data-testid="vs">{qty(replaying ? benchmark.soil.sites.sct.vs : params.vs, 'm/s', { dp: 0 })}</strong></span>
          <input type="range" min={VELOCITIES[0]} max={VELOCITIES[1]} step="1" value={replaying ? benchmark.soil.sites.sct.vs : params.vs} disabled={!isLake(site)} oninput={(e) => { params.vs = Number(e.currentTarget.value); changed(120); }} /></label>
        <p class="hint">{isLake(site) ? fill(preset === site || replaying ? t.presetHint : t.customHint, { site: t.siteNames[site] }) : t.hillHint}</p>
        <div class="row">
          <button class="primary" onclick={() => recompute(true)} disabled={busy}>{shared.benchmark.recompute}</button>
          <button onclick={restart}>{t.restart}</button>
        </div>
        {#if failed}<p role="alert" class="alert">{t.failed}</p>{/if}
      </section>
      <section>
        <h3>{t.buildingTitle}</h3>
        <dl class="readout" data-testid="building">
          <dt>{t.rPeriod}</dt><dd data-testid="period">{sec(t1, 3)}</dd>
          <dt>{t.rHigher}</dt><dd>{sec(shown.periods[1], 3)}, {sec(shown.periods[2], 3)}</dd>
          <dt>{fill(t.rSa, { site: t.siteNames[site] })}</dt><dd>{qty(spectralAcceleration(site, t1), 'g', { dp: 3 })}</dd>
          <dt>{t.rCoefficient}</dt><dd data-testid="coefficient"><strong>{num(coefficient, { dp: 3 })}</strong></dd>
          <dt>{t.rShear}</dt><dd>{qty(shown.baseShear / 1000, 'MN', { dp: 2 })}</dd>
          <dt>{t.rRoof}</dt><dd>{qty(roof * 100, 'cm', { dp: 1 })}</dd>
          {#if ts !== null}<dt>{t.rRatio}</dt><dd>{num(t1 / ts, { dp: 2 })}</dd>{/if}
        </dl>
      </section>
      {#if soilShown && ts !== null}
        <section>
          <h3>{t.soilTitle}</h3>
          <dl class="readout" data-testid="soil">
            <dt>{t.rSoil}</dt><dd data-testid="site-period">{sec(ts, 3)}</dd>
            <dt>{t.rQuarter}</dt><dd>{sec((4 * soilShown.depth) / soilShown.vs, 3)}</dd>
            <dt>{t.rSecond}</dt><dd>{sec(soilShown.periods[1], 3)}</dd>
            {#if peakAmp !== null}<dt>{fill(t.rAmp, { d: num(DAMPING) })}</dt><dd data-testid="amplification">{num(peakAmp, { dp: 1 })}</dd>{/if}
            {#if (replaying || preset === site) && (replaying ? replayLayered('sct') : layered) !== null}<dt>{t.rLayered}</dt><dd>{sec((replaying ? replayLayered('sct') : layered)!, 3)}</dd>{/if}
          </dl>
        </section>
      {/if}
      <section>
        <h3>{t.chartSpectraTitle}</h3>
        <LineChart series={spectraChart} dataTable xLabel={t.chartSpectraX} yLabel={t.chartSpectraY} height={240} marker={t1} markerLabel={t.seriesBuilding} point={[t1, spectralAcceleration(site, t1)]} xFrom={0} />
        <p class="hint">{t.spectraNote}</p>
      </section>
      <section>
        <h3>{t.chartSweepTitle}</h3>
        <LineChart series={sweepChart} dataTable xLabel={t.chartSweepX} yLabel={t.chartSweepY} height={240} point={sweepPoint} xFrom={0} />
        <p class="hint">{sweeping ? t.sweepComputing : t.sweepNote}</p>
      </section>
      {#if ampChart.length}
        <section>
          <h3>{t.chartAmpTitle}</h3>
          <LineChart series={ampChart} dataTable xLabel={t.chartAmpX} yLabel={t.chartAmpY} height={220} xFrom={0} />
          <p class="hint">{t.ampNote}</p>
        </section>
      {/if}
      <section>
        <h3>{t.exportTitle}</h3>
        <p class="hint">{t.exportNote}</p>
        <button class="primary" onclick={openEditor}>{t.open}</button>
        {#if exportFailed}<p role="alert" class="alert">{t.exportFailed}</p>{/if}
      </section>
    </div>
  {/snippet}
</ExperimentShell>

<style>
  .mexico { min-width: 0; font-size: 0.9rem; }
  .notice { font-weight: 700; margin: 0.2rem 0; }
  .source { color: var(--fg-2); margin: 0.2rem 0 0.5rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin: 0.5rem 0; }
  section { border-top: 1px solid var(--hair); margin-top: 0.75rem; padding-top: 0.5rem; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.4rem; }
  h3 { font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--fg-2); margin: 0.25rem 0; }
  .param { display: flex; flex-direction: column; font-size: 0.85rem; }
  .param input { width: 100%; min-height: 44px; margin: 0; }
  .hint { font-size: 0.8rem; color: var(--fg-2); margin: 0.2rem 0; }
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
