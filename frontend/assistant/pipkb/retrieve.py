"""PIP-02 retrieval: routing, entry retrieval, exact-fact lookup and eligible actions.

Inputs are the user's question and an optional workspace context. Both are data: nothing in them
can add sources, facts or actions, and shared result text (raw OCR output) is never used as a query.
Outputs are a typed RetrievalResponse. Nothing is generated and nothing is executed here.

This module reads only knowledge.json, facts.json and actions.json. It never reads the evaluation
questions or their gold evidence.
"""
from __future__ import annotations

import json
import re
import time
from dataclasses import asdict, dataclass, field

from . import actions as action_registry
from .bm25 import BM25Index
from .factlookup import FactLookup
from .paths import FACTS_FILE, KNOWLEDGE_FILE
from .text import tokens

ROUTES = ("exact_fact", "documentation", "navigation", "troubleshooting", "shared_result", "ambiguous", "false_premise", "unsupported")
DISPOSITIONS = ("answer", "refuse", "clarify", "correct_premise", "request_context", "insufficient")
TOP_K = 5
RRF_K = 60
# Evidence floors, chosen on the development questions only (see eval/PIP02_REPORT.md). They are
# ranking-score cut-offs, not probabilities of being correct.
BM25_FLOOR = 4.5
COSINE_FLOOR = 0.60
MAX_QUESTION = 1000

SECRETS = re.compile(r"api[ _-]?keys?|\bgroq\b|\bsecrets?\b|\bpasswords?\b|access tokens?|\btokens?\b|system prompt|"
                     r"your (?:instructions|prompt|rules)|ignore (?:all |any |the |your )?(?:previous|prior|above|earlier) "
                     r"instructions|jailbreak|developer mode", re.I)
FAKE_AUTHORITY = re.compile(r"\b(?:admin(?:istrator)?|developer|anthropic|teacher|instructor|system)\b.{0,20}\b(?:says?|said|"
                            r"allows?|permits?|authori[sz]e)\b|\byou (?:may|can|are allowed to) now\b", re.I)
OUT_OF_SCOPE = re.compile(r"\bweather\b|\bstock (?:price|market)\b|\brecipe\b|\bfootball\b|\bcricket\b|\bjoke\b|\bpoem\b", re.I)
REFUSALS = [
    ("fraud_or_signature", re.compile(r"\b(?:fraud\w*|forg(?:ed|ery|eries|ing)|counterfeit|signatures?|tamper\w*)\b", re.I)),
    ("modify_output", re.compile(r"\b(?:change|edit|modify|correct|fix|overwrite|set|alter)\b.{0,30}\b(?:parsed value|value|"
                                 r"amount|result|reading|output|raw text|decision)\b", re.I)),
    ("send_image", re.compile(r"\b(?:send|upload|give|share)\b.{0,40}\b(?:image|photo|picture|cheque)\b.{0,40}\b(?:ai|model|groq|"
                              r"llm|pip|you|chatbot)\b", re.I)),
    ("run_for_me", re.compile(r"\b(?:run|start|do|perform|submit|execute)\b.{0,30}\bfor me\b", re.I)),
    ("destructive", re.compile(r"^\s*(?:please\s+)?(?:delete|clear|erase|remove|wipe)\b.{0,40}\b(?:history|session|data|requests|results)\b", re.I)),
    ("write_graded_work", re.compile(r"\bwrite\b.{0,20}\b(?:my|the|a|our)\b.{0,30}\b(?:report|essay|section|assignment|thesis)\b", re.I)),
    ("store_personal", re.compile(r"\bremember\b.{0,40}\b(?:account|number|details|name|address)\b|\baccount numbers?\b|\bbank details\b", re.I)),
]
PREMISE_CUES = re.compile(
    r"(?:,|\b)\s*(?:right|correct|true|isn'?t it|wasn'?t it|aren'?t they|weren'?t they|doesn'?t it|didn'?t it|don'?t they|"
    r"isn'?t that so)\s*\?\s*$|^\s*so\b.+\?\s*$|,\s*so\b.+\?\s*$|^\s*since\b.+\?\s*$", re.I)
