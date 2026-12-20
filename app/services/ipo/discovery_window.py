"""IPO discovery calendar window calculation."""
from __future__ import annotations
from datetime import date, datetime, timedelta


def _shift_month(first: date, months: int) -> date:
    serial = first.year * 12 + (first.month - 1) + months
    return date(serial // 12, serial % 12 + 1, 1)


def _month_window(target_date_str: str) -> tuple[date, date]:
    target = datetime.strptime(target_date_str, "%Y-%m-%d").date()
    current = target.replace(day=1)

    start = _shift_month(current, -1)
    after = _shift_month(current, 2)
    return start, after - timedelta(days=1)
