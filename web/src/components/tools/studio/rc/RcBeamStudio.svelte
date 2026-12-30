<script lang="ts">
  import { beamSection } from '../../../../lib/rc-sheets/drawing';
  import { tBatch } from '../../batch-i18n';
  import { Background } from '../kit/background.svelte';
  import { editorLink } from '../kit/editor.svelte';
  import { engineState } from '../kit/engine.svelte';
  import Studio from '../kit/Studio.svelte';
  import { fixed, mass, moment, percent, quantity } from '../kit/units';
  import { UrlState } from '../kit/url-state.svelte';
  import { tc } from '../kit/i18n';
  import { beamBill, designSection, designSpan, sectionBill, type ChosenBars } from './beam-design';
  import BeamControls from './BeamControls.svelte';
  import BeamElevation from './BeamElevation.svelte';
  import Checks from './Checks.svelte';
  import { RC, readerRcCode } from './codes';
  import { costOf } from './cost';
  import CostCurve from './CostCurve.svelte';
  import { beamForEditor } from './editor';
  import { unitResponses } from './forces';
  import { sayBars } from './labels';
  import RcVerdict from './RcVerdict.svelte';
  import { CodeRules } from './rules.svelte';
  import SectionDraw from './SectionDraw.svelte';
  import { BEAM_LIMITS, BEAM_SCHEMA, beamDefaults, materialsOf, settleBeam, type RcBeamState } from './state';
  import { depthsBetween, levelOf, price, scoreOf, sweepDepths, type Depth } from './sweep';

  let { id }: { id: string } = $props();
  const url = new UrlState<RcBeamState>(BEAM_SCHEMA, beamDefaults(readerRcCode()), { settle: settleBeam, always: ['code'] });
  const s = $derived(url.now);
  const m = $derived(materialsOf(s, 0));

  const code = new CodeRules();
  $effect(() => code.ask(s.code));
  const rules = $derived(engineState.solver ? code.of(s.code) : null);
  const spans = $derived(s.from === 'span'), length = $derived(s.span), ends = $derived(s.ends), at = $derived(s.at);
  const responses = $derived(engineState.solver && spans ? unitResponses(engineState.solver, length, ends, at) : null);

  const chosen = $derived<ChosenBars>({ bottom: s.bottom ?? undefined, top: s.top ?? undefined, stirrups: s.stirrups ?? undefined });
  const own = $derived(!!(s.bottom || s.top || s.stirrups));
  const signed = $derived(s.up ? -s.moment : s.moment);
  const d = $derived(!rules ? null : responses ? designSpan(rules, s.code, responses, s.b, s.h, s, m, chosen) : spans ? null : designSection(rules, s.code, s.b, s.h, signed, s.shear, m, chosen));
  const bill = $derived(!d ? null : responses ? beamBill(d, responses, m.cover) : sectionBill(d, m.cover));
  const cost = $derived(bill ? costOf(bill, s.parity) : null);

  const finder = new Background<{ key: string; depths: Depth[] }>();
  const task = $derived.by(() => { const { h: _, bottom: _b, top: _t, stirrups: _s, parity: _p, ...rest } = s; return JSON.stringify(rest); });
  $effect(() => {
    const now = rules, r = responses, key = task, state = s, mat = m;
    if (!now || (spans && !r)) return;
    const reach = state.from === 'section' ? [BEAM_LIMITS.h[0], BEAM_LIMITS.h[1]] : state.ends === 'cantilever' ? [state.span / 14, state.span / 2.5] : [state.span / 28, state.span / 4];
    const depths = depthsBetween(Math.max(0.2, reach[0]), Math.min(BEAM_LIMITS.h[1], Math.max(reach[1], 0.4)));
    finder.run(key, function* () {
      return { key, depths: yield* sweepDepths(depths, (h) => {
        const x = r ? designSpan(now, state.code, r, state.b, h, state, mat) : designSection(now, state.code, state.b, h, state.up ? -state.moment : state.moment, state.shear, mat);
        return { ok: x.ok, bill: r ? beamBill(x, r, mat.cover) : sectionBill(x, mat.cover) };
      }) };
    });
  });
  $effect(() => () => finder.cancel());
  const current = $derived(finder.value?.key === task);
  const sweep = $derived(finder.value ? price(finder.value.depths, s.parity) : null);
  const score = $derived(d && cost !== null && current ? scoreOf(cost, sweep!.best) : null);
  const level = $derived(d ? levelOf(d.ok, score) : null);
  const tone = $derived(!level ? 'wait' : level === 'good' ? 'good' : level === 'fails' ? 'bad' : 'fair');

  const drawing = $derived(d ? beamSection(d.b, d.h, m.cover, d.bars.top, d.bars.bottom, d.bars.stirrups, undefined, d.sides ?? undefined) : null);
  const stirrups = $derived(d ? tc('every', { dia: fixed(d.bars.stirrups.dia, 1), s: fixed(d.bars.stirrups.spacing * 100, 1) }) : '–');
  const at0 = $derived(m.cover + 0.02);
  const hogs = $derived(!!d && d.capacity.hogging < Infinity && !(d.capacity.sagging < Infinity));
  const bending = $derived(d?.row.flexure.filter((f) => f.mu > 1e-6).reduce<{ mu: number; phiMn: number } | null>((a, f) => (!a || f.mu / f.phiMn > a.mu / a.phiMn ? f : a), null) ?? null);
  const use = (topic: string) => { const c = d?.checks.find((x) => x.topic === topic); return c ? { ...c, text: c.ratio < 10 ? percent(c.ratio) : '> 999 %' } : null; };
  const shear = $derived(use('shear')), sag = $derived(use('sag'));
  const link = $derived.by(() => { if (s.from !== 'span') return null; const { model, options } = beamForEditor(s, m); return editorLink(model, tBatch(`tools.${id}`), options); });

  let width = $state(800);
  const wide = $derived(width >= 620);
  const sectionWidth = $derived(!spans ? width : wide ? Math.min(270, width * 0.36) : width);
  const height = $derived(wide ? 350 : 300);
  const set = (patch: Partial<RcBeamState>) => url.set(patch);
  const rest = () => url.commit();
  const usual = { bottom: null, top: null, stirrups: null };
  const take = (h: number) => { set({ h, ...usual }); rest(); };
