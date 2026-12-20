"""Initial account values for the portfolio dashboard before holdings are aggregated."""

from typing import Any, Callable
import math


def build_dashboard_accounts(
    data: dict[str, Any], usd_rate: float, to_number: Callable[..., float],
    current_year: Callable[[], int],
) -> dict[str, dict[str, Any]]:
    cash_balances = data["settings"].get("cash_balances", {})
    toss_cash = data["settings"].get("toss_cash", {})

    accounts: dict[str, dict[str, Any]] = {}
    toss_accounts = [a for a in data["accounts"] if a.get("broker") == "토스증권"]
    provider_keys = [str(a.get("account_key") or "") for a in toss_accounts]
    for a in data["accounts"]:
        acc_id = a["id"]
        acc_cash = cash_balances.get(acc_id)
        cash_source = "account_balance" if isinstance(acc_cash, dict) and acc_cash else "unavailable"
        if cash_source == "unavailable" and a.get("broker") == "토스증권":
            provider_key = str(a.get("account_key") or "")
            if isinstance(toss_cash.get(acc_id), dict):
                acc_cash = toss_cash[acc_id]
                cash_source = "legacy_account_id"
            elif provider_key and provider_keys.count(provider_key) == 1 and isinstance(toss_cash.get(provider_key), dict):
                acc_cash = toss_cash[provider_key]
                cash_source = "provider_account_key"
            elif len(toss_accounts) == 1 and not provider_key and (
                a.get("source") == "toss_api" or a.get("name") == "토스 일반 계좌"
            ) and len(toss_cash) == 1:
                # Retain the old single-account fallback only when unambiguous.
                only_value = next(iter(toss_cash.values()))
                if isinstance(only_value, dict):
                    acc_cash = only_value
                    cash_source = "legacy_single_account"
        acc_cash = acc_cash if isinstance(acc_cash, dict) else {}
        cash_known_currencies = []
        for currency in ("KRW", "USD"):
            raw = acc_cash.get(currency, acc_cash.get(currency.lower()))
            try:
                known = raw is not None and not isinstance(raw, bool) and math.isfinite(to_number(raw, float("nan")))
            except (TypeError, ValueError, OverflowError):
                known = False
            if known:
                cash_known_currencies.append(currency)
        cash_source = cash_source if cash_known_currencies else "unavailable"
        cash_krw = to_number(acc_cash.get("KRW", acc_cash.get("krw"))) if "KRW" in cash_known_currencies else 0.0
        cash_usd = to_number(acc_cash.get("USD", acc_cash.get("usd"))) if "USD" in cash_known_currencies else 0.0
        cash_total_krw = cash_krw + (cash_usd * usd_rate)

        # Ensure yearly_contributions consistency for pension & irp accounts
        acc_type = a.get("account_type")
        a_name = (a.get("name") or "").lower()
        if not acc_type:
            if "isa" in a_name:
                acc_type = "isa"
            elif "irp" in a_name:
                acc_type = "irp"
            elif "연금" in a_name or "pension" in a_name:
                acc_type = "pension_savings"
            else:
                acc_type = "general"

        ycs = a.get("yearly_contributions")
        ann_dep = to_number(a.get("annual_deposit"), 0.0)
        if (acc_type in ("pension_savings", "irp")) and (not ycs or len(ycs) == 0) and ann_dep > 0:
            cur_year = str(current_year())
            ycs = [{
                "year": cur_year,
                "deposit": ann_dep,
                "is_deductible": a.get("tax_deductible", True),
                "income_level": a.get("income_level", "low")
            }]
            a["yearly_contributions"] = ycs

        accounts[acc_id] = {
            **a,
            "account_type": acc_type,
            "yearly_contributions": ycs or [],
            "stock_value_krw": 0.0,
            "cash_krw": cash_krw,
            "cash_source": cash_source,
            "cash_known_currencies": cash_known_currencies,
            "cash_usd": cash_usd,
            "cash_total_krw": cash_total_krw,
            "market_value_krw": cash_total_krw,
            "cost_value_krw": 0.0,
            "profit_krw": 0.0,
            "holding_count": 0,
        }

    return accounts
