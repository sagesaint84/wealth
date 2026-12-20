"""Read and write the stock alias cache and index legacy stock records."""

import json

from app.services.secure_files import atomic_write_private_json


def read_stock_master_cache(path):
    with open(path, "r", encoding="utf-8") as stream:
        return json.load(stream)


def write_stock_master_cache(path, name_to_code, code_to_name):
    atomic_write_private_json(path, {"name_to_code": name_to_code, "code_to_name": code_to_name}, indent=2)


def index_legacy_stock_records(data_dir, name_to_code, code_to_name, normalize_key) -> None:
    # portfolio.json
    portfolio_file = data_dir / "portfolio.json"
    if portfolio_file.exists():
        try:
            with open(portfolio_file, "r", encoding="utf-8") as f:
                p_data = json.load(f)
                for h in p_data.get("holdings", []):
                    c = str(h.get("code", "")).strip()
                    n = str(h.get("name", "")).strip()
                    if c and n:
                        code_to_name[c] = n
                        name_to_code[n] = c
                        name_to_code[normalize_key(n)] = c
        except Exception:
            pass

    # actual_dividend_records.json
    div_file = data_dir / "actual_dividend_records.json"
    if div_file.exists():
        try:
            with open(div_file, "r", encoding="utf-8") as f:
                d_data = json.load(f)
                for r in d_data.get("records", []):
                    c = str(r.get("code", "")).strip()
                    n = str(r.get("name", "")).strip()
                    if c and n:
                        code_to_name[c] = n
                        name_to_code[n] = c
                        name_to_code[normalize_key(n)] = c
        except Exception:
            pass

    # realized_pnl_records.json
    pnl_file = data_dir / "realized_pnl_records.json"
    if pnl_file.exists():
        try:
            with open(pnl_file, "r", encoding="utf-8") as f:
                r_data = json.load(f)
                for r in r_data.get("records", []):
                    c = str(r.get("code", "")).strip()
                    n = str(r.get("name", "")).strip()
                    if c and n and c != n:
                        code_to_name[c] = n
                        name_to_code[n] = c
                        name_to_code[normalize_key(n)] = c
        except Exception:
            pass
