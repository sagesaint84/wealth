"""Person/year scoped pension estimates. Never modifies pension payment records."""
from copy import deepcopy
from decimal import Decimal, ROUND_FLOOR

from app.services import portfolio, national_pension
from app.services.tax_workspace import scope


def estimate_scope(data, owner, year):
    scope(data, owner, 2026)  # Reuse the registered-person authorization contract.
    if type(year) is not int or not 2017 <= year <= 2026:
        raise ValueError("지원 귀속연도는 2017~2026년입니다.")
    return owner + ":" + str(year)


def _amount(value):
    if value is None or value == "":
        return None
    amount = national_pension.money(value, optional=False)
    if not amount.is_integer():
        raise ValueError("금액은 원 단위 정수로 입력하세요.")
    return int(amount)


def _result(data, owner, year, settings):
    table = next(t for t in national_pension.TAX_TABLES if t[0] <= year <= t[1])
    brackets, lower = [], 0
    for upper, rate in zip((*table[2], None), table[3]):
        representative = (lower + upper) // 2 if upper is not None else lower + 10000000
        brackets.append({"lower": lower, "upper": upper, "rate": rate, "representative": representative})
        if upper is not None:
            lower = upper
    records = []
    for item in data.get("insurance_accounts", []):
        if item.get("insurance_type") != "national_pension" or item.get("owner") != owner:
            continue
        analysis = item.get("national_pension_analysis") or {}
        tax = next((r for r in analysis.get("tax_years", []) if int(r["year"]) == year), {})
        detail = next((r for r in analysis.get("annual_details", []) if int(r["year"]) == year), {})
        payment = next((r for r in item.get("yearly_contributions", []) if int(r["year"]) == year), {})
        if not (tax or detail or payment):
            continue
        confirmed = tax.get("source") == "tax_return" and tax.get("verified") is True
        eligible = tax.get("allowed_deduction") if tax.get("verified") and tax.get("source") not in (None, "unknown", "estimate") else None
        if eligible is None and detail.get("verified") and detail.get("source") in ("agency", "tax_return", "user"):
            eligible = detail.get("deductible_amount")
            if eligible is None:
                eligible = detail.get("personal_paid")
        records.append({"id": item.get("id"), "deposit": payment.get("deposit"),
                        "eligible": eligible, "actual": tax.get("actual_tax_saving") if confirmed else None})
    settings = settings or {}
    base = settings.get("taxable_before")
    mode = settings.get("mode", "verified")
    eligible = None
    if mode == "manual":
        eligible = settings.get("eligible")
    elif mode == "recorded" and settings.get("excluded") is not None and records and all(r["deposit"] is not None for r in records):
        eligible = max(0, sum(r["deposit"] for r in records) - (settings.get("excluded") or 0))
    elif len(records) == 1:
        eligible = records[0]["eligible"]
    actual = sum(r["actual"] for r in records) if len(records) == 1 and records[0]["actual"] is not None else None
    result = {"year": year, "records": records, "settings": settings, "eligible": eligible, "brackets": brackets,
              "status": "unknown", "national": None, "local": None, "total": None}
    if actual is not None:
        return {**result, "status": "confirmed", "total": actual}
    if base is None or eligible is None:
        return result
    before = Decimal(str(base))
    deduction = min(before, Decimal(str(eligible)))
    national = national_pension.progressive_tax(before, table) - national_pension.progressive_tax(before - deduction, table)
    national = int(national.to_integral_value(rounding=ROUND_FLOOR))
    local = national // 10
    return {**result, "status": "estimated", "national": national, "local": local, "total": national + local}


def read(username, owner):
    data = portfolio.read_financial_json(portfolio._get_portfolio_file(username))
    settings = data.get("settings", {}).get("national_pension_estimates", {})
    result = {}
    for year in range(2017, 2027):
        key = estimate_scope(data, owner, year)
        result[str(year)] = _result(data, owner, year, settings.get(key))
    return result


def save(username, owner, year, payload):
    if not isinstance(payload, dict) or set(payload) != {"revision", "settings"}:
        raise ValueError("추정 설정을 확인하세요.")
    raw = payload["settings"]
    required = {"taxable_before", "mode", "eligible", "excluded"}
    if not isinstance(raw, dict) or set(raw) not in (required, required | {"excluded_parts"}):
        raise ValueError("추정 항목을 확인하세요.")
    if raw["mode"] not in ("verified", "manual", "recorded"):
        raise ValueError("공제액 기준을 확인하세요.")
    clean = {"mode": raw["mode"], **{k: _amount(raw[k]) for k in ("taxable_before", "eligible", "excluded")}}
    if "excluded_parts" in raw:
        parts = raw["excluded_parts"]
        if not isinstance(parts, dict) or set(parts) != {"employer", "late", "refund", "other"}:
            raise ValueError("제외액 구분을 확인하세요.")
        clean["excluded_parts"] = {k: _amount(v) for k, v in parts.items()}
        amounts = [v for v in clean["excluded_parts"].values() if v is not None]
        if clean["excluded"] != (sum(amounts) if amounts else None):
            raise ValueError("제외액 합계를 확인하세요.")
    path = portfolio._get_portfolio_file(username)
    with portfolio.financial_lock(path):
        data = portfolio.read_financial_json(path)
        key = estimate_scope(data, owner, year)
        states = data.setdefault("settings", {}).setdefault("national_pension_estimates", {})
        previous = states.get(key, {})
        if type(payload["revision"]) is not int or payload["revision"] != previous.get("revision", 0):
            raise ValueError("다른 화면에서 변경되었습니다. 다시 불러오세요.")
        clean["revision"] = payload["revision"] + 1
        states[key] = clean
        portfolio.write_financial_json(path, data)
        return _result(data, owner, year, deepcopy(clean))
