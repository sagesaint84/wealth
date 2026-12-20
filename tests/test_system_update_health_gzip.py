import gzip
import io
import urllib.error

import pytest

from app.updater.host import DockerHost


class Response:
    def __init__(self, body=b"ok", status=200, encoding=None):
        self.body = body
        self.status = status
        self.headers = {"Content-Encoding": encoding} if encoding else {}

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def read(self, _size=-1):
        return self.body

    def close(self):
        pass


class Opener:
    def __init__(self, assets):
        self.assets = iter(assets)
        self.urls = []

    def open(self, request, timeout=3):
        url = request if isinstance(request, str) else request.full_url
        self.urls.append(url)
        if url.endswith("/"):
            raise urllib.error.HTTPError(url, 307, "redirect", {}, io.BytesIO())
        response = next(self.assets)
        if isinstance(response, Exception):
            raise response
        return response


def check(monkeypatch, css):
    opener = Opener([Response(b"javascript"), css])
    monkeypatch.setattr("app.updater.host.urllib.request.build_opener", lambda *_: opener)
    return DockerHost().healthy(), opener


@pytest.mark.parametrize("size", [574, 1023])
def test_small_uncompressed_css_is_healthy(monkeypatch, size):
    healthy, opener = check(monkeypatch, Response(b"x" * size))
    assert healthy
    assert opener.urls[-1].endswith("wealth-layout.css")


def test_1024_byte_css_gzip_is_decompressed_and_healthy(monkeypatch):
    original = b"x" * 1024
    healthy, _ = check(monkeypatch, Response(gzip.compress(original), encoding="gzip"))
    assert healthy


@pytest.mark.parametrize("response", [
    Response(b"x" * 1024),
    Response(b"not-gzip", encoding="gzip"),
    Response(b"", status=404),
    Response(b"", status=500),
    Response(b""),
])
def test_invalid_css_responses_fail_health_check(monkeypatch, response):
    healthy, _ = check(monkeypatch, response)
    assert not healthy


def test_normal_large_gzip_javascript_and_css_remain_healthy(monkeypatch):
    assets = [
        Response(gzip.compress(b"j" * 2048), encoding="gzip"),
        Response(gzip.compress(b"c" * 4096), encoding="gzip"),
    ]
    opener = Opener(assets)
    monkeypatch.setattr("app.updater.host.urllib.request.build_opener", lambda *_: opener)
    assert DockerHost().healthy()


def test_gzip_decoded_size_limit(monkeypatch):
    healthy, _ = check(monkeypatch, Response(gzip.compress(b'x' * 8_000_001), encoding='gzip'))
    assert not healthy


def test_health_diagnostic_identifies_invalid_gzip_without_body(monkeypatch):
    opener=Opener([Response(b'javascript'),Response(b'sensitive-body',encoding='gzip')])
    monkeypatch.setattr('app.updater.host.urllib.request.build_opener',lambda *_:opener)
    driver=DockerHost()
    assert not driver.healthy()
    assert driver.last_health_diagnostic['reason']=='INVALID_GZIP'
    assert driver.last_health_diagnostic['path']=='/static/wealth-layout.css'
    assert driver.last_health_diagnostic['status']==200
    assert 'sensitive-body' not in str(driver.last_health_diagnostic)


def test_css_import_dependency_is_requested(monkeypatch):
    opener=Opener([Response(b'javascript'),Response(b'@import url("module.css?v=1");'),Response(b'body{}')])
    monkeypatch.setattr('app.updater.host.urllib.request.build_opener',lambda *_:opener)
    assert DockerHost().healthy()
    assert opener.urls[-1].endswith('/static/module.css?v=1')


@pytest.mark.parametrize('failure',[Response(b'<!doctype html><html>error</html>'),
    urllib.error.HTTPError('http://127.0.0.1:4829/static/module.css',404,'missing',{},io.BytesIO())])
def test_css_import_missing_or_html_fails(monkeypatch,failure):
    opener=Opener([Response(b'javascript'),Response(b'@import "module.css";'),failure])
    monkeypatch.setattr('app.updater.host.urllib.request.build_opener',lambda *_:opener)
    driver=DockerHost()
    assert not driver.healthy()
    assert driver.last_health_diagnostic['reason'] in {'ASSET_HTML_RESPONSE','ASSET_HTTP_ERROR'}


def test_css_import_external_path_rejected(monkeypatch):
    healthy,_=check(monkeypatch,Response(b'@import "https://example.com/remote.css";'))
    assert not healthy


def test_static_content_type_mismatch_fails(monkeypatch):
    response=Response(b'body{}');response.headers['Content-Type']='text/html'
    healthy,_=check(monkeypatch,response)
    assert not healthy

