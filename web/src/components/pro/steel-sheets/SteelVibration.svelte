<script lang="ts">
  /** Floor vibration under walking by NBR 8800 Annex I: what each level is used for and its slab, and a row per kind of bay. */
  import { t, tp } from '../../../lib/i18n';
  import { num } from '../../../lib/steel-sheets/format';
  import { pieceName } from '../../../lib/steel-sheets/names';
  import { floorLimits, floorSettings, floorVibration, setFloorSettings } from '../../../lib/store/floor-vibration';
  import { FLOOR_USES, type FloorVibrationSettings } from '../../../lib/model/floor-vibration';
  import type { SheetPiece } from '../../../lib/steel-sheets/sheet';
  import Tip from './Tip.svelte';

  let { pieces, validated, onopen }: { pieces: readonly SheetPiece[]; validated: boolean; onopen: (p: SheetPiece) => void } = $props();

  const rows = $derived(floorVibration(pieces));
  const levels = $derived([...new Set(rows.map((r) => r.level))]);
  const FLAGS = ['ceiling', 'partitions', 'openPlan', 'light'] as const;

  function setNumber(level: string, key: 'tc' | 'hF' | 'mass', e: Event) {
    const field = e.currentTarget as HTMLInputElement, raw = field.value, v = Number(raw);
    if (field.validity.rangeUnderflow || field.validity.rangeOverflow) { field.reportValidity(); field.value = String(floorSettings(level)[key] ?? ''); return; }
    if (raw === '' || Number.isFinite(v)) setFloorSettings(level, { [key]: raw === '' ? undefined : v });
  }
  const set = (level: string, patch: FloorVibrationSettings) => setFloorSettings(level, patch);
</script>

