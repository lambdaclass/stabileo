<script lang="ts">
  import { fmtAt, unitQ } from '../../../lib/store/display-units.svelte';
  import InfoTip from '../../InfoTip.svelte';
  import { untrack } from 'svelte';
  import { reframeDraft } from '../../../lib/axes/reframe-draft';
  import { axesStore } from '../../../lib/axes/axes.svelte';
  /**
   * One template (`store/underlays.ts`): seen or not, its level, lock and strength, and, open,
   * what it is (file, unit, region, the point it was laid by), its placement, its alignment by two
   * pairs of points, its layers (drawn, captured by the snaps), a new file in its place, and the
   * way to convert part of it. Nothing here moves the structure modelled on it.
   */
  import { t, tp } from '../../../lib/i18n';
  import { alignByPoints, copyUnderlayTo, editUnderlay, removeUnderlay, replaceUnderlayDrawing } from '../../../lib/store/underlays';
  import { modelStore } from '../../../lib/store';
  import { cadImportProblem, coreBBox, suggestUnitFromExtent, typicalEntitySize } from '../../../lib/cad/parse';
  import { readCadFile, cadReadFailureKey } from '../../../lib/cad/read-file';
  import { drawnLayers, flatDocument } from '../../../lib/cad/flatten';
  import { CAD_UNIT_KEY } from '../../../lib/cad/types';
  import type { Underlay } from '../../../lib/model/underlay';
  import type { Level } from '../../../lib/model/grid';
  import UnderlayConvertDialog from './UnderlayConvertDialog.svelte';
  import { userComponent, along, axisName } from '../../../lib/axes/display';
    import { planNamesIn } from '../../../lib/axes/typed-frame';

  let { u, levels }: { u: Underlay; levels: Level[] } = $props();
  let open = $state(false);
  let convertOpen = $state(false);
  let message = $state<string | null>(null);
  let pairs = $state([{ fx: '', fy: '', tx: '', ty: '' }, { fx: '', fy: '', tx: '', ty: '' }]);

  let previousFrame = axesStore.frame;
  $effect.pre(() => {
    const frame = axesStore.frame;
    if (frame === previousFrame) return;
    untrack(() => {
      const reframe = reframeDraft(previousFrame, frame);
      pairs = pairs.map(p => {
        const [tx, ty] = reframe.planText([p.tx, p.ty]);
        return { ...p, tx, ty };
      });
      previousFrame = frame;
    });
  });

  const edit = (patch: Partial<Underlay>) => { if (!editUnderlay(u.id, patch)) message = t('underlay.lockedRefused'); };
  const atLevel = (id: string) => { const lv = levels.find((l) => l.id === id); if (lv) edit({ levelId: lv.id, z: lv.z }); };
  const num = (s: string) => Number(s.trim().replace(',', '.'));
  const s0 = $derived(along(0).sign), s1 = $derived(along(1).sign);
  const turn = $derived(userComponent(2, 1, 'pseudovector'));
  const h0 = $derived(axisName(0).toLowerCase()), h1 = $derived(axisName(1).toLowerCase());
  function align() {
    // The pairs filled in, in drawing metres → model metres.
    const used = pairs.filter((p) => [p.fx, p.fy, p.tx, p.ty].every((v) => v.trim() !== '' && Number.isFinite(num(v))))
      .map((p) => ({ from: { x: num(p.fx), y: num(p.fy) }, to: { x: s0 * num(p.tx), y: s1 * num(p.ty) } }));
    if (!used.length) return;
    const r = alignByPoints(u, used);
    edit({ dx: r.dx, dy: r.dy, rotationDeg: r.rotationDeg });
    message = r.scaleMismatch !== null && Math.abs(r.scaleMismatch) > 0.002
      ? tp('underlay.scaleMismatch', { pct: (r.scaleMismatch * 100).toFixed(1) })
      : t('underlay.aligned');
  }
  let replacing: AbortController | null = null;
  $effect(() => () => replacing?.abort());
  /** The template keeps the unit it was laid in; a new drawing whose size says otherwise is told, not rescaled. */
  async function replace(f: File) {
    replacing?.abort();
    const ac = new AbortController();
    replacing = ac;
    message = tp('cad.read.reading', { name: f.name });
    let r: Awaited<ReturnType<typeof readCadFile>>;
    try { r = await readCadFile(f, { signal: ac.signal }); }
    catch { if (replacing === ac) message = null; return; }
    if (ac.signal.aborted) return;
    if (!r.ok) { message = t(cadReadFailureKey(r.failure)); return; }
    const d = r.doc;
    if (cadImportProblem(d)) { message = t('cad.parseError'); return; }
    const kept = u.unit ?? 'm';
    const drawn = flatDocument(d);
    const other = suggestUnitFromExtent(coreBBox(drawn), kept, typicalEntitySize(drawn));
    const unitNote = other ? ` ${tp('underlay.otherUnit', { kept: t(CAD_UNIT_KEY[kept]), other: t(CAD_UNIT_KEY[other.suggested]) })}` : '';
    const done = replaceUnderlayDrawing(u.id, d, { unit: kept, layers: drawnLayers(d), source: f.name });
    message = done === 'locked' ? t('underlay.lockedRefused') : done === 'empty' ? `${t('underlay.replaceEmpty')}${unitNote}` : `${t('underlay.replaced')}${unitNote}`;
  }
  let useOn = $state<string[]>([]);
  function copyTo() {
    const n = copyUnderlayTo(u.id, levels.filter((l) => useOn.includes(l.id)));
    message = tp('underlay.usedOn', { n });
    useOn = [];
  }
  const toggle = (list: string[] | undefined, name: string) => ((list ?? []).includes(name) ? (list ?? []).filter((x) => x !== name) : [...(list ?? []), name]);
  const len = (m: number) => fmtAt(m, 'length', 2);
