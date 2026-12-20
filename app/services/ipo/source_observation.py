"""IPO source observation classification, reconciliation and merge rules."""
from __future__ import annotations

import copy
from datetime import date, datetime, timedelta, timezone
from typing import Any

from app.services.ipo.display import schedule_field_confirmed, npay_schedule_field_confirmed, schedule_condition
from app.services.ipo.identity import (
    normalize_company_name, normalize_ipo_stock_code, official_ipo_identifiers_conflict,
    is_spac_ipo, spac_name_key,
)
from app.services.ipo.metalogos_client import metalogos_identity_matches
from app.services.ipo.store import merge_ipo_record

KST = timezone(timedelta(hours=9))
_NPAY_CALENDAR_FIELDS = ("subscription_start", "subscription_end", "expected_listing_date")
_COMPLETED_LISTING_SOURCE = "naver_completed"

def _date_in_window(value: object, start: date, end: date) -> bool:
    text = str(value or "")[:10]
    try:
        parsed = date.fromisoformat(text)
    except ValueError:
        return False
    return start <= parsed <= end


def _relevant_schedule(item: dict[str, Any], start: date, end: date) -> bool:
    return any(
        _date_in_window(item.get(key), start, end)
        for key in (
            "demand_forecast_start", "demand_forecast_end",
            "subscription_start", "subscription_end", "payment_date", "refund_date",
            "expected_listing_date", "actual_listing_date",
        )
    )


def _unique_name_match(item: dict[str, Any], existing: list[dict[str, Any]]) -> dict[str, Any] | None:
    incoming_name = normalize_company_name(str(item.get("company_name") or ""))
    if not incoming_name:
        return None
    def same_name(row: dict[str, Any]) -> bool:
        if normalize_company_name(str(row.get("company_name") or "")) == incoming_name:
            return True
        if not is_spac_ipo(item) or not is_spac_ipo(row):
            return False
        # Aliases alone are insufficient: require an exact, complete subscription period.
        if not all(item.get(key) and item.get(key) == row.get(key)
                   for key in ("subscription_start", "subscription_end")):
            return False
        if any(item.get(key) and row.get(key) and item[key] != row[key]
               for key in ("stock_code", "payment_date")):
            return False
        def kind_id(record):
            sources = record.get("sources") or {}
            kind = sources.get("kind")
            return (record.get("kind_bz_procs_no") or sources.get("kind_bz_procs_no")
                    or (kind.get("kind_bz_procs_no") if isinstance(kind, dict) else None))
        left, right = kind_id(item), kind_id(row)
        if left and right and left != right:
            return False
        if (item.get("final_offer_price") is not None and row.get("final_offer_price") is not None
                and item["final_offer_price"] != row["final_offer_price"]):
            return False
        return spac_name_key(item) == spac_name_key(row)
    candidates = [row for row in existing if same_name(row)]
    if len(candidates) != 1:
        return None
    target = candidates[0]
    if any(item.get(key) and target.get(key) and item[key] != target[key]
           for key in ("stock_code", "corp_code")):
        return None
    incoming_start = str(item.get("subscription_start") or "")[:10]
    target_start = str(target.get("subscription_start") or "")[:10]
    if incoming_start and target_start and incoming_start != target_start:
        if not _schedule_change_identity_is_supported(item, target):
            return None
    return target


def _schedule_window(ipo: dict[str, Any]) -> tuple[date, date] | None:
    try:
        start = date.fromisoformat(str(ipo.get("subscription_start") or "")[:10])
        end = date.fromisoformat(str(ipo.get("subscription_end") or "")[:10])
    except ValueError:
        return None
    return (start, end) if start <= end else None


def _schedule_is_current_at(ipo: dict[str, Any], observed_at: str) -> bool:
    window = _schedule_window(ipo)
    if window is None:
        return False
    try:
        observed_day = datetime.fromisoformat(observed_at).astimezone(KST).date()
    except ValueError:
        observed_day = datetime.now(KST).date()
    return window[1] >= observed_day


