from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "app" / "static"

def source(name):
    return (ROOT / name).read_text(encoding="utf-8")

def test_settings_and_portfolio_navigation():
    html = source("index.html")
    assert 'class="wealth-nav-bottom"><a href="#settings"' in html
    assert 'class="wealth-settings-link"' not in html
    assert '자산 상세보기' not in html
    assert 'id="accountCaption"' not in html

def test_home_net_worth_and_gross_weight_are_distinct():
    layout = source("wealth-layout.js")
    chart = source("wealth-donut-chart.js")
    assert 'totalText:won(s.netWorth)' in layout
    assert "totalLabel:'순자산 · 부채 차감'" in layout
    assert "centerLabel:'구성 자산 합계'" in layout
    assert 'item.value / total * 100' in chart
    assert 'items.reduce((sum, item) => sum + item.value, 0)' in chart

def test_shared_legend_places_return_before_amount_and_weight():
    chart = source("wealth-donut-chart.js")
    stock = source("wealth-sector-view.js")
    assert 'line.append(color, name, metric)' in chart
    assert "element('strong', '', item.amountText)" in chart
    assert "element('strong', 'wealth-portfolio-percent'" in chart
    assert 'window.WealthDonutChart.renderPortfolio(root,' in stock
    assert 'onSelect:item => filterHoldingsByClassification(item.name)' in stock