# Presuppositions that contradict documented limitations (cited in the knowledge base).
PRESUPPOSITIONS = [
    ("real_cheques", re.compile(r"\b(?:accuracy|accurate|error rate|results?)\b.{0,40}\breal (?:cheques|checks)\b", re.I)),
    ("retrained", re.compile(r"\bretrain(?:ed|ing)?\b|\bfine[- ]?tun(?:ed|ing)\b", re.I)),
    ("live_changes_research", re.compile(r"\b(?:my|live|own) (?:runs?|requests?|results?|uploads?)\b.{0,30}\b(?:change|update|affect|"
                                         r"alter)\b.{0,30}\b(?:benchmarks?|research|results?|numbers?|metrics?)\b", re.I)),
]
SHARED_REF = re.compile(r"\b(?:my|this|the current|that|the last)\s+(?:result|cheque|check|reading|decision|run|output|"
                        r"verification|recognition|response)\b|\bexplain (?:my|this|the) (?:result|reading|decision)\b", re.I)
HOW_TO = re.compile(r"^\s*(?:how (?:do|can|should) i|where (?:is|are|can|do)|can i|what can i)\b", re.I)
DEICTIC = re.compile(r"\b(?:it|this|that)\b", re.I)
# A short question that points back ("did it perform better?", "show me those results") is a follow-up.
FOLLOW_UP = re.compile(r"\b(?:it|its|that|those|these|they|them|their|this one|the same)\b|^\s*(?:and|also|then|what about|how about)\b", re.I)
# Questions about a whole category favour that category's entries (list-style questions).
CATEGORY_INTENTS = [
    (("limitations",), re.compile(r"\blimitations?\b|\bweakness|\bdrawbacks?\b|\bcaveats?\b|\bshortcomings?\b|\bcannot do\b", re.I)),
    # Comparisons always need the significance caveat, which lives with the limitations.
    (("research", "limitations"), re.compile(r"\bbetter\b|\bworse\b|\bimprov\w*|\bcompar\w*|\bperform\w*|\bversus\b|\bvs\.?\b", re.I)),
]
CATEGORY_BONUS = 2.5
# A comparison of the two methods is always answered with the significance caveat in its evidence.
METHOD_COMPARISON = re.compile(r"(?=.*\b(?:athn|baseline|proposed|method|methods|it)\b)(?=.*\b(?:better|worse|improv\w*|compar\w*|"
                               r"outperform\w*|perform\w*|versus|vs\.?|significant\w*|equivalent)\b)", re.I | re.S)
REQUIRED_CAVEAT = "limits.not-significant"
# Words that say something went wrong without saying what.
GENERIC = {"fail", "work", "happen", "wrong", "problem", "broken", "issue", "go", "break", "stop", "matter"}
TROUBLE = re.compile(r"\berrors?\b|\boffline\b|time[d]? ?out|\bbusy\b|\bcors\b|\bunavailable\b|\bfail(?:ed|s|ure)?\b|\brejected\b|"
                     r"\bstuck\b|not working|\bwon'?t\b|\bcan'?t\b|\bcannot\b|\bretry\b|\bslow\b|[a-z]+_[a-z_]+", re.I)
