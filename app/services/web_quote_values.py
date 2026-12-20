"""Extract numeric market quote arrays."""
from typing import Any


def _extract_quotes(resp: Any) -> list[float]:
    if isinstance(resp, Exception) or getattr(resp, "status_code", None) != 200:
        return []
    try:
        raw = resp.json().get("chart", {}).get("result", [{}])[0].get("indicators", {}).get("quote", [{}])[0].get("close", [])
        return [float(v) for v in raw if v is not None and float(v) > 0]
    except Exception:
        return []
