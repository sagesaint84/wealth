"""Pure verification of journal batches before a financial write."""

def _identity_hold(selected, details):
    return any(not ok and status != "excluded" for (_, _, status), ok in zip(selected, details))


def verified_batch(selected, details):
    if not selected or len(selected) != len(details):
        return False
    # Exclusions never reach a write, and never count as verified detail.
    if _identity_hold(selected, details):
        return False
    if not any(status in ("new", "update") for _, _, status in selected):
        return False
    if any(status not in ("new", "update", "saved", "excluded") for _, _, status in selected):
        return False
    if len({(r["account_id"], r["receipt_key"], r["code"], r["side"]) for r, _, _ in selected}) != len(selected):
        return False
    return all(len({row[field] for row, _, _ in selected}) == len(selected)
               for field in ("source", "sequence_key"))
