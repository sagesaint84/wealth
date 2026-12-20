"""Account holdings synchronization for NAMOO."""

from __future__ import annotations

from types import ModuleType


def create_namoo_sync(runtime: ModuleType):
    async def sync_namoo_for_user(username: str, *, retry_transient: bool = False) -> dict:
        client = runtime.NhPlugOpenAPI(username=username)
        if not client.configured:
            return {"broker": "NH투자증권(나무)", "status": "CONFIG_REQUIRED", "message": "나무증권 OpenAPI 키가 설정되지 않았습니다.", "count": 0, "holdings_valid": False, "cash_valid": False, "data_preserved": True}
        try:
            records, retry_info = await runtime.fetch_account_holdings(client, "NH", retry_transient=retry_transient)
        except runtime.NhPlugOpenAPIError as exc:
            detail = str(exc)
            if isinstance(exc, runtime.NhPlugRateLimitError) or "IGW42903" in detail or "거래건수를 초과" in detail:
                detail = "나무증권 API 호출 한도를 초과했습니다(IGW42903). 잠시 후 다시 시도해 주세요. 기존 데이터는 유지했습니다."
            raise runtime.HTTPException(429 if isinstance(exc, runtime.NhPlugRateLimitError) or "IGW42903" in str(exc) else 400, detail) from exc
        if not isinstance(records, runtime.BrokerHoldingsResult) or not records.authoritative:
            return runtime._unverified_holdings_response("NH투자증권(나무)", records)
        with runtime.financial_user_locks(username, 'portfolio.json'):
            data = runtime._load_account_sync(username)
            cash_balances = data["settings"].setdefault("cash_balances", {})

            def resolve_namoo_account(data_accounts, acct_no, default_name):
                suffix = str(acct_no)[-4:] if acct_no else ""
                broker_accounts = [
                    a for a in data_accounts
                    if runtime.canonical_broker_account_identity(a.get("broker"))
                    == runtime.canonical_broker_account_identity("NH투자증권(나무)")
                ]
                exact = [a for a in broker_accounts if runtime.normalize_broker_account_no(a.get("account_no")) == runtime.normalize_broker_account_no(acct_no)]
                if len(exact) == 1:
                    return exact[0], True
                if len(exact) > 1:
                    return None, False
                suffix_matches = [a for a in broker_accounts if suffix and a.get("account_key") == suffix]
                if len(suffix_matches) == 1:
                    return suffix_matches[0], True
                if len(suffix_matches) > 1:
                    return None, False
                name_matches = [
                    a for a in broker_accounts
                    if (suffix and suffix in a.get("name", "")) or a.get("name") == default_name
                ]
                if len(name_matches) == 1:
                    return name_matches[0], True
                return None, True

            account_map = {}  # acct_no -> (account_id, account_name)
            for account in client.last_accounts:
                account_no = str(account.get("acct_no", ""))
                default_name = client._account_name(account)
                suffix = account_no[-4:] if account_no else ""
                if account_no:
                    existing, account_scope_verified = resolve_namoo_account(data["accounts"], account_no, default_name)
                    if not account_scope_verified:
                        return runtime._unverified_holdings_response("NH투자증권(나무)", records)
                    if existing:
                        account_id = existing["id"]
                        account_name = existing["name"]  # 사용자가 변경한 이름을 100% 보존!
                        existing["source"] = "nhplug_api"
                        existing["account_key"] = suffix
                        existing["account_no"] = account_no
                    else:
                        # 삭제되었거나 신규일 때 자동 복구 생성
                        account_id = str(runtime.uuid.uuid4())
                        account_name = default_name
                        data["accounts"].append({
                            "id": account_id,
                            "broker": "NH투자증권(나무)",
                            "name": account_name,
                            "family_group": "All",
                            "source": "nhplug_api",
                            "account_key": suffix,
                            "account_no": account_no,
                            "owner": "모두",
                        })
                    account_map[account_no] = (account_id, account_name)
                    if account_no in client.account_cash:
                        cash_balances[account_id] = client.account_cash[account_no]

            holdings = []
            for record in records:
                acct_key = str(record.get("account_key", ""))
                if acct_key in account_map:
                    account_id, account_name = account_map[acct_key]
                else:
                    return runtime._unverified_holdings_response("NH투자증권(나무)", records)
                holdings.append(runtime.normalize_holding(record, account_id, "NH투자증권(나무)", account_name, "nhplug_api"))

            scopes = runtime.resolve_scopes(records.scopes, account_map)
            if scopes is None:
                return runtime._unverified_holdings_response("NH투자증권(나무)", records)
            runtime.replace_holdings_in_scopes(data, holdings, source="nhplug_api", scopes=scopes)
            data["settings"]["cash_balances"] = cash_balances
            runtime._mark_sync_success(data, "nh")
            runtime._save_account_sync(data, username)
            status = runtime._holdings_success_status(records)
            message = "나무증권 보유종목이 0개로 확인되어 예수금만 동기화했습니다." if not holdings else f"나무증권 보유종목 {len(holdings)}개 및 예수금을 동기화했습니다."
            return {"broker": "NH투자증권(나무)", "status": status, "message": message, "count": len(holdings), "holdings_valid": True, "holdings_state": records.state.value, "cash_valid": True, "cash_updated": True, "data_preserved": False, **retry_info}


    return sync_namoo_for_user
