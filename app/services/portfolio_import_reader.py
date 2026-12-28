"""Legacy holdings-upload column and workbook reader."""

import csv
import io
from pathlib import Path
from typing import Any

from openpyxl import load_workbook
from app.services.stock_sectors import clean_text


FIELD_ALIASES = {
    "broker": ("증권사", "broker", "brokerage"),
    "account": ("계좌명", "계좌번호", "계좌", "account", "account_name"),
    "owner": ("소유자", "소유자명", "가족", "owner", "member"),
    "code": ("종목코드", "종목번호", "단축코드", "code", "symbol", "ticker"),
    "name": ("종목명", "종목", "name", "security_name"),
    "quantity": ("보유수량", "수량", "잔고수량", "quantity", "shares"),
    "avg_price": ("평균매입가", "매입단가", "매입평균가", "buy_price", "avg_price"),
    "current_price": ("현재가", "평가단가", "price", "current_price", "last_price"),
    "currency": ("통화", "currency", "화폐"),
    "market": ("거래소", "시장", "market", "exchange"),
}

def find_column(row: dict[str, Any], field: str) -> Any:
    normalized = {clean_text(key).lower(): value for key, value in row.items() if key is not None}
    for alias in FIELD_ALIASES[field]:
        if alias.lower() in normalized:
            return normalized[alias.lower()]
    return None


def rows_from_upload(filename: str, contents: bytes) -> list[dict[str, Any]]:
    suffix = Path(filename or "").suffix.lower()
    if suffix in {".xlsx", ".xlsm"}:
        workbook = load_workbook(io.BytesIO(contents), read_only=True, data_only=True)
        sheet = workbook.active
        values = list(sheet.iter_rows(values_only=True))
        if not values:
            return []
        headers = [clean_text(value) for value in values[0]]
        return [dict(zip(headers, row)) for row in values[1:] if any(value is not None for value in row)]
    for encoding in ("utf-8-sig", "cp949", "euc-kr"):
        try:
            return list(csv.DictReader(io.StringIO(contents.decode(encoding))))
        except UnicodeDecodeError:
            continue
    raise ValueError("CSV 인코딩을 읽을 수 없습니다. UTF-8 또는 CP949 파일을 사용하세요.")
