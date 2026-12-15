import { MessageChannel } from 'node:worker_threads';
import { afterAll, expect, it } from 'vitest';

const channel = new MessageChannel();
let received = false;
channel.port2.on('message', () => { received = true; });
afterAll(() => channel.port1.close());

it('posts a reply that only a worker event-loop turn can deliver', () => {
  channel.port1.postMessage('reply');
  expect(received).toBe(false);
});

it('reads the reply before the next synchronous test starts', () => {
  expect(received).toBe(true);
});
