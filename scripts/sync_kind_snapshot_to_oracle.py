"""Build the public KIND list on this Windows PC and send it via a saved PuTTY session.

Example: python scripts/sync_kind_snapshot_to_oracle.py --stock-master data/stock_master_cache.json
The PuTTY session must already connect without prompting in batch mode.
"""
import argparse
from pathlib import Path
import subprocess
import sys
import tempfile
from uuid import uuid4
import winreg

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))


def session_host(name):
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, rf"Software\SimonTatham\PuTTY\Sessions\{name}") as key:
        host, _ = winreg.QueryValueEx(key, "HostName")
    if not host or any(char.isspace() for char in host) or ":" in host:
        raise ValueError("invalid PuTTY session host")
    return host


def run(command):
    subprocess.run([str(part) for part in command], check=True, cwd=ROOT)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--stock-master", type=Path, required=True)
    parser.add_argument("--session", default="oracle")
    args = parser.parse_args()
    master = args.stock_master.resolve()
    if not master.is_file():
        parser.error("stock master file is missing")
    host = session_host(args.session)
    putty = Path(r"C:\Program Files\PuTTY")
    tag = uuid4().hex
    remote_snapshot = f"/tmp/wealth-kind-{tag}.json"
    remote_installer = f"/tmp/wealth-kind-{tag}-install.py"
    with tempfile.TemporaryDirectory(prefix="wealth-kind-") as temporary:
        snapshot = Path(temporary) / "kind_snapshot.json"
        run([sys.executable, ROOT / "scripts" / "build_kind_high_dividend_snapshot.py",
             "--stock-master", master, "--output", snapshot])
        from ops.install_kind_high_dividend_snapshot import validate
        _, _, count = validate(snapshot)
        try:
            run([putty / "pscp.exe", "-batch", "-load", args.session, snapshot, f"{host}:{remote_snapshot}"])
            run([putty / "pscp.exe", "-batch", "-load", args.session,
                 ROOT / "ops" / "install_kind_high_dividend_snapshot.py", f"{host}:{remote_installer}"])
            run([putty / "plink.exe", "-batch", "-load", args.session,
                 f"python3 {remote_installer} {remote_snapshot}"])
        finally:
            run([putty / "plink.exe", "-batch", "-load", args.session,
                 f"rm -f {remote_snapshot} {remote_installer}"])
    print(f"Synced {count} KIND qualifications")


if __name__ == "__main__":
    main()