def _schedule_change_identity_is_supported(item: dict[str, Any], target: dict[str, Any]) -> bool:
    """Require offering evidence before a name-only schedule date can move."""
    if any(item.get(key) and target.get(key) and item[key] != target[key]
           for key in ("market", "listing_track", "stock_code", "corp_code")):
        return False
    source_meta = item.get("sources") if isinstance(item.get("sources"), dict) else {}
    trusted_source = any(isinstance(source_meta.get(key), dict) for key in ("npay", "naver_progress", "kind", "dart"))
    if not trusted_source:
        return False

    stable_pairs = (
        ("stock_code", str(item.get("stock_code") or "").strip()),
        ("corp_code", str(item.get("corp_code") or "").strip()),
        ("kind_bz_procs_no", str(item.get("kind_bz_procs_no") or
            ((source_meta.get("kind") or {}).get("kind_bz_procs_no")
             if isinstance(source_meta.get("kind"), dict) else "") or "").strip()),
    )
    if any(value and value == str(target.get(key) or "").strip() for key, value in stable_pairs):
        return True

    # The public Npay list may only confirm a new start date. A name-only match
    # is safe only when the new date still falls in the stored offering window
    # and both published price-band endpoints corroborate the same offering.
    old_window = _schedule_window(target)
    new_start = str(item.get("subscription_start") or "")[:10]
    try:
        parsed_new_start = date.fromisoformat(new_start)
    except ValueError:
        return False
    if old_window is None or not old_window[0] <= parsed_new_start <= old_window[1]:
        return False
    return all(
        item.get(key) not in (None, "")
        and target.get(key) not in (None, "")
        and item.get(key) == target.get(key)
        for key in ("offer_band_low", "offer_band_high")
    )


def _exact_name_candidates(item: dict[str, Any], existing: list[dict[str, Any]]) -> list[dict[str, Any]]:
    name = normalize_company_name(str(item.get("company_name") or ""))
    if not name:
        return []
    return [row for row in existing
            if normalize_company_name(str(row.get("company_name") or "")) == name]


def _record_schedule_review(
    store: dict[str, Any], item: dict[str, Any], *, source_name: str,
    reason: str, candidate_ids: list[str], observed_at: str,
    observed_schedule: dict[str, Any] | None = None,
) -> None:
    """Keep ambiguous observations reviewable without creating/mutating an IPO."""
    reviews = store.setdefault("schedule_reviews", [])
    if not isinstance(reviews, list):
        reviews = store["schedule_reviews"] = []
    observed_schedule = observed_schedule or {key: item.get(key) for key in (
        "subscription_start", "subscription_end", "payment_date", "refund_date")
        if item.get(key) not in (None, "")}
    normalized_name = normalize_company_name(str(item.get("company_name") or ""))
    existing_review = next((review for review in reviews if isinstance(review, dict)
        and review.get("status") == "review_required"
        and review.get("source") == source_name
        and review.get("normalized_company_name") == normalized_name
        and review.get("observed_schedule") == observed_schedule), None)
    source_map = item.get("sources") if isinstance(item.get("sources"), dict) else {}
    source_key = {"naver": "naver_progress"}.get(source_name, source_name)
    source_details = source_map.get(source_key)
    record = {
        "status": "review_required", "reason": reason, "source": source_name,
        "company_name": str(item.get("company_name") or ""),
        "normalized_company_name": normalized_name,
        "candidate_ipo_ids": list(dict.fromkeys(value for value in candidate_ids if value)),
        "observed_schedule": observed_schedule, "observed_at": observed_at,
        "source_observed_at": source_details.get("observed_at") if isinstance(source_details, dict) else None,
        "source_url": source_details.get("url") if isinstance(source_details, dict) else None,
    }
    if existing_review is None:
        reviews.append(record)
    else:
        existing_review.update(record)


def _set_schedule_reconciliation(
    target: dict[str, Any], item: dict[str, Any], *, source_name: str,
    status: str, reason: str, observed_at: str,
    observed_schedule: dict[str, Any] | None = None,
) -> None:
    if not isinstance(target.get("sources"), dict):
        target["sources"] = {}
    source_map = item.get("sources") if isinstance(item.get("sources"), dict) else {}
    source_key = {"naver": "naver_progress"}.get(source_name, source_name)
    source_details = source_map.get(source_key)
    target["sources"]["schedule_reconciliation"] = {
        "status": status, "reason": reason, "source": source_name,
        "observed_at": observed_at,
        "source_observed_at": source_details.get("observed_at") if isinstance(source_details, dict) else None,
        "source_url": source_details.get("url") if isinstance(source_details, dict) else None,
        "observed_schedule": observed_schedule or {key: item.get(key) for key in (
            "subscription_start", "subscription_end", "payment_date", "refund_date")
            if item.get(key) not in (None, "")},
    }


