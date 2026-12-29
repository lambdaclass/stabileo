import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
from contextlib import contextmanager
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]
FLAGS = 'web/config/features.json'
LEGACY_OVERLAY = 'web/config/pro-plates-off.json'
LEGACY_PROFILES = {
    'production': {'accounts': False},
    'development': {'accounts': True},
    'test': {'accounts': True},
}
RESEARCH_WASM = 'web/public/research-wasm'
RESEARCH_BUILDER = '.github/scripts/build-research-wasm.sh'
RESEARCH_BUILD_JOBS = 2
RESEARCH_CARGO_JOBS = 2
RESEARCH_SLOW_FIRST = ('shauer-2025', 'grossman-2026', 'andreassen-2011')
# Balance two workers per runner using the build times from CI run 49277669680.
# The other shard takes the rest of the snapshot's builder list, including new bundles.
FIRST_RESEARCH_SHARD = {'shauer-2025', 'grossman-2026', 'feher-sipos-varkonyi-2026'}
RESEARCH_INPUTS = ('research', 'engine', 'web', 'Makefile', 'Cargo.toml', 'Cargo.lock', '.cargo',
                   'flake.nix', 'flake.lock', 'rust-toolchain.toml', 'scripts', '.github/scripts',
                   '.gitattributes', '.gitignore')
SOLVER_RUNTIME = ('web/src/lib/wasm/dedaliano_engine.js', 'web/src/lib/wasm/dedaliano_engine_bg.wasm')
ENGINE_INPUTS = ('engine/src', 'engine/build.rs', 'engine/Cargo.toml', 'Cargo.toml', 'Cargo.lock', 'rust-toolchain.toml', 'scripts/wasm-cached.sh',
                 RESEARCH_BUILDER, 'flake.nix', 'flake.lock')


def git(source, *args):
    return subprocess.check_output(['git', *args], cwd=source)


def trailers(source, base, key, head='HEAD'):
    values = git(source, 'log', f'--format=%(trailers:key={key},valueonly)', f'{base}..{head}')
    return set(values.decode().splitlines()) - {''}


def profiles_enable_off_switch(before, after):
    return any(not after['production'][key] and profile[key]
               and not before.get(mode, {}).get(key, False)
               for mode, profile in after.items() if mode != 'production' for key in profile)


def changed_paths(source, base, *paths):
    return set(os.fsdecode(path) for path in
               git(source, 'diff', '--name-only', '--no-renames', '-z', base, '--', *paths).split(b'\0') if path)


def production_changes(source, base, head, paths):
    declared = trailers(source, base, 'Production-Change', head)
    if not declared:
        return set()
    invalid = 'Production-Change trailers must name actual changed paths outside the legacy overlay.'
    if any(path.startswith('-') or path == LEGACY_OVERLAY for path in declared):
        raise SystemExit(invalid)

    remaining = declared.copy()
    merges = git(source, 'log', '--first-parent', '--ancestry-path', '--min-parents=2', '--max-parents=2',
                 '--format=%H %P', f'{base}..{head}')
    for parents in merges.decode().splitlines():
        merge, target, pr = parents.split()
        if pr == base:
            previously_declared = trailers(source, base, 'Production-Change', target)
            absorbed = (remaining - paths) & previously_declared
            if absorbed:
                branch_edits = changed_paths(source, f'{base}...{target}')
                upstream_edits = changed_paths(source, f'{target}...{base}')
                merge_edits = changed_paths(source, f'{base}..{merge}')
                remaining -= (absorbed & branch_edits & upstream_edits) - merge_edits
        if git(source, 'rev-list', '--max-count=1', base, '--not', target):
            continue
        incoming = trailers(source, target, 'Production-Change', pr)
        if unexplained(source, target, pr, incoming, changed_paths(source, f'{target}...{pr}')):
            raise SystemExit(invalid)
        remaining -= incoming
    if unexplained(source, base, head, remaining, paths):
        raise SystemExit(invalid)
    return declared & paths


