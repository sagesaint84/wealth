"""Ledger operations delegated by the public ledger facade.

The facade retains locking and interest decorators and supplies its runtime
services for compatibility with existing integrations and recovery tests.
"""
from __future__ import annotations
from typing import Any

def create_card(payload: dict[str, Any], username: str | None = None) -> dict[str, Any]:
    from app.services import ledger as services
    data = services.read_ledger(username=username)
    cid = payload.get("id") or str(services.uuid.uuid4())
    card = {
        "id": cid,
        "card_company": str(payload.get("card_company") or "신용카드").strip(),
        "card_name": str(payload.get("card_name") or "신용카드").strip(),
        "card_type": str(payload.get("card_type") or "credit").strip(),
        "owner": str(payload.get("owner") or "모두").strip(),
        "payment_day": max(1, min(31, int(payload.get("payment_day") or 14))),
        "linked_account_id": str(payload.get("linked_account_id") or "").strip(),
        "linked_account_name": str(payload.get("linked_account_name") or "").strip(),
        "statement_period": str(payload.get("statement_period") or "").strip(),
        "memo": str(payload.get("memo") or "").strip(),
        "created_at": services.datetime.now().isoformat(),
    }
    data.setdefault("cards", []).append(card)
    services.write_ledger(data, username=username)
    card["unpaid_amount"] = 0.0
    card["unpaid_count"] = 0
    return card


def update_card(card_id: str, payload: dict[str, Any], username: str | None = None) -> dict[str, Any] | None:
    from app.services import ledger as services
    data = services.read_ledger(username=username)
    for idx, c in enumerate(data.get("cards", [])):
        if c.get("id") == card_id:
            for k in ["card_company", "card_name", "card_type", "owner", "linked_account_id", "linked_account_name", "statement_period", "memo"]:
                if k in payload:
                    c[k] = str(payload[k]).strip() if payload[k] is not None else ""
            if "payment_day" in payload:
                c["payment_day"] = max(1, min(31, int(payload["payment_day"] or 14)))
            c["updated_at"] = services.datetime.now().isoformat()
            data["cards"][idx] = c
            services.write_ledger(data, username=username)
            return c
    return None


def delete_card(card_id: str, username: str | None = None) -> bool:
    from app.services import ledger as services
    data = services.read_ledger(username=username)
    before = len(data.get("cards", []))
    data["cards"] = [c for c in data.get("cards", []) if c.get("id") != card_id]
    if before != len(data["cards"]):
        services.write_ledger(data, username=username)
        return True
    return False


def settle_card_payment(card_id: str, payload: dict[str, Any], username: str | None = None) -> dict[str, Any]:
    from app.services import ledger as services
    data = services.read_ledger(username=username)
    target_card = next((c for c in data.get("cards", []) if c.get("id") == card_id), None)
    if not target_card:
        raise ValueError("신용카드를 찾을 수 없습니다.")

    acc_id = str(payload.get("account_id") or target_card.get("linked_account_id") or "").strip()
    acc_name = str(payload.get("account_name") or target_card.get("linked_account_name") or "").strip()
    pay_date = str(payload.get("date") or services.date.today().isoformat())

    unpaid_txs = [
        t for t in data.get("transactions", [])
        if t.get("card_id") == card_id and t.get("type") == "expense" and not t.get("is_settled", False)
    ]
    auto_sum = sum(float(t.get("amount") or 0.0) for t in unpaid_txs)
    amount_to_pay = float(payload.get("amount") or auto_sum)

    if amount_to_pay <= 0:
        raise ValueError("결제할 카드 청구 금액이 없습니다 (0원).")

    # 1. 은행 계좌에서 카드 대금 출금 차감 (저장은 ledger와 함께 조정)
    balance_result: dict[str, Any] = {
        "applied_delta": 0.0,
        "balance_delta_version": services.BALANCE_DELTA_VERSION,
        "changed": False,
    }
    portfolio_before = None
    portfolio_after = None
    if acc_id:
        from app.services.portfolio import read_portfolio

        portfolio_after = read_portfolio(username)
        portfolio_before = services.deepcopy(portfolio_after)
        balance_result = services._apply_balance_delta_to_portfolio(
            portfolio_after,
            acc_id,
            -amount_to_pay,
        )

    # 2. 가계부에 카드대금결제 거래 생성
    settle_tx_id = str(services.uuid.uuid4())
    settle_tx = {
        "id": settle_tx_id,
        "date": pay_date,
        "type": "transfer",
        "category": "카드대금결제",
        "amount": amount_to_pay,
        "owner": target_card.get("owner", "모두"),
        "pay_method": f"계좌출금 ({acc_name})" if acc_name else "계좌출금",
        "account_id": acc_id,
        "account_name": acc_name,
        "merchant": f"[{target_card.get('card_name', '신용카드')}] 카드대금 결제",
        "memo": f"{len(unpaid_txs)}건 카드 이용대금 결제 완료",
        "is_recurring": False,
        "created_at": services.datetime.now().isoformat(),
    }
    services._set_balance_metadata(settle_tx, balance_result)
    data.setdefault("transactions", []).append(settle_tx)

    # 3. 해당 카드 미결제 거래들을 정산 완료(settled) 처리하여 카드 누적액 리셋!
    now_iso = services.datetime.now().isoformat()
    for t in unpaid_txs:
        t["is_settled"] = True
        t["settled_at"] = now_iso
        t["settled_tx_id"] = settle_tx_id

    services._commit_ledger_and_portfolio(
        data,
        username,
        portfolio_before=portfolio_before if balance_result["changed"] else None,
        portfolio_after=portfolio_after if balance_result["changed"] else None,
    )
    return {
        "message": f"[{target_card.get('card_name')}] 카드대금 ₩{int(amount_to_pay):,}원이 결제 처리되었습니다.",
        "settled_amount": amount_to_pay,
        "settled_count": len(unpaid_txs),
        "transaction": settle_tx,
    }
