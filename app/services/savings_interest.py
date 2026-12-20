"""Savings and loan interest calculations."""
from __future__ import annotations
import math
from typing import Any


def calculate_interest(
    saving_type: str,
    principal_or_monthly: float,
    interest_rate: float,
    duration_months: int,
    tax_type: str = "normal",
    current_paid_amount: float | None = None,
) -> dict[str, Any]:
    """
    정기예금 및 정기적금의 세전이자, 소득세, 세후이자, 만기지급액을 정밀 계산합니다.
    """
    rate = float(interest_rate or 0.0) / 100.0
    months = max(1, int(duration_months or 12))
    amt = float(principal_or_monthly or 0.0)

    if saving_type == "housing":
        cur_amt = float(current_paid_amount or 0.0) if current_paid_amount is not None and current_paid_amount > 0 else amt
        total_principal = cur_amt
        pre_tax_interest = total_principal * rate
    elif saving_type == "deposit":
        total_principal = amt
        pre_tax_interest = total_principal * rate * (months / 12.0)
    else:
        total_principal = amt * months
        pre_tax_interest = amt * rate * (months * (months + 1) / 24.0)

    if tax_type == "preferential":
        tax_rate = 0.014
    elif tax_type == "tax_free":
        tax_rate = 0.0
    else:
        tax_rate = 0.154

    tax_amount = math.floor(pre_tax_interest * tax_rate)
    after_tax_interest = pre_tax_interest - tax_amount
    maturity_total = total_principal + after_tax_interest

    return {
        "saving_type": saving_type,
        "total_principal": round(total_principal),
        "pre_tax_interest": round(pre_tax_interest),
        "tax_rate_percent": round(tax_rate * 100, 1),
        "tax_amount": round(tax_amount),
        "after_tax_interest": round(after_tax_interest),
        "maturity_total": round(maturity_total),
    }


def calculate_loan_interest(
    current_balance: float,
    interest_rate: float,
    repayment_type: str = "bullet",
    remaining_months: int = 12,
) -> dict[str, Any]:
    """대출의 월 예상 이자 및 상환액을 계산합니다."""
    balance = max(0.0, float(current_balance or 0.0))
    rate = max(0.0, float(interest_rate or 0.0)) / 100.0

    monthly_rate = rate / 12.0
    monthly_interest = round(balance * monthly_rate)

    monthly_principal = 0
    monthly_payment = monthly_interest

    if repayment_type == "amortizing" and remaining_months > 0 and balance > 0 and monthly_rate > 0:
        factor = (1.0 + monthly_rate) ** remaining_months
        monthly_payment = round(balance * (monthly_rate * factor) / (factor - 1.0))
        monthly_principal = max(0, monthly_payment - monthly_interest)
    elif repayment_type == "principal" and remaining_months > 0 and balance > 0:
        monthly_principal = round(balance / remaining_months)
        monthly_payment = monthly_principal + monthly_interest

    return {
        "current_balance": round(balance),
        "interest_rate": round(rate * 100, 2),
        "monthly_interest": monthly_interest,
        "monthly_principal": monthly_principal,
        "monthly_payment": monthly_payment,
        "repayment_type": repayment_type,
    }
