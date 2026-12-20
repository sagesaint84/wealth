"""Ledger balance deltas and reversible account effects."""
from __future__ import annotations

import math
from datetime import datetime
from typing import Any

from app.services.financial_json import financial_rmw

BALANCE_DELTA_VERSION = 2
OVERDRAFT_BALANCE_DELTA_VERSION = 3

class LegacyBalanceDeltaError(ValueError):
    """Raised when a legacy transaction balance delta cannot be reversed safely."""


class BalanceConflictError(ValueError):
    """Raised when a balance change cannot be applied completely and safely."""


def _validate_overdraft_pair(
    portfolio_data: dict[str, Any],
    bank_account_id: str,
    expected_loan_id: str | None = None,
) -> tuple[dict[str, Any], dict[str, Any]] | None:
    bank = next(
        (item for item in portfolio_data.get("bank_accounts", []) if item.get("id") == bank_account_id),
        None,
    )
    if bank is None:
        if expected_loan_id:
            raise BalanceConflictError("v3 거래가 참조하는 은행계좌를 찾을 수 없습니다.")
        return None

    linked_loans = [
        item
        for item in portfolio_data.get("loan_accounts", [])
        if str(item.get("overdraft_bank_account_id") or "").strip() == bank_account_id
    ]
    if expected_loan_id:
        loan = next((item for item in linked_loans if item.get("id") == expected_loan_id), None)
        if loan is None:
            raise BalanceConflictError("v3 거래 당시의 마이너스통장 관계를 확인할 수 없습니다.")
    elif not linked_loans:
        return None
    else:
        loan = linked_loans[0]

    if len(linked_loans) != 1:
        raise BalanceConflictError("한 은행계좌에 여러 자동연동 마이너스통장이 연결되어 있습니다.")
    if str(loan.get("loan_type") or "") != "minus":
        raise BalanceConflictError("v3 거래가 참조하는 대출이 마이너스통장 유형이 아닙니다.")
    if str(bank.get("currency") or "KRW").upper() != "KRW":
        raise BalanceConflictError("자동 상계는 KRW 은행계좌만 지원합니다.")
    if str(bank.get("owner") or "모두") != str(loan.get("owner") or "모두"):
        raise BalanceConflictError("마이너스통장과 연결 은행계좌의 소유자가 일치하지 않습니다.")

    bank_balance = float(bank.get("balance") or 0.0)
    loan_balance = float(loan.get("current_balance") or 0.0)
    limit_amount = float(loan.get("limit_amount") or 0.0)
    if not all(math.isfinite(value) for value in (bank_balance, loan_balance, limit_amount)):
        raise BalanceConflictError("자동 상계 잔액과 한도는 유한한 숫자여야 합니다.")
    if bank_balance < 0:
        raise BalanceConflictError("음수 잔고 legacy 계좌에는 자동 상계를 적용할 수 없습니다.")
    if loan_balance < 0 or limit_amount < 0 or loan_balance > limit_amount:
        raise BalanceConflictError("마이너스통장 잔액 또는 한도 데이터가 유효하지 않습니다.")
    return bank, loan


def _apply_overdraft_net_delta(
    bank: dict[str, Any],
    loan: dict[str, Any],
    delta: float,
) -> dict[str, Any]:
    current_bank = float(bank.get("balance") or 0.0)
    current_loan = float(loan.get("current_balance") or 0.0)
    limit_amount = float(loan.get("limit_amount") or 0.0)
    new_net_position = current_bank - current_loan + delta
    if not math.isfinite(new_net_position):
        raise BalanceConflictError("자동 상계 금액이 유효하지 않습니다.")
    new_bank = max(0.0, new_net_position)
    new_loan = max(0.0, -new_net_position)
    if new_loan > limit_amount + 1e-6:
        raise BalanceConflictError("마이너스통장 한도를 초과하여 거래 전체를 처리할 수 없습니다.")

    bank_delta = new_bank - current_bank
    loan_delta = new_loan - current_loan
    now = datetime.now().astimezone().isoformat()
    bank["balance"] = new_bank
    bank["updated_at"] = now
    loan["current_balance"] = new_loan
    loan["updated_at"] = now
    return {
        "applied_delta": delta,
        "balance_delta_version": OVERDRAFT_BALANCE_DELTA_VERSION,
        "balance_effect": {
            "bank_account_id": bank.get("id"),
            "overdraft_loan_id": loan.get("id"),
            "net_delta": delta,
            "bank_delta": bank_delta,
            "loan_delta": loan_delta,
        },
        "changed": abs(bank_delta) >= 1e-6 or abs(loan_delta) >= 1e-6,
    }


