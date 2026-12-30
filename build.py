"""Build deterministic, explicitly allowlisted archives. No plugin execution."""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_STORED

root = Path(__file__).resolve().parent
out = root / 'dist'
if out.is_symlink():
    raise SystemExit('Refusing linked dist')
out.mkdir(exist_ok=True)
sources = ['LICENSE', 'plugin.js', 'README.md', 'COMPATIBILITY.md', 'RELEASE.md', 'build.py',
           'package.json', 'package-lock.json', 'tests/regression.test.mjs', 'tests/settings.test.mjs']


def emit(name, data):
    path = out / name
    if path.is_symlink():
        raise SystemExit('Refusing link: ' + name)
    if not path.exists():
        with path.open('xb') as f:
            f.write(data)
    if path.read_bytes() != data:
        raise SystemExit('Output mismatch: ' + name)


def build(kind, files):
    name = 'reply-pulse-0.2.1-' + kind + '.zip'
    buf = BytesIO()
    with ZipFile(buf, 'w', compression=ZIP_STORED) as z:
        for member, source in sorted(files.items()):
            path = root / source
            if path.resolve() != path or not path.is_file():
                raise SystemExit('Invalid input: ' + source)
            info = ZipInfo(member, (1980, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            z.writestr(info, path.read_bytes())
    data = buf.getvalue()
    emit(name, data)
    with ZipFile(out / name) as z:
        if z.namelist() != sorted(files) or z.testzip() is not None:
            raise SystemExit('Invalid ZIP: ' + name)
        for member, source in files.items():
            if z.read(member) != (root / source).read_bytes():
                raise SystemExit('Changed member: ' + member)
    return sha256(data).hexdigest() + '  ' + name + '\n'


pins = build('standalone', {'agent-reply-ring/plugin.js': 'plugin.js', 'agent-reply-ring/LICENSE': 'LICENSE'})
pins += build('source', {s: s for s in sources})
emit('SHA256SUMS', pins.encode('ascii'))
print(pins, end='')
