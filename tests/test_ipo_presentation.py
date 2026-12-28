from __future__ import annotations

from tests.css_source import read_css

import asyncio
import json
import subprocess
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch

import app.services.ipo.applications  # Ensure patch target module is loaded.
from app.services import stock_master
from app.services.ipo.store import get_ipo_calendar_events
from app.services.ipo.display import display_records, market_day
from app.services.ipo.identity import spac_name_key
from app.services.ipo.presentation import derive_filter_group, derive_market_state


ROOT = Path(__file__).resolve().parents[1]


def _run_ipo_date_js(expression: str) -> str:
    static = ROOT / "app" / "static"
    assets = ("wealth-date-helper.js", "wealth-ipo-date.js")
    sources = [(static / name).read_text(encoding="utf-8") for name in assets]
    script = f"""
globalThis.window = {{}};
for (const source of {json.dumps(sources)}) eval(source);
process.stdout.write(String({expression}));
"""
    # Keep large browser assets out of Windows' command-line length limit.
    with tempfile.NamedTemporaryFile("w", suffix=".js", encoding="utf-8", delete=False) as handle:
        handle.write(script)
        script_path = handle.name
    try:
        return subprocess.check_output(["node", script_path], cwd=ROOT, text=True, encoding="utf-8").strip()
    finally:
        Path(script_path).unlink(missing_ok=True)


