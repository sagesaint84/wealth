"""Private journal, independent of portfolio balances and asset snapshots."""
from datetime import date, datetime, timezone
from decimal import Decimal
import hashlib
from pathlib import Path
import re
from uuid import uuid4

from app.services import user_manager
from app.services.user_identity import validate_user_id
from app.services.financial_json import financial_user_locks, read_financial_json, write_financial_json, journal_recovery_read_only
from app.services.portfolio import canonical_broker_account_identity, normalize_broker_account_no, read_portfolio_readonly

EMPTY = dict(schema_version=1, revision=1, plans=[], trades=[], updated_at=None)
COMMON = set("id user_id revision created_at updated_at owner account_id market code currency name sector memo method method_source".split())
PLAN = set("target_price stop_loss_price reason status".split())
PRIVATE = {"source", "sequence_key", "receipt_key", "account_binding"}
EXCLUSION = PRIVATE | set("id user_id owner account_id market currency code side order_day order_time excluded_at".split())
TRADE = PRIVATE | set("order_day order_time side quantity average_price amount commission tax filled_at settlement_day status_label plan_id".split())
METHODS = ("unknown", "general", "recurring")
STATUSES = ("관심", "계획", "보유", "종료", "보관")


class JournalError(Exception):
    def __init__(self, code="INVALID_INPUT", status=400):
        self.code, self.status = code, status
        super().__init__(code)


def check(ok, code="INVALID_INPUT", status=400):
    if not ok:
        raise JournalError(code, status)


def path_for(username):
    check(username and username.strip(" .") == username and re.fullmatch(r"[^/\\:\x00]+", username) and username not in (".", ".."), "DENIED", 403)
    root = Path(user_manager.USERS_DIR).resolve()
    path = root / username / "trade_journal.json"
    check(path.resolve() == path and not path.is_symlink(), "DENIED", 403)
    return path


def text(value, size=120, empty=False):
    check(isinstance(value, str) and len(value) <= size and (empty or value.strip())
          and not re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff]", value))
    return value


def positive_int(v):
    return type(v) is int and 0 < v < 2**53


def number(v, places=18):
    if v is not None:
        suffix = rf"(?:\.[0-9]{{1,{places}}})?" if places else ""
        check(isinstance(v, str) and re.fullmatch(r"[0-9]{1,20}" + suffix, v))


def validate_identity(r):
    validate_user_id(r["user_id"])
    check(re.fullmatch("[a-f0-9]{12}4[a-f0-9]{3}[89ab][a-f0-9]{15}", text(r["id"])))
    text(r["owner"])
    kr = r["market"] == "kr"
    check((r["market"], r["currency"]) in (("kr", "KRW"), ("us", "USD")))
    check(re.fullmatch(r"[0-9A-Z]{6}" if kr else r"[A-Z][A-Z0-9.-]{0,19}", text(r["code"])))
    if "source" in r:
        text(r["account_id"])
        for key in PRIVATE:
            check(re.fullmatch("[a-f0-9]{64}", text(r[key])))
        check(r["side"] in ("buy", "sell"))
        check(date.fromisoformat(text(r["order_day"])).isoformat() == r["order_day"])
        datetime.strptime(text(r["order_time"]), "%H:%M:%S")


def validate_row(r, plan):
    check(isinstance(r, dict) and set(r) == COMMON | (PLAN if plan else TRADE))
    validate_identity(r)
    check(positive_int(r["revision"]))
    for key in ("created_at", "updated_at"):
        check(datetime.fromisoformat(text(r[key], 40)).tzinfo)
    if plan and r["account_id"] is not None:
        text(r["account_id"])
    kr = r["market"] == "kr"
    for key in ("name", "sector"):
        text(r[key], empty=True)
    text(r["memo"], 2000, True)
    check(r["method"] in METHODS and r["method_source"] == method_source(r["method"]))
    if plan:
        text(r["name"])
        check(r["status"] in STATUSES)
        text(r["reason"], 2000, True)
        for key in ("target_price", "stop_loss_price"):
            number(r[key], 0 if kr else 4)
            check(r[key] is None or Decimal(r[key]) > 0)
    else:
        if r["settlement_day"] is not None:
            date.fromisoformat(text(r["settlement_day"]))
        if r["filled_at"] is not None:
            datetime.strptime(text(r["filled_at"]), "%Y-%m-%d %H:%M:%S")
        text(r["status_label"])
        for key in ("quantity", "average_price", "amount", "commission", "tax"):
            number(r[key])
        check(r["quantity"] is not None and Decimal(r["quantity"]) > 0)
        check(r["plan_id"] is None or re.fullmatch("[a-f0-9]{32}", text(r["plan_id"])))


