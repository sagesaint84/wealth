"""User-confirmed ledger document review and atomic import.

The OCR decoder remains read-only; these operations do not mutate account,
card, or interest balances.
"""
from __future__ import annotations
import json
import uuid
from copy import deepcopy
from datetime import datetime
from decimal import Decimal
from pathlib import Path
from app.services.financial_json import FinancialStorageError, financial_rmw, read_financial_json
from app.services.file_import_identity import FILE_IMPORT_FINGERPRINT_FIELD, build_file_import_fingerprint, canonical_number
from app.services.ledger_import_identity import _document_duplicate_flags, _document_digest
from app.services.ledger_document_validation import validate_document_rows
from app.services.ledger_balance import BALANCE_DELTA_VERSION


class DocumentImportConflict(ValueError):
    pass

def _document_user_path(username: str, filename: str = 'ledger.json') -> Path:
    from app.services import user_manager
    if (not isinstance(username, str) or not username or username in {'.', '..'}
            or username != username.strip() or any(char in username for char in '/\\\x00<>:"|?*')
            or username.endswith('.')):
        raise ValueError('사용자를 확인해 주세요.')
    root = Path(user_manager.USERS_DIR)
    parent = root / username
    path = parent / filename
    if root.is_symlink() or parent.is_symlink() or path.is_symlink():
        raise FinancialStorageError('DOCUMENT_STORAGE_UNAVAILABLE')
    return path

def _document_state(username: str) -> tuple[dict, list[str], str]:
    import hashlib
    from app.services.ledger import default_ledger_data, DEFAULT_CATEGORIES
    # No get_user_data_dir / ensure / lock here: review must not create paths.
    data = read_financial_json(_document_user_path(username), default=deepcopy(default_ledger_data()))
    if (not isinstance(data.get('transactions'), list)
            or not all(isinstance(row, dict) for row in data['transactions'])):
        raise FinancialStorageError('DOCUMENT_STORAGE_UNAVAILABLE')
    for transaction in data['transactions']:
        if 'amount' in transaction:
            value = transaction['amount']
            try:
                if isinstance(value, bool) or not isinstance(value, (str, int, float)) or value == '':
                    raise ValueError()
                canonical_number(value)
            except ValueError:
                raise FinancialStorageError('DOCUMENT_STORAGE_UNAVAILABLE') from None
    portfolio = read_financial_json(_document_user_path(username, 'portfolio.json'), default={'settings': {}})
    owners = portfolio.get('settings', {}).get('family_members', ['아빠', '엄마', '자녀'])
    if not isinstance(owners, list) or not all(isinstance(owner, str) and owner for owner in owners):
        raise FinancialStorageError('DOCUMENT_STORAGE_UNAVAILABLE')
    owners = list(dict.fromkeys([*owners, '모두']))
    categories = data.get('categories', DEFAULT_CATEGORIES)
    if (not isinstance(categories, dict) or any(not isinstance(categories.get(kind), list)
            or not categories[kind] or not all(isinstance(value, str) and value for value in categories[kind])
            for kind in ('income', 'expense', 'transfer'))):
        raise FinancialStorageError('DOCUMENT_STORAGE_UNAVAILABLE')
    revision = hashlib.sha256(json.dumps([data, owners], ensure_ascii=False, sort_keys=True,
        separators=(',', ':'), allow_nan=False).encode()).hexdigest()
    return data, owners, revision

def document_import_options(username: str) -> dict:
    from app.services.ledger import DEFAULT_CATEGORIES
    data, owners, revision = _document_state(username)
    return {'owners': owners, 'categories': data.get('categories', DEFAULT_CATEGORIES), 'revision': revision}

def _validate_document_rows(rows, data: dict, owners: list[str]) -> list[dict]:
    from app.services.ledger import DEFAULT_CATEGORIES
    return validate_document_rows(rows, data, owners, DEFAULT_CATEGORIES)

def review_document_transactions(rows, username: str) -> dict:
    data, owners, revision = _document_state(username)
    normalized = _validate_document_rows(rows, data, owners)
    duplicates = _document_duplicate_flags(normalized, data['transactions'])
    digest = _document_digest(normalized)
    token = build_file_import_fingerprint('ledger-document-review',
        {'username': username, 'revision': revision, 'digest': digest, 'duplicates': duplicates})
    return {'revision': revision, 'review_token': token, 'duplicates': duplicates, 'count': len(normalized),
            'total': canonical_number(sum((Decimal(row['amount']) for row in normalized), Decimal(0)))}

def commit_document_transactions(payload: dict, username: str) -> dict:
    _document_user_path(username)  # Validate before lock helpers can create a directory.
    return _commit_document_transactions(payload, username)

@financial_rmw('ledger.json', 'portfolio.json')
def _commit_document_transactions(payload: dict, username: str) -> dict:
    required = {'rows', 'revision', 'review_token', 'confirmed'}
    # Older cached clients may still send a request_id; it grants no retry or
    # write permission. A stale revision always requires another human review.
    if not isinstance(payload, dict) or not required <= set(payload) or set(payload) - required - {'request_id'}:
        raise ValueError('저장 요청을 확인해 주세요.')
    if payload['confirmed'] is not True:
        raise ValueError('최종 확인 후 저장해 주세요.')
    data, owners, revision = _document_state(username)
    rows = _validate_document_rows(payload['rows'], data, owners)
    review = review_document_transactions(rows, username)
    if payload['revision'] != revision or payload['review_token'] != review['review_token']:
        raise DocumentImportConflict('가계부 또는 검토 내용이 변경됐습니다. 중복 검토를 다시 해 주세요.')
    if any(flag and not row['duplicate_confirmed'] for flag, row in zip(review['duplicates'], rows)):
        raise DocumentImportConflict('중복 후보를 확인한 뒤 별도 거래인 행만 다시 검토해 주세요.')
    transactions = []
    for row in rows:
        tx = {'id': str(uuid.uuid4()), 'date': row['date'], 'amount': float(row['amount']),
            'type': row['type'], 'owner': row['owner'], 'category': row['category'],
            'merchant': row['merchant'], 'memo': row['memo'], 'transaction_time': row['transaction_time'],
            'pay_method': '', 'account_id': '', 'account_name': '', 'card_id': '', 'card_name': '',
            'is_card_payment': False, 'is_settled': True, 'is_recurring': False,
            'source': 'document_review', 'document_direction': row['direction'],
            'document_kind': row['source_kind'], 'created_at': datetime.now().isoformat(),
            'applied_delta': 0.0, 'balance_delta_version': BALANCE_DELTA_VERSION}
        tx[FILE_IMPORT_FINGERPRINT_FIELD] = build_file_import_fingerprint('ledger-document-row', row)
        transactions.append(tx)
    data['transactions'].extend(transactions)
    # Existing legacy metadata is left intact; new imports create no receipts.
    # A single atomic replacement stores all explicitly confirmed rows.
    from app.services.ledger import write_ledger
    write_ledger(data, username=username)
    return {'count': len(transactions), 'transaction_ids': [tx['id'] for tx in transactions]}
