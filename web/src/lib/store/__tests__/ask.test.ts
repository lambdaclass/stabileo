import { afterEach, expect, it } from 'vitest';
import { ask, asked } from '../ask.svelte';

afterEach(() => asked.current?.answer(false));

it('waits for the answer and closes with it', async () => {
  const yes = ask('Delete it?', { yes: 'Delete', danger: true });
  expect(asked.current).toMatchObject({ message: 'Delete it?', yes: 'Delete', danger: true });
  asked.current!.answer(true);
  expect(await yes).toBe(true);
  expect(asked.current).toBeNull();

  const no = ask('Delete it?');
  asked.current!.answer(false);
  expect(await no).toBe(false);
});

it('a second question answers the first with no, so nothing is done that was not agreed to', async () => {
  const first = ask('First');
  const second = ask('Second');
  expect(await first).toBe(false);
  expect(asked.current?.message).toBe('Second');
  asked.current!.answer(true);
  expect(await second).toBe(true);
});
