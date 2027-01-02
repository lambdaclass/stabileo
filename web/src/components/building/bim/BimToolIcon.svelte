<script lang="ts">
  import type { BimTool } from '../../../lib/building/ui.svelte';
  let { name }: { name: BimTool } = $props();
  const PATHS: Record<BimTool, string> = {
    run: 'M3 7h9a3 3 0 0 1 3 3v9M3 4v6M12 19h6M15 13h6M21 10v6', select: 'M6 3l12 9-5.5 1.2L9.8 19z', wall: 'M3 8h18v8H3zM9 8v4M15 8v4M3 12h18M6 12v4M12 12v4M18 12v4', door: 'M5 20V5M5 20h3M19 20h-3M5 5a15 15 0 0 1 14 15', window: 'M3 9h18v6H3zM3 12h18M12 9v6',
    room: 'M4 4h16v16H4zM9 13l2 2 4-5', floor: 'M3 9l9-4 9 4-9 4zM3 13l9 4 9-4', roof: 'M3 14l9-8 9 8M6 12v7h12v-7', column: 'M8 4h8M8 20h8M10 4v16M14 4v16', beam: 'M3 8h18v5H3zM6 13v6M18 13v6', slab: 'M3 10l9-4 9 4-9 4zM3 10v3l9 4 9-4v-3',
    separator: 'M4 12h3M10.5 12h3M17 12h3M4 5v14M20 5v14', section: 'M4 18h16M4 18V9M20 18V9M2 11l2-3 2 3M18 11l2-3 2 3', stair: 'M3 19h4v-4h4v-4h4V7h5M3 19v-4l12-12', dimension: 'M4 8v9M20 8v9M4 14h16M7 11l-3 3 3 3M17 11l3 3-3 3', measure: 'M3 15L15 3l6 6L9 21zM7 11l2 2M10 8l3 3M13 5l2 2',
  };
</script>
<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
