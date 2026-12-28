from pathlib import Path
import shutil
import subprocess

import pytest


def test_dividend_field_validation_and_tax_conversion():
    if not shutil.which('node'):
        pytest.skip('Node.js required')
    path = Path(__file__).resolve().parents[1] / 'app/static/wealth-dividend-record-fields.js'
    script = r"""
      const assert = require('node:assert/strict');
      global.window = {};
      require(require('node:path').join(require('node:path').dirname(process.argv[1]),'wealth-income-record-save.js'));
      require(process.argv[1]);
      const fields = window.WealthDividendRecordFields;
      assert.ok(fields.identityError({dateVal:'',nameVal:'A',codeVal:'1'}));
      assert.ok(fields.identityError({dateVal:'2026-01-01',nameVal:'',codeVal:''}));
      assert.equal(fields.identityError({dateVal:'2026-01-01',nameVal:'A',codeVal:''}),null);
      assert.ok(fields.amountError(0,''));
      assert.equal(fields.amountError(0,'0'),null);
      const values={capital_dividend_mode:'HIGH_DIVIDEND',estimated_tax_rate:'15',tax:'',gross_amount:'100'};
      const result=fields.dividendRecordTaxInputs({elements:{namedItem:k=>({value:values[k]})}});
      assert.equal(result.estimated_tax_rate,0.15);
      assert.equal(result.high_dividend_mode,'MANUAL_ON');
      assert.equal(result.tax,null);
      assert.equal(result.gross_amount,100);
    """
    subprocess.run(['node', '-e', script, str(path)], check=True)
