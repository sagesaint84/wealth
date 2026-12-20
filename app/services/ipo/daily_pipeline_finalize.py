"""Finalize the IPO snapshot, user actions and notification summary."""
from __future__ import annotations
from typing import Any

def finalize_pipeline(ipos, market_only, market_only_touched_ids, user_side_effects, username, target_date_str, notifier, dry_run, market_schedule_rows_synced, market, sources_status, services):
    # 7. Canonical feature calculation & 8. Score calculation.
    # An interactive market-only refresh must not churn every historical score;
    # recalculate only rows actually touched by the current schedule fetch.
    score_targets = ipos if not market_only else [
        ipo for ipo in ipos
        if str(ipo.get("ipo_id") or "").strip() in market_only_touched_ids
    ]
    for ipo in score_targets:
        score_res = services.calculate_wealth_ipo_score(ipo, ipos)
        ipo["score"] = score_res

    # 9. Untouched application freeze (only for closed subscriptions).
    # This is a daily-pipeline domain action, never a market-only refresh action.
    frozen_count = 0
    if user_side_effects and not market_only:
        for ipo in ipos:
            ipo_id = ipo.get("ipo_id")
            sub_end = ipo.get("subscription_end")
            if ipo_id and sub_end and sub_end < target_date_str:
                try:
                    frozen = services.freeze_untouched_ipo_application(username=username, ipo_id=ipo_id)
                    if frozen:
                        frozen_count += 1
                except Exception as e:
                    services.logger.warning("Failed to freeze untouched app for %s: %s", ipo_id, e)

    # 10. Schedule / score change detection & 11. Notification candidates
    notifications: list[dict[str, Any]] = []
    if user_side_effects and not market_only:
        apps = services.get_user_applications(username=username)
        notif = notifier or services.IpoTelegramNotifier(username=username)
        notifications = notif.check_and_notify_events(
            ipos,
            applications=apps,
            target_date_str=target_date_str,
            dry_run=dry_run,
        )

    # 12. Atomic market save (only if we have market store)
    # A failed or unexpectedly empty routine schedule refresh must not
    # touch an already-populated snapshot merely by updating its timestamp.
    if market_only and not market_schedule_rows_synced:
        return {
            "status": "preserved",
            "target_date": target_date_str,
            "dry_run": dry_run,
            "market_only": True,
            "sources": sources_status,
            "total_ipos": len(ipos),
            "frozen_applications_count": 0,
            "notifications_sent_count": 0,
            "notifications_sent": [],
        }
    market["updated_at"] = services.datetime.now().astimezone().isoformat()
    market["ipos"] = ipos
    services.write_market_store(market)

    # 13. Return summary
    return {
        "status": "ok",
        "target_date": target_date_str,
        "dry_run": dry_run,
        "market_only": market_only,
        "user_side_effects": bool(user_side_effects and not market_only),
        "sources": sources_status,
        "total_ipos": len(ipos),
        "frozen_applications_count": frozen_count,
        "notifications_sent_count": len(notifications),
        "notifications_sent": notifications,
    }
