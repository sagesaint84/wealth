"""Smart Family Household Ledger (가계부) Service.

Manages income, expense, transfer transactions, recurring payments, and monthly statistics.
"""

from __future__ import annotations

import json
import math
import os
import uuid
from copy import deepcopy
from decimal import Decimal
from datetime import datetime, date
from pathlib import Path
from typing import Any

from app.services.user_manager import get_user_data_dir
from app.services.ledger_interest import interest_transaction
from app.services.financial_json import (FinancialStorageError, financial_rmw, ensure_financial_json,
    read_financial_json, write_financial_json)
from app.services.file_import_identity import (
    FILE_IMPORT_FINGERPRINT_FIELD,
    build_file_import_fingerprint,
    canonical_text,
    retain_new_occurrences,
)

from app.services.ledger_file_parser import parse_ledger_file_rows
from app.services.ledger_import_identity import (
    _ledger_file_import_fingerprint,
)

from app.services.ledger_balance import (
    BALANCE_DELTA_VERSION, OVERDRAFT_BALANCE_DELTA_VERSION,
    LegacyBalanceDeltaError,
    BalanceConflictError,
    _validate_overdraft_pair,
    _apply_overdraft_net_delta,
    _apply_balance_delta_to_portfolio,
    _apply_account_balance_delta,
    _set_balance_metadata,
    _get_v3_balance_effect,
    _get_reversible_applied_delta,
)

from app.services.ledger_document_commit import (
    DocumentImportConflict,
    _document_user_path,
    _document_state,
    document_import_options,
    _validate_document_rows,
    review_document_transactions,
    commit_document_transactions,
    _commit_document_transactions,
)

DEFAULT_CATEGORIES = {
    "expense": [
        "식비/외식",
        "주거/통신",
        "교통/차량",
        "쇼핑/생활용품",
        "교육/학습",
        "의료/건강",
        "문화/여가",
        "경조사/선물",
        "금융/보험/이자",
        "기타지출",
    ],
    "income": [
        "급여/상여",
        "사업소득",
        "배당/금융수익",
        "용돈/이전소득",
        "부수입/기타수입",
    ],
    "transfer": [
        "계좌이체/저축",
        "투자이체",
        "카드대금결제",
    ],
}


class PersistenceConsistencyError(RuntimeError):
    """Raised when a cross-file rollback cannot restore the previous state."""


class LedgerImportStorageError(RuntimeError):
    """Existing ledger storage could not be read safely for a file import."""


def get_ledger_path(username: str | None = None) -> Path:
    user_dir = get_user_data_dir(username)
    return user_dir / "ledger.json"


def default_ledger_data() -> dict[str, Any]:
    return {
        "version": "1.0",
        "categories": deepcopy(DEFAULT_CATEGORIES),
        "transactions": [],
        "recurring": [],
        "cards": [],
        "budgets": {},
    }


def read_ledger(username: str | None = None) -> dict[str, Any]:
    path = ensure_financial_json(get_ledger_path(username), default_ledger_data())
    data = read_financial_json(path)
    data.setdefault("version", "1.0")
    data.setdefault("categories", DEFAULT_CATEGORIES)
    data.setdefault("transactions", [])
    data.setdefault("recurring", [])
    data.setdefault("cards", [])
    data.setdefault("budgets", {})
    return data


def write_ledger(data: dict[str, Any], username: str | None = None) -> None:
    write_financial_json(get_ledger_path(username), data)


def _read_ledger_for_file_import(username: str | None = None) -> dict[str, Any]:
    path = get_ledger_path(username)
    if not path.exists():
        return default_ledger_data()
    try:
        data = read_financial_json(path)
    except FinancialStorageError as exc:
        raise LedgerImportStorageError("ledger storage is unreadable") from exc
    if not isinstance(data, dict) or not isinstance(data.get("transactions"), list):
        raise LedgerImportStorageError("ledger storage has an invalid structure")
    if not all(isinstance(record, dict) for record in data["transactions"]):
        raise LedgerImportStorageError("ledger storage has an invalid transaction structure")
    data.setdefault("version", "1.0")
    data.setdefault("categories", DEFAULT_CATEGORIES)
    data.setdefault("recurring", [])
    data.setdefault("cards", [])
    data.setdefault("budgets", {})
    return data


