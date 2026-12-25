"""Resolve WTS identifiers against known securities without fuzzy matching."""
import re
import unicodedata
from collections import defaultdict

from app.services.toss_wts_stock_code import canonicalize_toss_wts_stock_code


def _name(value):
    return ' '.join(unicodedata.normalize('NFKC', str(value or '')).casefold().split())


class ComparisonSecurities:
    def __init__(self, securities=()):
        self.names = defaultdict(set)
        self.codes = set()
        self.labels = {}
        for item in securities:
            code = str(item.get('code') or item.get('symbol') or '').strip().upper()
            currency = str(item.get('currency') or '').upper()
            if not code or currency not in ('KRW', 'USD'):
                continue
            market = 'kr' if currency == 'KRW' else 'us'
            code = canonicalize_toss_wts_stock_code(market, code)
            self.codes.add((currency, code))
            name = str(item.get('name') or '').strip()
            if name:
                self.names[(currency, _name(name))].add(code)
                self.labels[(currency, code)] = name

    def resolve(self, currency, code=None, symbol=None, name=None, names=()):
        market = 'kr' if currency == 'KRW' else 'us'
        for value in (symbol, code, name, *names):
            candidate = canonicalize_toss_wts_stock_code(market, value).upper()
            if (currency, candidate) in self.codes:
                return candidate
        matches = set().union(*(self.names.get((currency, _name(value)), set())
                                for value in (name, *names)))
        if len(matches) == 1:
            return next(iter(matches))
        # Preserve an unresolved provider code so unrelated instruments cannot match by name.
        return canonicalize_toss_wts_stock_code(market, code or symbol).upper()

    def label(self, currency, code, fallback=None):
        return self.labels.get((currency, code)) or fallback or code