def valid_link(p, t):
    return (all(p[k] == t[k] for k in ("owner", "market", "currency", "code"))
            and p["account_id"] in (None, t["account_id"]))


def sync_scope(context):
    # Persist a digest of the entire account/owner set, never the account numbers.
    rows = [(a.get("id"), a.get("owner"), binding(a))
            for a in context[2].get("accounts", []) if a.get("source") == "toss_api"]
    return hashlib.sha256(repr(sorted(rows, key=repr)).encode()).hexdigest()


def sync_day(value):
    check(date.fromisoformat(text(value, 10)).isoformat() == value)
    return date.fromisoformat(value)


def validate_sync(doc):
    states = doc.get("sync_progress", {})
    check(isinstance(states, dict) and states.keys() <= {"kr", "us"})
    history = doc.get("sync_scope_history", {})
    check(isinstance(history, dict) and history.keys() <= {"kr", "us"})
    check(all(isinstance(entries, list) for entries in history.values()))
    for state in [*states.values(), *(entry for entries in history.values() for entry in entries)]:
        check(set(state) == {"user_id", "scope", "provider_scope", "start", "through", "verified_at", "open_from"})
        validate_user_id(state["user_id"])
        for key in ("scope", "provider_scope"):
            check(re.fullmatch("[a-f0-9]{64}", text(state[key])))
        start = sync_day(state["start"])
        through = state["through"]
        if through is None:
            check(state["verified_at"] is None and state["open_from"] is None)
        else:
            check(start <= sync_day(through))
            check(datetime.fromisoformat(text(state["verified_at"], 40)).tzinfo)
            if state["open_from"] is not None:
                check(start <= sync_day(state["open_from"]) <= sync_day(through))
    replay = doc.get("sync_replay", {})
    check(isinstance(replay, dict) and replay.keys() <= {"kr", "us"})
    for orders in replay.values():
        check(isinstance(orders, dict))
        for source, day in orders.items():
            check(re.fullmatch("[a-f0-9]{64}", text(source)))
            sync_day(day)


def valid_document(doc):
    try:
        check(isinstance(doc, dict) and set(EMPTY) <= set(doc))
        check(positive_int(doc["schema_version"]) and doc["schema_version"] == 1 and positive_int(doc["revision"]))
        check(isinstance(doc["plans"], list) and isinstance(doc["trades"], list))
        check(isinstance(doc.get("excluded_orders", []), list))
        validate_sync(doc)
        if any(doc[k] != v for k, v in EMPTY.items()) or doc.get("excluded_orders"):
            check(doc["revision"] > 1)
            check(datetime.fromisoformat(text(doc["updated_at"], 40)).tzinfo)
        ids, sources, sequences, plans = set(), set(), set(), {}
        for collection in ("plans", "trades", "excluded_orders"):
            for row in doc.get(collection, []):
                if collection == "excluded_orders":
                    check(isinstance(row, dict) and set(row) == EXCLUSION)
                    validate_identity(row)
                    check(datetime.fromisoformat(text(row["excluded_at"], 40)).tzinfo)
                else:
                    validate_row(row, collection == "plans")
                check(row["id"] not in ids)
                ids.add(row["id"])
                if collection == "plans":
                    plans[row["id"]] = row
                else:
                    check(row["source"] not in sources and row["sequence_key"] not in sequences)
                    sequences.add(row["sequence_key"])
                    sources.add(row["source"])
                    if collection == "trades" and row["plan_id"] is not None:
                        check(valid_link(plans[row["plan_id"]], row))
        return True
    except (JournalError, KeyError, ValueError, TypeError, OverflowError):
        return False


