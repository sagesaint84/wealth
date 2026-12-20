from __future__ import annotations

import json
import math
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any

from app.services.broker_realized_import import canonicalize_realized_date
from app.services.financial_json import (FinancialStorageError, financial_rmw,
    ensure_financial_json, read_financial_json, write_financial_json)
from app.services.income_record_summaries import (
    _finite_optional_float, is_real_estate_pnl_record, _parse_pnl_summary_date, summarize_pnl_records,
)
from app.services.historical_fx import get_historical_fx_rate, lookup_historical_fx_strict
from app.services.stock_master import resolve_stock_info
from app.services.file_import_excel_reader import read_import_rows
from app.services.record_input_values import (
    parse_number as _clean_num,
    optional_number as _optional_num,
    parse_record_date as _parse_date,
)
from app.services.file_import_identity import (
    FILE_IMPORT_FINGERPRINT_FIELD,
    build_file_import_fingerprint,
    canonical_number,
    canonical_text,
    retain_new_occurrences,
    strip_import_text as _clean_str,
)

ROOT_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT_DIR / "data"


class PnlRecordsStorageError(RuntimeError):
    """Existing realized-P/L storage could not be read safely."""


class PnlRecordLinkedToIpoError(RuntimeError):
    """Raised instead of silently breaking an IPO allocation relation."""


class PnlRecordsLinkedToIpoError(RuntimeError):
    """Raised instead of partially clearing realized P/L linked to IPOs."""


def _load_pnl_records_file(path: Path) -> list[dict[str, Any]]:
    """Read and structurally validate an existing P/L record file."""
    try:
        data = read_financial_json(path)
    except FinancialStorageError as exc:
        raise PnlRecordsStorageError("realized P/L storage is unreadable") from exc
    if data == []:
        return []
    if not isinstance(data, dict) or not isinstance(data.get("records"), list):
        raise PnlRecordsStorageError("realized P/L storage has an invalid structure")
    records = data["records"]
    if not all(isinstance(record, dict) for record in records):
        raise PnlRecordsStorageError("realized P/L storage has an invalid record structure")
    for record in records:
        raw_date = record.get("date")
        if isinstance(raw_date, str) and len(raw_date) == 8 and raw_date.isdigit():
            try:
                record["date"] = canonicalize_realized_date(raw_date)
            except ValueError:
                pass
    return records

def _get_user_dir(username: str | None = None) -> Path:
    from app.services.user_manager import get_user_data_dir
    return get_user_data_dir(username)

def _get_pnl_file(username: str | None = None) -> Path:
    return _get_user_dir(username) / "realized_pnl_records.json"


def _ensure_pnl_file(username: str | None = None) -> Path:
    f = _get_pnl_file(username)
    return ensure_financial_json(f, {
        "records": [], "updated_at": datetime.now().astimezone().isoformat(),
    })


def read_pnl_records(username: str | None = None) -> list[dict[str, Any]]:
    f = _ensure_pnl_file(username)
    return _load_pnl_records_file(f)


def read_pnl_records_readonly(username: str | None = None) -> list[dict[str, Any]]:
    """Read records without creating storage; suitable for zero-write previews."""
    f = _get_pnl_file(username)
    if not f.exists():
        return []
    return _load_pnl_records_file(f)


@financial_rmw('realized_pnl_records.json')
def write_pnl_records(records: list[dict[str, Any]], username: str | None = None) -> None:
    if not isinstance(records, list) or not all(isinstance(record, dict) for record in records):
        raise PnlRecordsStorageError("refusing to write invalid realized P/L records")
    f = _get_pnl_file(username)
    if f.exists():
        # Never overwrite existing malformed/unreadable financial storage.
        _load_pnl_records_file(f)
    else:
        f.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "records": records,
        "updated_at": datetime.now().astimezone().isoformat(),
    }
    try:
        write_financial_json(f, payload)
    except FinancialStorageError as exc:
        raise PnlRecordsStorageError("realized P/L storage is unreadable") from exc