def get_ledger_summary(
    username: str | None = None,
    year: int | None = None,
    month: int | None = None,
    owner: str = "모두",
) -> dict[str, Any]:
    process_recurring_deductions(username=username)
    data = read_ledger(username=username)
    now = datetime.now()
    target_year = year or now.year
    target_month = month or now.month

    target_prefix = f"{target_year:04d}-{target_month:02d}"

    txs = data.get("transactions", [])
    # 소유자 필터
    if owner and owner != "모두":
        txs = [t for t in txs if t.get("owner") == owner or t.get("owner") == "모두"]

    # 당월 거래 필터링
    month_txs = [t for t in txs if str(t.get("date", "")).startswith(target_prefix)]

    total_income = 0.0
    total_expense = 0.0
    total_transfer = 0.0

    category_expense_map: dict[str, float] = {}
    category_income_map: dict[str, float] = {}

    for t in month_txs:
        amt = float(t.get("amount") or 0.0)
        t_type = t.get("type", "expense")
        cat = t.get("category") or "기타지출"

        if t_type == "income":
            total_income += amt
            category_income_map[cat] = category_income_map.get(cat, 0.0) + amt
        elif t_type == "expense":
            total_expense += amt
            category_expense_map[cat] = category_expense_map.get(cat, 0.0) + amt
        elif t_type == "transfer":
            total_transfer += amt

    net_savings = total_income - total_expense
    savings_rate = (net_savings / total_income * 100.0) if total_income > 0 else 0.0

    # 고정지출 집계
    recurring_list = data.get("recurring", [])
    if owner and owner != "모두":
        recurring_list = [r for r in recurring_list if r.get("owner") == owner or r.get("owner") == "모두"]
    recurring_expense_total = sum(
        float(r.get("amount") or 0.0)
        for r in recurring_list
        if r.get("active", True) and r.get("type", "expense") == "expense"
    )

    # 최근 6개월 추이 계산
    trend_months = []
    curr_y, curr_m = target_year, target_month
    for i in range(5, -1, -1):
        m_val = curr_m - i
        y_val = curr_y
        while m_val <= 0:
            m_val += 12
            y_val -= 1
        prefix = f"{y_val:04d}-{m_val:02d}"
        label = f"{m_val}월"

        m_inc = sum(float(t.get("amount") or 0.0) for t in txs if str(t.get("date", "")).startswith(prefix) and t.get("type") == "income")
        m_exp = sum(float(t.get("amount") or 0.0) for t in txs if str(t.get("date", "")).startswith(prefix) and t.get("type") == "expense")

        trend_months.append({
            "year": y_val,
            "month": m_val,
            "label": label,
            "income": m_inc,
            "expense": m_exp,
            "savings": m_inc - m_exp,
        })

    # 정렬: 날짜 내림차순
    month_txs_sorted = sorted(month_txs, key=lambda x: str(x.get("date", "")), reverse=True)
    cards_summary = get_cards(username=username, owner=owner)

    return {
        "year": target_year,
        "month": target_month,
        "owner": owner,
        "total_income": total_income,
        "total_expense": total_expense,
        "total_transfer": total_transfer,
        "net_savings": net_savings,
        "savings_rate": round(savings_rate, 1),
        "recurring_expense_total": recurring_expense_total,
        "category_expenses": [
            {"category": k, "amount": v, "percent": round(v / total_expense * 100.0, 1) if total_expense > 0 else 0.0}
            for k, v in sorted(category_expense_map.items(), key=lambda x: x[1], reverse=True)
        ],
        "category_incomes": [
            {"category": k, "amount": v}
            for k, v in sorted(category_income_map.items(), key=lambda x: x[1], reverse=True)
        ],
        "monthly_trend": trend_months,
        "transactions": month_txs_sorted,
        "recurring": recurring_list,
        "cards": cards_summary,
        "categories": data.get("categories", DEFAULT_CATEGORIES),
    }


