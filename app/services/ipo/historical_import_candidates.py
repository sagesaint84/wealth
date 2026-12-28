"""Normalize and classify official historical IPO candidates without storage access."""
from __future__ import annotations
from copy import deepcopy
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
import re
from typing import Any
from app.services.ipo.market_date import current_market_date as _current_kst_date
from app.services.ipo.identity import generate_ipo_id, is_spac_ipo, normalize_company_name
from app.services.domestic_instruments import stock_code


def _header(value: object) -> str:
    return str(value or "").replace(" ", "").replace("\n", "").replace("\r", "").strip().lower()


def _stock_code(value: object) -> str | None:
    if isinstance(value, bool):
        return None
    text = str(value or "").strip()
    if isinstance(value, float) and value.is_integer():
        text = str(int(value))
    if text.isdigit() and 1 <= len(text) <= 6:
        return stock_code(text.zfill(6)) or None
    return None


def _date(value: object) -> str | None:
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    text = str(value or "").strip().replace(".", "-").replace("/", "-")
    if text.isdigit() and len(text) == 8:
        text = f"{text[:4]}-{text[4:6]}-{text[6:]}"
    try:
        parsed = date.fromisoformat(text)
    except ValueError:
        return None
    return parsed.isoformat()


def _decimal(value: object) -> Decimal | None:
    if isinstance(value, bool):
        return None
    text = str(value or "").strip().replace(",", "")
    try:
        number = Decimal(text)
    except (InvalidOperation, ValueError):
        return None
    return number if number.is_finite() else None


def _positive_number(value: object) -> int | float | None:
    number = _decimal(value)
    if number is None or number <= 0:
        return None
    if number == number.to_integral_value():
        return int(number)
    return float(number)


def _same_number(left: object, right: object) -> bool:
    a, b = _decimal(left), _decimal(right)
    return a is not None and b is not None and a == b


def _same_date(left: object, right: object) -> bool:
    a, b = _date(left), _date(right)
    return a is not None and b is not None and a == b


def _market(value: object) -> str | None:
    text = str(value or "").strip().upper()
    if text in {"코스닥", "KSQ", "KOSDAQ"}:
        return "KOSDAQ"
    if text in {"유가증권", "코스피", "STK", "KOSPI"}:
        return "KOSPI"
    if text in {"코넥스", "KNX", "KONEX"}:
        return "KONEX"
    return text or None


def _lead_managers(value: object) -> list[str]:
    text = str(value or "").strip()
    if not text:
        return []
    names = [item.strip() for item in re.split(r"[,;/\n\r]+", text) if item.strip()]
    return list(dict.fromkeys(names))


def _offering_amount(value: object, header: str) -> int | float | None:
    number = _positive_number(value)
    if number is None:
        return None
    h = _header(header)
    if "천원" in h:
        return number * 1_000
    if "백만원" in h:
        return number * 1_000_000
    if "억원" in h:
        return number * 100_000_000
    if "(원)" in h:
        return number
    return None


def _candidate(
    row: list[Any],
    headers: list[str],
    mapping: dict[str, int],
    source: str,
    filename: str,
) -> tuple[dict[str, Any] | None, str | None]:
    def value(field: str) -> object:
        return row[mapping[field]] if field in mapping and mapping[field] < len(row) else None

    company = str(value("company_name") or "").strip()
    code = _stock_code(value("stock_code"))
    listed = _date(value("actual_listing_date"))
    price = _positive_number(value("final_offer_price"))

    if not company:
        return None, "COMPANY_NAME_MISSING"
    if not code:
        return None, "STOCK_CODE_INVALID"
    if not listed:
        return None, "ACTUAL_LISTING_DATE_INVALID"
    if date.fromisoformat(listed) > _current_kst_date():
        return None, "ACTUAL_LISTING_DATE_IN_FUTURE"
    if price is None:
        return None, "FINAL_OFFER_PRICE_INVALID"

    listing_type = str(value("listing_type") or "").replace(" ", "").strip()
    if listing_type and listing_type != "신규상장":
        return None, "NOT_NEW_LISTING"

    provenance: dict[str, Any] = {
        "source": source,
        "imported_at": datetime.now().astimezone().isoformat(),
        "source_filename": filename,
        "actual_listing_date": listed,
        "final_offer_price": price,
        "stock_code": code,
    }

    incoming: dict[str, Any] = {
        "ipo_id": generate_ipo_id(company, stock_code=code),
        "company_name": company,
        "stock_code": code,
        "market": _market(value("market")),
        "listing_track": "general",
        "subscription_start": None,
        "subscription_end": None,
        "payment_date": None,
        "refund_date": None,
        "expected_listing_date": None,
        "actual_listing_date": listed,
        "final_offer_price": price,
        "lead_managers": _lead_managers(value("lead_manager")),
        "features": {},
        "score": {},
        "sources": {"official_historical_import": provenance},
    }

    if "offering_amount" in mapping:
        raw_amount = value("offering_amount")
        amount = _offering_amount(raw_amount, headers[mapping["offering_amount"]])
        if amount is not None:
            provenance["offering_amount"] = amount
            incoming["offering_amount"] = amount
        elif str(raw_amount or "").strip():
            # Preserve only a short scalar for audit; never keep the whole raw row.
            provenance["offering_amount_raw"] = str(raw_amount)[:80]

    if "shares" in mapping:
        shares = _positive_number(value("shares"))
        if shares is not None:
            incoming["offer_shares"] = shares

    incoming["sources"]["official_historical_imports"] = {
        source: deepcopy(provenance),
    }
    incoming["listing_track"] = "spac" if is_spac_ipo(incoming) else "general"
    return incoming, None


