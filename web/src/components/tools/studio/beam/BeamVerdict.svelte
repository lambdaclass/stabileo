<script lang="ts">
  import Dial from '../kit/Dial.svelte';
  import Info from '../kit/Info.svelte';
  import { STEEL, shortName, type Section } from '../kit/catalog';
  import { mass, metres, millimetres, moment, percent, quantity } from '../kit/units';
  import { WORKING } from './pick';
  import type { BeamResult } from './solve';
  import type { BeamState } from './state';
  import { tb } from '../kit/i18n';

  export type Better = { x: number; v: number; section: Section | null };
  let { s, r, section, focus, better, value, goal, stale, score, ontake }: {
    s: BeamState; r: BeamResult | null; section: Section | null; focus: number;
    /** The best place of the support in focus, with the value and the profile the beam has there. */
    better: Better | null; value: number; goal: 'moment' | 'deflection'; stale: boolean; score: number | null; ontake: () => void;
  } = $props();
  const say = $derived((v: number) => (goal === 'deflection' ? millimetres(v) : moment(v)));
  const limit = $derived(WORKING * STEEL[s.code].beam.fy);
  const level = $derived(!r ? 'waiting' : !section ? 'none' : r.stress > limit * (1 + 1e-9) ? 'fails' : r.sagUse > 1 + 1e-9 ? 'sags' : score === null || score >= 98 ? 'best' : 'move');
  const tone = $derived(level === 'best' ? 'good' : level === 'waiting' ? 'wait' : level === 'move' ? 'fair' : 'bad');
  const words = $derived.by((): [string, string] => {
    const what = tb(`what.${goal}`);
    if (level === 'move' && better) {
      const d = better.x - s.supports[focus];
      const saves = better.section && section && better.section.mass < section.mass ? ` ${tb('move.saves', { to: shortName(better.section), from: shortName(section), kg: mass((section.mass - better.section.mass) * s.length) })}` : '';
      return [tb(d < 0 ? 'move.left' : 'move.right', { d: metres(Math.abs(d)) }), tb('move.text', { what, now: say(value), best: say(better.v), x: metres(better.x), less: percent(1 - better.v / value) }) + saves];
    }
    return [tb(`${level}.title`), tb(`${level}.text`, { what, now: say(value), stress: quantity(r?.stress ?? 0), limit: level === 'sags' ? millimetres(r!.sagLimit) : quantity(limit), sag: millimetres(Math.abs(r?.sagWorst.v ?? 0)) })];
  });
</script>

<div class="verdict tone-{tone}" data-testid="studio-verdict" data-level={level}>
  <div class:stale><Dial {score} label={tb('score')} /></div>
  <div>
    <h2>{words[0]} <Info label={tb('score')}>{tb('about.goal')}</Info></h2>
    <p>{words[1]} {#if better && score !== null && score < 98}<button type="button" onclick={ontake} data-testid="beam-take">{tb('take')}</button>{/if}</p>
  </div>
</div>
