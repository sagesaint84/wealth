import pytest

from app.services.tax import national_pension_estimates as estimates


def sample():
    return {
        "settings": {"family_members": ["아빠", "엄마"]},
        "insurance_accounts": [
            {"id": "p1", "owner": "아빠", "insurance_type": "national_pension",
             "yearly_contributions": [{"year": 2025, "deposit": 6771600}]},
            {"id": "p2", "owner": "엄마", "insurance_type": "national_pension",
             "yearly_contributions": [{"year": 2025, "deposit": 1000000}]},
        ],
    }


def test_estimate_requires_base_and_personal_deduction():
    data = sample()
    assert estimates._result(data, "아빠", 2025, {})["total"] is None
    settings = {"mode": "recorded", "taxable_before": 167344714, "excluded": 0}
    result = estimates._result(data, "아빠", 2025, settings)
    assert (result["status"], result["national"], result["local"], result["total"]) == (
        "estimated", 2573208, 257320, 2830528)
    assert estimates._result(data, "엄마", 2025, {})["total"] is None
    assert estimates._result(data, "아빠", 2025, {**settings, "excluded": None})["total"] is None


def test_cross_bracket_and_duplicate_records():
    data = sample()
    settings = {"mode": "manual", "taxable_before": 155000000, "eligible": 10000000}
    assert estimates._result(data, "아빠", 2025, settings)["national"] == 3650000
    data["insurance_accounts"].append(dict(data["insurance_accounts"][0], id="duplicate"))
    assert estimates._result(data, "아빠", 2025, {"mode": "verified", "taxable_before": 167344714})["total"] is None
    with pytest.raises(ValueError):
        estimates.estimate_scope(data, "미등록", 2025)


def test_verified_filing_takes_precedence():
    data = sample()
    data["insurance_accounts"][0]["national_pension_analysis"] = {
        "tax_years": [{"year": 2025, "source": "tax_return", "verified": True,
                       "actual_tax_saving": 123, "allowed_deduction": 1000}]}
    result = estimates._result(data, "아빠", 2025, {"mode": "manual", "taxable_before": 100000000, "eligible": 10000})
    assert result["status"] == "confirmed"
    assert result["total"] == 123


def test_save_scopes_and_checks_revision(monkeypatch):
    from contextlib import nullcontext
    data = sample()
    monkeypatch.setattr(estimates.portfolio, "_get_portfolio_file", lambda username: "test")
    monkeypatch.setattr(estimates.portfolio, "financial_lock", lambda path: nullcontext())
    monkeypatch.setattr(estimates.portfolio, "read_financial_json", lambda path: data)
    monkeypatch.setattr(estimates.portfolio, "write_financial_json", lambda path, value: None)
    settings = {"mode": "manual", "taxable_before": 167344714, "eligible": 6771600, "excluded": None}
    payload = {"revision": 0, "settings": settings}
    estimates.save("user", "아빠", 2025, payload)
    assert estimates.read("user", "아빠")["2025"]["settings"]["revision"] == 1
    assert estimates.read("user", "아빠")["2024"]["total"] is None
    assert estimates.read("user", "엄마")["2025"]["total"] is None
    with pytest.raises(ValueError, match="다른 화면"):
        estimates.save("user", "아빠", 2025, payload)