def _merge_official_historical_provenance(
    existing: dict[str, Any],
    incoming: dict[str, Any],
) -> None:
    # Preserve the first official import and retain later official enrichments by source.
    existing_sources = existing.setdefault("sources", {})
    if not isinstance(existing_sources, dict):
        existing_sources = {}
        existing["sources"] = existing_sources

    incoming_sources = incoming.get("sources")
    if not isinstance(incoming_sources, dict):
        return

    existing_primary = existing_sources.get("official_historical_import")
    incoming_primary = incoming_sources.get("official_historical_import")

    by_source = existing_sources.get("official_historical_imports")
    if not isinstance(by_source, dict):
        by_source = {}

    def remember(provenance: object) -> None:
        if not isinstance(provenance, dict):
            return
        source_name = str(provenance.get("source") or "").strip()
        if not source_name:
            return
        by_source.setdefault(source_name, deepcopy(provenance))

    # Backfill records created before the multi-source provenance structure existed.
    remember(existing_primary)

    incoming_by_source = incoming_sources.get("official_historical_imports")
    if isinstance(incoming_by_source, dict):
        for source_name, provenance in incoming_by_source.items():
            if not isinstance(provenance, dict):
                continue
            key = str(source_name or provenance.get("source") or "").strip()
            if key:
                by_source.setdefault(key, deepcopy(provenance))

    remember(incoming_primary)

    # Keep the original/primary official source stable. Only populate it when absent.
    if not isinstance(existing_primary, dict) and isinstance(incoming_primary, dict):
        existing_sources["official_historical_import"] = deepcopy(incoming_primary)

    if by_source:
        existing_sources["official_historical_imports"] = by_source


def _classify(
    incoming: dict[str, Any],
    existing: list[dict[str, Any]],
) -> tuple[str, str | None, dict[str, Any] | None]:
    matches = [
        item
        for item in existing
        if str(item.get("stock_code") or "").strip() == incoming["stock_code"]
    ]
    if len(matches) > 1:
        return "REVIEW_REQUIRED", "DUPLICATE_STOCK_CODE", None
    if not matches:
        return "NEW", None, None

    current = matches[0]
    if normalize_company_name(str(current.get("company_name") or "")) != normalize_company_name(
        incoming["company_name"]
    ):
        return "CONFLICT", "COMPANY_NAME_CONFLICT", current

    old_listing, new_listing = current.get("actual_listing_date"), incoming.get("actual_listing_date")
    if old_listing not in (None, "") and new_listing not in (None, ""):
        if not _same_date(old_listing, new_listing):
            return "CONFLICT", "ACTUAL_LISTING_DATE_CONFLICT", current

    old_price, new_price = current.get("final_offer_price"), incoming.get("final_offer_price")
    if old_price not in (None, "") and new_price not in (None, ""):
        if not _same_number(old_price, new_price):
            return "CONFLICT", "FINAL_OFFER_PRICE_CONFLICT", current

    enrichment_fields = (
        "actual_listing_date",
        "final_offer_price",
        "market",
        "offering_amount",
        "offer_shares",
    )
    has_blank_enrichment = any(
        current.get(field) in (None, "") and incoming.get(field) not in (None, "")
        for field in enrichment_fields
    )
    current_sources = current.get("sources") if isinstance(current.get("sources"), dict) else {}
    provenance_missing = not isinstance(current_sources.get("official_historical_import"), dict)
    return ("ENRICHABLE" if has_blank_enrichment or provenance_missing else "ALREADY_PRESENT"), None, current


def _merge_compatible_duplicate(base: dict[str, Any], other: dict[str, Any]) -> tuple[bool, str | None]:
    if normalize_company_name(base["company_name"]) != normalize_company_name(other["company_name"]):
        return False, "DUPLICATE_COMPANY_NAME_CONFLICT"
    if not _same_date(base["actual_listing_date"], other["actual_listing_date"]):
        return False, "DUPLICATE_LISTING_DATE_CONFLICT"
    if not _same_number(base["final_offer_price"], other["final_offer_price"]):
        return False, "DUPLICATE_OFFER_PRICE_CONFLICT"
    if base.get("listing_track") != other.get("listing_track"):
        return False, "DUPLICATE_LISTING_TRACK_CONFLICT"

    left_market, right_market = base.get("market"), other.get("market")
    if left_market and right_market and left_market != right_market:
        return False, "DUPLICATE_MARKET_CONFLICT"
    if not left_market and right_market:
        base["market"] = right_market

    for field in ("offering_amount", "offer_shares"):
        left, right = base.get(field), other.get(field)
        if left not in (None, "") and right not in (None, "") and not _same_number(left, right):
            return False, f"DUPLICATE_{field.upper()}_CONFLICT"
        if left in (None, "") and right not in (None, ""):
            base[field] = right

    managers = list(base.get("lead_managers") or [])
    for manager in other.get("lead_managers") or []:
        if manager not in managers:
            managers.append(manager)
    base["lead_managers"] = managers
    return True, None
