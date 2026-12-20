"""Ledger import identity and review warnings. No persistence or network access."""
from __future__ import annotations
from typing import Any
from app.services.file_import_identity import (
    FILE_IMPORT_FINGERPRINT_FIELD, build_file_import_fingerprint, canonical_number, canonical_text,
)

def _ledger_file_import_fingerprint(record: dict[str, Any]) -> str | None:
    stored = record.get(FILE_IMPORT_FINGERPRINT_FIELD)
    if isinstance(stored, str) and stored.startswith("file-import:ledger:v1:"):
        return stored
    # Only legacy rows matching the old file-import shape participate. Manual,
    # card, recurring, and account-linked transactions remain separate sources.
    if (
        record.get("source")
        or "is_settled" in record
        or record.get("card_id")
        or record.get("is_recurring")
        or record.get("account_id")
    ):
        return None
    return build_file_import_fingerprint("ledger", {
        "date": canonical_text(record.get("date")),
        "type": canonical_text(record.get("type")),
        "amount": canonical_number(record.get("amount")),
        "category": canonical_text(record.get("category")),
        "owner": canonical_text(record.get("owner")),
        "pay_method": canonical_text(record.get("pay_method")),
        "merchant": canonical_text(record.get("merchant")),
        "memo": canonical_text(record.get("memo")),
        "transaction_time": canonical_text(record.get("transaction_time")),
        "balance_after": canonical_number(record.get("balance_after")),
        "source_institution": canonical_text(record.get("source_institution")),
        "counterparty": canonical_text(record.get("counterparty")),
        "source_reference": canonical_text(record.get("source_reference")),
    })


def _document_duplicate_flags(rows: list[dict], existing: list[dict]) -> list[bool]:
    # Optional OCR labels/time may have been corrected, so they cannot disprove
    # a matching economic core. Warn, never delete legitimate identical purchases.
    def core(row):
        try:
            return tuple(canonical_text(row.get(key)) for key in ('date', 'type', 'owner')) + (canonical_number(row.get('amount')),)
        except ValueError:
            return None
    if not rows:
        return []
    seen = {core(row) for row in existing}
    flags = []
    for row in rows:
        key = core(row)
        flags.append(key in seen)
        seen.add(key)
    return flags


def _document_digest(rows: list[dict]) -> str:
    return build_file_import_fingerprint('ledger-document-request', {'rows': rows})
