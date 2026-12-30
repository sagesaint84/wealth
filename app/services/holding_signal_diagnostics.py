"""Explainable read-only diagnostics over completed holding sessions."""
import math
from app.services.holding_signal_scores import BUY_EVENTS, SELL_EVENTS


def diagnostics(history, days, bars, benchmark=None):
    if not history:
        return {}
    day = history[0]
    events = set(day.get("events") or ())
    buy, sell = sorted(events & BUY_EVENTS), sorted(events & SELL_EVENTS)
    conflict = {"state": "mixed" if buy and sell else "buy" if buy else "sell" if sell else "neutral",
                "buy": buy, "sell": sell}
    atr = (day.get("indicators") or {}).get("atr14")
    close = day.get("close")
    risk = {"status": "unavailable"}
    if type(atr) in (int, float) and math.isfinite(atr) and atr >= 0 and close and close > 0:
        pct = atr / close * 100
        risk = {"status": "ok", "atr": atr, "atr_pct": round(pct, 2),
                "level": "high" if pct >= 4 else "medium" if pct >= 2 else "low"}
    relative = {"status": "unavailable"}
    if benchmark:
        prices = benchmark.get("closes", {})
        values = {}
        for n in (20, 60):
            if len(days) <= n:
                continue
            first, last = days[-n-1], days[-1]
            a, b = prices.get(first), prices.get(last)
            if not all(type(v) in (int, float) and math.isfinite(v) and v > 0 for v in (a,b)):
                continue
            own = bars[last]["close"] / bars[first]["close"] - 1
            index = b / a - 1
            values[str(n)] = {"holding_pct": round(own*100, 2), "index_pct": round(index*100, 2),
                              "difference_pp": round((own-index)*100, 2)}
        if values:
            relative = {"status": "ok", "label": benchmark["label"], "values": values,
                        "basis": "종목 조정종가와 가격지수 비교"}
    positions = {d:i for i,d in enumerate(days)}
    history_rows = []
    for signal in history:
        codes = set(signal.get("events") or ())
        for side, allowed in (("buy", BUY_EVENTS), ("sell", SELL_EVENTS)):
            selected = sorted(codes & allowed)
            if not selected:
                continue
            i = positions[signal["date"]]
            outcomes = {}
            for horizon in (1, 5, 20):
                if i + horizon < len(days):
                    change = (bars[days[i+horizon]]["close"] / bars[days[i]]["close"] - 1)*100
                    aligned = change if side == "buy" else -change
                    opposite = SELL_EVENTS if side == "buy" else BUY_EVENTS
                    opposite_dates = [h["date"] for h in history
                                      if i < positions[h["date"]] <= i+horizon
                                      and set(h.get("events") or ()) & opposite]
                    outcomes[str(horizon)] = {"change_pct": round(change, 2),
                        "state": "maintained" if aligned > 0 else "failed" if aligned < 0 else "flat",
                        "opposite_signal_date": min(opposite_dates, key=positions.get) if opposite_dates else None}
            history_rows.append({"date": signal["date"], "side": side, "events": selected, "outcomes": outcomes})
    return {"conflict": conflict, "risk": risk, "relative": relative, "history": history_rows}