</script>

{#snippet elevation()}<BeamElevation {s} {d} r={responses} width={wide ? width - sectionWidth : width} {height} onset={set} onhold={() => url.hold()} onrest={rest} />{/snippet}

<Studio {id} state={url} pending={!d || !current} editor={link}>
  {#snippet verdict()}
    <RcVerdict {level} {score} worst={d?.worst ?? null} best={current ? sweep?.best ?? null : null} {cost} h={s.h} usual={d?.usual ?? false} chosen={own} member="beam" onbest={() => sweep?.best && take(sweep.best.h)} onusual={() => { set(usual); rest(); }} />
  {/snippet}
  {#snippet stage()}
    <div class="canvas" bind:clientWidth={width}>
      <span class="pulse tone-{tone}" aria-hidden="true">{d ? sayBars(hogs ? d.bars.top : d.bars.bottom) : ''} · {stirrups}</span>
      <div class="views" class:wide>
        <SectionDraw b={s.b} h={s.h} {drawing} width={sectionWidth} height={wide || !spans ? height : 220} limits={BEAM_LIMITS} squeezed={!d ? null : hogs ? 'bottom' : 'top'}
          notes={d ? [{ at: s.h - at0, text: sayBars(d.bars.top) }, { at: at0, text: sayBars(d.bars.bottom) }] : []} onset={set} onhold={() => url.hold()} onrest={rest} />
        {#if spans && wide}{@render elevation()}{/if}
      </div>
    </div>
    {#if spans && !wide}<div>{@render elevation()}</div>{/if}
    <p class="hint">{tc(spans ? 'hint.beam' : 'hint.section')}</p>
    <dl class="readouts cage">
      <div><dt>{tc('below')}</dt><dd data-testid="rc-bottom">{d ? sayBars(d.bars.bottom) : '–'}</dd></div>
      <div><dt>{tc('above')}</dt><dd data-testid="rc-top">{d ? sayBars(d.bars.top) : '–'}</dd></div>
      <div><dt>{tc('stirrups')}</dt><dd data-testid="rc-stirrups">{stirrups}</dd></div>
    </dl>
    <dl class="readouts">
      <div><dt>{tc('topic.bending')}</dt><dd class:bad={bending && bending.mu > bending.phiMn} data-testid="rc-bending">{bending ? moment(bending.mu) : '–'}</dd><small>{bending ? tc('holds', { v: moment(bending.phiMn) }) : ' '}</small></div>
      <div><dt>{tc('topic.shear')}</dt><dd class:bad={shear && !shear.ok} data-testid="rc-shear">{shear?.text ?? '–'}</dd><small>{tc('ofCapacity')}</small></div>
      <div><dt>{tc('topic.sag')}</dt><dd class:bad={sag && !sag.ok} data-testid="rc-sag">{sag ? (sag.ratio > 0 ? sag.text : sag.ok ? '✓' : '✕') : '–'}</dd><small>{sag ? tc('ofLimit') : tc('needsSpan')}</small></div>
      <div><dt>{tc('steelAmount')}</dt><dd data-testid="rc-steel">{bill ? `${mass(bill.steel)}${spans ? '' : '/m'}` : '–'}</dd><small>{bill ? `${quantity(bill.steel / bill.concrete)} kg/m³` : ' '}</small></div>
      <div><dt>{tc('concrete')}</dt><dd data-testid="rc-concrete">{bill ? `${fixed(bill.concrete, 2)} m³${spans ? '' : '/m'}` : '–'}</dd><small>{RC[s.code].name}</small></div>
    </dl>
    {#if d}<Checks checks={d.checks} />{/if}
    {#if d?.sides}<p class="hint" data-testid="rc-side-bars">{tc('sideBars', { bars: sayBars([{ count: d.sides.perSide, dia: d.sides.dia }]) })}</p>{/if}
    <CostCurve {sweep} h={s.h} {cost} ok={d?.ok ?? false} {width} onpick={(h) => { if (current) take(h); }} />
  {/snippet}
  {#snippet controls()}<BeamControls {s} {m} {d} onset={set} onrest={rest} />{/snippet}
  {#snippet below()}
    <details><summary>{tc('method')}</summary><div><p>{tc(spans ? 'method.beam' : 'method.section', { code: RC[s.code].name, factors: RC[s.code].factors.map(([dead, live]) => `${fixed(dead, 2)} D${live ? ` + ${fixed(live, 2)} L` : ''}`).join(' · ') })}</p></div></details>
  {/snippet}
</Studio>

<style>
  .views { display: grid; }
  .views.wide { display: flex; }
  .views.wide > :global(svg.stage) { width: auto; flex: none; }
  .cage :global(dd) { font-size: 1.25rem; }
</style>
