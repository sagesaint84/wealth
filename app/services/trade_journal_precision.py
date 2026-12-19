"""Decimal execution comparison for journal imports."""
from decimal import Decimal, ROUND_DOWN, ROUND_HALF_UP, localcontext
from app.services import trade_journal_store as store

EXECUTION_VALUES = ("average_price", "amount")
PRECISION_VALUE_FIELDS = (*EXECUTION_VALUES, "commission", "tax")

def _positive_execution_values(row):
    try:
        for field in EXECUTION_VALUES:
            store.number(row[field])
    except store.JournalError:
        return False
    return all(row[field] is not None and Decimal(row[field]) > 0 for field in EXECUTION_VALUES)


def _value_only_difference(listed, current, fields=EXECUTION_VALUES):
    # Compare every normalized identity/status field and all other execution
    # values, except the explicitly scoped decimal fields.
    if listed is None or listed[:4] != current[:4]:
        return False
    return ({k: v for k, v in listed[-1].items() if k not in fields}
            == {k: v for k, v in current[-1].items() if k not in fields})


def _precision_equivalent(first, second, currency):
    """Recognize bounded decimal representation differences, not price corrections."""
    with localcontext() as ctx:
        ctx.prec = 80
        a, b = Decimal(first), Decimal(second)
        if a == b:
            return True
        # Conservative application guard. Never accept a difference of a
        # whole won or cent, even if one endpoint omits fractional digits.
        minor = {"KRW": Decimal("1"), "USD": Decimal("0.01")}.get(currency)
        difference = abs(a - b)
        if minor is None or difference >= minor:
            return False
        # Aggregated fractional fills can differ by several last digits;
        # regard them as equivalent only when both round to the same
        # native-currency minor unit, or a coarser displayed value is an
        # exact rounding/truncation of the finer representation.
        if a.quantize(minor, rounding=ROUND_HALF_UP) == b.quantize(minor, rounding=ROUND_HALF_UP):
            return True
        a_places = len(first.partition(".")[2].rstrip("0"))
        b_places = len(second.partition(".")[2].rstrip("0"))
        if a_places == b_places:
            return False
        unit = Decimal(1).scaleb(-min(a_places, b_places))
        coarse, fine = (a, b) if a_places < b_places else (b, a)
        return coarse in (fine.quantize(unit, rounding=ROUND_HALF_UP),
                          fine.quantize(unit, rounding=ROUND_DOWN))


def _precision_values_match(first, second, currency):
    """Compare execution values without using commission or tax as match criteria."""
    for field in PRECISION_VALUE_FIELDS:
        if field in ("commission", "tax"):
            continue
        left, right = first[field], second[field]
        if left is None or right is None:
            if left is not right:
                return False
        elif not _precision_equivalent(left, right, currency):
            # Tiny differences may straddle a rounding boundary. Never
            # extend this tolerance to quantity, identity or missing values.
            limit = {"USD": Decimal("0.005"), "KRW": Decimal("0.5")}.get(currency)
            with localcontext() as ctx:
                ctx.prec = 80
                if limit is not None and abs(Decimal(left) - Decimal(right)) < limit:
                    continue
            return False
    return True


def _execution_value_comparison(row, latest):
    with localcontext() as ctx:
        ctx.prec = 80
        return {key: {"list": row[key], "detail": latest[key],
                      "difference": format(Decimal(latest[key]) - Decimal(row[key]), "f")
                      if latest[key] is not None and row[key] is not None
                      and len(latest[key]) <= 40 and len(row[key]) <= 40 else None}
                for key in PRECISION_VALUE_FIELDS}
