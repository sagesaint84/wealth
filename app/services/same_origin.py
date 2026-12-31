"""Browser same-origin validation for authenticated document previews."""
from urllib.parse import urlsplit


def _origin(value):
    try:
        parts = urlsplit(value or '')
        if parts.scheme not in {'http', 'https'} or not parts.hostname or parts.username or parts.password:
            return None
        return parts.scheme, parts.hostname.lower(), parts.port or (443 if parts.scheme == 'https' else 80)
    except ValueError:
        return None


def is_same_origin(request):
    """Allow TLS termination with a preserved Host and browser-confirmed same origin.

    Forwarded headers are deliberately not trusted here. Browsers supply
    Sec-Fetch-Site themselves; cross-site requests cannot set it to same-origin.
    """
    fetch_site = request.headers.get('sec-fetch-site')
    if fetch_site and fetch_site != 'same-origin':
        return False
    supplied = _origin(request.headers.get('origin') or request.headers.get('referer'))
    expected = _origin(str(request.url))
    if not supplied or not expected:
        return False
    if supplied == expected:
        return True
    return (fetch_site == 'same-origin' and expected[0] == 'http'
            and supplied[0] == 'https' and supplied[1] == expected[1]
            and (expected[2] == supplied[2] or (expected[2], supplied[2]) == (80, 443)))
