<script lang="ts">
  /** Fatigue by NBR 8800 Annex H: the cycles and the load cases that repeat, the detail each piece has, and a row per piece. */
  import { t, tp } from '../../../lib/i18n';
  import { caseNameShown } from '../../../lib/axes/case-names';
  import { modelStore } from '../../../lib/store';
  import { num } from '../../../lib/steel-sheets/format';
  import { pieceName } from '../../../lib/steel-sheets/names';
  import { fatigueRows, fatigueSettings, setFatigue, setFatigueDetail } from '../../../lib/store/fatigue-check';
  import { crossWelded, detailId, MEMBER_DETAILS, memberDetail, onNetArea } from '../../../lib/model/fatigue';
  import type { SheetPiece } from '../../../lib/steel-sheets/sheet';
  import Tip from './Tip.svelte';

  let { pieces, validated, onopen }: { pieces: readonly SheetPiece[]; validated: boolean; onopen: (p: SheetPiece) => void } = $props();

  const s = $derived(fatigueSettings());
  const rows = $derived(fatigueRows(pieces));
  const profiles = $derived([...new Set(pieces.map((p) => p.sectionName))]);
  let target = $state(''), detail = $state(''), net = $state<number | null>(null), tp0 = $state<number | null>(null), w = $state<number | null>(null), root = $state<number | null>(null);
  const chosen = $derived(memberDetail(detail));
  const ready = $derived(!!target && !!chosen && (!onNetArea(chosen) || (!!net && net >= 0.1 && net <= 1)) && (!crossWelded(chosen) || (!!tp0 && tp0 >= 1 && w !== null && w >= 0 && (chosen.category !== "C'" || (root !== null && root >= 0 && root <= tp0)))));

  function setCycles(e: Event) {
    const field = e.currentTarget as HTMLInputElement, v = Number(field.value);
    if (field.value === '' || field.validity.rangeUnderflow || field.validity.rangeOverflow || !Number.isFinite(v)) { field.reportValidity(); field.value = String(s.cycles); return; }
    setFatigue({ cycles: v });
  }
  const repeat = (id: number, on: boolean) => setFatigue({ cases: on ? [...s.cases, id] : s.cases.filter((c) => c !== id) });
  function assign() {
    if (!ready || !chosen) return;
    const ids = pieces.filter((p) => (target.startsWith('s:') ? p.sectionName === target.slice(2) : p.key === target.slice(2))).flatMap((p) => p.elementIds);
    setFatigueDetail(ids, { detail, ...(onNetArea(chosen) ? { net: net! } : {}), ...(crossWelded(chosen) ? { weld: { tp: tp0!, w: w!, ...(chosen.category === "C'" ? { root: root! } : {}) } } : {}) });
  }
</script>

