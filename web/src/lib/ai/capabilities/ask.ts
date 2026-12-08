/**
 * The AI asking before it builds: what it read off a photo or plan, each value with where it came
 * from, and the few decisive data it could not read, each with options and one recommended. The
 * person confirms or corrects in one step and the AI builds from that, instead of building on a
 * guess and being corrected afterwards.
 *
 * Pure: no store.
 */
import { AiActionError } from './limits';
import { isPlainObject } from './actions';

export const ASK_TOOL = 'ask_before_building';

export const READING_SOURCES = ['written', 'measured', 'computed', 'estimated'] as const;
export type ReadingSource = (typeof READING_SOURCES)[number];

export interface ReadingItem { label: string; value: string; source: ReadingSource }
export interface AskQuestion { question: string; options: string[]; recommended: number }
export interface AskSpec { reading: ReadingItem[]; questions: AskQuestion[] }

const MAX_QUESTIONS = 4;
const MAX_READING = 40;
const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

export function parseAsk(input: unknown): AskSpec {
  const o = isPlainObject(input) ? input : {};
  const reading = (Array.isArray(o.reading) ? o.reading : []).slice(0, MAX_READING).flatMap((r): ReadingItem[] => {
    if (!isPlainObject(r)) return [];
    const label = clip(r.label, 80), value = clip(r.value, 120);
    if (!label || !value) return [];
    const source = (READING_SOURCES as readonly string[]).includes(r.source as string) ? (r.source as ReadingSource) : 'estimated';
    return [{ label, value, source }];
  });
  const questions = (Array.isArray(o.questions) ? o.questions : []).slice(0, MAX_QUESTIONS).flatMap((q): AskQuestion[] => {
    if (!isPlainObject(q)) return [];
    const question = clip(q.question, 200);
    const options = (Array.isArray(q.options) ? q.options : []).map((x) => clip(x, 100)).filter(Boolean).slice(0, 5);
    if (!question || options.length < 2) return [];
    const r = typeof q.recommended === 'number' && Number.isInteger(q.recommended) && q.recommended >= 0 && q.recommended < options.length ? q.recommended : 0;
    return [{ question, options, recommended: r }];
  });
  if (!reading.length && !questions.length) throw new AiActionError('ask_before_building needs a reading or at least one question with two options');
  return { reading, questions };
}

export function askToolDefinition(interpretation: Record<string, unknown>) {
  return {
    name: ASK_TOOL,
    description: 'Before building, show the person what you read and ask what you cannot know. Use it when images, photos or plans are attached (always, with the reading), or when the request lacks a decisive datum that has no standard default (a span, a height, how many storeys or bays, the structural system). Never ask about what has a sound default: loads, profiles, materials, supports. At most four questions, each with two to five short options and the one you recommend. When the request is complete, build instead',
    input_schema: {
      type: 'object',
      properties: {
        reading: {
          type: 'array',
          description: 'What you read off the images or plans, one dimension or fact per item',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string', description: 'What it is, e.g. "Span", "Column spacing"' },
              value: { type: 'string', description: 'With its unit, e.g. "24 m"' },
              source: { type: 'string', enum: [...READING_SOURCES], description: 'written on the drawing; measured from its scale; computed from other values; estimated by you (the person should check it)' },
            },
            required: ['label', 'value', 'source'],
          },
        },
        questions: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              question: { type: 'string' },
              options: { type: 'array', items: { type: 'string' } },
              recommended: { type: 'integer', description: 'Index of the option you recommend' },
            },
            required: ['question', 'options', 'recommended'],
          },
        },
        interpretation,
      },
      required: ['interpretation'],
    },
  };
}

/**
 * The person's answer as sent to the AI: the reading as they left it, each question with the option
 * chosen or their own words, or the AI's own recommendations when they asked it to decide.
 */
export function askAnswerPrompt(ask: AskSpec, answer: { reading: string[]; choices: string[]; decideForMe: boolean }): string {
  const lines: string[] = [];
  if (ask.reading.length) {
    lines.push('The reading, as the person confirmed or corrected it:');
    ask.reading.forEach((r, k) => {
      const now = answer.reading[k]?.trim() || r.value;
      lines.push(`- ${r.label}: ${now}${now !== r.value ? ` (corrected from ${r.value})` : ''}`);
    });
  }
  if (ask.questions.length) {
    lines.push(answer.decideForMe ? 'They asked you to decide; use the options you recommended:' : 'Their answers:');
    ask.questions.forEach((q, k) => lines.push(`- ${q.question} ${answer.decideForMe ? q.options[q.recommended] : answer.choices[k]?.trim() || q.options[q.recommended]}`));
  }
  lines.push('Build it now with this; do not ask again.');
  return lines.join('\n');
}
