import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import { commonLabel, commonOfShape } from '../../lib/data/common-concrete-sections';
import CommonSizes from '../CommonSizes.svelte';
import BuiltSectionPanel from '../pro/section/BuiltSectionPanel.svelte';

const buttons = (html: string) => [...html.matchAll(/<button[^>]*aria-pressed="(true|false)"[^>]*>([^<]+)<\/button>/g)].map(([, on, label]) => ({ on: on === 'true', label }));
const nothing = () => {};

describe('the concrete sections offered ready-made', () => {
  it('are the sizes of the shape chosen, the one in use marked', () => {
    const shown = buttons(render(CommonSizes, { props: { shape: 'concrete-rect', values: { b: 0.3, h: 0.5 }, onpick: nothing } }).body);
    expect(shown.map((b) => b.label)).toEqual(commonOfShape('concrete-rect').map(commonLabel));
    expect(shown.filter((b) => b.on).map((b) => b.label)).toEqual(['30×50']);
  });
  it('are not there for a shape that has none', () => {
    expect(render(CommonSizes, { props: { shape: 'I-custom', values: {}, onpick: nothing } }).body).not.toContain('button');
  });
  it('are in PRO\'s form of a concrete shape', () => {
    const { body } = render(BuiltSectionPanel, { props: { onDraft: nothing, initial: { shapeType: 'concrete-square', params: { a: 0.45 } } } });
    expect(buttons(body).filter((b) => b.on).map((b) => b.label)).toEqual(['45×45']);
  });
});
