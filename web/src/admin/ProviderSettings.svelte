<script lang="ts">
  import InfoTip from '../components/InfoTip.svelte';
  import type { AiProviderOperator, AiProviderSettings } from '../lib/api/admin';
  import { i18n } from '../lib/i18n';
  import { adminProvider } from './admin-provider.svelte';
  import { fillCopy } from './autoresearch-copy';
  import { adminToast } from './admin-toast.svelte';
  import { formatAgo } from './format';
  import { providerCopy } from './provider-copy';
  import { providerErrorText } from './provider-error';

  let { settings }: { settings: AiProviderSettings } = $props();

  const copy = $derived(providerCopy(i18n.locale));
  const dollars = (micros: number | null) => (micros === null ? null : micros / 1_000_000);
  const micros = (usd: number | null) => (usd === null ? null : Math.round(usd * 1_000_000));

  type Draft = {
    levels: (number | null)[];
    reserve: number | null;
    margin: number | null;
    hours: number | null;
    spike_micros: number | null;
    spike_factor: number | null;
    escalate: number | null;
    sample: number | null;
    language: 'es' | 'en';
  };

  const drafted = (s: AiProviderSettings): Draft => ({
    levels: [...s.levels],
    reserve: dollars(s.reserve_micros),
    margin: s.reserve_margin_percent,
    hours: s.intervention_hours,
    spike_micros: dollars(s.spike_micros),
    spike_factor: s.spike_factor,
    escalate: s.escalate_minutes,
    sample: s.sample_minutes,
    language: s.language,
  });
  const declared = (o: AiProviderOperator) => ({ ...o, threshold: dollars(o.recharge_threshold_micros) });

  // svelte-ignore state_referenced_locally
  let draft = $state(drafted(settings));
  // svelte-ignore state_referenced_locally
  let operator = $state(declared(settings.operator));

  const whole = (n: number | null, from: number, to: number) => n !== null && Number.isInteger(n) && n >= from && n <= to;
  const amount = (n: number | null) => n !== null && Number.isFinite(n) && n >= 0 && n <= 1_000_000;
  const valid = $derived({
    levels: draft.levels.every((n) => whole(n, 1, 99)) && draft.levels[0]! < draft.levels[1]! && draft.levels[1]! < draft.levels[2]!,
    reserve: amount(draft.reserve),
    margin: whole(draft.margin, 0, 500),
    hours: whole(draft.hours, 1, 168),
    spike_micros: amount(draft.spike_micros),
    spike_factor: whole(draft.spike_factor, 2, 100),
    escalate: whole(draft.escalate, 5, 1440),
    sample: whole(draft.sample, 1, 15),
  });
  const allValid = $derived(Object.values(valid).every(Boolean));
  const thresholdValid = $derived(operator.threshold === null || amount(operator.threshold));

  function tell(error: unknown) {
    if (error) adminToast.push(providerErrorText(error, copy), 'error');
    else adminToast.push(copy.saved);
  }

  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (!allValid) return;
    tell(await adminProvider.save('settings', {
      levels: draft.levels as [number, number, number],
      reserve_micros: micros(draft.reserve)!,
      reserve_margin_percent: draft.margin!,
      intervention_hours: draft.hours!,
      spike_micros: micros(draft.spike_micros)!,
      spike_factor: draft.spike_factor!,
      escalate_minutes: draft.escalate!,
      sample_minutes: draft.sample!,
      language: draft.language,
    }));
  }

  async function confirm(e: SubmitEvent) {
    e.preventDefault();
    if (!thresholdValid) return;
    const { recharge, balance, payment_alerts, responsible, deputy, threshold } = operator;
    tell(await adminProvider.save('operator', { operator: { recharge, balance, payment_alerts, responsible, deputy, recharge_threshold_micros: micros(threshold) } }));
  }
</script>

