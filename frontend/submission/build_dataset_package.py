"""Build the dataset submission package from the frozen repository (read-only on the repo).
usage: python frontend/submission/build_dataset_package.py [OUT_DIR] [STRESS_DIR]
  (defaults D:/CV_proj/submission_package and <OUT_DIR>/stress_test_split, made by build_stress_images.py)
Copies only the evaluated public/synthetic data, manifests and evaluation-design files; excludes team handwriting,
caches, weights, credentials and dependencies. Writes CHECKSUMS.sha256 and a zip next to the folder."""
import hashlib
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = Path(sys.argv[1] if len(sys.argv) > 1 else "D:/CV_proj/submission_package")
OUT = BASE / "ChequeVerify_dataset"
STRESS = Path(sys.argv[2]) if len(sys.argv) > 2 else BASE / "stress_test_split"

INCLUDE = [  # (source relative to repo, destination relative to package)
    ("data/benchmarks/cvl_numeric", "data/benchmarks/cvl_numeric"),
    ("data/benchmarks/syn_cheques", "data/benchmarks/syn_cheques"),
    ("data/benchmarks/gnhk_pairs", "data/benchmarks/gnhk_pairs"),
    ("data/benchmarks/amount_pairs.json", "data/benchmarks/amount_pairs.json"),
    ("data/benchmarks/duplicate_review.json", "data/benchmarks/duplicate_review.json"),
    ("data/public/gnhk/subset", "data/public/gnhk/subset"),
    ("data/demo", "data/demo"),
    ("artifacts/M4_FINAL", "evaluation_design/M4_FINAL"),
    ("artifacts/M6/EXPERIMENT_PROTOCOL.md", "evaluation_design/M6/EXPERIMENT_PROTOCOL.md"),
    ("artifacts/M6/COMMANDS.md", "evaluation_design/M6/COMMANDS.md"),
    ("artifacts/M6/SUMMARY.json", "evaluation_design/M6/SUMMARY.json"),
    ("artifacts/M6/STRESS_RESULTS.json", "evaluation_design/M6/STRESS_RESULTS.json"),
    ("artifacts/M6/STRESS_METRICS.json", "evaluation_design/M6/STRESS_METRICS.json"),
    ("artifacts/M6/FAILURE_ANALYSIS.md", "evaluation_design/M6/FAILURE_ANALYSIS.md"),
    ("artifacts/M6/DIAGNOSTIC_REPORT.md", "evaluation_design/M6/DIAGNOSTIC_REPORT.md"),
    ("scripts/stress_corrupt.py", "evaluation_design/stress/stress_corrupt.py"),
    ("frontend/submission/DATASET_README.md", "README.md"),
]
FORBIDDEN = ("handwritten_examples", "smoke_samples", "custom", "cache", ".env", ".ckpt", ".pt", ".pth", "node_modules")


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


if OUT.exists():
    sys.exit(f"{OUT} exists; remove it first (the package is never overwritten in place)")
for src, dst in INCLUDE:
    s, d = ROOT / src, OUT / dst
    if s.is_dir():
        shutil.copytree(s, d)
    else:
        d.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(s, d)
if not (STRESS / "manifest.json").is_file():
    sys.exit(f"stress-test split missing: run build_stress_images.py {STRESS} first")
shutil.copytree(STRESS, OUT / "data" / "stress_test_split")
files = sorted(p for p in OUT.rglob("*") if p.is_file())
bad = [str(p.relative_to(OUT)) for p in files if any(f in str(p.relative_to(OUT)).replace("\\", "/") for f in FORBIDDEN)]
if bad:
    sys.exit(f"forbidden content in package: {bad[:5]}")
lines = [f"{sha(p)}  {p.relative_to(OUT).as_posix()}" for p in files]
(OUT / "CHECKSUMS.sha256").write_text("\n".join(lines) + "\n", encoding="utf-8")
zpath = OUT.parent / "ChequeVerify_dataset.zip"
with zipfile.ZipFile(zpath, "x", zipfile.ZIP_DEFLATED) as z:
    for p in sorted(OUT.rglob("*")):
        if p.is_file():
            z.write(p, Path("ChequeVerify_dataset") / p.relative_to(OUT))
size = sum(p.stat().st_size for p in files)
print(f"{len(files)} files, {size / 1e6:.1f} MB -> {OUT}\nzip {zpath.stat().st_size / 1e6:.1f} MB -> {zpath}")
