from __future__ import annotations

from collections.abc import Callable
from contextlib import AbstractContextManager

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app.services.portfolio import apply_stock_sector, get_default_sector, normalize_holding, upsert_holdings


class HoldingCreate(BaseModel):
    account_id: str | None = Field(default=None, max_length=100)
    broker: str = Field(min_length=1, max_length=60)
    account_name: str = Field(min_length=1, max_length=80)
    code: str = Field(default="", max_length=20)
    name: str = Field(min_length=1, max_length=80)
    quantity: float = Field(gt=0)
    avg_price: float = Field(ge=0)
    current_price: float = Field(ge=0)
    currency: str = "KRW"
    market: str = ""
    owner: str = "모두"
    sector: str | None = Field(default=None, max_length=120)


def create_holdings_routers(
    *,
    get_current_username: Callable[[Request], str],
    financial_user_locks: Callable[..., AbstractContextManager[None]],
    read_portfolio: Callable[..., dict],
    write_portfolio: Callable[..., None],
    get_family_members: Callable[[dict], list],
    get_dashboard: Callable[..., dict],
) -> tuple[APIRouter, APIRouter, APIRouter]:
    holdings_clear_router = APIRouter()
    holdings_collection_router = APIRouter()
    holding_update_router = APIRouter()

    @holdings_clear_router.post("/api/holdings/clear")
    async def clear_holdings_endpoint(request: Request) -> dict:
        """Clear all portfolio holdings."""
        username = get_current_username(request)
        with financial_user_locks(username, 'portfolio.json'):
            data = read_portfolio(username=username)
            data["holdings"] = []
            write_portfolio(data, username=username)
            return {"message": "모든 보유종목이 삭제되었습니다."}

    @holdings_collection_router.get("/api/holdings/signals")
    async def get_holding_signals(request: Request, owner: str = "모두") -> JSONResponse:
        from app.services.portfolio import read_portfolio_readonly
        from app.services.holding_signals import holdings_signals
        username = get_current_username(request)
        snapshot = read_portfolio_readonly(username)
        if owner not in set(get_family_members(snapshot)) | {"모두"}:
            raise HTTPException(400, "등록된 가족 구성원을 선택해 주세요.")
        from app.services.settings import get_effective_settings
        from app.services.user_manager import USERS_DIR
        result = await holdings_signals(snapshot, owner)
        settings = get_effective_settings(username,
                                          path=USERS_DIR / username / "settings.json",
                                          include_automation_status=False)
        result["display"] = settings["automation"]["holding_signals"]["display"]
        return JSONResponse(result, headers={"Cache-Control": "no-store"})

    @holdings_collection_router.get("/api/holdings/signal-backtest")
    async def holding_signal_backtest(request: Request, code: str, currency: str,
                                      owner: str = "모두") -> JSONResponse:
        import asyncio
        import httpx
        from datetime import datetime
        from app.services.portfolio import read_portfolio_readonly
        from app.services.web_finance import fetch_signal_daily_series
        from app.services.holding_signal_backtest import backtest_series

        snapshot = read_portfolio_readonly(username=get_current_username(request))
        if owner not in set(get_family_members(snapshot)) | {"모두"}:
            raise HTTPException(400, "등록된 가족 구성원을 선택해 주세요.")
        accounts = {a["id"]: a for a in snapshot.get("accounts", []) if a.get("id")}
        matches = [h for h in snapshot.get("holdings", [])
                   if str(h.get("code") or "").upper() == code.upper()
                   and h.get("currency") == currency and h.get("quantity", 0) > 0
                   and h.get("account_id") in accounts
                   and (owner == "모두" or (accounts[h["account_id"]].get("owner") or "모두") == owner)]
        if not matches or currency not in {"KRW", "USD"}:
            raise HTTPException(404, "선택한 보유종목을 찾을 수 없습니다.")
        hints = {str(h.get("market") or "").upper() for h in matches}
        kr_hints = {"KOSDAQ" if h in {"KOSDAQ", "KQ"} else "KOSPI"
                    for h in hints if h in {"KOSDAQ", "KQ", "KOSPI", "KS"}}
        if len(kr_hints) > 1:
            raise HTTPException(409, "종목 시장 정보가 일치하지 않습니다.")
        market = next(iter(kr_hints)) if kr_hints else "KRX" if currency == "KRW" else "US"
        try:
            fetched = await fetch_signal_daily_series(code.upper(), currency, market)
            if not fetched.get("value") or fetched.get("update_delayed"):
                result = {"status": "source_error", "rows": []}
            else:
                observed = datetime.fromisoformat(fetched["retrieved_at"]) if fetched.get("retrieved_at") else None
                result = await asyncio.to_thread(backtest_series, fetched["value"], observed_at=observed)
        except (ValueError, KeyError, TypeError, RuntimeError, OSError, httpx.HTTPError):
            result = {"status": "source_error", "rows": []}
        return JSONResponse(result, headers={"Cache-Control": "no-store"})

    @holdings_collection_router.post("/api/holdings", status_code=201)
    async def create_holding(payload: HoldingCreate, request: Request) -> dict:
        username = get_current_username(request)
        with financial_user_locks(username, 'portfolio.json'):
            data = read_portfolio(username=username)
            from app.services.holding_accounts import resolve_holding_account
            if payload.owner not in set(get_family_members(data)) | {"모두"}:
                raise HTTPException(400, "등록된 가족 구성원을 선택해 주세요.")
            try:
                account = resolve_holding_account(data, payload.model_dump())
            except ValueError as exc:
                raise HTTPException(400, str(exc)) from exc
            item = normalize_holding(payload.model_dump(), account["id"], account["broker"], account["name"], "manual")
            upsert_holdings(data, [item])
            if payload.sector is not None:
                apply_stock_sector(data["holdings"], item, payload.sector.strip() or get_default_sector(item["code"], item["name"]))
            write_portfolio(data, username=username)
            return {"message": "보유종목을 저장했습니다.", "dashboard": get_dashboard(username=username)}

    @holdings_collection_router.delete("/api/holdings/{holding_id}")
    async def delete_holding(holding_id: str, request: Request) -> dict:
        username = get_current_username(request)
        with financial_user_locks(username, 'portfolio.json'):
            data = read_portfolio(username=username)
            before = len(data["holdings"])
            data["holdings"] = [holding for holding in data["holdings"] if holding["id"] != holding_id]
            if before == len(data["holdings"]):
                raise HTTPException(404, "보유종목을 찾지 못했습니다.")
            # Registered accounts (including empty AccountInfo imports) survive a
            # holding deletion. Account removal has its own explicit endpoint.
            write_portfolio(data, username=username)
            return {"message": "보유종목을 삭제했습니다."}

    @holding_update_router.put("/api/holdings/{holding_id}")
    async def update_holding(holding_id: str, payload: HoldingCreate, request: Request) -> dict:
        username = get_current_username(request)
        with financial_user_locks(username, 'portfolio.json'):
            data = read_portfolio(username=username)
            current = next((item for item in data["holdings"] if item["id"] == holding_id), None)
            if current is None:
                raise HTTPException(404, "보유종목을 찾지 못했습니다.")
            from app.services.holding_accounts import resolve_holding_account
            if payload.owner not in set(get_family_members(data)) | {"모두"}:
                raise HTTPException(400, "등록된 가족 구성원을 선택해 주세요.")
            try:
                account = resolve_holding_account(data, payload.model_dump(), current=current)
            except ValueError as exc:
                raise HTTPException(400, str(exc)) from exc
            values = payload.model_dump()
            if payload.sector is None:
                values["sector"] = current.get("sector")
            item = normalize_holding(values, account["id"], account["broker"], account["name"], current.get("source", "manual"))
            item["id"] = holding_id
            data["holdings"] = [item if holding["id"] == holding_id else holding for holding in data["holdings"]]
            if payload.sector is not None:
                apply_stock_sector(data["holdings"], item, payload.sector.strip() or get_default_sector(item["code"], item["name"]))
            write_portfolio(data, username=username)
            return {"message": "보유종목을 수정했습니다.", "dashboard": get_dashboard(username=username)}

    return holdings_clear_router, holdings_collection_router, holding_update_router
