"""Ledger operations delegated by the public ledger facade.

The facade retains locking and interest decorators and supplies its runtime
services for compatibility with existing integrations and recovery tests.
"""
from __future__ import annotations
from typing import Any

def add_transaction(payload: dict[str, Any], username: str | None = None) -> dict[str, Any]:
    from app.services import ledger as services
    data = services.read_ledger(username=username)
    tx_id = payload.get("id") or str(services.uuid.uuid4())
    tx_type = str(payload.get("type") or "expense")
    amount = max(0.0, float(payload.get("amount") or 0.0))
    linked_acc_id = str(payload.get("account_id") or "").strip()
    linked_acc_name = str(payload.get("account_name") or "").strip()
    card_id = str(payload.get("card_id") or "").strip()
    card_name = str(payload.get("card_name") or "").strip()
    is_card = bool(card_id or payload.get("is_card_payment", False))

    # Calculate delta for account balance
    # 신용카드 지출인 경우 즉시 은행 계좌를 차감하지 않고 카드에 누적
    balance_result: dict[str, Any] = {
        "applied_delta": 0.0,
        "balance_delta_version": services.BALANCE_DELTA_VERSION,
        "changed": False,
    }
    portfolio_before = None
    portfolio_after = None
    apply_to_account = bool(payload.get("apply_to_account", False) or linked_acc_id)
    if apply_to_account and linked_acc_id and amount > 0 and not is_card:
        from app.services.portfolio import read_portfolio

        requested_delta = amount if tx_type == "income" else -amount
        portfolio_after = read_portfolio(username)
        portfolio_before = services.deepcopy(portfolio_after)
        balance_result = services._apply_balance_delta_to_portfolio(
            portfolio_after,
            linked_acc_id,
            requested_delta,
        )

    tx = {
        "id": tx_id,
        "date": str(payload.get("date") or services.date.today().isoformat()),
        "type": tx_type,
        "amount": amount,
        "category": str(payload.get("category") or "식비/외식"),
        "owner": str(payload.get("owner") or "모두"),
        "pay_method": str(payload.get("pay_method") or (card_name if is_card else "신용/체크카드")),
        "card_id": card_id,
        "card_name": card_name,
        "is_card_payment": is_card,
        "is_settled": False if is_card else True,
        "account_id": linked_acc_id,
        "account_name": linked_acc_name,
        "merchant": str(payload.get("merchant") or payload.get("description") or "").strip(),
        "memo": str(payload.get("memo") or "").strip(),
        "is_recurring": bool(payload.get("is_recurring", False)),
        "created_at": services.datetime.now().isoformat(),
    }
    if "mirror_to_dividend_interest" in payload:
        tx["mirror_to_dividend_interest"] = bool(payload["mirror_to_dividend_interest"])
        tx["linked_interest_record_id"] = str(payload.get("linked_interest_record_id") or "")
    services._set_balance_metadata(tx, balance_result)
    data["transactions"].append(tx)
    services._commit_ledger_and_portfolio(
        data,
        username,
        portfolio_before=portfolio_before if balance_result["changed"] else None,
        portfolio_after=portfolio_after if balance_result["changed"] else None,
    )
    return tx