def _resolve_schedule_reviews(
    store: dict[str, Any], target: dict[str, Any], item: dict[str, Any], *, resolved_at: str,
) -> None:
    reviews = store.get("schedule_reviews")
    if not isinstance(reviews, list):
        return
    name = normalize_company_name(str(item.get("company_name") or ""))
    incoming_start = str(item.get("subscription_start") or "")[:10]
    for review in reviews:
        if (not isinstance(review, dict) or review.get("status") != "review_required"
                or review.get("source") == _COMPLETED_LISTING_SOURCE
                or review.get("normalized_company_name") != name):
            continue
        review_start = str((review.get("observed_schedule") or {}).get("subscription_start") or "")[:10]
        if incoming_start and review_start and incoming_start != review_start:
            continue
        review.update({"status": "resolved", "resolved_at": resolved_at,
                       "resolved_ipo_id": target.get("ipo_id")})


def _record_schedule_attempt(
    market: dict[str, Any], *, source_name: str, start: date, end: date,
    attempted_at: str, outcome: str,
) -> None:
    """Record fetch attempts separately from per-field successful evidence."""
    for ipo in market.get("ipos", []):
        if not isinstance(ipo, dict) or not _relevant_schedule(ipo, start, end):
            continue
        if not isinstance(ipo.get("sources"), dict):
            ipo["sources"] = {}
        attempts = ipo["sources"].setdefault("schedule_refresh_attempts", {})
        if not isinstance(attempts, dict):
            attempts = ipo["sources"]["schedule_refresh_attempts"] = {}
        attempts[source_name] = {"last_attempt_at": attempted_at, "outcome": outcome}


def _unique_stock_match(item: dict[str, Any], existing: list[dict[str, Any]]) -> dict[str, Any] | None:
    stock_code = str(item.get("stock_code") or "").strip()
    if not stock_code:
        return None
    candidates = [row for row in existing if str(row.get("stock_code") or "").strip() == stock_code]
    return candidates[0] if len(candidates) == 1 else None


def _known_observation(item: dict[str, Any], existing: list[dict[str, Any]]) -> bool:
    return _unique_stock_match(item, existing) is not None or _unique_name_match(item, existing) is not None


def _stock_code_owner(
    existing: list[dict[str, Any]],
    stock_code: str,
    *,
    exclude: dict[str, Any] | None = None,
) -> dict[str, Any] | None:
    code = str(stock_code or "").strip()
    if not code:
        return None
    for row in existing:
        if row is exclude:
            continue
        if str(row.get("stock_code") or "").strip() == code:
            return row
    return None


def _normalize_confirmed_market(value: object) -> str | None:
    raw = str(value or "").strip().upper()
    if raw in {"KOSDAQ", "KSQ"}:
        return "KOSDAQ"
    if raw in {"KOSPI", "STK"}:
        return "KOSPI"
    if raw in {"KONEX", "KNX"}:
        return "KONEX"
    return None


def _promote_verified_market(ipo: dict[str, Any]) -> bool:
    """Promote stored Naver/KRX market consensus into an empty canonical field.

    This is deliberately local-only: it never performs network I/O and never
    overwrites a non-empty canonical market.
    """
    if str(ipo.get("market") or "").strip():
        return False

    sources = ipo.get("sources")
    if not isinstance(sources, dict):
        return False

    naver = sources.get("naver")
    krx = sources.get("krx")
    if not isinstance(naver, dict) or not isinstance(krx, dict):
        return False

    naver_market = _normalize_confirmed_market(naver.get("market_type"))
    krx_market = _normalize_confirmed_market(krx.get("market_code"))
    if not naver_market or naver_market != krx_market:
        return False

    promoted_at = datetime.now(KST).isoformat()
    ipo["market"] = naver_market
    sources["market_confirmation"] = {
        "source": "stored_naver_krx_consensus",
        "naver_market_type": naver.get("market_type"),
        "krx_market_code": krx.get("market_code"),
        "naver_observed_at": naver.get("observed_at"),
        "krx_observed_at": krx.get("observed_at"),
        "promoted_at": promoted_at,
    }
    ipo["updated_at"] = promoted_at
    return True


