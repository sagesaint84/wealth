"""Conservative daily OHLC pattern rules. Only confirmed close breaks are emitted.

All geometry is fitted to bars before the signal session. These are heuristic
recognizers, not predictions. Missing OHLC data disables pattern recognition.
"""
import math

PATTERN_LABELS = {
    "DOUBLE_BOTTOM": "쌍바닥 저항 돌파", "DOUBLE_TOP": "쌍봉 지지 이탈",
    "TRIPLE_BOTTOM": "삼중 바닥 저항 돌파", "TRIPLE_TOP": "삼중 천장 지지 이탈",
    "INVERSE_HEAD_SHOULDERS": "역헤드앤숄더 돌파", "HEAD_SHOULDERS": "헤드앤숄더 이탈",
    "ASCENDING_TRIANGLE": "상승 삼각형 돌파", "DESCENDING_TRIANGLE": "하락 삼각형 이탈",
    "SYMMETRIC_TRIANGLE_UP": "대칭 삼각형 상단 돌파", "SYMMETRIC_TRIANGLE_DOWN": "대칭 삼각형 하단 이탈",
    "FALLING_WEDGE": "하락 쐐기 상단 돌파", "RISING_WEDGE": "상승 쐐기 하단 이탈",
    "BULL_FLAG": "상승 깃발형 돌파", "BEAR_FLAG": "하락 깃발형 이탈",
    "ROUNDING_BOTTOM": "원형 바닥 저항 돌파", "ROUNDING_TOP": "원형 천장 지지 이탈",
}
PATTERN_BUY = frozenset({"DOUBLE_BOTTOM", "TRIPLE_BOTTOM", "INVERSE_HEAD_SHOULDERS",
                         "ASCENDING_TRIANGLE", "SYMMETRIC_TRIANGLE_UP", "FALLING_WEDGE",
                         "BULL_FLAG", "ROUNDING_BOTTOM"})
PATTERN_SELL = frozenset(PATTERN_LABELS) - PATTERN_BUY


def _pivots(values, high):
    # Two subsequent completed bars must already exist for a pivot.
    return [(i, values[i]) for i in range(2, len(values) - 2)
            if (values[i] >= max(values[i-2:i+3]) and values[i] > min(values[i-2:i+3])
                if high else values[i] <= min(values[i-2:i+3]) and values[i] < max(values[i-2:i+3]))]


def _line(points):
    x = sum(p[0] for p in points) / len(points)
    y = sum(p[1] for p in points) / len(points)
    variance = sum((i-x)**2 for i, _ in points)
    if not variance:
        return None
    slope = sum((i-x)*(v-y) for i, v in points) / variance
    return slope, y - slope*x


def _near(values, tolerance):
    return max(values) / min(values) - 1 <= tolerance


