from __future__ import annotations

import unittest
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import parse_qs, urlsplit


ROOT = Path(__file__).resolve().parents[1]
INDEX = ROOT / "app" / "static" / "index.html"
MONEY_JS = ROOT / "app" / "static" / "wealth-money-input.js"


class MoneyInputUxStaticTests(unittest.TestCase):
    def test_index_loads_money_input_module_after_core_wealth_js(self):
        html = INDEX.read_text(encoding="utf-8")

        class AssetParser(HTMLParser):
            def __init__(self):
                super().__init__()
                self.versions = []
                self.revisions = []
                self.scripts = []

            def handle_starttag(self, tag, attrs):
                attributes = dict(attrs)
                if tag == 'meta' and attributes.get('name') == 'application-version':
                    self.versions.append(attributes.get('content'))
                if tag == 'meta' and attributes.get('name') == 'application-assets-revision':
                    self.revisions.append(attributes.get('content'))
                if tag == 'script' and attributes.get('src'):
                    self.scripts.append(attributes['src'])

        assets = AssetParser()
        assets.feed(html)
        self.assertEqual(len(assets.versions), 1)
        version = assets.versions[0]
        self.assertIsInstance(version, str)
        self.assertRegex(version, r'^\d+\.\d+\.\d+$')
        # Core and the changed import loader have independent cache revisions.
        # Parse actual tags so comments cannot satisfy order.
        self.assertEqual(len(assets.revisions), 1)
        revision = assets.revisions[0]
        # App release metadata and per-file revisions remain separate.
        self.assertIsInstance(revision, str)
        self.assertRegex(revision, r'^[0-9]+(?:\.[0-9]+)+(?:[-A-Za-z0-9._]*)$')
        loaded = {}
        for name in ('wealth-layout.js', 'wealth.js', 'wealth-money-input.js'):
            path = '/static/' + name
            matches = [src for src in assets.scripts if urlsplit(src).path == path]
            self.assertEqual(len(matches), 1, name)
            script = matches[0]
            revisions = parse_qs(urlsplit(script).query, keep_blank_values=True).get('v', [])
            self.assertEqual(len(revisions), 1, script)
            self.assertTrue(revisions[0].strip(), script)
            self.assertTrue((ROOT / 'app/static' / name).is_file())
            loaded[name] = script
        self.assertLess(
            assets.scripts.index(loaded['wealth.js']),
            assets.scripts.index(loaded['wealth-money-input.js']),
        )
        for script in loaded.values():
            self.assertEqual(sum(src.split('?', 1)[0] == script.split('?', 1)[0] for src in assets.scripts), 1)
            self.assertTrue((ROOT / 'app/static' / script.split('?', 1)[0].rsplit('/', 1)[1]).is_file())

    def test_money_module_preserves_native_number_inputs(self):
        js = MONEY_JS.read_text(encoding="utf-8")
        self.assertIn('input[type="number"]', js)
        self.assertNotIn("input.type = 'text'", js)
        self.assertNotIn('input.type = "text"', js)
        self.assertIn("const editors = new WeakMap()", js)
        self.assertIn("visible.type = 'text'", js)
        self.assertIn("input.dispatchEvent(new Event(event.type", js)

    def test_money_module_handles_existing_and_dynamic_krw_fields(self):
        js = MONEY_JS.read_text(encoding="utf-8")
        self.assertIn("data-korean-currency", js)
        self.assertIn("MutationObserver", js)
        for field_id in (
            "divFormAmount",
            "pnlFormAmount",
            "fiWhatIfExtraDividend",
            "fiWhatIfExtraInterest",
            "fiWhatIfCorporateBase",
            "fiWhatIfCorporateExpense",
            "fiWhatIfOwnerDistribution",
        ):
            self.assertIn(field_id, js)

    def test_money_module_excludes_non_currency_numeric_fields(self):
        js = MONEY_JS.read_text(encoding="utf-8")
        for token in (
            "fx[_-]?rate",
            "interest[_-]?rate",
            "ownership",
            "quantity",
            "year",
            "month",
            "duration",
            "day",
        ):
            self.assertIn(token, js)

    def test_korean_unit_formatting(self):
        import subprocess
        script = "const m=require('./app/static/wealth-money-input.js'); for(const [n,s] of [[10229907,'1,022만 9,907원'],[111111111,'1억 1,111만 1,111원'],[1322597078,'13억 2,259만 7,078원'],[7387080,'738만 7,080원'],[9164,'9,164원'],[-10000,'−1만원']]) if(m.formatKoreanAmount(n)!==s) throw Error(String(n));"
        subprocess.run(['node', '-e', script], cwd=ROOT, check=True)

    def test_money_module_exposes_comma_and_korean_formatters(self):
        js = MONEY_JS.read_text(encoding="utf-8")
        self.assertIn("function formatKrwDigits", js)
        self.assertIn("function formatKoreanAmount", js)
        self.assertIn("wealth-money-editor", js)
        self.assertIn("krw-money-preview-friendly", js)


if __name__ == "__main__":
    unittest.main()
