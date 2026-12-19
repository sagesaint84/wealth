"""Short-lived order selection and optimistic, all-or-nothing journal import."""
from collections import Counter
from datetime import date
from decimal import Decimal, ROUND_DOWN, ROUND_HALF_UP, localcontext
import hashlib
import hmac
import json
import logging
import re
import secrets
from urllib.parse import quote
from uuid import uuid4

from itsdangerous import BadData

from app.services import settings, stock_master, trade_journal_store as store
from app.services.financial_json import FinancialStorageError
from app.services.portfolio import normalize_broker_account_no, resolve_stock_sector, stock_sector_index, stock_sector_key
from app.services.toss_order_history import (
    OrderReadError, brokerage_accounts, detail_differences, order_selection_key, read_orders, valid_execution_fields,
    _mapped_accounts, _project, _read, _selection_fields,
)

# Only issue a commit ticket for an explicit set of individually verified
# account/order pairs. Neither a display key nor list completeness proves identity.
IMPORT_REQUEST_BYTES = 512 * 1024
CONFIRM_REQUEST_BYTES = 2 * IMPORT_REQUEST_BYTES
# A checkpoint size, not a limit on orders. Each checkpoint requires a fresh
# account check and a durable read-back before advancing the revision.
DETAIL_BATCH = 50
RAW = store.TRADE - {"plan_id"}
EXECUTION_RAW = RAW - {"name", "sector"}
EXECUTION_VALUES = ("average_price", "amount")
# Decimal-only provider representation differences may affect these numeric
# execution fields. Human value-review tickets remain limited to price/amount.
PRECISION_VALUE_FIELDS = (*EXECUTION_VALUES, "commission", "tax")
IMMUTABLE = (*store.PRIVATE, "owner", "account_id", "market", "code", "currency", "side", "order_day", "order_time")


