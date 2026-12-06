<script lang="ts">
  import { t } from '../../../lib/i18n';
  import { steelSheets } from '../../../lib/store/steel-sheets.svelte';
  import type { TypicalConnection } from '../../../lib/engine/steel/typical-ends';
  import type { SteelRole } from '../../../lib/steel-sheets/groups';
  import Tip from './Tip.svelte';

  let { role, joint }: { role: SteelRole; joint: TypicalConnection | undefined } = $props();

  type Kind = 'none' | 'weldedAll' | 'weldedLong' | 'bolted';
  const KINDS: readonly Kind[] = ['none', 'weldedAll', 'weldedLong', 'bolted'];
  const kind = $derived<Kind>(!joint ? 'none' : joint.kind === 'bolted' ? 'bolted' : joint.connected === 'all' && joint.weld === 'longitudinalAndTransverse' ? 'weldedAll' : 'weldedLong');

  function set(c: TypicalConnection | null) { void steelSheets.setTypical({ role, connection: c }); }
  function choose(k: Kind) {
    if (k === 'none') set(null);
    else if (k === 'weldedAll') set({ kind: 'welded', connected: 'all', weld: 'longitudinalAndTransverse' });
    else if (k === 'weldedLong') set({ kind: 'welded', connected: 'auto', weld: 'longitudinal' });
    else set({ kind: 'bolted', connected: 'auto', holeKind: 'standard', diameterMm: 16, lines: 1 });
  }
  function patch(field: string, raw: string) {
    if (!joint) return;
    const v = Number(raw.replace(',', '.'));
    set({ ...joint, [field]: Number.isFinite(v) && v > 0 ? v : undefined } as TypicalConnection);
  }
  const val = (k: string) => ((joint as Record<string, unknown> | undefined)?.[k] as number | undefined) ?? '';
</script>

<div class="stj" data-testid="steel-joint-{role}">
  <span class="stj-role">{t(`steelSheet.role.${role}`)}</span>
  <select value={kind} onchange={(e) => choose(e.currentTarget.value as Kind)} disabled={steelSheets.busy} data-testid="steel-joint-{role}-kind">
    {#each KINDS as k (k)}<option value={k}>{t(`steelSheet.dd.joint.${k}`)}</option>{/each}
  </select>
  {#if joint?.kind === 'bolted'}
    <div class="stj-f">
      <label title={t('steel.tc.diameter')}>Ø<input type="number" min="6" step="1" value={val('diameterMm')} onchange={(e) => patch('diameterMm', e.currentTarget.value)} data-testid="steel-joint-{role}-d" /></label>
      <label title={t('steel.tc.boltsPerLine')}>{t('steelSheet.dd.n')}<input type="number" min="1" step="1" value={val('boltsPerLine')} onchange={(e) => patch('boltsPerLine', e.currentTarget.value)} data-testid="steel-joint-{role}-n" /></label>
      <label title={t('steel.tc.lines')}>{t('steelSheet.dd.lines')}<input type="number" min="1" step="1" value={val('lines')} onchange={(e) => patch('lines', e.currentTarget.value)} data-testid="steel-joint-{role}-lines" /></label>
      <label title={t('steel.tc.pitch')}>{t('steelSheet.dd.pitch')}<input type="number" min="10" step="5" value={val('pitchMm')} onchange={(e) => patch('pitchMm', e.currentTarget.value)} data-testid="steel-joint-{role}-pitch" /></label>
    </div>
  {:else if kind === 'weldedLong'}
    <div class="stj-f">
      <label title={t('steel.tc.weldLength')}>{t('steelSheet.dd.weldL')}<input type="number" min="10" step="10" value={val('lengthMm')} onchange={(e) => patch('lengthMm', e.currentTarget.value)} data-testid="steel-joint-{role}-weld" /></label>
      <Tip text={t('steel.tc.weldNoHoles')} />
    </div>
  {/if}
</div>

<style>
  .stj { display: contents; }
  .stj-role { color: var(--st-text-2); }
  select { max-width: 220px; }
  .stj-f { grid-column: 2; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .stj-f label { display: inline-flex; align-items: center; gap: 3px; color: var(--st-text-3); font-size: 0.68rem; }
  select, input { font: inherit; font-size: 0.72rem; height: 24px; background: var(--st-bg); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; min-width: 0; }
  input { width: 46px; }
  select:focus-visible, input:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
</style>
