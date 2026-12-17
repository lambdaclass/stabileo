from contextlib import redirect_stdout
from hashlib import sha256
import importlib.util
import io
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

SCRIPT = Path(__file__).resolve().parents[1] / 'check-production-parity.py'
SPEC = importlib.util.spec_from_file_location('production_parity', SCRIPT)
parity = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(parity)

SOLVER_RECIPE = (
    'wasm:\n'
    '\tmkdir -p web/src/lib/wasm\n'
    '\tprintf glue > web/src/lib/wasm/dedaliano_engine.js\n'
    '\tprintf legacy > web/src/lib/wasm/dedaliano_engine_bg.wasm\n'
)


def research_builder(repo, bundles=('none',)):
    builder = repo / parity.RESEARCH_BUILDER
    builder.parent.mkdir(parents=True, exist_ok=True)
    listing = ''.join(f'echo "{name} research/{name}/build.sh research/{name}/Cargo.toml"\n' for name in bundles)
    builder.write_text('#!/usr/bin/env bash\nset -e\n'
                       f'if [[ $1 == --list ]]; then\n{listing}exit 0\nfi\n'
                       'for name in "$@"; do [[ $name == none ]] || make --assume-old=web.deps "research-$name"; done\n')
    builder.chmod(0o755)


class ProductionParity(unittest.TestCase):
    def test_only_new_opt_ins_trigger_parity_automatically(self):
        off = {'production': {'example': False}, 'test': {'example': False}}
        on = {'production': {'example': False}, 'test': {'example': True}}
        production = {'production': {'example': True}, 'test': {'example': True}}
        self.assertTrue(parity.profiles_enable_off_switch(off, on))
        self.assertTrue(parity.profiles_enable_off_switch({}, on))
        self.assertFalse(parity.profiles_enable_off_switch(on, on))
        self.assertFalse(parity.profiles_enable_off_switch(off, production))

    def test_plan_from_before_the_feature_manifest(self):
        with tempfile.TemporaryDirectory(dir=parity.ROOT) as directory:
            repo = Path(directory)
            def git(*args):
                return parity.git(repo, *args).decode().strip()

            git('init', '--quiet')
            git('config', 'user.name', 'Production parity fixture')
            git('config', 'user.email', 'parity@example.invalid')
            web = repo / 'web'
            web.mkdir()
            page = web / 'page'
            page.write_text('old page')
            git('add', '.')
            git('commit', '-qm', 'Before the feature manifest')
            base = git('rev-parse', 'HEAD')
            page.write_text('new page')
            git('commit', '-qam', 'Ordinary web change')

            def plan(*args, reference=None):
                output = io.StringIO()
                with patch.object(parity, 'ROOT', repo), redirect_stdout(output), patch(
                        'sys.argv', [str(SCRIPT), reference or base, '--plan', *args]):
                    parity.main()
                return output.getvalue()

            flags = repo / parity.FLAGS
            flags.parent.mkdir()
            overlay = repo / parity.LEGACY_OVERLAY
            overlay.write_text('{}')
            git('add', parity.LEGACY_OVERLAY)
            self.assertEqual(plan(), 'true\n')
            git('restore', '--staged', parity.LEGACY_OVERLAY)
            overlay.unlink()
            git('switch', '-qc', 'legacy-triggers')
            git('commit', '--allow-empty', '-qm', 'Require a legacy comparison', '-m', 'Production-Parity: required')
            self.assertEqual(plan('--candidate', 'HEAD'), 'true\n')
            git('switch', '-q', '-')
            for name, manifest, expected in [
                ('ordinary web change', None, 'false'),
                ('legacy account defaults', {'production': {'accounts': False},
                                             'test': {'accounts': True}, 'development': {'accounts': True}}, 'false'),
                ('new opt-in', {'production': {'example': False}, 'test': {'example': True}}, 'true'),
                ('production feature', {'production': {'example': True}, 'test': {'example': True}}, 'false'),
            ]:
                if manifest is not None:
                    flags.write_text(json.dumps(manifest))
                    git('add', parity.FLAGS)
                    git('commit', '-qm', name)
                if name == 'legacy account defaults':
                    self.assertEqual(plan('--candidate', base, reference=git('rev-parse', 'HEAD')), 'false\n')
                for args in [(), ('--candidate', 'HEAD')]:
                    with self.subTest(change=name, args=args):
                        self.assertEqual(plan(*args), expected + '\n')

            flags.write_text('{"production":{"example":false},"test":{"example":"false"}}')
            with self.assertRaisesRegex(ValueError, 'invalid feature switches'):
                plan()
            flags.unlink()
            with self.assertRaises(FileNotFoundError):
                plan()
            flags.write_text('{')
            with self.assertRaises(json.JSONDecodeError):
                plan()
            git('commit', '-qam', 'Malformed historical manifest')
            base = git('rev-parse', 'HEAD')
            flags.write_text('{"production":{},"test":{}}')
            with self.assertRaises(json.JSONDecodeError):
                plan()

            git('rm', '--cached', parity.FLAGS)
            flags.unlink()
            git('commit', '-qm', 'Remove an established manifest')
            with self.assertRaises(FileNotFoundError):
                plan('--candidate', 'HEAD', reference='HEAD~2')
            with self.assertRaises(FileNotFoundError):
                plan(reference='HEAD')

    def test_reference_follows_new_base_and_replays_only_intended_paths(self):
        with tempfile.TemporaryDirectory(dir=parity.ROOT) as directory:
            repo = Path(directory)
            def git(*args):
                return subprocess.check_output(['git', '-C', str(repo), *args], stderr=subprocess.PIPE).decode().strip()

            git('init', '--quiet')
            git('config', 'user.name', 'Production parity fixture')
            git('config', 'user.email', 'parity@example.invalid')
            new_main = repo / 'inherited-source.js'
            new_main.write_text('base')
            carried = repo / 'intentional-source.js'
            carried.write_text('before')
            git('add', '.')
            git('commit', '--quiet', '-m', 'Add published sources')
            new_main.write_text('current main')
            git('add', '.')
            git('commit', '--quiet', '-m', 'Move main')
            base = git('rev-parse', 'HEAD')
            carried.write_text('intended')
            new_main.write_text('leaked')
            added = repo / 'new-dependency.js'
            added.write_text('unintended')
            git('add', '.')
            reference = repo / 'reference'
            parity.snapshot(repo, base, reference, {carried.name})
            self.assertEqual((reference / new_main.name).read_text(), 'current main')
            self.assertEqual((reference / carried.name).read_text(), 'intended')
            self.assertFalse((reference / added.name).exists())

    def test_build_reads_its_checkout_history(self):
        with tempfile.TemporaryDirectory(dir=parity.ROOT) as directory:
            repo = Path(directory)
            web = repo / 'web'
            web.mkdir()
            (web / 'package.json').write_text('{"scripts":{"build":"node build.cjs"}}')
            (web / 'package-lock.json').write_text('{}')
            (repo / 'Makefile').write_text(SOLVER_RECIPE)
            research_builder(repo)
            (web / 'build.cjs').write_text(
                'const fs = require("node:fs");\n'
                'const { execFileSync } = require("node:child_process");\n'
                'const value = execFileSync("git", ["show", "HEAD:reference.txt"]);\n'
                'fs.mkdirSync("dist");\n'
                'fs.writeFileSync("dist/index.html", value);\n'
            )

            def git(*args):
                return subprocess.check_output(['git', *args], cwd=repo, text=True).strip()

            git('init', '--quiet')
            git('config', 'user.name', 'Production parity fixture')
            git('config', 'user.email', 'parity@example.invalid')
            path = repo / 'reference.txt'
            path.write_text('published')
            git('add', '.')
            git('commit', '--quiet', '-m', 'Published reference')
            base = git('rev-parse', 'HEAD')
            path.write_text('candidate')
            git('add', '.')
            git('commit', '--quiet', '-m', 'Candidate history')
            head = git('rev-parse', 'HEAD')
            with patch.object(parity, 'ROOT', repo):
                for rev, expected in [(base, 'published'), (head, 'candidate')]:
                    with self.subTest(revision=rev):
                        checkout = repo / rev
                        parity.snapshot(repo, rev, checkout, set())
                        parity.build(repo, checkout, {**parity.os.environ, 'GITHUB_SHA': base})
                        self.assertEqual((checkout / 'web/dist/index.html').read_text(), expected)

    def test_reference_materializes_base_only_blobs_from_a_partial_clone(self):
        with tempfile.TemporaryDirectory(dir=parity.ROOT) as directory:
            fixture = Path(directory)
            upstream = fixture / 'upstream'
            upstream.mkdir()
            repo = fixture / 'ci-checkout'

            def git(checkout, *args):
                return subprocess.check_output(['git', '-C', str(checkout), *args]).decode().strip()

            git(upstream, 'init', '--quiet')
            git(upstream, 'config', 'user.name', 'Production parity fixture')
            git(upstream, 'config', 'user.email', 'parity@example.invalid')
            git(upstream, 'config', 'uploadpack.allowFilter', 'true')
            git(upstream, 'config', 'uploadpack.allowAnySHA1InWant', 'true')
            (upstream / 'Makefile').write_text(SOLVER_RECIPE)
            (upstream / 'intended.bin').write_bytes(b'\x00\xff')
            git(upstream, 'add', '.')
            git(upstream, 'commit', '--quiet', '-m', 'Published reference')
            base = git(upstream, 'rev-parse', 'HEAD')
            base_recipe = git(upstream, 'rev-parse', 'HEAD:Makefile')
            (upstream / 'Makefile').write_text(SOLVER_RECIPE.replace('printf legacy', 'printf changed'))
            (upstream / 'intended.bin').write_bytes(b'\x00\xfe')
            git(upstream, 'add', '.')
            git(upstream, 'commit', '--quiet', '-m', 'Change the candidate recipe and asset')

            git(upstream, 'clone', '--quiet', '--filter=blob:none', upstream.as_uri(), str(repo))
            self.assertIn(f'?{base_recipe}', git(repo, 'rev-list', '--objects', '--missing=print', base).splitlines())
            reference = fixture / 'reference'
            git(repo, 'remote', 'set-url', 'origin', (fixture / 'unavailable').as_uri())
            with self.assertRaisesRegex(RuntimeError, 'could not fetch all tracked blobs'):
                parity.snapshot(repo, base, reference, {'intended.bin'})
            self.assertFalse(reference.exists())

            git(repo, 'remote', 'set-url', 'origin', upstream.as_uri())
            parity.snapshot(repo, base, reference, {'intended.bin'})
            self.assertEqual(git(reference, 'rev-parse', 'HEAD'), base)
            self.assertEqual((reference / 'Makefile').read_text(), SOLVER_RECIPE)
            self.assertEqual((reference / 'intended.bin').read_bytes(), b'\x00\xfe')
            self.assertEqual(git(reference, 'diff', '--cached', '--name-only'), 'intended.bin')
            self.assertEqual(git(repo, 'status', '--porcelain'), '')

    def test_outputs_detect_binary_changes_additions_and_removals(self):
        with tempfile.TemporaryDirectory(dir=parity.ROOT) as directory:
            expected, actual = (Path(directory) / name for name in ('expected', 'actual'))
            for output in (expected, actual):
                output.mkdir()
                (output / 'index.html').write_text('same')
                (output / 'assets').mkdir()
                (output / 'assets' / 'new-unpinned.wasm').write_bytes(b'\x00\xff')
            self.assertEqual(parity.differences(parity.inventory(expected), parity.inventory(actual)), [])
            (actual / 'assets' / 'new-unpinned.wasm').write_bytes(b'\x00\xfe')
            (actual / 'new.css').write_text('new')
            (expected / 'old.svg').write_text('old')
            self.assertEqual(parity.differences(parity.inventory(expected), parity.inventory(actual)),
                             ['assets/new-unpinned.wasm', 'new.css', 'old.svg'])

    def test_gate_rejects_a_new_production_dependency_and_accepts_the_gated_equivalent(self):
        with tempfile.TemporaryDirectory(dir=parity.ROOT) as directory:
            repo = Path(directory)
            web = repo / 'web'
            (web / 'config').mkdir(parents=True)
            (web / 'package.json').write_text('{"scripts":{"build":"node build.cjs"}}')
            (web / 'package-lock.json').write_text('{}')
            (repo / parity.FLAGS).write_text('{"production":{"newFeature":false},"test":{"newFeature":false}}')
            (repo / 'Makefile').write_text(SOLVER_RECIPE)
            research_builder(repo)
            (web / 'build.cjs').write_text(
                'const fs = require("node:fs");\n'
                'const { execFileSync } = require("node:child_process");\n'
                'const path = require("node:path");\n'
                'const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();\n'
                'if (root !== path.dirname(process.cwd())) throw Error("wrong Git source root");\n'
                'fs.mkdirSync("dist");\n'
                'fs.writeFileSync("dist/index.html", "legacy");\n'
            )
            def git(*args):
                subprocess.run(['git', *args], cwd=repo, check=True, stdout=subprocess.DEVNULL)

            git('init', '--quiet')
            git('config', 'user.name', 'Production parity fixture')
            git('config', 'user.email', 'parity@example.invalid')
            git('add', '.')
            git('commit', '--quiet', '-m', 'Published reference with the feature off')
            (repo / parity.FLAGS).write_text('{"production":{"newFeature":false},"test":{"newFeature":true}}')
            (web / 'new-dependency.js').write_text('new behaviour')
            git('add', '.')
            baseline = (web / 'build.cjs').read_text()
            output = 'fs.copyFileSync("new-dependency.js", "dist/new-dependency.js");\n'
            with patch.object(parity, 'ROOT', repo), patch('sys.argv', ['check-production-parity.py', 'HEAD']):
                (web / 'build.cjs').write_text(baseline + 'if (require("./config/features.json").production.newFeature) ' + output)
                parity.main()
                (web / 'build.cjs').write_text(baseline + output)
                with self.assertRaisesRegex(SystemExit, r'Switch-off production differs[\s\S]*new-dependency.js'):
                    parity.main()

    def test_gate_builds_each_solver_with_its_own_makefile(self):
        with tempfile.TemporaryDirectory(dir=parity.ROOT) as directory:
            repo = Path(directory)
            web = repo / 'web'
            engine_source = repo / 'engine/src/lib.rs'
            engine_source.parent.mkdir(parents=True)
            engine_source.write_text('legacy')
            (web / 'config').mkdir(parents=True)
            (web / 'package.json').write_text('{"scripts":{"build":"node build.cjs"}}')
            (web / 'package-lock.json').write_text('{}')
            (repo / parity.FLAGS).write_text('{"production":{"newFeature":false},"test":{"newFeature":false}}')
            (web / 'build.cjs').write_text(
                'const fs = require("node:fs");\n'
                'fs.mkdirSync("dist");\n'
                'fs.writeFileSync("dist/index.html", "legacy");\n'
                'fs.copyFileSync("src/lib/wasm/dedaliano_engine_bg.wasm", "dist/solver.wasm");\n'
            )
            makefile = repo / 'Makefile'
            recipe = SOLVER_RECIPE
            research_builder(repo)
            makefile.write_text(recipe)
            (repo / '.gitignore').write_text('/web/src/lib/wasm/\n')

            def run(*args):
                subprocess.run(args, cwd=repo, check=True, stdout=subprocess.DEVNULL)

            run('git', 'init', '--quiet')
            run('git', 'config', 'user.name', 'Production parity fixture')
            run('git', 'config', 'user.email', 'parity@example.invalid')
            run('git', 'add', '.')
            run('git', 'commit', '--quiet', '-m', 'Published reference with the original solver recipe')
            base = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=repo).decode().strip()
            (repo / parity.FLAGS).write_text('{"production":{"newFeature":false},"test":{"newFeature":true}}')

            run('make', 'wasm')
            with patch.object(parity, 'ROOT', repo), patch('sys.argv', ['check-production-parity.py', base]):
                parity.main()
                opt_in = repo / 'engine/src/experimental.rs'
                opt_in.write_text('pub fn experimental() {}\n')
                run('git', 'add', str(opt_in.relative_to(repo)))
                parity.main()
                makefile.write_text(recipe.replace('printf legacy', 'cat engine/src/lib.rs'))
                parity.main()
                engine_source.write_text('changed')
                with self.assertRaisesRegex(SystemExit, r'Switch-off production differs[\s\S]*dedaliano_engine_bg.wasm'):
                    parity.main()
                engine_source.write_text('legacy')
                makefile.write_text(recipe.replace('printf legacy', 'printf changed'))
                run('make', 'wasm')
                with self.assertRaisesRegex(SystemExit, r'Switch-off production differs[\s\S]*solver.wasm'):
                    parity.main()
                run('git', 'add', 'Makefile')
                run('git', 'commit', '--quiet', '-m', 'Intentionally change the solver recipe',
                    '-m', 'Production-Change: Makefile')
                parity.main()
                makefile.write_text(SOLVER_RECIPE.split('\tprintf legacy')[0])
                with self.assertRaisesRegex(RuntimeError, r'did not emit .*dedaliano_engine_bg.wasm'):
                    parity.main()

    def test_gate_builds_research_wasm_from_each_checkout(self):
        with tempfile.TemporaryDirectory(dir=parity.ROOT) as directory:
            repo = Path(directory)
            web = repo / 'web'
            source = repo / 'research/example/src/lib.rs'
            source.parent.mkdir(parents=True)
            source.write_text('pub fn solve() -> i32 { 1 }\n')
            (web / 'config').mkdir(parents=True)
            (web / 'package.json').write_text('{"scripts":{"build":"node build.cjs"}}')
            (web / 'package-lock.json').write_text('{}')
            (repo / parity.FLAGS).write_text('{"production":{"newFeature":false},"test":{"newFeature":false}}')
            (repo / '.gitignore').write_text('/web/public/research-wasm/\n')
            research_builder(repo, ['example'])
            (repo / 'Makefile').write_text(SOLVER_RECIPE +
                'research-example:\n'
                '\tmkdir -p web/public/research-wasm/example\n'
                '\tcp research/example/src/lib.rs web/public/research-wasm/example/solver_bg.wasm\n'
            )
            (web / 'build.cjs').write_text(
                'const fs = require("node:fs");\n'
                'fs.mkdirSync("dist");\n'
                'fs.writeFileSync("dist/index.html", "legacy");\n'
                'fs.cpSync("public/research-wasm", "dist/research-wasm", { recursive: true });\n'
            )

            def run(*args):
                subprocess.run(args, cwd=repo, check=True, stdout=subprocess.DEVNULL)

            run('git', 'init', '--quiet')
            run('git', 'config', 'user.name', 'Production parity fixture')
            run('git', 'config', 'user.email', 'parity@example.invalid')
            run('git', 'add', '.')
            run('git', 'commit', '--quiet', '-m', 'Published reference with the original research solver')
            base = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=repo).decode().strip()
            run(parity.RESEARCH_BUILDER, 'example')
            with patch.object(parity, 'ROOT', repo), patch('sys.argv', ['check-production-parity.py', base, '--required']):
                parity.main()
                shared = repo / 'shared'

                def gate(*args):
                    with patch('sys.argv', ['check-production-parity.py', base, '--required', *args]):
                        parity.main()

                gate('--side', 'reference', '--research-out', str(shared))
                reference = repo / 'reference.json'
                candidate = repo / 'candidate.json'
                gate('--side', 'reference', '--inventory', str(reference), '--research-in', str(shared))
                gate('--side', 'candidate', '--inventory', str(candidate), '--research-in', str(shared))
                gate('--compare', str(repo))
                cold = repo / 'cold.json'
                gate('--side', 'candidate', '--inventory', str(cold))
                self.assertEqual(candidate.read_bytes(), cold.read_bytes())

                source.write_text('pub fn solve() -> i32 { 2 }\n')
                with self.assertRaisesRegex(RuntimeError, 'research artifact.*snapshot'):
                    gate('--side', 'candidate', '--inventory', str(candidate), '--research-in', str(shared))
                separate = repo / 'separate'
                gate('--side', 'candidate', '--research-out', str(separate))
                gate('--side', 'candidate', '--inventory', str(candidate), '--research-in', str(separate))
                with self.assertRaisesRegex(SystemExit, r'Switch-off production differs[\s\S]*research-wasm/example/solver_bg.wasm'):
                    gate('--compare', str(repo))
                run(parity.RESEARCH_BUILDER, 'example')
                with self.assertRaisesRegex(SystemExit, r'Switch-off production differs[\s\S]*research-wasm/example/solver_bg.wasm'):
                    parity.main()
                run('git', 'add', str(source.relative_to(repo)))
                run('git', 'commit', '--quiet', '-m', 'Intentionally change the research solver',
                    '-m', 'Production-Change: research/example/src/lib.rs')
                parity.main()

    def test_split_gate_compares_complete_inventories_from_both_builds(self):
        with tempfile.TemporaryDirectory(dir=parity.ROOT) as directory:
            repo = Path(directory)
            flags = repo / parity.FLAGS
            flags.parent.mkdir(parents=True)
            flags.write_text('{"production":{"example":false},"test":{"example":false}}')

            def git(*args):
                return subprocess.check_output(['git', *args], cwd=repo).decode().strip()

            git('init', '--quiet')
            git('config', 'user.name', 'Production parity fixture')
            git('config', 'user.email', 'parity@example.invalid')
            git('add', '.')
            git('commit', '--quiet', '-m', 'Published reference')
            base = git('rev-parse', 'HEAD')
            flags.write_text('{"production":{"example":false},"test":{"example":true}}')
            git('add', '.')
            git('commit', '--quiet', '-m', 'Enable the test switch')
            inventories = repo / 'inventories'
            inventories.mkdir()

            def gate(*args):
                with patch('sys.argv', ['check-production-parity.py', base, *args]):
                    parity.main()

            runtime = {name: sha256(name.encode()).digest() for name in parity.SOLVER_RUNTIME}
            reference = {**runtime, 'web/dist/index.html': sha256(b'page').digest(),
                         'web/dist/research-wasm/example.wasm': sha256(b'research').digest()}
            with patch.object(parity, 'ROOT', repo), patch.object(parity, 'build', side_effect=[
                reference, reference, {**reference, 'web/dist/research-wasm/example.wasm': sha256(b'changed').digest()}
            ]) as build:
                gate('--side', 'reference', '--inventory', str(inventories / 'reference.json'))
                with self.assertRaisesRegex(RuntimeError, 'candidate.json'):
                    gate('--compare', str(inventories))
                gate('--side', 'candidate', '--inventory', str(inventories / 'candidate.json'))
                gate('--compare', str(inventories))
                candidate = inventories / 'candidate.json'
                valid = candidate.read_text()
                candidate.write_text((inventories / 'reference.json').read_text())
                with self.assertRaisesRegex(RuntimeError, 'wrong snapshot identity'):
                    gate('--compare', str(inventories))
                candidate.write_text(valid.replace('web/dist/index.html', 'web/dist/other.html'))
                with self.assertRaisesRegex(RuntimeError, 'missing outputs or invalid checksums'):
                    gate('--compare', str(inventories))
                gate('--side', 'candidate', '--inventory', str(inventories / 'candidate.json'))
                with self.assertRaisesRegex(SystemExit, r'Switch-off production differs[\s\S]*example.wasm'):
                    gate('--compare', str(inventories))
                self.assertEqual(build.call_count, 3)

    def concurrency_builder(self, repo, names, fail=()):
        builder = repo / parity.RESEARCH_BUILDER
        builder.parent.mkdir(parents=True, exist_ok=True)
        log = repo / 'log'
        running = repo / 'running'
        running.mkdir()
        listing = ''.join(f'  echo "{name} research/{name}/build.sh research/{name}/Cargo.toml"\n' for name in names)
        failing = ' '.join(fail)
        builder.write_text('#!/usr/bin/env bash\n'
                           f'if [[ $1 == --list ]]; then\n{listing}  exit 0\nfi\n'
                           'for name in "$@"; do\n'
                           f'  touch {running}/$name\n'
                           f'  echo "start $name $(ls {running} | wc -l) viewer=$RESEARCH_SKIP_VIEWER jobs=$CARGO_BUILD_JOBS '
                           'output=${GITHUB_OUTPUT:-none}" >> ' f'{log}\n'
                           '  sleep 1\n'
                           f'  rm {running}/$name\n'
                           f'  for f in {failing}; do [[ $name == $f ]] && {{ echo "boom $name"; exit 1; }}; done\n'
                           f'  echo "end $name" >> {log}\n'
                           'done\n')
        builder.chmod(0o755)
        return log

    def assert_bounded(self, log, names):
        lines = [line.split() for line in log.read_text().splitlines()]
        starts = [line for line in lines if line[0] == 'start']
        self.assertEqual(sorted(line[1] for line in starts), sorted(names))
        self.assertEqual(sorted(line[1] for line in lines if line[0] == 'end'), sorted(names))
        peak = max(int(line[2]) for line in starts)
        self.assertLessEqual(peak, parity.RESEARCH_BUILD_JOBS)
        self.assertGreater(peak, 1)
        for line in starts:
            self.assertEqual(line[3:], ['viewer=0', f'jobs={parity.RESEARCH_CARGO_JOBS}', 'output=none'])
        return [line[1] for line in starts]

    def test_research_bundles_build_a_bounded_number_at_a_time_and_none_is_skipped(self):
        names = [f'bundle-{index}' for index in range(7)] + list(parity.RESEARCH_SLOW_FIRST)
        with tempfile.TemporaryDirectory(dir=parity.ROOT) as directory:
            repo = Path(directory)
            log = self.concurrency_builder(repo, names)
            (repo / 'Makefile').write_text('research.wasm:\n\tfalse\n')
            parity.build_research(repo, {**os.environ, 'GITHUB_OUTPUT': str(repo / 'outputs')})
            order = self.assert_bounded(log, names)
            self.assertEqual(set(order[:parity.RESEARCH_BUILD_JOBS]),
                             set(parity.RESEARCH_SLOW_FIRST[:parity.RESEARCH_BUILD_JOBS]))

    def test_the_slowest_research_bundles_are_queued_first_and_the_rest_keep_their_listed_order(self):
        listing = ''.join(f'{name} research/{name}/build.sh research/{name}/Cargo.toml\n'
                          for name in ['a-bundle', *reversed(parity.RESEARCH_SLOW_FIRST), 'z-bundle', 'm-bundle'])
        self.assertEqual(parity.research_bundles(listing),
                         [*parity.RESEARCH_SLOW_FIRST, 'a-bundle', 'z-bundle', 'm-bundle'])

    def test_the_reference_snapshots_unbounded_builder_is_still_driven_a_bounded_number_at_a_time(self):
        names = [f'bundle-{index}' for index in range(8)]
        with tempfile.TemporaryDirectory(dir=parity.ROOT) as directory:
            repo = Path(directory)
            source = repo / 'source'
            source.mkdir()
            log = self.concurrency_builder(source, names)
            builder = source / parity.RESEARCH_BUILDER
            builder.write_text(builder.read_text().replace('for name in "$@"; do\n', 'for name in "$@"; do (\n')
                               .replace('\ndone\n', '\n) & done\nwait\n'))

            def git(*args):
                return subprocess.check_output(['git', *args], cwd=source).decode().strip()

            git('init', '--quiet')
            git('config', 'user.name', 'Production parity fixture')
            git('config', 'user.email', 'parity@example.invalid')
            git('add', parity.RESEARCH_BUILDER)
            git('commit', '--quiet', '-m', 'Reference builder that starts every bundle it is given at once')
            base = git('rev-parse', 'HEAD')
            git('commit', '--quiet', '--allow-empty', '-m', 'Candidate')
            head = git('rev-parse', 'HEAD')
            checkout = repo / 'checkout'
            parity.snapshot_side(source, 'reference', checkout, head, base, set())
            (checkout / 'running').symlink_to(source / 'running')
            parity.build_research(checkout, dict(os.environ))
            self.assert_bounded(log, names)

    def test_a_failed_research_bundle_fails_the_build_after_every_other_bundle_is_built(self):
        names = [f'bundle-{index}' for index in range(6)]
        with tempfile.TemporaryDirectory(dir=parity.ROOT) as directory:
            repo = Path(directory)
            log = self.concurrency_builder(repo, names, fail=['bundle-1', 'bundle-4'])
            with self.assertRaisesRegex(RuntimeError, r'research build failed for: bundle-1, bundle-4$'):
                parity.build_research(repo, dict(os.environ))
            ended = sorted(line.split()[1] for line in log.read_text().splitlines() if line.startswith('end '))
            self.assertEqual(ended, sorted(set(names) - {'bundle-1', 'bundle-4'}))

    def test_a_research_builder_that_lists_no_bundle_is_refused(self):
        with tempfile.TemporaryDirectory(dir=parity.ROOT) as directory:
            repo = Path(directory)
            self.concurrency_builder(repo, [])
            with self.assertRaisesRegex(RuntimeError, 'lists no bundles'):
                parity.build_research(repo, dict(os.environ))

    def test_the_real_builder_is_driven_a_bounded_number_at_a_time_over_every_bundle(self):
        listed = subprocess.run([str(parity.ROOT / parity.RESEARCH_BUILDER), '--list'], cwd=parity.ROOT,
                                capture_output=True, text=True, check=True).stdout.splitlines()
        names = [line.split()[0] for line in listed]
        self.assertGreater(len(names), parity.RESEARCH_BUILD_JOBS)
        self.assertLessEqual(set(parity.RESEARCH_SLOW_FIRST), set(names))
        with tempfile.TemporaryDirectory() as directory:
            scratch = Path(directory)
            running = scratch / 'running'
            running.mkdir()
            log = scratch / 'log'
            fake = scratch / 'fake'
            fake.write_text('#!/usr/bin/env bash\n'
                            '[[ $1 == cargo ]] && exit 0\n'
                            'shift\n'
                            'while [[ $1 == *=* ]]; do shift; done\n'
                            f'touch "{running}/$$"\n'
                            f'echo "start $1 $(ls {running} | wc -l) viewer=$RESEARCH_SKIP_VIEWER jobs=$CARGO_BUILD_JOBS '
                            'output=${GITHUB_OUTPUT:-none}" >> ' f'{log}\n'
                            'sleep 2\n'
                            f'rm "{running}/$$"\n'
                            f'echo "end $1" >> {log}\n')
            fake.chmod(0o755)
            env = {**os.environ, 'BUILD_PREFIX': str(fake), 'RETRY_INFRA_DELAY_SECONDS': '0',
                   'GITHUB_OUTPUT': str(scratch / 'outputs')}
            for shard in (1, 2):
                parity.build_research(parity.ROOT, env, shard)
            self.assert_bounded(log, [line.split()[1] for line in listed])
            self.assertFalse((scratch / 'outputs').exists())

    def test_production_parity_builds_research_with_the_ci_builder(self):
        builder = parity.ROOT / parity.RESEARCH_BUILDER
        self.assertIn(builder.relative_to(parity.ROOT).as_posix(), parity.ENGINE_INPUTS)

    def test_shards_fall_back_to_alternating_when_the_timed_groups_do_not_apply(self):
        for bundles in [['old'], ['a', 'b', 'c'], sorted(parity.FIRST_RESEARCH_SHARD)]:
            self.assertEqual(parity.shard_bundles(bundles, 1), bundles[::2])
            self.assertEqual(parity.shard_bundles(bundles, 2), bundles[1::2])

    def test_research_shards_must_be_complete_disjoint_and_from_the_same_snapshot(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            key = {'base': 'base', 'head': 'head', 'inputs': 'tree'}
            bundles = ['viewer', 'new-bundle']
            for shard, name in enumerate(bundles, 1):
                source = root / name
                (source / 'common').mkdir(parents=True)
                (source / 'common' / name).write_text(name)
                parity.stage_research(source, root / str(shard), {**key, 'shard': shard, 'bundles': [name]})
                if shard == 1:
                    with self.assertRaisesRegex(RuntimeError, 'manifest'):
                        parity.restore_research(root, root / 'missing', key, bundles)
                    self.assertFalse((root / 'missing').exists())

            with self.assertRaisesRegex(RuntimeError, 'wrong snapshot'):
                parity.restore_research(root, root / 'stale', {**key, 'head': 'other'}, bundles)
            with self.assertRaisesRegex(RuntimeError, 'wrong snapshot'):
                parity.restore_research(root, root / 'wrong-plan', key, bundles[:1])
            parity.restore_research(root, root / 'complete', key, bundles)
            self.assertEqual(set(parity.file_inventory(root / 'complete')), {'common/viewer', 'common/new-bundle'})
            (root / '2/assets/common/new-bundle').write_text('modified')
            with self.assertRaisesRegex(RuntimeError, 'contents'):
                parity.restore_research(root, root / 'damaged', key, bundles)
            self.assertFalse((root / 'damaged').exists())
            (root / '2').rename(root / 'previous')
            parity.stage_research(root / 'viewer', root / '2', {**key, 'shard': 2, 'bundles': ['new-bundle']})
            with self.assertRaisesRegex(RuntimeError, 'Overlapping'):
                parity.restore_research(root, root / 'duplicate', key, bundles)
            self.assertFalse((root / 'duplicate').exists())

    def test_research_artifact_requires_matching_snapshot_inputs_and_complete_output(self):
        with tempfile.TemporaryDirectory(dir=parity.ROOT) as directory:
            repo = Path(directory)
            source = repo / 'research/example/src/lib.rs'
            source.parent.mkdir(parents=True)
            source.write_text('reference')
            viewer = repo / 'web/src/viewer.ts'
            viewer.parent.mkdir(parents=True)
            viewer.write_text('viewer')
            build = repo / 'Makefile'
            research_builder(repo, ['example'])
            build.write_text('research-example:\n'
                             '\tmkdir -p web/public/research-wasm/example\n'
                             '\tcp research/example/src/lib.rs web/public/research-wasm/example/solver.wasm\n'
                             '\tprintf metadata > web/public/research-wasm/example/.metadata\n')

            def git(*args):
                return subprocess.check_output(['git', *args], cwd=repo).decode().strip()

            git('init', '--quiet')
            git('config', 'user.name', 'Production parity fixture')
            git('config', 'user.email', 'parity@example.invalid')
            git('add', '.')
            git('commit', '--quiet', '-m', 'Create the research build')
            base = git('rev-parse', 'HEAD')
            shared = repo / 'shared'
            restored = repo / 'restored'
            with patch.object(parity, 'ROOT', repo):
                git('commit', '--quiet', '--allow-empty', '-m', 'Move head without changing inputs')
                head = git('rev-parse', 'HEAD')
                self.assertEqual(parity.research_sides(repo, base, head), ['reference'])
                key = parity.research_key(repo, base, head)
                parity.build_research(repo, os.environ)
                output = repo / parity.RESEARCH_WASM
                parity.stage_research(output, shared, key)
                parity.restore_research(shared, restored, key)
                self.assertEqual(parity.file_inventory(restored), parity.file_inventory(output))
                self.assertEqual((restored / 'example/.metadata').read_text(), 'metadata')

                for path in (source, viewer, build, repo / 'engine/src/lib.rs', repo / 'flake.lock'):
                    path.parent.mkdir(parents=True, exist_ok=True)
                    path.write_text('changed')
                    git('add', str(path.relative_to(repo)))
                    changed = git('write-tree')
                    self.assertEqual(parity.research_sides(repo, base, changed), ['reference', 'candidate'])
                    with self.assertRaisesRegex(RuntimeError, 'research artifact.*snapshot'):
                        parity.restore_research(shared, repo / 'wrong', parity.research_key(repo, base, head))
                    self.assertFalse((repo / 'wrong').exists())
                    git('reset', '--quiet', 'HEAD', '--', str(path.relative_to(repo)))

                (shared / 'assets/example/.metadata').unlink()
                with self.assertRaisesRegex(RuntimeError, 'research artifact.*contents'):
                    parity.restore_research(shared, repo / 'incomplete', key)
                self.assertFalse((repo / 'incomplete').exists())

    def trailer_fixture(self, directory):
        repo = Path(directory)
        def git(*args):
            return subprocess.check_output(['git', '-C', str(repo), *args], stderr=subprocess.PIPE).decode().strip()

        def record(message, *trailer_lines):
            paragraphs = ('-m', '\n'.join(trailer_lines)) if trailer_lines else ()
            git('commit', '-q', '-m', message, *paragraphs)
            sha = git('rev-parse', 'HEAD')
            declared = {line.removeprefix('Production-Change: ') for line in trailer_lines}
            seen = git('log', '-1', '--format=%(trailers:key=Production-Change,valueonly)', sha)
            self.assertEqual(set(seen.splitlines()), declared)
            return sha

        def commit(message, files, *trailer_lines):
            for name, contents in files.items():
                (repo / name).write_text(contents)
            git('add', '.')
            return record(message, *trailer_lines)

        def declared(base, merge_ref=False):
            head = git('rev-parse', 'HEAD')
            if merge_ref:
                head = git('commit-tree', '-p', base, '-p', head, '-m', 'Merge pull request', f'{head}^{{tree}}')
            return parity.production_changes(repo, base, head, parity.changed_paths(repo, f'{base}..{head}'))

        git('init', '--quiet', '-b', 'main')
        git('config', 'user.name', 'Production parity fixture')
        git('config', 'user.email', 'parity@example.invalid')
        commit('Published sources', {'verdict.js': 'old verdict', 'listing.js': 'old listing', 'other.js': 'old other'})
        git('switch', '-qc', 'branch')
        return git, commit, record, declared

    def test_trailers_absorbed_by_an_older_main_merge_stay_valid(self):
        with tempfile.TemporaryDirectory(dir=parity.ROOT) as directory:
            git, commit, record, declared = self.trailer_fixture(directory)
            commit('Branch fixes the verdict and listing', {'verdict.js': 'branch verdict', 'listing.js': 'shared listing'},
                   'Production-Change: verdict.js', 'Production-Change: listing.js')
            commit('Branch keeps working', {'feature.js': 'feature'}, 'Production-Change: feature.js')
            git('switch', '-q', 'main')
            commit('Main lands the same fixes', {'verdict.js': 'main verdict', 'listing.js': 'shared listing'})
            git('switch', '-q', 'branch')
            subprocess.run(['git', '-C', directory, 'merge', '-q', 'main'], capture_output=True)
            git('checkout', 'main', '--', 'verdict.js')
            git('commit', '-qm', 'Merge main, keeping main verdict')
            git('switch', '-q', 'main')
            base = commit('Main moves on', {'other.js': 'new other'})
            git('switch', '-q', 'branch')
            git('merge', '-q', '--no-edit', 'main')

            self.assertEqual(declared(base), {'feature.js'})

    def test_trailers_absorbed_before_the_pull_request_merge_ref_stay_valid(self):
        with tempfile.TemporaryDirectory(dir=parity.ROOT) as directory:
            git, commit, record, declared = self.trailer_fixture(directory)
            commit('Branch fixes the verdict and listing', {'verdict.js': 'branch verdict', 'listing.js': 'shared listing'},
                   'Production-Change: verdict.js', 'Production-Change: listing.js')
            commit('Branch keeps working', {'feature.js': 'feature'}, 'Production-Change: feature.js')
            git('switch', '-q', 'main')
            commit('Main lands the same fixes', {'verdict.js': 'main verdict', 'listing.js': 'shared listing'})
            git('switch', '-q', 'branch')
            subprocess.run(['git', '-C', directory, 'merge', '-q', 'main'], capture_output=True)
            git('checkout', 'main', '--', 'verdict.js')
            git('commit', '-qm', 'Merge main, keeping main verdict')
            git('switch', '-q', 'main')
            commit('Main moves on', {'other.js': 'new other'})
            git('switch', '-q', 'branch')
            git('merge', '-q', '--no-edit', 'main')
            git('switch', '-q', 'main')
            base = commit('Main moves on again', {'other.js': 'newer other'})
            git('switch', '-q', 'branch')

            self.assertEqual(declared(base, merge_ref=True), {'feature.js'})

    def test_trailers_for_a_merge_resolution_absorbed_by_main_stay_valid(self):
        with tempfile.TemporaryDirectory(dir=parity.ROOT) as directory:
            git, commit, record, declared = self.trailer_fixture(directory)
            commit('Branch starts the feature', {'feature.js': 'feature'}, 'Production-Change: feature.js')
            git('switch', '-qc', 'side', 'main')
            commit('Side work', {'listing.js': 'side listing'})
            git('switch', '-q', 'branch')
            git('merge', '-q', '--no-ff', '--no-commit', 'side')
            (Path(directory) / 'verdict.js').write_text('resolved verdict')
            git('add', 'verdict.js')
            record('Merge side, fixing the verdict', 'Production-Change: verdict.js')
            git('switch', '-q', 'main')
            commit('Main lands the verdict fix', {'verdict.js': 'main verdict'})
            git('switch', '-q', 'branch')
            subprocess.run(['git', '-C', directory, 'merge', '-q', 'main'], capture_output=True)
            git('checkout', 'main', '--', 'verdict.js')
            git('commit', '-qm', 'Merge main, keeping main verdict')
            git('switch', '-q', 'main')
            base = commit('Main moves on', {'other.js': 'new other'})
            git('switch', '-q', 'branch')
            git('merge', '-q', '--no-edit', 'main')

            self.assertEqual(declared(base), {'feature.js'})

    def test_trailers_reject_paths_no_main_merge_explains(self):
        cases = {
            'typo': ('Production-Change: verdcit.js',),
            'option': ('Production-Change: -verdict.js',),
            'overlay': (f'Production-Change: {parity.LEGACY_OVERLAY}',),
            'main-only path': ('Production-Change: other.js',),
            'branch revert': ('Production-Change: verdict.js',),
            'branch revert before main edited it': ('Production-Change: verdict.js',),
            'side branch revert': ('Production-Change: verdict.js',),
            'merge kept the branch': ('Production-Change: verdict.js',),
            'main merge reverts the branch': ('Production-Change: verdict.js',),
            'declared after the merge': (),
        }
        for name, trailer_lines in cases.items():
            with self.subTest(case=name), tempfile.TemporaryDirectory(dir=parity.ROOT) as directory:
                git, commit, record, declared = self.trailer_fixture(directory)
                commit('Branch change', {'verdict.js': 'branch verdict', 'feature.js': 'feature'},
                       'Production-Change: feature.js', *trailer_lines)
                if name == 'branch revert':
                    commit('Branch reverts the verdict', {'verdict.js': 'old verdict'})
                if name == 'branch revert before main edited it':
                    commit('Branch reverts the verdict', {'verdict.js': 'old verdict'})
                    git('switch', '-q', 'main')
                    commit('Main edits the verdict', {'verdict.js': 'main verdict'})
                    git('switch', '-q', 'branch')
                    git('merge', '-q', '--no-edit', 'main')
                if name == 'side branch revert':
                    git('switch', '-qc', 'side')
                    commit('Side branch reverts the verdict', {'verdict.js': 'old verdict'})
                    git('switch', '-q', 'branch')
                    commit('Branch revises the verdict', {'verdict.js': 'revised verdict'})
                    subprocess.run(['git', '-C', directory, 'merge', '-q', 'side'], capture_output=True)
                    git('checkout', 'side', '--', 'verdict.js')
                    git('commit', '-qm', 'Merge side, keeping its verdict')
                if name == 'main merge reverts the branch':
                    git('switch', '-q', 'main')
                    commit('Main edits the listing', {'listing.js': 'main listing'})
                    git('switch', '-q', 'branch')
                    git('merge', '-q', '--no-commit', 'main')
                    git('checkout', 'main', '--', 'verdict.js')
                    git('commit', '-qm', 'Merge main, dropping the branch verdict')
                if name == 'merge kept the branch':
                    git('switch', '-q', 'main')
                    commit('Main edits the verdict', {'verdict.js': 'main verdict'})
                    git('switch', '-q', 'branch')
                    git('merge', '-q', '--no-edit', '-s', 'ours', 'main')
                    commit('Branch copies the main verdict', {'verdict.js': 'main verdict'})
                if name == 'declared after the merge':
                    commit('Branch edits the listing undeclared', {'listing.js': 'early listing'})
                    git('switch', '-q', 'main')
                    commit('Main edits the listing', {'listing.js': 'main listing'})
                    git('switch', '-q', 'branch')
                    subprocess.run(['git', '-C', directory, 'merge', '-q', 'main'], capture_output=True)
                    git('checkout', 'main', '--', 'listing.js')
                    git('commit', '-qm', 'Merge main, keeping main listing')
                    commit('Branch edits the listing', {'listing.js': 'branch listing'}, 'Production-Change: listing.js')
                    commit('Branch reverts the listing', {'listing.js': 'main listing'})
                git('switch', '-q', 'main')
                base = commit('Main moves on', {'other.js': 'new other'})
                git('switch', '-q', 'branch')
                git('merge', '-q', '--no-edit', 'main')
                with self.assertRaisesRegex(SystemExit, 'must name actual changed paths'):
                    declared(base)
                with self.assertRaisesRegex(SystemExit, 'must name actual changed paths'):
                    declared(base, merge_ref=True)

    def test_trailers_from_a_commit_that_did_not_edit_the_path_are_not_absorbed(self):
        with tempfile.TemporaryDirectory(dir=parity.ROOT) as directory:
            git, commit, record, declared = self.trailer_fixture(directory)
            commit('Branch changes the verdict', {'verdict.js': 'shared verdict', 'feature.js': 'feature'})
            git('commit', '-q', '--allow-empty', '-m', 'Declare the verdict', '-m', 'Production-Change: verdict.js')
            git('switch', '-q', 'main')
            commit('Main lands the same verdict', {'verdict.js': 'shared verdict'})
            git('switch', '-q', 'branch')
            git('merge', '-q', '--no-edit', 'main')
            git('commit', '-q', '--allow-empty', '-m', 'Declare the feature', '-m', 'Production-Change: feature.js')
            git('switch', '-q', 'main')
            base = commit('Main moves on', {'other.js': 'new other'})
            git('switch', '-q', 'branch')
            git('merge', '-q', '--no-edit', 'main')
            head = git('rev-parse', 'HEAD')
            for merge_ref in (False, True):
                with self.subTest(merge_ref=merge_ref), \
                        self.assertRaisesRegex(SystemExit, 'must name actual changed paths'):
                    declared(base, merge_ref=merge_ref)
            git('switch', '-q', '--detach', base)
            git('merge', '-q', '--no-ff', '--no-commit', head)
            (Path(directory) / 'verdict.js').write_text('merge-only verdict')
            git('add', 'verdict.js')
            git('commit', '-qm', 'Outer merge edits the absorbed verdict')
            outer = git('rev-parse', 'HEAD')
            with self.subTest(outer_merge=True), self.assertRaisesRegex(SystemExit, 'must name actual changed paths'):
                parity.production_changes(Path(directory), base, outer, parity.changed_paths(Path(directory), f'{base}..{outer}'))

    def test_trailers_naming_a_directory_are_not_absorbed(self):
        with tempfile.TemporaryDirectory(dir=parity.ROOT) as directory:
            git, commit, record, declared = self.trailer_fixture(directory)
            (Path(directory) / 'lib').mkdir()
            commit('Branch changes the library', {'lib/a.js': 'shared a', 'feature.js': 'feature'},
                   'Production-Change: lib', 'Production-Change: feature.js')
            git('switch', '-q', 'main')
            (Path(directory) / 'lib').mkdir()
            commit('Main lands the same library change and more', {'lib/a.js': 'shared a', 'lib/b.js': 'main b'})
            git('switch', '-q', 'branch')
            git('merge', '-q', '--no-edit', 'main')
            git('switch', '-q', 'main')
            base = commit('Main moves on', {'other.js': 'new other'})
            git('switch', '-q', 'branch')
            git('merge', '-q', '--no-edit', 'main')
            for merge_ref in (False, True):
                with self.subTest(merge_ref=merge_ref), \
                        self.assertRaisesRegex(SystemExit, 'must name actual changed paths'):
                    declared(base, merge_ref=merge_ref)

    def criss_cross(self, directory, carried, bases=2):
        git, commit, record, declared = self.trailer_fixture(directory)
        lines = [f'line {n}' for n in range(30)]

        def verdict(*edited, **edits):
            values = {f'l{n}': 'edited' for n in edited} | edits
            return '\n'.join(values.get(f'l{n}', line) for n, line in enumerate(lines)) + '\n'

        commit('Published verdict', {'verdict.js': verdict()})
        root = git('rev-parse', 'HEAD')
        rows = (0, 29, 14)[:bases]
        edits = []
        for row in rows:
            git('switch', '-q', '--detach', root)
            edits.append(commit(f'Edit verdict line {row}', {'verdict.js': verdict(row)}))
        every = verdict(*rows)
        git('switch', '-q', '--detach', edits[0])
        subprocess.run(['git', '-C', directory, 'merge', '-q', '--no-commit', *edits[1:]], capture_output=True)
        files = {'verdict.js': every, 'feature.js': 'feature'}
        if carried:
            files['listing.js'] = 'shared listing'
        commit('Branch merges every edit', files, 'Production-Change: feature.js',
               'Production-Change: listing.js' if carried else 'Production-Change: verdict.js')
        git('branch', '-qf', 'branch')
        git('switch', '-q', '--detach', edits[-1])
        subprocess.run(['git', '-C', directory, 'merge', '-q', '--no-commit', *edits[:-1]], capture_output=True)
        commit('Main merges every edit', {'verdict.js': every})
        main = commit('Main edits the verdict again',
                      {'verdict.js': verdict(*rows, l22='main again'), 'listing.js': 'shared listing'})
        git('switch', '-q', 'branch')
        git('merge', '-q', '--no-edit', main)
        self.assertEqual(len(git('merge-base', '--all', 'HEAD^1', main).split()), bases)
        git('switch', '-q', '--detach', main)
        base = commit('Main moves on', {'other.js': 'new other'})
        git('switch', '-q', 'branch')
        git('merge', '-q', '--no-edit', base)
        return base, declared

    def test_criss_cross_main_merge_compares_against_the_virtual_merge_base(self):
        with tempfile.TemporaryDirectory(dir=parity.ROOT) as directory:
            base, declared = self.criss_cross(directory, carried=False)
            for merge_ref in (False, True):
                with self.subTest(merge_ref=merge_ref), \
                        self.assertRaisesRegex(SystemExit, 'must name actual changed paths'):
                    declared(base, merge_ref=merge_ref)

    def test_criss_cross_main_merge_absorbs_what_the_branch_carried(self):
        with tempfile.TemporaryDirectory(dir=parity.ROOT) as directory:
            base, declared = self.criss_cross(directory, carried=True)
            for merge_ref in (False, True):
                with self.subTest(merge_ref=merge_ref):
                    self.assertEqual(declared(base, merge_ref=merge_ref), {'feature.js'})

    def test_main_merge_with_more_than_two_merge_bases_absorbs_nothing(self):
        with tempfile.TemporaryDirectory(dir=parity.ROOT) as directory:
            base, declared = self.criss_cross(directory, carried=True, bases=3)
            for merge_ref in (False, True):
                with self.subTest(merge_ref=merge_ref), \
                        self.assertRaisesRegex(SystemExit, 'must name actual changed paths'):
                    declared(base, merge_ref=merge_ref)

    def test_missing_output_cannot_pass_as_matching(self):
        with tempfile.TemporaryDirectory(dir=parity.ROOT) as directory:
            with self.assertRaisesRegex(RuntimeError, 'did not emit index.html'):
                parity.inventory(Path(directory))


if __name__ == '__main__':
    unittest.main()
