<!-- The timber of the project: its materials' strength values or class, and the service condition of its code. -->
<script lang="ts">
  import { t } from '../../../../lib/i18n';
  import { modelStore } from '../../../../lib/store';
  import { designData, patchDesignData } from '../../../../lib/store/design-data';
  import type { TimberReference } from '../../../../lib/engine/design/materials/timber';
  import { NBR7190_CLASSES, nbr7190Class, nbr7190Label, nbr7190Reference } from '../../../../lib/engine/codes/brazil/nbr7190/classes';
  import type { HumidityClass } from '../../../../lib/engine/codes/brazil/nbr7190/member';
  import { timberReferenceOf, timberRegulation } from '../../../../lib/store/timber-check';

  const settings = $derived(designData().timber ?? { wet: false });
  const materials = $derived([...modelStore.materials.values()]);
  const FIELDS = ['fb', 'ft', 'fc', 'fv', 'e', 'emin'] as const;
  let editing = $state<number | null>(null);
  let draft = $state<Record<string, string>>({});
  let kind = $state<'sawn' | 'glulam'>('sawn');
  let strengthClass = $state('');
  const byClass = $derived(timberRegulation().code === 'nbr-7190');
  const HUMIDITY: readonly HumidityClass[] = [1, 2, 3, 4];
  const NBR_SYMBOL: Record<(typeof FIELDS)[number], string> = { fb: 'fm,k', ft: 'ft0,k', fc: 'fc0,k', fv: 'fv0,k', e: 'E0,med', emin: 'E0,05' };
  const valuesText = (r: TimberReference) => {
    const cls = nbr7190Class(r.class);
    const v = r.basis === 'characteristic' ? `fm,k ${r.fb} · ft0,k ${r.ft} · fc0,k ${r.fc} · fv0,k ${r.fv} · E0,med ${r.e}` : `Fb ${r.fb} · Ft ${r.ft} · Fc ${r.fc} · Fv ${r.fv} · E ${r.e}`;
    return `${cls ? `${nbr7190Label(cls)}: ` : ''}${v} MPa (${t(`mat.timber.${r.kind}`)})`;
  };

  function openTimber(id: number) {
    const m = modelStore.materials.get(id) as { timber?: TimberReference; gradeId?: string } | undefined;
    const declared = m && timberReferenceOf(m);
    const tr = declared && (declared.basis === 'characteristic') === byClass ? declared : undefined;
    editing = id; kind = tr?.kind ?? 'sawn'; strengthClass = tr?.class ?? '';
    draft = Object.fromEntries(FIELDS.map((f) => [f, tr?.[f] !== undefined ? String(tr[f]) : '']));
  }
  function pickClass() {
    const c = nbr7190Class(strengthClass);
    if (!c) return;
    const r = nbr7190Reference(c);
    draft = Object.fromEntries(FIELDS.map((f) => [f, String(r[f])]));
  }
  const num = (s: string) => { const v = Number(String(s).replace(',', '.')); return Number.isFinite(v) && v > 0 ? v : undefined; };
  const complete = $derived(['fb', 'ft', 'fc', 'fv', 'e'].every((f) => num(draft[f] ?? '') !== undefined));
  function saveTimber() {
    if (editing === null || !complete) return;
    const ref: TimberReference = { fb: num(draft.fb!)!, ft: num(draft.ft!)!, fc: num(draft.fc!)!, fv: num(draft.fv!)!, e: num(draft.e!)!, kind, ...(num(draft.emin ?? '') ? { emin: num(draft.emin!)! } : {}), ...(byClass ? { basis: 'characteristic' as const } : {}) };
    const cls = nbr7190Class(strengthClass);
    if (byClass && cls && FIELDS.every((f) => nbr7190Reference(cls)[f] === ref[f])) { ref.class = cls.id; ref.fcPerp = cls.fc90; }
    modelStore.setMaterialDesign(editing, { timber: ref });
    editing = null;
  }
  function dropTimber(id: number) { modelStore.setMaterialDesign(id, { timber: undefined }); }