def _promote_verified_markets(
    market: dict[str, Any],
    *,
    start: date,
    end: date,
) -> int:
    promoted = 0
    for ipo in market.get("ipos", []):
        if not isinstance(ipo, dict):
            continue
        if not _relevant_schedule(ipo, start, end):
            continue
        promoted += int(_promote_verified_market(ipo))
    return promoted


def _source_priority_present(target: dict[str, Any], source_name: str) -> bool:
    sources = target.get("sources") if isinstance(target.get("sources"), dict) else {}
    if source_name in {"naver", "npay"}:
        return False
    if source_name == "metalogos160":
        return bool(
            sources.get("kind")
            or sources.get("dart_schedule")
            or sources.get("naver_progress")
            or sources.get("npay")
        )
    return False


def _apply_observation(store: dict[str, Any], item: dict[str, Any], *, source_name: str) -> tuple[dict[str, Any], bool]:
    """Merge one source observation under the field-level source priority."""
    item = copy.deepcopy(item)
    observed_schedule = {key: item.get(key) for key in (
        "subscription_start", "subscription_end", "payment_date", "refund_date")
        if item.get(key) not in (None, "")}
    incoming_schedule_invalid = False
    date_fields = {"demand_forecast_start", "demand_forecast_end", "subscription_start",
                   "subscription_end", "payment_date", "refund_date",
                   "expected_listing_date", "actual_listing_date"}
    for key in date_fields & item.keys():
        try:
            valid = date.fromisoformat(str(item[key])).isoformat() == item[key]
        except (TypeError, ValueError):
            valid = False
        if not valid:
            item.pop(key)
    price = item.get("final_offer_price")
    if price is not None and (isinstance(price, bool) or not isinstance(price, (int, float))
                              or not 0 < price < float("inf")):
        item.pop("final_offer_price")
    if (item.get("subscription_start") and item.get("subscription_end")
            and item["subscription_start"] > item["subscription_end"]):
        incoming_schedule_invalid = True
        item.pop("subscription_start")
        item.pop("subscription_end")
    existing = store.get("ipos", [])
    observed_at = datetime.now(KST).isoformat()
    if source_name == "metalogos160":
        # A reference issuer match must never be redirected to a different
        # company merely because the provider reports a conflicting stock code.
        target = _unique_name_match(item, existing)
        if target is None or not metalogos_identity_matches(target, item):
            return item, True
    else:
        if item.get("stock_code") and sum(row.get("stock_code") == item["stock_code"]
                                         for row in existing) > 1:
            duplicate_rows = [row for row in existing if row.get("stock_code") == item["stock_code"]]
            for row in duplicate_rows:
                if _schedule_is_current_at(row, observed_at):
                    _set_schedule_reconciliation(
                        row, item, source_name=source_name, status="review_required",
                        reason="duplicate_stock_identifier", observed_at=observed_at,
                        observed_schedule=observed_schedule,
                    )
            _record_schedule_review(store, item, source_name=source_name,
                reason="duplicate_stock_identifier", candidate_ids=[
                    str(row.get("ipo_id") or "") for row in duplicate_rows], observed_at=observed_at,
                observed_schedule=observed_schedule)
            return item, True
        target = _unique_stock_match(item, existing) or _unique_name_match(item, existing)
        if target is None and item.get("corp_code"):
            # A changed offering period must still take the existing record's
            # stop/field protection path, rather than bypass it via store merge.
            corporate_matches = [row for row in existing
                if str(row.get("corp_code") or "").strip() == str(item["corp_code"]).strip()]
            if len(corporate_matches) > 1:
                for row in corporate_matches:
                    if _schedule_is_current_at(row, observed_at):
                        _set_schedule_reconciliation(
                            row, item, source_name=source_name, status="review_required",
                            reason="ambiguous_corporate_identifier", observed_at=observed_at,
                            observed_schedule=observed_schedule,
                        )
                _record_schedule_review(store, item, source_name=source_name,
                    reason="ambiguous_corporate_identifier", candidate_ids=[
                        str(row.get("ipo_id") or "") for row in corporate_matches], observed_at=observed_at,
                    observed_schedule=observed_schedule)
                return item, True
            if corporate_matches:
                target = corporate_matches[0]
    if target is not None and official_ipo_identifiers_conflict(item, target):
        if _schedule_is_current_at(target, observed_at):
            _set_schedule_reconciliation(
                target, item, source_name=source_name, status="review_required",
                reason="conflicting_official_identifier", observed_at=observed_at,
                observed_schedule=observed_schedule,
            )
        _record_schedule_review(store, item, source_name=source_name,
            reason="conflicting_official_identifier",
            candidate_ids=[str(target.get("ipo_id") or "")], observed_at=observed_at,
            observed_schedule=observed_schedule)
        return item, True
    source_meta = item.get("sources", {}).get(
        {"naver": "naver_progress", "dart": "dart_schedule"}.get(source_name, source_name), {})
    if not isinstance(source_meta, dict):
        source_meta = {}

    schedule_conflict = incoming_schedule_invalid
    if target is not None:
        stable_npay_revision = source_name == "npay" and any(
            item.get(key) and item[key] == target.get(key) for key in ("stock_code", "corp_code")
        )
        revised_start_without_end = (
            stable_npay_revision and item.get("subscription_start")
            and item["subscription_start"] != target.get("subscription_start")
            and not item.get("subscription_end")
        )
        merged_start = str(item.get("subscription_start") or target.get("subscription_start") or "")[:10]
        merged_end = str(item.get("subscription_end") or target.get("subscription_end") or "")[:10]
        if merged_start and merged_end and merged_start > merged_end and not revised_start_without_end:
            schedule_conflict = True
            item.pop("subscription_start", None)
            item.pop("subscription_end", None)

    if target is None:
        name_candidates = _exact_name_candidates(item, existing)
        conflicting_aliases = [
            row for row in existing
            if is_spac_ipo(item) and is_spac_ipo(row) and spac_name_key(item) == spac_name_key(row)
            and official_ipo_identifiers_conflict(item, row)
        ]
        if conflicting_aliases:
            _record_schedule_review(
                store, item, source_name=source_name, reason="conflicting_official_identifier",
                candidate_ids=[str(row.get("ipo_id") or "") for row in conflicting_aliases],
                observed_at=observed_at, observed_schedule=observed_schedule,
            )
            return item, True
        # A name-only collision is kept outside the IPO list for review. It
        # cannot create a second offering or redirect any applicant records.
        if name_candidates or schedule_conflict:
            review_reason = "invalid_schedule" if schedule_conflict else "identity_or_schedule_ambiguous"
            candidate_ids = [str(row.get("ipo_id") or "") for row in name_candidates]
            if (len(name_candidates) == 1 and not official_ipo_identifiers_conflict(item, name_candidates[0])
                    and _schedule_is_current_at(name_candidates[0], observed_at)):
                _set_schedule_reconciliation(
                    name_candidates[0], item, source_name=source_name,
                    status="review_required", reason=review_reason,
                    observed_at=observed_at, observed_schedule=observed_schedule,
                )
            _record_schedule_review(
                store, item, source_name=source_name, reason=review_reason,
                candidate_ids=candidate_ids,
                observed_at=observed_at,
                observed_schedule=observed_schedule,
            )
            return item, True

    if schedule_conflict:
        _set_schedule_reconciliation(
            target, item, source_name=source_name, status="review_required",
            reason="schedule_date_conflict", observed_at=observed_at,
            observed_schedule=observed_schedule,
        )
        _record_schedule_review(
            store, item, source_name=source_name, reason="schedule_date_conflict",
            candidate_ids=[str(target.get("ipo_id") or "")], observed_at=observed_at,
            observed_schedule=observed_schedule,
        )

    def field_evidence(key):
        # A history plan groups several observed surfaces. Preserve each field's
        # validated original provenance rather than assigning the last row's URL.
        supplied = item.get("sources", {}).get("schedule_fields", {}).get(key)
        if (source_name == "npay" and source_meta.get("schedule_source") == "npay_historical_aggregate"
                and isinstance(supplied, dict) and supplied.get("source") == "npay"
                and supplied.get("value") == item[key] and supplied.get("observed_at")
                and supplied.get("url") in {"https://stock.naver.com/market/stock/kr/ipo",
                                            "https://ustock.naver.com/service/ipo?schedule=toBeIPOList"}):
            return copy.deepcopy(supplied)
        seen_at = observation_time(source_meta.get("observed_at") or observed_at)
        return {"source": source_name, "value": copy.deepcopy(item[key]),
                "observed_at": seen_at.isoformat() if seen_at else observed_at,
                "url": source_meta.get("url") or (
                    "https://stock.naver.com/market/stock/kr/ipo" if source_name == "naver" else None)}

    def observation_time(value):
        try:
            parsed = datetime.fromisoformat(str(value))
            return parsed.astimezone(KST) if parsed.tzinfo else parsed.replace(tzinfo=KST)
        except ValueError:
            return None

    def primary_price_evidence(previous=None):
        evidence = field_evidence("final_offer_price")
        evidence["source"] = source_name + "_ipo"
        evidence["source_date"] = evidence["observed_at"][:10]
        # Reobserving an unchanged price must not move its score cutoff forward.
        if (isinstance(previous, dict) and previous.get("source") == evidence["source"]
                and previous.get("value") == evidence["value"]
                and previous.get("url") == evidence["url"]):
            return previous
        return evidence

    if target is None:
        if source_name in {"naver", "npay", "kind", "dart"}:
            item.setdefault("sources", {})["schedule_fields"] = {
                key: field_evidence(key) for key in date_fields | {
                    "final_offer_price", "offer_band_low", "offer_band_high", "lead_managers"}
                if item.get(key) not in (None, "", [])}
        if source_name in {"naver", "npay"} and item.get("final_offer_price"):
            item["sources"]["final_offer_price"] = primary_price_evidence()
        saved, review = merge_ipo_record(store, item)
        if review:
            rejected_id = saved.get("ipo_id")
            collision = bool(rejected_id) and any(row.get("ipo_id") == rejected_id for row in existing)
            _record_schedule_review(
                store, item, source_name=source_name,
                reason="duplicate_ipo_id" if collision else "identity_or_schedule_ambiguous",
                candidate_ids=[rejected_id] if collision else [], observed_at=observed_at,
                observed_schedule=observed_schedule,
            )
        return saved, review

    previous_subscription_start = target.get("subscription_start")
    previous_reconciliation = target.get("sources", {}).get("schedule_reconciliation") or {}
    protect = _source_priority_present(target, source_name)
    if (source_name != "dart" and target.get("sources", {}).get(
            "dart_schedule_status", {}).get("status") in {"postponed", "withdrawn"}):
        protect = True
    protected_fields = {
        "demand_forecast_start", "demand_forecast_end",
        "subscription_start", "subscription_end", "payment_date", "refund_date",
        "expected_listing_date", "actual_listing_date", "final_offer_price",
        "offer_band_low", "offer_band_high", "lead_managers", "market",
    }
    accepted_fields: set[str] = set()
    for key, value in item.items():
        if key in {"ipo_id", "sources"}:
            continue
        if source_name == "metalogos160":
            if key in {"features", "score"}:
                continue
            if key == "final_offer_price":
                from app.services.ipo.score import normalize_observation_date
                provenance = item.get("sources", {}).get("final_offer_price", {})
                if (provenance.get("source") != "metalogos_160_public_page"
                        or normalize_observation_date(provenance.get("source_date")) is None):
                    continue
        if value in (None, "", []):
            continue
        if schedule_conflict and key in {"subscription_start", "subscription_end"}:
            continue
        evidence = target.get("sources", {}).get("schedule_fields", {}).get(key, {})
        prior_time = observation_time(evidence.get("observed_at"))
        incoming_time = observation_time(source_meta.get("observed_at") or observed_at)
        if (source_name in {"naver", "npay"} and evidence.get("source") in {"naver", "npay"}
                and prior_time and incoming_time and prior_time > incoming_time):
            continue
        if (source_name in {"kind", "dart"} and key in protected_fields
                and evidence.get("source") in {"naver", "npay"}
                and evidence.get("value") == target.get(key)):
            continue
        if protect and key in protected_fields and target.get(key) not in (None, "", []):
            continue
        if (source_name == "npay" and key in _NPAY_CALENDAR_FIELDS and target.get(key) == value
                and schedule_field_confirmed(target, key) and not npay_schedule_field_confirmed(target, key)):
            # A matching Npay observation does not replace official field provenance.
            continue
        if key in {"stock_code", "corp_code"} and target.get(key) not in (None, ""):
            continue
        if key == "stock_code":
            reported_code = str(value or "").strip()
            owner = _stock_code_owner(existing, reported_code, exclude=target)
            if owner is not None:
                target.setdefault("sources", {}).setdefault(
                    "identity_conflicts", {}
                )["stock_code"] = {
                    "reported_stock_code": reported_code,
                    "existing_ipo_id": owner.get("ipo_id"),
                    "source": source_name,
                }
                continue
        target[key] = copy.deepcopy(value)
        accepted_fields.add(key)

    incoming_sources = item.get("sources") if isinstance(item.get("sources"), dict) else {}
    incoming_sources = copy.deepcopy(incoming_sources)
    if source_name == "metalogos160":
        if "final_offer_price" not in accepted_fields:
            incoming_sources.pop("final_offer_price", None)
        else:
            previous = target.get("sources", {}).get("final_offer_price", {})
            incoming = incoming_sources.get("final_offer_price", {})
            # Preserve the first observation of the same field value/page.
            if (previous.get("source") == "metalogos_160_public_page"
                    and previous.get("value") == incoming.get("value")
                    and previous.get("url") == incoming.get("url")):
                incoming_sources["final_offer_price"] = previous
    target.setdefault("sources", {}).update(incoming_sources)
    if source_name in {"naver", "npay"} and "final_offer_price" in accepted_fields:
        target["sources"]["final_offer_price"] = primary_price_evidence(
            target["sources"].get("final_offer_price"))
    if source_name in {"naver", "npay", "kind", "dart"}:
        fields = target["sources"].setdefault("schedule_fields", {})
        for key in accepted_fields & (protected_fields | date_fields):
            fields[key] = field_evidence(key)
    incoming_start = str(item.get("subscription_start") or "")[:10]
    incoming_end = str(item.get("subscription_end") or "")[:10]
    if source_name == "npay":
        missing = target["sources"].get("npay_schedule_missing")
        if isinstance(missing, dict):
            for key in accepted_fields & set(_NPAY_CALENDAR_FIELDS):
                missing.pop(key, None)
            if not missing:
                target["sources"].pop("npay_schedule_missing")

    disputed_fields = set(previous_reconciliation.get("observed_schedule") or {}) & set(_NPAY_CALENDAR_FIELDS)
    if schedule_conflict:
        pass
    elif (source_name == "npay" and previous_reconciliation.get("reason") == "schedule_date_conflict"
          and disputed_fields and disputed_fields <= accepted_fields
          and ("subscription_start" not in disputed_fields or "subscription_end" in accepted_fields)):
        _set_schedule_reconciliation(
            target, item, source_name=source_name, status="verified",
            reason="complete_schedule_observation", observed_at=observed_at,
        )
        _resolve_schedule_reviews(store, target, item, resolved_at=observed_at)
    elif (source_name == "npay" and "subscription_end" in accepted_fields
          and previous_reconciliation.get("reason") == "end_date_not_confirmed"
          and target.get("subscription_start")):
        _set_schedule_reconciliation(
            target, item, source_name=source_name, status="verified",
            reason="complete_schedule_observation", observed_at=observed_at,
        )
    elif incoming_start and incoming_end and target.get("subscription_start") == incoming_start \
            and target.get("subscription_end") == incoming_end:
        _set_schedule_reconciliation(
            target, item, source_name=source_name, status="verified",
            reason="complete_schedule_observation", observed_at=observed_at,
        )
        _resolve_schedule_reviews(store, target, item, resolved_at=observed_at)
    elif (incoming_start and not incoming_end
            and incoming_start != str(previous_subscription_start or "")[:10]
            and target.get("subscription_start") == incoming_start):
        _set_schedule_reconciliation(
            target, item, source_name=source_name, status="partial",
            reason="end_date_not_confirmed", observed_at=observed_at,
        )
    target["updated_at"] = datetime.now(KST).isoformat()
    return target, schedule_conflict
