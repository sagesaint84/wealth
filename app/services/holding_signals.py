"""Read-only SMA events over complete, adjusted exchange sessions."""
import asyncio
import math
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache

from app.services.holding_signal_scores import signal_scores
from app.services.holding_chart_patterns import PATTERN_LABELS, detect_chart_patterns
from app.services.holding_extra_indicators import INDICATOR_LABELS, extra_indicators
from app.services.holding_divergences import DIVERGENCE_LABELS, detect_divergences


@lru_cache(maxsize=4)
def exchange_calendar(name):
    import exchange_calendars
    return exchange_calendars.get_calendar(name)


def technical_signals(days, closes, candles, *, history_limit=10):
    """Recent completed sessions. The existing SMA events remain API compatible."""
    history = []
    gains = losses = 0.0
    fast = slow = closes[0]
    signal = None
    previous = {}
    oscillators = []
    for i, price in enumerate(closes):
        events = []
        values = {}
        if i:
            change = price - closes[i-1]
            gain, loss = max(change, 0), max(-change, 0)
            if i <= 14:
                gains += gain
                losses += loss
            else:
                gains = gains * 13 / 14 + gain
                losses = losses * 13 / 14 + loss
            if i >= 14:
                rsi = 100 * gains / (gains + losses) if gains + losses else 50
                if "rsi" in previous:
                    values["previous_rsi"] = round(previous["rsi"], 2)
                values["rsi"] = round(rsi, 2)
                if previous.get("rsi", 30) < 30 <= rsi:
                    events.append("RSI_RECOVERY")
                if previous.get("rsi", 70) > 70 >= rsi:
                    events.append("RSI_COOLING")
                previous["rsi"] = rsi
        fast += (price - fast) * 2 / 13
        slow += (price - slow) * 2 / 27
        macd = fast - slow
        if i >= 25:
            signal = macd if signal is None else signal + (macd - signal) * 2 / 10
            if i >= 33:
                values.update(macd=round(macd, 4), signal=round(signal, 4))
                diff = macd - signal
                if previous.get("diff", 0) <= 0 < diff and i > 33:
                    events.append("MACD_UP")
                if previous.get("diff", 0) >= 0 > diff and i > 33:
                    events.append("MACD_DOWN")
                previous["diff"] = diff
        for window in (20, 50):
            if i < window:
                continue
            average = sum(closes[i-window+1:i+1]) / window
            before = sum(closes[i-window:i]) / window
            values[f"sma{window}"] = round(average, 4)
            if closes[i-1] <= before and price > average:
                events.append(f"SMA{window}_RECOVERY")
            if closes[i-1] >= before and price < average:
                events.append(f"SMA{window}_BREAKDOWN")
        if i >= 50:
            difference = sum(closes[i-19:i+1]) / 20 - sum(closes[i-49:i+1]) / 50
            if previous.get("cross", 0) <= 0 < difference and i > 50:
                events.append("GOLDEN_CROSS")
            if previous.get("cross", 0) >= 0 > difference and i > 50:
                events.append("DEAD_CROSS")
            previous["cross"] = difference
        if i >= 20:
            bars = [candles[d] for d in days[i-20:i]]
            for field, fn, key, event in (("high", max, "high20", "HIGH20"),
                                          ("low", min, "low20", "LOW20")):
                prices = [bar.get(field) for bar in bars]
                if all(isinstance(v, (int, float)) and math.isfinite(v) and v > 0 for v in prices):
                    boundary = fn(prices)
                    values[key] = round(boundary, 4)
                    crossed = price > boundary if field == "high" else price < boundary
                    if crossed and not previous.get(event):
                        events.append(event)
                    previous[event] = crossed
            volumes = [bar.get("volume") for bar in bars]
            volume = candles[days[i]].get("volume")
            if all(isinstance(v, (int, float)) and math.isfinite(v) and v >= 0 for v in [*volumes, volume]) and sum(volumes):
                values["volume_ratio"] = round(volume * 20 / sum(volumes), 2)
        oscillators.append({"RSI": values.get("rsi"), "MACD": values.get("macd")})
        if i >= len(days) - history_limit:
            history.append({"date": days[i], "close": price, "events": events, **values})
    extra = extra_indicators([candles[d] for d in days])
    bars = [candles[d] for d in days]
    for osc, indicator in zip(oscillators, extra):
        osc["OBV"] = indicator.get("obv")
    for day in history:
        index = days.index(day["date"])
        indicators = extra[index]
        day["events"].extend(indicators["events"])
        day["indicators"] = {key: value for key, value in indicators.items() if key != "events"}
        if index >= 31:
            patterns = detect_chart_patterns([candles[d] for d in days[max(0, index-90):index+1]])
            day["patterns"] = patterns
            day["events"].extend(patterns)
            divergences = detect_divergences(bars[:index+1], oscillators[:index+1])
            day["divergences"] = divergences
            day["events"].extend(divergences)
        day["scores"] = signal_scores(day)
    return history[::-1]


