"""Collect verified realized P/L for previously linked broker accounts."""
from datetime import datetime

from app.services.automation.financial_collection import collection_window, run_linked_collectors


async def collect_mapped_realized(runtime, username, user_id, today):
    counts = dict(status="skipped", imported=0, already_imported=0, review=0, failed=0)
    if runtime.is_test_mode() or not user_id:
        return counts
    client = runtime.NhPlugOpenAPI(username=username)
    if not client.configured or client.is_mock:
        return counts
    mapping = runtime._read_nh_mapping(username)
    if not mapping:
        return counts
    for source in await client._accounts():
        number = str(source.get("acct_no") or source.get("act_no") or "").strip()
        if not number:
            continue
        key = runtime.compute_nh_account_key(number)
        destination_id = mapping.get(key)
        if not destination_id:
            continue
        counts["status"] = "success"
        for market in ("kr", "us"):
            try:
                act_no, label = await runtime._resolve_nh_source_account(client, key)
                destination = runtime._nh_destination(username, destination_id, key, act_no)
                rows, fetched_key, _ = await client.fetch_realized_profit(
                    act_no=act_no, market=market,
                    from_date=collection_window(today)[0].isoformat(), to_date=today.isoformat())
                if fetched_key != key:
                    counts["review"] += 1
                    continue
                feed = runtime.build_nh_realized_feed(rows, market=market, source_account_key=key,
                    source_account_label=label, user_id=str(user_id))
                selected = [{"row": row, "selection_token": token}
                    for row, token in zip(feed["rows"], feed["selection_tokens"])]
                if not selected:
                    continue
                # Revalidate ownership and duplicate classification under the import lock.
                with runtime._NH_IMPORT_LOCK, runtime.financial_user_locks(username, 'realized_pnl_records.json'):
                    from app.services.user_manager import get_user_by_name
                    from app.services.update_permissions import active_account
                    user = get_user_by_name(username)
                    if not active_account(user) or str(user.get("id")) != str(user_id):
                        counts["review"] += 1
                        continue
                    if not runtime._assert_nh_mapping_compatible(username, key, destination_id):
                        counts["review"] += 1
                        continue
                    destination = runtime._nh_destination(username, destination_id, key, act_no)
                    current = runtime._read_nh_pnl_records_strict(username)
                    result = runtime.preview_nh_realized_selection(selected, destination, current,
                        user_id=str(user_id), source_account_key=key, source_account_label=label, market=market)
                    already = [item for item in result["items"] if item["status"] == "ALREADY_IMPORTED"]
                    if already and not runtime._nh_imported_items_match_destination(
                            {"items": already}, current, key, destination_id):
                        counts["review"] += len(selected)
                        continue
                    for item in result["items"]:
                        if item["status"] == "ALREADY_IMPORTED":
                            counts["already_imported"] += 1
                        elif item["status"] == "NEW":
                            candidate = dict(item["candidate"])
                            candidate.update(source="nh", source_fingerprint=item["fingerprint"],
                                source_account_key=key, source_account_label=label,
                                source_account_scope=f"nh:{key}", source_scope_verified=True,
                                account_id=destination_id, destination_account_id=destination_id,
                                imported_at=datetime.now().astimezone().isoformat(),
                                source_meta={"market": market, "country": candidate.get("country"),
                                             "classification": candidate.get("classification")})
                            runtime.create_pnl_record(candidate, username=username)
                            counts["imported"] += 1
                        else:
                            counts["review"] += 1
            except Exception:
                # Preserve successful writes; never include provider payloads in errors.
                counts["failed"] += 1
    return counts


