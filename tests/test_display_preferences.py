"""Display settings use user-scoped storage without changing financial data."""
from copy import deepcopy

import pytest

from app.services import display_preferences as display, portfolio
from regression_support import empty_portfolio, import_main_without_loading_real_env


@pytest.fixture
def users(tmp_path, monkeypatch):
    def directory(username=None):
        path = tmp_path / (username or "alice")
        path.mkdir(exist_ok=True)
        return path
    monkeypatch.setattr("app.services.user_manager.get_user_data_dir", directory)
    for user in ("alice", "bob"):
        portfolio.write_financial_json(directory(user) / "portfolio.json",
            empty_portfolio(bank_accounts=[{"id": user, "balance": 123456}], settings={"existing": "preserved"}))
    return directory


def test_migration_and_scoped_storage(users):
    old = {"title_font": "serif", "title_size": "large", "body_font": "system", "body_size": "small"}
    migrated = display.validate(old)
    assert migrated["title_weight"] == "default"
    assert migrated["number_tabular"] is True
    assert migrated["caption_size"] == "inherit"
    assert display.validate({"font": "system", "size": "large"})["body_font"] == "system"
    path = users("alice") / "portfolio.json"
    before = portfolio.read_financial_json(path)
    assert display.save_display("alice", migrated) == migrated
    assert display.read_display("alice") == migrated
    after = deepcopy(portfolio.read_financial_json(path))
    del after["settings"]["display_preferences"]
    assert after == before
    assert display.read_display("bob") == display.DEFAULT


@pytest.mark.parametrize("change", [
    {"title_weight": "9999"}, {"number_tabular": "yes"}, {"body_leading": "invalid"},
    {"number_font": "url(evil)"}, {"caption_size": "invalid"}, {"chart_font": "invalid"}, {"extra": True},
])
def test_invalid_values_leave_storage_unchanged(users, change):
    path = users("alice") / "portfolio.json"
    before = path.read_bytes()
    with pytest.raises(ValueError):
        display.save_display("alice", {**display.DEFAULT, **change})
    assert path.read_bytes() == before


def test_api_auth_and_round_trip(users, monkeypatch):
    from fastapi.testclient import TestClient
    main = import_main_without_loading_real_env()
    monkeypatch.setattr("app.services.user_manager.get_user_by_name", lambda name: {"username": name, "role": "user"})
    with TestClient(main.app) as client:
        assert client.get("/api/display-preferences").status_code == 401
        client.cookies.set(main.COOKIE_NAME, main._serializer.dumps({"user": "alice", "role": "user"}))
        value = {**display.DEFAULT, "number_font": "mono", "title_weight": "bold", "body_leading": "relaxed",
                 "caption_size": "large", "control_size": "small", "table_font": "system", "chart_size": "large"}
        assert client.put("/api/display-preferences", json=value).json() == value
        assert client.get("/api/display-preferences").json() == value
        assert client.put("/api/display-preferences", json={**value, "username": "bob"}).status_code == 400
        assert display.read_display("bob") == display.DEFAULT


def test_all_typography_fields_persist_together(users):
    value = {**display.DEFAULT,
        "title_font": "serif", "title_size": "larger", "title_weight": "bold",
        "body_font": "system", "body_size": "small", "body_weight": "medium",
        "body_leading": "relaxed", "number_font": "mono", "number_size": "large",
        "number_weight": "semibold", "number_tabular": False,
        "caption_font": "serif", "caption_size": "large",
        "control_font": "system", "control_size": "small",
        "table_font": "serif", "table_size": "larger",
        "chart_font": "system", "chart_size": "large",
        "code_font": "mono", "code_size": "small", "icon_size": "larger"}
    assert set(value) == set(display.DEFAULT)
    assert display.save_display("alice", value) == value
    assert display.read_display("alice") == value
    assert display.read_display("bob") == display.DEFAULT