def detect_chart_patterns(bars):
    """Return {event: evidence} for breaks at the final completed bar only."""
    if len(bars) < 32:
        return {}
    bars = bars[-91:]
    for bar in bars:
        for key in ("high", "low", "close"):
            v = bar.get(key)
            if type(v) not in (int, float) or not math.isfinite(v) or v <= 0:
                return {}
        if not bar["low"] <= bar["close"] <= bar["high"]:
            return {}
    high = [b["high"] for b in bars[:-1]]
    low = [b["low"] for b in bars[:-1]]
    close = [b["close"] for b in bars]
    last = len(high)
    hp, lp = _pivots(high, True), _pivots(low, False)
    found = {}

    def confirm(code, boundary, up, prior_boundary=None):
        prior_boundary = boundary if prior_boundary is None else prior_boundary
        # Require a close beyond the line by 0.5%, crossing on this session.
        crossed = (close[-2] <= prior_boundary * 1.005 and close[-1] > boundary * 1.005
                   if up else close[-2] >= prior_boundary * .995 and close[-1] < boundary * .995)
        if crossed and boundary > 0:
            found[code] = {"boundary": round(boundary, 4), "direction": "buy" if up else "sell"}

    # Horizontal reversals and head-and-shoulders use alternating swing points.
    for peaks, valleys, top in ((hp, lp, True), (lp, hp, False)):
        for count in (2, 3):
            group = peaks[-count:]
            if len(group) != count or not 6 <= group[-1][0] - group[0][0] <= 45 or last-group[-1][0] > 15:
                continue
            if not _near([v for _, v in group], .03):
                continue
            before = group[0][0]
            if before < 10 or (close[before] / close[before-10] < 1.03 if top
                               else close[before] / close[before-10] > .97):
                continue
            middle = [[v for i, v in valleys if a[0] < i < b[0]] for a, b in zip(group, group[1:])]
            if not all(middle):
                continue
            neckline = min(min(v) for v in middle) if top else max(max(v) for v in middle)
            depth = (min(v for _, v in group)/neckline - 1 if top
                     else neckline/max(v for _, v in group) - 1)
            if depth >= .03:
                code = ("DOUBLE_" if count == 2 else "TRIPLE_") + ("TOP" if top else "BOTTOM")
                confirm(code, neckline, not top)
        group = peaks[-3:]
        if len(group) == 3 and 8 <= group[2][0]-group[0][0] <= 45 and last-group[2][0] <= 15:
            (a, av), (b, bv), (c, cv) = group
            between = [[v for i, v in valleys if left < i < right] for left, right in ((a,b),(b,c))]
            head = bv >= max(av,cv)*1.03 if top else bv <= min(av,cv)*.97
            if head and _near([av,cv], .03) and all(between):
                v1, v2 = (min(v) if top else max(v) for v in between)
                neckline = (v1+v2)/2
                if (min(av,cv)/neckline-1 if top else neckline/max(av,cv)-1) >= .02:
                    confirm("HEAD_SHOULDERS" if top else "INVERSE_HEAD_SHOULDERS", neckline, not top)

    # Converging swing lines. At least two pivots on each boundary are required.
    start = max(0, last-35)
    highs = [(i,v) for i,v in hp if i >= start]
    lows = [(i,v) for i,v in lp if i >= start]
    if len(highs) >= 2 and len(lows) >= 2:
        upper, lower = _line(highs), _line(lows)
        first = max(highs[0][0], lows[0][0])
        if upper and lower and last-first >= 10:
            us, ui = upper
            ls, li = lower
            width0 = (us-ls)*first + ui-li
            width1 = (us-ls)*last + ui-li
            scale = close[-2]
            if width0 > 0 and 0 < width1 <= width0*.8:
                flat_u, flat_l = abs(us)/scale < .0005, abs(ls)/scale < .0005
                kind = None
                if flat_u and ls > 0: kind = ("ASCENDING_TRIANGLE", True)
                elif flat_l and us < 0: kind = ("DESCENDING_TRIANGLE", False)
                elif us < 0 < ls: kind = ("SYMMETRIC_TRIANGLE", None)
                elif us < 0 and ls < 0: kind = ("FALLING_WEDGE", True)
                elif us > 0 and ls > 0: kind = ("RISING_WEDGE", False)
                if kind:
                    code, expected = kind
                    up_line = lambda i: us*i+ui
                    low_line = lambda i: ls*i+li
                    if expected is True or expected is None:
                        confirm(code + ("_UP" if expected is None else ""), up_line(last), True, up_line(last-1))
                    if expected is False or expected is None:
                        confirm(code + ("_DOWN" if expected is None else ""), low_line(last), False, low_line(last-1))

    # A short, narrow parallel channel after a directional impulse.
    if last >= 20:
        channel = list(range(last-8, last))
        impulse = close[last-9] / close[last-19] - 1
        upper = _line([(i,high[i]) for i in channel])
        lower = _line([(i,low[i]) for i in channel])
        if upper and lower:
            us, ui = upper
            ls, li = lower
            width = max(high[i] for i in channel) - min(low[i] for i in channel)
            if width / close[last-9] <= .06 and abs(us-ls)/close[last-9] < .002:
                if impulse >= .07 and us <= 0 and ls <= 0:
                    confirm("BULL_FLAG", us*last+ui, True, us*(last-1)+ui)
                if impulse <= -.07 and us >= 0 and ls >= 0:
                    confirm("BEAR_FLAG", ls*last+li, False, ls*(last-1)+li)

    # Quadratic fit on 40 prior closes. Restrict the turning point and fit quality.
    if last >= 40:
        values = close[last-40:last]
        n = len(values)
        xs = [i-(n-1)/2 for i in range(n)]
        mean = sum(values)/n
        x2 = sum(x*x for x in xs)/n
        denom = sum((x*x-x2)**2 for x in xs)
        a = sum((x*x-x2)*(v-mean) for x,v in zip(xs,values))/denom
        b = sum(x*(v-mean) for x,v in zip(xs,values))/sum(x*x for x in xs)
        total = sum((v-mean)**2 for v in values)
        residual = sum((v-(mean + b*x + a*(x*x-x2)))**2 for x,v in zip(xs,values))
        vertex = -b/(2*a) if a else 999
        if total > 0 and 1-residual/total >= .7 and abs(vertex) <= 8 and _near([values[0],values[-1]], .05):
            middle = mean+b*vertex+a*(vertex*vertex-x2)
            if middle <= 0:
                return found
            if a > 0 and min(values[0],values[-1])/middle-1 >= .05:
                confirm("ROUNDING_BOTTOM", max(values[0],values[-1]), True)
            if a < 0 and middle/max(values[0],values[-1])-1 >= .05:
                confirm("ROUNDING_TOP", min(values[0],values[-1]), False)
    for triple, double in (("TRIPLE_TOP", "DOUBLE_TOP"), ("TRIPLE_BOTTOM", "DOUBLE_BOTTOM")):
        if triple in found:
            found.pop(double, None)
    return found
