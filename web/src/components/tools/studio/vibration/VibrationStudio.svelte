<script lang="ts">
  import { tBatch } from '../../batch-i18n';
  import { shortName } from '../kit/catalog';
  import Choice from '../kit/Choice.svelte';
  import { editorLink } from '../kit/editor.svelte';
  import { engineState } from '../kit/engine.svelte';
  import Field from '../kit/Field.svelte';
  import { tb, tc, tk, tv } from '../kit/i18n';
  import Plot from '../kit/Plot.svelte';
  import { readerCode } from '../kit/reader';
  import { Shelf } from '../kit/shelf.svelte';
  import SteelControls from '../kit/SteelControls.svelte';
  import Studio from '../kit/Studio.svelte';
  import { fixed, mass, metres, percent, quantity } from '../kit/units';
  import { UrlState } from '../kit/url-state.svelte';
  import Verdict from '../kit/Verdict.svelte';
  import { vibrationForEditor } from './editor';
  import { MODES, handbook, pickQuiet, vibrate } from './solve';
  import { ENDS, LIMITS, PLACES, SCHEMA, defaultState, type Ends, type Place, type VibrationState } from './state';
  import VibrationStage from './VibrationStage.svelte';

  let { id }: { id: string } = $props();
  const url = new UrlState<VibrationState>(SCHEMA, defaultState(readerCode()), { always: ['code'] });
  const s = $derived(url.now);
  let order = $state(0), playing = $state(true), dragging = $state(false);
  const engine = $derived(engineState.solver);
  const shelf = new Shelf();
  $effect(() => shelf.ask(s.code, 'beam'));
  const sections = $derived(shelf.of(s.code, 'beam'));

  const lightest = $derived(engine && sections ? pickQuiet(engine, s, sections) : null);
  const named = $derived(s.section ? sections?.find(c => c.name === s.section) ?? null : null);
  const shown = $derived(named ?? lightest ?? sections?.at(-1) ?? null);
  const r = $derived(engine && shown ? vibrate(engine, s, shown) : null);
  const f = $derived(r?.modes[0].frequency ?? 0), needed = $derived(PLACES[s.place]);
  const mode = $derived(r?.modes[order] ?? null);
  /** Slow enough to follow: the first mode of any beam takes a second and a half to go and come back, and the others somewhat less. */
  const slower = $derived(mode ? Math.max(1, Math.round(1.5 * Math.sqrt(f * mode.frequency))) : 1);
  const seconds = $derived(mode ? slower / mode.frequency / 2 : 1);

  const level = $derived(!r || !shown ? 'waiting' : r.bending > 1 + 1e-9 || r.sag > 1 + 1e-9 ? (named ? 'weak' : 'none') : f < needed ? (named ? 'shaky' : 'none') : named && lightest && lightest.mass < named.mass * 0.999 ? 'spare' : 'calm');
  const tone = $derived(level === 'calm' ? 'good' : level === 'waiting' ? 'wait' : level === 'spare' || level === 'shaky' ? 'fair' : 'bad');
  const shorter = $derived(Math.floor(s.length * Math.sqrt(f / needed) * 10) / 10);
  const words = $derived.by((): [string, string] => {
    if (level === 'waiting') return [tb('waiting.title'), tb('waiting.text')];
    if (level === 'spare') return [tk('studio.spare.title'), tk('studio.spare.text', { lighter: shortName(lightest!), kg: mass((named!.mass - lightest!.mass) * s.length) })];
    return [tv(`${level}.title`), tv(`${level}.text`, { profile: shortName(shown!), f: fixed(f, 1), needed, x: metres(shorter), use: percent(Math.max(r!.bending, r!.sag)) })];
  });
  const curve = $derived.by(() => {
    if (!r) return [];
    const [from, to] = LIMITS.length;
    return Array.from({ length: 100 }, (_, k) => { const x = from * (to / from) ** (k / 99); return [x, f * (s.length / x) ** 2] as const; });
  });
  const link = $derived.by(() => {
    if (!r || !shown) return null;
    const { model, options } = vibrationForEditor(s, shown);
    return editorLink(model, tBatch(`tools.${id}`), options);
  });
  const set = (patch: Partial<VibrationState>) => url.set(patch);
  const rest = () => { dragging = false; url.commit(); };
  const hold = () => { dragging = true; url.hold(); };
  const tidy = (v: number) => Math.min(LIMITS.length[1], Math.max(LIMITS.length[0], Number(v.toFixed(1))));
  let width = $state(800);
</script>

