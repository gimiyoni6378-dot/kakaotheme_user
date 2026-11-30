import os
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import worker


class ToolchainTests(unittest.TestCase):
    def test_snapshot_marker_reuses_prepared_toolchain_paths(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            java, sdk = root / 'prepared-java', root / 'prepared-sdk'
            for file in [java / 'bin/java', sdk / 'cmdline-tools/latest/bin/sdkmanager',
                         sdk / 'platforms/android-35/android.jar', sdk / 'build-tools/35.0.0/apksigner']:
                file.parent.mkdir(parents=True, exist_ok=True)
                file.touch()
            (root / 'toolchain-cache.json').write_text(json.dumps({'JAVA_HOME': str(java), 'ANDROID_HOME': str(sdk)}))
            with patch.object(worker, '__file__', str(root / 'worker.py')), \
                    patch.object(Path, 'home', return_value=root), \
                    patch.object(worker.shutil, 'which', return_value='/bin/tool'), \
                    patch.object(worker, 'run') as run:
                env = worker.install_toolchain({})
            run.assert_not_called()
            self.assertEqual(env['JAVA_HOME'], str(java))
            self.assertEqual(env['ANDROID_HOME'], str(sdk))

    def test_ready_toolchain_skips_sdk_download_and_license_processes(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            java = root / 'java'
            sdk = root / 'sdk'
            for file in [java / 'bin/java', sdk / 'cmdline-tools/latest/bin/sdkmanager',
                         sdk / 'platforms/android-35/android.jar', sdk / 'build-tools/35.0.0/apksigner']:
                file.parent.mkdir(parents=True, exist_ok=True)
                file.touch()
            with patch.dict(os.environ, JAVA_HOME=str(java), ANDROID_HOME=str(sdk),
                            SESSION_TOKEN='test-session', KEYSTORE_PASSWORD='test-key'), \
                    patch.object(Path, 'home', return_value=root), \
                    patch.object(worker.shutil, 'which', return_value='/bin/tool'), \
                    patch.object(worker, 'run') as run:
                env = worker.install_toolchain({})
            run.assert_not_called()
            self.assertNotIn('SESSION_TOKEN', env)
            self.assertNotIn('KEYSTORE_PASSWORD', env)


if __name__ == '__main__':
    unittest.main()