@financial_rmw('realized_pnl_records.json')
def create_pnl_record(payload: dict[str, Any], username: str | None = None) -> dict[str, Any]:
    records = read_pnl_records(username)
    now_iso = datetime.now().astimezone().isoformat()
    
    currency = str(payload.get("currency", "KRW")).upper()
    pnl = float(payload.get("pnl", 0.0))
    raw_date = payload.get("date")
    broker_src = str(payload.get("source") or "").strip() in ("toss_wts", "kis", "nh", "kiwoom", "kb")
    if raw_date is None or str(raw_date).strip() == "":
        if broker_src:
            raise ValueError("Broker realized record requires date")
        date_val = datetime.now().strftime("%Y-%m-%d")
    else:
        try:
            date_val = canonicalize_realized_date(raw_date)
        except ValueError:
            if broker_src:
                raise
            date_val = _parse_date(raw_date)
    source = str(payload.get("source") or "").strip()
    source_meta = dict(payload.get("source_meta")) if isinstance(payload.get("source_meta"), dict) else {}

    raw_fx_pnl = payload.get("fx_pnl_krw")
    if raw_fx_pnl is not None:
        fx_pnl_krw = float(raw_fx_pnl)
    elif payload.get("source") in ("toss_wts", "kis", "nh", "kiwoom", "kb"):
        fx_pnl_krw = None
    else:
        fx_pnl_krw = 0.0
    
    raw_fx = payload.get("fx_rate")
    if payload.get("source") in ("toss_wts", "kis", "nh", "kiwoom", "kb") and raw_fx is None:
        fx_rate = None
    elif currency == "USD":
        if raw_fx is not None and float(raw_fx) > 0:
            fx_rate = float(raw_fx)
        else:
            fx_rate = get_historical_fx_rate(date_val)
    else:
        fx_rate = 1.0

    raw_pnl_krw = payload.get("pnl_krw")
    if raw_pnl_krw is None and payload.get("source") in ("toss_wts", "kis", "nh", "kiwoom", "kb"):
        pnl_krw = None
    elif raw_pnl_krw is not None:
        pnl_krw = float(raw_pnl_krw)
    else:
        pnl_krw = 0.0
        if (pnl != 0.0 or (fx_pnl_krw or 0.0) != 0.0):
            effective_fx = fx_rate if fx_rate is not None else 1.0
            effective_fx_pnl = fx_pnl_krw if fx_pnl_krw is not None else 0.0
            pnl_krw = round(pnl * effective_fx + effective_fx_pnl, 0) if currency == "USD" else round(pnl, 0)

    if (
        source == "kiwoom"
        and currency == "USD"
        and pnl_krw is None
        and source_meta.get("api_id") == "ust21530"
    ):
        strict_fx = lookup_historical_fx_strict(date_val)
        if strict_fx is not None:
            fx_rate, fx_date = strict_fx
            pnl_krw = round(pnl * fx_rate, 0)
            source_meta.update({
                "pnl_krw_semantics": "historical_fx_derived",
                "fx_date": fx_date,
                "fx_rate_source": "historical_fx_cache",
            })

    if source in ("nh", "kiwoom") and currency == "USD":
        if raw_pnl_krw is not None:
            source_meta.setdefault("pnl_krw_semantics", "provider")
        elif pnl_krw is None:
            source_meta.setdefault("pnl_krw_semantics", "unavailable")

    is_ipo = bool(payload.get("is_ipo", False))
    asset_type = str(payload.get("asset_type") or "").strip().lower()
    raw_code = str(payload.get("code", "")).strip()
    raw_name = str(payload.get("name", "")).strip()
    raw_broker = str(payload.get("broker", "")).strip()
    raw_memo = str(payload.get("memo", "")).strip()

    re_fields = [
        "purchase_price", "sell_price", "expenses", "address", "real_estate_name",
        "original_property_type", "exclusive_area", "acquisition_date",
        "is_joint_ownership", "ownerships", "re_id"
    ]
    is_explicit_re = (
        asset_type == "real_estate"
        or raw_code == "REAL_ESTATE"
        or raw_broker == "부동산"
        or raw_name.startswith("[부동산]")
        or bool(payload.get("real_estate_name"))
        or bool(payload.get("re_id"))
    )
    if is_explicit_re:
        asset_type = "real_estate"
        code = raw_code or "REAL_ESTATE"
        name = raw_name or "부동산 매매"
        currency = "KRW"
        fx_rate = 1.0
        pnl_krw = pnl
    else:
        asset_type = "ipo" if is_ipo else "stock"
        code, name, currency = resolve_stock_info(raw_code, raw_name, currency)

    record = {
        "id": str(uuid.uuid4()),
        "date": date_val,
        "code": code,
        "name": name,
        "asset_type": asset_type,
        "currency": currency,
        "pnl": pnl,
        "fx_rate": fx_rate,
        "fx_pnl_krw": fx_pnl_krw,
        "pnl_krw": pnl_krw,
        "is_ipo": is_ipo,
        "owner": str(payload.get("owner", "모두")).strip(),
        "broker": str(payload.get("broker", "")).strip(),
        "account_id": str(payload.get("account_id", "")).strip(),
        "account_name": str(payload.get("account_name", "")).strip(),
        "memo": str(payload.get("memo", "")).strip(),
        "created_at": now_iso,
        "updated_at": now_iso,
    }

    # 부동산 전용 상세 필드 보존
    re_fields = [
        "purchase_price", "sell_price", "expenses", "address", "real_estate_name",
        "original_property_type", "exclusive_area", "acquisition_date",
        "is_joint_ownership", "ownerships", "re_id"
    ]
    for field in re_fields:
        if field in payload:
            record[field] = payload[field]

    provenance_fields = [
        "source", "source_fingerprint", "source_account_scope", "source_account_key",
        "source_account_label", "source_scope_verified", "destination_account_id",
        "imported_by_user_action", "imported_at", "source_meta"
    ]
    for field in provenance_fields:
        if field == "source_meta" and source_meta:
            record[field] = source_meta
        elif field in payload:
            record[field] = payload[field]

    for field in (
        "quantity", "buy_unit_price", "buy_amount", "sell_unit_price", "sell_amount",
        "fee", "tax", "expenses_total", "profit_rate", "country", "exchange",
        "ipo_subscription_fee_krw", "provider_realized_pnl",
    ):
        if field in payload:
            record[field] = payload[field]

    records.append(record)
    write_pnl_records(records, username)
    return record


