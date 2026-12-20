"""Read the what-if form view and controller together for static contract checks."""
from pathlib import Path


def read_what_if_source(path: Path) -> str:
    return "\n".join((path.with_name("wealth-financial-income-what-if-form-view.js").read_text(encoding="utf-8"),
                      path.read_text(encoding="utf-8")))
