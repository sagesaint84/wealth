"""Conservative high-dividend screening shared by actuals and forecasts."""
from datetime import date
from urllib.parse import urlsplit

from app.services.dividend_event_identity import build_dividend_event_identity
from app.services.domestic_instruments import security_identifier


def _day(value):
    try:
        return date.fromisoformat(str(value))
    except (ValueError, TypeError):
        return None


def general_account(record, accounts):
    if record.get("account_id") is not None:
        matches = [a for a in accounts if str(a.get("id")) == str(record["account_id"])]
    else:
        name, broker, owner = (str(record.get(k) or "").strip() for k in ("account_name", "broker", "owner"))
        if not broker or not owner or owner == "모두":
            return False
        matches = [a for a in accounts if str(a.get("name") or "").strip() == name
                   and str(a.get("broker") or "").strip() == broker and a.get("owner") == owner]
        if not matches and broker in {'토스', '토스증권'}:
            matches = [a for a in accounts if a.get('owner') == owner
                       and a.get('broker') in {'토스', '토스증권'} and a.get('source') == 'toss_api']
    return len(matches) == 1 and (matches[0].get("account_type") or "general") == "general"


def qualifies(item, qualification, *, as_of, general):
    """Require the same verified dividend event and disclosed business year."""
    if not general or not isinstance(qualification, dict) or item.get("currency", "KRW") != "KRW":
        return False
    code = security_identifier(item.get("code"))
    record, paid = _day(item.get("record_date")), _day(item.get("payment_date"))
    decision, published = _day(qualification.get("decision_date")), _day(qualification.get("receipt_date"))
    try:
        url = urlsplit(str(qualification.get("source_url") or ""))
    except ValueError:
        return False
    identity = build_dividend_event_identity(code=code, record_date=record)
    kind = (qualification.get("source") == "kind_high_dividend_list"
        and qualification.get("correction_review") == "latest_kind_listing"
        and url.scheme == "https" and url.hostname == "kind.krx.co.kr"
        and not url.username and qualification.get("receipt_no") and published and published <= as_of
        and qualification.get("status") == "official_qualified")
    if kind:
        return bool(code and len(code) == 6 and code[0].isdigit() and paid and paid.year == 2026
            and qualification.get("business_year") == paid.year - 1 and qualification.get("fiscal_month") == 12)
    return bool(code and len(code) == 6 and code[0].isdigit() and item.get("event_identity_confidence") == "official"
        and identity and item.get("event_identity") == identity and item.get("receipt_no")
        and record and paid and decision and published and paid.year == 2026
        and qualification.get("status") == "official_qualified"
        and qualification.get("source") == "official_valueup_disclosure"
        and qualification.get("correction_review") == "no_correction_indicated"
        and qualification.get("receipt_no") and url.scheme == "https" and url.hostname == "dart.fss.or.kr"
        and not url.username and qualification.get("business_year") == paid.year - 1
        and record.year in {paid.year - 1, paid.year} and record <= paid
        and decision.year == published.year == paid.year
        and decision <= as_of and published <= as_of)


def actual_event(record, evidence):
    """Match an actual deposit to an explicitly dated, confirmed DART decision."""
    if evidence.get("cache_stale") or record.get("income_type", "dividend") != "dividend":
        return {}
    for d in [evidence.get("structured_decision_disclosure") or {},
              *(evidence.get("additional_structured_decisions") or [])]:
        if not isinstance(d, dict) or not (d.get("structured_verification") is True
            and d.get("confirmed_amount") is True and d.get("confirmed_payment_date") is True
            and d.get("payment_date") == record.get("date") and d.get("receipt_no")):
            continue
        identity = build_dividend_event_identity(code=record.get("code"), record_date=d.get("record_date"),
            source="opendart", source_event_id=d.get("receipt_no"))
        if record.get("event_identity") and record["event_identity"] != identity:
            continue
        return {"code": record.get("code"), "currency": record.get("currency"),
            "record_date": d.get("record_date"), "payment_date": d.get("payment_date"),
            "receipt_no": d.get("receipt_no"), "event_identity": identity, "event_identity_confidence": "official"}
    return {}