def completed_trends(calendar, by_day, latest_session, bars=None):
    """Use only complete exchange weeks and months, including shortened holiday periods."""
    last = latest_session.date()
    next_day = calendar.next_session(latest_session).date()
    first = date.fromisoformat(min(by_day))
    start = first - timedelta(days=first.weekday() + 31)
    sessions = [s.date() for s in calendar.sessions_in_range(start, last)]
    result = {}
    for period, windows in (("weekly", (10, 20)), ("monthly", (12,))):
        def key(day):
            return day.isocalendar()[:2] if period == "weekly" else (day.year, day.month)

        grouped = {}
        for day in sessions:
            grouped.setdefault(key(day), []).append(day.isoformat())
        if key(last) == key(next_day):
            grouped.pop(key(last), None)
        closes = []
        for dates in reversed(list(grouped.values())):
            if any(day not in by_day for day in dates):
                break
            closes.append((dates[-1], by_day[dates[-1]]))
        if not closes:
            continue
        trend = {"date": closes[0][0], "close": closes[0][1], "averages": {}}
        for window in windows:
            if len(closes) < window + 1:
                continue
            average = sum(price for _, price in closes[:window]) / window
            previous = sum(price for _, price in closes[1:window+1]) / window
            current = closes[0][1] - average
            prior = closes[1][1] - previous
            trend["averages"][str(window)] = {
                "value": round(average, 4),
                "position": "above" if current > 0 else "below" if current < 0 else "equal",
                "slope": "up" if average > previous else "down" if average < previous else "flat",
                "cross": "up" if prior <= 0 < current else "down" if prior >= 0 > current else None,
            }
        if bars is not None:
            # Aggregate only fully completed exchange periods, using the same
            # adjusted OHLC basis as daily pattern detection.
            period_bars = []
            for dates in reversed(list(grouped.values())):
                if any(day not in by_day or day not in bars for day in dates):
                    break
                daily = [bars[day] for day in dates]
                if any(not isinstance(b.get(field), (int, float)) or isinstance(b.get(field), bool)
                       or not math.isfinite(b[field]) or b[field] <= 0
                       for b in daily for field in ("high", "low", "close")):
                    break
                period_bars.append({"date": dates[-1], "close": by_day[dates[-1]],
                                    "high": max(b["high"] for b in daily),
                                    "low": min(b["low"] for b in daily)})
                if len(period_bars) >= 91:
                    break
            trend["pattern_status"] = "ok" if len(period_bars) >= 32 else "insufficient_data"
            trend["patterns"] = (detect_chart_patterns(period_bars[::-1])
                                 if len(period_bars) >= 32 else {})
        if trend["averages"]:
            result[period] = trend
    return result


def trend_text(trends):
    parts = []
    for period, unit in (("weekly", "주"), ("monthly", "개월")):
        averages = trends.get(period, {}).get("averages", {})
        for window, item in averages.items():
            position = {"above": "위", "below": "아래", "equal": "같음"}[item["position"]]
            slope = {"up": "상승", "down": "하락", "flat": "보합"}[item["slope"]]
            parts.append(f"{window}{unit}선 {position}({slope})")
        if not averages:
            parts.append("주봉 자료 부족" if period == "weekly" else "월봉 자료 부족")
    return " · ".join(parts)