</script>

<tr data-testid="underlay-row-{u.name}">
  <td><input type="checkbox" checked={u.visible} onchange={() => edit({ visible: !u.visible })} aria-label={t('underlay.visible')} /></td>
  <td><button class="ul-link" onclick={() => (open = !open)} aria-expanded={open} data-testid="underlay-open-{u.name}">{open ? '▾' : '▸'} {u.name}</button></td>
  <td>
    <select value={u.levelId ?? ''} disabled={u.locked} onchange={(e) => atLevel(e.currentTarget.value)}>
      {#if !u.levelId}<option value="">{axisName(2).toLowerCase()} = {userComponent(2, u.z, 'vector')}</option>{/if}
      {#each levels as l (l.id)}<option value={l.id}>{l.name}</option>{/each}
    </select>
  </td>
  <td><button class="pk-btn" class:on={u.locked} aria-pressed={!!u.locked} title={t(u.locked ? 'underlay.unlock' : 'underlay.lock')} onclick={() => edit({ locked: !u.locked })} data-testid="underlay-lock-{u.name}">{u.locked ? '🔒' : '🔓'}</button></td>
  <td><input class="ul-range" type="range" min="0.1" max="1" step="0.05" value={u.opacity ?? 0.9} oninput={(e) => edit({ opacity: Number(e.currentTarget.value) })} aria-label={t('underlay.opacity')} /></td>
  <td class="ul-act"><button class="pk-btn" title={t('grid.remove')} onclick={() => removeUnderlay(u.id)} data-testid="underlay-remove-{u.name}">×</button></td>
</tr>
{#if open}
  <tr class="ul-detail"><td colspan="6">
    <p class="pk-hint" data-testid="underlay-summary-{u.name}">{tp('underlay.summary', {
      file: u.source ?? u.name, unit: u.unit ?? 'm',
      region: u.region ? `x ${len(u.region.minX)}–${len(u.region.maxX)}, y ${len(u.region.minY)}–${len(u.region.maxY)} ${unitQ('length')}` : t('underlay.wholeDrawing'),
      ref: u.ref ? `(${len(u.ref.x)}; ${len(u.ref.y)}) ${unitQ('length')}` : '(0; 0)', dx: len(s0 * u.dx), dy: len(s1 * u.dy), shown: unitQ('length'), rot: (turn * u.rotationDeg).toFixed(1),
    })}</p>
    {#if u.leftOut}<p class="pk-hint">{tp('underlay.leftOut', { list: Object.entries(u.leftOut).map(([k, n]) => `${k} ${n}`).join(', ') })}</p>{/if}
    <div class="pk-row">
      <label class="ul-inline">d{h0} <input class="ul-num" type="number" step="0.01" value={s0 * u.dx} disabled={u.locked} onchange={(e) => edit({ dx: s0 * (Number(e.currentTarget.value) || 0) })} /></label>
      <label class="ul-inline">d{h1} <input class="ul-num" type="number" step="0.01" value={s1 * u.dy} disabled={u.locked} onchange={(e) => edit({ dy: s1 * (Number(e.currentTarget.value) || 0) })} /></label>
      <label class="ul-inline">° <input class="ul-num" type="number" step="1" value={turn * u.rotationDeg} disabled={u.locked} onchange={(e) => edit({ rotationDeg: turn * (Number(e.currentTarget.value) || 0) })} /></label>
    </div>
    <details class="ul-align">
      <summary>{t('underlay.alignTitle')}<InfoTip text={t('underlay.alignHint')} /></summary>
      {#each pairs as _p, k (k)}
        <div class="pk-row ul-pair">
          <span>{k + 1}.</span>
          <input class="ul-num" placeholder="x" bind:value={pairs[k]!.fx} aria-label={t('underlay.drawingX')} />
          <input class="ul-num" placeholder="y" bind:value={pairs[k]!.fy} aria-label={t('underlay.drawingY')} />
          <span>→</span>
          <input class="ul-num" placeholder={axisName(0)} bind:value={pairs[k]!.tx} aria-label={planNamesIn(t('underlay.modelX'))} />
          <input class="ul-num" placeholder={axisName(1)} bind:value={pairs[k]!.ty} aria-label={planNamesIn(t('underlay.modelY'))} />
        </div>
      {/each}
      <button class="pk-btn" disabled={u.locked} onclick={align} data-testid="underlay-align-{u.name}">{t('underlay.align')}</button>
    </details>
    {#if u.layers?.length}
      <table class="ul-layer-table" data-testid="underlay-layers-{u.name}">
        <thead><tr><th>{t('underlay.layer')}</th><th>{t('underlay.drawn')}</th><th>{t('underlay.snaps')}<InfoTip text={t('underlay.snapRule')} /></th></tr></thead>
        <tbody>
          {#each u.layers as l (l)}
            {@const shown = !(u.hiddenLayers ?? []).includes(l)}
            <tr>
              <td>{l}</td>
              <td><input type="checkbox" checked={shown} onchange={() => edit({ hiddenLayers: toggle(u.hiddenLayers, l) })} /></td>
              <td><input type="checkbox" disabled={!shown} checked={shown && !(u.noSnapLayers ?? []).includes(l)} onchange={() => edit({ noSnapLayers: toggle(u.noSnapLayers, l) })} /></td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
    <div class="pk-row">
      <label class="pk-btn ul-file" class:disabled={u.locked}>
        {t('underlay.replace')}
        <input type="file" accept=".dxf,.dwg" disabled={u.locked} onchange={(e) => { const input = e.currentTarget as HTMLInputElement; const f = input.files?.[0]; if (f) void replace(f); input.value = ''; }} data-testid="underlay-replace-{u.name}" />
      </label>
      <button class="pk-btn" disabled={!u.shapes?.length} onclick={() => (convertOpen = true)} data-testid="underlay-convert-{u.name}">{t('underlay.convert')}…</button>
    </div>
    <div class="pk-row ul-use">
      <span>{t('underlay.useOn')}</span>
      {#each levels.filter((l) => l.id !== u.levelId && !modelStore.underlays.some((x) => x.levelId === l.id)) as l (l.id)}
        <label class="ul-inline"><input type="checkbox" bind:group={useOn} value={l.id} /> {l.name}</label>
      {/each}
      <button class="pk-btn" disabled={useOn.length === 0} onclick={copyTo} data-testid="underlay-use-on-{u.name}">{t('underlay.useOnDo')}</button>
    </div>
    {#if message}<p class="pk-hint" role="status">{message}</p>{/if}
  </td></tr>
  {#if convertOpen}<UnderlayConvertDialog {u} {levels} onclose={() => (convertOpen = false)} />{/if}
{/if}

<style>
  .ul-link { background: none; border: none; color: var(--st-text); font: inherit; cursor: pointer; padding: 0; text-align: left; }
  .ul-detail td { padding: 4px 6px 8px; background: var(--st-surface-2); }
  .ul-inline { display: inline-flex; align-items: center; gap: 4px; font-size: 0.66rem; }
  .ul-num { width: 3.6rem; font-size: 0.66rem; }
  .ul-range { width: 4rem; }
  .ul-act { white-space: nowrap; }
  .ul-align summary { cursor: pointer; font-size: 0.68rem; color: var(--st-text-2); }
  .ul-pair { gap: 4px; align-items: center; font-size: 0.66rem; }
  .ul-layer-table { border-collapse: collapse; font-size: 0.64rem; margin: 4px 0; }
  .ul-layer-table th { text-align: left; font-weight: 500; color: var(--st-text-3); padding: 1px 6px 1px 0; }
  .ul-file { position: relative; display: inline-flex; cursor: pointer; }
  .ul-file input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .ul-file.disabled { opacity: 0.5; }
  .pk-btn.on { border-color: var(--st-accent); }
  .ul-use { flex-wrap: wrap; gap: 4px 8px; align-items: center; font-size: 0.66rem; margin-top: 4px; }
</style>
