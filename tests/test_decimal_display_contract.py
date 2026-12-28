
def test_decimal_display_contract():
    from pathlib import Path
    import subprocess
    root = Path(__file__).resolve().parents[1]
    script = """
const assert=require('node:assert/strict');
global.window={}; require('./app/static/wealth-format.js');
const f=window.WealthFormat.formatDecimalKoKr;
assert.equal(f(12345.6789),'12,345.679');
assert.equal(f(12345.6789,2),'12,345.68');
assert.equal(f(-12345.6,0),'-12,346');
assert.equal(f(null),'—');
assert.equal(f(Infinity),'—');
"""
    subprocess.run(["node", "-e", script], cwd=root, check=True)
