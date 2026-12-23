/**
 * How well the AI reads real drawings, against what a person reads on them. It calls the model and
 * spends tokens, so it runs only on request, with an Anthropic key:
 *   STABILEO_PLAN_EVAL_KEY=… npx vitest run --project eval
 */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { readPlan } from '../../ai/browser-provider';
import { applyVisionReading, sheetFromRaster } from '../sources';
import type { RegionItem, RoomUse } from '../types';

interface EvalCase {
  file: string;
  mediaType: 'image/png' | 'image/jpeg';
  width: number;
  height: number;
  role: string;
  /** At least this many rooms found from the walls. */
  minRooms: number;
  uses: RoomUse[];
  /** Names that must be read, case and accents aside. */
  names: string[];
}

const CASES: EvalCase[] = [
  { file: '../../../../e2e/fixtures/ai/house-plans.png', mediaType: 'image/png', width: 1500, height: 660, role: 'plan', minRooms: 8, uses: ['bedroom', 'kitchen', 'bathroom', 'garage'], names: ['garage', 'kitchen', 'study'] },
];

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

for (const c of CASES) {
  it(c.file.split('/').at(-1)!, async () => {
    const data = readFileSync(new URL(c.file, import.meta.url)).toString('base64');
    const { raw, meta } = await readPlan({ provider: 'anthropic', apiKey: process.env.STABILEO_PLAN_EVAL_KEY! }, { mediaType: c.mediaType, data }, '', 'en', '');
    const sheet = applyVisionReading(sheetFromRaster(`data:${c.mediaType};base64,${data}`, c.width, c.height, c.file, 'image'), raw);
    const rooms = sheet.items.filter((i): i is RegionItem => i.kind === 'room');
    console.log(`${c.file}: ${rooms.length} rooms, scale ${sheet.scale.by ?? 'none'}, ${meta.inputTokens + meta.outputTokens} tokens; flags: ${sheet.flags.map((f) => f.text).join(' | ')}`);
    expect(sheet.role).toBe(c.role);
    expect(rooms.length).toBeGreaterThanOrEqual(c.minRooms);
    for (const u of c.uses) expect(rooms.map((r) => r.use), u).toContain(u);
    const names = rooms.map((r) => plain(r.name ?? ''));
    for (const n of c.names) expect(names.some((x) => x.includes(n)), n).toBe(true);
  });
}
