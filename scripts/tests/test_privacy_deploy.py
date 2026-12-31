"""A deploy checks the erasure register before it stops the service and never creates it."""
import re
import subprocess
import tempfile
import textwrap
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEPLOY = (ROOT / 'infra/ansible/deploy-app.yml').read_text()
SETUP = (ROOT / 'infra/ansible/privacy-register-setup.yml').read_text()
UNIT = (ROOT / 'infra/systemd/stabileo-backend.service').read_text()
VARS = (ROOT / 'infra/ansible/vars.yml').read_text()
WORKFLOW = (ROOT / '.github/workflows/deploy.yml').read_text()


class PrivacyDeploy(unittest.TestCase):
    def test_the_preflight_runs_before_anything_changes_on_the_server(self):
        stop = DEPLOY.index('systemctl stop {{ service_name }}')
        for step in ['--property=RuntimeDirectoryPreserve', 'StabileoPrivacy.Release.preflight()']:
            self.assertLess(DEPLOY.index(step), DEPLOY.index('Install the Caddyfile'))
            self.assertLess(DEPLOY.index(step), stop)

    def test_only_the_operator_playbook_creates_the_register_and_only_when_told(self):
        self.assertNotIn('init_register', DEPLOY)
        create = SETUP.split('- name: Create the register\n', 1)[1].split('\n    - name:', 1)[0]
        self.assertIn('when: first_use | bool', create)
        self.assertRegex(SETUP, r'first_use: false')

    def test_every_setting_of_the_register_reaches_the_server_and_no_deploy_goes_without_them(self):
        runtime = (ROOT / 'backend/config/runtime.exs').read_text()
        settings = set(re.findall(r'PRIVACY_REGISTER_[A-Z_]+[A-Z]', runtime))
        self.assertEqual(settings, set(re.findall(r'PRIVACY_REGISTER_[A-Z_]+[A-Z]', VARS)))
        required = VARS.split('required_env:', 1)[1].split('optional_env:', 1)[0]
        self.assertEqual(settings - set(re.findall(r'PRIVACY_REGISTER_[A-Z_]+[A-Z]', required)),
                         {'PRIVACY_REGISTER_REGION', 'PRIVACY_REGISTER_PREVIOUS_KEYS'})
        for name in settings:
            source = 'secrets' if re.search('KEY', name) else 'vars'
            self.assertIn('%s: ${{ %s.%s }}' % (name, source, name), WORKFLOW)

    def test_the_unit_keeps_only_the_continuity_note_and_guards_the_register(self):
        drop_in = SETUP.split('[Service]\n', 1)[1]
        for line in ['Environment=RELEASE_TMP=/tmp', 'RuntimeDirectoryPreserve=yes']:
            self.assertIn(line, UNIT)
            self.assertIn(line, drop_in)
        self.assertIn('PrivateTmp=yes', UNIT)
        self.assertIn('RuntimeDirectory=stabileo-backend\n', UNIT)
        guard = re.search(r"ExecStartPre=.*$", UNIT, re.M).group()
        rendered = (re.search(r"ExecStartPre=.*$", drop_in, re.M).group()
                    .replace('{{ deploy_dir }}', '/srv/stabileo/live')
                    .replace('{{ privacy_marker }}', '/srv/stabileo/privacy-register-in-use'))
        self.assertEqual(guard, rendered)
        self.assertIn('privacy_marker: "{{ app_root }}/privacy-register-in-use"', VARS)
        for host in ['production', 'staging']:
            self.assertIn(guard, (ROOT / f'infra/cloud-init/{host}.yaml').read_text())

    def test_the_server_is_marked_before_a_release_that_can_record_erasures_starts(self):
        mark = DEPLOY.index('path: "{{ privacy_marker }}"')
        self.assertLess(DEPLOY.index('Install new deployment'), mark)
        self.assertLess(mark, DEPLOY.index('systemctl start {{ service_name }}'))

    def test_a_cleanup_never_deletes_from_another_directory(self):
        for step in DEPLOY.split('    - name: ')[1:]:
            if 'rm -rf -- "$dir"' in step:
                self.assertRegex(step, r'cd \{\{ \w+ \}\} \|\| exit 1')

    def test_a_rollback_that_would_ignore_erasures_is_refused_before_the_stop(self):
        rollback = (ROOT / 'infra/ansible/rollback.yml').read_text()
        stop = rollback.index('systemctl stop {{ service_name }}')
        self.assertLess(rollback.index("'marked=yes' in privacy.stdout_lines"), stop)
        self.assertLess(rollback.index('assert_rollback_safe()'), stop)
        self.assertLess(stop, rollback.index('shell: *rollback_safe'))
        self.assertLess(rollback.index('shell: *rollback_safe'), rollback.index('name: Rollback database migrations'))
        self.assertLess(rollback.rindex('shell: *rollback_safe'), rollback.index('state: absent'))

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