def unexplained(source, base, head, declared, changed):
    missing = declared - changed
    return missing - absorbed_by_main(source, base, head, missing)


def is_ancestor(source, ancestor, descendant):
    return subprocess.run(['git', 'merge-base', '--is-ancestor', ancestor, descendant], cwd=source).returncode == 0


def edited_declarations(source, base, head, paths):
    log = git(source, 'log', '-z', '--format=%H %P%n%(trailers:key=Production-Change,valueonly)', f'{base}..{head}')
    commits = {}
    for record in log.decode().split('\0'):
        header, *values = record.strip('\n').splitlines() or ['']
        named = paths & set(values)
        if not named:
            continue
        commit, *parents = header.split()
        after = entries(source, commit, named)
        before = entries(source, parents[0], named) if parents else {}
        for path in named:
            if after.get(path) != before.get(path):
                commits.setdefault(path, set()).add(commit)
    return commits


def entries(source, commit, paths):
    listing = git(source, 'ls-tree', '-z', commit, '--', *(f':(literal){path}' for path in paths))
    return {os.fsdecode(path): meta for meta, _, path in
            (record.partition(b'\t') for record in listing.split(b'\0') if record)
            if meta.split()[1] != b'tree'}


def merge_base(source, ours, theirs):
    bases = git(source, 'merge-base', '--all', ours, theirs).decode().split()
    if len(bases) != 2:
        return bases[0] if len(bases) == 1 else None
    merged = subprocess.run(['git', 'merge-tree', '--write-tree', '--no-messages', *bases],
                            cwd=source, stdout=subprocess.PIPE)
    if merged.returncode not in (0, 1):
        raise RuntimeError(f'Production parity could not synthesize the merge base of {ours} and {theirs}')
    return merged.stdout.split(b'\n', 1)[0].decode()


def absorbed_by_main(source, base, head, candidates):
    if not candidates:
        return set()
    declared_in = edited_declarations(source, base, head, candidates)
    absorbed = set()
    merges = git(source, 'log', '--first-parent', '--min-parents=2', '--max-parents=2',
                 '--format=%H %P', f'{base}..{head}')
    for merge, branch, main in (line.split() for line in merges.decode().splitlines()):
        pending = candidates - absorbed
        common = merge_base(source, branch, main) if pending and is_ancestor(source, main, base) else None
        if common is None:
            continue
        ancestor, ours, theirs, merged = (entries(source, commit, pending) for commit in (common, branch, main, merge))
        for path in pending:
            if (ancestor.get(path) != ours.get(path) and ancestor.get(path) != theirs.get(path)
                    and merged.get(path) == theirs.get(path)
                    and any(is_ancestor(source, commit, branch) for commit in declared_in.get(path, ()))):
                absorbed.add(path)
    return absorbed


def snapshot(source, base, target, intended):
    objects = git(source, 'rev-list', '--objects', '--no-object-names', '--missing=print', f'{base}^{{tree}}')
    missing = [line[1:] for line in objects.splitlines() if line.startswith(b'?')]
    if missing:
        fetched = subprocess.run(['git', 'cat-file', '--batch-check=%(objectname) %(objecttype)'],
                                 cwd=source, input=b'\n'.join(missing) + b'\n', stdout=subprocess.PIPE)
        if fetched.returncode or fetched.stdout.splitlines() != [oid + b' blob' for oid in missing]:
            raise RuntimeError(f'Production parity could not fetch all tracked blobs for {base}')
    subprocess.run(['git', 'clone', '--quiet', '--shared', '--no-checkout', str(source), str(target)], check=True)
    subprocess.run(['git', 'checkout', '--quiet', '--detach', base], cwd=target, check=True)
    if intended:
        patch = git(source, 'diff', '--binary', base, '--', *(f':(literal){p}' for p in sorted(intended)))
        subprocess.run(['git', 'apply', '--index', '--binary', '-'], cwd=target, input=patch, check=True)


