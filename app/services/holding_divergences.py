"""Price-pivot divergence detection on completed daily bars only."""
import math

INDICATORS = {"RSI": "RSI", "MACD": "MACD", "OBV": "OBV"}
KINDS = {
    "REG_BULL": "일반 상승", "REG_BEAR": "일반 하락",
    "HIDDEN_BULL": "히든 상승", "HIDDEN_BEAR": "히든 하락",
}
DIVERGENCE_LABELS = {f"{indicator}_{kind}": f"{label} {name} 다이버전스"
                     for indicator, name in INDICATORS.items() for kind, label in KINDS.items()}
DIVERGENCE_BUY = frozenset(key for key in DIVERGENCE_LABELS if key.endswith("BULL"))
DIVERGENCE_SELL = frozenset(DIVERGENCE_LABELS) - DIVERGENCE_BUY


def _positive(value):
    return type(value) in (int, float) and math.isfinite(value) and value > 0


def _finite(value):
    return type(value) in (int, float) and math.isfinite(value)


def _pivot(bars, index, high):
    key = "high" if high else "low"
    if index < 2 or index+2 >= len(bars):
        return False
    values = [bars[i].get(key) for i in range(index-2, index+3)]
    if not all(_positive(v) for v in values):
        return False
    center = values[2]
    return all(center > v if high else center < v for j,v in enumerate(values) if j != 2)


def _volume_ratio(bars, index):
    # Compare the three sessions ending at the pivot with the preceding 20.
    if index < 22:
        return None
    recent = [b.get("volume") for b in bars[index-2:index+1]]
    baseline = [b.get("volume") for b in bars[index-22:index-2]]
    if not all(type(v) in (int, float) and math.isfinite(v) and v >= 0 for v in recent+baseline):
        return None
    average = sum(baseline)/20
    return round(sum(recent)/3/average, 2) if average > 0 else None


def detect_divergences(bars, oscillators):
    """Events appear on the second pivot's confirmation day, never on its pivot day.

    Compare oscillator values at the price pivots. Hidden signals also require
    the 50-session average to slope in the direction of the existing trend.
    """
    if len(bars) < 30 or len(bars) != len(oscillators):
        return {}
    second = len(bars)-3
    results = {}
    for high in (False, True):
        if not _pivot(bars, second, high):
            continue
        first = next((i for i in range(second-5, max(1, second-41), -1)
                      if _pivot(bars, i, high)), None)
        if first is None:
            continue
        key = "high" if high else "low"
        p1, p2 = bars[first][key], bars[second][key]
        price_change = p2/p1-1
        if abs(price_change) < .01:
            continue
        closes = [b.get("close") for b in bars]
        trend = None
        if second >= 59 and all(_positive(v) for v in closes[second-59:second+1]):
            trend = sum(closes[second-49:second+1])/50 - sum(closes[second-59:second-9])/50
        for indicator in INDICATORS:
            v1, v2 = oscillators[first].get(indicator), oscillators[second].get(indicator)
            if not _finite(v1) or not _finite(v2):
                continue
            if indicator == "RSI":
                threshold = 3
            elif indicator == "MACD":
                threshold = p2 * .001
            else:
                volumes = [b.get("volume") for b in bars[max(0, second-20):second]]
                if len(volumes) < 20 or not all(_positive(v) for v in volumes):
                    continue
                threshold = sum(volumes)/20
            change = v2-v1
            kind = None
            if not high and price_change <= -.01 and change >= threshold:
                kind = "REG_BULL"
            elif high and price_change >= .01 and change <= -threshold:
                kind = "REG_BEAR"
            elif not high and price_change >= .01 and change <= -threshold and trend is not None and trend > 0:
                kind = "HIDDEN_BULL"
            elif high and price_change <= -.01 and change >= threshold and trend is not None and trend < 0:
                kind = "HIDDEN_BEAR"
            if kind:
                price_path = [b[key] for b in bars[first:second+1]]
                indicator_path = [o.get(indicator) for o in oscillators[first:second+1]]
                volume1, volume2 = _volume_ratio(bars, first), _volume_ratio(bars, second)
                volume_change = ("unknown" if volume1 is None or volume2 is None or volume1 == 0 else
                                 "lower" if volume2 <= volume1*.8 else
                                 "higher" if volume2 >= volume1*1.2 else "similar")
                results[f"{indicator}_{kind}"] = {
                    "first_date": bars[first]["date"], "second_date": bars[second]["date"],
                    "price1": p1, "price2": p2, "indicator1": round(v1, 4), "indicator2": round(v2, 4),
                    "volume1": volume1, "volume2": volume2, "volume_change": volume_change,
                    "price_path": price_path if all(_positive(v) for v in price_path) else [],
                    "indicator_path": indicator_path if all(_finite(v) for v in indicator_path) else [],
                }
    return results
