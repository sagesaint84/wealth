"""Migrate legacy portfolio documents to domain storage, under the portfolio lock.

Run without --apply to validate and count. No user data is printed.
"""
import argparse
import json
from pathlib import Path

from app.services.financial_json import financial_lock, read_financial_json, write_financial_json
from app.services.portfolio_domains import MARKER
from app.services.secure_files import atomic_write_private_json
from app.services.user_manager import USERS_DIR


def migrate(path: Path, apply: bool = False) -> str:
    if path.is_symlink() or path.parent.is_symlink():
        raise ValueError("SYMLINK_NOT_ALLOWED")
    with financial_lock(path):
        raw = json.loads(path.read_text(encoding="utf-8"))
        value = read_financial_json(path)
        if MARKER in raw:
            return "already"
        if not apply:
            return "ready"
        write_financial_json(path, value)
        if read_financial_json(path) != value:
            atomic_write_private_json(path, raw, indent=2)
            raise ValueError("MIGRATION_VERIFY_FAILED")
        return "migrated"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    counts = {"ready": 0, "already": 0, "migrated": 0}
    if USERS_DIR.exists():
        for path in sorted(USERS_DIR.glob("*/portfolio.json")):
            counts[migrate(path, args.apply)] += 1
    print(json.dumps(counts))


if __name__ == "__main__":
    main()