<div class="ps">
  <form onsubmit={confirm} data-testid="admin-provider-operator">
    <h3>{copy.operator} <InfoTip text={copy.operatorHelp} />
      {#if settings.operator.confirmed_at}<span class="ps-when">{fillCopy(copy.confirmed, { ago: formatAgo(settings.operator.confirmed_at) })}</span>{/if}</h3>
    <div class="ps-grid">
      <label><span>{copy.operatorFields.balance}</span>
        <select class="ins-select" bind:value={operator.balance} data-testid="admin-provider-op-balance">
          {#each ['unknown', 'enough', 'low', 'empty'] as const as key (key)}<option value={key}>{copy.balance[key]}</option>{/each}
        </select></label>
      <label><span>{copy.operatorFields.recharge}</span>
        <select class="ins-select" bind:value={operator.recharge} data-testid="admin-provider-op-recharge">
          {#each ['unknown', 'on', 'off'] as const as key (key)}<option value={key}>{copy.recharge[key]}</option>{/each}
        </select></label>
      <label><span>{copy.operatorFields.threshold}</span>
        <input class="ins-input" type="number" min="0" step="any" bind:value={operator.threshold} aria-invalid={!thresholdValid} disabled={operator.recharge !== 'on'} data-testid="admin-provider-op-threshold" /></label>
    </div>
    <div class="ps-checks">
      {#each ['payment_alerts', 'responsible', 'deputy'] as const as key (key)}
        <label><input type="checkbox" bind:checked={operator[key]} data-testid={`admin-provider-op-${key}`} /> {copy.operatorFields[key]}</label>
      {/each}
    </div>
    <button type="submit" class="ins-btn" disabled={!!adminProvider.busy || !thresholdValid} data-testid="admin-provider-op-save">{copy.save}</button>
  </form>

  <form onsubmit={save} data-testid="admin-provider-thresholds">
    <h3>{copy.settings} <InfoTip text={copy.settingsHelp} /></h3>
    <div class="ps-grid">
      <fieldset class="ps-levels">
        <legend>{copy.fields.levels} <InfoTip text={copy.fieldsHelp.levels} /></legend>
        {#each draft.levels as _, i (i)}
          <input class="ins-input" type="number" min="1" max="99" step="1" bind:value={draft.levels[i]} aria-invalid={!valid.levels} aria-label={`${copy.fields.levels} ${i + 1}`} data-testid={`admin-provider-level-${i}`} />
        {/each}
      </fieldset>
      {#each ['reserve', 'margin', 'hours', 'spike_micros', 'spike_factor', 'escalate', 'sample'] as const as key (key)}
        <div class="ps-field">
          <span class="ps-label"><label for={`provider-${key}`}>{copy.fields[key]}</label> <InfoTip text={copy.fieldsHelp[key]} /></span>
          <input id={`provider-${key}`} class="ins-input" type="number" min="0" step="any" bind:value={draft[key]} aria-invalid={!valid[key]} data-testid={`admin-provider-${key}`} />
        </div>
      {/each}
      <div class="ps-field">
        <span class="ps-label"><label for="provider-language">{copy.fields.language}</label> <InfoTip text={copy.fieldsHelp.language} /></span>
        <select id="provider-language" class="ins-select" bind:value={draft.language} data-testid="admin-provider-language"><option value="es">Español</option><option value="en">English</option></select>
      </div>
    </div>
    <div class="ps-foot">
      <button type="submit" class="ins-btn" disabled={!!adminProvider.busy || !allValid} data-testid="admin-provider-save">{copy.save}</button>
      {#if !allValid}<span class="ps-bad" role="status">{copy.invalid}</span>{/if}
    </div>
  </form>
</div>

<style>
  .ps { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 18px; }
  form { display: flex; flex-direction: column; gap: 10px; align-items: flex-start; min-width: 0; }
  h3 { display: flex; align-items: center; gap: 5px; width: 100%; margin: 0; font-size: 0.8rem; font-weight: 600; color: var(--st-text); }
  .ps-when { margin-left: auto; font-size: 0.72rem; font-weight: 400; color: var(--st-text-2); }
  .ps-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; width: 100%; align-items: end; }
  .ps-grid label:not([for]), .ps-field { display: flex; flex-direction: column; gap: 4px; min-width: 0; font-size: 0.74rem; color: var(--st-text-2); }
  .ps-label { display: inline-flex; align-items: center; gap: 4px; }
  .ps-grid .ins-input, .ps-grid .ins-select { flex: none; width: 100%; box-sizing: border-box; }
  .ps-levels { display: flex; flex-wrap: wrap; gap: 6px; grid-column: 1 / -1; min-width: 0; margin: 0; padding: 0; border: 0; }
  .ps-levels legend { display: inline-flex; align-items: center; gap: 4px; margin-bottom: 4px; padding: 0; font-size: 0.74rem; color: var(--st-text-2); }
  .ps-levels .ins-input { width: 5.5em; }
  .ps :global(.ins-input[aria-invalid='true']) { border-color: var(--st-danger); }
  .ps-checks { display: flex; flex-direction: column; gap: 6px; font-size: 0.78rem; color: var(--st-text); }
  .ps-checks label { display: inline-flex; align-items: center; gap: 6px; }
  .ps-foot { display: flex; align-items: center; gap: 10px; }
  .ps-bad { font-size: 0.74rem; color: var(--st-danger); }
</style>
