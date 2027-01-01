"""Versioned portfolio domains. The portfolio file is the atomic commit pointer.

Legacy documents are read unchanged. New writes stage immutable domain objects
before replacing the portfolio pointer. Existing callers receive the legacy view.
"""
from copy import deepcopy
import hashlib
import json
import re

from app.services.secure_files import atomic_write_private_json
from app.services.test_safety import assert_write_allowed

DOMAINS = {
    "ipo": ("settings", "ipo_applications"),
    "wealth_planning": ("settings", "wealth_planning"),
    "bank_accounts": (None, "bank_accounts"),
    "savings_accounts": (None, "savings_accounts"),
    "insurance_accounts": (None, "insurance_accounts"),
    "loan_accounts": (None, "loan_accounts"),
    "real_estates": (None, "real_estates"),
}
MARKER = "_portfolio_domains_v1"


def _digest(value):
    raw = json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _path(portfolio_path, domain, digest):
    if domain not in DOMAINS or not isinstance(digest, str) or not re.fullmatch(r"[0-9a-f]{64}", digest):
        raise ValueError("INVALID_PORTFOLIO_DOMAIN_REFERENCE")
    return portfolio_path.parent / ".portfolio-domains" / (DOMAINS[domain][1] + "-" + digest + ".json")


def hydrate(portfolio_path, document):
    if not isinstance(document, dict) or MARKER not in document:
        return document
    result = deepcopy(document)
    refs = result.pop(MARKER)
    if not isinstance(refs, dict):
        raise ValueError("INVALID_PORTFOLIO_DOMAIN_REFERENCE")
    settings = result.setdefault("settings", {})
    for domain, digest in refs.items():
        path = _path(portfolio_path, domain, digest)
        parent = settings if DOMAINS[domain][0] else result
        if domain in parent:
            raise ValueError("DUPLICATE_PORTFOLIO_DOMAIN")
        with path.open(encoding="utf-8") as stream:
            value = json.load(stream)
        if _digest(value) != digest or not isinstance(value, dict if DOMAINS[domain][0] else list):
            raise ValueError("INVALID_PORTFOLIO_DOMAIN")
        parent[domain] = value
    return result


def stage(portfolio_path, document):
    """Called under the portfolio lock. Never overwrite an existing object."""
    result = deepcopy(document)
    if MARKER in result:
        raise ValueError("UNEXPECTED_PORTFOLIO_DOMAIN_REFERENCE")
    settings = result.get("settings", {})
    refs = {}
    for domain in DOMAINS:
        parent = settings if DOMAINS[domain][0] else result
        if domain not in parent:
            continue
        value = parent.pop(domain)
        if not isinstance(value, dict if DOMAINS[domain][0] else list):
            raise ValueError("INVALID_PORTFOLIO_DOMAIN")
        digest = _digest(value)
        path = _path(portfolio_path, domain, digest)
        assert_write_allowed(path)
        if not path.exists():
            atomic_write_private_json(path, value, indent=2)
        else:
            with path.open(encoding="utf-8") as stream:
                if _digest(json.load(stream)) != digest:
                    raise ValueError("INVALID_PORTFOLIO_DOMAIN")
        refs[domain] = digest
    result[MARKER] = refs
    return result

def purge_unreferenced(portfolio_path):
    """Remove obsolete domain objects after an explicit whole-data reset."""
    from app.services.financial_json import financial_lock
    with financial_lock(portfolio_path):
        directory = portfolio_path.parent / ".portfolio-domains"
        if not directory.exists() or directory.is_symlink():
            return
        with portfolio_path.open(encoding="utf-8") as stream:
            current = json.load(stream)
        refs = current.get(MARKER, {})
        keep = {_path(portfolio_path, domain, digest).name for domain, digest in refs.items()}
        prefixes = tuple(name + "-" for _, name in DOMAINS.values())
        for path in directory.iterdir():
            if (path.name.startswith(prefixes) and path.suffix == ".json"
                    and path.name not in keep and path.is_file() and not path.is_symlink()):
                assert_write_allowed(path)
                path.unlink()
