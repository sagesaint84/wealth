"""Portfolio allocation aggregates by currency, security classification and sector."""

from typing import Any

from app.services.stock_sectors import stock_sector_index, resolve_stock_sector


def build_currency_classifications(enriched, total_cash_krw, total_cash_usd, usd_rate,
                                   total_cash_krw_combined, total_value):
    currency_summary: dict[str, dict[str, float]] = {
        "KRW": {
            "market_value": total_cash_krw,
            "market_value_krw": total_cash_krw,
            "stock_value_krw": 0.0,
            "cost_value_krw": 0.0,
            "cash": total_cash_krw,
        },
        "USD": {
            "market_value": total_cash_usd,
            "market_value_krw": total_cash_usd * usd_rate,
            "stock_value": 0.0,
            "stock_value_krw": 0.0,
            "cost_value_krw": 0.0,
            "cash": total_cash_usd,
        },
    }

    classifications: dict[str, dict[str, Any]] = {}
    kr_etf_prefixes = ("KODEX", "TIGER", "ACE", "SOL", "PLUS", "RISE", "HANARO", "KOSEF", "ARIRANG", "KOACT", "WON", "1Q", "KIWOOM", "TIMEFOLIO", "WOORI", "KBSTAR")
    overseas_keywords = ("미국", "S&P", "나스닥", "NASDAQ", "다우", "DOW", "글로벌", "GLOBAL", "차이나", "중국", "CHINA", "인도", "INDIA", "일본", "JAPAN", "TOPIX", "NIKKEI", "유로", "EURO", "베트남", "VIETNAM", "FANG", "필라델피아", "빅테크", "BIG TECH", "월드", "WORLD", "선진국", "신흥국", "MSCI", "유럽", "대만", "해외")
    us_etf_tickers = {
        "QQQ", "QQQM", "SPY", "VOO", "IVV", "TLT", "TQQQ", "QLD", "SOXL", "SOXS",
        "SQQQ", "SCHD", "JEPI", "JEPQ", "DIA", "IWM", "VNQ", "GLD", "SLV", "SPYG",
        "QNDX", "SMH", "XLK", "XLE", "XLF", "XLV", "XLY", "XLP", "XLI", "XLU",
        "XLRE", "XLB", "IEF", "SHY", "BND", "AGG", "VT", "VTI", "VXUS", "ARKK",
        "BIL", "SHV", "VGK", "EEM", "VWO", "HYG", "LQD", "JNK", "TMF", "UPRO",
        "SPXU", "LABU", "LABD", "NUGT", "DUST", "FNGU", "BULZ"
    }

    for item in enriched:
        currency = item["currency"]
        bucket = currency_summary.setdefault(currency, {
            "market_value": 0.0, "market_value_krw": 0.0, "cost_value_krw": 0.0, "stock_value_krw": 0.0, "stock_value": 0.0, "cash": 0.0,
        })
        bucket["market_value"] += item["quantity"] * item["current_price"]
        bucket["market_value_krw"] += item["market_value_krw"]
        bucket["stock_value_krw"] = bucket.get("stock_value_krw", 0.0) + item["market_value_krw"]
        if currency == "USD":
            bucket["stock_value"] = bucket.get("stock_value", 0.0) + (item["quantity"] * item["current_price"])
        bucket["cost_value_krw"] += item["cost_value_krw"]

        name = item["name"].strip()
        name_upper = name.upper()
        code_upper = str(item.get("code", "")).strip().upper()

        if item["currency"] == "KRW":
            is_kr_etf = any(name_upper.startswith(p) for p in kr_etf_prefixes) or "ETF" in name_upper
            if is_kr_etf:
                if any(k.upper() in name_upper for k in overseas_keywords):
                    group = "국내상장해외ETF"
                else:
                    group = "국내ETF"
            else:
                group = "국내주식"
        else:
            if (
                code_upper in us_etf_tickers
                or "ETF" in name_upper
                or "TRUST" in name_upper
                or "FUND" in name_upper
                or "ISHARES" in name_upper
                or "VANGUARD" in name_upper
                or "INVESCO" in name_upper
                or "SPDR" in name_upper
            ):
                group = "해외ETF"
            else:
                group = "해외주식"

        item["asset_classification"] = group
        classification = classifications.setdefault(group, {"name": group, "market_value_krw": 0.0, "cost_value_krw": 0.0, "holding_count": 0})
        classification["market_value_krw"] += item["market_value_krw"]
        classification["cost_value_krw"] += item["cost_value_krw"]
        classification["holding_count"] += 1

    if total_cash_krw_combined > 0:
        classifications["현금·예수금"] = {
            "name": "현금·예수금",
            "market_value_krw": total_cash_krw_combined,
            "cost_value_krw": total_cash_krw_combined,
            "profit_krw": 0.0,
            "return_rate": 0.0,
            "holding_count": 0,
            "weight": total_cash_krw_combined / total_value * 100 if total_value else 0.0,
        }

    classification_list = []
    for classification in classifications.values():
        classification.setdefault("profit_krw", classification["market_value_krw"] - classification["cost_value_krw"])
        classification.setdefault("return_rate", classification["profit_krw"] / classification["cost_value_krw"] * 100 if classification["cost_value_krw"] else 0.0)
        classification["weight"] = classification["market_value_krw"] / total_value * 100 if total_value else 0.0
        classification_list.append(classification)

    order_map = {
        "국내주식": 1,
        "국내ETF": 2,
        "국내상장해외ETF": 3,
        "해외주식": 4,
        "해외ETF": 5,
        "현금·예수금": 6,
    }
    classification_list.sort(key=lambda item: order_map.get(item["name"], 99))

    return currency_summary, classification_list


def build_sector_classifications(data, enriched, account_list, total_cash_krw_combined, total_value):
    # 섹터별 포트폴리오 집계
    sectors: dict[str, dict[str, Any]] = {}
    sector_index = stock_sector_index(data.get("holdings", []))
    for item in enriched:
        sec = resolve_stock_sector(sector_index, item)
        item["sector"] = sec
        s_obj = sectors.setdefault(sec, {
            "name": sec,
            "market_value_krw": 0.0,
            "cost_value_krw": 0.0,
            "profit_krw": 0.0,
            "return_rate": 0.0,
            "holding_count": 0,
            "weight": 0.0,
        })
        s_obj["market_value_krw"] += item["market_value_krw"]
        s_obj["cost_value_krw"] += item["cost_value_krw"]
        s_obj["profit_krw"] += item["profit_krw"]
        s_obj["holding_count"] += 1

    if total_cash_krw_combined > 0:
        sectors["현금·예수금"] = {
            "name": "현금·예수금",
            "market_value_krw": total_cash_krw_combined,
            "cost_value_krw": total_cash_krw_combined,
            "profit_krw": 0.0,
            "return_rate": 0.0,
            "holding_count": len([a for a in account_list if a.get("cash_total_krw", 0) > 0]),
            "weight": total_cash_krw_combined / total_value * 100 if total_value else 0.0,
        }

    sector_list = []
    for s_obj in sectors.values():
        s_obj["return_rate"] = s_obj["profit_krw"] / s_obj["cost_value_krw"] * 100 if s_obj["cost_value_krw"] else 0.0
        s_obj["weight"] = s_obj["market_value_krw"] / total_value * 100 if total_value else 0.0
        sector_list.append(s_obj)
    sector_list.sort(key=lambda x: x["market_value_krw"], reverse=True)

    return sector_list
