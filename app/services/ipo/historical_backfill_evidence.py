"""Build and match historical IPO listing master evidence."""
from __future__ import annotations
from typing import Any
from app.services.ipo.identity import normalize_company_name


def _normalize_market(value: object) -> str | None:
    raw = str(value or "").strip().upper()
    if not raw:
        return None
    if "코스닥" in raw or "KOSDAQ" in raw or "KSQ" in raw:
        return "KOSDAQ"
    if "유가증권" in raw or "코스피" in raw or "KOSPI" in raw or "STK" in raw:
        return "KOSPI"
    if "코넥스" in raw or "KONEX" in raw or "KNX" in raw:
        return "KONEX"
    return None


def _listed_info(item: dict[str, Any], code: str | None = None, *, normalize_market=_normalize_market) -> dict[str, Any]:
    return {
        "stock_code": code or item.get("stock_code"),
        "company_name": item.get("company_name"),
        "market": normalize_market(item.get("market_code") or item.get("market_eng_name") or item.get("market_name") or item.get("market")),
        # finder_stkisu has no trustworthy IPO listing date.
        "actual_listing_date": None,
    }


def build_evidence_indexes(
    listed_master: list[dict[str, Any]],
    delisted_master: list[dict[str, Any]],
) -> dict[str, Any]:
    """Build exact and normalized lookup indexes for listing evidence."""
    listed_by_code: dict[str, dict[str, Any]] = {}
    listed_by_norm_name: dict[str, list[dict[str, Any]]] = {}
    for item in listed_master:
        code = str(item.get("stock_code") or "").strip()
        name = str(item.get("company_name") or "").strip()
        norm = normalize_company_name(name)
        if code:
            listed_by_code[code] = item
        if norm:
            listed_by_norm_name.setdefault(norm, []).append(item)

    delisted_by_code: dict[str, dict[str, Any]] = {}
    delisted_by_norm_name: dict[str, list[dict[str, Any]]] = {}
    for item in delisted_master:
        code = str(item.get("stock_code") or "").strip()
        name = str(item.get("company_name") or "").strip()
        norm = normalize_company_name(name)
        if code:
            delisted_by_code[code] = item
        if norm:
            delisted_by_norm_name.setdefault(norm, []).append(item)

    return {
        "listed_by_code": listed_by_code,
        "listed_by_norm_name": listed_by_norm_name,
        "delisted_by_code": delisted_by_code,
        "delisted_by_norm_name": delisted_by_norm_name,
    }


def match_listing_evidence(
    candidate: dict[str, Any],
    indexes: dict[str, Any],
) -> tuple[bool, dict[str, Any] | None, str, bool]:
    """Match candidate against listed and delisted masters.

    Returns:
        (has_evidence, matched_info, evidence_str, is_ambiguous)
    """
    code = str(candidate.get("stock_code") or "").strip()
    name = str(candidate.get("company_name") or "").strip()
    norm = normalize_company_name(name)

    listed_by_code = indexes["listed_by_code"]
    listed_by_norm = indexes["listed_by_norm_name"]
    delisted_by_code = indexes["delisted_by_code"]
    delisted_by_norm = indexes["delisted_by_norm_name"]

    # 1. Exact stock code in KRX listed master
    if code and code in listed_by_code:
        item = listed_by_code[code]
        return (
            True,
            _listed_info(item, code),
            f"KRX_LISTED_MASTER:{code}",
            False,
        )

    # 2. Exact stock code in KRX delisted master
    if code and code in delisted_by_code:
        item = delisted_by_code[code]
        mkt = _normalize_market(item.get("market_eng_name") or item.get("market_name"))
        return (
            True,
            {
                "stock_code": code,
                "company_name": item.get("company_name"),
                "market": mkt,
                "actual_listing_date": None,  # delisted master does not provide actual listing date
            },
            f"KRX_DELISTED_MASTER:{code}",
            False,
        )

    # 3. Exact normalized company name in KRX listed master
    if norm in listed_by_norm:
        matched_rows = listed_by_norm[norm]
        if len(matched_rows) == 1:
            item = matched_rows[0]
            m_code = item.get("stock_code")
            return (
                True,
                _listed_info(item, m_code),
                f"KRX_LISTED_MASTER:{m_code}",
                False,
            )
        # Multiple matches with same normalized name -> ambiguous!
        return False, None, "AMBIGUOUS_LISTED_MASTER_NAME", True

    # 4. Exact normalized company name in KRX delisted master
    if norm in delisted_by_norm:
        matched_rows = delisted_by_norm[norm]
        if len(matched_rows) == 1:
            item = matched_rows[0]
            m_code = item.get("stock_code")
            mkt = _normalize_market(item.get("market_eng_name") or item.get("market_name"))
            return (
                True,
                {
                    "stock_code": m_code,
                    "company_name": item.get("company_name"),
                    "market": mkt,
                    "actual_listing_date": None,
                },
                f"KRX_DELISTED_MASTER:{m_code}",
                False,
            )
        return False, None, "AMBIGUOUS_DELISTED_MASTER_NAME", True

    return False, None, "NO_LISTING_EVIDENCE", False
