from pathlib import Path
import subprocess


def test_family_read_failure_retry_and_session_change():
    source = (Path(__file__).resolve().parents[1] / 'app/static/wealth-family-feature-controller.js').read_text(encoding='utf-8')
    script = r"""
const assert = require('node:assert/strict'), vm = require('node:vm');
const nodes = Object.fromEntries(['familyManagerDialog','familyMemberStatus','familyMemberStatusText','familyMemberRetry'].map(id=>[id,{}]));
nodes.familyManagerDialog.showModal = function(){this.open=true};
const rendered = []; let owner = {}, calls = [];
const view = {renderFamilyMemberList:m=>rendered.push(['list',m]),renderFamilyTabs:m=>rendered.push(['tabs',m]),updateOwnerSelectOptions:m=>rendered.push(['options',m])};
const window = {WealthFamilyView:{create:()=>view},WealthAuthSession:{capture:()=>owner,isCurrent:o=>o===owner}};
const ctx = vm.createContext({window, document:{getElementById:id=>nodes[id]}});
vm.runInContext(process.argv[1],ctx);
const app = {api:()=>new Promise((resolve,reject)=>calls.push({resolve,reject})),toast:()=>{}};
const controller = window.WealthFamilyFeatureController.create(app).publicActions;
(async()=>{
  const open=controller.openFamilyManager();
  assert.equal(nodes.familyManagerDialog.open,true);
  calls.shift().reject(Error('503')); await open;
  assert.equal(nodes.familyMemberStatus.hidden,false);
  assert.equal(nodes.familyMemberRetry.hidden,false);
  assert.equal(rendered.length,0);
  const retry=nodes.familyMemberRetry.onclick();
  calls.shift().resolve({members:['가족']}); await retry;
  assert.equal(nodes.familyMemberStatus.hidden,true);
  assert.equal(rendered.at(-1)[1][0],'가족');
  const empty=controller.loadFamilyMembers({manager:true});
  calls.shift().resolve({members:[]}); await empty;
  assert.equal(rendered.at(-1)[1].length,0);
  const stale=controller.loadFamilyMembers({manager:true});
  owner={}; const count=rendered.length;
  calls.shift().resolve({members:['이전']}); await stale;
  assert.equal(rendered.length,count);
})().catch(e=>{console.error(e);process.exitCode=1});
"""
    result = subprocess.run(['node', '-e', script, source], capture_output=True, text=True, encoding='utf-8')
    assert result.returncode == 0, result.stderr
