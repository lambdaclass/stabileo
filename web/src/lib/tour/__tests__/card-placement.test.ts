import { describe, it, expect } from 'vitest';
import { pickSide, placeCard, phoneCardAtTop, type Box } from '../card-placement';

const VW = 1440, VH = 900, W = 380, H = 220;
const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left))
  * Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top));

describe('where a walkthrough card goes', () => {
  it('takes the side asked for when the card fits there', () => {
    const ribbonButton: Box = { left: 600, top: 50, width: 60, height: 50 };
    expect(pickSide('bottom', ribbonButton, W, H, VW, VH)).toBe('bottom');
  });

  it('flips to the other side instead of landing on the panel it points at', () => {
    const leftPanel: Box = { left: 0, top: 115, width: 540, height: 760 };
    const side = pickSide('left', leftPanel, W, H, VW, VH);
    expect(side).toBe('right');
    const at = placeCard(side, leftPanel, W, H, VW, VH);
    expect(overlap({ left: at.x, top: at.y, width: W, height: H }, leftPanel)).toBe(0);
  });

  it('picks a side with room when neither the asked one nor its opposite has any', () => {
    const tallCentre: Box = { left: 300, top: 0, width: 840, height: VH };
    expect(['left', 'right']).toContain(pickSide('bottom', tallCentre, W, H, VW, VH));
  });

  it('stays inside the window', () => {
    const corner: Box = { left: 1400, top: 860, width: 30, height: 30 };
    const at = placeCard(pickSide('bottom', corner, W, H, VW, VH), corner, W, H, VW, VH);
    expect(at.x).toBeGreaterThanOrEqual(10);
    expect(at.x + W).toBeLessThanOrEqual(VW - 10);
    expect(at.y + H).toBeLessThanOrEqual(VH - 10);
  });

  it('on a phone, goes to the top when what it points at is in the lower half, where sheets open', () => {
    expect(phoneCardAtTop({ left: 0, top: 500, width: 390, height: 344 }, 844)).toBe(true);
    expect(phoneCardAtTop({ left: 0, top: 40, width: 390, height: 60 }, 844)).toBe(false);
    expect(phoneCardAtTop(null, 844)).toBe(false);
  });
});
