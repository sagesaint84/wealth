import csv
import io
from app.services.holdings_image import parse_tsv, preview
from app.services.portfolio_holding_dashboard import build_dashboard_holdings
from app.services.portfolio import upsert_holdings
import pytest


def tsv(words):
    out = io.StringIO()
    writer = csv.DictWriter(out, fieldnames=["level","conf","left","top","width","height","text"], delimiter="\t")
    writer.writeheader()
    for x,y,text in words:
        writer.writerow(dict(level=5, conf=95, left=x, top=y, width=max(15,len(text)*9), height=20, text=text))
    return out.getvalue()


def test_preview_matches_and_cross_checks_cost():
    words = [(10,50,"종목명"),(300,50,"잔고수량"),(500,50,"매입가"),(700,50,"매입금액"),
             (10,100,"KODEX"),(75,100,"나스닥"),(310,100,"1,410"),(510,100,"25,273"),(710,100,"35,635,989")]
    holdings = [dict(id="a", name="KODEX 나스닥", currency="KRW")]
    row = parse_tsv(tsv(words), holdings)["rows"][0]
    assert (row["id"],row["quantity"],row["avg_price"],row["purchase_amount"]) == ("a",1410,25273,35635989)
    words[-1] = (710,100,"99,999,999")
    assert not parse_tsv(tsv(words), holdings)["rows"]


def test_missing_headers_and_invalid_file_rejected():
    assert not parse_tsv(tsv([(10,10,"hello")]), [])["rows"]
    with pytest.raises(ValueError):
        preview(b"not an image", "image/png", [])


def test_balance_screenshot_without_purchase_amount():
    words = [(10,50,"종목명"),(350,50,"평가손익"),(600,50,"잔고수량"),(850,50,"매입가"),
             (10,100,"KODEX 나스닥"),(350,100,"-12,000"),(610,100,"430"),(860,100,"17,091"),
             (10,130,"국내"),(350,130,"-14.10%"),(610,130,"6,312,400"),(860,130,"14,680")]
    result = parse_tsv(tsv(words), [dict(id="a", name="KODEX 나스닥", currency="KRW")])
    assert len(result["rows"]) == 1
    row = result["rows"][0]
    assert (row["quantity"], row["avg_price"], row["purchase_amount"]) == (430, 17091, None)
    assert any("매입금액" in warning for warning in result["warnings"])


def test_two_line_balance_does_not_read_valuation_as_quantity():
    words = [(10,50,"종목명"),(350,50,"평가손익"),(600,50,"보유잔고"),(850,50,"평균단가"),
             (10,100,"KODEX 나스닥"),(350,100,"6,208"),(610,100,"450"),(860,100,"24,576"),
             (10,130,"ETF"),(350,130,"0.05%"),(610,130,"11,065,500"),(860,130,"24,590")]
    result = parse_tsv(tsv(words), [dict(id="a", name="KODEX 나스닥", currency="KRW")])
    assert [(r["quantity"], r["avg_price"]) for r in result["rows"]] == [(450,24576)]


def test_exact_purchase_amount_drives_profit():
    h=dict(id="a",account_id="a",code="1",name="test",currency="KRW",quantity=1410,
           avg_price=25273,current_price=24590,purchase_amount=35635989)
    data={"holdings":[h],"settings":{}}
    rows, value, cost=build_dashboard_holdings(data,{},{"KRW":1},{},lambda v,*a:float(v or 0))
    assert value == 34671900 and cost == 35635989 and rows[0]["profit_krw"] == -964089


def test_sync_preserves_cost_only_when_position_unchanged():
    old=dict(id="a",account_id="a",code="1",quantity=2,avg_price=100,currency="KRW",purchase_amount=201)
    data={"holdings":[old]}
    new={k:v for k,v in old.items() if k!="purchase_amount"}
    upsert_holdings(data,[new])
    assert data["holdings"][0]["purchase_amount"] == 201
    upsert_holdings(data,[{**new,"quantity":3}])
    assert "purchase_amount" not in data["holdings"][0]

def test_scoped_broker_sync_preserves_exact_cost_for_unchanged_position():
    from app.services.broker_holdings_sync import replace_holdings_in_scopes, ResolvedHoldingScope
    old=dict(id="a",account_id="acct",code="1",market="KRX",source="nh",quantity=2,
             avg_price=100,currency="KRW",purchase_amount=201)
    data={"holdings":[old]}
    incoming={k:v for k,v in old.items() if k not in {"id","purchase_amount"}}
    scope=[ResolvedHoldingScope("acct","DOMESTIC")]
    replace_holdings_in_scopes(data,[incoming],source="nh",scopes=scope)
    assert data["holdings"][0]["purchase_amount"] == 201
    replace_holdings_in_scopes(data,[{**incoming,"quantity":3}],source="nh",scopes=scope)
    assert "purchase_amount" not in data["holdings"][0]

def test_name_column_uses_its_header_when_quantity_is_third():
    words = [(147,655,"종목명"),(435,655,"잔고수량"),(761,655,"매입가"),(1072,655,"매입금액"),
             (23,753,"KODEX"),(120,753,"미국나스닥100"),(260,753,"100"),
             (559,753,"569"),(845,753,"22,588"),(1114,753,"12,852,826")]
    holdings = [dict(id="a",name="KoAct 미국나스닥성장기업액티브",currency="KRW"),
                dict(id="b",name="KODEX 미국나스닥100",currency="KRW")]
    rows = parse_tsv(tsv(words), holdings)["rows"]
    assert [(r["id"],r["quantity"],r["avg_price"],r["purchase_amount"]) for r in rows] == [
        ("b",569,22588,12852826)]

def test_ocr_misread_quantity_header_does_not_use_sellable_quantity():
    words = [(147,50,"종목명"),(437,50,"고잔수량"),(763,50,"매입가"),(1074,50,"매입금액"),
             (23,100,"KODEX 나스닥"),(559,100,"831"),(845,100,"23,047"),(1114,100,"19,152,232"),
             (1055,80,"매도가능수량")]
    rows = parse_tsv(tsv(words), [dict(id="b",name="KODEX 나스닥",currency="KRW")])["rows"]
    assert [(r["quantity"],r["avg_price"],r["purchase_amount"]) for r in rows] == [(831,23047,19152232)]