def _apply_balance_delta_to_portfolio(
    portfolio_data: dict[str, Any],
    acc_id: str | None,
    delta: float,
    *,
    allow_overdraft: bool = True,
    expected_overdraft_loan_id: str | None = None,
) -> dict[str, Any]:
    result = {
        "applied_delta": 0.0,
        "balance_delta_version": BALANCE_DELTA_VERSION,
        "changed": False,
    }
    if not acc_id:
        return result

    if expected_overdraft_loan_id:
        pair = _validate_overdraft_pair(
            portfolio_data,
            acc_id,
            expected_loan_id=expected_overdraft_loan_id,
        )
        if abs(delta) < 1e-6:
            return result
        if pair is None:
            raise BalanceConflictError("v3 거래 당시의 마이너스통장 관계를 확인할 수 없습니다.")
        return _apply_overdraft_net_delta(pair[0], pair[1], delta)

    if abs(delta) < 1e-6:
        return result

    bank = next(
        (item for item in portfolio_data.get("bank_accounts", []) if item.get("id") == acc_id),
        None,
    )
    if bank is not None:
        if allow_overdraft:
            pair = _validate_overdraft_pair(
                portfolio_data,
                acc_id,
            )
            if pair is not None:
                return _apply_overdraft_net_delta(pair[0], pair[1], delta)
        current = float(bank.get("balance") or 0.0)
        new_balance = max(0.0, current + delta)
        bank["balance"] = new_balance
        bank["updated_at"] = datetime.now().astimezone().isoformat()
        result["applied_delta"] = new_balance - current
        result["changed"] = abs(result["applied_delta"]) >= 1e-6
        return result

    for saving in portfolio_data.get("savings_accounts", []):
        if saving.get("id") == acc_id:
            current = float(saving.get("balance") or 0.0)
            new_balance = max(0.0, current + delta)
            saving["balance"] = new_balance
            saving["updated_at"] = datetime.now().astimezone().isoformat()
            result["applied_delta"] = new_balance - current
            result["changed"] = abs(result["applied_delta"]) >= 1e-6
            return result

    for account in portfolio_data.get("accounts", []):
        if account.get("id") == acc_id:
            settings = portfolio_data.setdefault("settings", {})
            cash_balances = settings.setdefault("cash_balances", {})
            account_cash = cash_balances.setdefault(acc_id, {})
            if not isinstance(account_cash, dict):
                account_cash = {}
                cash_balances[acc_id] = account_cash
            current = float(
                account_cash.get("KRW")
                if account_cash.get("KRW") is not None
                else account_cash.get("krw", account.get("cash", 0.0))
                or 0.0
            )
            new_balance = max(0.0, current + delta)
            account["cash"] = new_balance
            account_cash["KRW"] = new_balance
            result["applied_delta"] = new_balance - current
            result["changed"] = abs(result["applied_delta"]) >= 1e-6
            return result
    return result


@financial_rmw('portfolio.json')
def _apply_account_balance_delta(
    acc_id: str | None,
    delta: float,
    username: str | None = None,
) -> float:
    """Adjust one linked account immediately; retained for v2-compatible callers."""
    from app.services.portfolio import read_portfolio, write_portfolio

    portfolio_data = read_portfolio(username)
    result = _apply_balance_delta_to_portfolio(portfolio_data, acc_id, delta)
    if result["changed"]:
        write_portfolio(portfolio_data, username)
    return float(result["applied_delta"])


def _set_balance_metadata(transaction: dict[str, Any], result: dict[str, Any]) -> None:
    transaction["applied_delta"] = float(result.get("applied_delta") or 0.0)
    transaction["balance_delta_version"] = int(
        result.get("balance_delta_version") or BALANCE_DELTA_VERSION
    )
    effect = result.get("balance_effect")
    if isinstance(effect, dict):
        transaction["balance_effect"] = effect
    else:
        transaction.pop("balance_effect", None)


def _get_v3_balance_effect(transaction: dict[str, Any]) -> dict[str, Any]:
    effect = transaction.get("balance_effect")
    if not isinstance(effect, dict):
        raise BalanceConflictError("v3 거래의 잔액 반영 정보를 확인할 수 없습니다.")
    bank_account_id = str(effect.get("bank_account_id") or "").strip()
    loan_id = str(effect.get("overdraft_loan_id") or "").strip()
    if not bank_account_id or not loan_id:
        raise BalanceConflictError("v3 거래의 계좌 관계 정보가 불완전합니다.")
    if str(transaction.get("account_id") or "").strip() != bank_account_id:
        raise BalanceConflictError("v3 거래의 연결 계좌 정보가 변경되어 안전하게 처리할 수 없습니다.")
    try:
        net_delta = float(effect["net_delta"])
    except (KeyError, TypeError, ValueError) as exc:
        raise BalanceConflictError("v3 거래의 순잔액 반영값을 확인할 수 없습니다.") from exc
    if not math.isfinite(net_delta):
        raise BalanceConflictError("v3 거래의 순잔액 반영값이 유효하지 않습니다.")
    return {
        "bank_account_id": bank_account_id,
        "overdraft_loan_id": loan_id,
        "net_delta": net_delta,
    }


def _get_reversible_applied_delta(transaction: dict[str, Any]) -> float:
    """Return a verified delta, refusing ambiguous legacy balance changes."""
    account_id = str(transaction.get("account_id") or "").strip()
    if not account_id:
        return 0.0
    if "applied_delta" not in transaction:
        raise LegacyBalanceDeltaError(
            "이 거래는 과거 잔액 반영값을 확인할 수 없어 안전하게 수정하거나 삭제할 수 없습니다."
        )
    try:
        applied_delta = float(transaction.get("applied_delta") or 0.0)
    except (TypeError, ValueError) as exc:
        raise LegacyBalanceDeltaError(
            "이 거래는 과거 잔액 반영값을 확인할 수 없어 안전하게 수정하거나 삭제할 수 없습니다."
        ) from exc
    if abs(applied_delta) < 1e-6:
        return 0.0
    if transaction.get("balance_delta_version") != BALANCE_DELTA_VERSION:
        raise LegacyBalanceDeltaError(
            "이 거래는 구버전 잔액 반영값을 사용하므로 계좌 잔액 확인 후 처리해야 합니다."
        )
    return applied_delta
