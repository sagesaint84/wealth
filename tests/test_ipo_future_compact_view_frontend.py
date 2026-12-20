"""Core compact presentation has no async decorator dependency."""

from tests.css_source import read_css
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]


def test_core_compact_renderer_and_static_styles():
    entrypoint = (ROOT / 'app/static/wealth-ipo.js').read_text(encoding='utf-8')
    controller = (ROOT / 'app/static/wealth-ipo-schedule-controller.js').read_text(encoding='utf-8')
    card_view = (ROOT / 'app/static/wealth-ipo-schedule-card-view.js').read_text(encoding='utf-8')
    loader = (ROOT / 'app/static/wealth-family-financial-income-allocation.js').read_text(encoding='utf-8')
    css = read_css((ROOT / 'app/static/wealth-layout.css'))
    assert not (ROOT / 'app/static/wealth-ipo-compact-view.js').exists()
    assert 'wealthIpoCompactViewScript' not in loader
    assert 'wealth-ipo-compact-view.js' not in loader
    for source in (entrypoint, controller, card_view):
        assert 'MutationObserver' not in source
        assert 'wealthIpoCompactViewStyles' not in source
    assert '<article class="ipo-card ipo-compact-card' in card_view
    assert 'const expandedIpoIds = new Set()' in controller
    assert 'expandedIpoIds.has(ipo.ipo_id)' in controller
    assert 'aria-expanded="${expanded}"' in card_view
    assert '<div class="ipo-card-body"${detailHidden}>' in card_view
    assert '<div class="ipo-card-footer"${detailHidden}>' in card_view
    assert 'grid-template-columns: minmax(0, 1fr)' in css
    assert 'repeat(auto-fill, minmax(360px, 1fr))' not in css


def test_existing_future_navigation_and_metadata_use_core_snapshot():
    entrypoint = (ROOT / 'app/static/wealth-ipo.js').read_text(encoding='utf-8')
    controller = (ROOT / 'app/static/wealth-ipo-schedule-controller.js').read_text(encoding='utf-8')
    card_view = (ROOT / 'app/static/wealth-ipo-schedule-card-view.js').read_text(encoding='utf-8')
    assert 'shiftIpoMonth(ipoHistoryYear, ipoHistoryMonth, 1)' in controller
    assert 'ipoMonthExplicitlySelected = true' in controller
    assert 'scoreDiagnosticText(scoreObj)' in card_view
    assert 'renderMetalogosReference(ipo, escapeHtml)' in card_view
    assert "market || '시장 미확인'" in card_view
    assert "market || 'KOSDAQ'" not in card_view
    for source in (entrypoint, controller, card_view):
        assert 'loadIpoMetadata' not in source
        assert 'invalidateIpoMetadata' not in source
    assert 'window.WealthIpoScheduleCardView.renderCard(ipo, {' in controller
    assert 'function scoreDiagnosticText(score)' in card_view
    assert 'function renderMetalogosReference(ipo, escapeHtml)' in card_view
    html = (ROOT / 'app/static/index.html').read_text(encoding='utf-8')
    assert (
        html.index('/static/wealth-ipo-schedule-card-view.js?')
        < html.index('/static/wealth-ipo-schedule-controller.js?')
        < html.index('/static/wealth-ipo.js?')
    )
    for key, label in [('institutional_competition_ratio', '기관경쟁률'),
                       ('lockup_commitment_ratio', '의무보유확약률'),
                       ('tradable_share_ratio', '유통가능주식비율'),
                       ('pricing_discipline', '공모가 결정정보')]:
        assert f"{key}: '{label}'" in card_view