def digest(path):
    with path.open('rb') as source:
        return hashlib.file_digest(source, 'sha256').digest()


def file_inventory(directory):
    return {path.relative_to(directory).as_posix(): digest(path)
            for path in directory.rglob('*') if path.is_file()}


def inventory(directory):
    files = file_inventory(directory)
    if 'index.html' not in files:
        raise RuntimeError(f'Production build at {directory} did not emit index.html')
    return files


def differences(reference, candidate):
    return sorted(path for path in reference.keys() | candidate.keys() if reference.get(path) != candidate.get(path))


def research_inputs(checkout, tree):
    entries = subprocess.check_output(
        ['git', 'ls-tree', '-r', '-z', tree, '--', *RESEARCH_INPUTS], cwd=checkout)
    return hashlib.sha256(entries).hexdigest()


def research_sides(source, base, head):
    if research_inputs(source, base) == research_inputs(source, head):
        return ['reference']
    return ['reference', 'candidate']


def research_key(checkout, base, head):
    tree = subprocess.check_output(['git', 'write-tree'], cwd=checkout).decode().strip()
    return {'base': base, 'head': head, 'inputs': research_inputs(checkout, tree)}


def research_checksums(directory):
    return {name: checksum.hex() for name, checksum in file_inventory(directory).items()}


def stage_research(output, artifact, key):
    files = research_checksums(output)
    if not files and key.get('bundles') != []:
        raise RuntimeError(f'Production parity research build at {output} did not emit any files')
    artifact.mkdir()
    if files:
        shutil.copytree(output, artifact / 'assets')
    (artifact / 'manifest.json').write_text(json.dumps({'snapshot': key, 'files': files}, sort_keys=True))


def verified_research_assets(artifact, key):
    try:
        manifest = json.loads((artifact / 'manifest.json').read_text())
    except (OSError, ValueError) as error:
        raise RuntimeError(f'Invalid production parity research artifact manifest at {artifact}') from error
    if not isinstance(manifest, dict) or manifest.get('snapshot') != key:
        raise RuntimeError(f'Production parity research artifact {artifact} has the wrong snapshot inputs')
    assets = artifact / 'assets'
    files = research_checksums(assets)
    expect_files = key.get('bundles') != []
    if files != manifest.get('files') or bool(files) != expect_files:
        raise RuntimeError(f'Production parity research artifact {artifact} has incomplete or modified contents')
    return assets, files


def restore_research(artifact, output, key, bundles=None):
    if (artifact / 'manifest.json').is_file():
        assets, _ = verified_research_assets(artifact, key)
        shutil.copytree(assets, output)
        return
    # A one-bundle snapshot still needs a verified manifest for the idle runner.
    if not bundles:
        raise RuntimeError('Cannot verify research shards without the snapshot bundle list')
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as directory:
        merged = Path(directory) / 'merged'
        seen = set()
        for shard in (1, 2):
            expected = {**key, 'shard': shard, 'bundles': shard_bundles(bundles, shard)}
            assets, files = verified_research_assets(artifact / str(shard), expected)
            shared = seen.intersection(files)
            if shared:
                raise RuntimeError(f'Overlapping production parity research outputs: {sorted(shared)}')
            seen.update(files)
            if files:
                shutil.copytree(assets, merged, dirs_exist_ok=True)
        merged.rename(output)


def wasm_environment(checkout, env):
    wasm_env = {**env, 'STABILEO_GIT_COMMIT': env['GITHUB_SHA'], 'STABILEO_WASM_CACHE': '0',
                'CARGO_TARGET_DIR': str(checkout / 'target')}
    for key in ('MAKEFLAGS', 'MFLAGS', 'MAKEOVERRIDES'):
        wasm_env.pop(key, None)
    return wasm_env


