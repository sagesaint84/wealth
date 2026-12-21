"""Static shell contract; interactive checks use the isolated ui_preview server."""

from tests.static_asset_source import read_static_bundle

from tests.css_source import read_css
import unittest
import tempfile
import subprocess
import json
import re
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path

STATIC = Path(__file__).resolve().parents[1] / 'app' / 'static'


class Elements(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.ids = []
        self.scripts = []
        self.elements = []
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.elements.append((tag, attrs))
        if 'id' in attrs:
            self.ids.append(attrs['id'])
        if tag == 'script' and 'src' in attrs:
            self.scripts.append(attrs['src'].split('?')[0])


class SectionHeaderElements(HTMLParser):
    """Inspect real header nodes and their original controls without rendering."""
    VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'}

    def __init__(self, source):
        super().__init__()
        self.nodes = []
        self.stack = []
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        node = {'tag': tag, 'attrs': dict(attrs), 'parent': self.stack[-1] if self.stack else None, 'children': [], 'text': ''}
        if self.stack:
            self.stack[-1]['children'].append(node)
        self.nodes.append(node)
        if tag not in self.VOID:
            self.stack.append(node)

    def handle_endtag(self, tag):
        for index in range(len(self.stack) - 1, -1, -1):
            if self.stack[index]['tag'] == tag:
                del self.stack[index:]
                break

    def handle_data(self, data):
        if self.stack:
            self.stack[-1]['text'] += data



class LayoutContractTests(unittest.TestCase):
    def test_account_list_uses_page_scroll_and_mobile_bank_cards(self):
        source = read_css((STATIC / 'wealth-layout.css'))
        self.assertIn('#accountList.account-list { max-height: none; overflow-y: visible; }', source)
        self.assertIn('.banks-table { display: block; min-width: 0;', source)

    def test_destructive_action_disclosure_preserves_existing_buttons(self):
        source = (STATIC / 'wealth-layout.js').read_text(encoding="utf-8")
        self.assertIn('more.append(summary, button)', source)
        self.assertIn("button.closest('.wealth-row-more')", source)
        self.assertIn('childList: true, subtree: true', source)

    def test_existing_panel_and_action_ids_remain_unique(self):
        elements = Elements((STATIC / 'index.html').read_text(encoding="utf-8"))
        self.assertFalse([key for key, count in Counter(elements.ids).items() if count > 1])
        for key in ('marketPanel', 'summaryPanel', 'accountsPanel', 'holdingsPanel',
                    'recordsPanel', 'assetHeatmapPanel', 'realizedPnlPanel', 'dividendPanel',
                    'ledgerSectionPanel', 'topbarFamilyTabs', 'refreshButton', 'exportButton',
                    'importBackupBtn', 'clearButton', 'loanAccountForm'):
            with self.subTest(id=key):
                self.assertIn(key, elements.ids)

    def test_layout_listener_is_installed_before_financial_renderer(self):
        elements = Elements((STATIC / 'index.html').read_text(encoding="utf-8"))
        for dependency in ('wealth-layout.js', 'wealth-dashboard-owner-model.js', 'wealth-investment-summary-view.js'):
            self.assertLess(elements.scripts.index(f'/static/{dependency}'),
                            elements.scripts.index('/static/wealth.js'))

    def test_presentation_layer_has_no_api_or_persistence(self):
        source = (STATIC / 'wealth-layout.js').read_text(encoding="utf-8")
        for forbidden in ('fetch(', 'localStorage.setItem', '/api/', 'applied_delta', 'eval('):
            self.assertNotIn(forbidden, source)
        self.assertIn("addEventListener('wealth:summary'", source)

    def test_home_asset_donut_has_keyed_hover_contract(self):
        source = (STATIC / 'wealth-layout.js').read_text(encoding="utf-8")
        shared = (STATIC / 'wealth-donut-chart.js').read_text(encoding="utf-8")
        self.assertIn("key:'asset:' + label", source)
        self.assertIn('window.WealthDonutChart.renderPortfolio(root,', source)
        self.assertIn('row.onpointerenter = row.onfocus = () => activate(row.dataset.donutKey)', shared)
        self.assertIn('row.onpointerleave = row.onblur = () => activate(null)', shared)
        self.assertIn('donut.onpointermove = event => activate(keyAt(event))', shared)
        self.assertIn('donut.onpointerleave = () => activate(null)', shared)
        self.assertIn('conicGradient(items, { activeKey: key', shared)
        scripts = Elements((STATIC / 'index.html').read_text(encoding="utf-8")).scripts
        self.assertEqual(scripts.count('/static/wealth-donut-chart.js'), 1)
        self.assertLess(scripts.index('/static/wealth-donut-chart.js'), scripts.index('/static/wealth-layout.js'))

    def test_stock_sector_donut_preserves_filter_and_keyed_interaction(self):
        source = (STATIC / 'wealth-sector-view.js').read_text(encoding="utf-8")
        shared = (STATIC / 'wealth-donut-chart.js').read_text(encoding="utf-8")
        self.assertIn("key:'classification:' + String(item.name || '')", source)
        self.assertIn('window.WealthDonutChart.renderPortfolio(root,', source)
        self.assertIn('onSelect:item => filterHoldingsByClassification(item.name)', source)
        self.assertIn('root.classList.toggle(\'has-donut-hover\', Boolean(key))', shared)
        self.assertIn("row.dataset.donutKey === key", shared)
        self.assertIn("event.key === 'Enter' || event.key === ' '", shared)
        self.assertIn('event.preventDefault(); select(row.dataset.donutKey)', shared)
        scripts = Elements((STATIC / 'index.html').read_text(encoding="utf-8")).scripts
        self.assertLess(scripts.index('/static/wealth-donut-chart.js'), scripts.index('/static/wealth-sector-view.js'))
        self.assertLess(scripts.index('/static/wealth-sector-view.js'), scripts.index('/static/wealth.js'))

    def test_strategy_and_history_interaction_contracts_are_scoped(self):
        source = (STATIC / 'wealth-planning.js').read_text(encoding="utf-8")
        source += (STATIC / 'wealth-planning-history.js').read_text(encoding="utf-8")
        source += (STATIC / 'wealth-planning-buckets.js').read_text(encoding="utf-8")
        css = read_css((STATIC / 'wealth-layout.css'))
        self.assertIn('data-bucket-chart="target"', source)
        self.assertIn('data-bucket-chart="current"', source)
        self.assertIn('data-bucket-key="${esc(item.id)}"', source)
        self.assertIn('data-history-date="${esc(r.date)}"', source)
        self.assertIn('data-history-date="${esc(records[i].date)}"', source)
        self.assertIn('<div class="wealth-history-record-head"><time datetime="${esc(r.date)}">${esc(r.date)}</time><strong>${won(r.net_worth)}</strong></div>', source)
        self.assertIn('<p class="wealth-history-record-change"><span>직전 기록 대비</span><strong class="wealth-history-delta ${changeClass}">${changeText}</strong></p>', source)
        self.assertNotIn('wealth-history-value-cluster', source)
        self.assertIn("node.addEventListener('focusin'", source)
        self.assertNotIn('scrollIntoView(', source)
        self.assertIn('data-history-edit="${esc(r.date)}"', source)
        self.assertIn('data-history-delete="${esc(r.date)}"', source)
        self.assertIn('.wealth-history-delta.is-positive { color:#ef4444;', css)
        self.assertIn('.wealth-history-delta.is-negative { color:#3b82f6;', css)


    def test_m1_page_action_buttons_keep_shared_native_button_contract(self):
        elements = Elements((STATIC / 'index.html').read_text(encoding="utf-8"))
        migrated = [(tag, attrs) for tag, attrs in elements.elements
                    if 'wealth-ui-button' in attrs.get('class', '').split()]
        by_id = {attrs['id']: (tag, attrs) for tag, attrs in migrated if attrs.get('id') in {'refreshButton', 'syncAccountsButton'}}
        self.assertEqual(set(by_id), {'refreshButton', 'syncAccountsButton'})
        self.assertEqual(len(by_id), 2)
        for tag, attrs in by_id.values():
            with self.subTest(id=attrs['id']):
                self.assertEqual(tag, 'button')
                self.assertEqual(attrs['type'], 'button')
                self.assertEqual(attrs['data-ui'], 'button')
                self.assertEqual(set(attrs['class'].split()), {'button', 'secondary', 'wealth-ui-button'})
                self.assertTrue(attrs['title'])
                self.assertNotIn('onclick', attrs)
                self.assertNotIn('tabindex', attrs)

    def test_m1_button_owner_does_not_require_important_or_change_other_components(self):
        css = read_css((STATIC / 'wealth-layout-shared-controls.css'))
        start = css.index('.wealth-layout .button.wealth-ui-button[data-ui="button"]')
        end = css.index('/* End M1 Button owner. */', start)
        owner = css[start:end]
        self.assertNotIn('!important', owner)
        self.assertNotIn('#refreshButton', owner)
        self.assertNotIn('#syncAccountsButton', owner)
        # Every component selector is opt-in, including variants and state rules.
        rules = re.findall(r'([^{}]+)\{([^{}]*)\}', owner)
        self.assertGreater(len(rules), 8)
        for selector, _ in rules:
            self.assertIn('.wealth-layout .button.wealth-ui-button', selector)
            self.assertIn('[data-ui="button"]', selector)
        for contract in ('--button-height:', '--button-padding-inline:',
                         '--button-radius:', '--button-font-size:',
                         'var(--surface-2)', 'var(--text)', 'var(--border-subtle)',
                         ':focus-visible', ':disabled', ':not(:disabled):hover',
                         '[aria-busy="true"]', 'prefers-reduced-motion'):
            self.assertIn(contract, owner)
        overrides = read_css((STATIC / 'wealth-overrides.css'))
        self.assertIn('.button.compact,', overrides)  # Still used outside the pilot.

    def test_m1_buttons_keep_existing_action_requests_and_busy_lifecycle(self):
        source = (STATIC / 'wealth-global-action-controller.js').read_text(encoding="utf-8")
        feedback = (STATIC / 'wealth-operation-feedback.js').read_text(encoding="utf-8")
        main = (STATIC / 'wealth.js').read_text(encoding="utf-8")
        for button in ('refreshButton', 'refreshMarketButton', 'syncAccountsButton'):
            self.assertEqual(source.count(f'$("#{button}")?.addEventListener("click"'), 1)
        self.assertIn('api("/api/sync/all", { method: "POST" })', source)
        self.assertIn('api("/api/refresh-prices", { method: "POST" })', source)
        self.assertIn('dataActions.bindPortfolioRefresh(dataOperations)', main)
        self.assertIn('return operationFeedback.action(button, request, after, owner)', main)
        self.assertIn('button.disabled = enabled;', feedback)
        self.assertIn('button.textContent = enabled ? "처리 중…" : button.dataset.label;', feedback)
        self.assertIn('const resetBusy = () => busy(button, false);', feedback)
        self.assertIn('if (isCurrent()) resetBusy();', feedback)

    def test_m1_changed_layout_asset_has_its_own_revision(self):
        source = (STATIC / 'index.html').read_text(encoding="utf-8")
        self.assertEqual(source.count('/static/wealth-layout.css?v=2.2.2-modules11'), 1)
        self.assertIn('<meta name="application-version" content="2.2.2" />', source)


    def test_m2_section_header_is_shared_by_two_section_level_headings(self):
        tree = SectionHeaderElements((STATIC / 'index.html').read_text(encoding="utf-8"))
        headers = [n for n in tree.nodes if n['attrs'].get('data-ui') == 'section-header'
                   and n['parent'] and n['parent']['attrs'].get('id') in {'realizedPnlPanel', 'dividendPanel'}]
        self.assertEqual(len(headers), 2)
        expected = {'realizedPnlPanel': ('PROFIT & LOSS', '실현손익'), 'dividendPanel': ('DIVIDEND', '배당금')}
        self.assertEqual({n['parent']['attrs'].get('id') for n in headers}, set(expected))
        for node in headers:
            panel = node['parent']['attrs']['id']
            with self.subTest(panel=panel):
                self.assertEqual(node['tag'], 'div')
                self.assertIn('wealth-ui-section-header', node['attrs']['class'].split())
                matches = []
                for candidate in tree.nodes:
                    if candidate['tag'] != 'h2' or candidate['text'].strip() != expected[panel][1]:
                        continue
                    parent = candidate['parent']
                    while parent is not None and parent is not node:
                        parent = parent['parent']
                    if parent is node:
                        matches.append(candidate)
                self.assertEqual(len(matches), 1)
                self.assertTrue(any('wealth-ui-section-header__actions' in c['attrs'].get('class', '') for c in tree.nodes if c['parent'] is node))

    def test_m2_header_controls_keep_native_ids_order_and_accessible_names(self):
        tree = SectionHeaderElements((STATIC / 'index.html').read_text(encoding="utf-8"))
        ids = {n['attrs']['id']: n for n in tree.nodes if 'id' in n['attrs']}
        for prefix, actions in (('pnl', ('addPnlBtn', 'importPnlBtn', 'clearAllPnlBtn')),
                                ('dividend', ('refreshDividendBtn', 'addDividendBtn', 'importDividendBtn', 'clearAllDividendBtn'))):
            with self.subTest(prefix=prefix):
                nav = ids[prefix + 'PrevMonthBtn']['parent']
                self.assertEqual(nav['attrs']['role'], 'group')
                self.assertTrue(nav['attrs']['aria-label'])
                expected_nav = [prefix + 'PrevMonthBtn', prefix + 'CurrentMonthText', prefix + 'MonthPicker', prefix + 'NextMonthBtn', prefix + 'TodayMonthBtn']
                actual_nav = [n['attrs'].get('id') for n in tree.nodes if n['attrs'].get('id') in expected_nav]
                self.assertEqual(actual_nav, expected_nav)
                for suffix in ('PrevMonthBtn', 'CurrentMonthText', 'NextMonthBtn', 'TodayMonthBtn'):
                    button = ids[prefix + suffix]
                    self.assertEqual((button['tag'], button['attrs']['type']), ('button', 'button'))
                    self.assertTrue(button['attrs']['aria-label'])
                self.assertEqual(ids[prefix + 'MonthPicker']['attrs']['type'], 'month')
                self.assertEqual(ids[prefix + 'YearSelect']['tag'], 'select')
                actual_actions = [n['attrs'].get('id') for n in tree.nodes if n['attrs'].get('id') in actions]
                self.assertEqual(actual_actions, list(actions))
                for action_id in actions:
                    self.assertEqual(ids[action_id]['attrs']['type'], 'button')
                    self.assertTrue(ids[action_id]['attrs']['title'])
        source = (STATIC / 'wealth-income-tabs-controller.js').read_text(encoding="utf-8")
        self.assertIn("controls?.querySelector('.dividend-head')", source)
        self.assertIn('controls.append(head);', source)
        self.assertIn('if (head && panel) panel.prepend(head);', source)

    def test_m2_header_style_owner_is_opt_in_and_survives_pending_reparenting(self):
        css = read_css((STATIC / 'wealth-layout-shell.css'))
        start = css.index('.wealth-layout .wealth-ui-section-header[data-ui="section-header"] {')
        end = css.index('@media', start)
        owner = css[start:end]
        self.assertNotIn('!important', owner)
        for forbidden in ('#realizedPnlPanel', '#dividendPanel', '#dividendPendingControls', '.wealth-page-head', '.wealth-ui-button'):
            self.assertNotIn(forbidden, owner)
        selectors = re.findall(r'([^{}]+)\{[^{}]*\}', owner)
        self.assertGreater(len(selectors), 5)
        for selector in selectors:
            self.assertIn('.wealth-layout .wealth-ui-section-header[data-ui="section-header"]', selector)
        for contract in ('--section-header-gap:', '--section-header-title-size:',
                         '__leading', '__heading', '__auxiliary', '__actions',
                         'flex-wrap: wrap', 'min-width: 0', 'max-width: 100%',
                         'font-family: inherit', 'overflow-wrap: anywhere'):
            self.assertIn(contract, owner)
        self.assertIn('@media (max-width: 600px)', css)
        self.assertIn('.wealth-layout :is(a,button,summary):focus-visible', css)

    def test_m2_header_layout_revision_is_independent_of_app_version(self):
        source = (STATIC / 'index.html').read_text(encoding="utf-8")
        self.assertEqual(source.count('/static/wealth-layout.css?v=2.2.2-modules11'), 1)
        self.assertIn('<meta name="application-version" content="2.2.2" />', source)


    def test_m3_metric_card_scope_and_existing_dom_contract(self):
        tree = SectionHeaderElements((STATIC / 'index.html').read_text(encoding="utf-8"))
        cards = [n for n in tree.nodes if n['attrs'].get('data-ui') == 'card']
        metrics = [n for n in tree.nodes if 'div-summary-card' in n['attrs'].get('class', '').split()]
        expected = {
            'realizedPnlPanel': ['pnlTotal', 'pnlTotalWin', 'pnlTotalLoss', 'pnlWinRate'],
            'dividendPanel': ['divTotalAnnual', 'divYield', 'divMonthlyAvg', 'divPayingCount'],
        }
        self.assertEqual(len(cards), 8)
        self.assertEqual(len(metrics), 8)
        self.assertEqual(cards, metrics)
        for panel_id, ids in expected.items():
            panel = next(n for n in tree.nodes if n['attrs'].get('id') == panel_id)
            selected = []
            for card in cards:
                parent = card
                while parent is not None and parent is not panel:
                    parent = parent['parent']
                if parent is panel:
                    selected.append(card)
            self.assertEqual(len(selected), 4)
            self.assertEqual([c['children'][1]['attrs']['id'] for c in selected], ids)
        for card in cards:
            self.assertEqual(card['tag'], 'div')
            self.assertEqual(set(card['attrs']['class'].split()), {'div-summary-card', 'wealth-ui-card'})
            self.assertEqual(card['attrs'].get('data-card-variant'), 'metric')
            self.assertEqual([n['tag'] for n in card['children']], ['span', 'strong', 'small'])
            self.assertIn('div-card-label', card['children'][0]['attrs']['class'])
            self.assertIn('div-card-val', card['children'][1]['attrs']['class'])
            self.assertNotIn('role', card['attrs'])
            self.assertNotIn('tabindex', card['attrs'])

    def test_m3_shared_frame_has_one_opt_in_owner_and_theme_tokens(self):
        css = read_css((STATIC / 'wealth-layout.css'))
        block = css.split('/* M3 Shared Card owner.', 1)[1].split('/* End M3 Shared Card owner. */', 1)[0]
        owner = '.wealth-layout .wealth-ui-card[data-ui="card"][data-card-variant="metric"]'
        self.assertIn(owner + ' {', block)
        self.assertNotIn('!important', block)
        for declaration in ('box-sizing: border-box', 'min-width: 0', 'gap: var(--card-gap)',
                            'padding: var(--card-padding)', 'background: var(--card-metric-surface)',
                            'border: 1px solid var(--card-metric-border)', 'border-radius: var(--card-radius)',
                            'box-shadow: var(--card-metric-shadow)', 'transform: translateY(-2px)'):
            self.assertIn(declaration, block)
        self.assertIn('[data-theme="white"] .wealth-layout', block)
        self.assertIn('[data-theme="oled"] .wealth-layout', block)
        for color in ('#0d1527', '#1e2c4d', '#f8fafc', '#e2e8f0', '#070709', '#1a1a24'):
            self.assertIn(color, block)
        self.assertNotIn('grid-template', block)
        self.assertNotIn('.gain', block)
        self.assertNotIn('.loss', block)
        self.assertNotIn('wealth-ui-button', block)
        self.assertNotIn('wealth-ui-section-header', block)

    def test_m3_summary_frames_have_no_legacy_override(self):
        css = read_css((STATIC / 'wealth-overrides.css'))
        selectors = [line.strip() for line in css.splitlines() if '.div-summary-card' in line]
        self.assertEqual(selectors, ['[data-theme="white"] .div-summary-card small,'])
        # Feature text/semantic colors and the summary grid remain outside Card.
        for selector in ('.div-card-label {', '.div-card-val {', '.div-card-val.gain {',
                         '.pnl-panel .div-card-val.gain {', '.pnl-panel .div-card-val.loss {',
                         '.dividend-summary-cards {'):
            self.assertIn(selector, css)

    def test_m3_pnl_mobile_density_and_renderer_hooks_remain_owned_correctly(self):
        css = read_css((STATIC / 'wealth-layout.css'))
        self.assertIn('.wealth-layout #realizedPnlPanel .wealth-ui-card[data-ui="card"][data-card-variant="metric"]', css)
        self.assertIn('--card-padding: 12px;', css)
        self.assertIn('--card-overflow-wrap: anywhere;', css)
        density = (STATIC / 'wealth-ui-density.css').read_text(encoding="utf-8")
        self.assertIn('#realizedPnlPanel .div-summary-card {', density)
        pnl_view = (STATIC / 'wealth-realized-pnl-view.js').read_text(encoding="utf-8")
        income = read_static_bundle(STATIC / 'wealth-dividend-feature-controller.js')
        main = (STATIC / 'wealth.js').read_text(encoding="utf-8")
        self.assertIn('const totalEl = $("#pnlTotal");', pnl_view)
        self.assertIn('app.$("#divTotalAnnual").textContent = app.money(totalAnnual)', income)
        self.assertNotIn('wealth-ui-card', main + income + pnl_view)

    def test_stock_profit_alignment_preserves_ids_and_scopes_the_frame(self):
        tree = SectionHeaderElements((STATIC / 'index.html').read_text(encoding="utf-8"))
        nodes = {n['attrs']['id']: n for n in tree.nodes if 'id' in n['attrs']}
        amount, rate = nodes['totalProfit'], nodes['profitRate']
        self.assertIs(amount['parent'], rate['parent'])
        self.assertEqual(amount['parent']['attrs']['class'], 'wealth-profit-numbers')
        total = amount['parent']['parent']
        self.assertEqual(total['attrs']['class'], 'val-line wealth-profit-total')
        label = total['children'][0]
        self.assertEqual(label['text'], '총 수익')
        self.assertEqual(label['attrs']['tabindex'], '0')
        self.assertEqual(label['attrs']['title'], '미실현 평가손익입니다. 실현손익은 포함하지 않습니다.')
        self.assertEqual(amount['tag'], 'strong')
        self.assertEqual(rate['attrs']['class'], 'sub-rate')
        css = read_css((STATIC / 'wealth-layout.css'))
        self.assertIn('#expectedProfitRow .wealth-profit-label { flex:0 0 auto; margin:0;', css)
        self.assertIn('#expectedProfitRow .wealth-profit-numbers > strong { max-width:100%; overflow-wrap:anywhere; }', css)
        for selector in ('wealth-profit-total', 'wealth-profit-numbers'):
            for line in css.splitlines():
                if '.' + selector in line:
                    self.assertTrue(line.startswith('#expectedProfitRow '))
        html = (STATIC / 'index.html').read_text(encoding="utf-8")
        self.assertLess(html.index('/static/wealth.css?v='), html.index('/static/wealth-overrides.css?v='))
        theme = read_css((STATIC / 'wealth-overrides.css'))
        self.assertIn('.up,\n.gain,\n.pnl-gain-val {\n  color: #f43f5e !important;', theme)
        self.assertIn('.down,\n.loss,\n.pnl-loss-val {\n  color: #38bdf8 !important;', theme)

    def test_stock_profit_values_fallback_and_reentry_match_original_renderer(self):
        # User-run Node contract only; no app/server/API is started.
        source = (STATIC / 'wealth-investment-summary-view.js').read_text(encoding="utf-8")
        start = source.index('      // 3. 주식 기대수익')
        end = source.index('      // 4. 주식 실현손익', start)
        candidate = source[start:end]
        main_source = (STATIC / 'wealth.js').read_text(encoding="utf-8")
        formatters = main_source[main_source.index('const number ='):main_source.index('\nfunction formatKoreanMoneyFriendly')]
        lookup = 'const $ = (selector) => document.querySelector(selector);'
        self.assertEqual(lookup, 'const $ = (selector) => document.querySelector(selector);')
        baseline = '  // 3. 주식 기대수익 (주식 평가손익) & 일간 수익\n  if ($("#expectedProfitRow")) $("#expectedProfitRow").style.display = "flex";\n  if ($("#profitLabelText")) $("#profitLabelText").textContent = "기대 수익";\n  if ($("#totalProfit")) {\n    $("#totalProfit").textContent = money(s.profit_krw);\n    $("#totalProfit").style.color = (s.profit_krw || 0) >= 0 ? "#f43f5e" : "#38bdf8";\n  }\n  const profitRateEl = $("#profitRate");\n  if (profitRateEl) {\n    profitRateEl.textContent = `(${s.return_rate >= 0 ? "+" : ""}${number(s.return_rate)}%)`;\n    profitRateEl.style.color = (s.profit_krw || 0) >= 0 ? "#f43f5e" : "#38bdf8";\n  }\n\n'
        code = r"""
const vm=require('node:vm'),assert=require('node:assert/strict');
function context(block,missing){
 const nodes={};
 for(const id of ['expectedProfitRow','profitLabelText','totalProfit','profitRate','label']){
  if(id===missing)continue;
  const classes=new Set(id==='label'?['wealth-profit-label']:id==='profitRate'?['sub-rate']:[]);
  nodes[id]={textContent:id==='label'?'총 수익':'—',style:{},classes,
   classList:{toggle(k,on){if(on)classes.add(k);else classes.delete(k);}}};
 }
 const sandbox=vm.createContext({window:{WealthFormat:{createCurrencyFormatter(){return v=>String(v);}}},document:{querySelector(q){
  if(q==='#expectedProfitRow .wealth-profit-label')return nodes.label||null;
  if(/^#[A-Za-z][A-Za-z0-9]*$/.test(q))return nodes[q.slice(1)]||null;
  throw new Error('UNSUPPORTED_FAKE_DOM_SELECTOR: '+q);
 }}});
 // Both renderers use the actual production DOM lookup helper in this same fake DOM.
 vm.runInContext(LOOKUP+'\n'+FORMATTERS+'\n'+ 'globalThis.render=(s)=>{'+block+'};',sandbox);
 return {nodes,render:sandbox.render};
}
function snapshot(c){
 return Object.fromEntries(Object.entries(c.nodes).map(([id,n])=>[id,{text:n.textContent,display:n.style.display||''}]));
}
for(const missing of [null,'label','totalProfit','profitRate']){
 const legacy=context(BASELINE,missing),current=context(CANDIDATE,missing);
 for(const profit_krw of [8000000,-8000000,0,-0,null,undefined,NaN,Infinity,-Infinity,'8000000','-8000000','bad',3,-4,0,null,5]){
  const s=Object.freeze({profit_krw,return_rate:-11.11}),input=JSON.stringify(s);
  legacy.render(s);current.render(s);
  assert.deepEqual(snapshot(current),snapshot(legacy));
  assert.equal(JSON.stringify(s),input);
  const nonnegative=(profit_krw||0)>=0,expected=nonnegative?'#f43f5e':'#38bdf8';
  for(const id of ['totalProfit','profitRate']){
   if(!current.nodes[id])continue;
   assert.equal(current.nodes[id].style.color,legacy.nodes[id].style.color,id);
  }
  for(const id of ['label','totalProfit','profitRate']){
   const n=current.nodes[id];if(!n)continue;
   assert.equal(n.style.color,expected,id);
   assert.equal(n.classes.has('up'),nonnegative,id);
   assert.equal(n.classes.has('down'),!nonnegative,id);
  }
  if(current.nodes.label)assert.ok(current.nodes.label.classes.has('wealth-profit-label'));
  if(current.nodes.profitRate)assert.ok(current.nodes.profitRate.classes.has('sub-rate'));
 }
}
console.log('PASS');
"""
        code = ('const LOOKUP=' + json.dumps(lookup) + ';\n'
                + 'const FORMATTERS=' + json.dumps(formatters) + ';\n'
                + 'const BASELINE=' + json.dumps(baseline) + ';\n'
                + 'const CANDIDATE=' + json.dumps(candidate) + ';\n' + code)
        with tempfile.TemporaryDirectory(prefix='wealth-stock-profit-contract-') as temporary:
            script = Path(temporary) / 'contract.cjs'
            script.write_text(code, encoding='utf-8')
            result = subprocess.run(['node', str(script)], capture_output=True, text=True,
                                    encoding='utf-8', timeout=30)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(result.stdout.strip(), 'PASS')


if __name__ == '__main__':
    unittest.main()
