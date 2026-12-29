from __future__ import annotations

from datetime import datetime
import json
import re
from typing import Any
from urllib.parse import urlparse

import httpx

from app.services.ipo.identity import normalize_company_name
from app.services.network_policy import require_external_network
from app.services.ipo.naver_client import (
    NAVER_IPO_PROGRESS_PATH,
    NAVER_OFFICIAL_HOSTS,
    NAVER_STOCK_BASE_URL,
    NaverIpoClientError,
    normalize_naver_ipo_code,
)


_DATE_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _valid_date(value: object) -> str | None:
    text = str(value or "").strip()
    if not text or not _DATE_PATTERN.match(text):
        return None
    try:
        datetime.strptime(text, "%Y-%m-%d")
    except ValueError:
        return None
    return text


def _listing_track(company_name: str, gsr_class: str) -> str:
    compact = re.sub(r"\s+", "", company_name).upper()
    return "spac" if (gsr_class == "S" or "스팩" in compact or "기업인수목적" in compact or "SPAC" in compact) else "general"


def naver_ipo_offering_status(value: object) -> str | None:
    if value == "공모철회":
        return "withdrawn"
    if value in ("증권신고서제출", "수요예측", "청약", "청약완료"):
        return "scheduled"
    return None


def parse_naver_ipo_discovery_json(raw_json_str: str | dict[str, Any]) -> list[dict[str, Any]]:
    """Keep Naver IPO progress identities even before ``lcalDate`` is announced.

    The existing expected-listing parser intentionally filters blank dates. This
    discovery parser has a different contract: a valid IPO code/company remains
    useful to the shared Npay merge path. Only observed, valid dates and
    explicit prices/managers are projected; listing dates remain expected.
    """
    try:
        data = json.loads(raw_json_str) if isinstance(raw_json_str, str) else raw_json_str
    except Exception as exc:
        raise NaverIpoClientError("NAVER IPO response is not valid JSON") from exc
    if not isinstance(data, dict):
        raise NaverIpoClientError("NAVER IPO response root must be a dict")

    containers = [(key, value) for key, value in data.items() if key.endswith("List")]
    if not containers:
        raise NaverIpoClientError("NAVER IPO progress response missing list containers")

    observations: list[dict[str, Any]] = []
    for key, rows in containers:
        if not isinstance(rows, list):
            raise NaverIpoClientError(f"{key} must be a list")
        for raw in rows:
            if not isinstance(raw, dict):
                continue
            try:
                stock_code = normalize_naver_ipo_code(raw.get("ipoCode"))
            except NaverIpoClientError:
                continue
            company_name = str(raw.get("compName") or "").strip()
            if not company_name:
                continue
            gsr_class = str(raw.get("gsrClass") or "").strip()
            current = {
                "stock_code": stock_code,
                "raw_ipo_code": raw.get("ipoCode"),
                "company_name": company_name,
                "listing_track": _listing_track(company_name, gsr_class),
                "progress_container": key,
            }
            current["company_name"] = company_name
            current["progress_container"] = key
            market = str(raw.get("marketType") or "").strip().upper()
            if market in {"KOSPI", "KOSDAQ", "KONEX"}:
                current["market"] = market
            ipo_status = str(raw.get("ipoStatus") or "").strip()
            if ipo_status:
                current["ipo_status"] = ipo_status
            if gsr_class:
                current["gsr_class"] = gsr_class
                current["listing_track"] = _listing_track(company_name, gsr_class)
            field_paths = {}
            for raw_key, field in (
                ("poStartDate", "subscription_start"), ("poEndDate", "subscription_end"),
                ("lcalDate", "expected_listing_date"),
            ):
                value = _valid_date(raw.get(raw_key))
                if value:
                    current[field] = value
                    field_paths[field] = raw_key
            # listingList contains future subscription-complete IPOs too.
            # Keep lcalDate as expected; actual-listing evidence is not inferred.
            price = str(raw.get("fixPubPrice") or "").replace(",", "").strip()
            if re.fullmatch(r"[0-9]+", price) and int(price) > 0:
                current["final_offer_price"] = int(price)
                field_paths["final_offer_price"] = "fixPubPrice"
            managers = [name.strip() for name in str(raw.get("orgNm") or "").split(",") if name.strip()]
            if managers:
                current["lead_managers"] = managers
                field_paths["lead_managers"] = "orgNm"
            current["sources"] = {"npay": {
                "url": "https://stock.naver.com/market/stock/kr/ipo",
                "response_url": f"{NAVER_STOCK_BASE_URL}{NAVER_IPO_PROGRESS_PATH}",
                "schedule_source": "npay_stock_public_ipo",
                "container": key, "field_paths": field_paths,
            }}
            observations.append(current)
    return _merge_discovery_offerings(observations)


