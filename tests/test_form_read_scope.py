import shutil
import subprocess
from pathlib import Path

import pytest


def test_form_read_scope_lifecycle():
    if not shutil.which("node"):
        pytest.skip("Node is required")
    source = Path(__file__).resolve().parents[1] / "app/static/wealth-form-read-scope.js"
    script = r"""
const assert = require('node:assert/strict');
global.window = {};
require(process.argv[1]);
const dialog = Object.assign(new EventTarget(), {open:true});
const form = Object.assign(new EventTarget(), {
  isConnected:true, dataset:{recordId:'a'}, value:'first', closest:()=>dialog
});
const make = () => window.WealthFormReadScope.create(form, {
  recordId:form.dataset.recordId, capture:f=>f.value, matches:(f,v)=>f.value===v
});
let scope = make();
assert.equal(scope.isCurrent(), true);
form.dispatchEvent(new Event('input'));
form.value='second'; form.value='first';
assert.equal(scope.isCurrent(), false);
scope = make();
dialog.open=false; dialog.dispatchEvent(new Event('close')); dialog.open=true;
assert.equal(scope.isCurrent(), false);
scope = make(); form.dataset.recordId='b';
assert.equal(scope.isCurrent(), false);
scope.dispose();
scope = make(); form.isConnected=false;
assert.equal(scope.isCurrent(), false);
"""
    subprocess.run(["node", "-e", script, str(source)], check=True)
