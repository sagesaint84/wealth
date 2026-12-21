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
from app.services.ledger_card_summary import summarize_cards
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


def get_ledger_available_months(username: str | None = None, owner: str = "모두") -> list[dict[str, int]]:
    """Return months with transactions for a bounded multi-month read."""
    process_recurring_deductions(username=username)
    transactions = read_ledger(username=username).get("transactions", [])
    months = set()
    for row in transactions:
        if owner != "모두" and row.get("owner") not in (owner, "모두"):
            continue
        try:
            date = datetime.strptime(str(row.get("date", ""))[:7], "%Y-%m")
        except ValueError:
            continue
        months.add((date.year, date.month))
    return [{"year": year, "month": month} for year, month in sorted(months)]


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
    return summarize_cards(read_ledger(username=username), owner)


@financial_rmw('ledger.json')
def create_card(payload: dict[str, Any], username: str | None = None) -> dict[str, Any]:
    from app.services.ledger_cards import create_card as operation
    return operation(payload, username)


@financial_rmw('ledger.json')
def update_card(card_id: str, payload: dict[str, Any], username: str | None = None) -> dict[str, Any] | None:
    from app.services.ledger_cards import update_card as operation
    return operation(card_id, payload, username)


@financial_rmw('ledger.json')
def delete_card(card_id: str, username: str | None = None) -> bool:
    from app.services.ledger_cards import delete_card as operation
    return operation(card_id, username)


@financial_rmw('ledger.json', 'portfolio.json')
def settle_card_payment(card_id: str, payload: dict[str, Any], username: str | None = None) -> dict[str, Any]:
    from app.services.ledger_cards import settle_card_payment as operation
    return operation(card_id, payload, username)


@interest_transaction
def add_transaction(payload: dict[str, Any], username: str | None = None) -> dict[str, Any]:
    from app.services.ledger_transactions import add_transaction as operation
    return operation(payload, username)


@interest_transaction
def update_transaction(tx_id: str, payload: dict[str, Any], username: str | None = None) -> dict[str, Any] | None:
    from app.services.ledger_transactions import update_transaction as operation
    return operation(tx_id, payload, username)


@interest_transaction
def delete_transaction(tx_id: str, username: str | None = None) -> bool:
    from app.services.ledger_transactions import delete_transaction as operation
    return operation(tx_id, username)


@financial_rmw('ledger.json', 'portfolio.json')
def add_recurring(payload: dict[str, Any], username: str | None = None) -> dict[str, Any]:
    from app.services.ledger_recurring import add_recurring as operation
    return operation(payload, username)


@financial_rmw('ledger.json', 'portfolio.json')
def edit_recurring(rec_id: str, payload: dict[str, Any], username: str | None = None) -> dict[str, Any] | None:
    from app.services.ledger_recurring import edit_recurring as operation
    return operation(rec_id, payload, username)


@financial_rmw('ledger.json')
def delete_recurring(rec_id: str, username: str | None = None) -> bool:
    from app.services.ledger_recurring import delete_recurring as operation
    return operation(rec_id, username)


@financial_rmw('ledger.json', 'portfolio.json')
def process_recurring_deductions(
    username: str | None = None, *, pending_data: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    from app.services.ledger_recurring import process_recurring_deductions as operation
    return operation(username, pending_data=pending_data)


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
