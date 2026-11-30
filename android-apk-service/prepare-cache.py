"""Run once in a fresh, operator-approved Sandbox before taking a toolchain snapshot.

Upload only worker.py, project.py, bubbles.py, theme-spec.json, and template.zip.
Never run this in a user build session or upload the production signing key.
"""
import hashlib
import json
import os
from pathlib import Path
import shutil
import time
import zipfile
import worker

root = Path(__file__).resolve().parent
if (root / 'signing.jks').exists() or os.environ.get('KEYSTORE_PASSWORD') or os.environ.get('SESSION_TOKEN'):
    raise SystemExit('Refusing to cache a signing key or an authenticated user build session')
start = time.monotonic()
env = worker.install_toolchain({})
results = {'toolchainSeconds': round(time.monotonic() - start, 2)}
for label in ('cold', 'warm'):
    project = root / ('cache-probe-' + label)
    if project.exists():
        raise SystemExit('Use a fresh cache-preparation session')
    with zipfile.ZipFile(root / 'template.zip') as archive:
        archive.extractall(project)  # Operator-bundled public template only.
    if label == 'warm':
        gradle = project / 'build.gradle.kts'
        gradle.write_text(gradle.read_text().replace('com.kakao.talk.theme.template', 'com.talktheme.studio.cacheprobe'))
    (project / 'gradlew').chmod(0o755)
    before = time.monotonic()
    worker.run(['./gradlew', '--no-daemon', '--build-cache', '--max-workers=2', 'assembleRelease'],
               cwd=project, env=env, timeout=420)
    apks = list((project / 'build/outputs/apk/release').glob('*-unsigned.apk'))
    if len(apks) != 1:
        raise RuntimeError('Cache verification did not produce one unsigned APK')
    results[label + 'BuildSeconds'] = round(time.monotonic() - before, 2)
    shutil.rmtree(project)
marker = {key: env[key] for key in ('JAVA_HOME', 'ANDROID_HOME')}
marker['templateSha256'] = hashlib.sha256((root / 'template.zip').read_bytes()).hexdigest()
(root / 'toolchain-cache.json').write_text(json.dumps(marker))
(root / 'cache-measurements.json').write_text(json.dumps(results))
print(json.dumps(results), flush=True)
