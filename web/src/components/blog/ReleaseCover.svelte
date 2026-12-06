<script lang="ts">
  let { version, seed }: { version: string; seed: number } = $props();

  const W = 320;
  const H = 200;
  const spans = $derived(2 + (seed % 3));
  const tone = $derived.by(() => {
    const [, minor = 0, patch = 0] = version.split('.').map(Number);
    return ['ink', 'navy', 'accent'][(minor * 10 + patch) % 3];
  });

  const curve = $derived.by(() => {
    const x0 = 24;
    const L = (W - 48) / spans;
    const y = 170;
    const pts: string[] = [`${x0},${y}`];
    for (let i = 0; i < spans; i++) {
      for (let k = 1; k <= 16; k++) {
        const t = k / 16;
        const end = (i === 0 ? 0 : -1) * (1 - t) + (i === spans - 1 ? 0 : -1) * t;
        pts.push(`${x0 + (i + t) * L},${y + 14 * (4 * t * (1 - t) + 0.5 * end)}`);
      }
    }
    return { line: pts.join(' '), supports: Array.from({ length: spans + 1 }, (_, i) => x0 + i * L), y };
  });
</script>

<svg class="release-cover {tone}" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <defs>
    <pattern id="release-grid-{seed}" width="16" height="16" patternUnits="userSpaceOnUse">
      <path d="M16 0H0V16" fill="none" class="rc-grid" />
    </pattern>
  </defs>
  <rect width={W} height={H} class="rc-ground" />
  <rect width={W} height={H} fill="url(#release-grid-{seed})" />
  <text x="24" y="40" class="rc-kicker">STABILEO</text>
  <text x="22" y="118" class="rc-version">v{version}</text>
  <line x1="24" y1={curve.y} x2={W - 24} y2={curve.y} class="rc-beam" />
  <polyline points={curve.line} class="rc-curve" />
  {#each curve.supports as x}<path d="M{x} {curve.y}l-5 8h10z" class="rc-support" />{/each}
</svg>

<style>
  .release-cover {
    display: block;
    width: 100%;
    height: 100%;
  }
  .release-cover {
    --rc-ground: #0f1720;
    --rc-ink: #f2f5f8;
    --rc-line: rgba(242, 245, 248, 0.55);
    --rc-accent: var(--lp-accent);
    --rc-grid: rgba(143, 163, 179, 0.13);
  }
  .release-cover.navy {
    --rc-ground: #0e2a45;
    --rc-grid: rgba(160, 190, 220, 0.14);
  }
  .release-cover.accent {
    --rc-ground: #b8381f;
    --rc-accent: #ffd9cf;
    --rc-line: rgba(255, 255, 255, 0.6);
    --rc-grid: rgba(255, 255, 255, 0.12);
  }
  .rc-ground {
    fill: var(--rc-ground);
  }
  .rc-grid {
    stroke: var(--rc-grid);
    stroke-width: 0.6;
  }
  .rc-kicker {
    font-family: var(--lp-mono);
    font-size: 9px;
    letter-spacing: 0.24em;
    fill: var(--rc-accent);
  }
  .rc-version {
    font-family: var(--lp-display);
    font-size: 64px;
    font-weight: 600;
    letter-spacing: -0.04em;
    fill: var(--rc-ink);
  }
  .rc-beam {
    stroke: var(--rc-line);
    stroke-width: 1.6;
  }
  .rc-curve {
    fill: none;
    stroke: var(--rc-accent);
    stroke-width: 1.6;
  }
  .rc-support {
    fill: var(--rc-ground);
    stroke: var(--rc-line);
    stroke-width: 1.2;
  }
</style>
