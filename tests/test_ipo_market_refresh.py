from __future__ import annotations

import copy
import json
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

import app.main as main
from app.services import portfolio
from app.services.ipo import refresh_adapter
from app.services.ipo.display import completed_listing_date
from app.services.ipo.identity import generate_ipo_id
from app.services.ipo.naver_client import NaverIpoClientError
from app.services.ipo.orchestrator import IpoRefreshAlreadyRunning, run_ipo_daily_pipeline
from app.services.ipo.presentation import derive_market_state
from app.services.ipo.source_discovery import discover_and_merge_primary_sources
from app.services.ipo.store import IpoStorageError, read_market_store


class IpoMarketRefreshTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = Path(self.temp.name)
        self.market_file = root / "market.json"
        self.portfolio_file = root / "portfolio.json"
        self.username = "ipo-refresh-user"
        self.market_file.write_text(json.dumps({"schema_version": 1, "updated_at": "old", "ipos": [{"ipo_id": "existing", "company_name": "기존일정"}]}, ensure_ascii=False), encoding="utf-8")
        self.portfolio_file.write_text(json.dumps({"settings": {"family_members": ["아빠", "엄마", "자녀"], "ipo": {"revision": 7, "applications": {"existing": {"applied_owners": ["아빠"], "target_owners": ["아빠", "엄마", "자녀"]}}}}}, ensure_ascii=False), encoding="utf-8")
        self.market_patch = patch("app.services.ipo.store.get_market_file", return_value=self.market_file)
        self.portfolio_patch = patch.object(portfolio, "_get_portfolio_file", return_value=self.portfolio_file)
        self.ipo_dir_patch = patch("app.services.ipo.store.get_ipo_data_dir", return_value=root)
        def _get_user_dir(u=None):
            p = root / "users" / (u or "fixture_default").strip()
            p.mkdir(parents=True, exist_ok=True)
            return p
        self.user_dir_patch = patch("app.services.user_manager.get_user_data_dir", side_effect=_get_user_dir)

        def _get_user_openapi_file(u):
            return root / "users" / str(u).strip() / "openapi_config.json"

        self.openapi_file_patch = patch(
            "app.services.user_openapi._get_user_openapi_file",
            side_effect=_get_user_openapi_file,
        )

        self.market_patch.start()
        self.portfolio_patch.start()
        self.ipo_dir_patch.start()
        self.user_dir_patch.start()
        self.openapi_file_patch.start()

        self.addCleanup(self.market_patch.stop)
        self.addCleanup(self.portfolio_patch.stop)
        self.addCleanup(self.ipo_dir_patch.stop)
        self.addCleanup(self.user_dir_patch.stop)
        self.addCleanup(self.openapi_file_patch.stop)

    def test_primary_refresh_quarantines_generated_id_collision_and_keeps_valid_observations(self):
        old_observation = {
            "company_name": "합성투자제1호기업인수목적",
            "subscription_start": "2026-12-10",
            "subscription_end": "2026-12-11",
        }
        original_id = generate_ipo_id(
            old_observation["company_name"], subscription_start=old_observation["subscription_start"],
        )
        retained = {
            "ipo_id": original_id, "company_name": "합성투자제1호스팩",
            "stock_code": "0123A0", "corp_code": "01000001",
            "subscription_start": "2026-12-17", "subscription_end": "2026-12-18",
        }
        self.market_file.write_text(
            json.dumps({"schema_version": 1, "ipos": [retained]}), encoding="utf-8",
        )
        portfolio_snapshot = json.loads(self.portfolio_file.read_bytes())
        applications = portfolio_snapshot["settings"]["ipo"]["applications"]
        applications[original_id] = {
            "applied_owners": ["아빠"],
            "applicants": {"아빠": {"allocation": {
                "quantity": 2, "links": [{"pnl_record_id": "fixture-sale", "matched_quantity": 1}],
            }}},
        }
        self.portfolio_file.write_text(json.dumps(portfolio_snapshot), encoding="utf-8")
        before = self.portfolio_file.read_bytes()
        new_observation = {
            "company_name": "합성신규기업", "corp_code": "01000002",
            "subscription_start": "2026-12-22", "subscription_end": "2026-12-23",
        }
        conflict = {
            **old_observation, "stock_code": "0123B0", "corp_code": "01000003",
            "subscription_start": "2026-12-12", "subscription_end": "2026-12-13",
        }
        provider = MagicMock()
        provider.fetch_upcoming_ipos.return_value = [
            old_observation, conflict, new_observation, new_observation,
            {**new_observation, "stock_code": "0123C0"},
        ]

        result = discover_and_merge_primary_sources(
            username=self.username, target_date_str="2026-12-08", npay_client=provider,
        )

        market = read_market_store()
        expected_new_id = generate_ipo_id(new_observation["company_name"], corp_code="01000002")
        ids = [row["ipo_id"] for row in market["ipos"]]
        self.assertEqual(ids, [original_id, expected_new_id])
        self.assertEqual(len(ids), len(set(ids)))
        original, added = market["ipos"]
        self.assertEqual({key: original[key] for key in retained}, retained)
        attempt = original["sources"]["schedule_refresh_attempts"]["npay"]
        self.assertEqual(attempt["outcome"], "read_ok")
        self.assertTrue(attempt["last_attempt_at"])
        self.assertEqual({key: added[key] for key in new_observation}, new_observation)
        self.assertEqual(added["stock_code"], "0123C0")
        self.assertEqual(result["status"], "ok")
        self.assertEqual(result["review_required"], 2)
        self.assertEqual(
            [(review["status"], review["reason"], review["candidate_ipo_ids"])
             for review in market["schedule_reviews"]],
            [("review_required", "duplicate_ipo_id", [original_id]),
             ("review_required", "conflicting_official_identifier", [original_id])],
        )
        self.assertEqual(self.portfolio_file.read_bytes(), before)

    def test_primary_refresh_supplements_existing_ipos_from_bounded_naver_listing_read(self):
        def ipo(ipo_id, code, **fields):
            return {"ipo_id": ipo_id, "stock_code": code, "company_name": ipo_id,
                    "subscription_start": "2026-10-01", "subscription_end": "2026-10-02",
                    "expected_listing_date": "2026-10-15", **fields}

        def listing(code, listing_date="2026-10-15", status="상장"):
            return {"stock_code": code, "raw_ipo_code": "A" + code, "ipo_status": status,
                    "actual_listing_date": listing_date}

        originals = [
            ipo("melcon-fixture", "179880"), ipo("spac-fixture", "0231y0"),
            ipo("missing-fixture", "123456"), ipo("conflict-fixture", "654321"),
            ipo("future-fixture", "777777") | {"expected_listing_date": "2026-12-15"},
            ipo("open-fixture", "888888") | {"subscription_start": "2026-12-07",
                                            "subscription_end": "2026-12-08",
                                            "expected_listing_date": "2026-12-15"},
            ipo("prior-fixture", "999999", actual_listing_date="2026-10-15",
                sources={"official_historical_import": {"source": "krx"}}),
        ]
        self.market_file.write_text(json.dumps({"schema_version": 1, "ipos": originals}), encoding="utf-8")
        portfolio_data = json.loads(self.portfolio_file.read_bytes())
        portfolio_data["settings"]["ipo"]["applications"]["melcon-fixture"] = {
            "applied_owners": ["아빠"], "applicants": {"아빠": {"allocation": {
                "quantity": 2, "links": [{"pnl_record_id": "fixture-sale", "matched_quantity": 1}],
            }}},
        }
        self.portfolio_file.write_text(json.dumps(portfolio_data), encoding="utf-8")
        before_portfolio = self.portfolio_file.read_bytes()
        npay, naver = MagicMock(), MagicMock()
        npay.fetch_upcoming_ipos.return_value = []
        naver.fetch_completed_listings.return_value = [
            listing("179880"), listing("0231Y0"), listing("111111"),
            listing("654321"), listing("654321", "2026-10-16", "청약마감"),
            listing("777777"), listing("888888"),
        ]

        def refresh():
            return discover_and_merge_primary_sources(
                username=self.username, target_date_str="2026-12-08", npay_client=npay, naver_client=naver,
            )

        result = refresh()
        naver.fetch_completed_listings.assert_called_once_with(max_pages=4)
        market = read_market_store()
        saved = {row["ipo_id"]: row for row in market["ipos"]}
        self.assertEqual(list(saved), [row["ipo_id"] for row in originals])
        for original in originals:
            row = saved[original["ipo_id"]]
            for key in ("stock_code", "subscription_start", "subscription_end", "expected_listing_date"):
                self.assertEqual(row[key], original[key])
        for key in ("melcon-fixture", "spac-fixture"):
            self.assertEqual(saved[key]["actual_listing_date"], "2026-10-15")
            self.assertEqual(completed_listing_date(saved[key]), "2026-10-15")
            self.assertEqual(derive_market_state(saved[key], date(2026, 12, 8)), "LISTED")
        for key in ("missing-fixture", "conflict-fixture", "future-fixture", "open-fixture"):
            self.assertNotIn("actual_listing_date", saved[key])
        self.assertEqual(saved["prior-fixture"], originals[-1])
        review, = market["schedule_reviews"]
        self.assertEqual(review["candidate_ipo_ids"], ["conflict-fixture"])
        self.assertEqual(review["status"], "review_required")
        self.assertEqual(len(review["observed_schedule"]["actual_listing_candidates"]), 2)
        self.assertEqual(result["status"], "partial")

        def without_attempt_metadata(snapshot):
            rows = copy.deepcopy(snapshot["ipos"])
            for row in rows:
                row.get("sources", {}).pop("schedule_refresh_attempts", None)
            return rows

        refresh()
        repeated = read_market_store()
        self.assertEqual(without_attempt_metadata(repeated), without_attempt_metadata(market))
        self.assertEqual(repeated["schedule_reviews"], market["schedule_reviews"])
        naver.fetch_completed_listings.return_value = [listing("111111")]
        unresolved = refresh()
        self.assertEqual(unresolved["status"], "partial")
        self.assertEqual(unresolved["statuses"]["naver_completed"],
                         "partial (updated=0, review_required=0, unconfirmed=2)")
        self.assertEqual(without_attempt_metadata(read_market_store()), without_attempt_metadata(market))
        naver.fetch_completed_listings.side_effect = NaverIpoClientError("synthetic failure")
        failed = refresh()
        self.assertEqual(failed["status"], "partial")
        self.assertTrue(failed["statuses"]["naver_completed"].startswith("source_error"))
        self.assertEqual(without_attempt_metadata(read_market_store()), without_attempt_metadata(market))
        self.assertEqual(self.portfolio_file.read_bytes(), before_portfolio)

    def test_primary_refresh_rejects_preexisting_duplicate_ids_before_fetch(self):
        self.market_file.write_text(json.dumps({"schema_version": 1, "ipos": [
            {"ipo_id": "existing", "company_name": "첫째"},
            {"ipo_id": "existing", "company_name": "둘째"},
        ]}), encoding="utf-8")
        before = self.market_file.read_bytes()
        provider = MagicMock()

        with self.assertRaisesRegex(IpoStorageError, "duplicate ipo_id"):
            discover_and_merge_primary_sources(
                username=self.username, target_date_str="2026-12-08", npay_client=provider,
            )

        provider.fetch_upcoming_ipos.assert_not_called()
        self.assertEqual(self.market_file.read_bytes(), before)

    def test_market_only_pipeline_never_notifies_or_mutates_applications(self):
        notifier = MagicMock()
        before = self.portfolio_file.read_bytes()
        result = run_ipo_daily_pipeline(
            notifier=notifier, target_date_str="2026-09-18", market_only=True,
        )
        self.assertTrue(result["market_only"])
        self.assertEqual(result["frozen_applications_count"], 0)
        self.assertEqual(result["notifications_sent"], [])
        notifier.check_and_notify_events.assert_not_called()
        self.assertEqual(self.portfolio_file.read_bytes(), before)

    def test_market_only_failure_preserves_existing_store(self):
        before = self.market_file.read_bytes()
        broken_kind = MagicMock()
        broken_kind.fetch_pubofr_schedule_items.side_effect = RuntimeError("provider down")
        result = run_ipo_daily_pipeline(kind_client=broken_kind, target_date_str="2026-09-18", market_only=True)
        self.assertEqual(result["status"], "preserved")
        self.assertIn("source_error", result["sources"]["kind"])
        self.assertEqual(self.market_file.read_bytes(), before)

    def test_market_only_malformed_primary_response_preserves_existing_store(self):
        before = self.market_file.read_bytes()
        malformed_kind = MagicMock()
        malformed_kind.fetch_pubofr_schedule_items.return_value = None
        result = run_ipo_daily_pipeline(kind_client=malformed_kind, target_date_str="2026-09-18", market_only=True)
        self.assertEqual(result["status"], "preserved")
        self.assertIn("source_error", result["sources"]["kind"])
        self.assertEqual(self.market_file.read_bytes(), before)


    def test_empty_store_bootstraps_spac_from_primary_schedule(self):
        self.market_file.unlink()
        kind = MagicMock()
        kind.fetch_pubofr_schedule_items.return_value = [{
                "company_name": "신규스팩", "stock_code": "0123A0", "listing_track": "spac",
                "subscription_start": "2026-09-20", "subscription_end": "2026-09-21",
                "final_offer_price": 2000.0, "lead_managers": ["테스트증권"],
            }]
        krx = MagicMock(); krx.fetch_listed_master.return_value = []
        naver = MagicMock(); naver.fetch_completed_listings.return_value = []
        result = run_ipo_daily_pipeline(
            kind_client=kind, krx_client=krx, naver_client=naver,
            target_date_str="2026-09-18", market_only=True,
        )
        saved = read_market_store()
        self.assertEqual(result["status"], "ok")
        self.assertEqual(saved["ipos"][0]["listing_track"], "spac")
        self.assertEqual(saved["ipos"][0]["company_name"], "신규스팩")

    def test_empty_store_primary_failure_is_not_reported_as_success(self):
        self.market_file.unlink()
        broken_kind = MagicMock()
        broken_kind.fetch_pubofr_schedule_items.side_effect = RuntimeError("KIND down")
        result = run_ipo_daily_pipeline(
            kind_client=broken_kind,
            target_date_str="2026-09-18", market_only=True,
        )
        self.assertEqual(result["status"], "preserved")
        self.assertTrue(self.market_file.exists())
        self.assertEqual(read_market_store()["ipos"], [])

    def test_secondary_confirmation_failures_preserve_store_when_schedule_sources_fail(self):
        before = self.market_file.read_bytes()
        for client_name, method_name in (("krx_client", "fetch_listed_master"), ("naver_client", "fetch_completed_listings")):
            with self.subTest(client=client_name):
                client = MagicMock()
                getattr(client, method_name).side_effect = RuntimeError("secondary source down")
                kwargs = {client_name: client}
                run_ipo_daily_pipeline(target_date_str="2026-09-18", market_only=True, **kwargs)
                self.assertEqual(self.market_file.read_bytes(), before)

    def test_refresh_wrapper_uses_npay_only_discovery(self):
        target = "2026-12-08"
        discovery_result = {
            "status": "partial", "statuses": {"npay": "sync_partial"},
            "total_ipos": 3, "relevant": 2, "review_required": 1, "failed": 1,
            "npay_observed_at": "2026-12-08T02:54:03+09:00",
        }
        with patch.object(refresh_adapter, "discover_and_merge_primary_sources",
                          return_value=discovery_result) as discovery:
            result = refresh_adapter.refresh_ipo_market(username=self.username, target_date_str=target)

        discovery.assert_called_once_with(username=self.username, target_date_str=target)
        self.assertEqual(result["mode"], "npay_only")
        self.assertEqual(result["target_date"], target)
        self.assertEqual(result["status"], "partial")
        self.assertEqual(result["sources"], discovery_result["statuses"])
        self.assertEqual(result["total_ipos"], 3)
        self.assertEqual(result["npay"], {
            "status": "sync_partial", "relevant": 2, "review_required": 1, "failed": 1,
            "observed_at": discovery_result["npay_observed_at"],
        })

    def test_refresh_api_requires_authentication(self):
        response = TestClient(main.app).post("/api/ipo/market/refresh")
        self.assertEqual(response.status_code, 401)

    def test_refresh_api_failure_is_not_cacheable(self):
        token = main._serializer.dumps({"user": self.username, "role": "user"})
        with patch("app.services.ipo.refresh_adapter.refresh_ipo_market", side_effect=RuntimeError("source down")), \
             patch("app.services.user_manager.get_user_by_name", return_value={"username": self.username, "role": "user"}):
            response = TestClient(main.app).post("/api/ipo/market/refresh", headers={"Cookie": f"{main.COOKIE_NAME}={token}"})
        self.assertEqual(response.status_code, 502)
        self.assertEqual(response.headers.get("cache-control"), "no-store")
        self.assertEqual(response.json()["detail"]["code"], "IPO_MARKET_REFRESH_FAILED")
        self.assertEqual(response.json()["detail"]["message"], "공모주 일정 동기화에 실패했습니다. 기존 데이터를 유지합니다.")

    def test_refresh_api_lock_conflict_is_409_and_not_cacheable(self):
        token = main._serializer.dumps({"user": self.username, "role": "user"})
        with patch("app.services.ipo.refresh_adapter.refresh_ipo_market", side_effect=IpoRefreshAlreadyRunning()), \
             patch("app.services.user_manager.get_user_by_name", return_value={"username": self.username, "role": "user"}):
            response = TestClient(main.app).post("/api/ipo/market/refresh", headers={"Cookie": f"{main.COOKIE_NAME}={token}"})
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.headers.get("cache-control"), "no-store")
        self.assertEqual(response.json()["detail"]["code"], "IPO_REFRESH_ALREADY_RUNNING")

    def test_refresh_api_preserved_primary_failure_returns_502_without_changing_store(self):
        token = main._serializer.dumps({"user": self.username, "role": "user"})
        before = self.market_file.read_bytes()
        with patch("app.services.ipo.refresh_adapter.refresh_ipo_market", return_value={"status": "preserved", "market_only": True}), \
             patch("app.services.user_manager.get_user_by_name", return_value={"username": self.username, "role": "user"}):
            response = TestClient(main.app).post("/api/ipo/market/refresh", headers={"Cookie": f"{main.COOKIE_NAME}={token}"})
        self.assertEqual(response.status_code, 502)
        self.assertEqual(response.headers.get("cache-control"), "no-store")
        self.assertEqual(response.json()["detail"]["code"], "IPO_MARKET_REFRESH_FAILED")
        self.assertEqual(self.market_file.read_bytes(), before)

    def test_refresh_api_calls_sync_and_returns_spac_without_application_change(self):
        market = {"schema_version": 1, "updated_at": "new", "ipos": [{"ipo_id": "spac", "company_name": "테스트스팩", "listing_track": "spac"}]}
        token = main._serializer.dumps({"user": self.username, "role": "user"})
        before = self.portfolio_file.read_bytes()
        with patch("app.services.ipo.refresh_adapter.refresh_ipo_market", return_value={"status": "ok", "market_only": True, "sources": {"krx": "source_error"}}) as refresh, \
             patch("app.services.ipo.store.read_market_store", return_value=copy.deepcopy(market)), \
             patch("app.services.user_manager.get_user_by_name", return_value={"username": self.username, "role": "user"}):
            response = TestClient(main.app).post("/api/ipo/market/refresh", headers={"Cookie": f"{main.COOKIE_NAME}={token}"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["market"]["ipos"][0]["listing_track"], "spac")
        refresh.assert_called_once_with(username=self.username)
        self.assertEqual(self.portfolio_file.read_bytes(), before)

    def test_primary_success_with_secondary_failures_updates_market(self):
        schedule = [{
                "company_name": "신규일정", "stock_code": "0123B0", "listing_track": "general",
                "subscription_start": "2026-09-20", "subscription_end": "2026-09-21",
                "final_offer_price": 2000.0, "lead_managers": ["테스트증권"],
            }]

        for client_name, method_name in (("krx_client", "fetch_listed_master"), ("naver_client", "fetch_completed_listings")):
            with self.subTest(client=client_name):
                kind = MagicMock()
                kind.fetch_pubofr_schedule_items.return_value = schedule
                client = MagicMock()
                getattr(client, method_name).side_effect = RuntimeError("secondary source down")
                kwargs = {client_name: client}
                result = run_ipo_daily_pipeline(
                    kind_client=kind, target_date_str="2026-09-18", market_only=True, **kwargs,
                )
                self.assertEqual(result["status"], "ok")
                self.assertEqual(
                    result["sources"][client_name.removesuffix("_client")],
                    "not_requested (historical_sync_only)",
                )
                getattr(client, method_name).assert_not_called()
                self.assertTrue(any(ipo.get("company_name") == "신규일정" for ipo in read_market_store()["ipos"]))


    def test_progress_identity_mismatch_does_not_enrich_and_registry_retains_missing_records(self):
        self.market_file.write_text(json.dumps({"schema_version": 1, "ipos": [
            {"ipo_id": code, "company_name": code, "stock_code": code, "expected_listing_date": "2026-09-29"}
            for code in ("111111", "222222", "333333")
        ]}), encoding="utf-8")
        kind = MagicMock()
        fresh = [
            {"company_name": code, "stock_code": code, "expected_listing_date": "2026-10-01"}
            for code in ("111111", "333333", "444444")
        ]
        kind.fetch_pubofr_schedule_items.return_value = fresh
        naver = MagicMock()
        naver.fetch_ipo_progress_items.return_value = [{"stock_code": "999999", "expected_listing_date": "2026-10-15"}]
        naver.fetch_completed_listings.return_value = []
        for _ in range(2):
            run_ipo_daily_pipeline(kind_client=kind, naver_client=naver, target_date_str="2026-09-18", market_only=True)
        saved = read_market_store()["ipos"]
        self.assertEqual({item.get("stock_code") for item in saved if item.get("stock_code")}, {"111111", "222222", "333333", "444444"})
        self.assertEqual(len([item for item in saved if item.get("stock_code") == "444444"]), 1)
        self.assertEqual(next(item for item in saved if item.get("stock_code") == "222222")["expected_listing_date"], "2026-09-29")

    def test_market_get_remains_read_only(self):
        token = main._serializer.dumps({"user": self.username, "role": "user"})
        before = self.market_file.read_bytes()
        with patch("app.services.user_manager.get_user_by_name", return_value={"username": self.username, "role": "user"}):
            response = TestClient(main.app).get("/api/ipo/market", headers={"Cookie": f"{main.COOKIE_NAME}={token}"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.market_file.read_bytes(), before)

    def test_frontend_refresh_uses_post_and_keeps_existing_rows_on_failure(self):
        static = Path(__file__).resolve().parents[1] / "app" / "static"
        entrypoint = (static / "wealth-ipo.js").read_text(encoding="utf-8")
        self.assertIn("window.WealthIpoMarketController.create(", entrypoint)
        self.assertIn("getElementById('ipoRefreshBtn')?.addEventListener('click', refreshIpoSchedule)", entrypoint)
        source = (static / "wealth-ipo-market-controller.js").read_text(encoding="utf-8")
        self.assertIn("window.fetchJson('/api/ipo/market/refresh', { method: 'POST' })", source)
        self.assertRegex(
            source,
            r"""if \(data\?\.refresh\?\.status === 'preserved' \|\| !Array\.isArray\(data\?\.market\?\.ipos\)\) \{\s*"""
            r"""throw new Error\([^)]*\);\s*\}\s*setMarketIpos\(data\.market\.ipos\)""",
        )
        self.assertIn("공모주 일정 동기화에 실패했습니다. 기존 데이터를 유지합니다.", source)
        self.assertIn("setButtonPending(button, false,", source)
        self.assertIn("refreshInFlight = false;", source)


if __name__ == "__main__":
    unittest.main()
