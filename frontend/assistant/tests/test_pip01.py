"""PIP-01 knowledge-foundation checks. Run from frontend/assistant:
    python -m unittest discover -s tests -t .
Standard library only."""
from __future__ import annotations

import json
import re
import unittest

from pipkb import actions, entries, evalset, facts
from pipkb.paths import ASSISTANT, FACTS_FILE, KNOWLEDGE_FILE, REPO, dump_json, read_json, read_text, sha256_file

REGISTRY = facts.build()
FACTS = {f["id"]: f for f in REGISTRY["facts"]}
KNOWLEDGE = entries.build(REGISTRY)


def fact(fid):
    return FACTS[fid]["value"]


class Sources(unittest.TestCase):
    def test_authoritative_sources_exist_and_frozen_ones_are_unchanged(self):
        manifest = read_json("FROZEN_MANIFEST.json")["files"]
        for s in entries.load_sources().values():
            if s["status"] != "authoritative":
                self.assertTrue(s.get("reason"), f"{s['id']} is {s['status']} without a reason")
                continue
            path = REPO / s["path"]
            self.assertTrue(path.exists(), s["path"])
            if s["frozen"]:
                self.assertEqual(sha256_file(path), manifest[s["path"]], f"{s['path']} differs from FROZEN_MANIFEST.json")

    def test_superseded_material_is_not_cited(self):
        cited = {r["source"] for e in KNOWLEDGE["entries"] for r in e["sources"]}
        excluded = {s["id"] for s in entries.load_sources().values() if s["status"] != "authoritative"}
        self.assertFalse(cited & excluded)


class FactsRegistry(unittest.TestCase):
    def test_committed_registry_matches_a_fresh_extraction(self):
        self.assertEqual(FACTS_FILE.read_text(encoding="utf-8"), dump_json(REGISTRY),
                         "facts.json is stale: run python -m pipkb build")

    def test_every_dataset_value_equals_the_metrics_artifact(self):
        metrics = read_json(facts.METRICS)
        for subset, data in metrics["datasets"].items():
            for measure in ("cer", "wer", "exact_rate"):
                for method in ("baseline", "proposed"):
                    self.assertEqual(fact(f"bench.{subset}.{measure}.{method}"), data[measure][method])
            self.assertEqual(fact(f"bench.{subset}.n_eligible"), data["n_eligible"])

    def test_denominators_are_consistent(self):
        metrics = read_json(facts.METRICS)
        for subset, data in metrics["datasets"].items():
            if "value_exact" in data:
                self.assertEqual(data["value_exact"]["n"], data["n_eligible"], subset)
        for group, methods in metrics["pairs"].items():
            for method, m in methods.items():
                self.assertEqual(sum(m["decisions"].values()), m["n_eligible"] + m["unresolved"], f"{group}/{method}")
                self.assertEqual(sum(m["confusion"].values()), m["n_eligible"], f"{group}/{method}")

    def test_test_split_totals_match_the_evaluation_report(self):
        report = read_text(facts.M8_REPORT)
        self.assertIn(f"{fact('test.entries_total')} entries", report)
        self.assertIn(f"{fact('test.eligible_entries')} entries are recognition-eligible", report)
        self.assertIn(f"The {fact('test.blank_fields')} blank synthetic fields", report)
        self.assertIn(f"{fact('test.pairs_total')} amount pairs", report)
        self.assertIn(f"all {fact('test.pairs_labelled')} labelled pairs", report.replace("Over all", "all"))
        self.assertIn(f"all genuine ({fact('test.genuine_eligible')})", report)

    def test_headline_values_agree_with_the_handover_table(self):
        handover = read_text("HANDOVER.md")
        s6, d1 = "bench.D6_syn_numeric_SYNTHETIC", "bench.D1_gnhk_words_genuine"
        self.assertIn(f"| {fact(s6 + '.value_exact.baseline')}/{fact(s6 + '.value_exact.n')} | "
                      f"{fact(s6 + '.value_exact.proposed')}/{fact(s6 + '.value_exact.n')} |", handover)
        self.assertIn(f"| {fact(d1 + '.exact.baseline')}/{fact(d1 + '.n_eligible')} | "
                      f"{fact(d1 + '.exact.proposed')}/{fact(d1 + '.n_eligible')} |", handover)
        p = "bench.pairs.gnhk_pairs_genuine_constructed"
        decided = [fact(f"{p}.{m}.decisions.accept") + fact(f"{p}.{m}.decisions.flag") for m in ("baseline", "proposed")]
        self.assertIn(f"| {decided[0]}/52 | {decided[1]}/52", handover)
        self.assertEqual(round(fact("stats.ALL_GENUINE.cer_delta"), 3), -0.015)

    def test_method_and_model_facts(self):
        self.assertEqual(read_json(facts.M7_CONFIG)["method_config"]["target"], fact("athn.target"))
        self.assertEqual(fact("model.parameter_count"), 6385537)
        self.assertIn(f"{fact('model.parameter_count'):,}", read_text("HANDOVER.md"))
        self.assertTrue(read_text("HANDOVER.md").count(fact("model.upstream_commit")) >= 1)

    def test_backend_limits_match_the_api_contract(self):
        contract = read_text("API_CONTRACT.md")
        self.assertIn(f"{fact('limits.max_upload_mib')} MiB per file", contract)
        self.assertIn(f"{fact('limits.max_image_side_px')} px on the longest side", contract)
        self.assertIn(f"at least {fact('limits.min_side_px')} px on each side", contract)
        self.assertIn(f"default {int(fact('limits.inference_timeout_s'))} s", contract)
        codes = {c["code"] for c in fact("api.error_codes")}
        for code in re.findall(r"`([a-z_]+)`", contract.split("## Errors")[1].split("## Endpoints")[0]):
            if code.isidentifier() and "_" in code and code not in ("request_id",):
                self.assertIn(code, codes | {"invalid_request", "internal_error"}, code)

    def test_provenance_kinds_stay_separate(self):
        kinds = set(REGISTRY["kinds"])
        self.assertNotIn("live", " ".join(kinds))
        for f in REGISTRY["facts"]:
            self.assertIn(f["kind"], kinds, f["id"])
            if f["id"].startswith("capture."):
                self.assertEqual(f["kind"], "saved_capture")
            if f["id"].startswith(("bench.", "stats.", "test.")):
                self.assertEqual(f.get("split", "test"), "test", f["id"])
            if "subset" in f and f["subset"] in facts.SUBSETS:
                self.assertEqual(f["synthetic"], "SYNTHETIC" in f["subset"], f["id"])