def _merge_discovery_offerings(observations: list[dict[str, Any]]) -> list[dict[str, Any]]:
    dates = ("subscription_start", "subscription_end", "expected_listing_date")

    def identity(row: dict[str, Any]) -> tuple[str, str, bool]:
        name = row["company_name"]
        # Keep explicit withdrawal evidence separate from other status rows.
        withdrawn = naver_ipo_offering_status(row.get("ipo_status")) == "withdrawn"
        return row["stock_code"], normalize_company_name(name) or name, withdrawn

    def compatible(left: dict[str, Any], right: dict[str, Any]) -> bool:
        return identity(left) == identity(right) and all(
            not left.get(field) or not right.get(field) or left[field] == right[field]
            for field in dates
        )

    def merge(rows: list[dict[str, Any]]) -> dict[str, Any]:
        # Fixed precedence makes both values and metadata independent of input order.
        rows = sorted(rows, key=lambda row: (
            row["progress_container"] == "listingList", row["progress_container"],
            json.dumps(row, ensure_ascii=False, sort_keys=True),
        ))
        result: dict[str, Any] = {}
        paths: dict[str, str] = {}
        field_containers: dict[str, str] = {}
        for row in rows:
            result.update(row)
            row_paths = row["sources"]["npay"]["field_paths"]
            paths.update(row_paths)
            field_containers.update({field: row["progress_container"] for field in row_paths})
        result["sources"] = {"npay": {
            **result["sources"]["npay"], "field_paths": paths,
            "field_containers": field_containers,
            "containers": sorted({row["progress_container"] for row in rows}),
        }}
        return result

    pending = set(range(len(observations)))
    result = []
    while pending:
        component = {min(pending)}
        frontier = set(component)
        while frontier:
            neighbours = {index for index in pending - component
                          if any(compatible(observations[index], observations[other]) for other in frontier)}
            component.update(neighbours)
            frontier = neighbours
        pending.difference_update(component)
        rows = [observations[index] for index in sorted(component)]
        if all(compatible(left, right) for left in rows for right in rows):
            result.append(merge(rows))
        else:
            # Missing dates must not bridge two conflicting offerings. Only exact
            # identities can be collapsed in an ambiguous component.
            exact: dict[tuple[Any, ...], list[dict[str, Any]]] = {}
            for row in rows:
                key = (*identity(row), *(row.get(field) for field in dates))
                exact.setdefault(key, []).append(row)
            result.extend(merge(group) for group in exact.values())
    return sorted(result, key=lambda row: json.dumps(row, ensure_ascii=False, sort_keys=True))


class NaverIpoDiscoveryClient:
    def __init__(self, base_url: str = NAVER_STOCK_BASE_URL, timeout_seconds: float = 15.0) -> None:
        parsed = urlparse(base_url)
        if parsed.scheme.lower() != "https":
            raise NaverIpoClientError("NAVER discovery client requires https")
        if (parsed.hostname or "").lower() not in NAVER_OFFICIAL_HOSTS:
            raise NaverIpoClientError("NAVER discovery host is not official")
        self.base_url = f"https://{parsed.netloc}".rstrip("/")
        self.timeout_seconds = timeout_seconds

    def fetch_ipo_discovery_items(self, *, page_size: int = 100) -> list[dict[str, Any]]:
        require_external_network("NAVER IPO")
        if page_size < 1 or page_size > 100:
            raise NaverIpoClientError(f"Invalid page_size: {page_size}")
        headers = {
            "User-Agent": "Mozilla/5.0 (compatible; Wealth-NAVER-IPO/1.0)",
            "Referer": "https://stock.naver.com/market/stock/kr/ipo/recent",
        }
        self.discovery_page_complete = False
        pages = []
        seen = set()
        try:
            with httpx.Client(timeout=self.timeout_seconds, follow_redirects=False) as client:
                for page in range(100):
                    response = client.get(
                        f"{self.base_url}{NAVER_IPO_PROGRESS_PATH}",
                        params={"startIdx": page, "pageSize": page_size},
                        headers=headers,
                    )
                    if response.status_code != 200:
                        raise NaverIpoClientError(f"NAVER discovery HTTP error {response.status_code}")
                    payload = response.json()
                    rows = parse_naver_ipo_discovery_json(payload)
                    count = sum(len(v) for k, v in payload.items() if k.endswith("List"))
                    codes = {row["stock_code"] for row in rows}
                    if count and (len(codes) != count or seen.intersection(codes)):
                        raise NaverIpoClientError("Incomplete or repeated NAVER IPO page")
                    if not count:
                        if not pages:
                            raise NaverIpoClientError("Empty NAVER IPO list")
                        self.discovery_page_complete = True
                        break
                    seen.update(codes)
                    pages.append(rows)
        except (httpx.HTTPError, ValueError) as exc:
            raise NaverIpoClientError("NAVER IPO discovery request failed") from exc
        if not self.discovery_page_complete:
            raise NaverIpoClientError("NAVER IPO pagination did not finish")
        self.snapshot_summary = save_discovery_snapshot(pages)
        return [row for rows in pages for row in rows]


def save_discovery_snapshot(pages):
    from app.services.ipo.store import get_ipo_data_dir, _STORE_LOCK
    from app.services.secure_files import atomic_write_private_json

    path = get_ipo_data_dir() / "cache" / "npay_stock_discovery.json"
    rows = {row["stock_code"]: row for page in pages for row in page}
    first = {row["stock_code"] for row in pages[0]}
    with _STORE_LOCK:
        previous = json.loads(path.read_text(encoding="utf-8"))["items"] if path.exists() else {}
        new = rows.keys() - previous.keys()
        changed = {code for code in rows.keys() & previous.keys() if rows[code] != previous[code]}
        summary = {
            "total": len(rows), "first_page": len(first), "new": len(new),
            "changed": len(changed), "new_first_page": len(new & first),
            "changed_first_page": len(changed & first),
        }
        atomic_write_private_json(path, {
            "observed_at": datetime.now().astimezone().isoformat(),
            "items": rows, "summary": summary,
        })
    return summary
