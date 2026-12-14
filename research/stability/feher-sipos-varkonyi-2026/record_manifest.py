import datetime
import hashlib
import json
import sys
from pathlib import Path

path = Path(sys.argv[1])
manifest = json.loads(path.read_text())
reference = 'fig9c_digitized.json'
if hashlib.sha256(path.with_name(reference).read_bytes()).hexdigest() != manifest['files_sha256'].get(reference):
    raise ValueError(f'{reference} differs from the recorded digitization')
replay, validation = (Path(p).read_text().strip() for p in sys.argv[2:])
if not replay or replay != validation:
    raise ValueError('inconsistent compiler or target for replay and validation')
date = datetime.datetime.now(datetime.timezone.utc).date()
manifest['platform'] = f'{replay}, {date}'
manifest['files_sha256'].update({
    name: hashlib.sha256(path.with_name(name).read_bytes()).hexdigest()
    for name in ('replay.json', 'published_comparison.json')
})
path.write_text(json.dumps(manifest, indent=2) + '\n')
