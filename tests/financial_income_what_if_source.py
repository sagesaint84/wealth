"""Read the what-if form, model, request, view and controller for static contract checks."""
from pathlib import Path


def read_what_if_source(path: Path) -> str:
    return "\n".join(path.with_name(name).read_text(encoding="utf-8") for name in (
        "wealth-financial-income-what-if-form-view.js",
        "wealth-financial-income-what-if-model.js",
        "wealth-financial-income-what-if-request.js",
        "wealth-financial-income-what-if-result-view.js",
        "wealth-financial-income-what-if-benefits.js",
        path.name,
    ))
