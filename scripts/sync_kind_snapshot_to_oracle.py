"""Build the public KIND list on this Windows PC and send it via a saved PuTTY session.

Example: python scripts/sync_kind_snapshot_to_oracle.py --stock-master data/stock_master_cache.json
The PuTTY session must already connect without prompting in batch mode.
"""
import argparse
import json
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
    parser.add_argument("--phase", choices=["morning", "afternoon"], default="morning")
    parser.add_argument("--etf-code", action="append", default=[], help="Additional public ETF code to check")
    args = parser.parse_args()
    master = args.stock_master.resolve()
    if not master.is_file():
        parser.error("stock master file is missing")
    host = session_host(args.session)
    putty = Path(r"C:\Program Files\PuTTY")
    tag = uuid4().hex
    remote_snapshot = f"/tmp/wealth-kind-{tag}.json"
    remote_installer = f"/tmp/wealth-kind-{tag}-install.py"
    remote_aux_installer = f"/tmp/wealth-kind-{tag}-aux-install.py"
    remote_aux_files = []
    with tempfile.TemporaryDirectory(prefix="wealth-kind-") as temporary:
        output = Path(temporary)
        snapshot = output / "kind_snapshot.json"
        codes = output / "kind_etf_requested_codes.json"
        request = subprocess.run([str(putty / "plink.exe"), "-batch", "-load", args.session,
            "docker exec wealth sh -c 'if test -f /app/data/system/kind_etf_requested_codes.json; then cat /app/data/system/kind_etf_requested_codes.json; fi'"],
            capture_output=True, text=True, check=True)
        requested = {"codes": []}
        if request.stdout.strip():
            requested = json.loads(request.stdout)
        requested["codes"] = list(requested.get("codes", [])) + args.etf_code
        codes.write_text(json.dumps(requested), encoding="utf-8")
        run([sys.executable, ROOT / "scripts" / "build_kind_aux_snapshots.py",
             "--output", output, "--codes-file", codes, "--phase", args.phase])
        count = None
        if args.phase == "morning":
            run([sys.executable, ROOT / "scripts" / "build_kind_high_dividend_snapshot.py",
                 "--stock-master", master, "--output", snapshot])
            from ops.install_kind_high_dividend_snapshot import validate
            _, _, count = validate(snapshot)
        try:
            if count is not None:
                run([putty / "pscp.exe", "-batch", "-load", args.session, snapshot, f"{host}:{remote_snapshot}"])
                run([putty / "pscp.exe", "-batch", "-load", args.session,
                     ROOT / "ops" / "install_kind_high_dividend_snapshot.py", f"{host}:{remote_installer}"])
                run([putty / "plink.exe", "-batch", "-load", args.session,
                     f"python3 {remote_installer} {remote_snapshot}"])
            aux_files = list(output.glob("kind_*.json"))
            aux_files = [file for file in aux_files if file.name in
                         {"kind_ipo_schedule.json", "kind_corp_master.json", "kind_etf_distributions.json"}]
            run([putty / "pscp.exe", "-batch", "-load", args.session,
                 ROOT / "ops" / "install_kind_aux_snapshot.py", f"{host}:{remote_aux_installer}"])
            for file in aux_files:
                remote = f"/tmp/wealth-kind-{tag}-{file.name}"
                remote_aux_files.append(remote)
                run([putty / "pscp.exe", "-batch", "-load", args.session, file, f"{host}:{remote}"])
                run([putty / "plink.exe", "-batch", "-load", args.session,
                     f"python3 {remote_aux_installer} {file.name} {remote}"])
        finally:
            run([putty / "plink.exe", "-batch", "-load", args.session,
                 "rm -f " + " ".join([remote_snapshot, remote_installer, remote_aux_installer, *remote_aux_files])])
    print(f"Synced KIND snapshots ({args.phase})" + (f"; {count} qualifications" if count is not None else ""))


if __name__ == "__main__":
    main()
