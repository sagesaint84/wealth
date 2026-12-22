from pathlib import Path

STATIC = Path(__file__).resolve().parents[1] / "app" / "static"


def dividend_source_text():
    return "\n".join((STATIC / name).read_text(encoding="utf-8") for name in (
        "wealth-dividend-presentation-model.js",
        "wealth-dividend-preferences.js",
        "wealth-dividend-intelligence-view.js",
        "wealth-dividend-source.js",
    ))
