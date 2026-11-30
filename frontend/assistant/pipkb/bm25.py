"""Okapi BM25 over the curated knowledge entries (never the whole repository).

Fields are weighted by repetition in the term counts: title x3, entry id x2, category x1, text x1.
Query expansion terms from text.SYNONYMS count at half weight.
"""
from __future__ import annotations

import math
from collections import Counter

from .entries import CATEGORIES
from .text import expand, tokens

FIELD_WEIGHTS = {"title": 3, "id": 2, "category": 1, "text": 1}
K1, B = 1.2, 0.75
EXPANSION_WEIGHT = 0.5


def entry_terms(entry: dict) -> Counter:
    tf: Counter = Counter()
    fields = {
        "title": entry["title"],
        "id": entry["id"].replace(".", " ").replace("-", " "),
        "category": CATEGORIES.get(entry["category"], entry["category"]),
        "text": entry["text"],
    }
    for name, text in fields.items():
        for t in tokens(text, keep_weak=True):
            tf[t] += FIELD_WEIGHTS[name]
    return tf


class BM25Index:
    def __init__(self, entries: list[dict]):
        self.ids = [e["id"] for e in entries]
        self.tf = [entry_terms(e) for e in entries]
        self.length = [sum(c.values()) for c in self.tf]
        self.avg = sum(self.length) / len(self.length)
        df: Counter = Counter()
        for c in self.tf:
            df.update(c.keys())
        n = len(self.tf)
        self.idf = {t: math.log(1 + (n - d + 0.5) / (d + 0.5)) for t, d in df.items()}
        self.vocabulary = set(df)

    def query_terms(self, query: str) -> tuple[list[str], list[str]]:
        base = tokens(query)
        return base, expand(base)

    def search(self, query: str, k: int = 10) -> list[tuple[str, float]]:
        base, extra = self.query_terms(query)
        weights: dict[str, float] = {}
        for t in base:
            weights[t] = weights.get(t, 0) + 1.0
        for t in extra:
            weights.setdefault(t, EXPANSION_WEIGHT)
        scored = []
        for i, c in enumerate(self.tf):
            s = 0.0
            norm = K1 * (1 - B + B * self.length[i] / self.avg)
            for t, w in weights.items():
                f = c.get(t)
                if f:
                    s += w * self.idf[t] * f * (K1 + 1) / (f + norm)
            if s > 0:
                scored.append((self.ids[i], s))
        scored.sort(key=lambda x: (-x[1], x[0]))      # ties broken by id: deterministic
        return scored[:k]

    def known_terms(self, query: str) -> list[str]:
        """Query terms (before expansion) that occur somewhere in the knowledge base."""
        return [t for t in tokens(query) if t in self.vocabulary]
