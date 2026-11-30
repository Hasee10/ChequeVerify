"""Structured lookup in the exact-facts registry. No similarity scores decide a number.

A question is reduced to slots (subset or group, measure, method), then the slots select fact ids
from the registry. The lookup never picks a value on its own: if a measure is named without a
subset and more than two subsets could apply, or a vague word such as "accuracy" is used, it reports
the ambiguity with the candidates instead.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

# Longest phrases first so that "gnhk number words" wins over "gnhk".
SUBSET_ALIASES = {
    "D5_gnhk_words_genuine": ["gnhk number words", "number words"],
    "D5_gnhk_numeric_genuine": ["gnhk numeric crops", "gnhk numeric", "gnhk number crops", "gnhk numbers", "gnhk digits"],
    "D1_gnhk_words_genuine": ["gnhk word crops", "gnhk words", "gnhk word"],
    "D4_cvl_numeric_genuine": ["cvl digit strings", "cvl digits", "cvl", "digit strings"],
    "D6_syn_numeric_SYNTHETIC": ["synthetic numeric fields", "synthetic numerics", "synthetic numeric", "synthetic figures",
                                 "synthetic numbers"],
    "D6_syn_words_SYNTHETIC": ["synthetic written amounts", "synthetic written fields", "synthetic written", "synthetic words"],
}
GROUP_ALIASES = {
    "gnhk_pairs_genuine_constructed": ["gnhk constructed pairs", "genuine constructed pairs", "constructed pairs", "gnhk pairs",
                                       "genuine pairs"],
    "syn_natural_SYNTHETIC": ["natural synthetic pairs"],
    "syn_constructed_SYNTHETIC": ["constructed synthetic pairs"],
    "syn_all_SYNTHETIC": ["synthetic pairs", "synthetic cheques"],
    "ALL_GENUINE": ["all genuine handwriting", "genuine handwriting", "all genuine"],
}
# Bare words that name several subsets: never resolved silently.
VAGUE_SUBSETS = {
    "gnhk": ["D1_gnhk_words_genuine", "D5_gnhk_numeric_genuine", "D5_gnhk_words_genuine"],
    "synthetic": ["D6_syn_numeric_SYNTHETIC", "D6_syn_words_SYNTHETIC"],
    "genuine": ["D1_gnhk_words_genuine", "D4_cvl_numeric_genuine", "D5_gnhk_numeric_genuine", "D5_gnhk_words_genuine"],
}
MEASURES = [
    ("improvements", r"\bimprovements?\b|\bregressions?\b|\bregressed\b"),
    ("interval", r"confidence interval|\binterval\b|\bsignifican|\bcer change\b|\bchange in cer\b"),
    ("mismatch_accept", r"accept(?:ed)? (?:a |any )?mismatch|mismatch(?:ed)? pairs? (?:was |were )?accept|incorrect accept"),
    ("review_rate", r"review rate"),
    ("decisions", r"decided automatically|automatic(?:ally)? decid|automatic decisions?|\bdecisions?\b"),
    ("value_exact", r"correct values?|read correctly|correct amounts?|value[- ]exact|right values?"),
    ("exact", r"\bexact(?:ly)?\b|transcribed exactly|exact match|exact transcriptions?"),
    ("cer", r"\bcer\b|character error"),
    ("wer", r"\bwer\b|word error"),
    ("size", r"how big|how many (?:items|crops|entries|eligible)|\beligible\b|group sizes?|\bsizes?\b"),
    ("accuracy", r"\baccura(?:cy|te)\b"),
]
DATASET_MEASURES = {"cer", "wer", "exact", "value_exact", "size", "improvements", "interval"}
PAIR_MEASURES = {"decisions", "review_rate", "mismatch_accept", "size"}
# Non-benchmark facts. "exact" marks a precise value (limit, configuration, count) as opposed to a
# descriptive one; it only affects routing, never which facts are returned.
CONCEPTS = [
    (r"\bformats?\b|\bpng\b|\bjpe?g\b|file types?", ["limits.formats"], True),
    (r"file size|upload limit|size limit|maximum size|max(?:imum)? upload|\bmi?b\b|how large can", ["limits.max_upload_mib", "limits.max_upload_bytes"], True),
    (r"image_too_large|(?:longest|maximum|max) (?:image )?side|image side|total pixels|megapixel|\bdimensions?\b|resolution", ["limits.max_image_side_px", "limits.max_image_pixels"], True),
    (r"too small|roi_too_small|image_too_small|minimum (?:size|side)", ["limits.min_side_px"], True),
    (r"time ?out|time limit|inference_timeout", ["limits.inference_timeout_s"], True),
    (r"\bbusy\b|concurren|queue", ["limits.max_concurrency", "limits.queue_timeout_s"], True),
    (r"target (?:text )?height|target size|\bband\b|scale (?:limit|range)|athn (?:config|settings|parameters)", [
        "athn.target", "athn.band_lo", "athn.band_hi", "athn.min_scale", "athn.max_scale"], True),
    (r"parameter count|how many parameters|\bparameters\b", ["model.parameter_count"], True),
    (r"checkpoint|\bsha\b|sha-?256|upstream commit", ["model.checkpoint_sha256", "model.upstream_commit"], True),
    (r"beam width|\bbeam\b(?! score)|max(?:imum)? length", ["model.beam_width", "model.max_length"], True),
    (r"hardware|\bcpu\b|which machine|what machine|computer", ["runtime.cpu"], False),
    (r"genuine test groups?|genuine groups?", ["test.genuine_eligible", "bench.D5_gnhk_numeric_genuine.n_eligible",
                                               "bench.D5_gnhk_words_genuine.n_eligible",
                                               "bench.pairs.gnhk_pairs_genuine_constructed.proposed.n_eligible"], True),
    (r"which split|test split|what split", ["bench.split", "test.entries_total", "test.eligible_entries"], True),
    (r"reason codes?", ["api.reason_codes"], True),
    (r"error codes?", ["api.error_codes"], True),
]
NUMERIC_INTENT = re.compile(
    r"\bhow (?:many|much|big|large|long|tall)\b|\bwhat (?:is|was|were|are) the (?:\w+ ){0,3}"
    r"(?:cer|wer|rate|value|count|number|limit|size|height|target|maximum|minimum|median|interval|change)\b"
    r"|\bmaximum\b|\bminimum\b|\blimit\b|\bwhich (?:image )?formats?\b|\bdid either\b",
    re.I)


@dataclass
class FactResult:
    facts: list[str] = field(default_factory=list)        # fact ids, in a stable order
    concept_facts: list[str] = field(default_factory=list)  # limits, configuration, model: named directly
    exact: bool = False                                    # a precise value was asked for and found
    ambiguity: dict | None = None                          # {"slot": ..., "candidates": [...], "reason": ...}
    slots: dict = field(default_factory=dict)


def _find_phrases(text: str, table: dict[str, list[str]]) -> tuple[list[str], str]:
    found, rest = [], text
    pairs = sorted(((alias, key) for key, aliases in table.items() for alias in aliases), key=lambda p: -len(p[0]))
    for alias, key in pairs:
        pattern = r"\b" + re.escape(alias) + r"\b"
        if re.search(pattern, rest):
            if key not in found:
                found.append(key)
            rest = re.sub(pattern, " ", rest)
    return found, rest


def _methods(text: str) -> list[str]:
    m = []
    if re.search(r"\bbaseline\b", text):
        m.append("baseline")
    if re.search(r"\bathn\b|\bproposed\b", text):
        m.append("proposed")
    return m or ["baseline", "proposed"]


class FactLookup:
    def __init__(self, registry: dict):
        self.facts = {f["id"]: f for f in registry["facts"]}

    def _have(self, ids: list[str]) -> list[str]:
        return [i for i in ids if i in self.facts]

    def _dataset_facts(self, subset: str, measure: str, methods: list[str]) -> list[str]:
        b = f"bench.{subset}"
        if measure in ("cer", "wer"):
            return self._have([f"{b}.{measure}.{m}" for m in methods])
        if measure == "exact":
            return self._have([f"{b}.exact.{m}" for m in methods] + [f"{b}.exact_rate.{m}" for m in methods] + [f"{b}.n_eligible"])
        if measure == "value_exact":
            ids = self._have([f"{b}.value_exact.{m}" for m in methods] + [f"{b}.value_exact.n"])
            return ids or self._dataset_facts(subset, "exact", methods)
        if measure == "size":
            return self._have([f"{b}.n_eligible", f"{b}.blank_fields"])
        if measure == "improvements":
            return self._have([f"bench.improvements.{subset}.exact_improvements", f"bench.improvements.{subset}.exact_regressions"])
        if measure == "interval":
            s = f"stats.{subset}"
            return self._have([f"{s}.cer_delta", f"{s}.cer_delta_ci95_low", f"{s}.cer_delta_ci95_high", f"{s}.n_items"])
        return []

    def _group_facts(self, group: str, measure: str, methods: list[str]) -> list[str]:
        if group == "ALL_GENUINE":
            s = "stats.ALL_GENUINE"
            if measure in ("interval", "cer"):
                return self._have([f"{s}.cer_delta", f"{s}.cer_delta_ci95_low", f"{s}.cer_delta_ci95_high", f"{s}.n_items"])
            if measure in ("exact", "improvements"):
                return self._have([f"{s}.exact_mcnemar.improved", f"{s}.exact_mcnemar.regressed", f"{s}.exact_delta", f"{s}.n_items"])
            if measure == "size":
                return self._have(["test.genuine_eligible"])
            return []
        p = f"bench.pairs.{group}"
        ids: list[str] = []
        for m in methods:
            if measure == "decisions":
                ids += [f"{p}.{m}.decisions.{d}" for d in ("accept", "flag", "review")] + [f"{p}.{m}.n_eligible", f"{p}.{m}.unresolved"]
            elif measure == "review_rate":
                ids += [f"{p}.{m}.review_rate", f"{p}.{m}.n_eligible"]
            elif measure == "mismatch_accept":
                ids += [f"{p}.{m}.confusion.mismatch_to_accept", f"{p}.{m}.incorrect_acceptance_rate", f"{p}.{m}.n_eligible"]
            elif measure == "size":
                ids += [f"{p}.{m}.n_eligible", f"{p}.{m}.unresolved"]
        return self._have(ids)

    def lookup(self, question: str) -> FactResult:
        text = " " + question.lower().replace("’", "'") + " "
        result = FactResult()
        numeric = bool(NUMERIC_INTENT.search(text))

        subsets, rest = _find_phrases(text, SUBSET_ALIASES)
        groups, rest = _find_phrases(rest, GROUP_ALIASES)
        measures = [name for name, pattern in MEASURES if re.search(pattern, text)]
        methods = _methods(text)
        vague = [w for w in VAGUE_SUBSETS if re.search(rf"\b{w}\b", rest)] if not (subsets or groups) else []
        result.slots = {"subsets": subsets, "groups": groups, "measures": measures, "methods": methods, "vague": vague}

        ids: list[str] = []
        concept_hit = False
        for pattern, fact_ids, exact in CONCEPTS:
            if re.search(pattern, text):
                ids += self._have(fact_ids)
                result.concept_facts += [i for i in self._have(fact_ids) if i not in result.concept_facts]
                result.exact = result.exact or exact
                concept_hit = True

        bench_measures = [m for m in measures if m != "accuracy"]
        if "accuracy" in measures and not (set(bench_measures) - {"size"}):
            result.ambiguity = {"slot": "measure", "reason": "'accuracy' is not one measure here",
                                "candidates": ["cer", "wer", "exact", "value_exact"]}
        if subsets or groups:
            for s in subsets:
                for m in bench_measures:
                    if m in DATASET_MEASURES:
                        ids += self._dataset_facts(s, m, methods)
            for g in groups:
                for m in bench_measures or (["decisions"] if g != "ALL_GENUINE" else ["interval"]):
                    ids += self._group_facts(g, m, methods)
            if bench_measures:
                result.exact = True
        elif bench_measures and (numeric or {"mismatch_accept", "decisions", "review_rate"} & set(bench_measures)):
            pair_m = [m for m in bench_measures if m in PAIR_MEASURES - {"size"}]
            data_m = [m for m in bench_measures if m in DATASET_MEASURES]
            if pair_m:
                # Two pair groups at most: enumerate both rather than choosing one.
                for g in ("gnhk_pairs_genuine_constructed", "syn_all_SYNTHETIC"):
                    for m in pair_m:
                        ids += self._group_facts(g, m, methods)
                result.exact = True
            elif data_m and not result.ambiguity and not concept_hit:
                candidates = sorted({c for w in vague for c in VAGUE_SUBSETS[w]}) or sorted(SUBSET_ALIASES)
                if len(candidates) <= 2:
                    for s in candidates:
                        for m in data_m:
                            ids += self._dataset_facts(s, m, methods)
                    result.exact = True
                else:
                    result.ambiguity = {"slot": "subset", "reason": "the measure differs by evaluation subset",
                                        "candidates": candidates}
        elif vague and "accuracy" in measures and result.ambiguity:
            result.ambiguity["subset_candidates"] = sorted({c for w in vague for c in VAGUE_SUBSETS[w]})

        seen = set()
        result.facts = [i for i in ids if not (i in seen or seen.add(i))]
        if result.ambiguity:
            result.exact = False
        return result

    def fact(self, fid: str) -> dict:
        return self.facts[fid]
