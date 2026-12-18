import { afterEach, describe, expect, it, vi } from 'vitest';
import { anthropicParams } from '../providers/anthropic';
import { openaiParams } from '../providers/openai';
import type { LlmRequest } from '../providers/types';
import { buildModel as browserBuildModel } from '../browser-provider';
import { buildModel } from '../client';
import { aiKeys } from '../keys.svelte';
import {
  AttachmentTray, AttachError, MAX_IMAGE_BYTES, MAX_IMAGE_SIDE, MAX_IMAGES_PER_MESSAGE, fittedSize, prepareImage,
  type DecodedImage, type ImageCodec,
} from '../attachments.svelte';

const KEY = 'sk-ant-test-0123456789abcdef';
const PNG = { mediaType: 'image/png' as const, data: 'iVBORw0KGgo=' };

const withImage: LlmRequest = {
  system: 'sys',
  maxTokens: 100,
  messages: [
    { role: 'user', content: 'Build this house', images: [PNG, { mediaType: 'image/jpeg', data: '/9j/4AAQ' }] },
    { role: 'assistant', content: 'Built.' },
    { role: 'user', content: 'Thicker slabs' },
  ],
};

describe('images in the provider payloads', () => {
  it('Anthropic: image blocks before the text of the turn they came with', () => {
    expect(anthropicParams(withImage).messages).toEqual([
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/png', data: PNG.data } },
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: '/9j/4AAQ' } },
          { type: 'text', text: 'Build this house' },
        ],
      },
      { role: 'assistant', content: [{ type: 'text', text: 'Built.', cache_control: { type: 'ephemeral' } }] },
      { role: 'user', content: 'Thicker slabs' },
    ]);
  });

  it('OpenAI: the text then each image as a data URL', () => {
    expect(openaiParams(withImage).messages).toEqual([
      { role: 'system', content: 'sys' },
      {
        role: 'user',
        content: [
          { type: 'text', text: 'Build this house' },
          { type: 'image_url', image_url: { url: `data:image/png;base64,${PNG.data}` } },
          { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,/9j/4AAQ' } },
        ],
      },
      { role: 'assistant', content: 'Built.' },
      { role: 'user', content: 'Thicker slabs' },
    ]);
  });
});

function sse(events: Array<Record<string, unknown>>): string {
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

function toolStream(name: string, input: unknown): Response {
  const body = sse([
    { type: 'message_start', message: { id: 'msg', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 1, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'tu', name, input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null, stop_details: null }, usage: { output_tokens: 5 } },
    { type: 'message_stop' },
  ]);
  return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
}

afterEach(() => {
  vi.unstubAllGlobals();
  aiKeys.forget('anthropic');
});

describe('a PRO build with a plan attached', () => {
  const spec = {
    axes_x: [0, 5], axes_y: [0, 4],
    levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3, columns: [[0, 0], [1, 0], [0, 1], [1, 1]], beams: [{ from: [0, 0], to: [1, 0] }, { from: [0, 1], to: [1, 1] }, { from: [0, 0], to: [0, 1] }, { from: [1, 0], to: [1, 1] }], slabs: [[0, 0]] }],
    interpretation: 'One bay, 5 × 4 m, taken from your message.',
  };

  it('sends the image with the turn, offers create_building and answers with the building', async () => {
    const bodies: Array<Record<string, unknown>> = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: unknown, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)));
      return toolStream('create_building', spec);
    }));
    const resp = await browserBuildModel({ provider: 'anthropic', apiKey: KEY }, 'the house, 5 by 4 m', 'en', '3d', undefined, undefined, undefined, undefined, undefined, { images: [PNG], pro: true });
    expect(resp.snapshot).toBeNull();
    expect((resp.building as { axesX?: number[] } | undefined)?.axesX).toEqual([0, 5]);
    expect(resp.message).toBe('One bay, 5 × 4 m, taken from your message.');
    expect(resp.changeSummary).toMatch(/^Concrete building on a grid of 2 × 2 axes, 1 storey: 4 columns, 4 beams, 1 slab\. /);
    const sent = bodies[0]!;
    expect((sent.tools as Array<{ name: string }>).map((t) => t.name)).toContain('create_building');
    expect(JSON.stringify(sent.system)).toContain('## Buildings from floor plans (PRO)');
    expect(sent.messages).toEqual([{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: PNG.data } }, { type: 'text', text: 'the house, 5 by 4 m' }] }]);
  });

  it('the legacy backend refuses images instead of dropping them', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    await expect(buildModel('a house', 'en', '3d', undefined, undefined, undefined, undefined, undefined, { images: [PNG] })).rejects.toThrow(/does not take images/);
    expect(fetch).not.toHaveBeenCalled();
  });
});

