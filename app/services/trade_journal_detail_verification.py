"""Verify selected order details and determine the automatic collection range."""
from collections import Counter
from datetime import date
from decimal import Decimal
import logging
from urllib.parse import quote

from app.services import trade_journal_store as store
from app.services.portfolio import normalize_broker_account_no
from app.services.toss_order_history import (
    OrderReadError, brokerage_accounts, detail_differences, order_selection_key,
    valid_execution_fields, _mapped_accounts, _project, _read, _selection_fields,
)
from app.services.trade_journal_tickets import digest
from app.services.trade_journal_precision import (
    PRECISION_VALUE_FIELDS, _positive_execution_values, _precision_values_match,
    _execution_value_comparison, _value_only_difference,
)
from app.services.trade_journal_candidates import classify


def _detail_changed(confirm, reason):
    # One warning at the first mismatch. Only internal labels may reach this log.
    logging.getLogger("app.services.trade_journal_import").warning("ORDER_DETAIL_CHANGED stage=%s fields=%s",
                                        "confirm" if confirm else "preview", reason)
    error = store.JournalError("ORDER_DETAIL_CHANGED", 409)
    error.detail_fields = reason
    raise error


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
                for field in ("commission", "tax"):
                    if values[field] is None:
                        values[field] = by_key[key][field]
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