class KnowledgeEntries(unittest.TestCase):
    def test_entries_are_valid(self):
        self.assertEqual(entries.validate(REGISTRY), [])

    def test_committed_knowledge_matches_a_fresh_build(self):
        self.assertEqual(KNOWLEDGE_FILE.read_text(encoding="utf-8"), dump_json(KNOWLEDGE),
                         "knowledge.json is stale: run python -m pipkb build")

    def test_every_category_is_covered(self):
        counts = {c: 0 for c in entries.CATEGORIES}
        for e in KNOWLEDGE["entries"]:
            counts[e["category"]] += 1
        self.assertTrue(all(n >= 3 for n in counts.values()), counts)

    def test_claim_detector_flags_assertions_but_not_stated_limits(self):
        self.assertTrue(entries.forbidden_claims("ChequeVerify detects fraud on any cheque."))
        self.assertTrue(entries.forbidden_claims("The model is 95% confident."))
        self.assertTrue(entries.forbidden_claims("It automatically detects the amount fields."))
        self.assertEqual(entries.forbidden_claims("The project does not detect fraud."), [])
        self.assertEqual(entries.forbidden_claims("Neither the backend nor the workspace automatically finds the fields."), [])

    def test_no_secrets_personal_data_or_images_in_the_knowledge_base(self):
        for path in ASSISTANT.rglob("*"):
            # .venv and .cache are git-ignored local installs (third-party packages, model files).
            if path.is_dir() or {"__pycache__", ".venv", ".cache"} & set(path.relative_to(ASSISTANT).parts) or path.suffix == ".pyc":
                continue
            self.assertNotIn(path.suffix.lower(), {".png", ".jpg", ".jpeg", ".env"}, path)
            if path.suffix in (".json", ".jsonl", ".md"):
                text = path.read_text(encoding="utf-8")
                self.assertIsNone(entries.SECRET.search(text), path)
                self.assertNotIn("data:image/", text, path)
                self.assertIsNone(re.search(r"[\w.+-]+@[\w-]+\.[a-z]{2,}", text), path)


class Actions(unittest.TestCase):
    def test_registry_matches_the_frontend(self):
        self.assertEqual(actions.validate(), [])

    def test_no_action_runs_inference_or_changes_data(self):
        reg = actions.load()
        self.assertTrue(reg["rules"]["requires_user_click"])
        self.assertEqual(set(reg["action_types"]), {"navigate", "highlight", "open_drawer", "start_tour"})


class Evaluation(unittest.TestCase):
    def test_questions_are_valid_and_locked(self):
        self.assertEqual(evalset.validate(REGISTRY, KNOWLEDGE), [])

    def test_split_and_size(self):
        qs = evalset.load()
        self.assertGreaterEqual(len(qs), 132)
        locked = [q for q in qs if q["split"] == "locked"]
        self.assertGreater(len(locked), len(qs) / 2)
        self.assertFalse(any(k in q for q in qs for k in ("score", "passed", "result")))


if __name__ == "__main__":
    unittest.main()
