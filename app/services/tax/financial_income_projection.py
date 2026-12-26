"""Implementation delegated by the public service facade.

Runtime service references retain existing integration hooks.
"""
from __future__ import annotations

def build_financial_income_projection(actual_summary, forecast_summary, *, as_of, owner, expected_remaining_interest_gross_krw, current_month_remaining_dividend_gross_krw, official_evidence):
    import app.services.tax.financial_income as services
    """Build a gross-income screening projection from existing data.

    Realized cash values remain visible, but threshold screening prefers
    pre-withholding gross amounts when the record contains enough information.
    Future automatic dividend forecast includes only months after the current
    month. Manual remaining-interest/current-month adjustments are explicitly
    defined as gross KRW amounts.
    """
    if not isinstance(actual_summary, dict) or not isinstance(
        forecast_summary, dict
    ):
        raise services.FinancialIncomeProjectionError("FINANCIAL_INCOME_INPUT_INVALID")

    day = services._coerce_date(as_of)
    if day.year != services.RULE_YEAR:
        raise services.FinancialIncomeProjectionError("FINANCIAL_INCOME_RULE_YEAR_UNSUPPORTED")

    target_year_raw = actual_summary.get("year") or day.year
    try:
        target_year = int(str(target_year_raw))
    except (TypeError, ValueError) as exc:
        raise services.FinancialIncomeProjectionError("FINANCIAL_INCOME_YEAR_INVALID") from exc
    if target_year != day.year:
        raise services.FinancialIncomeProjectionError("FINANCIAL_INCOME_YEAR_MISMATCH")

    actual_dividend_cash = services._non_negative_money(
        actual_summary.get("total_actual_dividend_krw"),
        "FINANCIAL_INCOME_ACTUAL_DIVIDEND_INVALID",
    )
    actual_interest_cash = services._non_negative_money(
        actual_summary.get("total_actual_interest_krw"),
        "FINANCIAL_INCOME_ACTUAL_INTEREST_INVALID",
    )
    expected_interest_gross = services._non_negative_money(
        expected_remaining_interest_gross_krw,
        "FINANCIAL_INCOME_EXPECTED_INTEREST_INVALID",
    )
    current_month_dividend_gross = services._non_negative_money(
        current_month_remaining_dividend_gross_krw,
        "FINANCIAL_INCOME_CURRENT_MONTH_ADJUSTMENT_INVALID",
    )

    actual_cash_total = actual_dividend_cash + actual_interest_cash
    actual_screening = services._actual_gross_screening_basis(
        actual_summary,
        actual_cash_total=actual_cash_total,
        official_evidence=official_evidence,
    )
    actual_gross_screening = float(actual_screening["amount_krw"])

    future_dividend_gross, included_months, dedup_count, dedup_amount = services._forecast_months(
        forecast_summary,
        after_month=day.month,
        actual_records=actual_summary.get("records"),
    )

    # Apply only verified, account-scoped future events. Never apply a family
    # aggregate as one taxpayer or subtract an already received event twice.
    future_high = 0
    if future_dividend_gross is not None:
        actual_records = actual_summary.get('records') or []
        for bucket in forecast_summary.get('monthly_schedule') or []:
            if int(bucket.get('month') or 0) <= day.month:
                continue
            for item in bucket.get('items') or []:
                if not item.get('high_dividend_auto'):
                    continue
                identity = item.get('event_identity')
                if any((identity and r.get('event_identity') == identity) or
                       (r.get('code') == item.get('code') and r.get('date') == item.get('payment_date'))
                       for r in actual_records):
                    continue
                future_high += max(0, float(item.get('payout_krw') or 0))
        future_high = min(future_high, future_dividend_gross)

    future_included = None if future_dividend_gross is None else future_dividend_gross - future_high
    total_high = actual_screening['high_dividend_excluded_krw'] + future_high
    from app.services.tax.high_dividend_2026 import calculate_high_dividend_separate_tax_2026
    projected_special = (calculate_high_dividend_separate_tax_2026(total_high,
        high_dividend_company_confirmed=True, separate_taxation_requested=True)
        if owner != '모두' and total_high else None)

    known_gross_screening = (
        actual_gross_screening
        + expected_interest_gross
        + current_month_dividend_gross
    )
    forecast_complete = future_dividend_gross is not None
    projected_gross_screening = (
        known_gross_screening + future_included
        if forecast_complete
        else None
    )

    return {
        "year": target_year,
        "as_of": day.isoformat(),
        "owner": str(owner or "모두"),
        "forecast_complete": forecast_complete,
        "forecast_unavailable": not forecast_complete,
        "actual_cash_income_krw": round(actual_cash_total),
        "actual_financial_income": {
            'total_gross_krw': round(actual_screening['total_gross_krw']),
            'capital_excluded_krw': round(actual_screening['capital_excluded_krw']),
            'high_dividend_excluded_krw': round(actual_screening['high_dividend_excluded_krw']),
            'included_krw': round(actual_gross_screening),
            'remaining_krw': max(0, services.FINANCIAL_INCOME_COMPREHENSIVE_TAX_THRESHOLD_KRW - round(actual_gross_screening)) if owner != '모두' else None,
            'exceeded': actual_gross_screening > services.FINANCIAL_INCOME_COMPREHENSIVE_TAX_THRESHOLD_KRW if owner != '모두' else None,
            'status': ('기준 초과' if actual_gross_screening > services.FINANCIAL_INCOME_COMPREHENSIVE_TAX_THRESHOLD_KRW else '기준 이내') if owner != '모두' else '가족 참고 합계',
            'personal_threshold_applied': owner != '모두',
            'high_dividend_special_tax': actual_screening['high_dividend_special_tax'] if owner != '모두' else None,
            'high_dividend_application_basis': 'user_selection_and_filing_assumption',
            'basis': 'registered_records_only',
        },
        "projected_high_dividend": {
            "actual_excluded_krw": round(actual_screening['high_dividend_excluded_krw']),
            "future_excluded_krw": round(future_high),
            "total_excluded_krw": round(total_high) if owner != '모두' else None,
            "special_tax": projected_special,
            "application_basis": "official_event_and_general_account_filing_assumed",
        },
        "actual_gross_screening_income_krw": round(actual_gross_screening),
        "known_gross_screening_income_krw": round(known_gross_screening),
        "projected_gross_screening_income_krw": (
            round(projected_gross_screening)
            if projected_gross_screening is not None
            else None
        ),
        "components": {
            "actual_dividend_cash_krw": round(actual_dividend_cash),
            "actual_interest_cash_krw": round(actual_interest_cash),
            "current_month_remaining_dividend_gross_adjustment_krw": round(
                current_month_dividend_gross
            ),
            "future_months_estimated_dividend_gross_krw": (
                round(future_dividend_gross)
                if future_dividend_gross is not None
                else None
            ),
            "expected_remaining_interest_gross_krw": round(
                expected_interest_gross
            ),
        },
        "forecast_basis": {
            "automatic_current_month_included": False,
            "included_future_months": included_months,
            "dividend_event_dedup_applied_count": dedup_count,
            "dividend_event_dedup_amount_krw": round(dedup_amount),
            "dividend_event_dedup_high_confidence_only": True,
            "method": "realized_gross_screening_plus_future_month_forecast_plus_manual_gross_adjustments",
        },
        "data_quality": {
            "actual_gross_basis_complete": bool(
                actual_screening["gross_basis_complete"]
            ),
            "actual_record_detail_complete": bool(
                actual_screening["record_detail_complete"]
            ),
            "actual_record_count": int(actual_screening["record_count"]),
            "actual_gross_basis_record_count": int(
                actual_screening["gross_basis_record_count"]
            ),
            "actual_cash_fallback_record_count": int(
                actual_screening["fallback_record_count"]
            ),
            "aggregate_cash_floor_applied": bool(
                actual_screening["aggregate_cash_floor_applied"]
            ),
            "actual_basis_sources": dict(actual_screening["basis_sources"]),
            "tax_treatment_classification_complete": False,
            "high_dividend_special_rule_applied": total_high > 0,
            "screening_only": True,
            "dividend_event_identity_supported": True,
            "heuristic_forecast_event_dedup_applied": False,
        },
        "thresholds": services._threshold_bundle(
            actual_gross_screening,
            known_gross_screening,
            projected_gross_screening,
            personal=owner != '모두',
        ),
        "rule_context": {
            "year": services.RULE_YEAR,
            "comprehensive_tax_threshold_krw": (
                services.FINANCIAL_INCOME_COMPREHENSIVE_TAX_THRESHOLD_KRW
            ),
            "watch_threshold_krw": services.FINANCIAL_INCOME_WATCH_THRESHOLD_KRW,
            "watch_threshold_statutory": False,
            "official_sources": [
                services.OFFICIAL_RULE_SOURCE_URL,
                services.OFFICIAL_HIGH_DIVIDEND_SOURCE_URL,
            ],
            "verified_on": services.RULE_VERIFIED_ON,
            "tax_liability_calculated": False,
            "tax_treatment_classification_applied": bool(actual_screening["capital_excluded_krw"] or actual_screening["high_dividend_excluded_krw"]),
        },
    }