class IpoPresentationTests(unittest.TestCase):
    def test_subscription_status_uses_canonical_dates_and_kst(self):
        ipo = {"subscription_start": "2026-09-19", "subscription_end": "2026-09-20", "status": "CLOSED"}
        for today, expected in (
            ("2026-09-18", "예정"),
            ("2026-09-19", "중"),
            ("2026-09-20", "중"),
            ("2026-09-21", "마감"),
        ):
            expression = f"window.WealthIpoDate.subscriptionStatus({json.dumps(ipo)}, '{today}')"
            self.assertEqual(_run_ipo_date_js(expression), expected)

    def test_subscription_status_kst_midnight_boundary_and_invalid_dates(self):
        ipo = {"subscription_start": "2026-09-19", "subscription_end": "2026-09-20"}
        expression = f"window.WealthIpoDate.subscriptionStatus({json.dumps(ipo)}, window.WealthIpoDate.todayKst(new Date('2026-09-18T15:00:00.000Z')))"
        self.assertEqual(_run_ipo_date_js(expression), "중")
        invalid = {"subscription_start": "2026-02-30", "subscription_end": "2026-03-01"}
        self.assertEqual(_run_ipo_date_js(f"window.WealthIpoDate.subscriptionStatus({json.dumps(invalid)}, '2026-02-28')"), "null")

    def test_ipo_schedule_tabs_use_kst_dates_and_official_listing_evidence(self):
        past = {"ipo_id": "synthetic", "identity_alias_ids": ["legacy"], "stock_code": "179880",
                "subscription_start": "2026-10-01", "subscription_end": "2026-10-02",
                "expected_listing_date": "2026-10-15", "market_state": "LISTING_UPCOMING"}
        cases = [
            (past, "PAST_SCHEDULE", "LISTING_UNCONFIRMED"),
            ({**past, "market_state": "LISTED", "actual_listing_date": "2026-10-15"},
             "PAST_SCHEDULE", "LISTING_UNCONFIRMED"),
            ({**past, "actual_listing_date": "2026-10-15", "sources": {"official_historical_import": {}}},
             "LISTED", "LISTED"),
            ({**past, "expected_listing_date": "2026-12-15"}, "ACTIVE", "LISTING_UPCOMING"),
            ({**past, "expected_listing_date": "2026-12-08"}, "ACTIVE", "LISTING_UPCOMING"),
            ({"expected_listing_date": "2026-12-15", "market_state": "DATE_UNKNOWN"},
             "ACTIVE", "DATE_UNKNOWN"),
            ({"expected_listing_date": "2026-12-15", "market_state": "DATE_UNKNOWN",
              "sources": {"schedule_reconciliation": {"status": "review_required"}}},
             "PAST_SCHEDULE", "DATE_UNKNOWN"),
            ({"subscription_start": "2026-12-07", "subscription_end": "2026-12-08"},
             "ACTIVE", "SUBSCRIPTION_OPEN"),
            ({"subscription_start": "2026-12-09", "subscription_end": "2026-12-10",
              "expected_listing_date": "2026-12-15"}, "ACTIVE", "UPCOMING"),
            ({"subscription_start": "2026-12-09", "market_state": "UPCOMING"}, "ACTIVE", "UPCOMING"),
            ({"subscription_end": "2026-12-08", "market_state": "SUBSCRIPTION_OPEN"},
             "ACTIVE", "SUBSCRIPTION_OPEN"),
            ({"subscription_end": "2026-12-07"}, "PAST_SCHEDULE", "SUBSCRIPTION_CLOSED"),
            ({**past, "market_state": "POSTPONED"}, "PAST_SCHEDULE", "POSTPONED"),
            ({**past, "market_state": "WITHDRAWN"}, "PAST_SCHEDULE", "WITHDRAWN"),
            ({**past, "market_state": "DATE_UNKNOWN"}, "PAST_SCHEDULE", "DATE_UNKNOWN"),
            ({"subscription_start": "2026-12-10", "subscription_end": "2026-12-08"},
             "PAST_SCHEDULE", "DATE_UNKNOWN"),
            ({"actual_listing_date": "2026-11-31", "sources": {"official_historical_import": {}}},
             "PAST_SCHEDULE", "DATE_UNKNOWN"),
            ({"actual_listing_date": "2026-12-09", "sources": {"official_historical_import": {}}},
             "PAST_SCHEDULE", "DATE_UNKNOWN"),
            ({}, "PAST_SCHEDULE", "DATE_UNKNOWN"),
        ]
        rows = json.dumps([ipo for ipo, _, _ in cases])
        result = _run_ipo_date_js(f"""JSON.stringify((() => {{
          const rows = {rows};
          const original = JSON.stringify(rows);
          const today = window.WealthIpoDate.todayKst(new Date('2026-12-07T15:00:00Z'));
          const dates = window.WealthIpoDateRules;
          return {{today, unchanged: original === JSON.stringify(rows.map(row => {{
            dates.classifySchedule(row, today); return row;
          }})), tabs: rows.map(row => dates.classifySchedule(row, today))}};
        }})())""")
        self.assertEqual(json.loads(result), {
            "today": "2026-12-08", "unchanged": True,
            "tabs": [{"group": group, "status": status} for _, group, status in cases],
        })

    def test_score_labels_and_presentation_only_contract(self):
        static = ROOT / "app" / "static"
        card_view = (static / "wealth-ipo-schedule-card-view.js").read_text(encoding="utf-8")
        date = (static / "wealth-ipo-date.js").read_text(encoding="utf-8")
        ipo = (static / "wealth-ipo.js").read_text(encoding="utf-8")
        self.assertIn("점수 산정중", card_view)
        self.assertIn("별도평가", card_view)
        self.assertIn("window.WealthIpoDate = {", date)
        for source in (date, card_view, ipo):
            self.assertNotIn("write_market_store", source)
        self.assertNotIn("/api/ipo/applications/", date)
        self.assertNotIn("/api/ipo/applications/", ipo)

    def test_subscription_period_projects_only_first_and_last_day_and_owner_independent(self):
        market = {
            "schema_version": 1,
            "ipos": [{
                "ipo_id": "ipo-period", "stock_code": "123456",
                "sources": {"dart_schedule_verification": {"status": "verified", "checked_date": market_day()}},
                "company_name": "기간테스트",
                "subscription_start": "2026-09-18",
                "subscription_end": "2026-09-20",
                "listing_track": "spac",
            }],
        }
        with patch("app.services.ipo.store.read_market_store", return_value=market), \
             patch("app.services.ipo.applications.get_user_applications", return_value={"applications": {}}):
            events = get_ipo_calendar_events("user", "2026-09-18", "2026-09-20", "아빠")
        subscription_events = [event for event in events if event["type"].startswith("ipo_subscription")]
        self.assertEqual([event["date"] for event in subscription_events], ["2026-09-18", "2026-09-20"])
        self.assertEqual([event["title"] for event in subscription_events], ["🎯 기간테스트 청약 첫째날", "🎯 기간테스트 청약 마지막날"])
        self.assertTrue(all(event["owner"] == "모두" for event in events))
        self.assertTrue(all(event["meta"]["company_name"] == "기간테스트" for event in events))

    def test_saved_npay_listing_evidence_restores_actual_date_only_in_projection(self):
        ipo = {"ipo_id": "completed", "stock_code": "0227d0", "sources": {
            "schedule_fields": {"actual_listing_date": {
                "source": "npay", "value": "2026-10-30",
                "raw_field": "lcalDate (LISTING response, ipoStatus=상장)",
            }},
        }}
        today = date(2026, 12, 7)
        projected, = display_records([ipo], today)
        self.assertEqual(projected["stock_code"], "0227D0")
        self.assertEqual(projected["actual_listing_date"], "2026-10-30")
        self.assertEqual(derive_market_state(projected, today), "LISTED")
        self.assertEqual(derive_filter_group("LISTED", "ALLOCATED_UNSOLD"), "ACTIVE")
        self.assertNotIn("actual_listing_date", ipo)
        self.assertNotIn("actual_listing_date", display_records([ipo], date(2026, 10, 29))[0])
        ipo["sources"]["npay_historical_observations"] = [{
            "schedule_source": "npay_stock_completed_ipo", "ipo_status": "상장",
            "stock_code": "0227D0", "actual_listing_date": "2026-10-31",
        }]
        self.assertNotIn("actual_listing_date", display_records([ipo], today)[0])

    def test_spac_display_preserves_ids_and_refuses_conflicting_official_codes(self):
        legal = {"ipo_id": "legal", "company_name": "신영해피투모로우제12호기업인수목적",
                 "corp_code": "01000001", "subscription_start": "2026-10-12"}
        alias = {**legal, "ipo_id": "alias", "company_name": "신영스팩12호", "stock_code": "0231Y0"}
        self.assertEqual(spac_name_key(legal), spac_name_key(alias))
        projected, = display_records([legal, alias])
        self.assertEqual(projected["ipo_id"], "legal")
        self.assertEqual(projected["stock_code"], "0231Y0")
        self.assertEqual(projected["identity_alias_ids"], ["alias"])
        self.assertEqual(len(display_records([{**legal, "stock_code": "0227D0"}, alias])), 2)
        unrelated = {**alias, "corp_code": "01000002"}
        self.assertEqual(len(display_records([legal, unrelated])), 2)

    def test_stock_search_resolves_public_ipo_name_and_code_to_krw(self):
        market = {"ipos": [
            {"company_name": "합성공모주", "stock_code": "0227D0"},
            {"company_name": "합성스팩", "stock_code": "0231Y0"},
        ]}
        cases = (("0227d0", "0227D0", "합성공모주"), ("합성공모주", "0227D0", "합성공모주"),
                 ("0231y0", "0231Y0", "합성스팩"), ("합성스팩", "0231Y0", "합성스팩"))
        with patch.object(stock_master, "_INITIALIZED", True), \
             patch.object(stock_master, "_NAME_TO_CODE_MAP", {}), \
             patch("app.services.ipo.store.read_market_store_read_only", return_value=market):
            for query, code, name in cases:
                with self.subTest(query=query):
                    expected = {"code": code, "name": name, "currency": "KRW"}
                    result = stock_master.search_stock_by_name(query)
                    self.assertEqual(result, {"found": True, **expected, "suggestions": [expected]})
                    self.assertEqual(asyncio.run(stock_master.async_search_stock_by_name(query)), result)

    def test_actual_listing_date_has_priority_and_expected_is_fallback(self):
        market = {"schema_version": 1, "ipos": [
            {"ipo_id": "actual", "stock_code": "234567", "company_name": "실제상장", "actual_listing_date": "2026-09-22", "expected_listing_date": "2026-09-20"},
            {"ipo_id": "expected", "stock_code": "345678", "company_name": "예정상장", "expected_listing_date": "2026-09-21"},
        ]}
        with patch("app.services.ipo.store.read_market_store", return_value=market):
            events = get_ipo_calendar_events(None, "2026-09-01", "2026-09-30")
        listings = {event["meta"]["ipo_id"]: event for event in events if event["type"] == "ipo_listing"}
        self.assertEqual(listings["actual"]["date"], "2026-09-22")
        self.assertEqual(listings["actual"]["meta"]["listing_status"], "actual")
        self.assertEqual(listings["expected"]["date"], "2026-09-21")
        self.assertEqual(listings["expected"]["meta"]["listing_status"], "expected")

    def test_calendar_rendering_has_name_overflow_and_timezone_contract(self):
        calendar = (ROOT / "app" / "static" / "wealth-calendar.js").read_text(encoding="utf-8")
        self.assertIn("names.slice(0, 3)", calendar)
        self.assertIn("cal-ipo-overflow", calendar)
        helper = (ROOT / "app" / "static" / "wealth-date-helper.js").read_text(encoding="utf-8")
        index = (ROOT / "app" / "static" / "index.html").read_text(encoding="utf-8")
        self.assertIn("const getKstToday = window.WealthDateHelper.getKstIsoDate;", calendar)
        self.assertIn("timeZone: 'Asia/Seoul'", helper)
        self.assertLess(index.index("/static/wealth-date-helper.js?"), index.index("/static/wealth-calendar.js?"))
        self.assertNotIn("new Date().toISOString().slice(0, 10)", calendar)

    def test_refresh_button_uses_wealth_action_style_and_restores_loading_state(self):
        index = (ROOT / "app" / "static" / "index.html").read_text(encoding="utf-8")
        market = (ROOT / "app" / "static" / "wealth-ipo-market-controller.js").read_text(encoding="utf-8")
        self.assertIn('id="ipoRefreshBtn" class="button secondary wealth-ui-button" data-ui="button"', index)
        self.assertIn("setButtonPending(button, true,", market)
        self.assertIn("{ ariaBusy: true }", market)
        self.assertIn("{ ariaBusy: false }", market)
        self.assertIn("setButtonPending(button, false,", market)
        self.assertIn("refreshInFlight = false;", market)
        self.assertIn("!Array.isArray(data?.market?.ipos)", market)
        self.assertIn("공모주 일정 동기화가 부분 성공했습니다.", market)
        self.assertIn("setMarketIpos(data.market.ipos);", market)
        self.assertIn("if (calendar?.isCalendarPanelActive?.()) await calendar.loadCalendar();", market)

    def test_ipo_account_controls_use_backend_broker_and_candidate_resolution(self):
        static = ROOT / "app" / "static"
        ipo = (static / "wealth-ipo.js").read_text(encoding="utf-8")
        account = (static / "wealth-ipo-applicant-account-controller.js").read_text(encoding="utf-8")
        api = (static / "wealth-ipo-applicant-api.js").read_text(encoding="utf-8")
        view = (static / "wealth-ipo-applicant-view.js").read_text(encoding="utf-8")
        model = (static / "wealth-ipo-applicant-model.js").read_text(encoding="utf-8")
        index = (static / "index.html").read_text(encoding="utf-8")
        for module in ("api", "view", "model"):
            self.assertLess(index.index(f"/static/wealth-ipo-applicant-{module}.js?"),
                            index.index("/static/wealth-ipo.js?"))
        self.assertIn("WealthIpoApplicantApi.loadBrokers(ipoId)", account)
        self.assertIn("WealthIpoApplicantApi.loadAccountCandidates(ipoId, owner, broker, remap)", account)
        self.assertIn("/broker-options", api)
        self.assertIn("/account-candidates?owner=", api)
        self.assertIn("encodeURIComponent(owner)", api)
        self.assertIn("encodeURIComponent(broker)", api)
        self.assertIn("remap ? '&remap=true'", api)
        self.assertIn("WealthIpoApplicantModel.accountOptions(result.candidates)", account)
        self.assertIn("id: item.account_id", model)
        self.assertIn("WealthIpoApplicantView.renderAccountStatus(status, result.resolution_status)", account)
        self.assertIn("AUTO_SELECTED", view)
        self.assertIn("AMBIGUOUS_ACCOUNT", view)
        self.assertIn("/applicants/${encodeURIComponent(owner)}", api)
        self.assertIn("isRemap ? '/account/remap' : '/account'", api)
        self.assertIn("WealthIpoApplicantApi.saveAccount(ipoId, owner, isRemap, payload)", account)
        self.assertIn("expected_current_account_id = currentMapping.account_id", account)
        self.assertIn("계좌 변경", account)
        for source in (ipo, account, api, view, model):
            self.assertNotIn("realizedBrokerId", source)

    def test_calendar_detail_uses_canonical_ipo_event_labels_and_tooltips(self):
        calendar = (ROOT / "app" / "static" / "wealth-calendar.js").read_text(encoding="utf-8")
        for label in ("청약", "납입", "환불", "상장예정", "상장"):
            self.assertIn(label, calendar)
        self.assertIn('title="${escapeHtml(name)}"', calendar)

    def test_calendar_legend_and_compact_financial_labels(self):
        calendar = (ROOT / "app" / "static" / "wealth-calendar.js").read_text(encoding="utf-8")
        for label in ("청약", "상장", "수익", "손실", "배당", "수입", "지출"):
            self.assertIn(f">{label}<", calendar)
        for tone in ("tone-ipo-subscription", "tone-ipo-listing", "tone-profit", "tone-loss", "tone-dividend", "tone-income", "tone-expense"):
            self.assertIn(tone, calendar)
        self.assertIn("${label} ${sign}${formatMoney(pnlSum)}", calendar)
        self.assertIn("const cue = pnlSum > 0 ? '➕ ' : (pnlSum < 0 ? '➖ ' : '')", calendar)
        css = read_css((ROOT / "app" / "static" / "wealth-layout.css"))
        for token in ("--calendar-subscription-fg", "--calendar-listing-fg", "--calendar-profit-fg", "--calendar-loss-fg", "--calendar-dividend-fg", "--calendar-income-fg", "--calendar-expense-fg"):
            self.assertIn(token, css)
        self.assertIn(".calendar-legend-item.tone-ipo-subscription", css)
        self.assertIn(".calendar-legend-item.tone-ipo-listing", css)

    def test_calendar_semantic_palette_contract(self):
        css = read_css((ROOT / "app" / "static" / "wealth-layout.css"))
        expected = {
            "--calendar-loss-fg": "#448AFF",
            "--calendar-income-fg": "#FFAB40",
            "--calendar-expense-fg": "#4DF0FF",
            "--calendar-subscription-fg": "#A5B4FC",
            "--calendar-listing-fg": "#D8B4FE",
            "--calendar-dividend-fg": "#FFE082",
        }
        for variable, value in expected.items():
            self.assertIn(f"{variable}: {value}", css)
        self.assertIn("--calendar-profit-fg: #f87171", css)
        for tone in ("tone-ipo-subscription", "tone-ipo-listing", "tone-profit", "tone-loss", "tone-dividend", "tone-income", "tone-expense"):
            self.assertIn(f".calendar-legend-item.{tone}", css)
            self.assertIn(f".cal-badge.{tone}", css)


if __name__ == "__main__":
    unittest.main()
