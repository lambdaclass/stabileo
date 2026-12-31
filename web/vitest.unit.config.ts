import { defineConfig, mergeConfig } from 'vitest/config';
import config from './vite.config';
import { DurationSequencer } from './scripts/unit-shards';

export default mergeConfig(config, defineConfig({
  test: { sequence: { sequencer: DurationSequencer } },
}));
