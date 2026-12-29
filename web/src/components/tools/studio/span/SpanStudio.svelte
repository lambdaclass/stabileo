<script lang="ts">
  import { tBatch } from '../../batch-i18n';
  import BeamStage from '../beam/BeamStage.svelte';
  import PointLoads from '../beam/PointLoads.svelte';
  import { WORKING, pickSection } from '../beam/pick';
  import { solveBeam } from '../beam/solve';
  import type { BeamState } from '../beam/state';
  import { Background } from '../kit/background.svelte';
  import { STEEL, shortName } from '../kit/catalog';
  import { editorLink, profileOf, steelOf } from '../kit/editor.svelte';
  import { engineState } from '../kit/engine.svelte';
  import Field from '../kit/Field.svelte';
  import { tb, tk, tn } from '../kit/i18n';
  import Plot from '../kit/Plot.svelte';
  import { readerCode } from '../kit/reader';
  import { Shelf } from '../kit/shelf.svelte';
  import SteelControls from '../kit/SteelControls.svelte';
  import Studio from '../kit/Studio.svelte';
  import { fixed, force, mass, metres, millimetres, moment, percent, quantity } from '../kit/units';
  import { UrlState } from '../kit/url-state.svelte';
  import Verdict from '../kit/Verdict.svelte';
  import { handbook } from './formula';
  import { reachOf, type Reach } from './reach';
  import { LENGTH, LOAD, beamOf, defaultState, schema, settle, stretch, type SpanId, type SpanState } from './state';

  let { id }: { id: string } = $props();
  const kind = (() => id as SpanId)(), lengths = LENGTH[kind], wall = kind === 'cantilever-beam';
  const url = new UrlState<SpanState>(schema(kind), defaultState(kind, readerCode()), { settle, always: ['code'] });
  const s = $derived(url.now);
  const beam = $derived(beamOf(kind, s));

  const shelf = new Shelf();
  $effect(() => shelf.ask(s.code, 'beam'));
  const sections = $derived(shelf.of(s.code, 'beam'));
  const by = $derived(sections?.[0] ?? null);
  const rough = $derived(engineState.solver && by ? solveBeam(engineState.solver, beam, by) : null);
  const lightest = $derived(rough && by && sections ? pickSection(beam, rough, by, sections) : null);
  const named = $derived(s.section ? sections?.find(c => c.name === s.section) ?? null : null);
  const shown = $derived(named ?? lightest ?? sections?.at(-1) ?? null);
  const r = $derived(rough && shown ? (shown === by ? rough : solveBeam(engineState.solver!, beam, shown)) : null);

  const finder = new Background<{ key: string; reach: Reach }>();
  const task = $derived(JSON.stringify([s.load, s.points.map(p => [Number((p.x / s.length).toFixed(6)), p.p]), s.code, shown?.name]));
  $effect(() => {
    const engine = engineState.solver, section = shown, key = task, now = s;
    if (engine && section) finder.run(key, function* () { return { key, reach: yield* reachOf(engine, kind, now, section) }; });
  });
  $effect(() => () => finder.cancel());
  const current = $derived(finder.value?.key === task);
  const reach = $derived(finder.value?.reach ?? null);
  const farthest = $derived(!reach || reach.longest === null ? '–' : reach.longest >= lengths[1] ? `> ${metres(lengths[1])}` : metres(Math.floor(reach.longest * 20) / 20));

  const working = $derived(WORKING * STEEL[s.code].beam.fy);
  const use = $derived(r ? Math.max(r.stress / working, r.sagUse) : 0);
  const idle = $derived(!!r && r.total === 0);
  const level = $derived(!r ? 'waiting' : idle ? 'idle' : !named && !lightest ? 'none' : r.stress > working * (1 + 1e-9) ? 'fails' : r.sagUse > 1 + 1e-9 ? 'sags' : named && lightest && lightest.mass < named.mass * 0.999 ? 'spare' : 'good');
  const tone = $derived(level === 'good' ? 'good' : level === 'waiting' || level === 'idle' ? 'wait' : level === 'spare' ? 'fair' : 'bad');
  const words = $derived.by((): [string, string] => {
    if (level === 'waiting') return [tb('waiting.title'), tb('waiting.text')];
    if (level === 'spare') return [tk('studio.spare.title'), tk('studio.spare.text', { lighter: shortName(lightest!), kg: mass((named!.mass - lightest!.mass) * s.length) })];
    const values = { profile: shown ? shortName(shown) : '', use: percent(use), sag: millimetres(Math.abs(r!.sagWorst.v)), limit: level === 'sags' ? millimetres(r!.sagLimit) : quantity(working), stress: quantity(r!.stress), reach: farthest };
    return [tn(`${level}.title`), tn(`${level}.text`, values)];
  });
  const colour = $derived(use > 1 ? 'var(--st-danger)' : 'var(--st-ok)');
  const book = $derived(r && shown ? handbook(kind, s, STEEL[s.code].beam.e * 1000 * shown.i) : null);
  const measured = $derived(r ? { moment: moment(Math.abs(r.peak.v)), shear: force(Math.abs(r.shearPeak.v)), deflection: millimetres(Math.abs(r.sag.v)) } : null);
  const say = { moment, shear: force, deflection: millimetres };

  const link = $derived.by(() => {
    if (!r || !shown) return null;
    const steel = STEEL[s.code].beam;
    return editorLink(r.model, tBatch(`tools.${id}`), { sections: new Map([[1, profileOf(shown)]]), materials: new Map([[1, steelOf(steel, shown)]]) });
  });
  const set = (patch: Partial<SpanState>) => url.set(patch);
  const rest = () => url.commit();
  const fromStage = ({ length, points }: Partial<BeamState>) => set({ ...(length === undefined ? {} : { length }), ...(points ? { points } : {}) });
  const long = (v: number) => stretch(s, Math.min(lengths[1], Math.max(lengths[0], Number((Math.round(v / lengths[2]) * lengths[2]).toFixed(6)))));
  const pickForMe = () => { set({ section: '' }); rest(); };
  let width = $state(800);
