import { afterEach, describe, expect, it, vi } from 'vitest';
import { portal } from '../portal';

class FakeNode {
  parentNode: FakeNode | null = null;
  children: FakeNode[] = [];
  appendChild(n: FakeNode) { n.remove(); n.parentNode = this; this.children.push(n); return n; }
  remove() { if (this.parentNode) { this.parentNode.children = this.parentNode.children.filter((c) => c !== this); this.parentNode = null; } }
}

afterEach(() => vi.unstubAllGlobals());

describe('the portal action', () => {
  it('moves the node to the body, and on teardown removes it when the block that held it is already gone', () => {
    const body = new FakeNode(), home = new FakeNode(), node = new FakeNode();
    vi.stubGlobal('document', { body });
    home.appendChild(node);
    const action = portal(node as unknown as HTMLElement);
    expect(node.parentNode).toBe(body);
    action.destroy();
    expect(node.parentNode).toBeNull();
    expect(home.children).toEqual([]);
    expect(body.children).toEqual([]);
  });

  it('leaves alone a node its own block already removed', () => {
    const body = new FakeNode(), home = new FakeNode(), node = new FakeNode();
    vi.stubGlobal('document', { body });
    home.appendChild(node);
    const action = portal(node as unknown as HTMLElement);
    node.remove();
    action.destroy();
    expect(node.parentNode).toBeNull();
    expect(home.children).toEqual([]);
  });
});