<section class="sf" data-testid="steel-fatigue">
  <div class="bar"><strong>{t('fat.title')}</strong><Tip text={t('fat.hint')} /></div>
  <div class="bar">
    <label>{t('fat.cycles')} <input type="number" min="1" max="10000000000" step="any" value={s.cycles} onchange={setCycles} data-testid="fat-cycles" /></label>
    <fieldset><legend>{t('fat.cases')}</legend>
      {#each modelStore.loadCases as c (c.id)}<label><input type="checkbox" checked={s.cases.includes(c.id)} onchange={(e) => repeat(c.id, e.currentTarget.checked)} data-testid="fat-case-{c.id}" /> {caseNameShown(c)}</label>{/each}
    </fieldset>
    <label><input type="checkbox" checked={s.exclusive} onchange={(e) => setFatigue({ exclusive: e.currentTarget.checked })} data-testid="fat-exclusive" /> {t('fat.exclusive')}</label>
  </div>
  <div class="bar">
    <label>{t('fat.where')}
      <select bind:value={target} data-testid="fat-target">
        <option value="" disabled>—</option>
        {#each profiles as p (p)}<option value={`s:${p}`}>{tp('fat.every', { p })}</option>{/each}
        {#each pieces as p (p.key)}<option value={`p:${p.key}`}>{pieceName(p, t)} · {p.sectionName}</option>{/each}
      </select>
    </label>
    <label>{t('fat.detail')}
      <select bind:value={detail} data-testid="fat-detail">
        <option value="" disabled>—</option>
        {#each MEMBER_DETAILS as d (detailId(d))}<option value={detailId(d)}>{d.case} · {d.category}{d.choice ? ` · ${/^[a-z]+$/i.test(d.choice) ? t(`fat.choice.${d.choice}`) : d.choice.replace('flush', t('fat.choice.flush'))}` : ''}</option>{/each}
      </select>
    </label>
    {#if chosen && onNetArea(chosen)}<label>{t('fat.net')} <input type="number" min="0.1" max="1" step="0.01" bind:value={net} data-testid="fat-net" /></label>{/if}
    {#if chosen && crossWelded(chosen)}
      <label>tp (mm) <input type="number" min="1" max="200" step="any" bind:value={tp0} data-testid="fat-tp" /></label>
      <label>{t('fat.leg')} <input type="number" min="0" max="100" step="any" bind:value={w} data-testid="fat-w" /></label>
      {#if chosen.category === "C'"}<label>{t('fat.root')} <input type="number" min="0" max="200" step="any" bind:value={root} data-testid="fat-root" /></label>{/if}
    {/if}
    <button type="button" onclick={assign} disabled={!ready} data-testid="fat-assign">{t('fat.assign')}</button>
  </div>
  {#if !rows.length}<p class="dim" data-testid="steel-fatigue-empty">{t('fat.empty')}</p>{:else}
    <div class="scroll"><table class="tbl">
      <thead><tr><th>{t('steelSheet.cut.pieces')}</th><th>{t('fat.detail')}</th><th class="n">Δσ (MPa)</th><th class="n">σSR (MPa)</th><th class="n">σmax (MPa)</th><th class="n">τmax (MPa)</th><th class="n">{t('fat.ratio')}</th><th>{t('steelSheet.col.verdict')}</th><th></th></tr></thead>
      <tbody>
        {#each rows as r (r.key)}
          <tr data-testid="fat-row" data-verdict={r.verdict}>
            <td><span class="pf">{r.piece.sectionName}</span> <button type="button" class="link" onclick={() => onopen(r.piece)}>{pieceName(r.piece, t)}</button></td>
            <td>{memberDetail(r.detail)!.case} · {r.category}</td>
            {#if r.verdict === 'missing'}<td colspan="6" class="outside">{t(`fat.miss.${r.missing}`)}</td>{:else}
              <td class="n">{num(r.range!, 1)}</td><td class="n">{num(r.admissible!, 1)}</td><td class="n">{num(r.peak!, 1)}</td><td class="n">{num(r.shear!, 1)}</td><td class="n">{num(r.ratio!, 2)}</td>
              <td class={r.verdict}>{t(`steelSheet.verdict.${r.verdict === 'ok' && !validated ? 'provisional' : r.verdict}`)} · {t(`fat.reason.${r.reason}`)}</td>
            {/if}
            <td><button type="button" class="link" onclick={() => setFatigueDetail(r.piece.elementIds, undefined)} data-testid="fat-remove">{t('fat.remove')}</button></td>
          </tr>
        {/each}
      </tbody>
    </table></div>
  {/if}
</section>

<style>
  .sf { display: flex; flex-direction: column; gap: 10px; font-size: 0.74rem; }
  .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
  .scroll { overflow-x: auto; }
  label { display: inline-flex; align-items: center; gap: 4px; color: var(--st-text-2); }
  fieldset { display: flex; flex-wrap: wrap; gap: 4px 12px; min-width: 0; margin: 0; padding: 0; border: 0; color: var(--st-text-2); }
  legend { float: left; padding: 0; }
  input, select, .bar button { font: inherit; font-size: 0.74rem; height: 26px; background: var(--st-bg); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; }
  select { max-width: 260px; }
  input[type=checkbox] { height: auto; margin: 0; }
  .bar button { padding: 0 10px; cursor: pointer; }
  .bar button:disabled { opacity: 0.55; cursor: not-allowed; }
  input[type='number'] { width: 84px; }
  input[type='checkbox'] { height: auto; }
  input:focus-visible, select:focus-visible, button:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .tbl { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  .tbl th { text-align: left; font-weight: 500; font-size: 0.64rem; letter-spacing: 0.04em; color: var(--st-text-3); padding: 6px; border-bottom: 1px solid var(--st-hair-strong); white-space: nowrap; }
  .tbl td { padding: 5px 6px; border-bottom: 1px solid var(--st-hair); vertical-align: top; }
  .tbl .n { text-align: right; white-space: nowrap; }
  .pf { font-weight: 600; white-space: nowrap; }
  .link { background: none; border: 0; padding: 0 2px; font: inherit; color: var(--st-interactive); cursor: pointer; text-decoration: underline; }
  .dim { margin: 0; color: var(--st-text-3); }
  .ok { color: var(--st-ok); }
  .fail { color: var(--st-red-text); font-weight: 600; }
  .outside { color: var(--st-amber-text); }
</style>
