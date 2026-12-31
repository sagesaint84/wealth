import asyncio
from contextlib import nullcontext
from copy import deepcopy

import pytest
from fastapi import HTTPException

from app.routers.accounts import create_accounts_routers


@pytest.fixture
def account_update():
    data = {
        "accounts": [{"id": "a", "name": "ISA", "broker": "Broker"},
                     {"id": "b", "name": "Other", "broker": "Broker"}],
        "holdings": [{"id": "h", "account_id": "a", "quantity": 12, "avg_price": 50},
                     {"id": "other", "account_id": "b", "quantity": 4}],
        "settings": {},
    }
    writes = []
    routers = create_accounts_routers(
        get_current_username=lambda request: "synthetic",
        financial_user_locks=lambda *args: nullcontext(),
        read_portfolio=lambda **kwargs: deepcopy(data),
        write_portfolio=lambda value, **kwargs: writes.append(deepcopy(value)),
        get_family_members=lambda value: ["모두"],
        get_dashboard=lambda **kwargs: {},
    )
    endpoint = next(r.endpoint for r in routers[2].routes
                    if r.path == "/api/accounts/{account_id}" and "PUT" in r.methods)
    def update(changes):
        return asyncio.run(endpoint("a", {"name": "ISA", "holding_quantities": changes}, None))
    return update, writes


def test_account_quantity_changes_are_scoped_and_preserve_other_fields(account_update):
    update, writes = account_update
    update([{"id": "h", "quantity": 15.5, "original_quantity": 12}])
    assert writes[0]["holdings"][0]["quantity"] == 15.5
    assert writes[0]["holdings"][0]["avg_price"] == 50
    assert writes[0]["holdings"][1]["quantity"] == 4


def test_average_price_is_saved_to_the_same_holding(account_update):
    update, writes = account_update
    update([{"id": "h", "quantity": 12, "original_quantity": 12,
             "avg_price": 51.25, "original_avg_price": 50}])
    assert writes[0]["holdings"][0]["avg_price"] == 51.25
    assert writes[0]["holdings"][0]["quantity"] == 12


def test_exact_purchase_amount_is_saved_with_position(account_update):
    update, writes = account_update
    update([{"id": "h", "quantity": 12, "original_quantity": 12,
             "avg_price": 51.25, "original_avg_price": 50,
             "purchase_amount": 615, "original_purchase_amount": None}])
    assert writes[0]["holdings"][0]["purchase_amount"] == 615
    assert "purchase_amount" not in writes[0]["holdings"][1]


@pytest.mark.parametrize("amount,previous", [(-1, None), (float("inf"), None), (615, 600)])
def test_invalid_or_stale_purchase_amount_is_rejected(account_update, amount, previous):
    update, writes = account_update
    with pytest.raises(HTTPException):
        update([{"id": "h", "quantity": 12, "original_quantity": 12,
                 "purchase_amount": amount, "original_purchase_amount": previous}])
    assert not writes


@pytest.mark.parametrize("price,original", [(-1, 50), (float("inf"), 50), (55, 49)])
def test_invalid_or_stale_average_price_is_rejected(account_update, price, original):
    update, writes = account_update
    with pytest.raises(HTTPException):
        update([{"id": "h", "quantity": 12, "original_quantity": 12,
                 "avg_price": price, "original_avg_price": original}])
    assert not writes


@pytest.mark.parametrize("changes", [
    [{"id": "other", "quantity": 8, "original_quantity": 4}],
    [{"id": "h", "quantity": 0, "original_quantity": 12}],
    [{"id": "h", "quantity": 15, "original_quantity": 11}],
    [{"id": "h", "quantity": float("nan"), "original_quantity": 12}],
    [{"id": "h", "quantity": 15, "original_quantity": 12}] * 2,
])
def test_invalid_or_stale_changes_do_not_write(account_update, changes):
    update, writes = account_update
    with pytest.raises(HTTPException):
        update(changes)
    assert not writes
