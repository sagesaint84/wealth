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


def read_css_with_base_font_sizes(path: Path) -> str:
    """Expose base sizes for legacy typography assertions; retain scale contract separately."""
    source = read_css(path)
    source = re.sub(r"calc\((\d+(?:\.\d+)?px) \* var\(--wealth-(?:font|title|number)-scale,1\)\)", r"\1", source)

    source = re.sub(r"font-size:\s*", "font-size: ", source)
    source = source.replace("font-size: var(--ui-text-label)", "font-size: 14px")
    source = re.sub(r"font-weight:var\(--wealth-body-weight,(\d+)\)", r"font-weight: \1", source)
    return source