def prepare_web(checkout):
    web = checkout / 'web'
    if (ROOT / 'web/package-lock.json').read_bytes() == (web / 'package-lock.json').read_bytes():
        (web / 'node_modules').symlink_to(ROOT / 'web/node_modules', target_is_directory=True)
    else:
        subprocess.run(['make', 'web.deps', 'NIX_RUN='], cwd=checkout, check=True)


def research_bundles(listing):
    return sorted((line.split()[0] for line in listing.splitlines()),
                  key=lambda name: (RESEARCH_SLOW_FIRST + (name,)).index(name))


def listed_research_bundles(checkout):
    builder = str(checkout / RESEARCH_BUILDER)
    listed = subprocess.run([builder, '--list'], cwd=checkout, capture_output=True, text=True, check=True).stdout
    bundles = research_bundles(listed)
    if not bundles:
        raise RuntimeError(f'Production parity research builder at {builder} lists no bundles')
    return bundles


def shard_bundles(bundles, shard):
    first = [name for name in bundles if name in FIRST_RESEARCH_SHARD]
    rest = [name for name in bundles if name not in FIRST_RESEARCH_SHARD]
    if not first or not rest:
        # Older snapshots and renamed bundles may not match the timed partition.
        return bundles[shard - 1::2]
    return first if shard == 1 else rest


def build_research(checkout, wasm_env, shard=None):
    builder = str(checkout / RESEARCH_BUILDER)
    bundles = listed_research_bundles(checkout)
    if shard is not None:
        bundles = shard_bundles(bundles, shard)
    env = {key: value for key, value in wasm_env.items() if key != 'GITHUB_OUTPUT'}
    env |= {'RESEARCH_SKIP_VIEWER': '0', 'CARGO_BUILD_JOBS': str(RESEARCH_CARGO_JOBS)}

    def one(name):
        return subprocess.run([builder, name], cwd=checkout, env=env, stdout=subprocess.PIPE,
                              stderr=subprocess.STDOUT, text=True)

    failed = []
    with ThreadPoolExecutor(RESEARCH_BUILD_JOBS) as pool:
        running = {pool.submit(one, name): name for name in bundles}
        for done in as_completed(running):
            result = done.result()
            print(result.stdout, end='', flush=True)
            if result.returncode:
                failed.append(running[done])
    if failed:
        raise RuntimeError('Production parity research build failed for: ' + ', '.join(sorted(failed)))
    return bundles


def build(source, checkout, env, research=None):
    wasm_env = wasm_environment(checkout, env)
    subprocess.run(['make', 'wasm'], cwd=checkout, env=wasm_env, check=True)
    runtime = {}
    for name in SOLVER_RUNTIME:
        artifact = checkout / name
        if not artifact.is_file() or artifact.stat().st_size == 0:
            raise RuntimeError(f'WASM build at {checkout} did not emit {name}')
        runtime[name] = digest(artifact)

    prepare_web(checkout)
    if research is None:
        build_research(checkout, wasm_env)
    else:
        artifact, identity = research
        restore_research(artifact, checkout / RESEARCH_WASM, identity, listed_research_bundles(checkout))
    web = checkout / 'web'
    subprocess.run(['npm', 'run', 'build'], cwd=web,
                   env={**env, 'GIT_DIR': str(checkout / '.git'), 'GIT_WORK_TREE': str(checkout)}, check=True)
    site = {f'web/dist/{name}': checksum for name, checksum in inventory(web / 'dist').items()}
    return runtime | site


def parse_feature_profiles(contents):
    profiles = json.loads(contents)
    if not isinstance(profiles, dict) or not isinstance(profiles.get('production'), dict):
        raise ValueError(f'{FLAGS} must contain a production profile')
    for mode, profile in profiles.items():
        if (not isinstance(profile, dict) or profile.keys() != profiles['production'].keys()
                or any(not isinstance(flag, bool) for flag in profile.values())):
            raise ValueError(f'{FLAGS}: invalid feature switches in {mode}')
    return profiles


