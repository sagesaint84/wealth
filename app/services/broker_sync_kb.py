"""Account holdings synchronization for KB."""

from __future__ import annotations

from types import ModuleType


def create_kb_sync(runtime: ModuleType):
    async def sync_kb_for_user(username: str, *, retry_transient: bool = False) -> dict:
        """Retry only read-only holdings fetches, opted in by account pre-sync.

    All authority checks and persistence remain outside the retry loop. The
    sync-all user lock remains held across both fetches and their short delay.
    """
        client = runtime.KBOpenAPI(username=username)
        if not client.configured:
            return {"broker": "KB증권", "status": "CONFIG_REQUIRED", "message": "KB증권 OpenAPI 키가 설정되지 않았습니다.", "count": 0, "holdings_valid": False, "cash_valid": False, "data_preserved": True, "warnings": []}
        try:
            records, retry_info = await runtime.fetch_account_holdings(client, "KB", retry_transient=retry_transient)
        except Exception as exc:
            diagnostic = runtime.get_failure_diagnostic(exc)
            failure = runtime.HTTPException(400, diagnostic.get("failure_reason", "KB_FETCH_INTERNAL_ERROR"))
            failure.kb_sync_diagnostic = diagnostic
            raise failure from exc

        def unverified_result() -> dict:
            result = runtime._unverified_holdings_response("KB증권", records)
            if retry_info:
                result.update({**retry_info, "retry_recovered": False})
            return result

        if not isinstance(records, runtime.BrokerHoldingsResult) or not records.authoritative:
            return unverified_result()
        # Preserve scope validation before optional quote reads; revalidate the
        # latest account again inside the commit after those asynchronous reads.
        preview = runtime._load_account_sync(username)
        existing, verified = runtime._resolve_kb_sync_account(preview)
        if not verified or runtime.resolve_scopes(records.scopes, {"kb_primary": ("preview", "KB")}) is None:
            return unverified_result()
        holdings = [runtime.normalize_holding(record, existing["id"] if existing else "",
                                     "KB증권", existing["name"] if existing else "", "kb_api")
                    for record in records]
        prices, warnings = await client.refresh_prices(holdings)
        with runtime.financial_user_locks(username, 'portfolio.json'):
            data = runtime._load_account_sync(username)

            existing, verified = runtime._resolve_kb_sync_account(data)
            if not verified:
                return unverified_result()

            if existing:
                account_id = existing["id"]
                account_name = existing["name"]  # 사용자가 변경한 이름을 100% 보존!
                existing["source"] = "kb_api"
                existing["account_key"] = "kb_primary"
            else:
                # 삭제되었거나 신규일 때 자동 복구 생성
                account_id = str(runtime.uuid.uuid4())
                account_name = "KB OpenAPI 동기화 계좌"
                data["accounts"].append({
                    "id": account_id,
                    "broker": "KB증권",
                    "name": account_name,
                    "family_group": "All",
                    "source": "kb_api",
                    "account_key": "kb_primary",
                    "owner": "모두",
                })

            for holding in holdings:
                holding["account_id"] = account_id
                holding["account_name"] = account_name
            scopes = runtime.resolve_scopes(records.scopes, {"kb_primary": (account_id, account_name)})
            if scopes is None:
                return unverified_result()
            for holding in holdings:
                price = prices.get(holding["id"])
                if price:
                    holding["current_price"] = price
                    if holding["avg_price"] == 0:
                        holding["avg_price"] = price
            runtime.replace_holdings_in_scopes(data, holdings, source="kb_api", scopes=scopes)
            runtime._mark_sync_success(data, "kb")
            runtime._save_account_sync(data, username)
            status = runtime._holdings_success_status(records)
            message = "KB증권 보유종목이 0개로 확인되었습니다." if not holdings else f"KB증권 보유종목 {len(holdings)}개를 동기화했습니다."
            return {"broker": "KB증권", "status": status, "message": message, "count": len(holdings), "holdings_valid": True, "holdings_state": records.state.value, "cash_valid": False, "cash_updated": False, "data_preserved": False, "warnings": warnings[:10], **retry_info}


    return sync_kb_for_user
