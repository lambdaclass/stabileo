"""A deploy checks the erasure ledger before it stops the service and never creates it."""
import re
import subprocess
import tempfile
import textwrap
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEPLOY = (ROOT / 'infra/ansible/deploy-app.yml').read_text()
SETUP = (ROOT / 'infra/ansible/privacy-ledger-setup.yml').read_text()


class PrivacyDeploy(unittest.TestCase):
    def test_the_preflight_runs_before_anything_changes_on_the_server(self):
        stop = DEPLOY.index('systemctl stop {{ service_name }}')
        for step in ['--property=ReadWritePaths', 'preflight_ledger()']:
            self.assertLess(DEPLOY.index(step), DEPLOY.index('Install the Caddyfile'))
            self.assertLess(DEPLOY.index(step), stop)

    def test_only_the_operator_playbook_creates_the_ledger_and_only_when_told(self):
        self.assertNotIn('init_ledger', DEPLOY)
        self.assertNotRegex(DEPLOY, r'privacy_(ledger|witness)_path[^\n]*\n\s+state: directory')
        create = SETUP.split('- name: Create the ledger\n', 1)[1].split('\n    - name:', 1)[0]
        self.assertIn('when: first_use | bool', create)
        self.assertRegex(SETUP, r'first_use: false')

    def test_every_server_gets_the_same_writable_directories(self):
        unit = (ROOT / 'infra/systemd/stabileo-backend.service').read_text()
        self.assertIn('ProtectSystem=strict', unit)
        paths = re.search(r'^ReadWritePaths=.*$', unit, re.M).group()
        self.assertEqual(paths, 'ReadWritePaths=-/srv/stabileo/privacy-ledger -/srv/stabileo/privacy-witness')
        for host in ['production', 'staging']:
            self.assertIn(paths, (ROOT / f'infra/cloud-init/{host}.yaml').read_text())

    def test_a_cleanup_never_deletes_from_another_directory(self):
        for step in DEPLOY.split('    - name: ')[1:]:
            if 'rm -rf -- "$dir"' in step:
                self.assertRegex(step, r'cd \{\{ \w+ \}\} \|\| exit 1')

    def test_a_rollback_that_would_ignore_erasures_is_refused_before_the_stop(self):
        rollback = (ROOT / 'infra/ansible/rollback.yml').read_text()
        stop = rollback.index('systemctl stop {{ service_name }}')
        self.assertLess(rollback.index("'recorded=yes' in privacy.stdout_lines"), stop)
        self.assertLess(rollback.index('assert_rollback_safe()'), stop)
        self.assertLess(stop, rollback.index('shell: *rollback_safe'))
        self.assertLess(rollback.index('shell: *rollback_safe'), rollback.index('name: Rollback database migrations'))
        workflow = (ROOT / '.github/workflows/rollback.yml').read_text()
        self.assertIn('PRIVACY_LEDGER_PATH: ${{ vars.PRIVACY_LEDGER_PATH }}', workflow)
        self.assertIn('ExecStartPre=/bin/sh', SETUP)

    def test_a_code_only_rollback_across_the_credit_migrations_is_refused_before_the_stop(self):
        rollback = (ROOT / 'infra/ansible/rollback.yml').read_text()
        name = '- name: Refuse a code-only rollback across the credit migrations'
        self.assertLess(rollback.index(name), rollback.index('systemctl stop {{ service_name }}'))
        step = rollback.split(name, 1)[1].split('\n    - name:', 1)[0]
        self.assertIn('when: not (rollback_db | default(false) | bool)', step)
        script = textwrap.dedent(step.split('shell: |\n', 1)[1].split('      args:', 1)[0])
        phase_b = '20261226051021_drop_ai_balances_account_index_phase_b.exs'
        migrations = ROOT / 'backend/apps/stabileo_repo/priv/repo/migrations'
        self.assertTrue((migrations / phase_b).exists())
        with tempfile.TemporaryDirectory() as tmp:
            for release, files in {'live': [phase_b], 'same': [phase_b], 'old': []}.items():
                folder = Path(tmp, release, 'backend/lib/stabileo_repo-0.1.0/priv/repo/migrations')
                folder.mkdir(parents=True)
                for file in ['20260101000000_first.exs', *files]:
                    (folder / file).touch()

            def allowed(live, target):
                ready = (script.replace('{{ deploy_dir }}', f'{tmp}/{live}')
                         .replace('{{ releases_dir }}', tmp).replace('{{ latest_backup.stdout }}', target))
                self.assertNotIn('{{', ready)
                return subprocess.run(['bash', '-c', ready], capture_output=True).returncode == 0

            self.assertFalse(allowed('live', 'old'))
            self.assertTrue(allowed('live', 'same'))
            self.assertTrue(allowed('old', 'old'))

    def test_ci_runs_the_boot_drill_and_the_inbox(self):
        workflow = (ROOT / '.github/workflows/ci.yml').read_text()
        self.assertIn('make test.privacy.boot MODE=systemd', workflow)
        self.assertIn('make test.privacy.deploy', workflow)
        self.assertIn('make e2e.web.admin', workflow)


if __name__ == '__main__':
    unittest.main()