def _commit_ledger_and_portfolio(
    ledger_data: dict[str, Any],
    username: str | None,
    *,
    portfolio_before: dict[str, Any] | None = None,
    portfolio_after: dict[str, Any] | None = None,
) -> None:
    """Persist a coordinated change and restore portfolio data if ledger save fails."""
    if portfolio_after is None:
        write_ledger(ledger_data, username=username)
        return

    from app.services.portfolio import write_portfolio

    write_portfolio(portfolio_after, username)
    try:
        write_ledger(ledger_data, username=username)
    except Exception as ledger_error:
        try:
            if portfolio_before is not None:
                write_portfolio(portfolio_before, username)
        except Exception as rollback_error:
            raise PersistenceConsistencyError(
                "ledger 저장 실패 후 portfolio 원복에도 실패했습니다. 수동 확인이 필요합니다."
            ) from rollback_error
        raise ledger_error


# ---------------------------------------------------------------------------
# Credit / Debit Cards Management & Billing Settlement
# ---------------------------------------------------------------------------

def get_cards(username: str | None = None, owner: str = "모두") -> list[dict[str, Any]]:
    data = read_ledger(username=username)
    cards = data.get("cards", [])
    if owner and owner != "모두":
        cards = [c for c in cards if c.get("owner") == owner or c.get("owner") == "모두"]

    txs = data.get("transactions", [])
    result = []
    for c in cards:
        cid = c.get("id")
        unpaid_txs = [
            t for t in txs
            if t.get("card_id") == cid and t.get("type") == "expense" and not t.get("is_settled", False)
        ]
        unpaid_amount = sum(float(t.get("amount") or 0.0) for t in unpaid_txs)
        c_copy = dict(c)
        c_copy["unpaid_amount"] = unpaid_amount
        c_copy["unpaid_count"] = len(unpaid_txs)
        result.append(c_copy)
    return result


@financial_rmw('ledger.json')
def create_card(payload: dict[str, Any], username: str | None = None) -> dict[str, Any]:
    data = read_ledger(username=username)
    cid = payload.get("id") or str(uuid.uuid4())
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
        "created_at": datetime.now().isoformat(),
    }
    data.setdefault("cards", []).append(card)
    write_ledger(data, username=username)
    card["unpaid_amount"] = 0.0
    card["unpaid_count"] = 0
    return card


@financial_rmw('ledger.json')
def update_card(card_id: str, payload: dict[str, Any], username: str | None = None) -> dict[str, Any] | None:
    data = read_ledger(username=username)
    for idx, c in enumerate(data.get("cards", [])):
        if c.get("id") == card_id:
            for k in ["card_company", "card_name", "card_type", "owner", "linked_account_id", "linked_account_name", "statement_period", "memo"]:
                if k in payload:
                    c[k] = str(payload[k]).strip() if payload[k] is not None else ""
            if "payment_day" in payload:
                c["payment_day"] = max(1, min(31, int(payload["payment_day"] or 14)))
            c["updated_at"] = datetime.now().isoformat()
            data["cards"][idx] = c
            write_ledger(data, username=username)
            return c
    return None


@financial_rmw('ledger.json')
def delete_card(card_id: str, username: str | None = None) -> bool:
    data = read_ledger(username=username)
    before = len(data.get("cards", []))
    data["cards"] = [c for c in data.get("cards", []) if c.get("id") != card_id]
    if before != len(data["cards"]):
        write_ledger(data, username=username)
        return True
    return False


