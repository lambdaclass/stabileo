<script lang="ts">
  type Props = { src: string; poster: string; w: number; h: number; label: string };
  let { src, poster, w, h, label }: Props = $props();

  let video = $state<HTMLVideoElement>();
  let still = $state(false);

  $effect(() => {
    const el = video;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      still = true;
      return;
    }
    el.muted = true;
    const seen = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) el.play().catch(() => (still = true));
      else el.pause();
    }, { threshold: 0.2 });
    seen.observe(el);
    return () => seen.disconnect();
  });
</script>

<video
  bind:this={video}
  class="loop-video"
  {src}
  {poster}
  width={w}
  height={h}
  muted
  loop
  playsinline
  preload="none"
  controls={still}
  aria-label={label}
  data-testid="landing-loop-video"
></video>
