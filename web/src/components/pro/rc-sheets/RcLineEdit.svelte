<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import type { LineAdopted, LineLayout } from '../../../lib/rc-sheets/beam-line';
  import { cutHandles, snapCut, withCut, type CutHandle, type LineTarget } from '../../../lib/rc-sheets/line-edit';
  import type { ChartKind } from '../../../lib/rc-sheets/line-charts';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import { i18n } from '../../../lib/i18n';
  import { linePreviewOf, setAdopted } from '../../../lib/store/rc-sheets.svelte';
  import RcLineBarCard from './RcLineBarCard.svelte';
  import RcLineSvg from './RcLineSvg.svelte';
  import type { LineEditing } from './RcLineHandles.svelte';

  let { line, ...drawing }: { line: LineLayout; marks: boolean; highlight: string[]; envelope: boolean; chart: ChartKind; onBeam: boolean; cuts: Array<{ x: number; label: string }> } = $props();
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  let target = $state.raw<LineTarget | null>(null);
  let held = $state.raw<CutHandle | null>(null);
  let trial = $state.raw<{ of: LineLayout; bars: LineAdopted; line: LineLayout } | null>(null);
  /** What was adopted here and the sheets have not built yet. */
  let sent: { of: LineLayout; bars: LineAdopted } | null = null;
  const lineKey = untrack(() => line.key);
  $effect.pre(() => { void line; untrack(() => { trial = null; sent = null; }); });
  const shown = $derived(trial && trial.of === line ? trial.line : line);
  const handles = $derived(cutHandles(shown));
  let frame = 0, asked = 0;
  let release: (() => void) | null = null;

  const latest = () => (sent?.of === line ? sent.bars : line.adopted);
  const cutAt = (h: CutHandle, x: number) => withCut({ adopted: latest(), spans: line.spans }, h, x);
  function show(bars: LineAdopted) { const lay = linePreviewOf(lineKey); if (lay) trial = { of: line, bars, line: lay(bars) }; }
  function commit(bars: LineAdopted) {
    if (pending) { clearTimeout(pending.timer); pending = null; }
    if (JSON.stringify(bars) === JSON.stringify(latest())) return;
    sent = { of: line, bars };
    show(bars);
    setAdopted(lineKey, bars);
  }
  const tryAt = (h: CutHandle, x: number) => show(cutAt(h, x));
  const targetFor = (h: CutHandle): LineTarget => ({ kind: h.kind, at: [h.at] });
  function hold(h: CutHandle, e: PointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const svg = (e.currentTarget as SVGGraphicsElement).ownerSVGElement, matrix = svg?.getScreenCTM();
    if (!matrix) return;
    release?.(); flush();
    target = targetFor(h); held = h; asked = h.x;
    const grab = e.clientX, id = e.pointerId, perMetre = matrix.a * scale;
    const move = (m: PointerEvent) => {
      if (m.pointerId !== id) return;
      const x = snapCut(line, h, h.x + (m.clientX - grab) / perMetre);
      if (Math.abs(x - asked) < 1e-9) return;
      asked = x;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => tryAt(h, asked));
    };
    const end = (keep: boolean) => {
      release?.();
      if (keep && Math.abs(asked - h.x) > 1e-9) commit(cutAt(h, asked)); else if (sent?.of === line) show(sent.bars); else trial = null;
    };
    const up = (u: PointerEvent) => { if (u.pointerId === id) end(true); };
    const cancel = (u: PointerEvent) => { if (u.pointerId === id) end(false); };
    const key = (k: KeyboardEvent) => { if (k.key === 'Escape') { k.stopPropagation(); end(false); } };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel); window.addEventListener('keydown', key, true);
    release = () => {
      cancelAnimationFrame(frame); held = null; release = null;
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel); window.removeEventListener('keydown', key, true);
    };
  }
  let pending: { id: string; run: () => void; timer: ReturnType<typeof setTimeout> } | null = null;
  function flush() { const p = pending; pending = null; if (p) { clearTimeout(p.timer); p.run(); } }
  /** Arrow keys show each step at once and adopt it when they rest: adopting builds every sheet again. */
  function nudge(h: CutHandle, to: number) {
    if (pending && pending.id !== h.id) flush();
    if (pending) clearTimeout(pending.timer);
    target = targetFor(h);
    const x = snapCut(line, h, to), bars = cutAt(h, x);
    show(bars);
    pending = { id: h.id, run: () => commit(bars), timer: setTimeout(flush, 400) };
  }
  onDestroy(() => { release?.(); flush(); });
  function moveTo(h: CutHandle, x: number) { flush(); target = target ?? targetFor(h); commit(cutAt(h, snapCut(line, h, x))); }
  let scale = $state(1);
  const edit = $derived<LineEditing>({ handles, target, held: held?.id ?? null, pick: (p) => (target = p), hold, nudge });
</script>

<div class="wrap">
  <RcLineSvg line={shown} {...drawing} {edit} bind:scale />
  {#if target}
    <div class="at"><RcLineBarCard line={shown} {target} {fmt} live={!!held} onchange={commit} onmove={moveTo} onclose={() => (target = null)} /></div>
  {/if}
</div>

<style>
  .wrap { position: relative; }
  .at { position: sticky; bottom: 8px; display: flex; justify-content: center; margin: -4px 0 8px; pointer-events: none; }
  .at > :global(*) { pointer-events: auto; }
</style>
