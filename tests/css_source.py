"""Expand local ordered stylesheet imports for static CSS contract tests."""
import re
from pathlib import Path
from urllib.parse import urlsplit


def read_css(path: Path) -> str:
    source = path.read_text(encoding="utf-8")
    pattern = r'@import\s+url\("([^"]+)"\);'

    def expand(match):
        target = Path(urlsplit(match.group(1)).path)
        assert target.name == str(target), target
        return read_css(path.parent / target)

    return re.sub(pattern, expand, source)
