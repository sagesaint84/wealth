"""Classification and candidate construction for journal order imports."""
from collections import Counter
from decimal import Decimal
import re
from app.services import stock_master, trade_journal_store as store
from app.services.portfolio import resolve_stock_sector, stock_sector_index, stock_sector_key
from app.services.trade_journal_tickets import digest


RAW = store.TRADE - {"plan_id"}

EXECUTION_RAW = RAW - {"name", "sector"}

IMMUTABLE = (*store.PRIVATE, "owner", "account_id", "market", "code", "currency", "side", "order_day", "order_time")

def matching_holding(data, account_id, row):
    matches = [h for h in data.get("holdings", []) if h.get("account_id") == account_id
               and stock_sector_key(h) == stock_sector_key(row)]
    return matches[0] if len(matches) == 1 else {}

def display_sector(data, row, index=None):
    """Resolve current classification without modifying historical financial records."""
    if index is None:
        index = stock_sector_index(data.get("holdings", []))
    return resolve_stock_sector(index, row)

def metadata(data, account_id, row):
    code = row["code"]
    domestic = row["market"] == "kr"
    holding = matching_holding(data, account_id, row)
    name = holding.get("name") or ""
    if not name or name == code:
        # A ticker is a valid holding label. Keep it when no master name exists.
        if domestic:
            names = [n for n, c in stock_master.KR_STOCK_ALIAS_MAP.items() if c == code]
            name = max(names, key=len, default="")
        else:
            name = stock_master.US_STOCK_CODE_MAP.get(code, "") or name or code
    sector = display_sector(data, {**row, "name": name})
    return name[:120], sector[:120]

def classify(old, new, reasons=None):
    def review(reason):
        if reasons is not None:
            reasons.append(reason)
        return "review"
    if not new["owner"]:
        return review("OWNER_UNASSIGNED")
    if not new["side"] or "확인 필요" in new["status_label"]:
        return review("ORDER_STATUS_UNVERIFIED")
    if not old:
        return "new"
    if any(old[k] != new[k] for k in IMMUTABLE):
        return review("STORED_IDENTITY_CHANGED")
    if old["settlement_day"] is not None and new["settlement_day"] not in (None, old["settlement_day"]):
        return review("SETTLEMENT_CHANGED")
    # Metadata alone must not turn an imported order into another fill.
    if all(old[k] == new[k] for k in EXECUTION_RAW - {"settlement_day"}):
        return "saved"
    before, after = Decimal(old["quantity"]), Decimal(new["quantity"])
    terminal = new["status_label"] in ("전량 체결", "일부 체결 후 취소")
    if (old["status_label"] == "일부 체결" and (after > before or (after == before and terminal))
            and (not old["filled_at"] or (new["filled_at"] and new["filled_at"] >= old["filled_at"]))
            and new["status_label"] in ("일부 체결", "전량 체결", "일부 체결 후 취소")
            and all(new[k] is not None or old[k] is None for k in EXECUTION_RAW)
            and (old["amount"] is None or Decimal(new["amount"]) >= Decimal(old["amount"]))):
        return "update"
    return review("STORED_EXECUTION_CHANGED")

def candidates(result, sources, context, doc, *, wanted=None, review_reasons=None):
    _, accounts, data = context
    excluded = {r["source"]: r for r in doc.get("excluded_orders", [])}
    excluded_sequences = {r["sequence_key"]: r for r in excluded.values()}
    excluded_receipts = {(r["account_id"], r["receipt_key"], r["code"], r["side"]) for r in excluded.values()}
    saved = {r["source"]: r for r in doc["trades"]}
    sequences = {r["sequence_key"]: r for r in doc["trades"]}
    receipts = {(r["account_id"], r["receipt_key"], r["code"], r["side"]) for r in doc["trades"]}
    current_receipts = Counter((sources[r["selection_key"]][0], digest(sources[r["selection_key"]][4]),
                                r["code"], r["side"]) for r in result["rows"])
    local = {a.get("id"): a for a in data.get("accounts", [])}
    for row in result["rows"]:
        if wanted is not None and row["selection_key"] not in wanted:
            continue
        account_id, number, seq, order, received = sources[row["selection_key"]]
        account = accounts.get(account_id, {})
        # Stable scope independent of display aliases, rotating secrets and local UUIDs.
        source = digest("toss-v1", number, order)
        # Either half of a re-linked account changing requires review.
        sequence_key = digest("toss-seq-v1", seq, order)
        name, sector = metadata(data, account_id, row)
        new = {k: row[k] for k in RAW - store.PRIVATE}
        new.update(account_binding=store.binding(local.get(account_id, {})), source=source,
                   sequence_key=sequence_key, receipt_key=digest(received),
                   owner=account.get("owner"), account_id=account_id,
                   name=name, sector=sector, **{k: row[k] for k in ("market", "currency", "code")})
        old = saved.get(source)
        if old and store.allowed(old, context) and all(old[k] == new[k] for k in IMMUTABLE):
            new["name"] = new["name"] or old["name"]
            new["sector"] = new["sector"] or old["sector"]
            if new["settlement_day"] is None:
                new["settlement_day"] = old["settlement_day"]
        reasons = []
        status = classify(old, new, reasons)
        if sequences.get(sequence_key) is not old:
            status = "review"
            reasons.append("ORDER_ID_COLLISION")
        if (not order.strip() or len(order) > 512 or order in (".", "..")
                or not number.isascii() or not number.isdigit() or len(number) <= 4):
            status = "review"
            reasons.append("ORDER_ID_UNVERIFIED")
        if new["status_label"] not in ("전량 체결", "일부 체결", "일부 체결 후 취소", "일부 체결 후 거부"):
            status = "review"
            if "ORDER_STATUS_UNVERIFIED" not in reasons:
                reasons.append("ORDER_STATUS_UNVERIFIED")
        if not store.allowed(new, context) or (old and not store.allowed(old, context)):
            status = "review"
            reasons.append("ACCOUNT_SCOPE_CHANGED")
        # A corrected order can have a different ID. Never silently merge or
        # insert it on an ambiguous receipt, even when the quantities match.
        receipt = (account_id, new["receipt_key"], new["code"], new["side"])
        if current_receipts[receipt] != 1 or (not old and receipt in receipts):
            status = "review"
            reasons.append("RECEIPT_COLLISION")
        if status != "review":
            try:
                validate_source(new)
            except store.JournalError:
                status = "review"
                reasons.append("INVALID_EXECUTION_FIELDS")
        # An additional fill changes amounts, never the order identity. A single
        # matching hash or receipt alone can only trigger review, not exclusion.
        blocked = excluded.get(source)
        if blocked or sequence_key in excluded_sequences:
            exact = (blocked and excluded_sequences.get(sequence_key) is blocked
                     and store.allowed(blocked, context)
                     and all(blocked[k] == new[k] for k in IMMUTABLE))
            status = "excluded" if exact and status == "new" else "review"
            if status == "review":
                reasons.append("EXCLUSION_CONFLICT")
        elif not old and receipt in excluded_receipts:
            status = "review"
            reasons.append("EXCLUSION_CONFLICT")
        if review_reasons is not None and status == "review":
            review_reasons[row["selection_key"]] = reasons
        yield row, new, old, status

def validate_source(row):
    store.check(re.fullmatch(r"[0-9A-Z]{6}" if row["market"] == "kr" else r"[A-Z][A-Z0-9.-]{0,19}", row["code"]))
    for key in ("quantity", "amount", "average_price", "commission", "tax"):
        store.number(row[key])
    store.check(row["amount"] is not None and Decimal(row["amount"]) > 0)