def analyze_sessions(candles, calendar_name, *, now=None, calendar=None, observed_at=None, include_diagnostic_inputs=False):
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None:
        raise ValueError("timezone-aware now required")
    observed_at = observed_at or now
    try:
        calendar = calendar if calendar is not None else exchange_calendar(calendar_name)
        # A closing auction/provider update can arrive after the exchange close.
        # Exclude same-session bars until 30 minutes after the scheduled close.
        local_day = now.astimezone(calendar.tz).date().isoformat()
        latest_session = calendar.date_to_session(local_day, direction="previous")
        while calendar.session_close(latest_session).to_pydatetime() + timedelta(minutes=30) > now:
            latest_session = calendar.previous_session(latest_session)
        expected = latest_session.date().isoformat()
        # Resolve the observation cutoff once for the whole series.
        observed_day = observed_at.astimezone(calendar.tz).date().isoformat()
        observed_session = calendar.date_to_session(observed_day, direction="previous")
        while calendar.session_close(observed_session).to_pydatetime() + timedelta(minutes=30) > observed_at:
            observed_session = calendar.previous_session(observed_session)
        observed_cutoff = observed_session.date().isoformat()
        session_days = set()
        if candles:
            dates = [date.fromisoformat(str(row.get("date") or "")).isoformat() for row in candles]
            start = min(dates)
            if start <= expected:
                session_days = {session.date().isoformat() for session in calendar.sessions_in_range(start, expected)}
        by_day = {}
        bars = {}
        for row in candles:
            day = str(row.get("date") or "")
            if date.fromisoformat(day).isoformat() != day:
                raise ValueError("invalid session date")
            close = row.get("close")
            if isinstance(close, bool) or not isinstance(close, (int, float)) or not math.isfinite(close) or close <= 0:
                raise ValueError("invalid adjusted close")
            if day not in session_days or day > expected:
                continue
            if day > observed_cutoff:
                continue
            if day in by_day and by_day[day] != close:
                raise ValueError("conflicting session closes")
            by_day[day] = float(close)
            bars[day] = row
        days = sorted(by_day)[-51:]
        if not days:
            return {"status": "insufficient_data", "events": [], "count": 0, "expected_session": expected}
        # Missing bars cannot silently turn a 50-observation average into an
        # average over an unknown, longer trading period. No forward filling.
        required = [s.date().isoformat() for s in calendar.sessions_in_range(days[0], days[-1])]
        if days != required:
            return {"status": "missing_sessions", "events": [], "count": len(days), "as_of": days[-1], "expected_session": expected}
        closes = [by_day[d] for d in days]
        n = len(closes)
        def sma(window, offset=0):
            return sum(closes[n-window-offset:n-offset if offset else n]) / window
        s20 = sma(20) if n >= 20 else None
        s50 = sma(50) if n >= 50 else None
        events = []
        if n >= 21 and closes[-2] >= sma(20, 1) and closes[-1] < s20:
            events.append("SMA20_BREAKDOWN")
        if n >= 51:
            prev20, prev50 = sma(20, 1), sma(50, 1)
            if closes[-2] >= prev50 and closes[-1] < s50:
                events.append("SMA50_BREAKDOWN")
            if prev20 <= prev50 and s20 > s50:
                events.append("GOLDEN_CROSS")
            if prev20 >= prev50 and s20 < s50:
                events.append("DEAD_CROSS")
        stale = days[-1] != expected
        recent = sorted(by_day)[-150:]
        sessions = [s.date().isoformat() for s in calendar.sessions_in_range(recent[0], recent[-1])]
        continuous = []
        for day in reversed(sessions):
            if day not in by_day:
                break
            continuous.append(day)
        continuous.reverse()
        continuous = continuous[-402:]
        history = technical_signals(continuous, [by_day[d] for d in continuous], bars, history_limit=31)
        if history:
            history[0]["events"] = events + [e for e in history[0]["events"]
                                             if e not in {"GOLDEN_CROSS", "DEAD_CROSS", "SMA20_BREAKDOWN", "SMA50_BREAKDOWN"}]
        if history:
            history[0]["scores"] = signal_scores(history[0])
        return {"status": "stale" if stale else ("ok" if n >= 51 else "insufficient_data"),
                "signal_history": history[:10] if not stale else [],
                **({"_diagnostic_inputs": (history, continuous, bars)} if include_diagnostic_inputs and not stale else {}),
                "trends": completed_trends(calendar, by_day, latest_session, bars) if not stale else {},
                "count": n, "as_of": days[-1], "previous_session": days[-2] if n >= 2 else None,
                "expected_session": expected, "close": closes[-1], "sma20": s20, "sma50": s50,
                "below_sma20": closes[-1] < s20 if s20 is not None else None,
                "below_sma50": closes[-1] < s50 if s50 is not None else None,
                "available": {"SMA20_BREAKDOWN": n >= 21, "SMA50_BREAKDOWN": n >= 51,
                              "GOLDEN_CROSS": n >= 51, "DEAD_CROSS": n >= 51},
                "events": history[0]["events"] if history and not stale else [], "historical_events": events if stale else []}
    except (ImportError, KeyError):
        return {"status": "calendar_unavailable", "events": []}
    except Exception:
        return {"status": "invalid_data", "events": []}


