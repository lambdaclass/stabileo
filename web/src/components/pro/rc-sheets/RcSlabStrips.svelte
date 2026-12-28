<script lang="ts">
  import { t, i18n } from '../../../lib/i18n';
  import InfoTip from '../../InfoTip.svelte';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import type { SlabFace, SlabRow } from '../../../lib/rc-sheets/slab-row';
  import { governingFace, slabStrips, stripFaces, stripProfile } from '../../../lib/rc-sheets/slab-strips';
  import { editorDiameters, spacingInput } from '../../../lib/rc-sheets/view-helpers';
  import { designData } from '../../../lib/store/design-data';
  import { modelStore } from '../../../lib/store';
  import { setAdopted } from '../../../lib/store/rc-sheets.svelte';

  let { row }: { row: SlabRow } = $props();
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  const dd = $derived.by(() => { void modelStore.designData; return designData(); });
  let asked = $state<SlabFace | null>(null);
  let picked = $state<number | null>(null);
  const faces = $derived(stripFaces(row));
  const face = $derived(asked && faces.includes(asked) ? asked : governingFace(row));
  const strips = $derived(slabStrips(row, face));
  const worst = $derived(strips.reduce((w, s, i) => (s.ratio > (strips[w]?.ratio ?? -1) ? i : w), 0));
  const at = $derived(picked !== null && picked < strips.length ? picked : worst);
  const strip = $derived(strips[at]);
  const alongX = $derived(face.endsWith('X'));
  const mesh = $derived(row.adopted[face]);
  const phiMn = $derived(row.faces[face].phiMn);
  const shear = $derived(row.verifications.find((v) => v.label === `rcSheets.v.slabShear${alongX ? 'X' : 'Y'}`));
  const ratioText = (v: number) => (Number.isFinite(v) ? fmt(v) : '∞');

  const W = 300, H = 230, PAD = 8;
  const k = $derived(Math.min((W - 2 * PAD) / Math.max(row.lx, 0.1), (H - 2 * PAD) / Math.max(row.ly, 0.1)));
  const px = (x: number) => PAD + x * k;
  const py = (y: number) => PAD + (row.ly - y) * k;
  const boxes = $derived(strips.map((s) => (alongX
    ? { x: px(0), y: py(s.to), w: row.lx * k, h: (s.to - s.from) * k }
    : { x: px(s.from), y: py(row.ly), w: (s.to - s.from) * k, h: row.ly * k })));
  const holes = $derived((row.demand.bounds ? row.demand.openings ?? [] : []).map((o) => o.map((q) => `${px(q.x - row.demand.bounds!.x0).toFixed(1)},${py(q.y - row.demand.bounds!.y0).toFixed(1)}`).join(' ')));

  const CW = 420, CH = 170, L = 44, R = 10, T = 16, B = 26;
  const profile = $derived(strip ? stripProfile(row, face, strip) : []);
  const length = $derived(alongX ? row.lx : row.ly);
  const top = $derived(Math.max(phiMn, ...profile.map((s) => s.mu), 1e-6) * 1.12);
  const cx = (x: number) => L + (x / Math.max(length, 1e-6)) * (CW - L - R);
  const cy = (m: number) => CH - B - (m / top) * (CH - T - B);
  const area = $derived(profile.length ? `M${cx(profile[0]!.from).toFixed(1)},${cy(0)}${profile.map((s) => `V${cy(s.mu).toFixed(1)}H${cx(s.to).toFixed(1)}`).join('')}V${cy(0)}Z` : '');

  function setMesh(patch: { dia?: number; spacing?: number }) {
    const next = JSON.parse(JSON.stringify(row.adopted)) as SlabRow['adopted'];
    next[face] = { ...next[face], ...patch };
    if (next[face].dia > 0 && !(next[face].spacing > 0)) next[face].spacing = 0.2;
    setAdopted(row.key, next);
  }
  function setSpacing(e: Event) { const el = e.currentTarget as HTMLInputElement, v = spacingInput(el.value, 5, 40); el.value = String(Math.round(v * 1000) / 10); setMesh({ spacing: v }); }
  const onkey = (e: KeyboardEvent, i: number) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); picked = i; } };
  const name = (s: { from: number; to: number }) => `${alongX ? 'y' : 'x'} = ${fmt(s.from)}–${fmt(s.to)} m`;
