"""Interpret NPay schedule and withdrawal observations independently of market I/O."""
from datetime import datetime
from app.services.ipo.dart_offering_schedule import find_verified_offering_withdrawal
from app.services.ipo.identity import normalize_company_name
from app.services.ipo.naver_discovery import naver_ipo_offering_status
from app.services.ipo.npay_client import NPAY_IPO_URL, NPAY_STOCK_IPO_URL
from app.services.ipo.source_observation import (
    _NPAY_CALENDAR_FIELDS, _exact_name_candidates, _unique_name_match, _unique_stock_match,
)


def _npay_stock_observation(item):
    source = (item.get("sources") or {}).get("npay") or {}
    return source.get("url") == NPAY_STOCK_IPO_URL and source.get("schedule_source") == "npay_stock_public_ipo"


def _same_withdrawal_period(stored, observation):
    boundaries = [(stored[key], observation[key]) for key in ("subscription_start", "subscription_end")
                  if stored.get(key) and observation.get(key)]
    return bool(boundaries) and all(old == new for old, new in boundaries)


def _npay_unlisted_schedule_observation(item):
    source = (item.get("sources") or {}).get("npay") or {}
    return source.get("url") == NPAY_IPO_URL and source.get("subscription_status") in {"active", "upcoming"}


def _contrary_npay_observation(withdrawal, observation):
    observed_code = observation.get("stock_code")
    same_issuer = (
        observed_code == withdrawal["stock_code"] if observed_code else (
            _npay_unlisted_schedule_observation(observation)
            and bool(_exact_name_candidates(withdrawal, [observation]))
        )
    )
    return same_issuer and _same_withdrawal_period(withdrawal, observation)


def _record_npay_withdrawals(market, withdrawals, *, today, observed_at,
                             positive_observations=(), unlisted_read_ok=True):
    existing = market["ipos"]
    reviews = 0
    for item in withdrawals:
        matching = _unique_stock_match(item, existing)
        if matching is None and any(row.get("stock_code") == item["stock_code"] for row in existing):
            continue
        if matching is not None:
            candidates = [matching] if _same_withdrawal_period(matching, item) else []
        else:
            # A matching name and dated period can flag a conflict, never
            # resolve two different provider codes or merge their records.
            candidates = [row for row in _exact_name_candidates(item, existing)
                          if row.get("stock_code") and row.get("subscription_start")
                          and row["subscription_start"] == item.get("subscription_start")
                          and _same_withdrawal_period(row, item)]
        if len(candidates) != 1:
            continue
        ipo = candidates[0]
        if ipo.get("actual_listing_date"):
            continue
        sources = ipo.get("sources")
        sources = sources if isinstance(sources, dict) else {}
        marker = sources.get("npay_offering_restriction") or {}
        if matching is None and marker.get("status") == "withdrawn":
            continue
        same_period = marker.get("stock_code") == item["stock_code"] and _same_withdrawal_period(marker, item)
        # Retrieval order is not publication order. Keep contrary evidence
        # until an explicit later offering or corroborated reopening.
        contrary = [
            {"stock_code": row.get("stock_code"),
             "subscription_start": row.get("subscription_start"),
             "subscription_end": row.get("subscription_end"),
             "reported_status": row.get("ipo_status") or row.get("npay_subscription_status"),
             "observed_at": row["sources"]["npay"].get("observed_at"),
             "url": row["sources"]["npay"].get("url")}
            for row in positive_observations if _contrary_npay_observation(item, row)
        ]
        if not contrary and same_period:
            contrary = marker.get("contrary_observations") or []
        periods = {(row.get("subscription_start"), row.get("subscription_end")) for row in withdrawals
                   if row["stock_code"] == item["stock_code"] and _same_withdrawal_period(ipo, row)}
        if matching is None:
            status = "identity_review"
        elif (contrary or len(periods) > 1
              or (not unlisted_read_ok and not (same_period and marker.get("status") == "withdrawn"))):
            status = "source_review"
        else:
            status = "withdrawn"
        official = None
        if len(periods) <= 1:
            official = find_verified_offering_withdrawal(
                normalize_company_name(ipo.get("company_name") or ""),
                ipo.get("stock_code"), item["stock_code"],
                item.get("subscription_start"), item.get("subscription_end"),
            )
        if not official and not any(
            str(row.get(field) or "") >= today for row in (ipo, item) for field in _NPAY_CALENDAR_FIELDS
        ):
            continue
        effective_date = (marker.get("effective_date") if same_period else None) or observed_at[:10]
        if official:
            status = "withdrawn"
            effective_date = datetime.strptime(official["source_date"], "%Y%m%d").date().isoformat()
        reviews += int(status != "withdrawn")
        ipo["sources"] = sources
        sources["npay_offering_restriction"] = {
            "status": status,
            "stock_code": item["stock_code"],
            "reported_status": item["ipo_status"],
            "subscription_start": item.get("subscription_start"),
            "subscription_end": item.get("subscription_end"),
            "observed_at": (item.get("sources", {}).get("npay") or {}).get("observed_at") or observed_at,
            "effective_date": effective_date,
            "url": NPAY_STOCK_IPO_URL,
            "contrary_observations": contrary,
        }
        if official:
            sources["npay_offering_restriction"]["official_withdrawal"] = official
    return reviews


def _npay_new_offering(item, ipo, restriction, withdrawals, positive_observations):
    start, end = item.get("subscription_start"), item.get("subscription_end")
    if (not _npay_stock_observation(item) or naver_ipo_offering_status(item.get("ipo_status")) != "scheduled"
            or item.get("stock_code") != ipo.get("stock_code") or not (start and end and start <= end)):
        return False
    if any(_contrary_npay_observation(stopped, item) for stopped in withdrawals):
        return False
    previous_end = restriction.get("subscription_end")
    if previous_end and start > previous_end:
        return True
    return (not restriction.get("official_withdrawal")
            and restriction.get("stock_code") == item["stock_code"]
            and _same_withdrawal_period(restriction, item) and any(
        _npay_unlisted_schedule_observation(row) and row.get("stock_code") == item["stock_code"]
        and _same_withdrawal_period(item, row) for row in positive_observations
    ))


def _observation_key(item, existing):
    match = _unique_stock_match(item, existing) or _unique_name_match(item, existing)
    if match is not None:
        return ("ipo_id", match.get("ipo_id"))
    if item.get("stock_code"):
        return ("stock_code", item["stock_code"])
    return ("name", normalize_company_name(item.get("company_name") or ""))


def _conflicting_npay_schedules(items, existing):
    values = {}
    for item in items:
        dates = values.setdefault(_observation_key(item, existing), {})
        for field in _NPAY_CALENDAR_FIELDS:
            if item.get(field):
                dates.setdefault(field, set()).add(item[field])
    return {key for key, dates in values.items() if any(len(days) > 1 for days in dates.values())}
