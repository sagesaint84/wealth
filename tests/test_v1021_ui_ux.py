
from tests.static_asset_source import read_static_bundle

from tests.css_source import read_css
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
LAYOUT = (ROOT / "app/static/wealth-layout.js").read_text(encoding="utf-8")
CSS = read_css((ROOT / "app/static/wealth-layout.css"))
HTML = (ROOT / "app/static/index.html").read_text(encoding="utf-8")


def test_quick_access_removed_and_routes_preserved():
    assert 'wealth-shortcuts' not in LAYOUT
    assert 'wealth-home-secondary' not in LAYOUT
    assert all(f'href="#{key}" data-wealth-view="{key}"' in HTML for key in ('home','invest','assets','income','settings'))
    assert "invest: [" in HTML
    assert "assets: [" in HTML
    assert "income: [" in HTML


def test_unused_summary_and_shortcuts_are_removed_from_all_layers():
    assert 'data-legacy-summary' not in HTML
    for obsolete in ("wealth-home-grid", "wealth-net-card", "wealth-stat-card", "wealth-shortcuts", "wealth-home-secondary"):
        assert obsolete not in HTML + LAYOUT + CSS
    assert '.wealth-home-asset-portfolio' in CSS


def test_home_kpi_secondary_rows_simplified():
    assert '<em>부동산 기대수익</em><small id="wealthAssetPropertyExpected">' in HTML
    assert '<em>주식 기대수익</em><small id="wealthAssetStockExpected">' in HTML
    assert "['일간 수익', 'wealthAssetDayDetail'" not in LAYOUT
    assert "['연간', 'wealthAssetYearDetail'" not in LAYOUT
    assert "['월간', 'wealthAssetMonthDetail'" not in LAYOUT


def test_history_actions_have_short_labels_and_row_actions():
    assert '>기록</button>' in HTML
    assert '>추가</button>' in HTML
    assert 'data-record-edit' in read_static_bundle(ROOT / "app/static/wealth-investment-feature-controller.js")
    assert 'data-record-delete' in read_static_bundle(ROOT / "app/static/wealth-investment-feature-controller.js")


def test_mobile_bottom_navigation_contract():
    assert 'grid-template-columns: repeat(5,1fr)' in CSS
    assert 'env(safe-area-inset-bottom)' in CSS


def test_asset_record_net_worth_invariant():
    from app.services.asset_records import normalize_record
    record = normalize_record({'date': '2026-01-01', 'total_assets_krw': 100, 'total_debt_krw': 20})
    assert record['net_worth_krw'] == 80
    edited = normalize_record({'date': '2026-01-01', 'total_assets_krw': 100, 'total_debt_krw': 30})
    assert edited['net_worth_krw'] == 70


def test_history_add_action_delegates_to_existing_form():
    planning = (ROOT / "app/static/wealth-planning-history.js").read_text(encoding="utf-8")
    assert "data-history-action=\"wealthAddHistory\"" in planning
    assert "historyPanel.addEventListener('click', async e => {" in planning
    assert "actionButton.dataset.historyAction === 'wealthAddHistory') openHistory();" in planning
