"""Short-lived order selection and optimistic, all-or-nothing journal import."""
from collections import Counter
from datetime import date
from decimal import Decimal
import hashlib
import hmac
import json
import logging
import re
from urllib.parse import quote
from uuid import uuid4

from itsdangerous import BadData

from app.services import stock_master, trade_journal_store as store
from app.services.financial_json import FinancialStorageError
from app.services.portfolio import get_default_sector, normalize_broker_account_no
from app.services.toss_order_history import (
    OrderReadError, brokerage_accounts, detail_differences, order_selection_key, read_orders, valid_execution_fields,
    _mapped_accounts, _project, _read,
)

# Only issue a commit ticket for an explicit set of individually verified
# account/order pairs. Neither a display key nor list completeness proves identity.
RAW = store.TRADE - {"plan_id"}
IMMUTABLE = (*store.PRIVATE, "owner", "account_id", "market", "code", "currency", "side", "order_day", "order_time")


def digest(*parts):
    return hashlib.sha256(json.dumps(parts, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def actor(runtime, request):
    return digest(request.state.user_id, runtime.get_current_username(request),
                  request.cookies.get(runtime.COOKIE_NAME, ""))


def sign(runtime, request, kind, data):
    return runtime._serializer.dumps([actor(runtime, request), data], salt="journal-v1-" + kind)


def verify(runtime, request, kind, ticket):
    store.text(ticket, 16000)
    try:
        who, data = runtime._serializer.loads(ticket, salt="journal-v1-" + kind, max_age=runtime.SESSION_MAX_AGE if kind == "edit" else 300)
    except BadData:
        raise store.JournalError("TICKET_EXPIRED", 409) from None
    store.check(who == actor(runtime, request), "DENIED", 403)
    return data


def metadata(data, account_id, row):
    code, currency = row["code"], row["currency"]
    domestic = row["market"] == "kr"
    markets = {"KRX", "KR"} if domestic else {"TOSS_US", "NAS", "NYS", "AMX", "US"}
    matches = [h for h in data.get("holdings", []) if h.get("account_id") == account_id
               and h.get("market") in markets and h.get("code") == code and h.get("currency") == currency]
    holding = matches[0] if len(matches) == 1 else {}
    name = holding.get("name") or ""
    if not name or name == code:
        # Do not search private dashboard aliases or fuzzy names across users.
        if domestic:
            names = [n for n, c in stock_master.KR_STOCK_ALIAS_MAP.items() if c == code]
            name = max(names, key=len, default="")
        else:
            name = stock_master.US_STOCK_CODE_MAP.get(code, "")
    sector = holding.get("sector")
    if not sector or sector == "기타":
        inferred = get_default_sector(code, name)
        sector = inferred + " (분류)" if inferred != "기타" else ""
    else:
        sector += " (보유종목)"
    return name[:120], sector[:120]


def classify(old, new):
    if not new["owner"] or not new["side"] or "확인 필요" in new["status_label"]:
        return "review"
    if not old:
        return "new"
    if any(old[k] != new[k] for k in IMMUTABLE):
        return "review"
    if old["settlement_day"] is not None and new["settlement_day"] not in (None, old["settlement_day"]):
        return "review"
    # Metadata alone must not turn an imported order into another fill.
    if all(old[k] == new[k] for k in RAW - {"settlement_day"}):
        return "saved"
    before, after = Decimal(old["quantity"]), Decimal(new["quantity"])
    terminal = new["status_label"] in ("전량 체결", "일부 체결 후 취소")
    if (old["status_label"] == "일부 체결" and (after > before or (after == before and terminal))
            and (not old["filled_at"] or (new["filled_at"] and new["filled_at"] >= old["filled_at"]))
            and new["status_label"] in ("일부 체결", "전량 체결", "일부 체결 후 취소")
            and all(new[k] is not None or old[k] is None for k in RAW)
            and (old["amount"] is None or Decimal(new["amount"]) >= Decimal(old["amount"]))):
        return "update"
    return "review"


def candidates(result, sources, context, doc):
    _, accounts, data = context
    saved = {r["source"]: r for r in doc["trades"]}
    sequences = {r["sequence_key"]: r for r in doc["trades"]}
    receipts = {(r["account_id"], r["receipt_key"], r["code"], r["side"]) for r in doc["trades"]}
    current_receipts = Counter((sources[r["selection_key"]][0], digest(sources[r["selection_key"]][4]),
                                r["code"], r["side"]) for r in result["rows"])
    local = {a.get("id"): a for a in data.get("accounts", [])}
    for row in result["rows"]:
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
        status = classify(old, new)
        if (sequences.get(sequence_key) is not old or not order.strip() or len(order) > 512
                or order in (".", "..") or not number.isascii() or not number.isdigit()
                or len(number) <= 4 or new["status_label"] not in
                ("전량 체결", "일부 체결", "일부 체결 후 취소", "일부 체결 후 거부")):
            status = "review"
        if not store.allowed(new, context) or (old and not store.allowed(old, context)):
            status = "review"
        # A corrected order can have a different ID. Never silently merge or
        # insert it on an ambiguous receipt, even when the quantities match.
        receipt = (account_id, new["receipt_key"], new["code"], new["side"])
        if current_receipts[receipt] != 1 or (not old and receipt in receipts):
            status = "review"
        if status != "review":
            try:
                validate_source(new)
            except store.JournalError:
                status = "review"
        yield row, new, old, status


def validate_source(row):
    store.check(re.fullmatch(r"[0-9A-Z]{6}" if row["market"] == "kr" else r"[A-Z][A-Z0-9.-]{0,19}", row["code"]))
    for key in ("quantity", "amount", "average_price", "commission", "tax"):
        store.number(row[key])
    store.check(row["amount"] is not None and Decimal(row["amount"]) > 0)


def check_accounts(user, result, sources, context, secret):
    # Compare the same portfolio snapshot used for owner resolution, also inside the write lock.
    accounts = {seq: {"accountSeq": seq, "accountNo": number, "accountType": "BROKERAGE"}
                for _, number, seq, _, _ in sources.values()}
    mapping = _mapped_accounts(user, accounts.values(), secret=secret, local=context[2].get("accounts", []))
    for row in result["rows"]:
        seq = sources[row["selection_key"]][2]
        if mapping.get(seq) != row["account_alias"]:
            raise OrderReadError("ACCOUNT_SCOPE_CHANGED")


def selection_secret(runtime, request):
    # Stable across workers for this session only. Separate from the ticket signer.
    return hmac.digest(runtime.SECRET_KEY.encode(), b"journal-orders-v2:" + actor(runtime, request).encode(), "sha256")


async def fetch_selection(runtime, request, client, start, end, query):
    secret = selection_secret(runtime, request)
    nonce = uuid4().hex
    sources = {}
    result = await read_orders(client, start, end, query["market"], secret=secret, nonce=nonce, sources=sources)
    user = runtime.get_current_username(request)
    context = store.scope(runtime, user)
    check_accounts(user, result, sources, context, secret)
    try:
        doc = store.read(user, request.state.user_id)
    except FinancialStorageError:
        # Keep the broker read usable without guessing the journal is empty.
        result["journal_unavailable"] = True
        for row in result["rows"]:
            row.update(import_status="review", account="계좌 미확인", owner=None, name="", sector="")
        return result
    for row, new, old, status in candidates(result, sources, context, doc):
        account = context[1].get(new["account_id"])
        # The original account has already passed the unique Toss mapping.
        # A missing family assignment still blocks import.
        local = next((a for a in context[2].get("accounts", []) if a.get("id") == new["account_id"]), {})
        row.update(name=new["name"], sector=new["sector"], owner=new["owner"],
                   account=account["label"] if account else store.label(local), import_status="review" if result["partial"] else status)
    # Each selected key authenticates its own order for this unique query. A new
    # unrelated order must not invalidate the batch. Account scope stays pinned.
    scope = [nonce, digest(sorted(result["accounts"]))]
    result["selection_ticket"] = sign(runtime, request, "selection-v2", [query, scope, doc["revision"], result["partial"]])
    return result


def verified_batch(selected, details):
    if not selected or len(selected) != len(details) or not all(details):
        return False
    if not any(status in ("new", "update") for _, _, status in selected):
        return False
    if any(status not in ("new", "update", "saved") for _, _, status in selected):
        return False
    if len({(r["account_id"], r["receipt_key"], r["code"], r["side"]) for r, _, _ in selected}) != len(selected):
        return False
    return all(len({row[field] for row, _, _ in selected}) == len(selected)
               for field in ("source", "sequence_key"))


def _detail_changed(confirm, reason):
    # One warning at the first mismatch. Only internal labels may reach this log.
    logging.getLogger(__name__).warning("ORDER_DETAIL_CHANGED stage=%s fields=%s",
                                        "confirm" if confirm else "preview", reason)
    raise store.JournalError("ORDER_DETAIL_CHANGED", 409)


def _initial_method(new, prior, user_id, context):
    if new["side"] != "buy":
        return "unknown"
    scope = ("owner", "account_id", "account_binding", "market", "currency", "code")
    latest = None
    recurring = False
    for row in prior:
        day = row["order_day"]
        if day >= new["order_day"] or (latest and day < latest) or row["user_id"] != user_id:
            continue
        if any(row[k] != new[k] for k in scope) or not store.allowed(row, context):
            continue
        # Every record on the latest earlier day must agree. Never fall back past a reset.
        if day != latest:
            latest, recurring = day, True
        recurring = recurring and row["method"] == "recurring" and row["method_source"] == "manual"
    return "recurring" if recurring else "unknown"


async def process(runtime, request, payload, confirm):
    user = runtime.get_current_username(request)
    store.check(set(payload) == ({"ticket"} if confirm else {"selection_ticket", "keys"}))
    if confirm:
        query, scope, keys, revision, expected = verify(runtime, request, "confirm-v2", payload["ticket"])
    else:
        query, scope, revision, partial = verify(runtime, request, "selection-v2", payload["selection_ticket"])
        keys = payload["keys"]
    store.check(isinstance(keys, list) and 0 < len(keys) <= 50 and
                all(isinstance(k, str) and re.fullmatch("[a-f0-9]{64}", k) for k in keys)
                and len(set(keys)) == len(keys))
    store.check(store.read(user, request.state.user_id)["revision"] == revision, "CONFLICT", 409)
    client = runtime.TossOpenAPI(username=user)
    store.check(client.configured, "OPENAPI_REQUIRED", 409)
    secret = selection_secret(runtime, request)
    nonce, accounts_digest = scope
    comparisons = dict.fromkeys(keys)
    sources = {}
    # Re-read the same scope. No financial fields are accepted from the browser.
    result = await read_orders(client, date.fromisoformat(query["from_date"]),
                               date.fromisoformat(query["to_date"]), query["market"],
                               secret=secret, nonce=nonce, sources=sources, comparisons=comparisons)
    if result["partial"]:
        for code in ("ORDER_RATE_LIMITED", "ACCOUNT_SCOPE_CHANGED", "ORDER_READ_FAILED", "ORDER_FORMAT_INVALID"):
            if code in result["issues"]:
                raise OrderReadError(code)
        raise OrderReadError("ORDER_PAGE_INCOMPLETE")
    store.check(digest(sorted(result["accounts"])) == accounts_digest, "ACCOUNT_SCOPE_CHANGED", 409)

    def inspect(doc, context):
        check_accounts(user, result, sources, context, secret)
        selected = {r["selection_key"]: (new, old, status)
                    for r, new, old, status in candidates(result, sources, context, doc)
                    if r["selection_key"] in keys}
        store.check(len(selected) == len(keys), "ORDER_SELECTION_CHANGED", 409)
        return [selected[k] for k in keys]

    doc = store.read(user, request.state.user_id)
    store.check(doc["revision"] == revision, "CONFLICT", 409)
    selected = inspect(doc, store.scope(runtime, user))

    # Full history coverage and a selected order matching detail are separate facts.
    # No network operations under file locks. Stop immediately on provider errors.
    by_key = {r["selection_key"]: r for r in result["rows"]}
    details = []
    for key, (new, _, status) in zip(keys, selected):
        _, _, seq, order, _ = sources[key]
        if status == "review":
            details.append(False)
            continue
        detail = await _read(client, "/api/v1/orders/" + quote(order, safe=""), account_seq=seq)
        if not isinstance(detail, dict):
            _detail_changed(confirm, "detail_not_object")
        if not isinstance(detail.get("orderId"), str) or not detail["orderId"]:
            _detail_changed(confirm, "orderId_missing_or_invalid")
        if detail["orderId"] != order:
            _detail_changed(confirm, "orderId_mismatch")
        try:
            latest = _project(detail, date.fromisoformat(query["from_date"]),
                              date.fromisoformat(query["to_date"]), query["market"])
        except (ValueError, TypeError):
            raise OrderReadError("ORDER_FORMAT_INVALID") from None
        if latest is None:
            # _project skips zero fills first, then orders outside the requested market.
            zero = Decimal(detail["execution"]["filledQuantity"]) == 0
            _detail_changed(confirm, "filledQuantity_zero" if zero else "market_mismatch")
        if not valid_execution_fields(detail, latest):
            raise OrderReadError("ORDER_FORMAT_INVALID")
        latest["account_alias"] = by_key[key]["account_alias"]
        if order_selection_key(secret, nonce, latest["account_alias"], detail, latest) != key:
            _detail_changed(confirm, detail_differences(comparisons[key], detail, latest))
        # Only the detail may fill an absent list date. Never replace a known
        # list or stored date with a conflicting date or an absent detail.
        day = latest["settlement_day"]
        if new["settlement_day"] is not None and day != new["settlement_day"]:
            _detail_changed(confirm, "settlementDate_detail_absent" if day is None else "settlementDate")
        by_key[key]["settlement_day"] = day
        details.append(True)

    # Recheck the actual source accounts after the detail calls. A stale
    # mapping from the original request is insufficient for authorization.
    if any(details):
        fresh = await brokerage_accounts(client)
        aliases = _mapped_accounts(user, fresh, secret=secret)
        numbers = Counter(normalize_broker_account_no(a.get("accountNo")) for a in fresh)
        if len(aliases) != len(fresh) or set(aliases.values()) != set(result["accounts"]):
            raise OrderReadError("ACCOUNT_SCOPE_CHANGED")
        for key, matched in zip(keys, details):
            if matched:
                _, number, seq, _, _ = sources[key]
                store.check(numbers[number] == 1 and aliases.get(seq) == by_key[key]["account_alias"],
                            "ACCOUNT_SCOPE_CHANGED", 409)

    active = runtime._get_authenticated_user(request)
    store.check(active and active.get("id") == request.state.user_id, "DENIED", 403)
    store.check(client.credentials_current(), "ORDER_AUTH_CHANGED", 409)
    # Rebuild from the detail-enriched rows before signing or verifying. The
    # write lock repeats this same inspection against the current journal.
    selected = inspect(doc, store.scope(runtime, user))
    if confirm:
        store.check(digest(selected) == expected, "SOURCE_CHANGED", 409)
    else:
        verify(runtime, request, "selection-v2", payload["selection_ticket"])
        store.check(store.read(user, request.state.user_id)["revision"] == revision, "CONFLICT", 409)
        items = [{"status": status, "detail_matched": matched,
                  "before_quantity": old["quantity"] if status == "update" else None,
                  "before_amount": old["amount"] if status == "update" else None}
                 for (new, old, status), matched in zip(selected, details)]
        partial = partial or result["partial"]
        eligible = not partial and verified_batch(selected, details)
        ticket = (sign(runtime, request, "confirm-v2", [query, scope, keys, revision, digest(selected)])
                  if eligible else None)
        return {"items": items, "ticket": ticket, "identity_hold": not all(details),
                "partial": partial, "complete_verified": False, "scope_verified": False, "persisted": False}

    store.check(verified_batch(selected, details), "IDENTITY_HOLD", 409)

    def apply(doc, context, stamp):
        verify(runtime, request, "confirm-v2", payload["ticket"])
        store.check(client.credentials_current(), "ORDER_AUTH_CHANGED", 409)
        selected = inspect(doc, context)
        store.check(digest(selected) == expected, "SOURCE_CHANGED", 409)
        store.check(verified_batch(selected, details), "IDENTITY_HOLD", 409)
        prior = tuple(doc["trades"])  # Never infer from another insert in this batch.
        ids = []
        for new, old, status in selected:
            if status == "saved":
                continue
            store.check(store.allowed(new, context) and status in ("new", "update"), "SOURCE_CHANGED", 409)
            if status == "update":
                old.update({field: new[field] for field in RAW})
                old.update(revision=old["revision"] + 1, updated_at=stamp)
                ids.append(old["id"])
            else:
                method = _initial_method(new, prior, request.state.user_id, context)
                new.update(id=uuid4().hex, user_id=request.state.user_id, created_at=stamp, updated_at=stamp, revision=1, plan_id=None,
                           memo="", method=method, method_source=store.method_source(method))
                doc["trades"].append(new)
                ids.append(new["id"])
        return ids

    return store.mutate(runtime, request, revision, apply)
