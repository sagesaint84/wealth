from app.services.kodex_notice_candidates import extract_notice_candidates


def test_notice_candidates_require_explicit_full_payment_date():
    table = """<table><tr><th>종목 코드</th><th>분배금 (좌당, 원)</th></tr>
    <tr><td>0089D0</td><td>1,200</td></tr></table>"""
    assert extract_notice_candidates(table + '<img src="schedule.png">') == []
    rows = extract_notice_candidates(table + "<p>지급일: 2026.11.05</p>")
    assert rows == [{"code": "0089D0", "dps_krw": 1200,
                     "scheduled_payment_date": "2026-11-05", "status": "requires_review"}]
    assert extract_notice_candidates(table + "<p>지급일: 2026.11.05</p><p>지급일: 2026.11.06</p>") == []