@financial_rmw('realized_pnl_records.json')
def update_pnl_record(record_id: str, payload: dict[str, Any], username: str | None = None) -> dict[str, Any] | None:
    records = read_pnl_records(username)
    target = None
    for r in records:
        if r.get("id") == record_id:
            target = r
            break
    if not target:
        return None

    currency = str(payload.get("currency", target.get("currency", "KRW"))).upper()
    pnl_value = _finite_optional_float(payload.get("pnl", target.get("pnl", 0.0)), "pnl")
    pnl = pnl_value if pnl_value is not None else 0.0
    fx_pnl_krw = _finite_optional_float(
        payload["fx_pnl_krw"] if "fx_pnl_krw" in payload else target.get("fx_pnl_krw"),
        "fx_pnl_krw",
    )
    fx_rate = (
        _finite_optional_float(payload["fx_rate"] if "fx_rate" in payload else target.get("fx_rate"), "fx_rate")
        if currency == "USD" else 1.0
    )
    pnl_krw = _finite_optional_float(
        payload["pnl_krw"] if "pnl_krw" in payload else target.get("pnl_krw"),
        "pnl_krw",
    )
    source = str(target.get("source") or payload.get("source") or "").strip()
    broker_source = source in ("toss_wts", "kis", "nh", "kiwoom", "kb")
    financial_input_changed = any(field in payload for field in ("pnl", "fx_rate", "fx_pnl_krw", "currency"))
    if not broker_source and "pnl_krw" not in payload and financial_input_changed:
        pnl_krw = None
    if pnl_krw is None and not broker_source:
        if currency == "USD" and fx_rate is not None:
            pnl_krw = round(pnl * fx_rate + (fx_pnl_krw or 0.0), 0)
        elif currency != "USD":
            pnl_krw = round(pnl, 0)

    raw_code = str(payload.get("code", target.get("code", ""))).strip()
    raw_name = str(payload.get("name", target.get("name", ""))).strip()
    raw_broker = str(payload.get("broker", target.get("broker", ""))).strip()
    asset_type = str(payload.get("asset_type", target.get("asset_type", ""))).strip().lower()

    is_explicit_re = (
        asset_type == "real_estate"
        or raw_code == "REAL_ESTATE"
        or raw_broker == "부동산"
        or raw_name.startswith("[부동산]")
        or bool(payload.get("real_estate_name"))
        or bool(payload.get("re_id"))
        or bool(target.get("real_estate_name"))
        or bool(target.get("re_id"))
    )
    if is_explicit_re:
        asset_type = "real_estate"
        code = raw_code or "REAL_ESTATE"
        name = raw_name or "부동산 매매"
        currency = "KRW"
        fx_rate = 1.0
        pnl_krw = pnl
    else:
        is_ipo = bool(payload.get("is_ipo", target.get("is_ipo", False)))
        asset_type = "ipo" if is_ipo else "stock"
        code, name, currency = resolve_stock_info(raw_code, raw_name, currency)

    target["asset_type"] = asset_type

    if "date" in payload:
        raw_update_date = payload["date"]
        try:
            target["date"] = canonicalize_realized_date(raw_update_date)
        except ValueError:
            if broker_source:
                raise
            target["date"] = _parse_date(raw_update_date)
    else:
        raw_target_date = target.get("date")
        if isinstance(raw_target_date, str) and len(raw_target_date) == 8 and raw_target_date.isdigit():
            try:
                target["date"] = canonicalize_realized_date(raw_target_date)
            except ValueError:
                pass
    target["code"] = code
    target["name"] = name
    target["currency"] = currency
    target["pnl"] = pnl
    target["fx_rate"] = fx_rate
    target["fx_pnl_krw"] = fx_pnl_krw
    target["pnl_krw"] = pnl_krw
    if "is_ipo" in payload:
        target["is_ipo"] = bool(payload.get("is_ipo"))
    target["owner"] = str(payload.get("owner", target.get("owner", "모두"))).strip()
    target["broker"] = str(payload.get("broker", target.get("broker", ""))).strip()
    target["account_name"] = str(payload.get("account_name", target.get("account_name", ""))).strip()
    target["memo"] = str(payload.get("memo", target.get("memo", ""))).strip()
    target["updated_at"] = datetime.now().astimezone().isoformat()

    # 부동산 전용 상세 필드 갱신
    re_fields = [
        "purchase_price", "sell_price", "expenses", "address", "real_estate_name",
        "original_property_type", "exclusive_area", "acquisition_date",
        "is_joint_ownership", "ownerships", "re_id"
    ]
    for field in re_fields:
        if field in payload:
            target[field] = payload[field]

    provenance_fields = [
        "source", "source_fingerprint", "source_account_scope", "source_scope_verified", "destination_account_id",
        "imported_by_user_action", "imported_at", "source_meta"
    ]
    for field in provenance_fields:
        if field in payload:
            target[field] = payload[field]

    write_pnl_records(records, username)
    return target