</script>

  <details class="me-sec" open data-testid="mat-timber">
    <summary>{t('mat.timber.title')} <span class="muted">· {byClass ? `NBR 7190-1 · ${t('mat.timber.humidity')} ${settings.humidity ?? (settings.wet ? 3 : 1)}` : settings.wet ? t('mat.timber.wet') : t('mat.timber.dry')}</span></summary>
    {#if byClass}
      <label class="me-row">{t('mat.timber.humidity')}
        <select value={settings.humidity ?? (settings.wet ? 3 : 1)} onchange={(e) => patchDesignData({ timber: { ...settings, humidity: Number(e.currentTarget.value) as HumidityClass } })} data-testid="mat-timber-humidity">
          {#each HUMIDITY as h (h)}<option value={h}>{h}</option>{/each}
        </select>
      </label>
    {:else}
    <label class="me-row"><input type="checkbox" checked={settings.wet} onchange={(e) => patchDesignData({ timber: { ...settings, wet: e.currentTarget.checked } })} data-testid="mat-timber-wet" /> {t('mat.timber.wetLabel')}</label>
    <label class="me-row">{t('mat.timber.ct')} <input type="number" step="0.05" min="0.1" max="1" value={settings.ct ?? 1} onchange={(e) => patchDesignData({ timber: { ...settings, ct: Number(e.currentTarget.value) || 1 } })} /></label>
    {/if}
    <table class="me-t">
      <thead><tr><th>{t('mat.material')}</th><th>{t('mat.timber.values')}</th><th></th></tr></thead>
      <tbody>
        {#each materials as m (m.id)}
          {@const own = (m as { timber?: TimberReference }).timber}
          {@const tr = timberReferenceOf(m as never)}
          <tr>
            <td>{m.name}</td>
            <td>{tr ? valuesText(tr) : '—'}</td>
            <td class="me-a">
              <button onclick={() => openTimber(m.id)} data-testid="mat-timber-edit-{m.id}">{tr ? t('mat.edit') : t('mat.timber.make')}</button>
              {#if own}<button onclick={() => dropTimber(m.id)}>{t('mat.timber.drop')}</button>{/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
    {#if editing !== null}
      <div class="me-form" data-testid="mat-timber-form">
        <p class="muted">{t(byClass ? 'mat.timber.hintNbr' : 'mat.timber.hint')}</p>
        {#if byClass}
          <label>{t('mat.timber.class')}
            <select bind:value={strengthClass} onchange={pickClass} data-testid="mat-timber-class">
              <option value="">{t('mat.timber.classOwn')}</option>
              {#each NBR7190_CLASSES as c (c.id)}<option value={c.id}>{nbr7190Label(c)}</option>{/each}
            </select>
          </label>
        {/if}
        {#each FIELDS as f (f)}
          <label>{byClass ? NBR_SYMBOL[f] : t(`mat.timber.f.${f}`)} <input inputmode="decimal" bind:value={draft[f]} data-testid="mat-timber-{f}" /></label>
        {/each}
        <label>{t('mat.timber.kind')} <select bind:value={kind}><option value="sawn">{t('mat.timber.sawn')}</option><option value="glulam">{t('mat.timber.glulam')}</option></select></label>
        <button disabled={!complete} onclick={saveTimber} data-testid="mat-timber-save">{t('mat.save')}</button>
        <button onclick={() => (editing = null)}>{t('mat.cancel')}</button>
      </div>
    {/if}
  </details>

<style>
    .muted { margin: 0; color: var(--st-text-2); font-size: 0.74rem; line-height: 1.35; }
  .muted { display: inline; }
  .me-sec { font-size: 0.72rem; border: 1px solid var(--st-hair); border-radius: 4px; padding: 0.4rem 0.5rem; display: flex; flex-direction: column; gap: 0.35rem; }
  .me-sec summary { cursor: pointer; font-weight: 600; }
  .me-row { display: flex; align-items: center; gap: 0.4rem; }
  .me-t { width: 100%; border-collapse: collapse; }
  .me-t th, .me-t td { text-align: left; padding: 2px 4px; border-top: 1px solid var(--st-hair); font-weight: 400; }
  .me-t tbody tr { cursor: pointer; }
  .me-a { white-space: nowrap; }
  .me-form { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: end; }
  .me-form label { display: flex; flex-direction: column; gap: 0.1rem; color: var(--st-text-2); font-size: 0.66rem; }
  input, select { font-size: 0.72rem; background: var(--st-surface); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 3px; padding: 0.1rem 0.3rem; }
  .me-form input { width: 5.5rem; }
  button { font-size: 0.7rem; padding: 0.15rem 0.45rem; background: var(--st-surface-3); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; cursor: pointer; }
  button:disabled { opacity: 0.55; cursor: not-allowed; }
</style>
