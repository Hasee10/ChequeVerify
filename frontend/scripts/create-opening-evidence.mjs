import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

// Package only the existing saved research values needed by the introduction.
// This reads a frontend capture; it never evaluates the model or touches TEST.
const publicRoot = new URL("../public/", import.meta.url);
const latest = JSON.parse(readFileSync(new URL("results/latest.json", publicRoot), "utf8"));
const manifest = JSON.parse(readFileSync(new URL(latest.manifest.slice(1), publicRoot), "utf8"));
const record = manifest.records.find(item => item.kind === "saved_research");
if (!record?.response?.startsWith("/results/")) throw new Error("Missing saved research response");
const bytes = readFileSync(new URL(record.response.slice(1), publicRoot));
const source = JSON.parse(bytes);
const ids = ["D6_syn_numeric_SYNTHETIC", "D1_gnhk_words_genuine", "D6_syn_words_SYNTHETIC"];
const result = {
  capture: record.response,
  sha256: createHash("sha256").update(bytes).digest("hex"),
  datasets: Object.fromEntries(ids.map(id => [id, source.datasets[id]])),
};
writeFileSync(new URL("../src/generated/openingEvidence.json", import.meta.url), JSON.stringify(result, null, 2) + "\n");
console.log("Packaged three unchanged saved dataset records for the opening.");
