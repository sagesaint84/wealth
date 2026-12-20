"""Run the actual upgrade script in a temporary filesystem with fake systemd."""
import os
from pathlib import Path
import shutil
import subprocess

import pytest


@pytest.mark.skipif(os.name!='posix' or not shutil.which('bash'),reason='Linux shell recovery rehearsal')
@pytest.mark.parametrize('failure',['none','backup','install','start','active_job'])
def test_host_upgrade_failure_recovery(tmp_path,failure):
    root=Path(__file__).resolve().parents[1]
    host=tmp_path/'host';state=tmp_path/'state';unit=tmp_path/'unit'
    (host/'app/updater').mkdir(parents=True);state.mkdir();unit.write_text('unit sentinel')
    (host/'app/__init__.py').write_text('')
    (host/'app/updater/host.py').write_text('old host sentinel')
    (host/'REVISION').write_text('old revision')
    (state/'state.json').write_text('{"jobs":'+('[{"stage":"pulling"}]' if failure=='active_job' else '[]')+'}')
    (state/'pin.yml').write_text('pin sentinel')
    original=(state/'state.json').read_bytes()
    commands=tmp_path/'bin';commands.mkdir();calls=tmp_path/'calls';marker=tmp_path/'once'
    scripts={
      'id':'echo 0',
      'git': 'if [ "$1" = rev-parse ]; then printf "%040d\\n" 1; fi',
      'systemctl':f'echo "$*" >> "{calls}"; if [ "$1" = start ] && [ "$FAILURE" = start ] && [ ! -e "{marker}" ]; then touch "{marker}"; exit 1; fi',
      'cp':f'if [ "$FAILURE" = backup ] && [ "$2" = "{state}/state.json" ]; then exit 1; fi; exec /bin/cp "$@"',
      'install':f'if [ "$FAILURE" = install ] && [ "$3" = app/updater/protocol.py ]; then exit 1; fi; exec /usr/bin/install "$@"',
    }
    for name,body in scripts.items():
        path=commands/name;path.write_text('#!/bin/bash\n'+body+'\n');path.chmod(0o700)
    script=(root/'ops/wealth-updater/upgrade-host.sh').read_text()
    for old,new in [('/opt/wealth-updater',str(host)),('/var/lib/wealth-updater',str(state)),('/etc/systemd/system/wealth-updater.service',str(unit))]:
        script=script.replace(old,new)
    path=tmp_path/'upgrade.sh';path.write_text(script)
    result=subprocess.run(['bash',str(path)],cwd=root,env={**os.environ,'PATH':str(commands)+':'+os.environ['PATH'],'FAILURE':failure},capture_output=True,text=True,timeout=30)
    assert (result.returncode==0)==(failure=='none'),result.stdout+result.stderr
    assert (state/'state.json').read_bytes()==original
    assert (state/'pin.yml').read_text()=='pin sentinel'
    assert unit.read_text()=='unit sentinel'
    if failure!='none':
        assert (host/'app/updater/host.py').read_text()=='old host sentinel'
        assert (host/'REVISION').read_text()=='old revision'
        assert 'start wealth-updater.service' in calls.read_text()