@financial_rmw('portfolio.json', 'realized_pnl_records.json')
def delete_pnl_record(record_id: str, username: str | None = None) -> bool:
    # The IPO application and the ledger must be inspected under the same
    # portfolio lock used by link/unlink.  Never cascade-remove a relation.
    from app.services import portfolio
    from app.services.ipo.link_integrity import linked_pnl_reference_counts_from_file
    with portfolio.financial_lock(portfolio._get_portfolio_file(username)):
        records = read_pnl_records(username)
        if not any(str(r.get("id") or "") == str(record_id) for r in records):
            return False
        references = linked_pnl_reference_counts_from_file(portfolio._get_portfolio_file(username))
        if references.get(str(record_id), 0):
            raise PnlRecordLinkedToIpoError("PNL_RECORD_LINKED_TO_IPO")
        write_pnl_records([r for r in records if r.get("id") != record_id], username)
        return True


@financial_rmw('portfolio.json', 'realized_pnl_records.json')
def clear_pnl_records(username: str | None = None) -> None:
    """주식/공모주 실현손익만 초기화하고, 부동산 매도 기록은 안전하게 보존합니다."""
    from app.services import portfolio
    from app.services.ipo.link_integrity import linked_pnl_reference_counts_from_file
    with portfolio.financial_lock(portfolio._get_portfolio_file(username)):
        records = read_pnl_records(username)
        removable_ids = {str(r.get("id") or "") for r in records if not is_real_estate_pnl_record(r)}
        references = linked_pnl_reference_counts_from_file(portfolio._get_portfolio_file(username))
        if removable_ids.intersection(references):
            raise PnlRecordsLinkedToIpoError("PNL_RECORDS_LINKED_TO_IPO")
        preserved = [r for r in records if is_real_estate_pnl_record(r)]
        write_pnl_records(preserved, username)