async def refresh_kind_evidence(records, username, *, as_of):
    """Publish the fast exchange lookup before the slower DART document scan."""
    from app.services.high_dividend_kind import fetch_kind_qualifications_with_status, recent_kind_snapshot
    from app.services.network_policy import external_network_allowed
    from app.services import dividend_forecast_live_cache as cache
    from app.services.financial_json import FinancialStorageError
    codes = {security_identifier(r.get('code')) for r in records
             if str(r.get('currency') or 'KRW').upper() == 'KRW'}
    codes = {c for c in codes if c and len(c) == 6 and c[0].isdigit()}
    if not external_network_allowed():
        return {'status': 'network_disabled', 'count': len(codes)}, {}
    found, stats = await fetch_kind_qualifications_with_status(codes, as_of=as_of)
    previous = cached_evidence(username)
    checked = set(stats.pop('checked_codes', []))
    fallback = recent_kind_snapshot(codes - checked, as_of=as_of)
    found = {**fallback, **found}
    for code in checked | set(fallback):
        row = previous.setdefault(code, {})
        old = row.get('high_dividend_qualification') or {}
        if code in found:
            row['high_dividend_qualification'] = found[code]
        elif old.get('source') == 'kind_high_dividend_list':
            row['high_dividend_qualification'] = {'status': 'not_confirmed',
                'source': 'kind_high_dividend_list', 'reason': 'not_in_latest_kind_list'}
    for code in codes - checked - set(fallback):
        row = previous.get(code) or {}
        if (row.get('high_dividend_qualification') or {}).get('source') == 'kind_high_dividend_list':
            row['high_dividend_qualification'] = {'status': 'source_unavailable',
                'source': 'kind_high_dividend_list', 'reason': 'kind_lookup_failed'}
    try:
        cache.save(username, 'tax_evidence', 'official', previous)
    except (FinancialStorageError, OSError, ValueError, TypeError):
        return {'status': 'save_failed', 'count': len(codes)}, {}
    return {'status': 'ok' if stats['checked'] or fallback or not codes else 'lookup_failed', 'count': len(codes),
            **stats, 'snapshot_count': len(fallback), 'qualified': len(found), 'checked_at': cache.timestamp()}, found


async def refresh_evidence(records, username, *, kind_snapshot=None):
    from app.services.dividend_records import get_record_tax_evidence
    from app.services import dividend_forecast_live_cache as cache
    from app.services.financial_json import FinancialStorageError
    fresh = await get_record_tax_evidence(records, username, force_refresh=True)
    previous = cached_evidence(username)
    for code, row in fresh.items():
        # Failed source lookups must not promote stale evidence to a new confirmation.
        if kind_snapshot is not None:
            existing = previous.get(code, {}).get('high_dividend_qualification') or {}
            if existing.get('source') == 'kind_high_dividend_list' or code in kind_snapshot:
                row['high_dividend_qualification'] = kind_snapshot.get(code) or existing
        previous[code] = row
    try:
        cache.save(username, 'tax_evidence', 'official', previous)
    except (FinancialStorageError, OSError, ValueError, TypeError):
        return {'status': 'save_failed', 'count': len(fresh)}
    return {'status': 'ok', 'count': len(fresh), 'checked_at': cache.timestamp()}

