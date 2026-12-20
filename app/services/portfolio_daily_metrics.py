"""Dashboard holding price changes and owner-specific record comparison."""

from typing import Any, Callable


def build_daily_metrics(data, enriched, existing_records, today_str, fx_rates, to_number: Callable[..., float]):
    # 2. 보유종목의 표시용 1D 등락 금액 합산 계산. This value has no
    # prior-session gate and therefore is not canonical dashboard price P/L.
    holding_day_gain = 0.0
    for h in enriched:
        val = h["market_value_krw"]
        r = h.get("day_change_rate") or 0.0
        if r != 0 and (100 + r) > 0:
            holding_day_gain += val * (r / (100 + r))

    # Reuse the canonical stock-record calculator and its per-instrument
    # session provenance. Record-to-record valuation change remains separate:
    # it may include quantity changes, trades, or FX translation.
    from app.services.asset_records import build_stock_record_from_holdings

    account_owner = {
        str(account.get("id")): str(account.get("owner") or "모두")
        for account in data.get("accounts", [])
        if account.get("id")
    }
    target_owners = ["모두"]
    for account in data.get("accounts", []):
        owner_name = str(account.get("owner") or "모두").strip()
        if owner_name and owner_name != "모두" and owner_name not in target_owners:
            target_owners.append(owner_name)
    for holding in data.get("holdings", []):
        owner_name = str(holding.get("owner") or "").strip()
        if owner_name and owner_name != "모두" and owner_name not in target_owners:
            target_owners.append(owner_name)

    daily_metrics_by_owner: dict[str, dict[str, Any]] = {}
    for owner_name in target_owners:
        owner_holdings = (
            enriched
            if owner_name == "모두"
            else [
                holding
                for holding in enriched
                if str(holding.get("owner") or "").strip() == owner_name
                or account_owner.get(str(holding.get("account_id"))) == owner_name
            ]
        )
        prior_records = [
            record
            for record in existing_records
            if (record.get("owner") or "모두") == owner_name
            and record.get("date")
            and record.get("date") < today_str
        ]
        prior_records.sort(key=lambda record: str(record.get("date") or ""))
        prior_record = prior_records[-1] if prior_records else None
        prior_sessions = (
            prior_record.get("holdings_session")
            if prior_record and isinstance(prior_record.get("holdings_session"), dict)
            else {}
        )
        canonical = build_stock_record_from_holdings(
            owner_holdings,
            owner=owner_name,
            today=today_str,
            fx_rates=fx_rates,
            prev_session_map=prior_sessions,
        )

        provenance_count = 0
        for holding in owner_holdings:
            code = str(holding.get("code") or "").strip().upper()
            currency = str(holding.get("currency") or "KRW").upper()
            key = f"{currency}:{code}" if code else ""
            current_session = holding.get("record_day_change_as_of") or holding.get("day_change_as_of")
            if key and key in prior_sessions and current_session:
                provenance_count += 1
        if not owner_holdings or provenance_count == len(owner_holdings):
            price_profit_status = "complete"
        elif provenance_count > 0:
            price_profit_status = "partial"
        else:
            price_profit_status = "unavailable"

        current_owner_value = sum(to_number(item.get("market_value_krw")) for item in owner_holdings)
        previous_owner_value = to_number(prior_record.get("total_value_krw")) if prior_record else 0.0
        record_change = (
            current_owner_value - previous_owner_value if previous_owner_value > 0 else None
        )
        record_change_rate = (
            record_change / previous_owner_value * 100
            if record_change is not None and previous_owner_value > 0
            else None
        )
        owner_holding_day_gain = 0.0
        for item in owner_holdings:
            display_rate = to_number(item.get("day_change_rate"))
            if display_rate != 0 and 100 + display_rate > 0:
                owner_holding_day_gain += (
                    to_number(item.get("market_value_krw"))
                    * display_rate
                    / (100 + display_rate)
                )
        daily_metrics_by_owner[owner_name] = {
            "date": prior_record.get("date") if prior_record else None,
            "value_krw": previous_owner_value if previous_owner_value > 0 else None,
            "day_profit_krw": (
                canonical.get("day_profit_krw")
                if price_profit_status != "unavailable"
                else None
            ),
            "price_profit_status": price_profit_status,
            "record_change_krw": record_change,
            "record_change_rate": record_change_rate,
            # Backward-compatible aliases retain record-change semantics.
            "change_krw": record_change,
            "change_rate": record_change_rate,
            "holding_day_gain": owner_holding_day_gain,
        }

    return holding_day_gain, daily_metrics_by_owner
