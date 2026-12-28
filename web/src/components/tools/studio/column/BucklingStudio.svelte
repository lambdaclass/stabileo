<script lang="ts">
  import { tBatch } from '../../batch-i18n';
  import { CODE_NAMES, STEEL, combinationName, shortName } from '../kit/catalog';
  import { editorLink } from '../kit/editor.svelte';
  import { engineState } from '../kit/engine.svelte';
  import { tb, tk, tl } from '../kit/i18n';
  import Plot from '../kit/Plot.svelte';
  import { readerCode } from '../kit/reader';
  import { Shelf } from '../kit/shelf.svelte';
  import Studio from '../kit/Studio.svelte';
  import { fixed, force, mass, metres, percent, quantity } from '../kit/units';
  import { UrlState } from '../kit/url-state.svelte';
  import Verdict from '../kit/Verdict.svelte';
  import ColumnControls from './ColumnControls.svelte';
  import ColumnStage from './ColumnStage.svelte';
  import { columnForEditor } from './editor';
  import { SLENDER, buckled, euler, pickColumn, strengthCurve, strengths } from './solve';
  import { LIMITS, SCHEMA, defaultState, designForce, settle, withForce, type ColumnState } from './state';

  let { id }: { id: string } = $props();
  const url = new UrlState<ColumnState>(SCHEMA, defaultState(readerCode()), { settle, always: ['code'] });
  const s = $derived(url.now);
  const engine = $derived(engineState.solver);
  const shelf = new Shelf();
  $effect(() => shelf.ask(s.code, s.form));
  const tubes = $derived(shelf.of(s.code, s.form));

  const design = $derived(designForce(s));
  const held = $derived(engine ? buckled(engine, s.ends, s.brace) : null);
  const lightest = $derived(engine && tubes && held ? pickColumn(engine, s, tubes, held) : null);
  const named = $derived(s.section ? tubes?.find(c => c.name === s.section) ?? null : null);
  const shown = $derived(named ?? lightest ?? tubes?.at(-1) ?? null);
  const length = $derived(held ? held.length * s.height : 0);
  const strength = $derived(engine && shown && held ? strengths(engine, s, [{ section: shown, length }])[0] : null);
  const slender = $derived(shown ? length / shown.r : 0);
  const share = $derived(held?.length ?? null), code = $derived(s.code), form = $derived(s.form);
  const curve = $derived(engine && shown && share !== null ? strengthCurve(engine, { code, form }, shown, share) : null);
  /** The tube that would do with a brace at mid-height, when it is lighter. */
  const braced = $derived.by(() => {
    if (!engine || !tubes || s.brace > 0) return null;
    const pick = pickColumn(engine, { ...s, brace: 0.5 }, tubes);
    return pick && (!lightest || pick.mass < lightest.mass) ? pick : null;
  });

  const use = $derived(strength ? design.n / strength : 0);
  const level = $derived(strength === null || !shown ? 'waiting' : design.n === 0 ? 'idle' : !named && !lightest ? 'none' : use > 1 + 1e-9 ? 'fails' : slender > SLENDER * (1 + 1e-9) ? 'slender' : named && lightest && lightest.mass < named.mass * 0.999 ? 'spare' : 'good');
  const tone = $derived(level === 'good' ? 'good' : level === 'waiting' || level === 'idle' ? 'wait' : level === 'spare' ? 'fair' : 'bad');
  const words = $derived.by((): [string, string] => {
    if (level === 'waiting') return [tl('waiting.title'), tb('waiting.text')];
    if (level === 'spare') return [tk('studio.spare.title'), tk('studio.spare.text', { lighter: shortName(lightest!), kg: mass((named!.mass - lightest!.mass) * s.height) })];
    const text = tl(`${level}.text`, { tube: shortName(shown!), force: force(strength!), n: force(design.n), v: fixed(slender, 0), most: SLENDER });
    const saves = level === 'idle' ? '' : braced && level === 'good' && lightest ? ` ${tl('brace.saves', { tube: shortName(braced), less: percent(1 - braced.mass / lightest.mass) })}` : braced && level !== 'good' ? ` ${tl('brace.enough', { tube: shortName(braced) })}` : '';
    const thin = level === 'good' && !named && !saves && use < 0.75 && slender > 0.75 * SLENDER ? ` ${tl('thinner')}` : '';
    return [tl(`${level}.title`), text + saves + thin];
  });
  const offer = $derived(level === 'waiting' || level === 'idle' ? null : level === 'spare' || (named && lightest && level !== 'good') ? 'auto' : braced ? 'brace' : null);
  function take() { set(offer === 'brace' ? { brace: 0.5, section: '' } : { section: '' }); rest(); }

  const link = $derived.by(() => {
    if (!shown) return null;
    const { model, options } = columnForEditor(s, shown);
    return editorLink(model, tBatch(`tools.${id}`), options);
  });
  const set = (patch: Partial<ColumnState>) => url.set(patch);
  const rest = () => url.commit();

  let width = $state(800), top = $state<number | null>(null);
  const wide = $derived(width >= 620), side = $derived(wide ? Math.min(300, width * 0.36) : width * 0.38), tall = $derived(wide ? 400 : 330);
  const most = $derived.by(() => { const v = Math.max(1.25 * (curve?.code[0][1] ?? 100), 1.15 * design.n), p = 10 ** Math.floor(Math.log10(v)); return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map(k => k * p).find(k => k >= v)!; });
  const tidy = (v: number) => Math.min(LIMITS.height[1], Math.max(LIMITS.height[0], Number(v.toFixed(1))));
