"""Pure daily-close summary calculations and message formatting."""
from __future__ import annotations

from typing import Any


def _number(value: Any) -> float:
    try:
        return float(value or 0)
    except (TypeError, ValueError):
        return 0.0


def _first_number(item: dict[str, Any], keys: tuple[str, ...]) -> float:
    for key in keys:
        value = _number(item.get(key))
        if value:
            return value
    return 0.0


def _won(value: Any) -> str:
    return f"{round(_number(value)):,}원"


def _journal_summary_lines(totals: dict[str, Any] | None) -> list[str]:
    if totals is None or totals.get("unavailable"):
        return ["📒 매매일지: 확인 필요"]
    lines = []
    for side, label in (("buy", "매수"), ("sell", "매도")):
        entry = totals[side]
        amounts = []
        for currency in sorted(set(entry["amounts"]) | entry["unknown"]):
            if currency in entry["unknown"]:
                amounts.append(f"{currency} 금액 미확인")
            else:
                value = format(entry["amounts"][currency], ",f")
                if "." in value:
                    value = value.rstrip("0").rstrip(".")
                amounts.append(f"{value} {currency}")
        lines.append(f"📒 {label} {entry['count']}건" + (f" · {' / '.join(amounts)}" if amounts else ""))
    return lines


def build_daily_close_summary(
    data: dict[str, Any],
    sync_result: dict[str, Any],
    price_result: dict[str, Any],
    stock_records: list[dict[str, Any]],
    net_snapshots: list[dict[str, Any]],
    today: str,
    previous_stock_record: dict[str, Any] | None = None,
    journal_summary: dict[str, Any] | None = None,
) -> tuple[str, dict[str, Any]]:
    """Pure function generating canonical daily close summary text and metrics.

    Preserves formatting, emojis, number semantics, and broker status markers
    from legacy wealth-daily-close.sh.
    """
    s = data.get("summary") or {}
    banks = data.get("bank_accounts") or []
    savings = data.get("savings_accounts") or []
    insurances = data.get("insurance_accounts") or []
    loans = data.get("loan_accounts") or []
    real_estates = data.get("real_estates") or []

    # ── '모두' 기준 자산/부채 계산 ──
    positive_banks = [
        bank for bank in banks
        if _number(bank.get("balance")) >= 0
    ]

    total_invest_value = _number(s.get("total_value_krw"))
    total_stock_value = _number(s.get("total_stock_value_krw"))
    if not total_stock_value:
        total_stock_value = total_invest_value - _number(s.get("total_cash_krw"))

    total_positive_bank = sum(
        _number(bank.get("balance"))
        for bank in positive_banks
    )

    total_saving = sum(
        _first_number(
            item,
            ("current_value", "current_paid_amount", "balance"),
        )
        for item in savings
    )

    total_all_cash = (
        _number(s.get("total_cash_krw"))
        + total_positive_bank
        + total_saving
    )

    insurance_total = sum(
        _first_number(
            item,
            (
                "expected_amount",
                "converted_total_asset",
                "total_paid_amount",
                "expected_refund_amount",
                "accumulated_paid_amount",
            ),
        )
        for item in insurances
    )

    total_pure_debt = sum(
        _number(loan.get("current_balance"))
        for loan in loans
    )

    represented_overdraft_banks = {
        (
            str(loan.get("owner") or "모두"),
            str(loan.get("overdraft_bank_account_id") or "").strip(),
        )
        for loan in loans
        if (
            str(loan.get("loan_type") or "") == "minus"
            and str(loan.get("overdraft_bank_account_id") or "").strip()
            and _number(loan.get("current_balance")) > 0
        )
    }

    total_minus_bank_debt = 0.0
    for bank in banks:
        balance = _number(bank.get("balance"))
        if balance >= 0:
            continue
        relationship_key = (
            str(bank.get("owner") or "모두"),
            str(bank.get("id") or "").strip(),
        )
        if relationship_key not in represented_overdraft_banks:
            total_minus_bank_debt += abs(balance)

    total_tenant_deposit = 0.0
    total_landlord_deposit_debt = 0.0
    total_re_invest_equity = 0.0

    for item in real_estates:
        property_type = item.get("property_type") or "own"
        if property_type != "lease":
            current_price = _number(item.get("current_price"))
            total_re_invest_equity += current_price
            if property_type == "rental":
                total_landlord_deposit_debt += _number(item.get("deposit_amount"))
        else:
            total_tenant_deposit += _number(item.get("deposit_amount"))

    total_all_debt = (
        total_pure_debt
        + total_minus_bank_debt
        + total_landlord_deposit_debt
    )

    total_invest_assets = total_re_invest_equity + total_stock_value
    total_safe_assets = total_all_cash + total_tenant_deposit + insurance_total
    net_worth = total_invest_assets + total_safe_assets - total_all_debt
    total_assets = net_worth + total_all_debt

    # 브로커 동기화 라인 구성
    brokers = sync_result.get("brokers") or []
    broker_lines: list[str] = []
    warning_count = 0

    good_statuses = {"SUCCESS", "CONFIRMED_EMPTY", "PARTIAL_SUCCESS"}
    for broker in brokers:
        status = broker.get("status") or "UNKNOWN"
        name = broker.get("broker") or "증권사"

        partial_pre_sync = sync_result.get("source") == "account_pre_sync" and status == "PARTIAL_SUCCESS"
        if status in good_statuses and not partial_pre_sync:
            mark = "✅"
        elif status == "CONFIG_REQUIRED":
            mark = "➖"
        else:
            mark = "⚠️"
            warning_count += 1

        broker_lines.append(f"{mark} {name}: {status}")

    stock_profit = _number(s.get("profit_krw"))
    stock_return = _number(s.get("return_rate"))

    sign_stock = "+" if stock_profit > 0 else ""

    stock_record = next(
        (
            record for record in stock_records
            if (record.get("owner") or "모두") == "모두" and record.get("date") == today
        ),
        None,
    )
    net_record = next(
        (record for record in net_snapshots if (record.get("owner") or "모두") == "모두"),
        None,
    )

    # These are deliberately separate from dashboard day_change.  The latter
    # is a dashboard comparison field, while the canonical stock record owns
    # price-only P/L and the stock-valuation record-to-record comparison.
    canonical_day_profit = _number(stock_record.get("day_profit_krw")) if stock_record else None
    record_change = None
    record_change_rate = None
    if stock_record and previous_stock_record:
        previous_value = _number(previous_stock_record.get("total_value_krw"))
        if previous_value > 0:
            record_change = _number(stock_record.get("total_value_krw")) - previous_value
            record_change_rate = record_change / previous_value * 100

    def _signed(value: float) -> str:
        return "+" if value > 0 else ""

    price_profit_line = (
        f"🌙 당일 가격변동 손익: {_signed(canonical_day_profit)}{_won(canonical_day_profit)}"
        if canonical_day_profit is not None
        else "🌙 당일 가격변동 손익: 주식기록 없음"
    )
    record_change_line = (
        f"📊 전 기록 대비 평가액: {_signed(record_change)}{_won(record_change)} ({_signed(record_change_rate)}{record_change_rate:.2f}%)"
        if record_change is not None and record_change_rate is not None
        else "📊 전 기록 대비 평가액: 이전 기록 없음"
    )

    message_lines = [
        f"📊 Wealth 일일 마감 · {today}",
        "",
        *(_journal_summary_lines(journal_summary) if journal_summary is not None else []),
        f"💎 순자산: {_won(net_worth)}",
        f"🏦 총자산: {_won(total_assets)}",
        f"💳 총부채: {_won(total_all_debt)}",
        "",
        f"📈 주식 평가액: {_won(total_stock_value)}",
        f"💰 현금·예금: {_won(total_all_cash)}",
        f"🏠 부동산 평가액: {_won(total_re_invest_equity)}",
        f"🛡 보험 평가액: {_won(insurance_total)}",
        "",
        f"📌 주식 평가손익: {sign_stock}{_won(stock_profit)} ({sign_stock}{stock_return:.2f}%)",
        price_profit_line,
        record_change_line,
        "",
        f"🔄 시세갱신: {price_result.get('message', '완료')}",
        "",
        "계좌 동기화",
        *broker_lines,
        "",
        f"🗓 주식기록: {'저장 확인' if stock_record else '⚠️ 확인 필요'} · {len(stock_records)}개 범위",
        f"📒 순자산기록: {'저장 확인' if net_record else '⚠️ 확인 필요'} · {len(net_snapshots)}개 범위",
    ]

    if warning_count:
        message_lines.extend([
            "",
            f"⚠️ 동기화 경고 {warning_count}건이 있습니다.",
        ])

    message = "\n".join(message_lines)
    metrics = {
        "net_worth": net_worth,
        "total_assets": total_assets,
        "total_debt": total_all_debt,
        "stock_record_saved": bool(stock_record),
        "net_record_saved": bool(net_record),
        "stock_record_count": len(stock_records),
        "net_record_count": len(net_snapshots),
        "sync_warning_count": warning_count,
        "canonical_day_profit_krw": canonical_day_profit,
        "record_change_krw": record_change,
        "record_change_rate": record_change_rate,
    }
    return message, metrics
