import shutil
import subprocess
from pathlib import Path

import pytest


def test_realized_pnl_does_not_render_an_intermediate_legacy_chart():
    static = Path(__file__).resolve().parents[1] / "app/static"
    renderer = (static / "wealth-realized-pnl-renderer.js").read_text(encoding="utf-8")
    view = (static / "wealth-realized-pnl-view.js").read_text(encoding="utf-8")
    assert "buildLegacyChart" not in renderer + view
    assert "renderLegacyChart" not in renderer + view


def test_realized_pnl_model_contract():
    if not shutil.which("node"):
        pytest.skip("Node is required")
    root = Path(__file__).resolve().parents[1] / "app/static"
    script = r"""
const assert = require('node:assert/strict');
global.window = {
  WealthRealizedPnlView: {isStockPnlRecord: r => r.type !== 'real_estate'},
  WealthDateScope: {contains: (s, d) => d >= s.from && d <= s.to},
  WealthDashboardOwnerModel: {summarizeRealizedPnlRows: rows => ({
    winPnlKrw: 10, lossPnlKrw: -3, winCount: 1, lossCount: 1
  })}
};
require(process.argv[1] + '/wealth-realized-pnl-model.js');
require(process.argv[1] + '/wealth-realized-pnl-payload.js');
const m = window.WealthRealizedPnlModel;
const data = {records: [
  {date:'2026-01-02'}, {date:'2026-02-03'}, {date:'2025-01-01'},
  {date:'2026-01-03', type:'real_estate'}
], total_win_krw:99, win_count:3, total_loss_krw:-1, loss_count:1, win_rate:75};
assert.equal(m.selectRecords(data, '2026', 1, null).filteredRecords.length, 1);
assert.equal(m.selectRecords(data, 'all', null, null).filteredRecords.length, 3);
const scope = {from:'2026-02-01', to:'2026-02-28'};
const selected = m.selectRecords(data, 'all', null, scope);
assert.equal(selected.filteredRecords[0].date, '2026-02-03');
const app = {buildRealizedPnlDisplaySummary: () => ({totalPnlKrw:7, completenessNote:''})};
assert.equal(m.summarize(app, data, selected.filteredRecords, true, scope).winRate, 50);
assert.equal(m.summarize(app, data, [], true, null).totalWin, 99);
const payload = window.WealthRealizedPnlPayload.build({
  isRealEstate:true, nameVal:'집', codeVal:'REAL_ESTATE', currVal:'KRW',
  pnlVal:5, pnlKrwVal:5, purchVal:10, sellVal:15, expVal:0
});
assert.equal(payload.broker, '부동산');
assert.equal(payload.purchase_price, 10);
assert.equal(payload.real_estate_name, '집');
assert.equal(payload.pnl_krw, 5);
"""
    subprocess.run(["node", "-e", script, root.as_posix()], check=True)
