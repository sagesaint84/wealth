"""Private journal, independent of portfolio balances and asset snapshots."""
from datetime import date, datetime, timezone
from decimal import Decimal
import hashlib
from pathlib import Path
import re
from uuid import uuid4

from app.services import user_manager
from app.services.user_identity import validate_user_id
from app.services.financial_json import financial_user_locks, read_financial_json, write_financial_json
from app.services.portfolio import canonical_broker_account_identity, normalize_broker_account_no, read_portfolio_readonly

EMPTY = dict(schema_version=1, revision=1, plans=[], trades=[], updated_at=None)
COMMON = set("id user_id revision created_at updated_at owner account_id market code currency name sector memo method method_source".split())
PLAN = set("target_price stop_loss_price reason status".split())
PRIVATE = {"source", "sequence_key", "receipt_key", "account_binding"}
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


def validate_row(r, plan):
    check(isinstance(r, dict) and set(r) == COMMON | (PLAN if plan else TRADE))
    validate_user_id(r["user_id"])
    check(re.fullmatch("[a-f0-9]{12}4[a-f0-9]{3}[89ab][a-f0-9]{15}", text(r["id"])) and positive_int(r["revision"]))
    for key in ("created_at", "updated_at"):
        check(datetime.fromisoformat(text(r[key], 40)).tzinfo)
    text(r["owner"])
    if r["account_id"] is not None or not plan:
        text(r["account_id"])
    kr = r["market"] == "kr"
    check((r["market"], r["currency"]) in (("kr", "KRW"), ("us", "USD")))
    check(re.fullmatch(r"[0-9A-Z]{6}" if kr else r"[A-Z][A-Z0-9.-]{0,19}", text(r["code"])))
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
        for key in PRIVATE:
            check(re.fullmatch("[a-f0-9]{64}", text(r[key])))
        check(r["side"] in ("buy", "sell"))
        check(date.fromisoformat(text(r["order_day"])).isoformat() == r["order_day"])
        datetime.strptime(text(r["order_time"]), "%H:%M:%S")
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


def valid_document(doc):
    try:
        check(isinstance(doc, dict) and set(doc) == set(EMPTY))
        check(positive_int(doc["schema_version"]) and doc["schema_version"] == 1 and positive_int(doc["revision"]))
        check(isinstance(doc["plans"], list) and isinstance(doc["trades"], list))
        if doc != EMPTY:
            check(doc["revision"] > 1)
            check(datetime.fromisoformat(text(doc["updated_at"], 40)).tzinfo)
        ids, sources, sequences, plans = set(), set(), set(), {}
        for collection in ("plans", "trades"):
            for row in doc[collection]:
                validate_row(row, collection == "plans")
                check(row["id"] not in ids)
                ids.add(row["id"])
                if collection == "plans":
                    plans[row["id"]] = row
                else:
                    check(row["source"] not in sources and row["sequence_key"] not in sequences)
                    sequences.add(row["sequence_key"])
                    sources.add(row["source"])
                    if row["plan_id"] is not None:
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
    check(all(r["user_id"] == user_id for kind in ("plans", "trades") for r in doc[kind]), "DENIED", 403)
    return doc


def public(row, context):
    check(allowed(row, context), "DENIED", 403)
    result = {k: v for k, v in row.items() if k != "user_id" and k not in PRIVATE}
    result["account"] = context[1].get(row["account_id"], {}).get("label", "계좌 미지정")
    return result


def mutate(runtime, request, revision, operation):
    username, user_id = runtime.get_current_username(request), request.state.user_id
    check(positive_int(revision))
    path = path_for(username)
    with financial_user_locks(username, "portfolio.json", "trade_journal.json"):
        context = scope(runtime, username)
        doc = read(username, user_id)
        check(doc["revision"] == revision, "CONFLICT", 409)
        active = runtime._get_authenticated_user(request)
        check(active and active.get("id") == user_id and active.get("username") == username, "DENIED", 403)
        stamp = datetime.now(timezone.utc).isoformat()
        result = operation(doc, context, stamp)
        doc.update(revision=revision + 1, updated_at=stamp)
        write_financial_json(path, doc)
        check(read(username, user_id) == doc, "WRITE_UNVERIFIED", 503)
        return {"revision": doc["revision"], "ids": result, "persisted": True}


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