<section class="sv" data-testid="steel-vibration">
  <div class="sv-h"><strong>{t('vib.title')}</strong><Tip text={t('vib.hint')} /></div>
  {#if !rows.length}<p class="dim" data-testid="steel-vibration-empty">{t('vib.empty')}</p>{/if}
  {#each levels as level (level)}
    {@const s = floorSettings(level)}
    {@const lim = floorLimits(s)}
    <div class="sv-level" data-testid="steel-vibration-level">
      <div class="bar">
        <strong>{level || t('steelSheet.col.level')}</strong>
        <label>{t('vib.use')}
          <select value={s.use} onchange={(e) => set(level, { use: e.currentTarget.value as (typeof FLOOR_USES)[number] })} data-testid="vib-use">
            {#each FLOOR_USES as u (u)}<option value={u}>{t(`vib.use.${u}`)}</option>{/each}
          </select>
        </label>
        <label>{t('vib.criterion')}
          <select value={s.criterion} onchange={(e) => set(level, { criterion: e.currentTarget.value as 'peak' | 'response' })} data-testid="vib-criterion">
            <option value="peak">{t('vib.peak')}</option><option value="response">{t('vib.response')}</option>
          </select>
        </label>
        <label>{t('vib.tc')} <input type="number" min="0.03" max="1" step="0.01" value={s.tc ?? ''} onchange={(e) => setNumber(level, 'tc', e)} data-testid="vib-tc" /></label>
        <label>{t('vib.hF')} <input type="number" min="0" max="0.5" step="0.01" value={s.hF ?? ''} onchange={(e) => setNumber(level, 'hF', e)} data-testid="vib-hf" /></label>
        <label>{t('vib.mass')} <input type="number" min="20" max="5000" step="10" value={s.mass ?? ''} onchange={(e) => setNumber(level, 'mass', e)} data-testid="vib-mass" /></label>
        {#each FLAGS as f (f)}
          {#if f !== 'openPlan' || s.use === 'office'}<label><input type="checkbox" checked={s[f]} onchange={(e) => set(level, { [f]: e.currentTarget.checked })} data-testid="vib-{f}" /> {t(`vib.${f}`)}</label>{/if}
        {/each}
      </div>
      <p class="dim" data-testid="vib-limits">{tp('vib.limits', { v: s.criterion === 'peak' ? `${num(lim.ap, 3)} m/s²` : `R = ${lim.R}`, d: num(lim.damping * 100, 1) })}</p>
      <div class="scroll"><table class="tbl">
        <thead><tr>
          <th>{t('vib.mode.A')}</th><th>{t('vib.main')}</th><th class="n">{t('vib.span')}</th><th class="n">{t('vib.spacing')}</th><th class="n">{t('vib.mass')}</th>
          <th>{t('vib.mode')}</th><th class="n">f₀ (Hz)</th><th class="n">aₚ (m/s²)</th><th class="n">R</th><th>{t('steelSheet.col.verdict')}</th>
        </tr></thead>
        {#each rows.filter((r) => r.level === level) as r (r.key)}
          <tbody data-testid="vib-row" data-verdict={r.verdict}>
            {#each r.modes.length ? r.modes : [null] as m, k (k)}
              <tr>
                {#if k === 0}
                  {@const span = Math.max(1, r.modes.length)}
                  <td rowspan={span}><span class="pf">{r.secondaries[0]![0]!.sectionName}</span>
                    <span class="pcs">{#each r.secondaries.slice(0, 8) as run (run[0]!.key)}<button type="button" class="link" onclick={() => onopen(run[0]!)}>{pieceName(run[0]!, t)}</button>{/each}{#if r.secondaries.length > 8}<span class="dim">+{r.secondaries.length - 8}</span>{/if}</span></td>
                  <td rowspan={span}>{#if r.main}<span class="pf">{r.main[0]!.sectionName}</span> <button type="button" class="link" onclick={() => onopen(r.main![0]!)}>{pieceName(r.main[0]!, t)}</button>{:else}—{/if}</td>
                  <td rowspan={span} class="n">{num(r.bay.Lb, 2)}</td><td rowspan={span} class="n">{num(r.bay.b, 2)}</td><td rowspan={span} class="n">{r.mass ? num(r.mass, 0) : '—'}</td>
                {/if}
                {#if m}
                  <td>{t(`vib.mode.${m.mode}`)}</td><td class="n">{num(m.f0, 2)}</td><td class="n">{num(m.ap, 3)}</td><td class="n">{num(m.R, 1)}</td>
                  <td class={m.verdict}>{m.verdict === 'outside' ? t('vib.outside') : m.f0 < 3 ? t('vib.low') : t(`steelSheet.verdict.${m.verdict === 'ok' && !validated ? 'provisional' : m.verdict}`)}</td>
                {:else}
                  <td colspan="5" class="outside">{t(`vib.miss.${r.missing}`)}</td>
                {/if}
              </tr>
            {/each}
          </tbody>
        {/each}
      </table></div>
    </div>
  {/each}
</section>

<style>
  .sv { display: flex; flex-direction: column; gap: 10px; font-size: 0.74rem; }
  .sv-h, .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
  .sv-level { display: flex; flex-direction: column; gap: 6px; }
  .scroll { overflow-x: auto; }
  label { display: inline-flex; align-items: center; gap: 4px; color: var(--st-text-2); }
  input, select { font: inherit; font-size: 0.74rem; height: 26px; background: var(--st-bg); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; }
  input[type='number'] { width: 64px; }
  input[type='checkbox'] { height: auto; }
  input:focus-visible, select:focus-visible, .link:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .tbl { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  .tbl th { text-align: left; font-weight: 500; font-size: 0.64rem; letter-spacing: 0.04em; color: var(--st-text-3); padding: 6px; border-bottom: 1px solid var(--st-hair-strong); white-space: nowrap; }
  .tbl td { padding: 5px 6px; border-bottom: 1px solid var(--st-hair); vertical-align: top; }
  .tbl .n { text-align: right; white-space: nowrap; }
  .pf { font-weight: 600; white-space: nowrap; }
  .pcs { display: inline-flex; flex-wrap: wrap; gap: 4px; }
  .link { background: none; border: 0; padding: 0 2px; font: inherit; color: var(--st-interactive); cursor: pointer; text-decoration: underline; }
  .dim { margin: 0; color: var(--st-text-3); }
  .ok { color: var(--st-ok); }
  .fail { color: var(--st-red-text); font-weight: 600; }
  .outside { color: var(--st-amber-text); }
</style>
