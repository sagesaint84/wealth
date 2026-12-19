"""Recovery image contract against disposable, synthetic journal and settings."""
import asyncio
import copy
import json
import os
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch
from uuid import uuid4

os.environ["WEALTH_ENV"] = "test"
os.environ["WEALTH_DISABLE_ENV_FILE"] = "1"

from app.services import financial_json, settings, trade_journal_store as store
from app.routers import trade_journal


class RecoveryCompatibility(unittest.TestCase):
    @patch.dict(os.environ, {"WEALTH_JOURNAL_RECOVERY_READ_ONLY": "1"})
    def test_extended_journal_read_and_write_rejection(self):
        uid = str(uuid4())
        stamp = "2026-12-18T00:00:00+00:00"
        identity = dict(user_id=uid, owner="family", account_id="acct", market="kr",
                        currency="KRW", code="005930", side="buy",
                        order_day="2026-12-16", order_time="09:00:00", account_binding="a"*64)
        plan = dict(id=uuid4().hex, user_id=uid, owner="family", account_id="acct",
                    market="kr", currency="KRW", code="005930", name="Synthetic", sector="",
                    memo="plan", method="general", method_source="manual", revision=1,
                    created_at=stamp, updated_at=stamp, target_price="120", stop_loss_price="90",
                    reason="synthetic", status="보유")
        trade = dict(identity, id=uuid4().hex, source="b"*64, sequence_key="c"*64,
                     receipt_key="d"*64, revision=2, created_at=stamp, updated_at=stamp,
                     name="Synthetic", sector="", memo="retain", method="recurring",
                     method_source="manual", quantity="2", average_price="100", amount="200",
                     commission="0", tax="0", filled_at="2026-12-16 09:00:00",
                     settlement_day="2026-12-18", status_label="전량 체결", plan_id=plan["id"])
        excluded = dict(identity, id=uuid4().hex, source="e"*64, sequence_key="f"*64,
                        receipt_key="1"*64, excluded_at=stamp)
        state = dict(user_id=uid, scope="2"*64, provider_scope="3"*64, start="2026-12-10",
                     through="2026-12-17", verified_at=stamp, open_from="2026-12-16")
        doc = dict(schema_version=1, revision=10, updated_at=stamp, plans=[plan], trades=[trade],
                   excluded_orders=[excluded], sync_progress={"kr": state},
                   sync_scope_history={"kr": [dict(state, scope="4"*64)]},
                   sync_replay={"kr": {"5"*64: "2026-12-12"}})
        with tempfile.TemporaryDirectory(prefix="wealth-recovery-") as root:
            root = Path(root)
            user = root / "synthetic"
            user.mkdir()
            path = user / "trade_journal.json"
            path.write_text(json.dumps(doc, ensure_ascii=False), encoding="utf-8")
            original = path.read_bytes()
            with patch.object(store.user_manager, "USERS_DIR", root):
                self.assertEqual(store.read("synthetic", uid), doc)
                self.assertEqual(financial_json.read_financial_json(path), doc)
                with self.assertRaises(store.JournalError):
                    store.read("synthetic", str(uuid4()))
                with self.assertRaises(financial_json.FinancialStorageError):
                    financial_json.write_financial_json(path, copy.deepcopy(doc))
                with self.assertRaises(store.JournalError) as error:
                    store.mutate_for_user(None, "synthetic", uid, 10, None, None)
                self.assertEqual(error.exception.code, "JOURNAL_RECOVERY_READ_ONLY")
                from app.services.automation import journal
                self.assertEqual(list(journal.jobs({}, {}, None, immediate=True)), [])
                runtime = SimpleNamespace(get_current_username=lambda request: "synthetic")
                endpoint = next(r.endpoint for r in trade_journal.create_journal_router(runtime).routes
                                if r.path == "/api/trade-journal/records/{key}" and "PATCH" in r.methods)
                request = SimpleNamespace(method="PATCH")
                with patch.object(trade_journal, "journal_origin", return_value=True):
                    result = asyncio.run(endpoint(request, trade["id"]))
                self.assertEqual(result.status_code, 409)
                self.assertEqual(json.loads(result.body)["code"], "JOURNAL_RECOVERY_READ_ONLY")
                self.assertEqual(path.read_bytes(), original)
            # Settings added by the candidate remain readable and survive a normal settings edit.
            config = settings.default_settings()
            config["automation"]["trade_journal"] = {
                "enabled": True, "us": "10:00", "subject": settings.journal_identity(uid)}
            config_path = user / "settings.json"
            config_path.write_text(json.dumps(config), encoding="utf-8")
            self.assertTrue(settings.load_stored_settings("synthetic", path=config_path)["automation"]["trade_journal"]["enabled"])
            with patch.object(settings, "get_effective_settings", return_value={}):
                settings.patch_settings("synthetic", {"discord": {"enabled": False}}, path=config_path)
            self.assertEqual(settings.load_stored_settings("synthetic", path=config_path)["automation"]["trade_journal"],
                             config["automation"]["trade_journal"])
            self.assertEqual(path.read_bytes(), original)

    @patch.dict(os.environ, {"WEALTH_JOURNAL_RECOVERY_READ_ONLY": "0"})
    def test_recovery_mode_is_opt_in(self):
        self.assertFalse(financial_json.journal_recovery_read_only())