def method_source(method):
    return "unknown" if method == "unknown" else "manual"


def binding(a):
    # The portfolio only keeps a suffix. This guards edits after re-linking,
    # never substitutes for a fresh provider account list when importing.
    if (a.get("source") != "toss_api" or canonical_broker_account_identity(a.get("broker"))
            != canonical_broker_account_identity("토스증권")):
        return None
    seq = a.get("account_key")
    number = normalize_broker_account_no(a.get("account_no"))
    if not isinstance(seq, str) or not seq.isdigit() or not re.fullmatch("[0-9]{4,}", number):
        return None
    return hashlib.sha256(f"toss:{seq}:{number[-4:]}".encode()).hexdigest()


def scope(runtime, username):
    data = read_portfolio_readonly(username)
    members = runtime.get_family_members(data)
    check(isinstance(members, list), "DENIED", 403)
    owners = [m for m in members if isinstance(m, str) and m.strip() and m != "모두" and members.count(m) == 1]
    accounts = {}
    rows = data.get("accounts", [])
    for a in rows:
        key = a.get("id")
        if not isinstance(key, str) or not key or sum(b.get("id") == key for b in rows) != 1:
            continue
        if a.get("owner") in owners:
            accounts[key] = dict(id=key, owner=a["owner"], label=label(a))
    seen = {}
    for account in accounts.values():
        label_key = account["label"]
        seen[label_key] = seen.get(label_key, 0) + 1
        if seen[label_key] > 1:
            account["label"] += f" · {seen[label_key]}"
    return owners, accounts, data


def label(a):
    name = str(a.get("name") or a.get("broker") or "계좌").strip()
    if re.fullmatch(r"토스증권 계좌 [0-9]+", name):
        return "토스증권"
    return re.sub(r"\d(?:[\d\s.-]*\d)?", "••", name)[:40]


def allowed(row, context):
    owners, accounts, data = context
    key = row["account_id"]
    if "account_binding" in row:
        if not row["account_binding"]:
            return False
        bound = [a for a in data.get("accounts", []) if binding(a) == row["account_binding"]]
        if len(bound) != 1 or bound[0].get("id") != key:
            return False
    return row["owner"] in owners and (key is None or accounts.get(key, {}).get("owner") == row["owner"])


def read(username, user_id):
    validate_user_id(user_id)
    doc = read_financial_json(path_for(username), default=EMPTY)
    check(all(r["user_id"] == user_id for kind in ("plans", "trades", "excluded_orders") for r in doc.get(kind, [])), "DENIED", 403)
    check(all(s["user_id"] == user_id for s in doc.get("sync_progress", {}).values()), "DENIED", 403)
    check(all(s["user_id"] == user_id for entries in doc.get("sync_scope_history", {}).values()
              for s in entries), "DENIED", 403)
    return doc


def rebind_progress(doc, user_id, scope_key, provider_key, start):
    active = doc.setdefault("sync_progress", {})
    history = doc.setdefault("sync_scope_history", {})
    for market in ("kr", "us"):
        prior = active.get(market)
        if prior and (prior["scope"], prior["provider_scope"]) == (scope_key, provider_key):
            continue
        previous = history.setdefault(market, [])
        matching = next((item for item in previous
                         if (item["scope"], item["provider_scope"]) == (scope_key, provider_key)), None)
        if matching is not None:
            previous.remove(matching)
        if prior is not None:
            previous.append(prior)
        active[market] = matching or {
            "user_id": user_id, "scope": scope_key, "provider_scope": provider_key,
            "start": start.isoformat(), "through": None, "verified_at": None, "open_from": None,
        }
    return []


def public(row, context):
    check(allowed(row, context), "DENIED", 403)
    result = {k: v for k, v in row.items() if k != "user_id" and k not in PRIVATE}
    result["account"] = context[1].get(row["account_id"], {}).get("label", "계좌 미지정")
    return result