@financial_rmw('ledger.json', 'portfolio.json')
def settle_card_payment(card_id: str, payload: dict[str, Any], username: str | None = None) -> dict[str, Any]:
    data = read_ledger(username=username)
    target_card = next((c for c in data.get("cards", []) if c.get("id") == card_id), None)
    if not target_card:
        raise ValueError("신용카드를 찾을 수 없습니다.")

    acc_id = str(payload.get("account_id") or target_card.get("linked_account_id") or "").strip()
    acc_name = str(payload.get("account_name") or target_card.get("linked_account_name") or "").strip()
    pay_date = str(payload.get("date") or date.today().isoformat())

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
        "balance_delta_version": BALANCE_DELTA_VERSION,
        "changed": False,
    }
    portfolio_before = None
    portfolio_after = None
    if acc_id:
        from app.services.portfolio import read_portfolio

        portfolio_after = read_portfolio(username)
        portfolio_before = deepcopy(portfolio_after)
        balance_result = _apply_balance_delta_to_portfolio(
            portfolio_after,
            acc_id,
            -amount_to_pay,
        )

    # 2. 가계부에 카드대금결제 거래 생성
    settle_tx_id = str(uuid.uuid4())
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
        "created_at": datetime.now().isoformat(),
    }
    _set_balance_metadata(settle_tx, balance_result)
    data.setdefault("transactions", []).append(settle_tx)

    # 3. 해당 카드 미결제 거래들을 정산 완료(settled) 처리하여 카드 누적액 리셋!
    now_iso = datetime.now().isoformat()
    for t in unpaid_txs:
        t["is_settled"] = True
        t["settled_at"] = now_iso
        t["settled_tx_id"] = settle_tx_id

    _commit_ledger_and_portfolio(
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


@interest_transaction
def add_transaction(payload: dict[str, Any], username: str | None = None) -> dict[str, Any]:
    data = read_ledger(username=username)
    tx_id = payload.get("id") or str(uuid.uuid4())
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
        "balance_delta_version": BALANCE_DELTA_VERSION,
        "changed": False,
    }
    portfolio_before = None
    portfolio_after = None
    apply_to_account = bool(payload.get("apply_to_account", False) or linked_acc_id)
    if apply_to_account and linked_acc_id and amount > 0 and not is_card:
        from app.services.portfolio import read_portfolio

        requested_delta = amount if tx_type == "income" else -amount
        portfolio_after = read_portfolio(username)
        portfolio_before = deepcopy(portfolio_after)
        balance_result = _apply_balance_delta_to_portfolio(
            portfolio_after,
            linked_acc_id,
            requested_delta,
        )

    tx = {
        "id": tx_id,
        "date": str(payload.get("date") or date.today().isoformat()),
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
        "created_at": datetime.now().isoformat(),
    }
    if "mirror_to_dividend_interest" in payload:
        tx["mirror_to_dividend_interest"] = bool(payload["mirror_to_dividend_interest"])
        tx["linked_interest_record_id"] = str(payload.get("linked_interest_record_id") or "")
    _set_balance_metadata(tx, balance_result)
    data["transactions"].append(tx)
    _commit_ledger_and_portfolio(
        data,
        username,
        portfolio_before=portfolio_before if balance_result["changed"] else None,
        portfolio_after=portfolio_after if balance_result["changed"] else None,
    )
    return tx


