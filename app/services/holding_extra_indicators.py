"""Additional completed-session indicators with explicit missing-data handling."""
import math
from statistics import mean, pstdev

INDICATOR_LABELS = {
    "BOLL_UP": "볼린저 상단 돌파", "BOLL_DOWN": "볼린저 하단 이탈",
    "STOCH_UP": "스토캐스틱 상향 교차", "STOCH_DOWN": "스토캐스틱 하향 교차",
    "OBV_UP": "OBV 20일선 상향", "OBV_DOWN": "OBV 20일선 하향",
    "DMI_UP": "ADX 동반 +DI 상향", "DMI_DOWN": "ADX 동반 -DI 상향",
}
INDICATOR_BUY = frozenset({"BOLL_UP", "STOCH_UP", "OBV_UP", "DMI_UP"})
INDICATOR_SELL = frozenset(INDICATOR_LABELS) - INDICATOR_BUY


def extra_indicators(bars):
    """Return aligned values and events. Gaps reset state rather than filling it."""
    output = []
    closes, highs, lows, obvs, ks = [], [], [], [], []
    prev_band = prev_stoch = prev_obv_diff = prev_di = None
    tr_s = plus_s = minus_s = adx = None
    dx_values = []
    for bar in bars:
        result = {"events": []}
        c, h, l, v = (bar.get(k) for k in ("close", "high", "low", "volume"))
        def valid(x):
            return type(x) in (int, float) and math.isfinite(x) and x > 0
        if not all(valid(x) for x in (c, h, l)) or not l <= c <= h:
            closes, highs, lows, obvs, ks, dx_values = [], [], [], [], [], []
            prev_band = prev_stoch = prev_obv_diff = prev_di = None
            tr_s = plus_s = minus_s = adx = None
            output.append(result)
            continue
        previous = (closes[-1], highs[-1], lows[-1]) if closes else None
        closes.append(c); highs.append(h); lows.append(l)
        if len(closes) >= 20:
            avg, sd = mean(closes[-20:]), pstdev(closes[-20:])
            upper, lower = avg + 2*sd, avg - 2*sd
            result.update(boll_upper=round(upper, 4), boll_lower=round(lower, 4))
            if prev_band and previous:
                if previous[0] <= prev_band[0] and c > upper:
                    result["events"].append("BOLL_UP")
                if previous[0] >= prev_band[1] and c < lower:
                    result["events"].append("BOLL_DOWN")
            prev_band = (upper, lower)
        if len(closes) >= 14:
            hi, lo = max(highs[-14:]), min(lows[-14:])
            if hi > lo:
                ks.append(100*(c-lo)/(hi-lo))
                if len(ks) >= 3:
                    k, d = ks[-1], mean(ks[-3:])
                    result.update(stoch_k=round(k, 2), stoch_d=round(d, 2))
                    if prev_stoch:
                        if prev_stoch[0] <= prev_stoch[1] and k > d and k < 80:
                            result["events"].append("STOCH_UP")
                        if prev_stoch[0] >= prev_stoch[1] and k < d and k > 20:
                            result["events"].append("STOCH_DOWN")
                    prev_stoch = (k, d)
            else:
                ks, prev_stoch = [], None
        if type(v) in (int, float) and math.isfinite(v) and v >= 0:
            obvs.append((obvs[-1] if obvs else 0) + (v if previous and c > previous[0] else -v if previous and c < previous[0] else 0))
            if len(obvs) >= 20:
                diff = obvs[-1] - mean(obvs[-20:])
                result["obv"] = round(obvs[-1], 2)
                if prev_obv_diff is not None:
                    if prev_obv_diff <= 0 < diff: result["events"].append("OBV_UP")
                    if prev_obv_diff >= 0 > diff: result["events"].append("OBV_DOWN")
                prev_obv_diff = diff
        else:
            obvs, prev_obv_diff = [], None
        if previous:
            pc, ph, pl = previous
            tr = max(h-l, abs(h-pc), abs(l-pc))
            up, down = h-ph, pl-l
            plus = up if up > down and up > 0 else 0
            minus = down if down > up and down > 0 else 0
            if tr_s is None:
                tr_s, plus_s, minus_s = tr, plus, minus
            elif len(closes) <= 15:
                tr_s += tr
                plus_s += plus
                minus_s += minus
            else:
                tr_s = tr_s*13/14 + tr
                plus_s = plus_s*13/14 + plus
                minus_s = minus_s*13/14 + minus
            if len(closes) >= 15 and tr_s > 0:
                pdi, mdi = 100*plus_s/tr_s, 100*minus_s/tr_s
                dx = 100*abs(pdi-mdi)/(pdi+mdi) if pdi+mdi else 0
                dx_values.append(dx)
                if len(dx_values) == 14:
                    adx = mean(dx_values)
                elif len(dx_values) > 14:
                    adx = (adx*13+dx)/14
                result.update(atr14=round(tr_s/14, 4), plus_di=round(pdi, 2), minus_di=round(mdi, 2))
                if adx is not None:
                    result["adx14"] = round(adx, 2)
                    if prev_di and adx >= 25:
                        if prev_di[0] <= prev_di[1] and pdi > mdi: result["events"].append("DMI_UP")
                        if prev_di[0] >= prev_di[1] and mdi > pdi: result["events"].append("DMI_DOWN")
                    prev_di = (pdi, mdi)
        output.append(result)
    return output