def mutate(runtime, request, revision, operation):
    username, user_id = runtime.get_current_username(request), request.state.user_id
    def authorize():
        active = runtime._get_authenticated_user(request)
        check(active and active.get("id") == user_id and active.get("username") == username, "DENIED", 403)

    return mutate_for_user(runtime, username, user_id, revision, operation, authorize)


def mutate_for_user(runtime, username, user_id, revision, operation, authorize):
    # Both session and dispatcher callers must revalidate their own authority under lock.
    check(not journal_recovery_read_only(), "JOURNAL_RECOVERY_READ_ONLY", 409)
    check(positive_int(revision))
    path = path_for(username)
    with financial_user_locks(username, "portfolio.json", "trade_journal.json"):
        context = scope(runtime, username)
        doc = read(username, user_id)
        check(doc["revision"] == revision, "CONFLICT", 409)
        authorize()
        stamp = datetime.now(timezone.utc).isoformat()
        result = operation(doc, context, stamp)
        doc.update(revision=revision + 1, updated_at=stamp)
        authorize()
        write_financial_json(path, doc)
        check(read(username, user_id) == doc, "WRITE_UNVERIFIED", 503)
        return {"revision": doc["revision"], "ids": result, "persisted": True}


def remove(runtime, request, collection, payload):
    check(set(payload) == {"ids", "journal_revision"} and collection in ("trades", "excluded_orders"))
    ids = payload["ids"]
    check(isinstance(ids, list) and ids and
          all(isinstance(i, str) and len(i) == 32 for i in ids) and len(set(ids)) == len(ids))
    targets = set(ids)

    def apply(doc, context, stamp):
        rows = doc.get(collection, [])
        selected = [r for r in rows if r["id"] in targets]
        check(len(selected) == len(ids) and all(allowed(r, context) for r in selected), "DENIED", 403)
        if collection == "trades":
            excluded = doc.setdefault("excluded_orders", [])
            for r in selected:
                excluded.append({**{k: r[k] for k in EXCLUSION - {"excluded_at"}}, "excluded_at": stamp})
        else:
            replay = doc.setdefault("sync_replay", {})
            for r in selected:
                replay.setdefault(r["market"], {})[r["source"]] = r["order_day"]
        doc[collection] = [r for r in rows if r["id"] not in targets]
        return ids

    return mutate(runtime, request, payload["journal_revision"], apply)


def edit(runtime, request, collection, key, payload):
    user_id = request.state.user_id
    plan = collection == "plans"
    fields = {"memo", "method"} | (PLAN if plan else {"plan_id"})
    if plan and (not key or "owner" in payload or "account_id" in payload):
        fields |= {"owner", "account_id"}
    if not key:
        check(plan)
        fields |= {"market", "currency", "code", "name", "sector"}
    check(set(payload) == fields | {"journal_revision", "revision"})
    changes = {k: payload[k] for k in fields}
    changes["method_source"] = method_source(changes["method"])

    def apply(doc, context, stamp):
        if key:
            row = next((r for r in doc[collection] if r["id"] == key), None)
            check(row and allowed(row, context), "DENIED", 403)
            check(positive_int(payload["revision"]) and payload["revision"] == row["revision"], "CONFLICT", 409)
            row.update(revision=row["revision"] + 1, updated_at=stamp)
        else:
            check(type(payload["revision"]) is int and payload["revision"] == 0)
            row = dict(id=uuid4().hex, user_id=user_id, revision=1, created_at=stamp, updated_at=stamp)
            doc[collection].append(row)
        row.update(changes)
        validate_row(row, plan)
        check(allowed(row, context), "DENIED", 403)
        if plan and key:
            check(all(valid_link(row, t) for t in doc["trades"] if t["plan_id"] == key), "PLAN_MISMATCH", 409)
        if not plan and row["plan_id"] is not None:
            check(any(p["id"] == row["plan_id"] and allowed(p, context) and valid_link(p, row)
                      for p in doc["plans"]), "PLAN_MISMATCH", 409)
        return [row["id"]]

    return mutate(runtime, request, payload["journal_revision"], apply)
