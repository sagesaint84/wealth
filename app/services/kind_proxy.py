"""Optional, KIND-only outbound proxy configuration.

The proxy must be a separately operated endpoint with its own egress IP.
Running a proxy on the Wealth host leaves KIND seeing the same source IP.
"""

import os
from urllib.parse import urlsplit


def kind_proxy_options() -> dict[str, object]:
    value = os.getenv("KIND_PROXY_URL", "").strip()
    if not value:
        return {}
    parsed = urlsplit(value)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise ValueError("KIND_PROXY_URL must be an HTTP(S) proxy URL")
    return {"proxy": value, "trust_env": False}
