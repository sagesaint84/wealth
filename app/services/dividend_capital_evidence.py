"""Read-only OpenDART capital-dividend evidence and revision metadata."""

from __future__ import annotations

from datetime import date
from typing import Any

from app.services.dividend_disclosure_cache import FULL_LOOKBACK_DAYS
from app.services.dividend_confirmed_disclosures import (
    COMPONENT_PARSER_VERSION, parse_dividend_payment_components,
)


def _capital_revision_context(rows: object, selected: dict[str, Any], *, lookback_days: int = FULL_LOOKBACK_DAYS) -> dict[str, Any]:
    """Inspect this limited list page without inventing correction relationships.

    OpenDART list.json documents rm='정' (later correction) and rm='철'
    (withdrawn). Neither a title marker nor receipt ordering proves a linkage.
    """
    selected_rows = [row for row in rows if isinstance(row, dict)
        and str(row.get('rcept_no') or '').strip() == selected['receipt_no']] if isinstance(rows, list) else []
    remarks = ''.join(dict.fromkeys(''.join(str(row.get('rm') or '') for row in selected_rows)))
    withdrawal = any(isinstance(row, dict) and '배당' in str(row.get('report_nm') or '')
        and ('철' in str(row.get('rm') or '') or '철회' in str(row.get('report_nm') or ''))
        for row in rows) if isinstance(rows, list) else False
    identities = {(str(row.get('report_nm') or '').strip(), str(row.get('rcept_dt') or '').strip())
        for row in selected_rows}
    return {
        'status': 'not_resolved', 'original_receipt_no': None, 'supersedes_receipt_no': None,
        'selected_remarks': remarks,
        'title_has_correction_marker': '정정' in str(selected.get('report_name') or ''),
        'later_correction_indicated': '정' in remarks,
        'withdrawal_in_search_results': withdrawal,
        'selected_metadata_conflict': len(identities) > 1,
        'search_scope': f'{lookback_days}_days_' + ('all_pages' if lookback_days > FULL_LOOKBACK_DAYS else 'first_page_100'),
    }


def _capital_evidence(
    document_text: str | None, decision: dict[str, Any] | None, *, as_of: date,
    revision_context: dict[str, Any] | None = None, unavailable_reason: str | None = None,
    parse_components=parse_dividend_payment_components,
) -> dict[str, Any]:
    """Read-only metadata; never feed these amounts into forecast/tax fields."""
    decision = decision or {}
    revision = revision_context or _capital_revision_context([], {
        'receipt_no': str(decision.get('receipt_no') or ''),
        'report_name': str(decision.get('report_name') or ''),
    })
    evidence = {
        'source': 'opendart_dividend_decision',
        **{key: str(decision.get(key) or '') for key in ('receipt_no', 'receipt_date', 'report_name', 'viewer_url')},
        'parser_version': COMPONENT_PARSER_VERSION, 'as_of_date': as_of.isoformat(),
        'share_class': 'ordinary', 'status': 'unavailable',
        'reason': unavailable_reason, 'payment_components': None,
        'reserve_evidence_status': 'not_confirmed', 'payment_event_status': 'not_resolved',
        'correction_relationship': revision,
        'tax_assessment': {'status': 'not_assessed', 'excluded_income_amount_krw': None,
                           'withholding_adjustment_krw': None},
        # Keep exact quote offsets. A future UI must use textContent or escaping.
        'evidence_text_format': 'plain_text', 'requires_html_escape': True,
    }
    if unavailable_reason:
        return evidence
    if not document_text or not document_text.strip():
        evidence['reason'] = 'empty_document' if document_text is not None else 'decision_not_found'
        return evidence
    try:
        parsed = parse_components(document_text,
            report_name=evidence['report_name'], share_class='ordinary')
        components = parsed['payment_components']
        evidence.update(status='available', reason=None, payment_components=components)
        evidence['reserve_evidence_status'] = 'disclosed' if components['reserve_description'] else 'not_confirmed'
        evidence['payment_event_status'] = ('single_event_scoped'
            if components['amount_status'] in {'verified', 'partial'} else 'not_resolved')
        if any(revision[key] for key in ('later_correction_indicated',
                'withdrawal_in_search_results', 'selected_metadata_conflict')):
            # Evidence blocked by this page is not a corrected/withdrawn event map.
            # Leave the legacy cash parser completely untouched.
            evidence.update(status='unverified', reason='revision_uncertainty',
                payment_event_status='not_resolved', reserve_evidence_status='not_confirmed')
            components.update(amount_status='unverified', reconciliation_status='not_evaluated',
                reserve_description=None, **{key: None for key in ('total_cash_dps_krw',
                    'disclosed_regular_dps_krw', 'disclosed_capital_reduction_dps_krw', 'unclassified_dps_krw')})
    except Exception:
        # Do not log disclosure text, credentials, or exception payloads.
        evidence.update(status='unavailable', reason='component_parse_failed', payment_components=None)
    return evidence