</script>

{#if strips.length}
  <section class="rst" data-testid="rc-slab-strips" data-face={face}>
    <h6>{t('rcSheets.strips.title')}<InfoTip text={t('rcSheets.strips.hint')} /></h6>
    <div class="faces" role="group" aria-label={t('rcSheets.strips.title')}>
      {#each faces as f (f)}<button type="button" class:on={f === face} aria-pressed={f === face} onclick={() => { asked = f; picked = null; }} data-testid="rc-strip-face" data-face={f}>{t(`rcSheets.face.${f}`)}</button>{/each}
    </div>
    <div class="row">
      <svg viewBox="0 0 {2 * PAD + row.lx * k} {2 * PAD + row.ly * k}" style="width: {2 * PAD + row.lx * k}px" role="group" aria-label={row.name}>
        {#each strips as s, i (i)}
          {@const b = boxes[i]!}
          <g class="strip" class:on={i === at} class:bad={s.ratio > 1 + 1e-6} role="button" tabindex="0" aria-pressed={i === at} aria-label="{name(s)}: Mu/φMn = {ratioText(s.ratio)}" onclick={() => (picked = i)} onkeydown={(e) => onkey(e, i)} data-testid="rc-strip" data-ratio={s.ratio}>
            <rect x={b.x} y={b.y} width={b.w} height={b.h} style="fill-opacity: {(0.06 + 0.5 * Math.min(1, s.ratio)).toFixed(3)}" />
            {#if Math.min(b.w, b.h) >= 11}<text x={b.x + b.w / 2} y={b.y + b.h / 2 + 3.5} transform={!alongX && b.w < 30 ? `rotate(-90 ${b.x + b.w / 2} ${b.y + b.h / 2})` : undefined}>{ratioText(s.ratio)}</text>{/if}
          </g>
        {/each}
        {#each holes as pts, i (i)}<polygon points={pts} class="hole" />{/each}
        {#if boxes[at]}<rect x={boxes[at].x} y={boxes[at].y} width={boxes[at].w} height={boxes[at].h} class="sel" />{/if}
      </svg>
      {#if strip}
        <div class="side">
          <svg viewBox="0 0 {CW} {CH}" class="chart" role="img" aria-label="Mu, φMn · {name(strip)}" data-testid="rc-strip-chart">
            <path d={area} class="mu" />
            {#if phiMn > 0}<line x1={cx(0)} x2={cx(length)} y1={cy(phiMn)} y2={cy(phiMn)} class="cap" /><text x={CW - R} y={cy(phiMn) - 4} class="end">φMn {fmt(phiMn, 1)}</text>{/if}
            <line x1={cx(0)} x2={cx(length)} y1={cy(0)} y2={cy(0)} class="base" />
            {#if strip.mu > 1e-6}<circle cx={cx(strip.at)} cy={cy(strip.mu)} r="3.2" class="peak" class:bad={strip.ratio > 1 + 1e-6} /><text x={L - 5} y={cy(strip.mu) + 3.5} class="end">{fmt(strip.mu, 1)}</text>{/if}
            <text x={cx(0)} y={CH - 10}>0</text><text x={CW - R} y={CH - 10} class="end">{fmt(length)} m</text>
          </svg>
          <p class="read" class:bad={strip.ratio > 1 + 1e-6} data-testid="rc-strip-reading"><strong>{name(strip)}</strong> <span>Mu/φMn = {fmt(strip.mu)} / {fmt(phiMn)} kN·m/m = <b>{ratioText(strip.ratio)}</b></span>
            {#if shear}<span class="v" class:bad={!shear.ok}>Vu/φVn = {shear.demand} / {shear.capacity}{#if shear.ratio !== undefined}&nbsp;= <b>{ratioText(shear.ratio)}</b>{/if}</span>{/if}</p>
          <div class="edit">
            <label>{t('rcSheets.ed.dia')}<select value={mesh.dia} onchange={(e) => setMesh({ dia: Number(e.currentTarget.value) })} data-testid="rc-strip-dia"><option value={0}>—</option>{#each editorDiameters(dd, 'slab', [mesh.dia]) as d (d)}<option value={d}>Ø{d}</option>{/each}</select></label>
            <label>{t('rcSheets.ed.spacing')} (cm)<input type="number" min="5" max="40" step="2.5" disabled={!mesh.dia} value={mesh.spacing ? Math.round(mesh.spacing * 1000) / 10 : ''} onchange={setSpacing} data-testid="rc-strip-spacing" /></label>
          </div>
        </div>
      {/if}
    </div>
  </section>
{/if}

<style>
  .rst { padding: 6px 8px; margin: 6px 0 8px; border: 1px solid var(--st-hair); border-radius: 6px; background: var(--st-surface-2); width: fit-content; max-width: 100%; box-sizing: border-box; }
  h6 { margin: 0 0 4px; font-size: 0.74rem; font-weight: 600; color: var(--st-text-2); display: flex; align-items: center; gap: 4px; }
  .faces { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 6px; }
  .faces button { font-size: 0.74rem; border: 1px solid var(--st-hair); background: var(--st-surface); color: var(--st-text-2); border-radius: 4px; padding: 3px 8px; cursor: pointer; }
  .faces button.on { border-color: var(--st-accent); color: var(--st-text); font-weight: 600; }
  .row { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: flex-start; }
  svg { max-width: 100%; height: auto; }
  .strip { cursor: pointer; outline: none; }
  .strip rect { fill: var(--st-accent); stroke: var(--st-surface-2); stroke-width: 1.5; }
  .strip.bad rect { fill: var(--st-danger); }
  .strip:hover rect, .strip:focus-visible rect { stroke: var(--st-text-2); }
  .sel { fill: none; stroke: var(--st-text); stroke-width: 1.6; pointer-events: none; }
  .hole { fill: var(--st-surface-2); stroke: var(--st-text-3); stroke-width: 1; pointer-events: none; }
  text { font-size: 10.5px; fill: var(--st-text); font-family: var(--st-mono); text-anchor: middle; pointer-events: none; }
  .chart text { fill: var(--st-text-2); }
  .chart .end { text-anchor: end; }
  .side { flex: 1 1 300px; min-width: 0; max-width: 460px; }
  .chart { width: 100%; }
  .mu { fill: color-mix(in srgb, var(--st-accent) 26%, transparent); stroke: var(--st-accent); stroke-width: 1.4; }
  .cap { stroke: var(--st-text-2); stroke-width: 1.4; stroke-dasharray: 5 3; }
  .base { stroke: var(--st-text-3); stroke-width: 0.8; }
  .peak { fill: var(--st-accent); stroke: var(--st-surface-2); stroke-width: 1.5; }
  .peak.bad { fill: var(--st-danger); }
  .read { display: flex; flex-wrap: wrap; gap: 2px 12px; margin: 4px 0; font-size: 0.74rem; color: var(--st-text-2); font-variant-numeric: tabular-nums; }
  .read b, .read strong { color: var(--st-text); }
  .read.bad span:not(.v) b, .v.bad b { color: var(--st-danger); }
  .edit { display: flex; flex-wrap: wrap; gap: 6px 10px; }
  label { display: grid; gap: 2px; font-size: 0.74rem; color: var(--st-text-2); }
  input, select { font-size: 0.76rem; width: 6em; box-sizing: border-box; background: var(--st-surface); color: var(--st-text); border: 1px solid var(--st-hair); border-radius: 4px; padding: 3px 4px; }
</style>
