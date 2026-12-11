import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { setLocale } from '../../../lib/i18n/store.svelte';
import CommunityGrowthChart from '../community/CommunityGrowthChart.svelte';

const SERIES = [
  { date: '2026-12-10', total: 15 },
  { date: '2026-12-25', total: 80 },
  { date: '2027-01-07', total: 210 },
  { date: '2027-01-22', total: 430 },
  { date: '2027-02-06', total: 760 },
];

describe('CommunityGrowthChart', () => {
  afterEach(() => {
    setLocale('en');
  });

  it('renders the compact landing sparkline with 30-day momentum badge and no nested links or buttons', () => {
    setLocale('en');
    const { body } = render(CommunityGrowthChart, { props: { points: SERIES, variant: 'compact' } });
    expect(body).toContain('data-testid="landing-community-growth"');
    expect(body).toContain('User growth');
    expect(body).toContain('+550 in the last 30 days');
    expect(body).toContain('<svg');
    expect(body).not.toContain('<button');
    expect(body).not.toContain('<a ');
  });

  it('draws the compact sparkline over the last 30 days of a longer history, with a middle date', () => {
    setLocale('en');
    const { body } = render(CommunityGrowthChart, { props: { points: SERIES, variant: 'compact' } });
    const axis = body.match(/class="cg-compact-axis[^"]*">([\s\S]*?)<\/span>\s*<\/span>/)![1]!;
    expect(axis).toContain('Jan 7');
    expect(axis).toContain('Jan 22');
    expect(axis).toContain('Feb 6');
    expect(axis).not.toContain('Dec 10');
    expect(body).toContain('class="cg-base');
  });

  it('starts on the day sign-up opened to everyone, whatever the history before it', () => {
    setLocale('en');
    const points = [{ date: '2026-10-26', total: 1 }, { date: '2026-11-19', total: 5 }, { date: '2026-11-20', total: 8 }, { date: '2026-11-30', total: 200 }, { date: '2026-12-10', total: 969 }];
    const { body } = render(CommunityGrowthChart, { props: { points, variant: 'compact' } });
    const axis = body.match(/class="cg-compact-axis[^"]*">([\s\S]*?)<\/span>\s*<\/span>/)![1]!;
    expect(axis).toContain('Nov 20');
    expect(axis).not.toContain('Oct 26');
    expect(axis).not.toContain('Nov 19');
  });

  it('renders the full /map/ chart with range controls, Y gridlines, and keyboard-focusable SVG', () => {
    setLocale('es');
    const { body } = render(CommunityGrowthChart, { props: { points: SERIES, variant: 'full' } });
    expect(body).toContain('data-testid="community-growth"');
    expect(body).toContain('Crecimiento de usuarios');
    expect(body).toContain('+550 en los últimos 30 días');
    expect(body).toContain('data-testid="growth-range-all"');
    expect(body).toContain('data-testid="growth-range-30d"');
    expect(body).toContain('role="slider"');
    expect(body).toContain('aria-valuetext=');
    expect(body).toContain('tabindex="0"');
  });

  it('does not duplicate the "Since" label in full mode when span is under 7 days', () => {
    setLocale('en');
    const short = [
      { date: '2026-12-05', total: 5 },
      { date: '2026-12-07', total: 12 },
    ];
    const { body } = render(CommunityGrowthChart, { props: { points: short, variant: 'full' } });
    expect(body.match(/Since Dec 2026/g)?.length).toBe(1);
    expect(body).not.toContain('data-testid="community-growth-delta"');
  });

  it('renders nothing when fewer than two points are available', () => {
    expect(render(CommunityGrowthChart, { props: { points: [], variant: 'compact' } }).body).not.toContain('<svg');
    expect(render(CommunityGrowthChart, { props: { points: [{ date: '2026-12-07', total: 5 }], variant: 'full' } }).body).not.toContain('<svg');
  });
});
