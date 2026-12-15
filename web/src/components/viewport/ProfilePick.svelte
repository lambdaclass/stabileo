<script lang="ts">
  /** A catalogue profile, picked by series and size in two selects: the series a member takes, then its sizes. */
  import { PROFILE_FAMILIES, profileByName, type ProfileFamily } from '../../lib/data/steel-profiles';
  import { t } from '../../lib/i18n';

  let { value, families, onpick, testid = 'profile-pick' }: { value: string; families: readonly string[]; onpick: (name: string) => void; testid?: string } = $props();

  const fams = $derived(families.filter((f): f is ProfileFamily => f in PROFILE_FAMILIES));
  const current = $derived(profileByName(value));
  const fam = $derived<ProfileFamily>((current && fams.includes(current.family) ? current.family : fams[0]) ?? 'HEB');
  const sizes = $derived(PROFILE_FAMILIES[fam] ?? []);
  function family(f: ProfileFamily) {
    const list = PROFILE_FAMILIES[f] ?? [];
    const pick = list[Math.min(Math.floor(list.length / 3), list.length - 1)];
    if (pick) onpick(pick.name);
  }
</script>

<span class="pp">
  <select value={fam} onchange={(e) => family(e.currentTarget.value as ProfileFamily)} aria-label={t('planDraw.profileSeries')} data-testid="{testid}-family">
    {#each fams as f (f)}<option value={f}>{f}</option>{/each}
  </select>
  <select value={current?.family === fam ? current.name : ''} onchange={(e) => onpick(e.currentTarget.value)} aria-label={t('planDraw.profile')} data-testid="{testid}-size">
    {#if current?.family !== fam}<option value="" disabled>—</option>{/if}
    {#each sizes as p (p.name)}<option value={p.name}>{p.name}</option>{/each}
  </select>
</span>

<style>
  .pp { display: inline-flex; gap: 2px; }
  .pp select { font: inherit; color: var(--st-text); background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: 4px; max-width: 7.5em; }
</style>
