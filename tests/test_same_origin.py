from starlette.requests import Request
import pytest

from app.services.same_origin import is_same_origin


def request(origin=None, site=None, host='wealth.example', scheme='http'):
    headers = [(b'host', host.encode())]
    if origin is not None:
        headers.append((b'origin', origin.encode()))
    if site is not None:
        headers.append((b'sec-fetch-site', site.encode()))
    return Request(dict(type='http', scheme=scheme, server=('127.0.0.1', 4829),
                        path='/api/accounts/a/holdings-image-preview', query_string=b'', headers=headers))


@pytest.mark.parametrize('origin,site,host,scheme,expected', [
    ('https://wealth.example','same-origin','wealth.example','http',True),
    ('http://wealth.example','same-origin','wealth.example','http',True),
    ('https://wealth.example','same-origin','wealth.example','https',True),
    ('https://evil.example','cross-site','wealth.example','http',False),
    ('https://evil.example','same-origin','wealth.example','http',False),
    ('https://wealth.example',None,'wealth.example','http',False),
    ('https://wealth.example','same-site','wealth.example','http',False),
    (None,'same-origin','wealth.example','http',False),
    ('null','same-origin','wealth.example','http',False),
    ('https://wealth.example:8443','same-origin','wealth.example:8443','http',True),
    ('https://wealth.example:8443','same-origin','wealth.example','http',False),
])
def test_origin_validation(origin, site, host, scheme, expected):
    assert is_same_origin(request(origin, site, host, scheme)) is expected