def update_transaction(tx_id: str, payload: dict[str, Any], username: str | None = None) -> dict[str, Any] | None:
    from app.services import ledger as services
    data = services.read_ledger(username=username)
    for idx, tx in enumerate(data.get("transactions", [])):
        if tx.get("id") == tx_id:
            old_version = tx.get("balance_delta_version")
            old_v3_effect = None
            old_delta = 0.0
            if old_version == services.OVERDRAFT_BALANCE_DELTA_VERSION:
                old_v3_effect = services._get_v3_balance_effect(tx)
                old_delta = old_v3_effect["net_delta"]
            else:
                old_delta = services._get_reversible_applied_delta(tx)
            old_acc_id = str(tx.get("account_id") or "").strip()

            updated_tx = services.deepcopy(tx)
            if "mirror_to_dividend_interest" in payload:
                updated_tx["mirror_to_dividend_interest"] = bool(payload["mirror_to_dividend_interest"])
                updated_tx["linked_interest_record_id"] = str(payload.get("linked_interest_record_id") or "")
            for k in ["date", "type", "category", "owner", "pay_method", "card_id", "card_name", "is_card_payment", "is_settled", "account_id", "account_name", "merchant", "memo", "is_recurring"]:
                if k in payload:
                    if k in ["is_recurring", "is_card_payment", "is_settled"]:
                        updated_tx[k] = bool(payload[k])
                    else:
                        updated_tx[k] = str(payload[k]).strip() if payload[k] is not None else ""
            if "amount" in payload:
                updated_tx["amount"] = max(0.0, float(payload["amount"]))

            new_acc_id = str(updated_tx.get("account_id") or "").strip()
            new_amount = float(updated_tx.get("amount") or 0.0)
            new_type = str(updated_tx.get("type") or "expense")
            is_card = bool(updated_tx.get("card_id") or updated_tx.get("is_card_payment", False))
            apply_to_account = bool(payload.get("apply_to_account", False) or new_acc_id)

            portfolio_before = None
            portfolio_after = None
            needs_old_balance = bool(
                old_acc_id and (old_v3_effect is not None or abs(old_delta) > 1e-6)
            )
            needs_new_balance = bool(
                apply_to_account and new_acc_id and new_amount > 0 and not is_card
            )
            if needs_old_balance or needs_new_balance:
                from app.services.portfolio import read_portfolio

                portfolio_after = read_portfolio(username)
                portfolio_before = services.deepcopy(portfolio_after)

            # Same-pair edits are one net adjustment. Validating an intermediate
            # reversal can reject a valid edit when later spending used the income.
            same_pair_edit = bool(old_v3_effect is not None and needs_new_balance
                                  and new_acc_id == old_acc_id)
            combined_result = None
            if same_pair_edit:
                pair = services._validate_overdraft_pair(
                    portfolio_after, old_acc_id,
                    expected_loan_id=old_v3_effect["overdraft_loan_id"],
                )
                requested_delta = new_amount if new_type == "income" else -new_amount
                combined_result = services._apply_overdraft_net_delta(
                    pair[0], pair[1], requested_delta - old_delta,
                )
                combined_result["applied_delta"] = requested_delta
                combined_result["balance_effect"]["net_delta"] = requested_delta
                # Component audit values describe the actual edit, not a replay
                # of the historical transaction. Only net_delta is reversible.
                combined_result["balance_effect"]["audit_operation"] = "update"

            if needs_old_balance and portfolio_after is not None and not same_pair_edit:
                if old_v3_effect is not None:
                    services._apply_balance_delta_to_portfolio(
                        portfolio_after,
                        old_v3_effect["bank_account_id"],
                        -old_v3_effect["net_delta"],
                        expected_overdraft_loan_id=old_v3_effect["overdraft_loan_id"],
                    )
                else:
                    services._apply_balance_delta_to_portfolio(
                        portfolio_after,
                        old_acc_id,
                        -old_delta,
                        allow_overdraft=False,
                    )

            new_result: dict[str, Any] = {
                "applied_delta": 0.0,
                "balance_delta_version": services.BALANCE_DELTA_VERSION,
                "changed": False,
            }
            if combined_result is not None:
                new_result = combined_result
            elif apply_to_account and new_acc_id and new_amount > 0 and not is_card:
                requested_delta = new_amount if new_type == "income" else -new_amount
                if portfolio_after is None:
                    raise RuntimeError("계좌 잔액 변경 상태를 준비하지 못했습니다.")
                new_result = services._apply_balance_delta_to_portfolio(
                    portfolio_after,
                    new_acc_id,
                    requested_delta,
                    allow_overdraft=old_version == services.OVERDRAFT_BALANCE_DELTA_VERSION,
                )

            services._set_balance_metadata(updated_tx, new_result)
            updated_tx["updated_at"] = services.datetime.now().isoformat()
            data["transactions"][idx] = updated_tx
            services._commit_ledger_and_portfolio(
                data,
                username,
                portfolio_before=portfolio_before,
                portfolio_after=portfolio_after,
            )
            return updated_tx
    return None


def delete_transaction(tx_id: str, username: str | None = None) -> bool:
    from app.services import ledger as services
    data = services.read_ledger(username=username)
    before = len(data.get("transactions", []))
    target_tx = next((t for t in data.get("transactions", []) if t.get("id") == tx_id), None)

    portfolio_before = None
    portfolio_after = None
    # Rollback account balance delta if existed, using net position for v3.
    if target_tx:
        old_version = target_tx.get("balance_delta_version")
        old_v3_effect = None
        if old_version == services.OVERDRAFT_BALANCE_DELTA_VERSION:
            old_v3_effect = services._get_v3_balance_effect(target_tx)
            old_delta = old_v3_effect["net_delta"]
        else:
            old_delta = services._get_reversible_applied_delta(target_tx)
        old_acc_id = str(target_tx.get("account_id") or "").strip()
        if old_acc_id and (old_v3_effect is not None or abs(old_delta) > 1e-6):
            from app.services.portfolio import read_portfolio

            portfolio_after = read_portfolio(username)
            portfolio_before = services.deepcopy(portfolio_after)
            if old_v3_effect is not None:
                services._apply_balance_delta_to_portfolio(
                    portfolio_after,
                    old_v3_effect["bank_account_id"],
                    -old_v3_effect["net_delta"],
                    expected_overdraft_loan_id=old_v3_effect["overdraft_loan_id"],
                )
            else:
                services._apply_balance_delta_to_portfolio(
                    portfolio_after,
                    old_acc_id,
                    -old_delta,
                    allow_overdraft=False,
                )

    data["transactions"] = [t for t in data.get("transactions", []) if t.get("id") != tx_id]
    after = len(data["transactions"])
    if before != after:
        services._commit_ledger_and_portfolio(
            data,
            username,
            portfolio_before=portfolio_before,
            portfolio_after=portfolio_after,
        )
        return True
    return False