def annotate_actual(records, evidence, accounts, *, as_of):
    result = []
    for record in records:
        official = evidence.get(str(record.get('code'))) or {}
        event = actual_event(record, official)
        eligible = qualifies(event, official.get('high_dividend_qualification'), as_of=as_of,
                             general=general_account(record, accounts)) if event else False
        qualification = official.get('high_dividend_qualification') or {}
        # KIND directly identifies the qualified company and business year.
        # An actual dividend already identifies its issuer and payment date.
        if (not official.get('cache_stale') and record.get('income_type', 'dividend') == 'dividend'
                and qualification.get('source') == 'kind_high_dividend_list'):
            eligible = qualifies({'code': record.get('code'), 'currency': record.get('currency'),
                'payment_date': record.get('date')}, qualification, as_of=as_of,
                general=general_account(record, accounts))
        status = ('분리과세 적용' if eligible else '일반과세' if record.get('currency') != 'KRW'
                  else '공시 확인 대기')
        reason = ('최근 KIND 공식 자료 기준 · 실시간 조회 실패 · 분리과세 신청을 가정한 계산'
                  if eligible and qualification.get('live_lookup_failed') else
                  '분리과세 신청을 가정한 계산' if eligible else
                  '일반계좌 연결 확인 필요' if not general_account(record, accounts) else
                  '해당 지급 건 공시 확인 필요' if not event else '해당 사업연도 고배당 공시 확인 필요')
        result.append({**record, '_high_dividend_auto': eligible,
                       'high_dividend_status': status, 'high_dividend_reason': reason})
    return result


def annotate_forecast(summary, accounts, *, as_of, holdings=()):
    instruments = (summary.get('dividend_intelligence') or {}).get('instruments') or []
    qualifications = {str(r.get('code')): r.get('high_dividend_qualification') for r in instruments}
    for bucket in summary.get('monthly_schedule') or []:
        for item in bucket.get('items') or []:
            item['high_dividend_qualification'] = qualifications.get(str(item.get('code'))) or {}
            account_item = item
            if item.get('account_id') is None:
                matches = [h for h in holdings if security_identifier(h.get('code')) == security_identifier(item.get('code'))
                    and h.get('currency') == item.get('currency') and h.get('quantity') == item.get('quantity')
                    and h.get('account_id') is not None]
                if len(matches) == 1:
                    account_item = {**item, 'account_id': matches[0]['account_id']}
            payment_item = account_item
            if not item.get('payment_date') and item['high_dividend_qualification'].get('source') == 'kind_high_dividend_list':
                month = bucket.get('month')
                if isinstance(month, int) and 1 <= month <= 12:
                    year = as_of.year + (month < as_of.month)
                    payment_item = {**account_item, 'payment_date': f'{year}-{month:02d}-01'}
            item['high_dividend_auto'] = qualifies(payment_item, item['high_dividend_qualification'],
                as_of=as_of, general=general_account(account_item, accounts))
    return summary


def share_qualifications(summary, evidence):
    """Use the same explicitly refreshed evidence in each projection."""
    intelligence = summary.get('dividend_intelligence') or {}
    for row in intelligence.get('instruments') or []:
        qualification = (evidence.get(str(row.get('code'))) or {}).get('high_dividend_qualification')
        if qualification and (row.get('high_dividend_qualification') or {}).get('status') != 'not_applicable':
            row['high_dividend_qualification'] = qualification
    high = intelligence.get('high_dividend')
    if isinstance(high, dict):
        rows = intelligence.get('instruments') or []
        for status in ('official_qualified', 'official_not_qualified', 'not_confirmed', 'source_unavailable'):
            high[status + '_count'] = sum(r.get('high_dividend_qualification', {}).get('status') == status for r in rows)
        high['qualified_projected_gross_krw'] = round(sum(float(r.get('gross_annual_dividend_krw') or 0)
            for r in rows if r.get('high_dividend_qualification', {}).get('status') == 'official_qualified'))
        total = sum(float(r.get('gross_annual_dividend_krw') or 0) for r in rows)
        high['qualified_projected_gross_share_pct'] = round(high['qualified_projected_gross_krw'] / total * 100, 2) if total else None
    return summary


def cached_evidence(username):
    from app.services import dividend_forecast_live_cache as cache
    from app.services.financial_json import FinancialStorageError
    try:
        return cache.load(username, 'tax_evidence', 'official') or {}
    except (FinancialStorageError, OSError, ValueError):
        return {}
