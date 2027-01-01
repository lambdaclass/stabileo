<script lang="ts">
  import { i18n } from '../../lib/i18n';
  import { buildingMode, BUILDING_MODES, type BuildingMode } from '../../lib/building/mode.svelte';
  import { modeName } from '../../lib/building/mode-names';

  let first = $state<HTMLOptionElement>();

  $effect(() => {
    const select = first?.closest('select');
    if (!select) return;
    const onChange = (e: Event) => {
      const v = select.value;
      if ((BUILDING_MODES as readonly string[]).includes(v)) { e.stopImmediatePropagation(); void buildingMode.enter(v as BuildingMode); }
      else if (buildingMode.current) { const was = buildingMode.current; buildingMode.leave(); if (v === 'pro' && was) e.stopImmediatePropagation(); }
    };
    select.addEventListener('change', onChange, true);
    return () => select.removeEventListener('change', onChange, true);
  });
  $effect(() => {
    const select = first?.closest('select'), mode = buildingMode.current;
    if (select) select.value = mode ?? 'pro';
  });
</script>

<option value="bim" bind:this={first}>{modeName('bim', i18n.locale)}</option>
<option value="works">{modeName('works', i18n.locale)}</option>