def legacy_feature_profiles(source, revision):
    if git(source, 'log', '-1', '--format=%H', revision, '--', FLAGS):
        raise FileNotFoundError(f'{FLAGS} is missing from a revision that already used it: {revision}')
    return LEGACY_PROFILES


def parity_required(source, base, paths):
    if git(source, 'ls-tree', base, '--', FLAGS):
        before = parse_feature_profiles(git(source, 'show', f'{base}:{FLAGS}'))
    else:
        before = legacy_feature_profiles(source, base)
    manifest = source / FLAGS
    try:
        contents = manifest.read_bytes()
    except FileNotFoundError:
        if manifest.is_symlink():
            raise
        after = legacy_feature_profiles(source, 'HEAD')
    else:
        after = parse_feature_profiles(contents)
    return ('required' in trailers(source, base, 'Production-Parity') or LEGACY_OVERLAY in paths
            or profiles_enable_off_switch(before, after))


def snapshot_side(source, side, checkout, head, base, intended):
    if side == 'reference':
        snapshot(source, base, checkout, intended)
    else:
        snapshot(source, head, checkout, changed_paths(source, head))


def build_side(source, side, checkout, head, base, intended, env, research_artifact=None):
    started = time.monotonic()
    snapshot_side(source, side, checkout, head, base, intended)
    research = None
    if research_artifact is not None:
        research = (research_artifact, research_key(checkout, base, head))
    result = build(source, checkout, env, research)
    print(f'Production parity: {side} built and inventoried in {time.monotonic() - started:.1f}s', flush=True)
    return result


def write_inventory(path, side, head, base, files):
    path.write_text(json.dumps({
        'side': side, 'head': head, 'base': base,
        'files': {name: checksum.hex() for name, checksum in files.items()},
    }, sort_keys=True))


def read_inventory(path, side, head, base):
    try:
        data = json.loads(path.read_text())
        if (data['side'], data['head'], data['base']) != (side, head, base):
            raise ValueError('wrong snapshot identity')
        files = {name: bytes.fromhex(checksum) for name, checksum in data['files'].items()}
        if not {*SOLVER_RUNTIME, 'web/dist/index.html'} <= files.keys() or any(len(digest) != 32 for digest in files.values()):
            raise ValueError('missing outputs or invalid checksums')
    except (OSError, ValueError, AttributeError, KeyError, TypeError) as error:
        raise RuntimeError(f'Invalid production parity inventory {path}: {error}') from error
    return files


def compare(reference, candidate, base):
    changed = differences(reference, candidate)
    if changed:
        artifacts = '\n  '.join(changed[:20])
        raise SystemExit(f'Switch-off production differs from {base[:12]} plus declared production changes '
                         f'({len(changed)} output files):\n  {artifacts}\n'
                         'Keep feature-only changes behind the switch and declare intentional production paths with '
                         'Production-Change trailers.')
    print(f'Production parity: all built files match {base[:12]} plus declared production changes.')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('base', nargs='?')
    parser.add_argument('--candidate')
    parser.add_argument('--required', action='store_true')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--plan', action='store_true')
    mode.add_argument('--plan-research', action='store_true')
    mode.add_argument('--side', choices=('reference', 'candidate'))
    mode.add_argument('--compare', type=Path)
    parser.add_argument('--inventory', type=Path)
    parser.add_argument('--scratch', type=Path)
    parser.add_argument('--research-out', type=Path)
    parser.add_argument('--research-shard', type=int, choices=(1, 2))
    parser.add_argument('--research-in', type=Path)
    args = parser.parse_args()
    if args.side and bool(args.inventory) == bool(args.research_out):
        parser.error('--side requires exactly one of --inventory or --research-out')
    if not args.side and any((args.inventory, args.research_out, args.scratch, args.research_in)):
        parser.error('--inventory, --research-out, --research-in and --scratch require --side')
    if args.research_in and not args.inventory:
        parser.error('--research-in requires --inventory')
    if args.research_shard and not args.research_out:
        parser.error('--research-shard requires --research-out')

    with candidate_source(args.candidate) as source:
        check(args, source)


