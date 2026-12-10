import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs } from '../production-health.mjs';

test('two sites each with --api', () => {
  const argv = [
    'https://stabileo.com',
    '--api', 'https://api.stabileo.com',
    'https://staging.stabileo.com',
    '--api', 'https://api.staging.stabileo.com',
  ];
  assert.deepEqual(parseArgs(argv), [
    { site: 'https://stabileo.com', api: 'https://api.stabileo.com' },
    { site: 'https://staging.stabileo.com', api: 'https://api.staging.stabileo.com' },
  ]);
});

test('a site without --api uses itself as the API base', () => {
  const argv = [
    'https://stabileo.com',
    'https://staging.stabileo.com',
    '--api', 'https://api.staging.stabileo.com',
  ];
  assert.deepEqual(parseArgs(argv), [
    { site: 'https://stabileo.com', api: 'https://stabileo.com' },
    { site: 'https://staging.stabileo.com', api: 'https://api.staging.stabileo.com' },
  ]);
});

test('--api before any site is an error', () => {
  assert.throws(() => parseArgs(['--api', 'https://api.stabileo.com', 'https://stabileo.com']));
});

test('trailing --api without a value is an error', () => {
  assert.throws(() => parseArgs(['https://stabileo.com', '--api']));
});