async def collect_kis_realized(runtime, username, user_id, today):
    counts = dict(status="skipped", imported=0, already_imported=0, review=0, failed=0)
    if runtime.is_test_mode() or not user_id:
        return counts
    client = runtime.KISOpenAPI(username=username)
    if not client.configured or client.is_virtual:
        return counts
    key = client.get_source_account_key()
    destination_id = runtime._read_kis_mapping(username).get(key) if key else None
    if not destination_id:
        return counts
    label = client.get_masked_account()
    cano, product = client._parse_account_no()
    if not cano:
        counts["review"] += 1
        return counts
    counts["status"] = "success"
    for market in ("kr", "us"):
        try:
            destination = runtime._require_realized_destination(username, "kis", destination_id,
                provider_account_identity=f"{cano}{product}", mapped_destination_account_id=destination_id)
            rows, fetched_key, _ = await client.fetch_realized_profit(market=market,
                from_date=collection_window(today)[0].isoformat(), to_date=today.isoformat())
            if fetched_key != key:
                counts["review"] += 1
                continue
            feed = runtime.build_kis_realized_feed_response(market=market,
                from_date=collection_window(today)[0].isoformat(), to_date=today.isoformat(),
                rows_raw=rows, source_account_key=key, source_account_label=label, user_id=str(user_id))
            selected = [{"row": row, "selection_token": token}
                        for row, token in zip(feed["rows"], feed["selection_tokens"])]
            if not selected:
                continue
            with runtime._KIS_IMPORT_LOCK, runtime.financial_user_locks(username, 'realized_pnl_records.json'):
                from app.services.user_manager import get_user_by_name
                from app.services.update_permissions import active_account
                user = get_user_by_name(username)
                if (not active_account(user) or str(user.get("id")) != str(user_id)
                        or client.get_source_account_key() != key
                        or not runtime._assert_kis_mapping_compatible(username, key, destination_id)):
                    counts["review"] += len(selected)
                    continue
                destination = runtime._require_realized_destination(username, "kis", destination_id,
                    provider_account_identity=f"{cano}{product}", mapped_destination_account_id=destination_id)
                existing = runtime.read_pnl_records_readonly(username=username)
                if any(r.get("source") == "kis" and r.get("source_account_key") == key
                       and str(r.get("destination_account_id") or r.get("account_id") or "") != destination_id
                       for r in existing):
                    counts["review"] += len(selected)
                    continue
                result = runtime.preview_kis_realized_selection(selected_items=selected,
                    destination_account=destination, existing_records=existing, user_id=str(user_id),
                    source_account_key=key, source_account_label=label, market=market)
                for item in result["items"]:
                    if item["status"] == "ALREADY_IMPORTED":
                        counts["already_imported"] += 1
                    elif item["status"] == "NEW":
                        candidate = dict(item["candidate"])
                        candidate.update(source="kis", source_fingerprint=item["fingerprint"],
                            source_account_key=key, source_account_label=label,
                            source_account_scope=f"kis:{key}", source_scope_verified=True,
                            account_id=destination_id, destination_account_id=destination_id,
                            imported_at=datetime.now().astimezone().isoformat())
                        runtime.create_pnl_record(candidate, username=username)
                        counts["imported"] += 1
                    else:
                        counts["review"] += 1
        except Exception:
            counts["failed"] += 1
    return counts