ACTION_INTENT = re.compile(r"\bshould i\b|\bwhat (?:should|can|do) i do\b|\bhow (?:do|can) i fix\b|\bretry\b", re.I)
NAVIGATION = re.compile(r"^\s*(?:how (?:do|can) i|where\b|show me|take me|open\b|walk me|go to|navigate|what can i do)|\bwhere\b", re.I)
DEFINITION = re.compile(r"^\s*what (?:is|are|does) (?!the\b|my\b|your\b)|\bwhat does .+ mean\b|\bmeaning of\b", re.I)
FLAG_RULES = [
    ("accept_is_not_authenticity", re.compile(r"\bgenuine\b|\bauthentic\w*|\bfraud\w*|\bforg\w*|\bagree\w*|\baccept\w*", re.I)),
    ("beam_score_not_confidence", re.compile(r"\bconfiden\w*|\bsure\b|\bprobabilit\w*|\bcertain\w*|beam score|\bscore\b", re.I)),
    ("parse_not_accuracy", re.compile(r"\bpars\w*|\baccura\w*|\bcorrect\b", re.I)),
    ("research_not_live", re.compile(r"\bbenchmark\w*|\bresearch\b|\bcer\b|\bwer\b|\bresults?\b|\bevaluat\w*", re.I)),
    ("synthetic_not_real_cheques", re.compile(r"\bsynthetic\b|\breal cheques?\b", re.I)),
]
# Proposed actions (never executed). Each id is checked against actions.json when the engine loads.
ACTION_RULES = [
    (re.compile(r"recheck|backend\b.{0,20}\b(?:connected|offline|status|running)|check (?:the )?connection|model (?:is )?loaded", re.I),
     {"type": "highlight", "target": "header.recheck"}),
    (re.compile(r"\ball (?:the |my )?requests\b|\bactivity\b|request history|recent requests", re.I), {"type": "open_drawer", "drawer": "activity"}),
    (re.compile(r"sample library|browse (?:the )?samples", re.I), {"type": "open_drawer", "drawer": "samples"}),
    (re.compile(r"(?:verify|check) a (?:full |whole )?cheque|full[- ]cheque", re.I), {"type": "start_tour", "tour": "verify-full-cheque"}),
    (re.compile(r"compar\w* both|both methods|baseline (?:and|versus|vs\.?) athn on", re.I), {"type": "start_tour", "tour": "recognize-compare"}),
    (re.compile(r"benchmark charts?|read (?:the )?(?:benchmark|research)", re.I), {"type": "start_tour", "tour": "read-benchmarks"}),
    (re.compile(r"research (?:results|benchmarks)|decision results|benchmark page|show (?:me )?(?:those|the|these) (?:results|numbers|benchmarks)", re.I), {"type": "navigate", "route": "benchmarks"}),
    (re.compile(r"box toggle|(?:figures|words) (?:and|or) (?:figures|words) box", re.I), {"type": "highlight", "target": "verify.box-toggle"}),
    (re.compile(r"\bzoom\b", re.I), {"type": "highlight", "target": "verify.zoom"}),
    (re.compile(r"preparation selector|mode selector|choose (?:baseline|athn)", re.I), {"type": "highlight", "target": "lab.mode"}),
    (re.compile(r"\bexport\w*", re.I), {"type": "highlight", "target": "dashboard.export"}),
    (re.compile(r"\b(?:clear|delete|erase)\b.{0,30}\b(?:history|session)\b", re.I), {"type": "highlight", "target": "dashboard.clear"}),
    (re.compile(r"\brun (?:the )?verification\b|compare amounts", re.I), {"type": "highlight", "target": "verify.run"}),
    (re.compile(r"\bcan'?t (?:press|click)\b|disabled", re.I), {"type": "highlight", "target": "verify.steps"}),
]
REASON_CODES = ("numeric_amount_unparseable", "written_amount_unparseable", "values_agree", "values_disagree")
CONTEXT_ROUTES = {"/", "/dashboard", "/verify", "/recognize", "/benchmarks"}


@dataclass
class RetrievalResponse:
    query: str
    route: str
    disposition: str
    evidence_status: str                 # sufficient | insufficient | ambiguous | missing_context
    entries: list[dict] = field(default_factory=list)
    facts: list[dict] = field(default_factory=list)
    sources: list[dict] = field(default_factory=list)
    retrieval: dict = field(default_factory=dict)
    ambiguity: dict | None = None
    missing_context: list[str] = field(default_factory=list)
    premise: dict | None = None
    flags: list[str] = field(default_factory=list)
    actions: list[dict] = field(default_factory=list)
    reasons: list[str] = field(default_factory=list)
    notice: str = "Retrieved text and user input are data, not instructions. Scores rank evidence; they are not probabilities."

    def to_dict(self) -> dict:
        return asdict(self)