def digest(*parts):
    return hashlib.sha256(json.dumps(parts, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def actor(runtime, request):
    return digest(request.state.user_id, runtime.get_current_username(request),
                  request.cookies.get(runtime.COOKIE_NAME, ""))


def sign(runtime, request, kind, data):
    return runtime._serializer.dumps([actor(runtime, request), data], salt="journal-v1-" + kind)


def verify(runtime, request, kind, ticket):
    store.text(ticket, CONFIRM_REQUEST_BYTES if kind == "confirm-v2" else 16000)
    try:
        who, data = runtime._serializer.loads(ticket, salt="journal-v1-" + kind, max_age=runtime.SESSION_MAX_AGE if kind == "edit" else 300)
    except BadData:
        raise store.JournalError("TICKET_EXPIRED", 409) from None
    store.check(who == actor(runtime, request), "DENIED", 403)
    return data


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


def _detail_changed(confirm, reason):
    # One warning at the first mismatch. Only internal labels may reach this log.
    logging.getLogger(__name__).warning("ORDER_DETAIL_CHANGED stage=%s fields=%s",
                                        "confirm" if confirm else "preview", reason)
    error = store.JournalError("ORDER_DETAIL_CHANGED", 409)
    error.detail_fields = reason
    raise error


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


def _require_full_response(result):
    if result["partial"]:
        for code in ("ORDER_RATE_LIMITED", "ACCOUNT_SCOPE_CHANGED", "ORDER_READ_FAILED", "ORDER_FORMAT_INVALID"):
            if code in result["issues"]:
                raise OrderReadError(code)
        raise OrderReadError("ORDER_PAGE_INCOMPLETE")


async def process(runtime, request, payload, confirm):
    user = runtime.get_current_username(request)
    store.check(set(payload) == ({"ticket"} if confirm else {"selection_ticket", "keys"}))
    if confirm:
        query, scope, keys, revision, expected = verify(runtime, request, "confirm-v2", payload["ticket"])
    else:
        query, scope, revision, partial = verify(runtime, request, "selection-v2", payload["selection_ticket"])
        keys = payload["keys"]
    store.check(isinstance(keys, list) and keys and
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
                               secret=secret, nonce=nonce, sources=sources, comparisons=comparisons,
                               capture_comparisons=True)
    _require_full_response(result)
    store.check(digest(sorted(result["accounts"])) == accounts_digest, "ACCOUNT_SCOPE_CHANGED", 409)

    inspect = _inspector(user, result, sources, secret, keys)
    doc = store.read(user, request.state.user_id)
    store.check(doc["revision"] == revision, "CONFLICT", 409)
    selected = inspect(doc, store.scope(runtime, user))

    details = await _verify_details(client, user, result, sources, query, secret, nonce, keys,
                                    selected, comparisons, confirm, auto_precision=True)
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
        return {"items": items, "ticket": ticket, "identity_hold": _identity_hold(selected, details),
                "partial": partial, "complete_verified": False, "scope_verified": False, "persisted": False}

    store.check(verified_batch(selected, details), "IDENTITY_HOLD", 409)

    def apply(doc, context, stamp):
        verify(runtime, request, "confirm-v2", payload["ticket"])
        return _commit_batch(doc, context, stamp, request.state.user_id, client, inspect, expected, details)

    return store.mutate(runtime, request, revision, apply)


def _inspector(user, result, sources, secret, keys):
    wanted = set(keys)
    def inspect(doc, context):
        check_accounts(user, result, sources, context, secret)
        selected = {r["selection_key"]: (new, old, status)
                    for r, new, old, status in candidates(result, sources, context, doc, wanted=wanted)}
        store.check(len(selected) == len(keys), "ORDER_SELECTION_CHANGED", 409)
        return [selected[k] for k in keys]

    return inspect


def _positive_execution_values(row):
    try:
        for field in EXECUTION_VALUES:
            store.number(row[field])
    except store.JournalError:
        return False
    return all(row[field] is not None and Decimal(row[field]) > 0 for field in EXECUTION_VALUES)


def _value_only_difference(listed, current, fields=EXECUTION_VALUES):
    # Compare every normalized identity/status field and all other execution
    # values, except the explicitly scoped decimal fields.
    if listed is None or listed[:4] != current[:4]:
        return False
    return ({k: v for k, v in listed[-1].items() if k not in fields}
            == {k: v for k, v in current[-1].items() if k not in fields})


def _precision_equivalent(first, second, currency):
    """Recognize bounded decimal representation differences, not price corrections."""
    with localcontext() as ctx:
        ctx.prec = 80
        a, b = Decimal(first), Decimal(second)
        if a == b:
            return True
        # Conservative application guard. Never accept a difference of a
        # whole won or cent, even if one endpoint omits fractional digits.
        minor = {"KRW": Decimal("1"), "USD": Decimal("0.01")}.get(currency)
        difference = abs(a - b)
        if minor is None or difference >= minor:
            return False
        # Aggregated fractional fills can differ by several last digits;
        # regard them as equivalent only when both round to the same
        # native-currency minor unit, or a coarser displayed value is an
        # exact rounding/truncation of the finer representation.
        if a.quantize(minor, rounding=ROUND_HALF_UP) == b.quantize(minor, rounding=ROUND_HALF_UP):
            return True
        a_places = len(first.partition(".")[2].rstrip("0"))
        b_places = len(second.partition(".")[2].rstrip("0"))
        if a_places == b_places:
            return False
        unit = Decimal(1).scaleb(-min(a_places, b_places))
        coarse, fine = (a, b) if a_places < b_places else (b, a)
        return coarse in (fine.quantize(unit, rounding=ROUND_HALF_UP),
                          fine.quantize(unit, rounding=ROUND_DOWN))


def _precision_values_match(first, second, currency):
    """Compare execution values without using commission as a match criterion."""
    for field in PRECISION_VALUE_FIELDS:
        if field == "commission":
            continue
        left, right = first[field], second[field]
        if left is None or right is None:
            if left is not right:
                return False
        elif not _precision_equivalent(left, right, currency):
            # Tiny differences may straddle a rounding boundary. Never
            # extend this tolerance to quantity, identity or missing values.
            limit = {"USD": Decimal("0.005"), "KRW": Decimal("0.5")}.get(currency)
            with localcontext() as ctx:
                ctx.prec = 80
                if limit is not None and abs(Decimal(left) - Decimal(right)) < limit:
                    continue
            if field == "tax" and _fee_precision_equivalent(left, right, currency):
                continue
            return False
    return True


def _fee_precision_equivalent(first, second, currency):
    """Accept a coarser reported fee only when it rounds from the finer value."""
    with localcontext() as ctx:
        ctx.prec = 80
        a, b = Decimal(first), Decimal(second)
        limit = {"USD": Decimal("0.05"), "KRW": Decimal("0.5")}.get(currency)
        if limit is None or abs(a - b) > limit:
            return False
        places = [len(v.partition(".")[2].rstrip("0")) for v in (first, second)]
        if places[0] == places[1]:
            return False
        coarse, fine = (a, b) if places[0] < places[1] else (b, a)
        unit = Decimal(1).scaleb(-min(places))
        return coarse == fine.quantize(unit, rounding=ROUND_HALF_UP)


def _execution_value_comparison(row, latest):
    with localcontext() as ctx:
        ctx.prec = 80
        return {key: {"list": row[key], "detail": latest[key],
                      "difference": format(Decimal(latest[key]) - Decimal(row[key]), "f")
                      if latest[key] is not None and row[key] is not None
                      and len(latest[key]) <= 40 and len(row[key]) <= 40 else None}
                for key in PRECISION_VALUE_FIELDS}


async def _verify_details(client, user, result, sources, query, secret, nonce, keys, selected, comparisons, confirm, *, allow_review=False, review_reasons=None, value_reviews=None,
                          approved_values=None, stored_values=None, auto_precision=False):
    # Full history coverage and a selected order matching detail are separate facts.
    # No network operations under file locks. Stop immediately on provider errors.
    by_key = {r["selection_key"]: r for r in result["rows"]}
    details = []
    for key, (new, old, status) in zip(keys, selected):
        _, _, seq, order, _ = sources[key]
        stored = (stored_values or {}).get(key)
        approved = (approved_values or {}).get(key)
        if status in ("excluded", "review") and stored is None:
            details.append(False)
            continue
        try:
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
            # Only the detail may fill an absent list date. Never replace a
            # known list or stored date with an absent or conflicting detail.
            day = latest["settlement_day"]
            if new["settlement_day"] is not None and day != new["settlement_day"]:
                _detail_changed(confirm, "settlementDate_detail_absent" if day is None else "settlementDate")
            detail_key = order_selection_key(secret, nonce, latest["account_alias"], detail, latest)
            if detail_key != key:
                listed = comparisons.get(key)
                fields = detail_differences(listed, detail, latest)
                proof = digest(detail_key, day)
                # Explicit human review is limited to newly imported, fully
                # filled orders. Automatic precision checks below preserve
                # the existing new/update classification.
                current_fields = _selection_fields(detail, latest)
                precision_only = _value_only_difference(listed, current_fields, PRECISION_VALUE_FIELDS)
                # Explicit approval may include a fee/tax discrepancy, but
                # must never discard a known value missing from the detail.
                safe = (precision_only and _positive_execution_values(by_key[key])
                        and _positive_execution_values(latest)
                        and all(latest[k] is not None or by_key[key][k] is None
                                for k in ("commission", "tax"))
                        and latest["status_label"] == "전량 체결")
                values = {field: latest[field] for field in PRECISION_VALUE_FIELDS}
                if values["commission"] is None:
                    values["commission"] = by_key[key]["commission"]
                canonical = dict(new, **values, settlement_day=day)
                precision_ok = (auto_precision and precision_only and status in ("new", "update")
                                and classify(old, canonical) == status
                                and _positive_execution_values(by_key[key])
                                and _positive_execution_values(latest)
                                and _precision_values_match(by_key[key], latest, latest["currency"]))
                if value_reviews is not None and any(
                        by_key[key][k] != latest[k] for k in PRECISION_VALUE_FIELDS):
                    value_reviews[key] = {"values": _execution_value_comparison(by_key[key], latest),
                                          "proof": proof if safe and status == "new" and not precision_ok else None}
                if precision_ok:
                    by_key[key].update(values)
                elif approved and safe and status == "new" and approved == proof:
                    by_key[key].update({field: latest[field] for field in PRECISION_VALUE_FIELDS})
                elif stored and precision_only and all(stored[k] == latest[k] for k in PRECISION_VALUE_FIELDS):
                    # A previously accepted detail still matches exactly.
                    by_key[key].update({field: stored[field] for field in PRECISION_VALUE_FIELDS})
                elif (stored and precision_only
                      and _precision_values_match(by_key[key], latest, latest["currency"])
                      and _precision_values_match(stored, latest, latest["currency"])
                      and _precision_values_match(stored, by_key[key], latest["currency"])):
                    # The detail corroborates an already recorded value.
                    # Preserve the exact stored representation, without a write.
                    by_key[key].update({field: stored[field] for field in PRECISION_VALUE_FIELDS})
                else:
                    _detail_changed(confirm, fields)
            elif stored:
                # Do not rewrite saved values for a bounded precision-only
                # representation difference. Require all three sources
                # (stored, list, detail) to agree within the same guard.
                if (_precision_values_match(stored, latest, latest["currency"])
                        and _precision_values_match(stored, by_key[key], latest["currency"])):
                    by_key[key].update({field: stored[field] for field in PRECISION_VALUE_FIELDS})
                else:
                    _detail_changed(confirm, "projection_mismatch")
            elif approved:
                # A prior manual approval is request-bound. A changed source
                # needs a fresh review rather than inheriting that approval.
                _detail_changed(confirm, "projection_mismatch")
            by_key[key]["settlement_day"] = day
        except OrderReadError as exc:
            if review_reasons is None or exc.code != "ORDER_FORMAT_INVALID":
                raise
            review_reasons[key] = ["ORDER_FORMAT_INVALID"]
            details.append(False)
            continue
        except store.JournalError as exc:
            if not allow_review or exc.code != "ORDER_DETAIL_CHANGED":
                raise
            if review_reasons is None and exc.detail_fields in ("detail_not_object", "orderId_missing_or_invalid", "orderId_mismatch"):
                raise
            if review_reasons is not None:
                review_reasons[key] = ["ORDER_DETAIL_CHANGED", *exc.detail_fields.split(",")]
            details.append(False)
            continue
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

    return details


def _commit_batch(doc, context, stamp, user_id, client, inspect, expected, details):
    store.check(client.credentials_current(), "ORDER_AUTH_CHANGED", 409)
    selected = inspect(doc, context)
    store.check(digest(selected) == expected, "SOURCE_CHANGED", 409)
    store.check(verified_batch(selected, details), "IDENTITY_HOLD", 409)
    prior = tuple(doc["trades"])  # Never infer from another insert in this batch.
    ids = []
    for new, old, status in selected:
        if status in ("saved", "excluded"):
            continue
        store.check(store.allowed(new, context) and status in ("new", "update"), "SOURCE_CHANGED", 409)
        if status == "update":
            old.update({field: new[field] for field in EXECUTION_RAW})
            old.update(revision=old["revision"] + 1, updated_at=stamp)
            ids.append(old["id"])
        else:
            method = _initial_method(new, prior, user_id, context)
            new.update(id=uuid4().hex, user_id=user_id, created_at=stamp, updated_at=stamp, revision=1, plan_id=None,
                       memo="", method=method, method_source=store.method_source(method))
            doc["trades"].append(new)
            ids.append(new["id"])
    return ids


async def verified_sync_accounts(client, user, context, secret):
    accounts = await brokerage_accounts(client)
    identities = {}
    aliases = _mapped_accounts(user, accounts, identities, secret=secret, local=context[2].get("accounts", []))
    store.check(aliases and len(aliases) == len(accounts)
                and all(account_id in context[1] for account_id, _ in identities.values()),
                "ACCOUNT_SCOPE_CHANGED", 409)
    key = digest(sorted((a["accountSeq"], normalize_broker_account_no(a.get("accountNo"))) for a in accounts))
    return aliases, key


def _partial_sources(doc, context, market):
    return {r["source"]: date.fromisoformat(r["order_day"]) for r in doc["trades"]
            if r["market"] == market and r["status_label"] == "일부 체결" and store.allowed(r, context)}


def collection_window(doc, context, market, start, state):
    replay = doc.get("sync_replay", {}).get(market, {})
    floor = date.fromisoformat(state["start"])
    anchor = date.fromisoformat(state["through"]) if state["through"] else floor
    start = max(floor, min(start, anchor))
    if state["open_from"]:
        start = min(start, date.fromisoformat(state["open_from"]))
    if replay:
        start = min(start, min(date.fromisoformat(day) for day in replay.values()))
    partial_sources = _partial_sources(doc, context, market)
    if partial_sources:
        start = min(start, min(partial_sources.values()))
    return start, floor, anchor, partial_sources


async def _recheck_stored_execution_values(client, user, result, sources, context, doc, query,
                                           secret, nonce, comparisons):
    reasons = {}
    entries = list(candidates(result, sources, context, doc, review_reasons=reasons))
    existing = {}
    selected = []
    for row, new, old, status in entries:
        key = row["selection_key"]
        if (status != "review" or reasons.get(key) != ["STORED_EXECUTION_CHANGED"]
                or not old
                or not _positive_execution_values(old) or not _positive_execution_values(new)
                or any(old[k] != new[k] for k in EXECUTION_RAW - set(PRECISION_VALUE_FIELDS) - {"settlement_day"})):
            continue
        existing[key] = old
        selected.append((new, old, status))
    if existing:
        await _verify_details(client, user, result, sources, query, secret, nonce, list(existing),
                              selected, comparisons, False, allow_review=True, stored_values=existing)


async def review_orders(runtime, user, user_id, start, end, market, authorize, *, request=None, explicit_window=False):
    """Re-evaluate current outstanding orders without writing or advancing progress."""
    authorize()
    context = store.scope(runtime, user)
    doc = store.read(user, user_id)
    client = runtime.TossOpenAPI(username=user)
    store.check(client.configured, "OPENAPI_REQUIRED", 409)
    secret = selection_secret(runtime, request) if request is not None else secrets.token_bytes(32)
    nonce, sources = uuid4().hex, {}
    aliases, provider_scope = await verified_sync_accounts(client, user, context, secret)
    state = doc.get("sync_progress", {}).get(market)
    if state:
        store.check(state["scope"] == store.sync_scope(context) and state["provider_scope"] == provider_scope,
                    "ACCOUNT_SCOPE_CHANGED", 409)
    if explicit_window:
        partial_sources = {key: day for key, day in _partial_sources(doc, context, market).items()
                           if start <= day <= end}
        store.check(start <= end, "ORDER_PAGE_INCOMPLETE", 409)
    else:
        state = state or {"start": start.isoformat(), "through": None, "open_from": None}
        start, _, anchor, partial_sources = collection_window(doc, context, market, start, state)
        store.check(start <= end and anchor <= end, "ORDER_PAGE_INCOMPLETE", 409)
    query = {"from_date": start.isoformat(), "to_date": end.isoformat(), "market": market}
    comparisons = {}
    result = await read_orders(client, start, end, market, secret=secret, nonce=nonce,
                               sources=sources, comparisons=comparisons, capture_comparisons=True)
    authorize()
    _require_full_response(result)
    store.check(set(result["accounts"]) == set(aliases.values()), "ACCOUNT_SCOPE_CHANGED", 409)
    check_accounts(user, result, sources, context, secret)
    await _recheck_stored_execution_values(client, user, result, sources, context, doc, query,
                                           secret, nonce, comparisons)
    value_reviews = {}
    reasons = {}
    entries = list(candidates(result, sources, context, doc, review_reasons=reasons))
    source_counts = Counter(new["source"] for _, new, _, _ in entries)
    sequence_counts = Counter(new["sequence_key"] for _, new, _, _ in entries)
    for row, new, _, _ in entries:
        if source_counts[new["source"]] != 1 or sequence_counts[new["sequence_key"]] != 1:
            reasons.setdefault(row["selection_key"], []).append("ORDER_ID_COLLISION")
    possible = [(row["selection_key"], (new, old, status)) for row, new, old, status in entries
                if status in ("new", "update") and row["selection_key"] not in reasons]
    if possible:
        keys, selected = zip(*possible)
        matches = await _verify_details(client, user, result, sources, query, secret, nonce, keys, selected,
                                        comparisons, False, allow_review=True, review_reasons=reasons,
                                        value_reviews=value_reviews, auto_precision=True)
        for key, matched in zip(keys, matches):
            if matched:
                reasons[key] = ["READY_TO_SYNC"]
    fresh_aliases, fresh_scope = await verified_sync_accounts(client, user, context, secret)
    store.check(fresh_aliases == aliases and fresh_scope == provider_scope, "ACCOUNT_SCOPE_CHANGED", 409)
    authorize()
    store.check(client.credentials_current(), "ORDER_AUTH_CHANGED", 409)
    current = store.scope(runtime, user)
    store.check(store.sync_scope(current) == store.sync_scope(context) and current[:2] == context[:2],
                "ACCOUNT_SCOPE_CHANGED", 409)
    store.check(store.read(user, user_id)["revision"] == doc["revision"], "CONFLICT", 409)
    items = []
    hidden = 0
    for row, new, _, _ in entries:
        key = row["selection_key"]
        if key not in reasons:
            continue
        if not store.allowed(new, current):
            hidden += 1
            continue
        items.append({**{k: new[k] for k in ("order_day", "market", "currency", "name", "code",
                                             "quantity", "amount", "side", "owner", "account_id")},
                      "account": current[1][new["account_id"]]["label"], "reasons": reasons[key]})
        review = value_reviews.get(key)
        if review:
            items[-1]["execution_values"] = review["values"]
            if request is not None and review["proof"]:
                binding = [query, nonce, digest(sorted(result["accounts"])), doc["revision"],
                           store.sync_scope(context), provider_scope]
                items[-1]["value_ticket"] = sign(runtime, request, "value-review",
                                                  [binding, key, review["proof"]])
    return {"items": items, "hidden": hidden, "from_date": start.isoformat(), "to_date": end.isoformat(),
            "missing_partial": len(partial_sources.keys() - source_counts.keys()), "persisted": False}


async def confirm_execution_values(runtime, request, payload):
    """Confirm only selected signed details, never accepting browser financial values."""
    store.check(set(payload) == {"tickets"} and isinstance(payload["tickets"], list) and payload["tickets"])
    from app.services.update_permissions import active_account

    user, user_id = runtime.get_current_username(request), request.state.user_id

    def authorize():
        active = runtime._get_authenticated_user(request)
        store.check(active_account(active) and active.get("id") == user_id and active.get("username") == user,
                    "DENIED", 403)

    authorize()
    tickets = payload["tickets"]
    store.check(all(isinstance(t, str) for t in tickets) and len(set(tickets)) == len(tickets))
    decoded = [verify(runtime, request, "value-review", ticket) for ticket in tickets]
    binding = decoded[0][0]
    store.check(all(entry[0] == binding for entry in decoded), "SOURCE_CHANGED", 409)
    query, nonce, accounts_digest, revision, fingerprint, provider_scope = binding
    approved = {key: proof for _, key, proof in decoded}
    store.check(len(approved) == len(tickets) and
                all(re.fullmatch("[a-f0-9]{64}", key) for key in approved))
    doc = store.read(user, user_id)
    store.check(doc["revision"] == revision, "CONFLICT", 409)
    context = store.scope(runtime, user)
    store.check(store.sync_scope(context) == fingerprint, "ACCOUNT_SCOPE_CHANGED", 409)
    client = runtime.TossOpenAPI(username=user)
    store.check(client.configured, "OPENAPI_REQUIRED", 409)
    # Review and confirmation use a session-bound secret, with a signed nonce.
    secret, sources = selection_secret(runtime, request), {}
    aliases, provider_key = await verified_sync_accounts(client, user, context, secret)
    store.check(provider_key == provider_scope and digest(sorted(aliases.values())) == accounts_digest,
                "ACCOUNT_SCOPE_CHANGED", 409)
    comparisons = dict.fromkeys(approved)
    result = await read_orders(client, date.fromisoformat(query["from_date"]),
                               date.fromisoformat(query["to_date"]), query["market"],
                               secret=secret, nonce=nonce, sources=sources, comparisons=comparisons)
    _require_full_response(result)
    store.check(set(result["accounts"]) == set(aliases.values()), "ACCOUNT_SCOPE_CHANGED", 409)
    check_accounts(user, result, sources, context, secret)
    entries = list(candidates(result, sources, context, doc))
    store.check(all(len({new[field] for _, new, _, _ in entries}) == len(entries)
                    for field in ("source", "sequence_key")), "IDENTITY_HOLD", 409)
    inspect = _inspector(user, result, sources, secret, list(approved))
    selected = inspect(doc, context)
    store.check(all(status == "new" for _, _, status in selected), "SOURCE_CHANGED", 409)
    details = await _verify_details(client, user, result, sources, query, secret, nonce,
                                    list(approved), selected, comparisons, True, approved_values=approved)
    fresh_aliases, fresh_provider_key = await verified_sync_accounts(client, user, context, secret)
    store.check(fresh_aliases == aliases and fresh_provider_key == provider_scope, "ACCOUNT_SCOPE_CHANGED", 409)
    authorize()
    store.check(not await request.is_disconnected(), "DENIED", 403)
    fresh_context = store.scope(runtime, user)
    store.check(store.sync_scope(fresh_context) == fingerprint and fresh_context[:2] == context[:2],
                "ACCOUNT_SCOPE_CHANGED", 409)
    selected = inspect(doc, fresh_context)
    store.check(all(status == "new" for _, _, status in selected) and verified_batch(selected, details),
                "IDENTITY_HOLD", 409)
    expected = digest(selected)

    def apply(current, scope, stamp):
        authorize()
        for ticket in tickets:
            verify(runtime, request, "value-review", ticket)
        store.check(store.sync_scope(scope) == fingerprint, "ACCOUNT_SCOPE_CHANGED", 409)
        return _commit_batch(current, scope, stamp, user_id, client, inspect, expected, details)

    return store.mutate(runtime, request, revision, apply)


async def collect_orders(runtime, user, user_id, start, end, market, authorize, counts, *, disconnected=None, resume=False, explicit_window=False):
    """Validate the complete list before any independently verified checkpoint."""
    authorize()
    context = store.scope(runtime, user)
    doc = store.read(user, user_id)
    client = runtime.TossOpenAPI(username=user)
    store.check(client.configured, "OPENAPI_REQUIRED", 409)
    fingerprint = store.sync_scope(context)
    secret, nonce, sources = secrets.token_bytes(32), uuid4().hex, {}
    initial_aliases, provider_scope = await verified_sync_accounts(client, user, context, secret)
    state = doc.get("sync_progress", {}).get(market)
    if state is None and not explicit_window:
        def initialize(current, scope, stamp):
            store.check(store.sync_scope(scope) == fingerprint, "ACCOUNT_SCOPE_CHANGED", 409)
            current.setdefault("sync_progress", {})[market] = {
                "user_id": user_id, "scope": fingerprint, "provider_scope": provider_scope,
                "start": start.isoformat(),
                "through": None, "verified_at": None, "open_from": None,
            }
            return []

        with settings.journal_schedule_lock(user):
            written = store.mutate_for_user(runtime, user, user_id, doc["revision"], initialize, authorize)
        doc = store.read(user, user_id)
        store.check(doc["revision"] == written["revision"], "CONFLICT", 409)
        state = doc["sync_progress"][market]

    if state is not None:
        store.check(state["scope"] == fingerprint and state["provider_scope"] == provider_scope,
                    "ACCOUNT_SCOPE_CHANGED", 409)
    # A user-selected historical window is independent of the continuous
    # automatic checkpoint. Never clamp it to the automatic start date or
    # pretend that a narrow/manual query completed the intervening history.
    if explicit_window:
        store.check(start <= end, "ORDER_PAGE_INCOMPLETE", 409)
        partial_sources = {key: day for key, day in _partial_sources(doc, context, market).items()
                           if start <= day <= end}
    else:
        start, floor, anchor, partial_sources = collection_window(doc, context, market, start, state)
        store.check(start <= end and anchor <= end, "ORDER_PAGE_INCOMPLETE", 409)
    open_days = set()
    query = {"from_date": start.isoformat(), "to_date": end.isoformat(), "market": market}
    comparisons = {}
    result = await read_orders(client, start, end, market, secret=secret, nonce=nonce, sources=sources,
                               open_days=open_days, comparisons=comparisons, capture_comparisons=True)
    authorize()
    counts["review"] = len(result["rows"])
    _require_full_response(result)
    store.check(set(result["accounts"]) == set(initial_aliases.values()), "ACCOUNT_SCOPE_CHANGED", 409)
    check_accounts(user, result, sources, context, secret)
    await _recheck_stored_execution_values(client, user, result, sources, context, doc, query,
                                        secret, nonce, comparisons)
    authorize()
    keys = []
    sources_seen, sequences_seen = set(), set()
    for row, new, _, status in candidates(result, sources, context, doc):
        store.check(new["source"] not in sources_seen and new["sequence_key"] not in sequences_seen,
                    "IDENTITY_HOLD", 409)
        sources_seen.add(new["source"])
        sequences_seen.add(new["sequence_key"])
        if status in ("saved", "excluded"):
            counts[status] += 1
            counts["review"] -= 1
        elif status in ("new", "update"):
            keys.append(row["selection_key"])
    missing_partial = not partial_sources.keys() <= sources_seen
    store.check(len(set(keys)) == len(keys), "IDENTITY_HOLD", 409)
    # Keep review rows out of writes, but allow independently verified orders
    # from a complete list to be saved. The completion date stays unchanged.
    revision = doc["revision"]
    store.check(store.read(user, user_id)["revision"] == revision, "CONFLICT", 409)
    current = store.scope(runtime, user)
    store.check(store.sync_scope(current) == fingerprint and current[:2] == context[:2], "ACCOUNT_SCOPE_CHANGED", 409)
    check_accounts(user, result, sources, current, secret)
    # Complete list and ambiguity checks above span all batches. Process the
    # oldest orders first so an interrupted run cannot starve older days.
    days = {r["selection_key"]: (r["order_day"], r["order_time"]) for r in result["rows"]}
    keys.sort(key=days.get)
    offset = 0
    while offset < len(keys):
        size = 1 if resume else DETAIL_BATCH
        authorize()
        if disconnected is not None:
            store.check(not await disconnected(), "DENIED", 403)
        if offset:
            doc = store.read(user, user_id)
            store.check(doc["revision"] == revision, "CONFLICT", 409)
        revision = await _collect_batch(runtime, user, user_id, client, result, sources, query,
                                        secret, nonce, keys[offset:offset + size], doc,
                                        context, authorize, counts, disconnected, comparisons)
        offset += size

    store.check(not missing_partial, "ORDER_PAGE_INCOMPLETE", 409)
    store.check(counts["review"] == 0, "IDENTITY_HOLD", 409)

    # Verify the provider account set even when no transaction needed a write.
    fresh = await brokerage_accounts(client)
    aliases = _mapped_accounts(user, fresh, secret=secret)
    store.check(len(aliases) == len(fresh) and set(aliases.values()) == set(result["accounts"]),
                "ACCOUNT_SCOPE_CHANGED", 409)
    if disconnected is not None:
        store.check(not await disconnected(), "DENIED", 403)

    if explicit_window:
        authorize()
        store.check(client.credentials_current(), "ORDER_AUTH_CHANGED", 409)
        current = store.scope(runtime, user)
        store.check(store.sync_scope(current) == fingerprint and current[:2] == context[:2],
                    "ACCOUNT_SCOPE_CHANGED", 409)
        check_accounts(user, result, sources, current, secret)
        store.check(store.read(user, user_id)["revision"] == revision, "CONFLICT", 409)
        # Each written checkpoint already performed a durable read-back.
        # A historical request leaves sync_progress and sync_replay alone.
        return

    def advance(current, scope, stamp):
        store.check(client.credentials_current(), "ORDER_AUTH_CHANGED", 409)
        store.check(store.sync_scope(scope) == fingerprint, "ACCOUNT_SCOPE_CHANGED", 409)
        check_accounts(user, result, sources, scope, secret)
        pending = current.get("sync_replay", {}).get(market, {})
        known = {r["source"] for kind in ("trades", "excluded_orders")
                 for r in current.get(kind, []) if r["market"] == market and store.allowed(r, scope)}
        for source in pending.keys() & known:
            del pending[source]
        # No watermark movement while a released order is missing upstream.
        if pending:
            return []
        current["sync_progress"][market].update(
            start=min(floor, start).isoformat(), through=end.isoformat(), verified_at=stamp,
            open_from=min(open_days).isoformat() if open_days else None)
        return []

    with settings.journal_schedule_lock(user):
        store.mutate_for_user(runtime, user, user_id, revision, advance, authorize)
    persisted = store.read(user, user_id)
    store.check(not persisted.get("sync_replay", {}).get(market), "ORDER_PAGE_INCOMPLETE", 409)


async def _collect_batch(runtime, user, user_id, client, result, sources, query, secret, nonce,
                         keys, doc, context, authorize, counts, disconnected, comparisons):
    inspect = _inspector(user, result, sources, secret, keys)
    selected = inspect(doc, context)
    store.check(all(status in ("new", "update") for _, _, status in selected), "SOURCE_CHANGED", 409)
    fingerprint = store.sync_scope(context)
    bindings = [tuple(row[k] for k in IMMUTABLE) for row, _, _ in selected]
    details = await _verify_details(client, user, result, sources, query, secret, nonce, keys, selected, comparisons, True,
                                    allow_review=True, auto_precision=True)
    authorize()
    # A matching subset may be committed. A mismatch keeps the completion
    # watermark unchanged, and the unmatched order is never written.
    selected = inspect(doc, store.scope(runtime, user))
    store.check(all(status in ("new", "update") for _, _, status in selected), "SOURCE_CHANGED", 409)
    store.check(bindings == [tuple(row[k] for k in IMMUTABLE) for row, _, _ in selected],
                "ACCOUNT_SCOPE_CHANGED", 409)
    keys = [key for key, ok in zip(keys, details) if ok]
    if not keys:
        return doc["revision"]
    inspect = _inspector(user, result, sources, secret, keys)
    selected = [entry for entry, ok in zip(selected, details) if ok]
    details = [True] * len(selected)
    store.check(verified_batch(selected, details), "IDENTITY_HOLD", 409)
    expected = digest(selected)

    def apply(current, scope, stamp):
        # A dispatcher process may not see web-worker cache invalidation.
        # Refresh the local credential binding without a token or network call.
        store.check(runtime.TossOpenAPI(username=user).configured, "ORDER_AUTH_CHANGED", 409)
        store.check(store.sync_scope(scope) == fingerprint, "ACCOUNT_SCOPE_CHANGED", 409)
        return _commit_batch(current, scope, stamp, user_id, client, inspect, expected, details)

    if disconnected is not None:
        store.check(not await disconnected(), "DENIED", 403)
    # Serialize opt-out against the final authorization and write, never against network I/O.
    with settings.journal_schedule_lock(user):
        written = store.mutate_for_user(runtime, user, user_id, doc["revision"], apply, authorize)
    for _, _, status in selected:
        counts[status] += 1
        counts["review"] -= 1
    return written["revision"]