</script>

<Studio {id} state={url} pending={!r || !current} editor={link}>
  {#snippet verdict()}
    <Verdict {tone} {level} score={r ? Math.round(100 * use) : null} scoreText={r ? percent(Math.min(use, 9.99)) : undefined} label={tk('studio.inUse')} about={tk('studio.about.use')} title={words[0]} text={words[1]}
      action={level === 'spare' || (named && lightest && (level === 'fails' || level === 'sags')) ? tk('studio.useThis', { what: shortName(lightest!) }) : null} onaction={pickForMe} />
  {/snippet}
  {#snippet stage()}
    <BeamStage s={beam} {r} sweep={null} scale={1} focus={-1} {badge} locked {lengths} onset={fromStage} onhold={() => url.hold()} onrest={rest} />
    <p class="hint">{tn('hint')}</p>
    <dl class="readouts">
      <div><dt>{tb('peak')}</dt><dd data-testid="span-moment">{measured?.moment ?? '–'}</dd><small>{r ? tb('at', { x: metres(r.peak.x) }) : ' '}</small></div>
      <div><dt>{tb('goal.deflection')}</dt><dd class:bad={r && r.sagUse > 1} data-testid="span-sag">{measured?.deflection ?? '–'}</dd><small>{r ? tk('studio.max', { v: millimetres(r.sagLimit) }) : ' '}</small></div>
      {#if wall}<div><dt>{tn('wall')}</dt><dd data-testid="span-wall">{r ? force(r.reactions[0].r) : '–'}</dd><small>{r ? moment(Math.abs(r.reactions[0].m)) : ' '}</small></div>
      {:else}<div><dt>{tb('shearPeak')}</dt><dd data-testid="span-shear">{measured?.shear ?? '–'}</dd><small>{r ? tb('at', { x: metres(r.shearPeak.x) }) : ' '}</small></div>{/if}
      <div><dt>{tb('profile')}</dt><dd data-testid="span-profile">{shown ? shortName(shown) : '–'}</dd><small>{r && shown ? `${quantity(r.stress)} MPa · ${mass(shown.mass * s.length)}` : ' '}</small></div>
      <div class:stale={!current}><dt>{tn('longest')}</dt><dd data-testid="span-reach">{farthest}</dd><small>{tn('longest.how')}</small></div>
    </dl>
    <div bind:clientWidth={width} class:stale={!current && !!reach}>
      <Plot testid="reach" title={tn('reach', { profile: shown ? shortName(shown) : '' })} {width} xs={[lengths[0], lengths[1]]} ys={[0, 150]} xUnit="m" yUnit="%"
        lines={[{ name: tn('reach.strength'), tone: 'var(--st-tension)', points: reach?.points.map(p => [p.length, 100 * p.bending] as const) ?? [] }, { name: tb('goal.deflection'), tone: 'var(--dev)', points: reach?.points.map(p => [p.length, 100 * p.sag] as const) ?? [] }]}
        limit={{ v: 100, text: tk('studio.limit'), wrong: 'above' }} at={r ? { x: s.length, y: 100 * use, text: `${metres(s.length)}: ${percent(Math.min(use, 9.99))}`, tone: colour, under: true } : null}
        grip={{ label: tb('length'), text: `${metres(s.length)}, ${percent(use)}`, axis: 'x', start: () => url.hold(), end: rest, place: v => set(long(v)), nudge: (dx, dy, large) => set(long(s.length + (dx || dy) * (large ? 10 : 1) * Math.max(0.1, lengths[2]))) }} />
    </div>
  {/snippet}
  {#snippet controls()}
    <div class="group">
      <h2>{tb('beam')}</h2>
      <Field label={tb('length')} value={s.length} min={lengths[0]} max={lengths[1]} step={lengths[2]} unit="m" onchange={v => set(stretch(s, v))} onrest={rest} testid="field-length" />
    </div>
    <div class="group">
      <h2>{tb('loads')}</h2>
      <Field label={tb('dead')} value={s.load} min={LOAD[0]} max={LOAD[1]} step={LOAD[2]} unit="kN/m" onchange={load => set({ load })} onrest={rest} testid="field-load">{#snippet about()}{tb('about.dead')}{/snippet}</Field>
      <PointLoads points={s.points} length={s.length} onset={points => set({ points })} onrest={rest} />
    </div>
    <div class="group"><SteelControls title={tb('profile')} about={tb('about.profile')} form="beam" code={s.code} name={s.section} section={shown} sections={sections ?? []} onset={set} onrest={rest} /></div>
  {/snippet}
  {#snippet below()}
    {#if book && measured}
      <details open><summary>{tk('studio.book')}</summary><div><table data-testid="handbook"><thead><tr><th></th><th>{tk('studio.formula')}</th><th>{tk('studio.byFormula')}</th><th>{tk('studio.byEngine')}</th></tr></thead>
        <tbody>{#each book as line (line.what)}<tr><td>{line.what === 'moment' ? tb('peak') : line.what === 'shear' ? tb('shearPeak') : tb('goal.deflection')}</td><td translate="no">{line.text}</td><td data-testid={`book-${line.what}`}>{say[line.what](line.value)}</td><td data-testid={`engine-${line.what}`}>{measured[line.what]}</td></tr>{/each}</tbody></table>
        {#if shown}<p translate="no">E = {fixed(STEEL[s.code].beam.e / 1000, 0)} GPa · I = {quantity(shown.i * 1e8)} cm⁴</p>{/if}</div></details>
    {/if}
    <details><summary>{tb('method')}</summary><div><p>{tn('method.text')}</p></div></details>
  {/snippet}
</Studio>
{#snippet badge()}{#if r}<span class="pulse tone-{tone}" aria-hidden="true">{percent(Math.min(use, 9.99))}{shown ? ` · ${shortName(shown)}` : ''}</span>{/if}{/snippet}
