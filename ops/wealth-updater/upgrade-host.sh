#!/usr/bin/env bash
# Existing host upgrade only. Run from a reviewed, immutable release checkout.
set -euo pipefail
[[ $(id -u) == 0 ]]
[[ -d /opt/wealth-updater/app/updater && -f /var/lib/wealth-updater/state.json ]]
[[ -f app/updater/host.py && -f app/updater/protocol.py && -f app/updater/releases.py ]]
release=$(git rev-parse HEAD)
[[ "$release" =~ ^[a-f0-9]{40}$ ]]
[[ -z "$(git status --porcelain -- app/updater)" ]]
backup="/var/lib/wealth-updater/host-backup-$(date -u +%Y%m%dT%H%M%SZ)-$$"
install -d -m 0700 "$backup"
systemctl stop wealth-updater.service
code_changed=0
restore_on_error() {
  trap - ERR
  systemctl stop wealth-updater.service || true
  if [[ "$code_changed" == 1 ]]; then
    cp -a "$backup/app/." /opt/wealth-updater/app/
    if [[ -f "$backup/REVISION" ]]; then cp -a "$backup/REVISION" /opt/wealth-updater/REVISION; else rm -f /opt/wealth-updater/REVISION; fi
  fi
  systemctl start wealth-updater.service
  exit 1
}
trap restore_on_error ERR
cp -a /opt/wealth-updater/app "$backup/app"
cp -a /var/lib/wealth-updater/state.json "$backup/state.json"
if [[ -f /var/lib/wealth-updater/pin.yml ]]; then cp -a /var/lib/wealth-updater/pin.yml "$backup/pin.yml"; fi
cp -a /etc/systemd/system/wealth-updater.service "$backup/wealth-updater.service"
if [[ -f /opt/wealth-updater/REVISION ]]; then cp -a /opt/wealth-updater/REVISION "$backup/REVISION"; fi
/usr/bin/python3 - <<'PY'
import json
from pathlib import Path
s=json.loads(Path('/var/lib/wealth-updater/state.json').read_text())
active={'queued','checking','pulling','replacing','verifying','rolling_back','cleaning','rollback_failed'}
assert not any(j['stage'] in active for j in s['jobs']), 'Pending job: restore/start old worker and resolve first'
PY
code_changed=1
for module in __init__ protocol releases host maintenance reconcile recover_verified; do
  install -m 0600 "app/updater/$module.py" "/opt/wealth-updater/app/updater/$module.py"
done
printf '%s\n' "$release" > /opt/wealth-updater/REVISION
chmod 0600 /opt/wealth-updater/REVISION
(cd /opt/wealth-updater && /usr/bin/python3 -c 'import app.updater.host, app.updater.protocol, app.updater.releases')
systemctl start wealth-updater.service
systemctl is-active --quiet wealth-updater.service
trap - ERR
printf 'Host updater installed: %s\nBackup: %s\n' "$release" "$backup"
