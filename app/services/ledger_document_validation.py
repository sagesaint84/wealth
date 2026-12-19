"""Validate and normalize reviewed ledger document rows without writing data."""
from __future__ import annotations

from datetime import date
from decimal import Decimal
from app.services.file_import_identity import canonical_number

def validate_document_rows(rows, data: dict, owners: list[str], default_categories: dict) -> list[dict]:
    import re
    from decimal import InvalidOperation
    if not isinstance(rows, list) or not 1 <= len(rows) <= 200:
        raise ValueError('선택한 거래는 1~200개여야 합니다.')
    allowed = {'date', 'amount', 'type', 'owner', 'category', 'merchant', 'transaction_time',
               'memo', 'direction', 'source_kind', 'special_confirmed', 'duplicate_confirmed'}
    result = []
    for row in rows:
        if not isinstance(row, dict) or set(row) - allowed:
            raise ValueError('허용되지 않은 거래 항목입니다.')
        day = row.get('date')
        if not isinstance(day, str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', day):
            raise ValueError('연도를 포함한 거래일을 입력해 주세요.')
        try:
            date.fromisoformat(day)
            raw = row.get('amount')
            if isinstance(raw, bool) or not isinstance(raw, (str, int, float)):
                raise ValueError()
            amount = Decimal(str(raw))
            if (not amount.is_finite() or amount <= 0 or amount > Decimal('9007199254740991')
                    or Decimal(str(float(amount))) != amount):
                raise ValueError()
        except (ValueError, InvalidOperation, OverflowError):
            raise ValueError('금액은 유한한 양수로 입력해 주세요.') from None
        kind, owner, category = row.get('type'), row.get('owner'), row.get('category')
        if (not isinstance(kind, str) or kind not in {'income', 'expense', 'transfer'}
                or not isinstance(owner, str) or not owner
                or owner not in owners):
            raise ValueError('거래 종류와 소유자를 직접 선택해 주세요.')
        if (not isinstance(category, str) or not category
                or category not in data.get('categories', default_categories)[kind]):
            raise ValueError('거래 종류에 맞는 분류를 선택해 주세요.')
        direction = row.get('direction')
        if not isinstance(direction, str) or direction not in {'inflow', 'outflow'} or (kind == 'income' and direction != 'inflow') or (kind == 'expense' and direction != 'outflow'):
            raise ValueError('입출금과 거래 종류를 확인해 주세요.')
        source_kind = row.get('source_kind', 'unknown')
        if not isinstance(source_kind, str) or source_kind not in {'unknown', 'normal', 'bank_transfer', 'card_approval_candidate', 'card_cancellation', 'refund', 'card_bill'}:
            raise ValueError('거래 성격을 확인해 주세요.')
        if source_kind == 'bank_transfer' and kind != 'transfer':
            raise ValueError('이체는 이체 종류로 확인해 주세요.')
        for flag in ('special_confirmed', 'duplicate_confirmed'):
            if flag in row and type(row[flag]) is not bool:
                raise ValueError('확인 여부를 확인해 주세요.')
        if source_kind in {'card_cancellation', 'refund'} and row.get('special_confirmed') is not True:
            raise ValueError('취소·환불의 반영 방법을 먼저 확인해 주세요.')
        normalized = {'date': day, 'amount': canonical_number(amount), 'type': kind, 'owner': owner,
            'category': category, 'direction': direction, 'source_kind': source_kind,
            'special_confirmed': row.get('special_confirmed', False),
            'duplicate_confirmed': row.get('duplicate_confirmed', False)}
        for field, limit in (('merchant', 200), ('transaction_time', 5), ('memo', 1000)):
            value = row.get(field, '')
            if not isinstance(value, str) or len(value) > limit or any(ord(c) < 32 for c in value):
                raise ValueError('선택 입력 항목을 확인해 주세요.')
            normalized[field] = value.strip()
        clock = normalized['transaction_time']
        if clock and not re.fullmatch(r'(?:[01]\d|2[0-3]):[0-5]\d', clock):
            raise ValueError('시간은 HH:MM으로 입력해 주세요.')
        result.append(normalized)
    return result