async def collect_single_broker_realized(runtime, username, user_id, today, provider):
    """Collect only a previously linked KB or Kiwoom account."""
    counts = dict(status="skipped", imported=0, already_imported=0, review=0, failed=0)
    if runtime.is_test_mode() or not user_id:
        return counts
    kiwoom = provider == "kiwoom"
    if provider not in ("kiwoom", "kb"):
        return counts
    client = runtime.KiwoomOpenAPI(username=username) if kiwoom else runtime.KBOpenAPI(username=username)
    if not (client.configured if kiwoom else client.realized_configured):
        return counts
    if kiwoom:
        account_no, key, label = await client.get_realized_source_account_context()
    else:
        key, label = client.get_realized_source_account_state()
    mapping = getattr(runtime, f"_read_{provider}_mapping")(username)
    destination_id = mapping.get(key)
    if not key or not destination_id:
        return counts
    counts["status"] = "success"
    for market in (("kr", "us") if kiwoom else ("kr",)):
        try:
            start, end = collection_window(today)
            if kiwoom:
                rows, fetched_key, _ = await client.fetch_realized_profit(
                    market=market, from_date=start.isoformat(), to_date=end.isoformat())
            else:
                rows, fetched_key, _ = await client.fetch_domestic_realized_pnl(
                    from_date=start.isoformat(), to_date=end.isoformat())
            if fetched_key != key:
                counts["review"] += 1
                continue
            feed = getattr(runtime, f"build_{provider}_realized_feed")(
                rows, market=market, source_account_key=key, source_account_label=label, user_id=str(user_id))
            selected = [{"row": row, "selection_token": token}
                        for row, token in zip(feed["rows"], feed["selection_tokens"])]
            if not selected:
                continue
            lock = runtime._KIWOOM_IMPORT_LOCK if kiwoom else runtime._KB_IMPORT_LOCK
            with lock, runtime.financial_user_locks(username, 'realized_pnl_records.json'):
                from app.services.user_manager import get_user_by_name
                from app.services.update_permissions import active_account
                user = get_user_by_name(username)
                if not active_account(user) or str(user.get("id")) != str(user_id):
                    counts["review"] += len(selected)
                    continue
                if not getattr(runtime, f"_assert_{provider}_mapping_compatible")(username, key, destination_id):
                    counts["review"] += len(selected)
                    continue
                if kiwoom:
                    destination = runtime._kiwoom_destination(username, destination_id, key, account_no)
                else:
                    destination = runtime._kb_destination(username, destination_id, key)
                current = getattr(runtime, f"_read_{provider}_pnl_records_strict")(username)
                getattr(runtime, f"_assert_{provider}_source_records_destination")(current, key, destination_id)
                result = getattr(runtime, f"preview_{provider}_realized_selection")(
                    selected, destination, current, user_id=str(user_id), source_account_key=key,
                    source_account_label=label, market=market)
                result = runtime._apply_broker_import_preferences(result, selected)
                already = [item for item in result["items"] if item["status"] == "ALREADY_IMPORTED"]
                if already and not getattr(runtime, f"_{provider}_imported_items_match_destination")(
                        {"items": already}, current, key, destination_id):
                    counts["review"] += len(selected)
                    continue
                for item in result["items"]:
                    if item["status"] == "ALREADY_IMPORTED":
                        counts["already_imported"] += 1
                    elif item["status"] == "NEW":
                        candidate = dict(item["candidate"])
                        candidate.update(source=provider, source_fingerprint=item["fingerprint"],
                            source_account_key=key, source_account_label=label,
                            source_account_scope=f"{provider}:{key}", source_scope_verified=False,
                            account_id=destination_id, destination_account_id=destination_id,
                            imported_at=datetime.now().astimezone().isoformat())
                        runtime.create_pnl_record(candidate, username=username)
                        counts["imported"] += 1
                    else:
                        counts["review"] += 1
        except Exception:
            counts["failed"] += 1
    return counts


async def refresh_mapped_realized(username, today, *, provider=None, pnl=True, income=True):
    """Best-effort entry point for close and authenticated account sync."""
    from app import main as runtime
    from app.services.user_manager import get_user_by_name
    from app.services.update_permissions import active_account
    user = get_user_by_name(username)
    if not user or not active_account(user) or not user.get("id") or runtime.is_test_mode():
        return {"status": "skipped"}
    if provider not in (None, "nh", "kis", "toss", "kiwoom", "kb"):
        return {"status": "skipped"}
    from app.services.automation.toss_income import collect_toss_wts
    from functools import partial
    collectors = {}
    if pnl:
        collectors.update(nh=collect_mapped_realized, kis=collect_kis_realized)
        collectors.update(kiwoom=partial(collect_single_broker_realized, provider="kiwoom"),
                          kb=partial(collect_single_broker_realized, provider="kb"))
    kinds = tuple(kind for kind, enabled in (("pnl", pnl), ("income", income)) if enabled)
    if kinds:
        collectors["toss"] = partial(collect_toss_wts, kinds=kinds)
    return await run_linked_collectors(collectors, runtime, username, user["id"], today, provider=provider)
