<script lang="ts">
  import { columnSection } from '../../../../lib/rc-sheets/drawing';
  import { tBatch } from '../../batch-i18n';
  import { Background } from '../kit/background.svelte';
  import { editorLink } from '../kit/editor.svelte';
  import { engineState } from '../kit/engine.svelte';
  import Studio from '../kit/Studio.svelte';
  import { fixed, force, mass, moment, percent, quantity } from '../kit/units';
  import { UrlState } from '../kit/url-state.svelte';
  import { tc } from '../kit/i18n';
  import Checks from './Checks.svelte';
  import { RC, readerRcCode } from './codes';
  import { columnBill, designColumn } from './column-design';
  import ColumnControls from './ColumnControls.svelte';
  import { costOf } from './cost';
  import CostCurve from './CostCurve.svelte';
  import { columnForEditor } from './editor';
  import Interaction from './Interaction.svelte';
  import { sayColumn } from './labels';
  import RcVerdict from './RcVerdict.svelte';
  import { CodeRules } from './rules.svelte';
  import SectionDraw from './SectionDraw.svelte';
  import { COLUMN_LIMITS, COLUMN_SCHEMA, columnDefaults, materialsOf, settleColumn, type RcColumnState } from './state';
  import { depthsBetween, levelOf, price, scoreOf, sweepDepths, type Depth } from './sweep';

  let { id }: { id: string } = $props();
  const url = new UrlState<RcColumnState>(COLUMN_SCHEMA, columnDefaults(readerRcCode()), { settle: settleColumn, always: ['code'] });
  const s = $derived(url.now);
  const m = $derived(materialsOf(s, 1));

  const code = new CodeRules();
  $effect(() => code.ask(s.code));
  const rules = $derived(engineState.solver ? code.of(s.code) : null);
  const d = $derived(rules ? designColumn(rules, s.code, s.b, s.h, s, m, s.bars ?? undefined) : null);
  const bill = $derived(d ? columnBill(d, s.height, m.cover) : null);
  const cost = $derived(bill ? costOf(bill, s.parity) : null);

  const finder = new Background<{ key: string; depths: Depth[] }>();
  const task = $derived.by(() => { const { h: _, bars: _b, parity: _p, ...rest } = s; return JSON.stringify(rest); });
  $effect(() => {
    const now = rules, key = task, state = s, mat = m;
    if (!now) return;
    finder.run(key, function* () {
      return { key, depths: yield* sweepDepths(depthsBetween(COLUMN_LIMITS.h[0], COLUMN_LIMITS.h[1]), (h) => {
        const x = designColumn(now, state.code, state.b, h, state, mat);
        return { ok: x.ok, bill: columnBill(x, state.height, mat.cover) };
      }) };
    });
  });
  $effect(() => () => finder.cancel());
  const current = $derived(finder.value?.key === task);
  const sweep = $derived(finder.value ? price(finder.value.depths, s.parity) : null);
  const score = $derived(d && cost !== null && current ? scoreOf(cost, sweep!.best) : null);
  const level = $derived(d ? levelOf(d.ok, score) : null);
  const tone = $derived(!level ? 'wait' : level === 'good' ? 'good' : level === 'fails' ? 'bad' : 'fair');

  const drawing = $derived(d ? columnSection(d.b, d.h, m.cover, d.bars) : null);
  const ties = $derived(d ? tc('every', { dia: fixed(d.bars.tieDia, 1), s: fixed(d.bars.tieSpacing * 100, 1) }) : '–');
  const use = $derived(d ? (d.ratio < 10 ? percent(d.ratio) : '> 999 %') : '–');
  const link = $derived.by(() => { const { model, options } = columnForEditor(s, m); return editorLink(model, tBatch(`tools.${id}`), options); });

  let width = $state(800);
  const wide = $derived(width >= 620);
  const sectionWidth = $derived(wide ? Math.min(270, width * 0.36) : width);
  const height = $derived(wide ? 380 : 300);
  const set = (patch: Partial<RcColumnState>) => url.set(patch);
  const rest = () => url.commit();
  const take = (h: number) => { set({ h, bars: null }); rest(); };
