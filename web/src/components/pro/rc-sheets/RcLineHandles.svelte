<script lang="ts">
  import { t, tp } from '../../../lib/i18n';
  import { stirrupsLabel } from '../../../lib/rc-sheets/bars';
  import type { LineBar, LineLayout } from '../../../lib/rc-sheets/beam-line';
  import { CUT_STEP, isTargeted, targetOf, type CutHandle, type LineTarget } from '../../../lib/rc-sheets/line-edit';
  import type { Fmt } from '../../../lib/rc-sheets/format';

  export interface LineEditing {
    handles: CutHandle[]; target: LineTarget | null; held: string | null;
    pick(target: LineTarget): void; hold(handle: CutHandle, e: PointerEvent): void; nudge(handle: CutHandle, x: number): void;
  }
  let { line, edit, X, top, bottom, trace, fmt }: {
    line: LineLayout; edit: LineEditing; X: (x: number) => number; top: number; bottom: (span: number) => number;
    trace: (bar: LineBar) => Array<{ x1: number; x2: number; y: number }>; fmt: Fmt;
  } = $props();
  const byMark = $derived(new Map(line.bars.map((b) => [b.mark, b])));
  const place = (h: CutHandle) => { const segs = trace(byMark.get(h.mark)!); return segs.length ? { x: X(h.x), y: (h.side === 0 ? segs[0]! : segs[segs.length - 1]!).y } : null; };
  const onkeyOf = (act: () => void) => (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } };
  function onarrow(e: KeyboardEvent, h: CutHandle) {
    const d = { ArrowLeft: -CUT_STEP, ArrowRight: CUT_STEP }[e.key];
    if (d) { e.preventDefault(); edit.nudge(h, h.x + d); }
  }
</script>

<g data-testid="rc-line-edit">
  {#each line.adopted.stirrups ?? [] as st, k (k)}
    {@const s = line.spans[k]}
    {#if s}
      {@const pick = () => edit.pick({ kind: 'stirrups', span: k })}
      <rect x={X(s.x0)} y={top} width={X(s.x1) - X(s.x0)} height={bottom(k) - top} class="span" class:on={edit.target?.kind === 'stirrups' && edit.target.span === k}
        role="button" tabindex="0" aria-label="{s.name}: {t('rcSheets.col.stirrups')} {stirrupsLabel(st)}" onclick={pick} onkeydown={onkeyOf(pick)} data-testid="rc-pick-stirrups" data-span={k} />
    {/if}
  {/each}
  {#each line.bars as b (b.mark)}
    {@const pick = () => edit.pick(targetOf(b))}
    <g class="pick" class:on={isTargeted(b, edit.target)} role="button" tabindex="0" aria-label="{b.mark}: {b.bars.count} Ø{b.bars.dia}" onclick={pick} onkeydown={onkeyOf(pick)} data-testid="rc-pick-bar" data-mark={b.mark}>
      {#each trace(b) as sg, i (i)}<line x1={sg.x1} y1={sg.y} x2={sg.x2} y2={sg.y} class="halo" /><line x1={sg.x1} y1={sg.y} x2={sg.x2} y2={sg.y} class="hit" />{/each}
    </g>
  {/each}
  {#each edit.handles as h (h.id)}
    {@const p = place(h)}
    {#if p}
      <g class="handle" class:held={edit.held === h.id} role="slider" tabindex="0" aria-label={tp('rcSheets.edit.end', { mark: h.mark })} aria-valuemin={h.lo} aria-valuemax={h.hi} aria-valuenow={h.x} aria-valuetext="{fmt(h.x)} m"
        onpointerdown={(e) => edit.hold(h, e)} onkeydown={(e) => onarrow(e, h)} data-testid="rc-cut-handle" data-id={h.id}>
        <circle cx={p.x} cy={p.y} r="15" class="reach" />
        <circle cx={p.x} cy={p.y} r="4.5" class="dot" />
      </g>
    {/if}
  {/each}
</g>

<style>
  .span { fill: transparent; stroke: none; cursor: pointer; }
  .span:hover, .span:focus-visible { fill: color-mix(in srgb, var(--st-accent) 7%, transparent); outline: none; }
  .span.on { fill: color-mix(in srgb, var(--st-accent) 13%, transparent); }
  .pick { cursor: pointer; outline: none; }
  .hit { stroke: transparent; stroke-width: 12; }
  .halo { stroke: transparent; stroke-width: 8; stroke-linecap: round; }
  .pick:hover .halo, .pick:focus-visible .halo { stroke: color-mix(in srgb, var(--st-accent) 24%, transparent); }
  .pick.on .halo { stroke: color-mix(in srgb, var(--st-accent) 40%, transparent); }
  .handle { cursor: ew-resize; touch-action: none; outline: none; }
  .reach { fill: transparent; }
  .dot { fill: var(--st-surface); stroke: var(--st-accent); stroke-width: 1.8; }
  .handle:hover .dot, .handle:focus-visible .dot, .handle.held .dot { fill: var(--st-accent); }
  .handle:focus-visible .reach { fill: color-mix(in srgb, var(--st-accent) 18%, transparent); }
</style>
