"""Unpaid card totals from a ledger snapshot."""
from typing import Any


def summarize_cards(data: dict[str, Any], owner: str = "모두") -> list[dict[str, Any]]:
    cards = data.get("cards", [])
    if owner and owner != "모두":
        cards = [c for c in cards if c.get("owner") == owner or c.get("owner") == "모두"]

    txs = data.get("transactions", [])
    result = []
    for c in cards:
        cid = c.get("id")
        unpaid_txs = [
            t for t in txs
            if t.get("card_id") == cid and t.get("type") == "expense" and not t.get("is_settled", False)
        ]
        unpaid_amount = sum(float(t.get("amount") or 0.0) for t in unpaid_txs)
        c_copy = dict(c)
        c_copy["unpaid_amount"] = unpaid_amount
        c_copy["unpaid_count"] = len(unpaid_txs)
        result.append(c_copy)
    return result
