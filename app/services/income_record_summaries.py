"""Pure reported-income aggregation for realized records, dividends and interest."""
from __future__ import annotations
import math
from datetime import datetime
from typing import Any


def _finite_optional_float(value: Any, field: str) -> float | None:
    if value is None or value == "":
        return None
    try:
        parsed = float(value)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"{field} must be numeric") from exc
    if not math.isfinite(parsed):
        raise ValueError(f"{field} must be finite")
    return parsed


def is_real_estate_pnl_record(r: dict[str, Any]) -> bool:
    """부동산 매각 실현손익 레코드 여부 판별 (주식/공모주와 명확히 분리)"""
    asset_type = str(r.get("asset_type") or "").strip().lower()
    code = str(r.get("code") or "").strip().upper()
    broker = str(r.get("broker") or "").strip()
    name = str(r.get("name") or "").strip()
    if asset_type == "real_estate" or code == "REAL_ESTATE" or broker == "부동산":
        return True
    if name.startswith("[부동산]") or bool(r.get("real_estate_name")) or bool(r.get("re_id")):
        return True
    return False


def _parse_pnl_summary_date(value: Any) -> datetime | None:
    """Parse only supported realized-P/L date formats for summary bucketing."""
    text = str(value or "").strip()
    for date_format in ("%Y-%m-%d", "%Y%m%d"):
        try:
            parsed = datetime.strptime(text, date_format)
        except ValueError:
            continue
        if parsed.strftime(date_format) == text:
            return parsed
    return None


def summarize_pnl_records(records: list[dict[str, Any]], owner: str, year: int | str | None, trade_type: str, current_year: int) -> dict[str, Any]:
    # 실현손익 탭 및 요약은 주식/공모주 전용이므로 부동산 실현손익은 완전 제외
    records = [r for r in records if not is_real_estate_pnl_record(r)]

    # 가용 연도 목록 추출
    available_years = sorted(list({str(r.get("date", ""))[:4] for r in records if len(str(r.get("date", ""))) >= 4}), reverse=True)
    if not available_years:
        available_years = [str(current_year)]

    filtered = []
    for r in records:
        if owner != "모두" and r.get("owner", "모두") != owner:
            continue
        r_date = str(r.get("date", ""))
        if year and str(year) != "all" and str(year) != "전체":
            if not r_date.startswith(str(year)):
                continue
        # 공모주 필터링 (all: 전체, ipo: 공모주만)
        if trade_type == "ipo" and not r.get("is_ipo", False):
            continue
        filtered.append(r)

    def available_pnl_krw(record: dict[str, Any]) -> float | None:
        try:
            return _finite_optional_float(record.get("pnl_krw"), "pnl_krw")
        except ValueError:
            return None

    def available_native_pnl(record: dict[str, Any]) -> float | None:
        try:
            native = _finite_optional_float(record.get("pnl"), "pnl")
            if native is not None:
                return native
            # Backward compatibility for older/manual rows that predate the
            # native-P/L field but do have an authoritative KRW amount.
            return _finite_optional_float(record.get("pnl_krw"), "pnl_krw")
        except ValueError:
            return None

    available_records = [(record, value) for record in filtered if (value := available_pnl_krw(record)) is not None]
    classified_records = [(record, value) for record in filtered if (value := available_native_pnl(record)) is not None]
    total_pnl_krw = sum(value for _, value in available_records)
    win_records = [record for record, value in classified_records if value > 0]
    loss_records = [record for record, value in classified_records if value < 0]
    total_win_krw = sum(value for _, value in available_records if value > 0)
    total_loss_krw = sum(value for _, value in available_records if value < 0)
    win_rate = (len(win_records) / len(classified_records) * 100) if classified_records else 0.0
    converted_record_count = len(available_records)
    unconverted_record_count = len(filtered) - converted_record_count

    monthly_schedule = {m: {"month": m, "total_krw": 0.0, "win_krw": 0.0, "loss_krw": 0.0, "converted_record_count": 0, "unconverted_record_count": 0, "summary_complete": True, "items": []} for m in range(1, 13)}

    for r in filtered:
        r_date = str(r.get("date", ""))
        parsed_date = _parse_pnl_summary_date(r_date)
        if parsed_date is None:
            # Preserve the legacy defensive fallback for malformed dates.
            m = 1
        else:
            m = parsed_date.month
        if 1 <= m <= 12:
            amt_krw = available_pnl_krw(r)
            if amt_krw is not None:
                monthly_schedule[m]["converted_record_count"] += 1
                monthly_schedule[m]["total_krw"] += amt_krw
                if amt_krw > 0:
                    monthly_schedule[m]["win_krw"] += amt_krw
                elif amt_krw < 0:
                    monthly_schedule[m]["loss_krw"] += amt_krw
            else:
                monthly_schedule[m]["unconverted_record_count"] += 1
                monthly_schedule[m]["summary_complete"] = False
            monthly_schedule[m]["items"].append(r)

    monthly_list = []
    for m in range(1, 13):
        item = monthly_schedule[m]
        item["total_krw"] = round(item["total_krw"], 0)
        item["win_krw"] = round(item["win_krw"], 0)
        item["loss_krw"] = round(item["loss_krw"], 0)
        item["items"].sort(key=lambda x: str(x.get("date", "")), reverse=True)
        monthly_list.append(item)

    # 연도별 집계 (오름차순 2022 -> 2026)
    yearly_dict: dict[str, dict[str, Any]] = {
        y: {"year": y, "total_krw": 0.0, "win_krw": 0.0, "loss_krw": 0.0, "converted_record_count": 0, "unconverted_record_count": 0, "summary_complete": True, "items": []} for y in sorted(available_years)
    }
    for r in filtered:
        y_str = str(r.get("date", ""))[:4]
        if y_str in yearly_dict:
            amt_krw = available_pnl_krw(r)
            if amt_krw is not None:
                yearly_dict[y_str]["converted_record_count"] += 1
                yearly_dict[y_str]["total_krw"] += amt_krw
                if amt_krw > 0:
                    yearly_dict[y_str]["win_krw"] += amt_krw
                elif amt_krw < 0:
                    yearly_dict[y_str]["loss_krw"] += amt_krw
            else:
                yearly_dict[y_str]["unconverted_record_count"] += 1
                yearly_dict[y_str]["summary_complete"] = False
            yearly_dict[y_str]["items"].append(r)

    yearly_list = []
    for y in sorted(yearly_dict.keys()):
        item = yearly_dict[y]
        item["total_krw"] = round(item["total_krw"], 0)
        item["win_krw"] = round(item["win_krw"], 0)
        item["loss_krw"] = round(item["loss_krw"], 0)
        item["items"].sort(key=lambda x: str(x.get("date", "")), reverse=True)
        yearly_list.append(item)

    filtered_sorted = sorted(filtered, key=lambda x: str(x.get("date", "")), reverse=True)

    return {
        "year": str(year) if year else str(current_year),
        "trade_type": trade_type,
        "available_years": available_years,
        "total_pnl_krw": round(total_pnl_krw, 0),
        "total_win_krw": round(total_win_krw, 0),
        "win_count": len(win_records),
        "total_loss_krw": round(total_loss_krw, 0),
        "loss_count": len(loss_records),
        "win_rate": round(win_rate, 1),
        "record_count": len(filtered),
        "converted_record_count": converted_record_count,
        "unconverted_record_count": unconverted_record_count,
        "win_loss_record_count": len(classified_records),
        "summary_complete": unconverted_record_count == 0,
        "monthly_schedule": monthly_list,
        "yearly_schedule": yearly_list,
        "records": filtered_sorted,
    }