<Studio {id} state={url} pending={!r} editor={link}>
  {#snippet verdict()}
    <Verdict {tone} {level} score={r ? Math.round(Math.min(100, 100 * f / (2 * needed))) : null} scoreText={r ? fixed(f, f >= 9.95 ? 0 : 1) : undefined} label="Hz" about={tv('about.frequency')} title={words[0]} text={words[1]}
      action={named && lightest && level !== 'calm' && level !== 'waiting' ? tk('studio.useThis', { what: shortName(lightest) }) : null} onaction={() => { set({ section: '' }); rest(); }} />
  {/snippet}
  {#snippet stage()}
    <div class="toolbar">
      <Choice label={tv('modes')} hideLabel value={String(order)} options={Array.from({ length: MODES }, (_, k) => ({ id: String(k), label: tv('mode', { n: k + 1 }) }))} onchange={v => (order = Number(v))} testid="vibration-mode" />
      <button type="button" class="act" aria-pressed={!playing} onclick={() => (playing = !playing)} data-testid="vibration-play">{tk(playing ? 'studio.pause' : 'studio.play')}</button>
      <span class="legend">{tv('slower', { n: slower })}</span>
    </div>
    <VibrationStage {s} {mode} {seconds} moving={playing && !dragging && !!r} {badge} onset={set} onhold={hold} onrest={rest} />
    <p class="hint">{tv('hint')}</p>
    <dl class="readouts">
      {#each Array.from({ length: MODES }) as _, k}<div><dt>{tv('mode', { n: k + 1 })}</dt><dd class:bad={k === 0 && r && f < needed} data-testid={`frequency-${k + 1}`}>{r ? `${quantity(r.modes[k].frequency)} Hz` : '–'}</dd><small>{r ? tv('period', { t: fixed(1 / r.modes[k].frequency, 3) }) : ' '}</small></div>{/each}
      <div><dt>{tv('moving')}</dt><dd data-testid="vibration-mass">{r ? `${quantity(r.mass)} kg/m` : '–'}</dd><small>{tv('moving.how')}</small></div>
      <div><dt>{tb('profile')}</dt><dd data-testid="vibration-profile">{shown ? shortName(shown) : '–'}</dd><small>{shown ? mass(shown.mass * s.length) : ' '}</small></div>
    </dl>
    <div bind:clientWidth={width}>
      <Plot testid="frequency" title={tv('curve', { profile: shown ? shortName(shown) : '' })} {width} xs={[LIMITS.length[0], LIMITS.length[1]]} ys={[0, 20]} xUnit="m" yUnit="Hz"
        lines={[{ name: tv('mode', { n: 1 }), tone: 'var(--lp-accent)', points: curve }]} limit={{ v: needed, text: tv('needed', { n: needed }), wrong: 'below' }}
        at={r ? { x: s.length, y: f, text: `${metres(s.length)}: ${fixed(f, 1)} Hz`, tone: f < needed ? 'var(--st-danger)' : 'var(--st-ok)' } : null}
        grip={{ label: tb('length'), text: `${metres(s.length)}, ${fixed(f, 1)} Hz`, axis: 'x', start: hold, end: rest, place: x => set({ length: tidy(x) }), nudge: (dx, dy, large) => set({ length: tidy(s.length + (dx || dy) * (large ? 1 : 0.1)) }) }} />
    </div>
  {/snippet}
  {#snippet controls()}
    <div class="group">
      <h2>{tb('beam')}</h2>
      <Field label={tb('length')} value={s.length} min={LIMITS.length[0]} max={LIMITS.length[1]} step={LIMITS.length[2]} unit="m" onchange={length => set({ length })} onrest={rest} testid="field-length" />
      <label class="line">{tc('ends')}<select value={s.ends} onchange={e => { set({ ends: e.currentTarget.value as Ends }); rest(); }} data-testid="vibration-ends">{#each ENDS as end (end)}<option value={end}>{tc(`ends.${end === 'oneFixed' ? 'oneEnd' : end === 'bothFixed' ? 'both' : end}`)}</option>{/each}</select></label>
      <Field label={tv('carried')} value={s.carried} min={LIMITS.carried[0]} max={LIMITS.carried[1]} step={LIMITS.carried[2]} unit="kN/m" onchange={carried => set({ carried })} onrest={rest} testid="field-carried">{#snippet about()}{tv('about.carried')}{/snippet}</Field>
    </div>
    <div class="group">
      <Choice label={tv('place')} value={s.place} options={(Object.keys(PLACES) as Place[]).map(id => ({ id, label: tv(`place.${id}`) }))} onchange={place => { set({ place }); rest(); }} testid="vibration-place" />
    </div>
    <div class="group"><SteelControls title={tb('profile')} about={tv('about.profile')} form="beam" code={s.code} name={s.section} section={shown} sections={sections ?? []} onset={set} onrest={rest} /></div>
  {/snippet}
  {#snippet below()}
    {#if r && shown}<details open><summary>{tk('studio.book')}</summary><div><table data-testid="handbook"><thead><tr><th></th><th>{tk('studio.byFormula')}</th><th>{tk('studio.byEngine')}</th></tr></thead>
      <tbody>{#each handbook(s, shown) as v, k}<tr><td>{tv('mode', { n: k + 1 })}</td><td>{fixed(v, 2)} Hz</td><td>{fixed(r.modes[k].frequency, 2)} Hz</td></tr>{/each}</tbody></table><p translate="no">f = (βL)² ÷ 2πL² · √(EI ÷ m)</p></div></details>{/if}
    <details><summary>{tb('method')}</summary><div><p>{tv('method.text')}</p></div></details>
  {/snippet}
</Studio>
{#snippet badge()}{#if r}<span class="pulse tone-{tone}" aria-hidden="true">{fixed(f, 1)} Hz{shown ? ` · ${shortName(shown)}` : ''}</span>{/if}{/snippet}