def get_pnl_summary(owner: str = "모두", year: int | str | None = None, trade_type: str = "all", username: str | None = None) -> dict[str, Any]:
    return summarize_pnl_records(read_pnl_records(username), owner, year, trade_type, datetime.now().year)


def _pnl_file_import_fingerprint(record: dict[str, Any]) -> str | None:
    stored = record.get(FILE_IMPORT_FINGERPRINT_FIELD)
    if isinstance(stored, str) and stored.startswith("file-import:pnl:v1:"):
        return stored
    # Broker API rows have their own signed provider identity and are deliberately
    # outside file-import reconciliation.
    if record.get("source"):
        return None
    return build_file_import_fingerprint("pnl", {
        "owner": canonical_text(record.get("owner")),
        "broker": canonical_text(record.get("broker")),
        "account_name": canonical_text(record.get("account_name")),
        "date": canonical_text(record.get("date")),
        "code": canonical_text(record.get("code")),
        "name": canonical_text(record.get("name")),
        "currency": canonical_text(record.get("currency")).upper(),
        "pnl": canonical_number(record.get("pnl")),
        "fx_pnl_krw": canonical_number(record.get("fx_pnl_krw")),
        "quantity": canonical_number(record.get("quantity")),
        "buy_amount": canonical_number(record.get("buy_amount")),
        "sell_amount": canonical_number(record.get("sell_amount")),
        "fee": canonical_number(record.get("fee")),
        "tax": canonical_number(record.get("tax")),
        "is_ipo": bool(record.get("is_ipo", False)),
        "memo": canonical_text(record.get("memo")),
        "source_reference": canonical_text(record.get("source_reference")),
    })


@financial_rmw('realized_pnl_records.json')
def import_pnl_file_data(content: bytes, filename: str, fx_rate: float = 1385.0, username: str | None = None) -> list[dict[str, Any]]:
    rows = read_import_rows(content, filename)
    if rows is None:
        return []

    from app.services.stock_master import resolve_stock_info

    existing_records = read_pnl_records(username)
    now_iso = datetime.now().astimezone().isoformat()
    imported_records = []

    for r in rows:
        owner = _clean_str(r.get("소유자") or r.get("owner") or "모두")
        broker = _clean_str(r.get("증권사") or r.get("broker") or "")
        account_name = _clean_str(r.get("계좌명") or r.get("account_name") or "")
        
        raw_date = r.get("매도일 (Date)") or r.get("매도일") or r.get("date") or r.get("일자")
        date_str = _parse_date(raw_date)
        
        raw_code = _clean_str(r.get("종목코드") or r.get("code") or r.get("심볼") or "")
        raw_name = _clean_str(r.get("종목명") or r.get("name") or r.get("종목") or "")
        raw_curr = _clean_str(r.get("통화") or r.get("currency") or "").upper()

        if not raw_code and not raw_name:
            continue

        code, name, raw_curr = resolve_stock_info(raw_code, raw_name, raw_curr)

        raw_pnl = r.get("실현손익") or r.get("실현 손익") or r.get("손익") or r.get("pnl") or r.get("수익금")
        pnl = _clean_num(raw_pnl)

        quantity = _optional_num(r, ("수량", "매도수량", "quantity"))
        buy_amount = _optional_num(r, ("매수금액", "취득금액", "purchase_amount", "buy_amount"))
        sell_amount = _optional_num(r, ("매도금액", "sale_amount", "sell_amount"))
        fee = _optional_num(r, ("수수료", "fee", "commission"))
        tax = _optional_num(r, ("세금", "세액", "tax"))

        raw_fx_pnl = r.get("환차손익") or r.get("환차손") or r.get("환차익") or r.get("fx_pnl") or r.get("fx_pnl_krw")
        fx_pnl_krw = _clean_num(raw_fx_pnl)

        raw_ipo = _clean_str(r.get("공모주 여부") or r.get("공모주여부") or r.get("공모주") or r.get("is_ipo") or r.get("ipo") or "").upper()
        is_ipo = raw_ipo in ("Y", "O", "YES", "TRUE", "1", "공모주", "공모")

        memo = _clean_str(r.get("메모") or r.get("memo") or "")
        source_reference = _clean_str(
            r.get("거래ID") or r.get("거래번호") or r.get("참조번호")
            or r.get("transaction_id") or r.get("reference_id") or ""
        )
        if broker or account_name:
            extra = f"[{broker} {account_name}]".strip()
            if extra not in memo:
                memo = f"{extra} {memo}".strip()

        fx = get_historical_fx_rate(date_str, fallback=fx_rate) if raw_curr == "USD" else 1.0
        pnl_krw = round(pnl * fx + fx_pnl_krw, 0) if raw_curr == "USD" else round(pnl, 0)

        record = {
            "id": str(uuid.uuid4()),
            "date": date_str,
            "code": code,
            "name": name,
            "currency": raw_curr,
            "pnl": pnl,
            "fx_rate": fx,
            "fx_pnl_krw": fx_pnl_krw,
            "pnl_krw": pnl_krw,
            "is_ipo": is_ipo,
            "owner": owner,
            "broker": broker,
            "account_name": account_name,
            "memo": memo,
            "created_at": now_iso,
            "updated_at": now_iso,
        }
        for field, value in (
            ("quantity", quantity),
            ("buy_amount", buy_amount),
            ("sell_amount", sell_amount),
            ("fee", fee),
            ("tax", tax),
        ):
            if value is not None:
                record[field] = value
        if source_reference:
            record["source_reference"] = source_reference
        imported_records.append(record)

    imported_records, _ = retain_new_occurrences(
        imported_records,
        existing_records,
        _pnl_file_import_fingerprint,
    )

    if imported_records:
        existing_records.extend(imported_records)
        write_pnl_records(existing_records, username)

    return imported_records


