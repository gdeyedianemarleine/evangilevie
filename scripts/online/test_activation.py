import unittest
from unittest.mock import patch
import activer as runner


class DeploymentTests(unittest.TestCase):
    def simulate(self, versions, key=True, apply=False, jwt=True):
        self.writes = []
        def fake(endpoint, sql=None, read_only=True):
            if endpoint == '/secrets':
                return [{'name':'OPENAI_API_KEY'}] if key else []
            if endpoint == '/functions/community-review':
                return {'status':'ACTIVE', 'verify_jwt':jwt}
            self.assertEqual(endpoint, '/database/query')
            if not read_only:
                self.writes.append(sql)
                return []
            if sql == runner.READ:
                return [{'version':x} for x in (runner.OLD + runner.NEW if self.writes else versions)]
            if sql == runner.ADMIN:
                return [{'admin':True}]
            return [{'history':runner.HISTORY}]
        with patch('builtins.print'), patch.dict('os.environ', {'GITHUB_OUTPUT': ''}), patch.object(runner, 'api', fake), patch.object(runner.shutil, 'which', return_value='supabase'), \
                patch.object(runner.subprocess, 'run') as command, \
                patch('sys.argv', ['activer'] + (['--appliquer'] if apply else [])):
            self.command = command
            runner.main()

    def test_diagnostic_read_only(self):
        self.simulate(runner.OLD)
        self.assertEqual(self.writes, [])
        self.command.assert_not_called()

    def test_history_required(self):
        for versions in [[], runner.OLD[1:], runner.OLD + ['99999999999999']]:
            with self.assertRaises(SystemExit):
                self.simulate(versions, apply=True)
            self.command.assert_not_called()
            self.assertFalse(self.writes)

    def test_missing_moderation_key(self):
        with self.assertRaises(SystemExit):
            self.simulate(runner.OLD, key=False, apply=True)
        self.command.assert_not_called()
        self.assertFalse(self.writes)

    def test_check_jwt_before_migrations(self):
        with self.assertRaises(SystemExit):
            self.simulate(runner.OLD, apply=True, jwt=False)
        self.assertFalse(self.writes)

    def test_deployment(self):
        self.simulate(runner.OLD, apply=True)
        self.command.assert_called_once()
        self.assertEqual(self.writes,[runner.plan()])
        self.assertNotIn('INSERT INTO auth.users', self.writes[0])
        self.assertEqual(self.writes[0].count('EXECUTE $migration$'),9)

    def test_installed_read_only(self):
        self.simulate(runner.OLD + runner.NEW)
        self.assertFalse(self.writes)
        self.command.assert_not_called()
