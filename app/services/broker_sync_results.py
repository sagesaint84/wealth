"""Shared broker sync response classification and display-safe error details."""

from types import ModuleType

from app.services.broker_holdings_sync import UnverifiedHoldingMarketError


def create_broker_sync_results(runtime: ModuleType):
    def _mask_sync_error(error: Exception, client: object | None = None) -> str:
        """Return a user-facing sync error without credentials or full account numbers."""
        detail = error.detail if isinstance(error, runtime.HTTPException) else str(error)
        text = str(detail)
        if client is not None:
            for attr in ("app_key", "app_secret", "account_no"):
                value = str(getattr(client, attr, "") or "")
                if value:
                    text = text.replace(value, f"{value[:4]}****" if attr == "account_no" else "********")
        text = runtime.re.sub(r"(?<!\d)\d{8,12}(?!\d)", lambda m: f"{m.group(0)[:4]}****", text)
        return text[:300]

    def _sync_error_status(error: Exception) -> str:
        if isinstance(error, UnverifiedHoldingMarketError):
            return "SCOPE_UNVERIFIED"
        if isinstance(error, (runtime.AccountSyncPersistenceError, runtime.FinancialStorageError)):
            return "PERSISTENCE_ERROR"
        text = str(error.detail if isinstance(error, runtime.HTTPException) else error)
        if any(marker in text for marker in ("응답 형식", "올바른 JSON", "항목 형식", "연속조회")):
            return "PARSE_ERROR"
        if isinstance(error, (runtime.HTTPException, runtime.KBOpenAPIError, runtime.TossOpenAPIError, runtime.NhPlugOpenAPIError, runtime.KISOpenAPIError, runtime.KiwoomOpenAPIError)):
            return "API_ERROR"
        return "INTERNAL_ERROR"

    def _unverified_holdings_response(broker: str, records: object) -> dict:
        state = (
            records.state.value
            if isinstance(records, runtime.BrokerHoldingsResult)
            else runtime.HoldingsResultState.UNKNOWN_EMPTY.value
        )
        return {
            "broker": broker,
            "status": "SCOPE_UNVERIFIED",
            "message": "잔고 응답의 계좌·시장 범위를 확인할 수 없어 기존 보유종목을 유지했습니다.",
            "count": 0,
            "holdings_valid": False,
            "holdings_state": state,
            "cash_valid": records.cash_valid if isinstance(records, runtime.BrokerHoldingsResult) else False,
            "cash_updated": False,
            "data_preserved": True,
        }

    def _holdings_success_status(records: object) -> str:
        return "CONFIRMED_EMPTY" if records.state == runtime.HoldingsResultState.AUTHORITATIVE_EMPTY else "SUCCESS"

    return _mask_sync_error, _sync_error_status, _unverified_holdings_response, _holdings_success_status
