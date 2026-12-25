# 과거 기록 보존

작성 당시의 기록이며 현재 실행 지침은 [운영 문서](../../OPERATIONS.md)를 따른다.

# Existing Oracle host updater upgrade

## Released source and operator execution

PR #485 merge: `363d8d5062ed4f1b9f658dc65da9bded97dff369`. ARM64 PR build success confirmed by user; main GHCR publication still requires user confirmation. Do not substitute PR build success for published image availability.

Run the following individually in Oracle SSH. First read the job list and stop if active/rollback_failed work exists. No output from `bash -n` indicates syntax success.

```bash
sudo systemctl status wealth-updater --no-pager
sudo python3 -c 'import json; s=json.load(open("/var/lib/wealth-updater/state.json")); print([(j["id"],j["kind"],j["stage"]) for j in s["jobs"][-20:]])'
sudo docker inspect wealth --format '{{.Image}} {{.RestartCount}} {{.State.Status}}'
```

Create a separate immutable source checkout. If the directory exists already, inspect it instead of overwriting it.

```bash
git clone --no-checkout https://github.com/sagesaint84/wealth.git /tmp/wealth-updater-363d8d5
git -C /tmp/wealth-updater-363d8d5 checkout --detach 363d8d5062ed4f1b9f658dc65da9bded97dff369
cd /tmp/wealth-updater-363d8d5
bash -n ops/wealth-updater/upgrade-host.sh
sudo bash ops/wealth-updater/upgrade-host.sh
```

Record the printed backup path. Then verify service, revision and journal:

```bash
sudo cat /opt/wealth-updater/REVISION
sudo systemctl is-active wealth-updater
sudo journalctl -u wealth-updater -n 40 --no-pager
```

Expected revision is the pinned merge above and service must be active. When main publication is confirmed, use Settings → System update → Check update → Install. The app image's revision must include PR #485. Complete status and image verification using the postcheck commands below. Do not manually run the first-install script or change pin/state as part of the normal update.

Use the immutable merged commit checkout described above. This procedure upgrades host code before installing the app image; it removes the circular dependency in which the old host rejects the new small CSS. Production behavior still requires operator postchecks.

## Operator steps (Linux SSH)

1. Read-only precheck:

```bash
sudo systemctl status wealth-updater --no-pager
sudo docker inspect wealth --format '{{.Image}} {{.RestartCount}} {{.State.Status}}'
sudo python3 -c 'import json; s=json.load(open("/var/lib/wealth-updater/state.json")); print([(j["id"],j["kind"],j["stage"]) for j in s["jobs"][-20:]])'
```

Resolve active/rollback_failed jobs before upgrading. Confirm `/opt/wealth-updater`, state and pin paths match this installation. Do not run the first-install script.

2. From the reviewed release checkout:

```bash
sudo bash ops/wealth-updater/upgrade-host.sh
```

The script stops the service, rechecks pending work, backs up host code/state/pin/unit, installs only updater modules, checks import and starts the service. Errors after backup restore host code and restart the old service. It does not replace app containers or restore state automatically. Keep the printed backup path. A code upgrade does not alter IPC keys, systemd restrictions, mounts or app data.

3. Verify host first:

```bash
sudo cat /opt/wealth-updater/REVISION
sudo systemctl is-active wealth-updater
sudo journalctl -u wealth-updater -n 40 --no-pager
```

Use Wealth's system update check to verify authenticated IPC before installing the latest verified app release. Health verification and automatic cleanup then run on the host. Inspect jobs by ID/kind, not only the last job. An install may succeed while a separate cleanup fails.

4. Postcheck:

```bash
sudo docker inspect wealth --format '{{.Image}} {{.RestartCount}} {{.State.Status}}'
sudo docker image ls --digests --no-trunc ghcr.io/sagesaint84/wealth
sudo python3 -c 'import json; s=json.load(open("/var/lib/wealth-updater/state.json")); print("rollback",s["rollback"]); print([(j["id"],j["kind"],j["stage"],j.get("error"),j.get("diagnostic")) for j in s["jobs"][-20:]])'
```

Normally current and previous known-good images remain. Container references and ambiguous ownership can preserve additional images. Confirm other containers and data mounts remain unchanged against precheck evidence.

## Host code restore

Stop the worker and verify no active jobs. Set `backup` to the exact printed backup directory, inspect it, then restore code:

```bash
sudo systemctl stop wealth-updater
sudo cp -a "$backup/app/." /opt/wealth-updater/app/
sudo systemctl start wealth-updater
sudo systemctl status wealth-updater --no-pager
```

Do not blindly restore old state/pin after an app install: their image references may no longer describe the running container. State/pin backups are recovery evidence, not routine rollback inputs.

## Manual Compose compatibility

Before manual Compose update, stop the worker and inspect active jobs. A stale pin can override the requested app image. The new offline `app.updater.reconcile` tool adopts an already running, verified image without replacing containers or creating a synthetic install success. It checks stopped service, worker lock, fixed expected identity and health; backs up state/pin; updates the pin and separate manual-adoption metadata; preserves rollback history and restores state/pin on failure. It refuses missing rollback images and unresolved jobs.

After reviewing the exact running image ID, digest and revision, run from `/opt/wealth-updater` with the reviewed values:

```bash
sudo python3 -m app.updater.reconcile --expect-image-id "$image_id" --expect-digest "$digest" --expect-sha "$revision"
sudo python3 -m app.updater.reconcile --expect-image-id "$image_id" --expect-digest "$digest" --expect-sha "$revision" --apply
sudo systemctl start wealth-updater
```

First command is a dry run. Stop on any mismatch; do not fabricate state records to bypass checks. These variables must be explicitly set from inspected Docker metadata, not copied from historical examples.

## Remaining gates

Linux suite (including Unix IPC) and isolated host upgrade recovery rehearsal passed; ARM64 build success was confirmed by the user. Main GHCR publication and actual Oracle application/postchecks remain operator gates. No production deployment is implied by CI success.
