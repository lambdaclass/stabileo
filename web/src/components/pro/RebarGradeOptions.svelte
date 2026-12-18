<script lang="ts">
  import { t, i18n } from '../../lib/i18n';
  import { rebarGroups, type RebarRegion } from '../../lib/data/reinforcing-steels';

  let { current, first }: { current: string; first?: RebarRegion } = $props();

  const groups = $derived(rebarGroups(first));
  const regionName = (code: string) => {
    try { return new Intl.DisplayNames([i18n.locale], { type: 'region' }).of(code) ?? code; } catch { return code; }
  };
</script>

{#each groups as g (g.region)}
  <optgroup label={regionName(g.region)}>
    {#each g.grades as s (s.name)}
      <option value={s.name} title={s.verification === 'typical' ? t('grade.typicalHelp') : s.productStandard}>{s.verification === 'typical' ? '~ ' : ''}{s.name} · {s.fy} MPa</option>
    {/each}
  </optgroup>
{/each}
{#if !groups.some((g) => g.grades.some((s) => s.name === current))}<option value={current}>{current}</option>{/if}
