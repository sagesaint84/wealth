"""Account holdings synchronization for KIWOOM."""

from __future__ import annotations

from types import ModuleType


def create_kiwoom_sync(runtime: ModuleType):
    async def sync_kiwoom_for_user(username: str, *, retry_transient: bool = False) -> dict:
        client = runtime.KiwoomOpenAPI(username=username)
        if not client.configured:
            return {"broker": "키움증권", "status": "CONFIG_REQUIRED", "message": "키움증권 OpenAPI 키가 설정되지 않았습니다.", "count": 0, "holdings_valid": False, "cash_valid": False, "data_preserved": True}
        try:
            records, retry_info = await runtime.fetch_account_holdings(client, "KIWOOM", retry_transient=retry_transient)
        except runtime.KiwoomOpenAPIError as exc:
            raise runtime.HTTPException(400, str(exc)) from exc
        if not isinstance(records, runtime.BrokerHoldingsResult) or not records.authoritative:
            return runtime._unverified_holdings_response("키움증권", records)
        with runtime.financial_user_locks(username, 'portfolio.json'):
            data = runtime._load_account_sync(username)
            cash_balances = data["settings"].setdefault("cash_balances", {})

            def resolve_kiwoom_account(data_accounts, acct_no, default_name):
                suffix = str(acct_no)[-4:] if acct_no else ""
                broker_accounts = [
                    a for a in data_accounts
                    if runtime.canonical_broker_account_identity(a.get("broker"))
                    == runtime.canonical_broker_account_identity("키움증권")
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

            account_map = {}
            for account in client.last_accounts:
                account_no = str(account.get("account_number", ""))
                default_name = account.get("account_name", f"키움증권 ({account_no[:4]}****)")
                suffix = account_no[-4:] if account_no else ""
                if account_no:
                    existing, account_scope_verified = resolve_kiwoom_account(data["accounts"], account_no, default_name)
                    if not account_scope_verified:
                        return runtime._unverified_holdings_response("키움증권", records)
                    if existing:
                        account_id = existing["id"]
                        account_name = existing["name"]  # 사용자 지정 이름 100% 보존
                        existing["source"] = "kiwoom_api"
                        existing["account_key"] = suffix
                        existing["account_no"] = account_no
                    else:
                        account_id = str(runtime.uuid.uuid4())
                        account_name = default_name
                        data["accounts"].append({
                            "id": account_id,
                            "broker": "키움증권",
                            "name": account_name,
                            "family_group": "All",
                            "source": "kiwoom_api",
                            "account_key": suffix,
                            "account_no": account_no,
                            "owner": "모두",
                        })
                    account_map[account_no] = (account_id, account_name)
                    if account_no in client.account_cash:
                        cash_balances.setdefault(account_id, {})
                        for ccy, amt in client.account_cash[account_no].items():
                            cash_balances[account_id][ccy] = amt

            holdings = []
            for record in records:
                acct_no = str(record.get("account_number", ""))
                if acct_no in account_map:
                    account_id, account_name = account_map[acct_no]
                else:
                    return runtime._unverified_holdings_response("키움증권", records)
                holdings.append(runtime.normalize_holding(record, account_id, "키움증권", account_name, "kiwoom_api"))

            scopes = runtime.resolve_scopes(records.scopes, account_map)
            if scopes is None:
                return runtime._unverified_holdings_response("키움증권", records)
            runtime.replace_holdings_in_scopes(data, holdings, source="kiwoom_api", scopes=scopes)
            data["settings"]["cash_balances"] = cash_balances
            runtime._mark_sync_success(data, "kiwoom")
            runtime._save_account_sync(data, username)
            status = runtime._holdings_success_status(records)
            message = "키움증권 국내 보유종목이 0개로 확인되어 KRW 예수금만 동기화했습니다." if not holdings else f"키움증권 국내 보유종목 {len(holdings)}개 및 KRW 예수금을 동기화했습니다."
            return {"broker": "키움증권", "status": status, "message": message, "count": len(holdings), "holdings_valid": True, "holdings_state": records.state.value, "cash_valid": True, "cash_updated": True, "data_preserved": False, **retry_info}


    return sync_kiwoom_for_user