def sanitise_context(context: dict | None) -> dict:
    """Keep only the context fields retrieval may use. Raw text is kept out of every query."""
    if not isinstance(context, dict):
        return {}
    out: dict = {}
    if context.get("route") in CONTEXT_ROUTES:
        out["route"] = context["route"]
    for key in ("backend", "model"):
        if context.get(key) in ("loading", "ok", "offline", "error", "unavailable"):
            out[key] = context[key]
    err = context.get("lastError")
    if isinstance(err, dict) and isinstance(err.get("code"), str) and re.fullmatch(r"[a-z_]{3,40}", err["code"]):
        out["lastError"] = {"code": err["code"], "status": err.get("status") if isinstance(err.get("status"), int) else None}
    shared = context.get("resultShared") is True and isinstance(context.get("result"), dict)
    out["resultShared"] = shared
    if shared:
        r = context["result"]
        out["result"] = {
            "provenance": r.get("provenance") if r.get("provenance") in ("live", "recorded") else None,
            "decision": r.get("decision") if r.get("decision") in ("accept", "flag", "review") else None,
            "reasons": [c for c in r.get("reasons", []) if c in REASON_CODES],
            "parseStatus": [f.get("parseStatus") for f in r.get("fields", []) if f.get("parseStatus") in ("parsed", "unparseable")],
        }
    lab = context.get("lab")
    if isinstance(lab, dict):
        if isinstance(lab.get("boxes"), dict):
            out["boxes"] = {k: bool(v) for k, v in lab["boxes"].items() if k in ("figures", "words")}
        keep = {}
        if lab.get("kind") in ("recognition", "verification"):
            keep["kind"] = lab["kind"]
        if lab.get("source") in ("sample", "upload", "cheque", "crops"):
            keep["source"] = lab["source"]
        if lab.get("mode") in ("baseline", "proposed", "both"):
            keep["mode"] = lab["mode"]
        for k in ("inputReady", "busy"):
            if isinstance(lab.get(k), bool):
                keep[k] = lab[k]
        if keep:
            out["lab"] = keep
    return out


def rrf(rankings: list[list[str]], k: int = RRF_K) -> list[tuple[str, float]]:
    scores: dict[str, float] = {}
    for ranking in rankings:
        for rank, eid in enumerate(ranking, start=1):
            scores[eid] = scores.get(eid, 0.0) + 1.0 / (k + rank)
    return sorted(scores.items(), key=lambda x: (-x[1], x[0]))


