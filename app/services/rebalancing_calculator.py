"""Pure, bounded integer-share simulation; no portfolio writes or broker calls."""
from decimal import Decimal, InvalidOperation, ROUND_CEILING, ROUND_FLOOR

D = Decimal
MAX_STEPS = 1000


def number(value, label, minimum=D(0), maximum=D('1000000000000000')):
    if isinstance(value, bool) or value is None:
        raise ValueError(f'{label} 값을 확인하세요.')
    try:
        result = D(str(value))
    except (InvalidOperation, ValueError):
        raise ValueError(f'{label} 값을 확인하세요.') from None
    if not result.is_finite() or not minimum <= result <= maximum:
        raise ValueError(f'{label} 범위를 확인하세요.')
    return result


def clean_targets(rows, keys, cash_weight=0):
    if not isinstance(rows, list) or not rows or len(rows) > 40:
        raise ValueError('목표 종목은 1~40개까지 지원합니다.')
    result = {}
    for row in rows:
        if not isinstance(row, dict) or not isinstance(row.get('holding_id'), str):
            raise ValueError('목표 종목을 확인하세요.')
        key = row['holding_id']
        if key not in keys or key in result:
            raise ValueError('계좌 보유종목과 목표 종목이 일치하지 않습니다.')
        result[key] = number(row.get('weight'), '목표 비중', maximum=D(100))
    cash_weight = number(cash_weight, '현금 목표 비중', maximum=D(100))
    if set(result) != set(keys) or sum(result.values()) + cash_weight != 100:
        raise ValueError('현금을 포함한 목표 비중 합계를 100%로 입력하세요.')
    return result