@interest_transaction
def update_transaction(tx_id: str, payload: dict[str, Any], username: str | None = None) -> dict[str, Any] | None:
    data = read_ledger(username=username)
    for idx, tx in enumerate(data.get("transactions", [])):
        if tx.get("id") == tx_id:
            old_version = tx.get("balance_delta_version")
            old_v3_effect = None
            old_delta = 0.0
            if old_version == OVERDRAFT_BALANCE_DELTA_VERSION:
                old_v3_effect = _get_v3_balance_effect(tx)
                old_delta = old_v3_effect["net_delta"]
            else:
                old_delta = _get_reversible_applied_delta(tx)
            old_acc_id = str(tx.get("account_id") or "").strip()

            updated_tx = deepcopy(tx)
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
                portfolio_before = deepcopy(portfolio_after)

            # Same-pair edits are one net adjustment. Validating an intermediate
            # reversal can reject a valid edit when later spending used the income.
            same_pair_edit = bool(old_v3_effect is not None and needs_new_balance
                                  and new_acc_id == old_acc_id)
            combined_result = None
            if same_pair_edit:
                pair = _validate_overdraft_pair(
                    portfolio_after, old_acc_id,
                    expected_loan_id=old_v3_effect["overdraft_loan_id"],
                )
                requested_delta = new_amount if new_type == "income" else -new_amount
                combined_result = _apply_overdraft_net_delta(
                    pair[0], pair[1], requested_delta - old_delta,
                )
                combined_result["applied_delta"] = requested_delta
                combined_result["balance_effect"]["net_delta"] = requested_delta
                # Component audit values describe the actual edit, not a replay
                # of the historical transaction. Only net_delta is reversible.
                combined_result["balance_effect"]["audit_operation"] = "update"

            if needs_old_balance and portfolio_after is not None and not same_pair_edit:
                if old_v3_effect is not None:
                    _apply_balance_delta_to_portfolio(
                        portfolio_after,
                        old_v3_effect["bank_account_id"],
                        -old_v3_effect["net_delta"],
                        expected_overdraft_loan_id=old_v3_effect["overdraft_loan_id"],
                    )
                else:
                    _apply_balance_delta_to_portfolio(
                        portfolio_after,
                        old_acc_id,
                        -old_delta,
                        allow_overdraft=False,
                    )

            new_result: dict[str, Any] = {
                "applied_delta": 0.0,
                "balance_delta_version": BALANCE_DELTA_VERSION,
                "changed": False,
            }
            if combined_result is not None:
                new_result = combined_result
            elif apply_to_account and new_acc_id and new_amount > 0 and not is_card:
                requested_delta = new_amount if new_type == "income" else -new_amount
                if portfolio_after is None:
                    raise RuntimeError("계좌 잔액 변경 상태를 준비하지 못했습니다.")
                new_result = _apply_balance_delta_to_portfolio(
                    portfolio_after,
                    new_acc_id,
                    requested_delta,
                    allow_overdraft=old_version == OVERDRAFT_BALANCE_DELTA_VERSION,
                )

            _set_balance_metadata(updated_tx, new_result)
            updated_tx["updated_at"] = datetime.now().isoformat()
            data["transactions"][idx] = updated_tx
            _commit_ledger_and_portfolio(
                data,
                username,
                portfolio_before=portfolio_before,
                portfolio_after=portfolio_after,
            )
            return updated_tx
    return None


@interest_transaction
def delete_transaction(tx_id: str, username: str | None = None) -> bool:
    data = read_ledger(username=username)
    before = len(data.get("transactions", []))
    target_tx = next((t for t in data.get("transactions", []) if t.get("id") == tx_id), None)

    portfolio_before = None
    portfolio_after = None
    # Rollback account balance delta if existed, using net position for v3.
    if target_tx:
        old_version = target_tx.get("balance_delta_version")
        old_v3_effect = None
        if old_version == OVERDRAFT_BALANCE_DELTA_VERSION:
            old_v3_effect = _get_v3_balance_effect(target_tx)
            old_delta = old_v3_effect["net_delta"]
        else:
            old_delta = _get_reversible_applied_delta(target_tx)
        old_acc_id = str(target_tx.get("account_id") or "").strip()
        if old_acc_id and (old_v3_effect is not None or abs(old_delta) > 1e-6):
            from app.services.portfolio import read_portfolio

            portfolio_after = read_portfolio(username)
            portfolio_before = deepcopy(portfolio_after)
            if old_v3_effect is not None:
                _apply_balance_delta_to_portfolio(
                    portfolio_after,
                    old_v3_effect["bank_account_id"],
                    -old_v3_effect["net_delta"],
                    expected_overdraft_loan_id=old_v3_effect["overdraft_loan_id"],
                )
            else:
                _apply_balance_delta_to_portfolio(
                    portfolio_after,
                    old_acc_id,
                    -old_delta,
                    allow_overdraft=False,
                )

    data["transactions"] = [t for t in data.get("transactions", []) if t.get("id") != tx_id]
    after = len(data["transactions"])
    if before != after:
        _commit_ledger_and_portfolio(
            data,
            username,
            portfolio_before=portfolio_before,
            portfolio_after=portfolio_after,
        )
        return True
    return False