</script>

{#snippet section()}<SectionDraw b={s.b} h={s.h} {drawing} width={sectionWidth} height={wide ? height : 230} limits={COLUMN_LIMITS} onset={set} onhold={() => url.hold()} onrest={rest} />{/snippet}

<Studio {id} state={url} pending={!d || !current} editor={link}>
  {#snippet verdict()}
    <RcVerdict {level} {score} worst={d?.worst ?? null} best={current ? sweep?.best ?? null : null} {cost} h={s.h} usual={d?.usual ?? false} chosen={!!s.bars} member="column"
      crushed={d && s.n > d.crush ? force(d.crush) : null} onbest={() => sweep?.best && take(sweep.best.h)} onusual={() => { set({ bars: null }); rest(); }} />
  {/snippet}
  {#snippet stage()}
    <div class="canvas" bind:clientWidth={width}>
      <span class="pulse tone-{tone}" aria-hidden="true">{d ? sayColumn(d.bars) : ''} · {use}</span>
      <div class="views" class:wide>
        <Interaction {s} {d} width={wide ? width - sectionWidth : width} {height} onset={set} onhold={() => url.hold()} onrest={rest} />
        {#if wide}{@render section()}{/if}
      </div>
    </div>
    {#if !wide}<div>{@render section()}</div>{/if}
    <p class="hint">{tc('hint.column')}</p>
    <dl class="readouts cage">
      <div><dt>{tc('bars')}</dt><dd data-testid="rc-column-bars">{d ? sayColumn(d.bars) : '–'}</dd></div>
      <div><dt>{tc('stirrups')}</dt><dd data-testid="rc-ties">{ties}</dd></div>
    </dl>
    <dl class="readouts">
      <div><dt>{tc('inUse')}</dt><dd class:bad={d && d.ratio > 1} data-testid="rc-use">{use}</dd><small>{tc('ofCapacity')}</small></div>
      <div><dt>{tc('moment')}</dt><dd data-testid="rc-needed">{d?.needed != null ? moment(d.needed) : moment(s.m)}</dd><small>{d?.capacity != null ? tc('holds', { v: moment(d.capacity) }) : ' '}</small></div>
      <div><dt>{tc('steelAmount')}</dt><dd data-testid="rc-steel">{bill ? mass(bill.steel) : '–'}</dd><small>{bill ? `${quantity(bill.steel / bill.concrete)} kg/m³` : ' '}</small></div>
      <div><dt>{tc('share')}</dt><dd data-testid="rc-share">{d ? `${fixed(d.area / (d.b * d.h * 100), 1)} %` : '–'}</dd><small>{d ? `${fixed(d.area, 1)} cm²` : ' '}</small></div>
      <div><dt>{tc('concrete')}</dt><dd data-testid="rc-concrete">{bill ? `${fixed(bill.concrete, 2)} m³` : '–'}</dd><small>{RC[s.code].name}</small></div>
    </dl>
    {#if d}<Checks checks={d.checks} />{/if}
    <CostCurve {sweep} h={s.h} {cost} ok={d?.ok ?? false} {width} onpick={(h) => { if (current) take(h); }} />
  {/snippet}
  {#snippet controls()}<ColumnControls {s} {m} {d} onset={set} onrest={rest} />{/snippet}
  {#snippet below()}
    <details><summary>{tc('method')}</summary><div><p>{tc('method.column', { code: RC[s.code].name })}</p></div></details>
  {/snippet}
</Studio>

<style>
  .views { display: grid; }
  .views.wide { display: flex; }
  .views.wide > :global(svg.stage) { width: auto; flex: none; }
  .cage :global(dd) { font-size: 1.25rem; }
</style>
