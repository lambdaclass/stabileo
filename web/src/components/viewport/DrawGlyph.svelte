<script lang="ts">
  import { DRAW_GLYPHS, type DrawGlyph } from '../../lib/viewport3d/draw-glyphs';

  let { glyph, size = 16 }: { glyph: DrawGlyph; size?: number } = $props();
</script>

<svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d={DRAW_GLYPHS[glyph]} />
</svg>