@financial_rmw('ledger.json', 'portfolio.json')
def add_recurring(payload: dict[str, Any], username: str | None = None) -> dict[str, Any]:
    data = read_ledger(username=username)
    rec_id = payload.get("id") or str(uuid.uuid4())
    rec = {
        "id": rec_id,
        "name": str(payload.get("name") or "고정지출").strip(),
        "type": str(payload.get("type") or "expense"),
        "amount": max(0.0, float(payload.get("amount") or 0.0)),
        "day_of_month": max(1, min(31, int(payload.get("day_of_month") or 1))),
        "category": str(payload.get("category") or "주거/통신"),
        "owner": str(payload.get("owner") or "모두"),
        "pay_method": str(payload.get("pay_method") or "자동이체"),
        "linked_account_id": str(payload.get("linked_account_id") or "").strip(),
        "linked_account_name": str(payload.get("linked_account_name") or "").strip(),
        "auto_deduct": bool(payload.get("auto_deduct", True)),
        "last_deducted_date": str(payload.get("last_deducted_date") or "").strip(),
        "memo": str(payload.get("memo") or "").strip(),
        "active": bool(payload.get("active", True)),
    }
    data["recurring"].append(rec)
    # 등록 즉시 오늘 이전 이체일인 경우 자동 출금 처리 시도
    process_recurring_deductions(username=username, pending_data=data)
    return rec


@financial_rmw('ledger.json', 'portfolio.json')
def edit_recurring(rec_id: str, payload: dict[str, Any], username: str | None = None) -> dict[str, Any] | None:
    data = read_ledger(username=username)
    for idx, r in enumerate(data.get("recurring", [])):
        if r.get("id") == rec_id:
            r["name"] = str(payload.get("name") or r.get("name")).strip()
            r["amount"] = max(0.0, float(payload.get("amount") if "amount" in payload else r.get("amount", 0)))
            r["day_of_month"] = max(1, min(31, int(payload.get("day_of_month") if "day_of_month" in payload else r.get("day_of_month", 1))))
            r["category"] = str(payload.get("category") or r.get("category"))
            r["owner"] = str(payload.get("owner") or r.get("owner"))
            r["pay_method"] = str(payload.get("pay_method") or r.get("pay_method"))
            if "linked_account_id" in payload:
                r["linked_account_id"] = str(payload.get("linked_account_id") or "").strip()
            if "linked_account_name" in payload:
                r["linked_account_name"] = str(payload.get("linked_account_name") or "").strip()
            if "auto_deduct" in payload:
                r["auto_deduct"] = bool(payload.get("auto_deduct"))
            if "memo" in payload:
                r["memo"] = str(payload.get("memo") or "").strip()
            if "active" in payload:
                r["active"] = bool(payload.get("active"))
            
            data["recurring"][idx] = r
            process_recurring_deductions(username=username, pending_data=data)
            return r
    return None


@financial_rmw('ledger.json')
def delete_recurring(rec_id: str, username: str | None = None) -> bool:
    data = read_ledger(username=username)
    before = len(data.get("recurring", []))
    data["recurring"] = [r for r in data.get("recurring", []) if r.get("id") != rec_id]
    after = len(data["recurring"])
    if before != after:
        write_ledger(data, username=username)
        return True
    return False


