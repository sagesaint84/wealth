"""Shared date window and result summaries for linked financial imports."""
from datetime import date, timedelta

LOOKBACK_DAYS = 7


def collection_window(today: date) -> tuple[date, date]:
    """Inclusive window for recurring imports. Older gaps require manual backfill."""
    return today - timedelta(days=LOOKBACK_DAYS - 1), today


def summarize_collection(providers: dict) -> dict:
    """Summarize counts without exposing provider payloads or account identities."""
    pnl = income = 0
    needs_review = False
    attempted = False
    for result in providers.values():
        attempted |= result.get("status") != "skipped"
        pnl += result.get("imported", 0) + result.get("pnl", 0)
        income += result.get("income", 0)
        needs_review |= bool(result.get("failed") or result.get("review")
                             or result.get("status") in ("partial", "paused", "failed"))
    return {"status": "partial" if needs_review else "success" if attempted else "skipped",
            "pnl": pnl, "income": income}


async def run_linked_collectors(collectors, runtime, username, user_id, today, *, provider=None):
    """Run only the selected providers and preserve independent results on failure."""
    results = {}
    for name, collect in collectors.items():
        if provider is not None and name != provider:
            continue
        try:
            result = await collect(runtime, username, user_id, today)
            if result.get("failed") or result.get("review"):
                if result.get("status") != "failed":
                    result = {**result, "status": "partial"}
            results[name] = result
        except Exception:
            # Provider exceptions may contain account details or credentials.
            results[name] = {"status": "failed", "failed": 1}
    return {"status": summarize_collection(results)["status"], "providers": results}
