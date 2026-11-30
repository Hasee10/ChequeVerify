"""Tokenising for retrieval: lower case, error codes kept whole, a light stemmer and a small
domain synonym table. Standard library only."""
from __future__ import annotations

import re

STOP = set("""
a an the and or but if then so of to in on at by for with from into onto over under about as is are was were be been
being do does did doing have has had having it its this that these those there here i me my we our you your he she they
them their what which who whom whose when where why how can could should would will shall may might must not no yes
any all some each every more most less few very just also than too only own same such up down out off again further
once please tell show give get got let us am
""".split())
# Words that carry no retrieval signal in this domain but are not grammatical stopwords.
WEAK = {"chequeverify", "app", "application", "workspace", "use", "used", "using", "meaning", "say", "says"}

TOKEN = re.compile(r"[a-z0-9]+(?:_[a-z0-9]+)+|[a-z0-9]+")


def stem(t: str) -> str:
    t = t.replace("iz", "is")                       # normalize / normalise
    for suffix, repl, min_len in (("ies", "y", 5), ("sses", "ss", 5), ("ing", "", 6), ("ed", "", 5),
                                  ("ly", "", 5), ("es", "", 5), ("s", "", 4)):
        if t.endswith(suffix) and len(t) >= min_len and not t.endswith(("ss", "us", "is")):
            return t[: len(t) - len(suffix)] + repl
    return t


def tokens(text: str, keep_weak: bool = False) -> list[str]:
    out: list[str] = []
    for raw in TOKEN.findall(text.lower()):
        if "_" in raw:                               # error and reason codes: whole code plus its parts
            out.append(raw)
            out.extend(stem(p) for p in raw.split("_") if p not in STOP)
        elif raw not in STOP and (keep_weak or raw not in WEAK):
            out.append(stem(raw))
    return out


# Query-side expansion: each key's stem adds the listed phrases at reduced weight. These are
# vocabulary bridges (abbreviations, paraphrases), not answers.
SYNONYMS = {
    "cer": "character error rate",
    "wer": "word error rate",
    "athn": "adaptive text height normalisation proposed",
    "proposed": "athn",
    "roi": "box field crop",
    "box": "field crop roi",
    "crop": "field box",
    "boxes": "field crop",
    "confident": "confidence beam score",
    "confidence": "beam score calibrated",
    "sure": "confidence beam score",
    "probability": "confidence beam score",
    "fraud": "authentic forged genuine",
    "forged": "fraud authentic",
    "forgery": "fraud authentic",
    "fake": "fraud authentic",
    "authentic": "fraud genuine authenticity",
    "offline": "backend reach server start",
    "connected": "backend status recheck",
    "connection": "backend status recheck",
    "down": "offline backend",
    "slow": "latency timeout baseline",
    "timeout": "timed inference_timeout",
    "timed": "timeout inference_timeout",
    "dataset": "subset source data",
    "datasets": "subset source data",
    "accuracy": "exact correct error rate",
    "accurate": "exact correct error rate",
    "hardware": "machine cpu",
    "computer": "machine cpu",
    "retry": "busy timeout again",
    "delete": "clear session",
    "history": "session requests",
    "upload": "image file",
    "photo": "image orientation exif",
    "rotated": "orientation exif",
    "sideways": "orientation exif",
    "previews": "pixels sent crop",
    "currency": "currencies rs pkr",
    "currencies": "currency rs pkr",
    "certified": "bank clearing prototype",
    "bank": "clearing certified prototype",
    "limitation": "limit",
    "limitations": "limit",
    "charts": "tab benchmark",
    "chart": "tab benchmark",
    "requests": "activity session",
    "verify": "verification",
    "recognise": "recognition recognize",
    "recognize": "recognition recognise",
    "transcribed": "exact transcription",
    "mismatched": "mismatch differ",
    "wrong": "incorrect",
    "reject": "too small invalid",
    "rejected": "too small invalid",
}
_SYN = {stem(k): tokens(v) for k, v in SYNONYMS.items()}


def expand(query_tokens: list[str]) -> list[str]:
    seen = set(query_tokens)
    extra = []
    for t in query_tokens:
        for s in _SYN.get(t, []):
            if s not in seen:
                seen.add(s)
                extra.append(s)
    return extra
