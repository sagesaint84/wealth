"""Exercise portfolio month/day aggregation with synthetic records."""
from pathlib import Path
import subprocess


def test_portfolio_month_daily():
    root = Path(__file__).resolve().parents[1]
    subprocess.run(["node", "tests/portfolio_month_daily.cjs"], cwd=root, check=True)
