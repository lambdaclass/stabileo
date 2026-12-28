<script lang="ts">
  import Field from '../kit/Field.svelte';
  import { tc } from '../kit/i18n';
  import type { Materials } from './beam-design';
  import { RC, RC_CODES, strengths, type RcCode } from './codes';
  import { SHARED_LIMITS, type RcBeamState, type RcColumnState } from './state';

  type Patch = Partial<Pick<RcBeamState, 'code' | 'fc' | 'fy' | 'cover' | 'parity'>>;
  let { s, m, onset, onrest }: { s: RcBeamState | RcColumnState; m: Materials; onset: (patch: Patch) => void; onrest: () => void } = $props();
  const choose = (patch: Patch) => { onset(patch); onrest(); };
  const [, most, step] = SHARED_LIMITS.cover;
</script>

<div class="group">
  <h2>{tc('materials')}</h2>
  <label class="line">{tc('code')}
    <select value={s.code} onchange={(e) => choose({ code: e.currentTarget.value as RcCode, fc: 0, fy: 0, cover: 0 })} data-testid="studio-code">{#each RC_CODES as code (code)}<option value={code}>{RC[code].name}</option>{/each}</select>
  </label>
  <div class="two">
    <label class="line">{tc('concrete')}
      <select value={m.fc} onchange={(e) => choose({ fc: Number(e.currentTarget.value) })} data-testid="rc-fc">{#each strengths(s.code) as c (c.fc)}<option value={c.fc}>{c.name}</option>{/each}</select>
    </label>
    <label class="line">{tc('steel')}
      <select value={m.fy} onchange={(e) => choose({ fy: Number(e.currentTarget.value) })} data-testid="rc-fy">{#each RC[s.code].steels as g (g.fy)}<option value={g.fy}>{g.name}</option>{/each}</select>
    </label>
  </div>
  <Field label={tc('cover')} value={m.cover * 100} min={SHARED_LIMITS.cover[0] * 100} max={most * 100} step={step * 100} unit="cm" places={1} onchange={(v) => onset({ cover: Number((v / 100).toFixed(4)) })} {onrest} testid="field-cover">
    {#snippet about()}{tc('about.cover')}{/snippet}
  </Field>
  <Field label={tc('parity')} value={s.parity} min={SHARED_LIMITS.parity[0]} max={SHARED_LIMITS.parity[1]} step={SHARED_LIMITS.parity[2]} unit="kg" places={0} onchange={(parity) => onset({ parity })} {onrest} testid="field-parity">
    {#snippet about()}{tc('about.parity')}{/snippet}
  </Field>
</div>

<style>
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: .6rem; }
</style>