</script>

<Studio {id} state={url} pending={strength === null} editor={link}>
  {#snippet verdict()}
    <Verdict {tone} {level} score={strength === null ? null : Math.round(100 * use)} scoreText={strength === null ? undefined : percent(Math.min(use, 9.99))} label={tk('studio.inUse')} about={tk('studio.about.use')} title={words[0]} text={words[1]}
      action={offer === 'auto' ? tk('studio.useThis', { what: shortName(lightest!) }) : offer === 'brace' ? tl('brace.take') : null} onaction={take} />
  {/snippet}
  {#snippet stage()}
    <div class="canvas" bind:clientWidth={width}>
      <span class="pulse tone-{tone}" aria-hidden="true">{percent(Math.min(use, 9.99))}{shown ? ` · ${shortName(shown)}` : ''}</span>
      <div class="views" data-testid="column-views">
        <ColumnStage {s} shape={held?.shape ?? null} n={design.n} width={side} height={tall} holds={tone !== 'bad'} onset={set} onhold={() => url.hold()} onrest={rest} />
        <Plot testid="strength" title={tl('curve', { tube: shown ? shortName(shown) : '' })} width={width - side - 1} height={tall - (wide ? 34 : 70)} xs={[LIMITS.height[0], LIMITS.height[1]]} ys={[0, top ?? most]} xUnit="m" yUnit="kN"
          lines={[{ name: CODE_NAMES[s.code], tone: 'var(--st-ok)', area: true, points: curve?.code ?? [] }, { name: tl('curve.ideal'), tone: 'var(--fg-2)', dashed: true, points: curve?.ideal ?? [] }]}
          at={{ x: s.height, y: design.n, text: force(design.n), tone: tone === 'bad' ? 'var(--st-danger)' : 'var(--lp-accent)' }}
          grip={{ label: tl('point'), text: `${metres(s.height)}, ${force(design.n)}`, axis: 'both', start: () => { top = most; url.hold(); }, end: () => { top = null; rest(); }, place: (h, n) => set({ height: tidy(h), ...withForce(s, n) }),
            nudge: (dx, dy, large) => set(dx ? { height: tidy(s.height + dx * (large ? 0.5 : 0.1)) } : withForce(s, Math.max(0, design.n + dy * (large ? 50 : 10)))) }} />
      </div>
    </div>
    <p class="hint">{tl('hint')}</p>
    <dl class="readouts">
      <div><dt>{tl('strength')}</dt><dd class:bad={use > 1} data-testid="column-strength">{strength === null ? '–' : force(strength)}</dd><small>{CODE_NAMES[s.code]}</small></div>
      <div><dt>{tl('asked')}</dt><dd data-testid="column-force">{force(design.n)}</dd><small>{combinationName(design.factors)}</small></div>
      <div><dt>{tl('length')}</dt><dd data-testid="column-length">{held ? metres(length) : '–'}</dd><small>{held ? tl('length.share', { v: percent(held.length) }) : ' '}</small></div>
      <div><dt>{tl('slenderness')}</dt><dd class:bad={slender > SLENDER} data-testid="column-slenderness">{shown ? fixed(slender, 0) : '–'}</dd><small>{tk('studio.max', { v: SLENDER })}</small></div>
      <div><dt>{tl('ideal')}</dt><dd data-testid="column-euler">{shown && held ? force(euler(s, shown, length)) : '–'}</dd><small>π²EI ÷ Lₑ²</small></div>
      <div><dt>{tk('studio.weight')}</dt><dd data-testid="column-mass">{shown ? mass(shown.mass * s.height) : '–'}</dd><small>{shown ? shortName(shown) : ' '}</small></div>
    </dl>
  {/snippet}
  {#snippet controls()}<ColumnControls {s} section={shown} sections={tubes ?? []} onset={set} onrest={rest} />{/snippet}
  {#snippet below()}
    <details><summary>{tb('method')}</summary><div><p>{tl('method.text', { code: CODE_NAMES[s.code] })}</p>{#if shown}<p translate="no">E = {fixed(STEEL[s.code][s.form].e / 1000, 0)} GPa · I = {quantity(shown.i * 1e8)} cm⁴ · A = {quantity(shown.a * 1e4)} cm² · r = {quantity(shown.r * 100)} cm</p>{/if}</div></details>
  {/snippet}
</Studio>

<style>
  .views { display: flex; }
  @media (max-width: 59.99rem) { .views { padding-top: 2.9rem; } }
  .views > :global(svg.stage) { width: auto; flex: none; border-right: 1px solid var(--hair); }
  .views > :global(.plot) { border-top: 0; min-width: 0; flex: 1; }
</style>
