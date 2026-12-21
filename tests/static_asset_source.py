"""Read real split assets in dependency order for existing source-contract tests."""
import json
from pathlib import Path

DEPENDENCIES = json.loads(Path(__file__).with_name('static_asset_dependencies.json').read_text(encoding='utf-8'))


def read_static_bundle(path):
    path = Path(path)
    return '\n'.join([*(read_static_bundle(path.with_name(name)) for name in DEPENDENCIES.get(path.name, [])),
                      path.read_text(encoding='utf-8')])
