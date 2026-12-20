"""Account holdings synchronization for TOSS."""

from __future__ import annotations

from types import ModuleType


def create_toss_sync(runtime: ModuleType):
    async def sync_toss_for_user(username: str, *, retry_transient: bool = False) -> dict:
        client = runtime.TossOpenAPI(username=username)
        if not client.configured:
            return {"broker": "토스증권", "status": "CONFIG_REQUIRED", "message": "토스증권 OpenAPI 키가 설정되지 않았습니다.", "count": 0, "holdings_valid": False, "cash_valid": False, "data_preserved": True}
        try:
            records, retry_info = await runtime.fetch_account_holdings(client, "TOSS", retry_transient=retry_transient)
            toss_accounts = client.last_accounts
        except runtime.TossOpenAPIError as exc:
            raise runtime.HTTPException(400, str(exc)) from exc
        if not isinstance(records, runtime.BrokerHoldingsResult) or not records.authoritative:
            return runtime._unverified_holdings_response("토스증권", records)
        def resolve_toss_account(data_accounts, seq, acct_no, default_name):
            seq_str = str(seq) if seq is not None else ""
            suffix = str(acct_no)[-4:] if acct_no else ""
            broker_accounts = [
                a for a in data_accounts
                if runtime.canonical_broker_account_identity(a.get("broker"))
                == runtime.canonical_broker_account_identity("토스증권")
            ]
            exact = [a for a in broker_accounts if seq_str and a.get("account_key") == seq_str]
            if len(exact) == 1:
                return exact[0], True
            if len(exact) > 1:
                return None, False
            # Toss deliberately stores only the last four digits for API-created
            # accounts.  A manually entered full number can still be reconciled
            # safely when exactly one account shares that suffix; ambiguity is
            # deliberately left unverified rather than guessing an account.
            suffix_matches = [
                a for a in broker_accounts
                if suffix and runtime.normalize_broker_account_no(a.get("account_no")).endswith(suffix)
            ]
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

        preview = runtime._load_account_sync(username)
        for account in toss_accounts:
            seq = account.get("accountSeq")
            account_no = str(account.get("accountNo", ""))
            suffix = account_no[-4:] if account_no else ""
            default_name = f"토스증권 계좌 {suffix}" if suffix else (f"토스증권 계좌 {seq}" if seq is not None else "토스증권")
            _, verified = resolve_toss_account(preview["accounts"], seq, account_no, default_name)
            if not verified:
                return runtime._unverified_holdings_response("토스증권", records)
        buying_power = {}
        cash_failures = 0
        for account in toss_accounts:
            seq = account.get("accountSeq")
            if seq is not None:
                try:
                    bp, cash_retry = await runtime.read_account_with_retry(
                        lambda: client.get_buying_power(int(seq)), "TOSS", retry_transient=retry_transient,
                    )
                    if cash_retry:
                        retry_info.update(cash_retry)
                    buying_power[str(seq)] = bp
                except runtime.TossOpenAPIError as exc:
                    diagnostic = runtime.get_failure_diagnostic(exc)
                    retry_info.update({key: diagnostic[key] for key in ("failure_reason", "retryable")
                                       if key in diagnostic})
                    if diagnostic.get("retry_attempted"):
                        retry_info.update({key: diagnostic[key] for key in
                                           ("retry_attempted", "retry_recovered", "initial_failure_reason")})
                    cash_failures += 1
        with runtime.financial_user_locks(username, 'portfolio.json'):
            data = runtime._load_account_sync(username)
            cash = data["settings"].setdefault("toss_cash", {})
            cash_balances = data["settings"].setdefault("cash_balances", {})

            toss_map = {}
            cash_successes = 0
            for account in toss_accounts:
                seq = account.get("accountSeq")
                seq_str = str(seq) if seq is not None else ""
                account_no = str(account.get("accountNo", ""))
                suffix = account_no[-4:] if account_no else ""
                account_name_default = f"토스증권 계좌 {suffix}" if suffix else (f"토스증권 계좌 {seq}" if seq is not None else "토스증권")

                existing, account_scope_verified = resolve_toss_account(data["accounts"], seq, account_no, account_name_default)
                if not account_scope_verified:
                    return runtime._unverified_holdings_response("토스증권", records)
                if existing:
                    account_id = existing["id"]
                    account_name = existing["name"]  # 사용자가 변경한 이름을 100% 보존!
                    existing["source"] = "toss_api"
                    if seq_str:
                        existing["account_key"] = seq_str
                    if suffix:
                        existing["account_no"] = suffix
                else:
                    # 삭제되었거나 신규일 때 자동 복구 생성
                    account_id = str(runtime.uuid.uuid4())
                    account_name = account_name_default
                    data["accounts"].append({
                        "id": account_id,
                        "broker": "토스증권",
                        "name": account_name,
                        "family_group": "All",
                        "source": "toss_api",
                        "account_key": seq_str,
                        "account_no": suffix,
                        "owner": "모두",
                    })

                toss_map[seq_str] = (account_id, account_name)
                if seq_str in buying_power:
                    bp = buying_power[seq_str]
                    cash[str(seq)] = bp
                    cash_balances[account_id] = bp
                    cash_successes += 1

            data["settings"]["toss_cash"] = cash
            data["settings"]["cash_balances"] = cash_balances
            holdings = []
            for record in records:
                acct_key = str(record.get("account_key", ""))
                if acct_key in toss_map:
                    account_id, account_name = toss_map[acct_key]
                else:
                    return runtime._unverified_holdings_response("토스증권", records)
                holdings.append(runtime.normalize_holding(record, account_id, "토스증권", account_name, "toss_api"))

            scopes = runtime.resolve_scopes(records.scopes, toss_map)
            if scopes is None:
                return runtime._unverified_holdings_response("토스증권", records)
            runtime.replace_holdings_in_scopes(data, holdings, source="toss_api", scopes=scopes)
            runtime._mark_sync_success(data, "toss")
            runtime._save_account_sync(data, username)
            status = "PARTIAL_SUCCESS" if cash_failures else runtime._holdings_success_status(records)
            message = "토스증권 보유종목이 0개로 확인되었습니다." if not holdings else f"토스증권 보유종목 {len(holdings)}개를 동기화했습니다."
            message += " 예수금 조회 실패 계좌의 기존 데이터는 유지했습니다." if cash_failures else " 예수금도 동기화했습니다."
            return {"broker": "토스증권", "status": status, "message": message, "count": len(holdings), "holdings_valid": True, "holdings_state": records.state.value, "cash_valid": not cash_failures, "cash_updated": bool(cash_successes), "data_preserved": bool(cash_failures), **retry_info}


    return sync_toss_for_user