@contextmanager
def candidate_source(candidate):
    if candidate is None:
        yield ROOT
        return

    with tempfile.TemporaryDirectory(prefix='.production-parity-', dir=ROOT) as directory:
        source = Path(directory) / 'candidate'
        git(ROOT, 'worktree', 'add', '--quiet', '--detach', str(source), candidate)
        try:
            yield source
        finally:
            git(ROOT, 'worktree', 'remove', str(source))


def check(args, source):
    head = git(source, 'rev-parse', 'HEAD').decode().strip()
    if args.candidate is None or args.base is None:
        base = git(source, 'merge-base', args.base or 'origin/main', head).decode().strip()
    else:
        base = git(source, 'rev-parse', '--verify', f'{args.base}^{{commit}}').decode().strip()
    paths = changed_paths(source, base)
    required = parity_required(source, base, paths) or args.required
    if args.plan:
        print(str(required).lower())
        return
    if not required:
        if args.side or args.compare:
            raise SystemExit('Production parity was scheduled without an active switch-off check.')
        print('Production parity: no switch-only changes declared and no newly enabled off switch.')
        return
    if args.plan_research:
        print(json.dumps(research_sides(source, base, head)))
        return
    if args.compare:
        compare(read_inventory(args.compare / 'reference.json', 'reference', head, base),
                read_inventory(args.compare / 'candidate.json', 'candidate', head, base), base)
        return

    intended = production_changes(source, base, head, paths)
    engine_paths = changed_paths(source, base, *ENGINE_INPUTS) - intended
    engine_paths -= changed_paths(source, base, 'engine/src', 'engine/Cargo.toml')
    if engine_paths:
        raise SystemExit('Switch-off production engine inputs differ from the reference:\n  ' + '\n  '.join(sorted(engine_paths)))
    timestamp = int(git(source, 'show', '-s', '--format=%ct', head))
    date = datetime.fromtimestamp(timestamp, timezone.utc).date().isoformat()
    env = {**os.environ, 'GITHUB_SHA': head, 'PRERENDER_GITHUB_STARS': 'none', 'PRERENDER_BUILD_DATE': date}
    for key in ('VITE_E2E', 'VITE_APP_TYPE', 'STABILEO_E2E_PROFILE', 'PRERENDER_ONLY', 'PRERENDER_OUT'):
        env.pop(key, None)

    def run(directory):
        checkout = directory / 'checkout'
        if args.research_out:
            started = time.monotonic()
            snapshot_side(source, args.side, checkout, head, base, intended)
            key = research_key(checkout, base, head)
            prepare_web(checkout)
            bundles = build_research(checkout, wasm_environment(checkout, env), args.research_shard)
            if args.research_shard:
                key.update(shard=args.research_shard, bundles=bundles)
            stage_research(checkout / RESEARCH_WASM, args.research_out, key)
            print(f'Production parity: {args.side} research assets built in {time.monotonic() - started:.1f}s',
                  flush=True)
        elif args.side:
            write_inventory(args.inventory, args.side, head, base,
                            build_side(source, args.side, checkout, head, base, intended, env, args.research_in))
        else:
            reference = build_side(source, 'reference', checkout, head, base, intended, env)
            shutil.rmtree(checkout)
            candidate = build_side(source, 'candidate', checkout, head, base, intended, env)
            compare(reference, candidate, base)

    if args.scratch:
        directory = args.scratch.resolve()
        directory.mkdir()
        try:
            run(directory)
        finally:
            shutil.rmtree(directory)
    else:
        with tempfile.TemporaryDirectory(prefix='.production-parity-', dir=ROOT) as directory:
            run(Path(directory))


if __name__ == '__main__':
    main()