async def holdings_signals(snapshot, owner="모두", *, now=None, loader=None, region=None):
    from app.services.web_finance import fetch_signal_daily_series
    use_live_benchmark = loader is None
    loader = loader or fetch_signal_daily_series
    accounts = {a["id"]: a for a in snapshot.get("accounts", []) if a.get("id")}
    groups = {}
    for holding in snapshot.get("holdings", []):
        quantity = holding.get("quantity")
        if isinstance(quantity, bool) or not isinstance(quantity, (int, float)) or not math.isfinite(quantity) or quantity <= 0:
            continue
        account = accounts.get(holding.get("account_id"))
        if not account:  # unresolved ownership is never silently assigned
            continue
        if owner != "모두" and (account.get("owner") or "모두") != owner:
            continue
        code = str(holding.get("code") or "").strip().upper()
        if not code:
            continue
        currency = str(holding.get("currency") or "").upper()
        if region and region != ("kr" if currency == "KRW" else "us"):
            continue
        market = str(holding.get("market") or "").upper()
        key = (code, currency)
        row = groups.setdefault(key, {"code": code, "name": holding.get("name") or code,
                                      "currency": currency, "markets": set(), "accounts": []})
        row["markets"].add(market)
        row["accounts"].append({"account_id": account["id"], "owner": account.get("owner") or "모두",
                                "broker": account.get("broker"), "account_name": account.get("name"), "quantity": quantity})
    from app.services.holding_signal_benchmarks import fetch_benchmark
    from app.services.holding_signal_diagnostics import diagnostics
    benchmark_tasks = {}
    limit = asyncio.Semaphore(4)
    async def benchmark_for(market):
        if market not in benchmark_tasks:
            benchmark_tasks[market] = asyncio.create_task(fetch_benchmark(market))
        return await benchmark_tasks[market]
    async def analyze(key, row):
        async with limit:
            hints = row.pop("markets")
            kr_hints = {"KOSDAQ" if h in {"KOSDAQ", "KQ"} else "KOSPI" for h in hints if h in {"KOSDAQ", "KQ", "KOSPI", "KS"}}
            row["market"] = next(iter(kr_hints)) if len(kr_hints) == 1 else "KRX" if key[1] == "KRW" else "US"
            if len(kr_hints) > 1:
                return {**row, "status": "identity_conflict", "events": []}
            try:
                fetched = await loader(*key, row["market"])
                series = fetched.get("value")
                if not series:
                    return {**row, "status": "source_error", "events": [], **{k: v for k, v in fetched.items() if k != "value"}}
                if series.get("adjustment") != "adjusted_close":
                    return {**row, "status": "adjustment_unverified", "events": []}
                seen_at = datetime.fromisoformat(fetched["retrieved_at"]) if fetched.get("retrieved_at") else None
                result = analyze_sessions(series["candles"], series["calendar"], now=now, observed_at=seen_at, include_diagnostic_inputs=True)
                inputs = result.pop("_diagnostic_inputs", None)
                if inputs and not fetched.get("update_delayed"):
                    benchmark_market = row["market"] if row["market"] in {"KOSPI", "KOSDAQ", "US"} else None
                    benchmark = await benchmark_for(benchmark_market) if benchmark_market and use_live_benchmark and not region else None
                    result["diagnostics"] = diagnostics(*inputs, benchmark=benchmark)
                if fetched.get("update_delayed"):
                    result["historical_events"] = result.get("events", [])
                    result.update(status="update_delayed", events=[], signal_history=[], trends={})
                return {**row, **result, "price_basis": "adjusted_close", "source": series["source"],
                        "source_url": series["source_url"], "exchange": series["exchange"],
                        **{k: v for k, v in fetched.items() if k != "value"}}
            except Exception:
                return {**row, "status": "source_error", "events": []}
    return {"owner": owner, "items": await asyncio.gather(*(analyze(k, r) for k, r in groups.items()))}


