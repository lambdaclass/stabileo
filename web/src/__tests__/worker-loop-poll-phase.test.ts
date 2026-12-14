import { MessageChannel } from 'node:worker_threads';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const rounds = 200;

function pollPhaseRounds(openChannels: () => { reply: MessageChannel; trigger: MessageChannel }) {
  let channels: { reply: MessageChannel; trigger: MessageChannel };
  let received = 0;
  beforeAll(() => {
    channels = openChannels();
    channels.reply.port2.on('message', () => { received += 1; });
  });
  afterAll(() => {
    channels.reply.port1.close();
    channels.trigger.port1.close();
  });

  function pollPhaseTurn() {
    return new Promise<void>((resolve) => {
      channels.trigger.port2.once('message', () => resolve());
      channels.trigger.port1.postMessage('turn');
    });
  }

  for (let round = 0; round < rounds; round += 1) {
    it(`posts reply ${round} from a port callback`, async () => {
      await pollPhaseTurn();
      channels.reply.port1.postMessage(round);
      expect(received).toBe(round);
    });

    it(`reads reply ${round} before the next synchronous test starts`, () => {
      expect(received).toBe(round + 1);
    });
  }
}

const atImport = { reply: new MessageChannel(), trigger: new MessageChannel() };

describe('ports opened when the file is imported', () => {
  pollPhaseRounds(() => atImport);
});

describe('ports opened after the setup files ran', () => {
  pollPhaseRounds(() => ({ reply: new MessageChannel(), trigger: new MessageChannel() }));
});