@financial_rmw('realized_pnl_records.json')
def recalculate_pnl_historical_fx(username: str | None = None) -> int:
    """Safely derive eligible USD records from cached historical FX observations."""
    records = read_pnl_records(username)
    updated_count = 0
    for r in records:
        source = str(r.get("source") or "").strip()
        if source == "toss_wts" or str(r.get("currency", "KRW")).upper() != "USD":
            continue
        source_meta = dict(r.get("source_meta")) if isinstance(r.get("source_meta"), dict) else {}
        semantics = str(source_meta.get("pnl_krw_semantics") or "")
        if source in ("toss_wts", "kis", "nh", "kiwoom", "kb"):
            # NH's current date is a query/order context, not a verified sale
            # event date. Other broker sources may carry authoritative KRW.
            if source != "kiwoom" or source_meta.get("api_id") != "ust21530":
                continue
            if r.get("pnl_krw") not in (None, "") and semantics != "historical_fx_derived":
                continue
        elif source not in ("", "manual", "spreadsheet"):
            # Unknown non-file sources are not safe candidates for Wealth FX
            # reconstruction because their KRW semantics are not established.
            continue

        strict_fx = lookup_historical_fx_strict(str(r.get("date") or ""))
        if strict_fx is None:
            continue
        try:
            pnl = _finite_optional_float(r.get("pnl"), "pnl")
            fx_pnl = _finite_optional_float(r.get("fx_pnl_krw"), "fx_pnl_krw")
        except ValueError:
            continue
        if pnl is None:
            continue
        new_fx, fx_date = strict_fx
        r["fx_rate"] = new_fx
        r["pnl_krw"] = round(pnl * new_fx + (0.0 if source == "kiwoom" else (fx_pnl or 0.0)), 0)
        source_meta.update({
            "pnl_krw_semantics": "historical_fx_derived",
            "fx_date": fx_date,
            "fx_rate_source": "historical_fx_cache",
        })
        r["source_meta"] = source_meta
        r["updated_at"] = datetime.now().astimezone().isoformat()
        updated_count += 1
    if updated_count > 0:
        write_pnl_records(records, username)
    return updated_count