def _dividend_income_type(record: dict[str, Any]) -> str:
    explicit = str(record.get("income_type") or "").strip()
    if explicit in {"dividend", "distribution", "account_interest"}:
        return explicit
    code = str(record.get("code") or "").strip().upper()
    name = str(record.get("name") or "").strip()
    if code.startswith("INTEREST") or ("이자" in name and "화이자" not in name):
        return "account_interest"
    return "dividend"


def summarize_dividend_records(records: list[dict[str, Any]], owner: str, year: int | str | None, current_year: int) -> dict[str, Any]:
    scoped: list[dict[str, Any]] = []
    for record in records:
        if owner != "모두" and record.get("owner", "모두") != owner:
            continue
        record_date = str(record.get("date", ""))
        if year and str(year) not in {"all", "전체"} and not record_date.startswith(str(year)):
            continue
        scoped.append(record)

    dividend_records = [r for r in scoped if _dividend_income_type(r) != "account_interest"]
    interest_records = [r for r in scoped if _dividend_income_type(r) == "account_interest"]

    available_years = sorted(
        {str(r.get("date", ""))[:4] for r in dividend_records if len(str(r.get("date", ""))) >= 4},
        reverse=True,
    )
    if not available_years:
        available_years = [str(current_year)]

    total_actual_krw = sum(float(r.get("amount_krw", 0.0)) for r in dividend_records)
    total_interest_krw = sum(float(r.get("amount_krw", 0.0)) for r in interest_records)
    monthly_schedule = {m: {"month": m, "total_krw": 0.0, "items": []} for m in range(1, 13)}

    unique_codes = set()
    for record in dividend_records:
        record_date = str(record.get("date", ""))
        try:
            month = int(record_date.split("-")[1])
        except (IndexError, ValueError):
            month = 1
        if 1 <= month <= 12:
            amount_krw = float(record.get("amount_krw", 0.0))
            monthly_schedule[month]["total_krw"] += amount_krw
            monthly_schedule[month]["items"].append(record)
            if record.get("code"):
                unique_codes.add(record.get("code"))

    monthly_list = []
    for month in range(1, 13):
        item = monthly_schedule[month]
        item["total_krw"] = round(item["total_krw"], 0)
        item["items"].sort(key=lambda x: str(x.get("date", "")), reverse=True)
        monthly_list.append(item)

    yearly_dict: dict[str, dict[str, Any]] = {
        y: {"year": y, "total_krw": 0.0, "items": []} for y in sorted(available_years)
    }
    for record in dividend_records:
        year_text = str(record.get("date", ""))[:4]
        if year_text in yearly_dict:
            yearly_dict[year_text]["total_krw"] += float(record.get("amount_krw", 0.0))
            yearly_dict[year_text]["items"].append(record)

    yearly_list = []
    for year_text in sorted(yearly_dict.keys()):
        item = yearly_dict[year_text]
        item["total_krw"] = round(item["total_krw"], 0)
        item["items"].sort(key=lambda x: str(x.get("date", "")), reverse=True)
        yearly_list.append(item)

    return {
        "year": str(year) if year else str(current_year),
        "available_years": available_years,
        "total_actual_dividend_krw": round(total_actual_krw, 0),
        "monthly_avg_dividend_krw": round(total_actual_krw / 12, 0),
        "record_count": len(dividend_records),
        "paying_stock_count": len(unique_codes),
        "monthly_schedule": monthly_list,
        "yearly_schedule": yearly_list,
        "records": sorted(dividend_records, key=lambda x: str(x.get("date", "")), reverse=True),
        "total_actual_interest_krw": round(total_interest_krw, 0),
        "interest_record_count": len(interest_records),
        "interest_records": sorted(interest_records, key=lambda x: str(x.get("date", "")), reverse=True),
    }