SIGNAL_LABELS = {
    "SMA20_BREAKDOWN": "20일선 이탈", "SMA50_BREAKDOWN": "50일선 이탈",
    "GOLDEN_CROSS": "골든크로스", "DEAD_CROSS": "데드크로스",
    "SMA20_RECOVERY": "20일선 재돌파", "SMA50_RECOVERY": "50일선 재돌파",
    "HIGH20": "20일 고점 돌파", "LOW20": "20일 저점 이탈",
    "RSI_RECOVERY": "RSI 30 회복", "RSI_COOLING": "RSI 70 하향",
    "MACD_UP": "MACD 상향 교차", "MACD_DOWN": "MACD 하향 교차",
}
SIGNAL_LABELS.update(PATTERN_LABELS)
SIGNAL_LABELS.update(INDICATOR_LABELS)
SIGNAL_LABELS.update(DIVERGENCE_LABELS)


def signal_defaults():
    return {"kr_time": "16:30", "us_time": "07:00",
            "display": dict.fromkeys(SIGNAL_LABELS, True),
            "notify": dict.fromkeys(SIGNAL_LABELS, False),
            "weekly_alert": False, "monthly_alert": False}


def validate_signal_settings(config):
    import re
    if not isinstance(config, dict) or set(config) != set(signal_defaults()):
        raise ValueError("INVALID_SIGNAL_SETTINGS")
    if any(type(config[key]) is not bool for key in ("weekly_alert", "monthly_alert")):
        raise ValueError("INVALID_SIGNAL_SETTINGS")
    for key in ("kr_time", "us_time"):
        if not isinstance(config[key], str) or not re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", config[key]):
            raise ValueError("INVALID_SIGNAL_TIME")
    for key in ("display", "notify"):
        values = config[key]
        if not isinstance(values, dict) or set(values) != set(SIGNAL_LABELS) or any(type(v) is not bool for v in values.values()):
            raise ValueError("INVALID_SIGNAL_SETTINGS")


async def send_holding_signal_alert(username, region, now):
    from app.services.settings import get_effective_settings, _path
    from app.services.portfolio import read_portfolio_readonly
    from app.services.notifications.models import NotificationEvent
    from app.services.notifications.service import UserNotificationService
    from app.services.secure_files import atomic_write_private_json
    import json

    config = get_effective_settings(username, include_automation_status=False)["automation"]["holding_signals"]
    if not (any(config["notify"].values()) or config["weekly_alert"] or config["monthly_alert"]):
        return 0
    result = await holdings_signals(read_portfolio_readonly(username), now=now, region=region)
    lines = []
    session = None
    for row in result["items"]:
        history = row.get("signal_history") or []
        if not history:
            continue
        day = history[0]
        session = day["date"]
        labels = [SIGNAL_LABELS[key] for key in day["events"] if config["notify"].get(key)]
        divergence_notes = []
        for key, item in (day.get("divergences") or {}).items():
            if config["notify"].get(key):
                volumes = " → ".join(f"{item[k]}배" if item.get(k) is not None else "자료 부족"
                                     for k in ("volume1", "volume2"))
                divergence_notes.append(f"{item['first_date']} → {item['second_date']} · 거래량 비율 {volumes}")
        trends = row.get("trends", {})
        for period, window, unit in (("weekly", "20", "주"), ("monthly", "12", "개월")):
            trend = trends.get(period, {})
            if not config[f"{period}_alert"] or trend.get("date") != session:
                continue
            for key in (trend.get("patterns") or {}):
                if key in PATTERN_LABELS and config["notify"].get(key):
                    labels.append(f"{'주봉' if period == 'weekly' else '월봉'} {PATTERN_LABELS[key]}")
            cross = trend.get("averages", {}).get(window, {}).get("cross")
            if cross:
                labels.append(f"{window}{unit}선 " + ("상향 돌파" if cross == "up" else "하향 이탈"))
        if labels:
            lines.append(f"{row['name']} ({row['code']}) · " + " · ".join(labels)
                         + ("\n" + "\n".join(divergence_notes) if divergence_notes else "")
                         + "\n" + trend_text(trends))
    if not lines:
        return 0
    path = _path(username).with_name("holding_signal_delivery.json")
    sent = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    if sent.get(region) == session:
        return 0
    market = "국내" if region == "kr" else "미국"
    title = f"보유종목 기술적 신호 · {market} · {session}"
    event = NotificationEvent(event_key=f"holding_signals:{username}:{region}:{session}",
                              event_type="holding_signals", username=username, title=title,
                              body=title + "\n" + "\n".join(lines))
    report = await asyncio.to_thread(UserNotificationService(username).dispatch, event)
    if report.notifications_sent_count:
        sent[region] = session
        atomic_write_private_json(path, sent)
    if report.status == "failed":
        raise RuntimeError("SIGNAL_NOTIFICATION_FAILED")
    return report.notifications_sent_count
