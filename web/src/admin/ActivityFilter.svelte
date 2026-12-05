<script lang="ts">
  import { t, tp } from '../lib/i18n';
  import { days } from './list-query';

  type Activity = { activeWithin: number | null; inactiveFor: number | null };

  let { value, onchange }: { value: Activity; onchange: (next: Activity) => void } = $props();

  const PRESETS: { key: string; activeWithin: number | null; inactiveFor: number | null }[] = [
    { key: 'any', activeWithin: null, inactiveFor: null },
    { key: 'a1', activeWithin: 1, inactiveFor: null },
    { key: 'a7', activeWithin: 7, inactiveFor: null },
    { key: 'a30', activeWithin: 30, inactiveFor: null },
    { key: 'a90', activeWithin: 90, inactiveFor: null },
    { key: 'i30', activeWithin: null, inactiveFor: 30 },
    { key: 'i90', activeWithin: null, inactiveFor: 90 },
  ];

  let customKind = $state<'active' | 'inactive' | null>(null);

  const selected = $derived.by(() => {
    if (customKind) return `custom-${customKind}`;
    const preset = PRESETS.find((p) => p.activeWithin === value.activeWithin && p.inactiveFor === value.inactiveFor);
    if (preset) return preset.key;
    return value.activeWithin ? 'custom-active' : 'custom-inactive';
  });

  const customDays = $derived(value.activeWithin ?? value.inactiveFor ?? 14);

  function pick(key: string) {
    if (key === 'custom-active' || key === 'custom-inactive') {
      customKind = key === 'custom-active' ? 'active' : 'inactive';
      setDays(customDays);
      return;
    }
    customKind = null;
    const preset = PRESETS.find((p) => p.key === key)!;
    onchange({ activeWithin: preset.activeWithin, inactiveFor: preset.inactiveFor });
  }

  function setDays(raw: string | number) {
    const n = days(raw);
    if (!n) return;
    const kind = customKind ?? (value.activeWithin ? 'active' : 'inactive');
    onchange(kind === 'active' ? { activeWithin: n, inactiveFor: null } : { activeWithin: null, inactiveFor: n });
  }
</script>

<label class="adm-activity">
  <span>{t('admin.activity.label')}</span>
  <select value={selected} onchange={(e) => pick(e.currentTarget.value)} data-testid="admin-activity">
    {#each PRESETS as p (p.key)}
      <option value={p.key}>{t(`admin.activity.${p.key}`)}</option>
    {/each}
    <option value="custom-active">{t('admin.activity.customActive')}</option>
    <option value="custom-inactive">{t('admin.activity.customInactive')}</option>
  </select>
  {#if selected.startsWith('custom-')}
    <input
      type="number"
      min="1"
      max="3650"
      value={customDays}
      onchange={(e) => setDays(e.currentTarget.value)}
      aria-label={t('admin.activity.days')}
      data-testid="admin-activity-days"
    />
    <span>{tp('admin.activity.daysUnit', { n: customDays })}</span>
  {/if}
</label>

<style>
  .adm-activity { display: inline-flex; align-items: center; gap: 6px; font-size: 0.76rem; color: var(--st-text-2); }
  .adm-activity select, .adm-activity input {
    padding: 6px 8px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text);
    font-size: 0.78rem;
  }
  .adm-activity input { width: 5.5em; font-variant-numeric: tabular-nums; }
</style>
