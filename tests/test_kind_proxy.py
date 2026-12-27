import pytest

from app.services.kind_proxy import kind_proxy_options


def test_kind_proxy_is_opt_in(monkeypatch):
    monkeypatch.delenv("KIND_PROXY_URL", raising=False)
    assert kind_proxy_options() == {}


def test_kind_proxy_uses_separate_http_egress(monkeypatch):
    monkeypatch.setenv("KIND_PROXY_URL", "http://proxy.example:3128")
    assert kind_proxy_options() == {
        "proxy": "http://proxy.example:3128",
        "trust_env": False,
    }


def test_kind_proxy_rejects_non_http_endpoint(monkeypatch):
    monkeypatch.setenv("KIND_PROXY_URL", "file:///tmp/proxy")
    with pytest.raises(ValueError, match="KIND_PROXY_URL"):
        kind_proxy_options()
