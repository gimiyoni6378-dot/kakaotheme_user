"""Import only Microsoft's Flat SVG assets from a pinned official revision."""
import concurrent.futures
import hashlib
import json
from pathlib import Path
import time
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
REVISION = '1ffb34c752ecf5d402f04cfb4b392c77f57c54bc'
BASE = f'https://raw.githubusercontent.com/microsoft/fluentui-emoji/{REVISION}/'
DEST = ROOT / 'assets/fluent-emoji'
DEST.mkdir(parents=True, exist_ok=True)
tree_file = ROOT / '.test-output/fluent-tree.json'
tree_file.parent.mkdir(exist_ok=True)
if not tree_file.exists():
    request = urllib.request.Request(f'https://api.github.com/repos/microsoft/fluentui-emoji/git/trees/{REVISION}?recursive=1', headers={'User-Agent': 'TalkTheme-Studio'})
    tree_file.write_bytes(urllib.request.urlopen(request, timeout=60).read())
inventory = json.loads(tree_file.read_text())
if inventory.get('truncated'):
    raise ValueError('Incomplete upstream tree')
tree = inventory['tree']
flat = [x for x in tree if '/Flat/' in x['path'] and x['path'].endswith('.svg')]
metadata = [x for x in tree if x['path'].startswith('assets/') and x['path'].endswith('/metadata.json')]
cache = ROOT / '.test-output/fluent-metadata'
cache.mkdir(exist_ok=True)


def get(path, target):
    if not target.exists():
        for attempt in range(5):
            try:
                request = urllib.request.Request(BASE + urllib.parse.quote(path), headers={'User-Agent': 'TalkTheme-Studio'})
                data = urllib.request.urlopen(request, timeout=45).read()
                target.write_bytes(data)
                break
            except Exception:
                if attempt == 4:
                    raise
                time.sleep(attempt + 1)
    return target.read_bytes()


def svg(item):
    # The full source path determines a unique, stable identifier, including skin tones.
    key = hashlib.sha256(item['path'].encode()).hexdigest()[:20]
    data = get(item['path'], DEST / (key + '.svg'))
    digest = hashlib.sha1(b'blob ' + str(len(data)).encode() + b'\0' + data).hexdigest()
    if digest != item['sha']:
        raise ValueError('Asset hash mismatch: ' + item['path'])
    if b'<script' in data.lower() or b'<image' in data.lower() or b'href=' in data.lower():
        raise ValueError('Unexpected external/active SVG: ' + item['path'])
    return item['path'], key


def meta(item):
    key = hashlib.sha256(item['path'].encode()).hexdigest()[:20]
    return item['path'].split('/')[1], json.loads(get(item['path'], cache / (key + '.json')))


with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
    files = list(pool.map(svg, flat))
    info = dict(pool.map(meta, metadata))

groups = {'Smileys & Emotion': 'faces', 'People & Body': 'people',
          'Animals & Nature': 'nature', 'Food & Drink': 'food',
          'Travel & Places': 'travel', 'Activities': 'activities',
          'Objects': 'objects', 'Symbols': 'symbols', 'Flags': 'flags'}
rows = []
for source, key in files:
    parts = source.split('/')
    m = info[parts[1]]
    name = m['cldr']
    category = groups.get(m['group'], 'objects')
    if any(word in name for word in ['heart', 'flower', 'rose', 'tulip', 'blossom', 'bouquet', 'hibiscus', 'lotus', 'hyacinth', 'rosette']):
        category = 'hearts-flowers'
    variant = ' / '.join(parts[2:-2])
    title = name + (' / ' + variant if variant else '')
    rows.append({'id': key, 'name': title, 'glyph': m.get('glyph', ''),
                 'category': category, 'keywords': ' '.join(m.get('keywords', []))})
license_text = get('LICENSE', DEST / 'LICENSE.txt').decode()
data = {'revision': REVISION, 'license': license_text, 'items': rows}
(ROOT / 'fluent-emoji-data.js').write_text('// Microsoft Fluent Emoji: Flat assets only. See assets/fluent-emoji/SOURCE.md.\nwindow.FLUENT_EMOJI_DATA = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')
print(json.dumps({'flatAssets': len(rows), 'bytes': sum(p.stat().st_size for p in DEST.glob('*.svg')),
                  'categories': {c: sum(r['category'] == c for r in rows) for c in set(r['category'] for r in rows)}}, ensure_ascii=False))
