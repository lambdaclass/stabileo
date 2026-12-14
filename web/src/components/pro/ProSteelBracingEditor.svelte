<script lang="ts">
  import SteelBracingEditor from './steel/SteelBracingEditor.svelte';

  let { selected }: { selected: number[] } = $props();
</script>

<div class="br"><SteelBracingEditor ids={selected} /></div>

<style>
  .br { margin-top: 6px; }
</style>