const fakeCodec = (width: number, height: number, sizes: Partial<Record<string, number>> = {}): ImageCodec & { encoded: Array<[number, number, string]> } => {
  const encoded: Array<[number, number, string]> = [];
  return {
    encoded,
    async decode() { return { width, height, source: {} as CanvasImageSource } satisfies DecodedImage; },
    async encode(_img, w, h, type) {
      encoded.push([w, h, type]);
      return new Blob([new Uint8Array(sizes[type] ?? 10)], { type });
    },
  };
};
const file = (name: string, type: string, bytes = 8) => new File([new Uint8Array(bytes)], name, { type });

describe('attachments', () => {
  it('scales the longer side to the limit and keeps the proportion', () => {
    expect(fittedSize(800, 600)).toEqual({ width: 800, height: 600, scaled: false });
    expect(fittedSize(4000, 3000)).toEqual({ width: MAX_IMAGE_SIDE, height: 1200, scaled: true });
    expect(fittedSize(1000, 5000)).toEqual({ width: 320, height: MAX_IMAGE_SIDE, scaled: true });
  });

  it('a small image goes as it is; a large one is scaled in its format, and as JPEG when still too heavy', async () => {
    const small = fakeCodec(800, 600);
    const kept = await prepareImage(file('plan.png', 'image/png', 3), small);
    expect(kept).toEqual({ name: 'plan.png', width: 800, height: 600, mediaType: 'image/png', data: 'AAAA' });
    expect(small.encoded).toEqual([]);

    const big = fakeCodec(4000, 3000);
    const scaled = await prepareImage(file('photo.webp', 'image/webp'), big);
    expect(scaled).toMatchObject({ width: 1600, height: 1200, mediaType: 'image/webp' });
    expect(big.encoded).toEqual([[1600, 1200, 'image/webp']]);

    const heavy = fakeCodec(4000, 3000, { 'image/png': MAX_IMAGE_BYTES + 1 });
    const jpeg = await prepareImage(file('scan.png', 'image/png'), heavy);
    expect(jpeg.mediaType).toBe('image/jpeg');
    expect(heavy.encoded).toEqual([[1600, 1200, 'image/png'], [1600, 1200, 'image/jpeg']]);

    await expect(prepareImage(file('x.gif', 'image/gif'), small)).rejects.toEqual(new AttachError('type'));
    const tooHeavy = fakeCodec(4000, 3000, { 'image/png': MAX_IMAGE_BYTES + 1, 'image/jpeg': MAX_IMAGE_BYTES + 1 });
    await expect(prepareImage(file('huge.png', 'image/png'), tooHeavy)).rejects.toEqual(new AttachError('tooLarge'));
  });

  it('the tray adds, refuses, removes and hands the images over once', async () => {
    const tray = new AttachmentTray(fakeCodec(100, 100));
    await tray.add([file('a.png', 'image/png'), file('notes.pdf', 'application/pdf'), file('b.jpg', 'image/jpeg')]);
    expect(tray.items.map((i) => i.name)).toEqual(['a.png', 'b.jpg']);
    expect(tray.refusal).toBe('type');
    await tray.add(Array.from({ length: MAX_IMAGES_PER_MESSAGE }, (_, k) => file(`p${k}.png`, 'image/png')));
    expect(tray.items).toHaveLength(MAX_IMAGES_PER_MESSAGE);
    expect(tray.refusal).toBe('tooMany');
    expect(tray.full).toBe(true);
    tray.remove(0);
    expect(tray.items.map((i) => i.name)).toEqual(['b.jpg', 'p0.png', 'p1.png']);
    expect(tray.refusal).toBeNull();
    const taken = tray.take();
    expect(taken.map((i) => i.name)).toEqual(['b.jpg', 'p0.png', 'p1.png']);
    expect(tray.items).toEqual([]);
    tray.refuse('unavailable');
    expect(tray.refusal).toBe('unavailable');
  });

  it('an image that cannot be decoded is refused and the others kept', async () => {
    const codec = fakeCodec(100, 100);
    codec.decode = async (f) => { if ((f as File).name === 'bad.png') throw new Error('corrupt'); return { width: 10, height: 10, source: {} as CanvasImageSource }; };
    const tray = new AttachmentTray(codec);
    await tray.add([file('bad.png', 'image/png'), file('ok.png', 'image/png')]);
    expect(tray.items.map((i) => i.name)).toEqual(['ok.png']);
    expect(tray.refusal).toBe('unreadable');
    expect(tray.pending).toBe(0);
  });
});