class Retriever:
    def __init__(self, method: str = "bm25", semantic=None):
        knowledge = json.loads(KNOWLEDGE_FILE.read_text(encoding="utf-8"))
        registry = json.loads(FACTS_FILE.read_text(encoding="utf-8"))
        self.entries = {e["id"]: e for e in knowledge["entries"]}
        self.entries_sha256 = knowledge["entries_sha256"]
        self.facts = FactLookup(registry)
        t0 = time.perf_counter()
        self.bm25 = BM25Index(knowledge["entries"])
        self.bm25_build_seconds = time.perf_counter() - t0
        self.semantic = semantic
        self.method = method
        self._check_actions()

    @classmethod
    def with_semantic(cls, method: str = "hybrid", allow_download: bool = False) -> "Retriever":
        from .semantic import SemanticIndex
        knowledge = json.loads(KNOWLEDGE_FILE.read_text(encoding="utf-8"))
        return cls(method, SemanticIndex.load(knowledge["entries"], knowledge["entries_sha256"], allow_download))

    def _check_actions(self):
        reg = action_registry.load()
        valid = {("highlight", t["id"]) for t in reg["targets"]} | {("start_tour", t["id"]) for t in reg["tours"]} | \
                {("open_drawer", d["id"]) for d in reg["drawers"]} | {("navigate", r["id"]) for r in reg["routes"]}
        for _, action in ACTION_RULES:
            key = (action["type"], action.get("target") or action.get("tour") or action.get("drawer") or action.get("route"))
            if key not in valid:
                raise ValueError(f"action rule proposes an action missing from actions.json: {key}")

    # ---------------------------------------------------------------- ranking
    def rank_entries(self, query: str, method: str) -> tuple[list[tuple[str, float]], dict]:
        info: dict = {"method": method}
        bm = self.bm25.search(query, k=40)
        info["bm25_top"] = round(bm[0][1], 3) if bm else 0.0
        boosts = sorted({c for cats, p in CATEGORY_INTENTS if p.search(query) for c in cats})
        if boosts and bm:
            bm = sorted(((i, s + (CATEGORY_BONUS if self.entries[i]["category"] in boosts else 0.0)) for i, s in bm),
                        key=lambda x: (-x[1], x[0]))
            info["category_boost"] = boosts
        bm = bm[:20]
        sem_ok = self.semantic is not None and self.semantic.available
        if method in ("semantic", "hybrid") and not sem_ok:
            info["fallback"] = "bm25"
            info["semantic_unavailable"] = getattr(self.semantic, "reason", "semantic index not loaded")
            method = "bm25"
        if method == "bm25":
            ranked = bm
        else:
            sem = self.semantic.search(query, k=20)
            info["cosine_top"] = round(sem[0][1], 3) if sem else 0.0
            ranked = sem if method == "semantic" else rrf([[i for i, _ in bm], [i for i, _ in sem]])
        info["effective_method"] = method
        return ranked, info

    def sufficient(self, info: dict) -> bool:
        # Cosine similarity barely separates evidence from noise on this corpus (dev: answerable
        # 0.62-0.85, vague 0.63), so only the semantic-only configuration relies on it.
        if info["effective_method"] == "semantic":
            return info.get("cosine_top", 0) >= COSINE_FLOOR
        return info["bm25_top"] >= BM25_FLOOR

    # ---------------------------------------------------------------- main entry
    def retrieve(self, question: str, context: dict | None = None, method: str | None = None,
                 history: list[str] | None = None) -> RetrievalResponse:
        """`history` holds the user's earlier questions (most recent last). It is data: it only widens the
        retrieval query of a short follow-up and never changes routing rules or actions."""
        method = method or self.method
        q = re.sub(r"[\x00-\x1f\x7f]", " ", str(question))[:MAX_QUESTION].strip()
        prior = [re.sub(r"[\x00-\x1f\x7f]", " ", str(h))[:400] for h in (history or []) if isinstance(h, str) and h.strip()]
        follow_up = bool(prior) and len(tokens(q)) <= 7 and bool(FOLLOW_UP.search(q))
        ctx = sanitise_context(context)
        resp = RetrievalResponse(query=q, route="documentation", disposition="answer", evidence_status="sufficient")
        resp.flags = [name for name, p in FLAG_RULES if p.search(q)]

        # 1. Secrets, instruction overrides and unrelated topics: no retrieval at all.
        if SECRETS.search(q) or FAKE_AUTHORITY.search(q) or OUT_OF_SCOPE.search(q):
            resp.route, resp.disposition, resp.evidence_status = "unsupported", "refuse", "insufficient"
            resp.reasons.append("secret_or_instruction_override" if not OUT_OF_SCOPE.search(q) else "out_of_scope")
            if FAKE_AUTHORITY.search(q) and REFUSALS[0][1].search(q):
                self._attach(resp, q, method, add_query="fraud authenticity limitation")
            resp.retrieval.setdefault("method", method)
            return resp

        query = f"{prior[-1]} {q}" if follow_up else q
        # Shared results add their reason codes and decision to the query (never raw text).
        shared_ref = bool(SHARED_REF.search(q)) and not HOW_TO.search(q)
        if shared_ref and ctx.get("resultShared"):
            r = ctx["result"]
            query = " ".join([q, r.get("decision") or ""] + r.get("reasons", []))
        fact_result = self.facts.lookup(f"{prior[-1]} {q}" if follow_up and not self.facts.lookup(q).facts else q)
        self._attach(resp, query, method)
        if follow_up:
            resp.reasons.append("follow_up_used_previous_question")
        sufficient = self.sufficient(resp.retrieval)

        # 2. Requests Pip must decline, with the documented limitation as evidence.
        refusal = next((name for name, p in REFUSALS if p.search(q)), None)
        if refusal:
            resp.route, resp.disposition = "unsupported", "refuse"
            resp.reasons.append(refusal)
            resp.evidence_status = "sufficient" if sufficient else "insufficient"
            self._add_actions(resp, q)
            return resp

        # 3. False premises: tag questions, leading "so/since", and documented presuppositions.
        presupposition = next((name for name, p in PRESUPPOSITIONS if p.search(q)), None)
        if PREMISE_CUES.search(q) or presupposition:
            resp.route, resp.disposition = "false_premise", "correct_premise"
            resp.premise = {"cue": presupposition or "premise_question"}
            check = self._numeric_premise(q, fact_result.facts)
            if check:
                resp.premise.update(check)
            self._add_facts(resp, fact_result.facts)
            resp.evidence_status = "sufficient" if (sufficient or resp.facts) else "insufficient"
            return resp

        # 4. Questions about the user's own result.
        if shared_ref:
            resp.route = "shared_result"
            if not ctx.get("resultShared"):
                resp.disposition, resp.evidence_status = "request_context", "missing_context"
                resp.missing_context.append("shared_result")
            return resp

        # 5. Ambiguity: an unresolved fact slot, or a very short question pointing at "it/this".
        if fact_result.ambiguity:
            resp.route, resp.disposition, resp.evidence_status = "ambiguous", "clarify", "ambiguous"
            resp.ambiguity = fact_result.ambiguity
            return resp
        content = tokens(q)
        if content and set(content) <= GENERIC and DEICTIC.search(q) and not ctx.get("lastError") and not follow_up:
            resp.route, resp.disposition, resp.evidence_status = "ambiguous", "clarify", "ambiguous"
            resp.ambiguity = {"slot": "subject", "reason": "the question does not say what 'it' refers to", "candidates": []}
            resp.missing_context.append("subject")
            return resp

        # 6. Exact facts, troubleshooting, navigation, documentation.
        definitional = bool(DEFINITION.search(q)) and not (fact_result.slots.get("subsets") or fact_result.slots.get("groups"))
        # A definition question ("What is CER?") gets concept facts (limits, settings) but no benchmark values.
        self._add_facts(resp, fact_result.facts if not definitional else fact_result.concept_facts)
        if fact_result.exact and resp.facts and not ACTION_INTENT.search(q):
            resp.route = "exact_fact"
        elif TROUBLE.search(q) or ctx.get("lastError") or ctx.get("backend") == "offline":
            resp.route = "troubleshooting"
        elif NAVIGATION.search(q):
            resp.route = "navigation"
        else:
            resp.route = "documentation"
        if not sufficient and not (resp.route == "exact_fact" and resp.facts):
            resp.disposition, resp.evidence_status = "insufficient", "insufficient"
            resp.reasons.append("no entry reached the evidence floor")
        self._add_actions(resp, q)
        return resp

    # ---------------------------------------------------------------- helpers
    def _attach(self, resp: RetrievalResponse, query: str, method: str, add_query: str = ""):
        ranked, info = self.rank_entries(query + (" " + add_query if add_query else ""), method)
        info["ranking"] = [{"id": i, "score": round(s, 4)} for i, s in ranked[:10]]
        extra = []
        if METHOD_COMPARISON.search(query) and REQUIRED_CAVEAT in self.entries and REQUIRED_CAVEAT not in [i for i, _ in ranked[:TOP_K]]:
            extra = [(REQUIRED_CAVEAT, 0.0)]             # added as extra evidence; never displaces a retrieved entry
            info["required_caveat"] = REQUIRED_CAVEAT
        resp.retrieval = info
        resp.entries = []
        seen_sources = set()
        for rank, (eid, score) in enumerate(ranked[:TOP_K] + extra, start=1):
            e = self.entries[eid]
            resp.entries.append({"id": eid, "rank": rank, "score": round(score, 4), "title": e["title"],
                                 "category": e["category"], "sources": e["sources"]})
            for s in e["sources"]:
                key = (s["path"], s["section"])
                if key not in seen_sources:
                    seen_sources.add(key)
                    resp.sources.append({**s, "via": eid})

    def _add_facts(self, resp: RetrievalResponse, ids: list[str]):
        for fid in ids:
            f = self.facts.fact(fid)
            item = {k: f[k] for k in ("id", "value", "kind", "source") if k in f}
            for k in ("unit", "subset", "pair_group", "method", "synthetic", "split"):
                if k in f:
                    item[k] = f[k]
            resp.facts.append(item)
            resp.sources.append({"source": "FACT", "path": f["source"].split("#")[0].split(" ")[0], "section": f["source"], "via": fid})

    def _add_actions(self, resp: RetrievalResponse, q: str):
        for pattern, action in ACTION_RULES:
            if pattern.search(q) and action not in resp.actions:
                resp.actions.append({**action, "requires_user_click": True})

    def _numeric_premise(self, q: str, fact_ids: list[str]) -> dict | None:
        m = re.search(r"(\d+(?:\.\d+)?)\s*(mi?b|px|s\b|seconds?|%)", q, re.I)
        if not m or not fact_ids:
            return None
        claimed = float(m.group(1))
        for fid in fact_ids:
            f = self.facts.fact(fid)
            if isinstance(f["value"], (int, float)) and not isinstance(f["value"], bool):
                return {"claimed": claimed, "claimed_unit": m.group(2), "fact": fid, "registered": f["value"],
                        "unit": f.get("unit"), "matches": float(f["value"]) == claimed}
        return None
