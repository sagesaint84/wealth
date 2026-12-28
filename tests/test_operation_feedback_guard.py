def test_shared_save_guard_acquires_once_and_releases():
    from pathlib import Path
    import subprocess
    root = Path(__file__).resolve().parents[1]
    script = """
const assert=require('node:assert/strict');
global.window={}; require('./app/static/wealth-operation-feedback.js');
const calls=[], button={};
const guard=window.WealthOperationFeedback.createSaveGuard({busy:(b,v)=>calls.push([b,v])});
assert.equal(guard.tryStart(button),true);
assert.equal(guard.tryStart(button),false);
assert.equal(guard.pending,true);
guard.finish(button);
assert.equal(guard.tryStart(),true);
guard.finish();
assert.deepEqual(calls,[[button,true],[button,false]]);
assert.equal(guard.pending,false);
"""
    subprocess.run(["node", "-e", script], cwd=root, check=True)
