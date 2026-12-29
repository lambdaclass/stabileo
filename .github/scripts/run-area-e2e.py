"""Run selected Playwright globs without shell expansion or duration-shard overlap."""
import json
import os
from pathlib import Path
import subprocess

slow = os.environ.get('E2E_SUITE') == 'slow'
try:
    specs = json.loads(os.environ['E2E_SPECS'])
    if not isinstance(specs, list) or not specs or not all(isinstance(s, str) and s for s in specs):
        raise ValueError('empty or invalid E2E_SPECS')
except (KeyError, ValueError, TypeError):
    if not slow:
        raise
    specs = ['*.spec.ts']
matches = [sorted(Path('e2e').glob(pattern)) for pattern in specs]
files = sorted({str(p) for found in matches for p in found})
if slow and (not files or any(not found for found in matches)):
    files = sorted(str(p) for p in Path('e2e').glob('*.spec.ts'))
if not files:
    raise SystemExit('Selected E2E area has no specs; refusing a green empty run')
shard = os.environ.get('E2E_SHARD', '').strip()
if shard:
    try:
        idx_s, total_s = shard.split('/', 1)
        idx, total = int(idx_s), int(total_s)
    except ValueError as exc:
        raise SystemExit(f'invalid E2E_SHARD: {shard!r}') from exc
    if idx < 1 or total < 1 or idx > total:
        raise SystemExit(f'out-of-range E2E_SHARD: {shard!r}')
    if total > 1:
        files = files[idx - 1 :: total]
        if not files:
            raise SystemExit(0)
grep = '@slow' if slow else (r'(?=.*@smoke)(?=.*@engine)' if os.environ.get('CI_SCOPE') == 'engine' else '@smoke')
invert = 'visual baselines|@flaky|@timing' if slow else '@flaky|@timing'
subprocess.run(['npx', 'playwright', 'test', *files, '--grep', grep,
                '--grep-invert', invert], check=True)