@financial_rmw('ledger.json', 'portfolio.json')
def process_recurring_deductions(
    username: str | None = None, *, pending_data: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    """당월 지정일에 도래한 자동이체 고정지출을 연동 통장에서 자동 출금하고 가계부에 기록합니다."""
    import calendar
    data = pending_data if pending_data is not None else read_ledger(username=username)
    today = date.today()
    cur_year = today.year
    cur_month = today.month
    cur_prefix = f"{cur_year:04d}-{cur_month:02d}"
    _, max_day = calendar.monthrange(cur_year, cur_month)

    processed = []
    has_changes = False
    portfolio_before = None
    portfolio_after = None
    portfolio_changed = False

    for rec in data.get("recurring", []):
        if not rec.get("active", True):
            continue
        if not rec.get("auto_deduct", False):
            continue
        linked_acc_id = str(rec.get("linked_account_id") or "").strip()
        if not linked_acc_id:
            continue
        amount = float(rec.get("amount") or 0.0)
        if amount <= 0:
            continue

        target_day = max(1, min(max_day, int(rec.get("day_of_month") or 1)))
        due_date = date(cur_year, cur_month, target_day)

        # 오늘 날짜가 지정일 이상이고, 당월 아직 출금되지 않은 경우
        if today >= due_date:
            last_deducted = str(rec.get("last_deducted_date") or "")
            if not last_deducted.startswith(cur_prefix):
                # 1. 연동 계좌 잔액 차감 (모든 due 항목 검증 후 한 번에 저장)
                if portfolio_after is None:
                    from app.services.portfolio import read_portfolio

                    portfolio_after = read_portfolio(username)
                    portfolio_before = deepcopy(portfolio_after)
                balance_result = _apply_balance_delta_to_portfolio(
                    portfolio_after,
                    linked_acc_id,
                    -amount,
                )
                portfolio_changed = portfolio_changed or bool(balance_result["changed"])
                balance_deducted = abs(float(balance_result["applied_delta"])) > 1e-6

                # 2. 가계부 지출 내역 1건 생성
                tx_date_str = due_date.isoformat()
                acc_name = str(rec.get("linked_account_name") or "연동 통장").strip()
                rec_name = str(rec.get("name") or "정기 고정지출").strip()

                tx = {
                    "id": str(uuid.uuid4()),
                    "date": tx_date_str,
                    "type": str(rec.get("type") or "expense"),
                    "amount": amount,
                    "category": str(rec.get("category") or "주거/통신"),
                    "owner": str(rec.get("owner") or "모두"),
                    "pay_method": str(rec.get("pay_method") or "자동이체"),
                    "account_id": linked_acc_id,
                    "account_name": acc_name,
                    "merchant": rec_name,
                    "memo": f"[정기 자동이체] {rec_name}",
                    "is_recurring": True,
                    "recurring_id": rec.get("id"),
                    "created_at": datetime.now().isoformat(),
                }
                _set_balance_metadata(tx, balance_result)
                data.setdefault("transactions", []).append(tx)
                rec["last_deducted_date"] = tx_date_str
                processed.append({
                    "recurring_id": rec.get("id"),
                    "name": rec_name,
                    "amount": amount,
                    "account_name": acc_name,
                    "deducted_date": tx_date_str,
                    "balance_deducted": balance_deducted,
                })
                has_changes = True

    if has_changes or pending_data is not None:
        _commit_ledger_and_portfolio(
            data,
            username,
            portfolio_before=portfolio_before if portfolio_changed else None,
            portfolio_after=portfolio_after if portfolio_changed else None,
        )

    return processed


@financial_rmw('ledger.json')
def import_ledger_from_file_bytes(
    file_bytes: bytes,
    filename: str,
    default_owner: str = "모두",
    username: str | None = None,
) -> int:
    """Parse Excel (.xlsx, .xls) or CSV files and append to transactions."""
    tx_list_to_add = parse_ledger_file_rows(file_bytes, filename, default_owner)
    imported_count = len(tx_list_to_add)

    if tx_list_to_add:
        ledger_data = _read_ledger_for_file_import(username=username)
        tx_list_to_add, _ = retain_new_occurrences(
            tx_list_to_add,
            ledger_data.get("transactions", []),
            _ledger_file_import_fingerprint,
        )
        imported_count = len(tx_list_to_add)
        ledger_data["transactions"].extend(tx_list_to_add)
        if tx_list_to_add:
            write_ledger(ledger_data, username=username)

    return imported_count