def _calculate(holdings, targets, *, cash, available_cash, deposit=0, minimum_cash=0,
               buy_cost_percent=0, sell_cost_percent=0, cash_weight=0, buy_only=False, cost_profiles=None):
    if not holdings or len(holdings) > 40:
        raise ValueError('원화 보유종목 1~40개가 있는 계좌를 선택하세요.')
    rows = []
    for holding in holdings:
        if holding.get('currency') != 'KRW':
            raise ValueError('첫 버전은 원화 종목만 있는 계좌를 지원합니다.')
        price = number(holding.get('current_price'), '기준가격', minimum=D('0.01'), maximum=D('1000000000000'))
        quantity = number(holding.get('quantity'), '보유수량', maximum=D('1000000000'))
        sellable = number(holding.get('sellable_quantity', quantity), '매도 가능 수량', maximum=quantity)
        if quantity != quantity.to_integral_value() or sellable != sellable.to_integral_value():
            raise ValueError('첫 버전은 1주 단위의 정수 보유수량만 지원합니다.')
        rows.append({**holding, 'price': price, 'quantity': int(quantity), 'sellable': int(sellable)})
    weights = clean_targets(targets, {str(row['id']) for row in rows}, cash_weight)
    cash_weight = number(cash_weight, '현금 목표 비중', maximum=D(100)) / 100
    cash = number(cash, '계좌 예수금')
    available = cash if available_cash is None else number(available_cash, '주문 가능 예수금', maximum=cash)
    deposit = number(deposit, '추가 납입금')
    reserve = max(number(minimum_cash, '최소 유지 현금'), cash - available)
    buy_rate = number(buy_cost_percent, '매수 비용', maximum=D(20)) / 100
    sell_rate = number(sell_cost_percent, '매도 비용', maximum=D(20)) / 100
    rates_by_row = []
    for row in rows:
        profile = (cost_profiles or {}).get(str(row['id']))
        if profile is None:
            rates_by_row.append((buy_rate, sell_rate))
        else:
            rates_by_row.append((number(profile['buy'], '매수 비용', maximum=D(20))/100,
                                 (number(profile['sell'], '매도 수수료', maximum=D(20)) +
                                  number(profile['tax'], '매도세율', maximum=D(20)))/100))
    if any(sell > D('0.20') for _, sell in rates_by_row):
        raise ValueError('매도 비용 합계는 20% 이하여야 합니다.')
    max_sell_rate = max(sell for _, sell in rates_by_row)
    original = [row['quantity'] for row in rows]
    prices = [row['price'] for row in rows]
    values = [D(q) * p for q, p in zip(original, prices)]
    before_total = sum(values) + cash
    total = before_total + deposit
    if total > D('1000000000000000'):
        raise ValueError('계산 가능한 총자산 범위를 초과했습니다.')
    if total <= 0 or reserve > total:
        raise ValueError('총자산과 최소 유지 현금을 확인하세요.')
    lower = original[:] if buy_only else [q - row['sellable'] for q, row in zip(original, rows)]

    def balance(qs):
        buys = sum(D(max(q - old, 0)) * p for q, old, p in zip(qs, original, prices))
        sells = sum(D(max(old - q, 0)) * p for q, old, p in zip(qs, original, prices))
        # Explicit estimated costs, rounded upward to whole KRW per side.
        buy_cost = sum(D(max(q-old, 0))*p*r[0] for q, old, p, r in zip(qs, original, prices, rates_by_row))
        sell_cost = sum(D(max(old-q, 0))*p*r[1] for q, old, p, r in zip(qs, original, prices, rates_by_row))
        costs = buy_cost.to_integral_value(rounding=ROUND_CEILING) + sell_cost.to_integral_value(rounding=ROUND_CEILING)
        return cash + deposit + sells - buys - costs, costs, buys, sells

    def score(qs):
        remaining, cost, _, _ = balance(qs)
        after = total - cost
        if after <= 0:
            return D('Infinity')
        return sum(abs(D(q) * p / after - weights[str(row['id'])] / 100)
                   for row, q, p in zip(rows, qs, prices)) + abs(remaining / after - cash_weight)

    qs = [min(1000000000, max(lo, int((weights[str(row['id'])] / 100 * total / p).to_integral_value(rounding=ROUND_FLOOR))))
          for row, p, lo in zip(rows, prices, lower)]
    # Remove in bounded bulk if ideal integer purchases exceed actual funds.
    for _ in range(len(rows) + 1):
        remaining = balance(qs)[0]
        if remaining >= reserve:
            break
        candidates = []
        for i, p in enumerate(prices):
            if qs[i] <= lower[i]:
                continue
            count = min(qs[i] - lower[i], max(1, int(((reserve - remaining) / (p * (1 - max_sell_rate))).to_integral_value(rounding=ROUND_CEILING))))
            trial = qs[:]; trial[i] -= count
            candidates.append((score(trial), i, trial))
        if not candidates:
            raise ValueError('매도 가능 수량·최소 현금·비용 조건에서 예산을 맞출 수 없습니다.')
        qs = min(candidates, key=lambda item: (item[0], item[1]))[2]
    if balance(qs)[0] < reserve:
        raise ValueError('예산 조건을 만족하지 못했습니다. 입력을 확인하세요.')

    # Finite local improvement, not a claim of global optimality.
    steps = 0
    for steps in range(MAX_STEPS):
        best, best_score = None, score(qs)
        for i in range(len(rows)):
            for delta in (1, -1):
                if qs[i] + delta < lower[i]:
                    continue
                if qs[i] + delta > 1000000000:
                    continue
                trial = qs[:]; trial[i] += delta
                if balance(trial)[0] < reserve:
                    continue
                candidate = score(trial)
                if candidate < best_score - D('0.000000000001'):
                    best, best_score = trial, candidate
        if best is None:
            break
        qs = best
    remaining, costs, buys, sells = balance(qs)
    after_total = total - costs
    output = []
    for row, old, new, value in zip(rows, original, qs, values):
        target = weights[str(row['id'])]
        after_value = new * row['price']
        output.append({'holding_id': str(row['id']), 'name': row.get('name') or row.get('code') or '종목',
                       'price': str(row['price']), 'before_quantity': old, 'after_quantity': new,
                       'buy_quantity': max(new - old, 0), 'sell_quantity': max(old - new, 0),
                       'before_value': str(value), 'after_value': str(after_value),
                       'before_weight': str(value / before_total * 100 if before_total else 0),
                       'target_weight': str(target), 'after_weight': str(after_value / after_total * 100),
                       'trade_amount': str(abs(new - old) * row['price'])})
    exact = all(abs(D(row['after_weight']) - D(row['target_weight'])) < D('0.000001') for row in output) and abs(remaining / after_total - cash_weight) < D('0.00000001')
    warnings = []
    if all(buy == 0 and sell == 0 for buy, sell in rates_by_row):
        warnings.append('수수료·세금 미반영 추정입니다.')
    if not exact:
        warnings.append('정수 주수·사용 가능 자금·비용 조건으로 목표와 편차가 남습니다.')
    if buy_only and any(weights[str(row['id'])] == 0 and row['quantity'] > 0 for row in rows):
        warnings.append('목표 0%인 보유종목은 매수만으로 목표에 도달할 수 없습니다.')
    return {'mode': 'buy_only' if sells == 0 else 'sell_buy', 'deposit': str(deposit), 'rows': output,
            'cash_target_weight': str(cash_weight * 100),
            'cash_before_weight': str(cash / before_total * 100 if before_total else 0),
            'cash_after_weight': str(remaining / after_total * 100),
            'before_total': str(before_total), 'after_total': str(after_total), 'remaining_cash': str(remaining),
            'buy_amount': str(buys), 'sell_amount': str(sells), 'estimated_cost': str(costs),
            'target_reached': exact, 'approximate': True, 'search_steps': steps + 1,
            'search_limit_reached': steps == MAX_STEPS - 1, 'warnings': warnings,
            'total_deviation_percent_points': str(score(qs)*100)}


def calculate(holdings, targets, **inputs):
    """Compare both feasible plans; prefer no sales at equivalent allocation."""
    candidates=[]
    last_error=None
    for buy_only in (True,False):
        try:
            candidates.append(_calculate(holdings,targets,**inputs,buy_only=buy_only))
        except ValueError as exc:
            last_error=exc
    if not candidates:
        raise last_error
    best=min(D(plan['total_deviation_percent_points']) for plan in candidates)
    equivalent=[plan for plan in candidates if D(plan['total_deviation_percent_points']) <= best+D('0.000001')]
    result=min(equivalent,key=lambda plan:(D(plan['sell_amount'])>0,D(plan['buy_amount'])+D(plan['sell_amount']),D(plan['estimated_cost'])))
    if D(result['sell_amount'])>0:
        result['selection_reason']='목표 비중 편차를 줄이기 위해 매도·매수를 함께 계산했습니다.'
    elif D(result['buy_amount'])>0:
        result['selection_reason']='매수만으로 가능한 조정입니다.'
    else:
        result['selection_reason']='추가 매매 없이 목표 비중을 유지합니다.' if result['target_reached'] else '거래 가능한 자금·수량 조건에서 보유를 유지합니다.'
    return result
