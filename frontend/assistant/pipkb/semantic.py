"""Optional semantic retrieval with FastEmbed (BGE-small-en-v1.5, ONNX, CPU).

Embeds the curated knowledge entries only. Vectors are cached in .cache/ (git-ignored) with a
metadata file; the cache is rebuilt whenever the knowledge content, the model or its revision
changes. If fastembed, numpy or the model files are missing, `SemanticIndex.load` returns an index
with `available = False` and a reason, and callers fall back to BM25.
"""
from __future__ import annotations

import hashlib
import json
import os
import time

from .paths import ASSISTANT

MODEL = "BAAI/bge-small-en-v1.5"
MODEL_CACHE = ASSISTANT / ".cache" / "fastembed"
VECTOR_CACHE = ASSISTANT / ".cache" / "embeddings"
QUERY_PREFIX = "Represent this sentence for searching relevant passages: "   # BGE v1.5 retrieval instruction


def entry_document(entry: dict) -> str:
    return f"{entry['title']}. {entry['text']}"


def _model_revision() -> str | None:
    """Snapshot hash of the downloaded model files, if present."""
    for refs in MODEL_CACHE.glob("models--*bge-small-en-v1.5*/refs/main"):
        return f"{refs.parent.parent.name.removeprefix('models--').replace('--', '/')}@{refs.read_text().strip()}"
    return None


class SemanticIndex:
    def __init__(self):
        self.available = False
        self.reason = "not loaded"
        self.ids: list[str] = []
        self.matrix = None
        self.model = None
        self.meta: dict = {}
        self.build_seconds = 0.0
        self.from_cache = False

    @classmethod
    def load(cls, entries: list[dict], entries_sha256: str, allow_download: bool = False) -> "SemanticIndex":
        index = cls()
        try:
            import numpy as np
            from fastembed import TextEmbedding
        except ImportError as e:  # optional dependency
            index.reason = f"semantic dependencies not installed ({e.name}); run with the assistant .venv"
            return index
        if not allow_download:
            os.environ.setdefault("HF_HUB_OFFLINE", "1")
        try:
            t0 = time.perf_counter()
            index.model = TextEmbedding(MODEL, cache_dir=str(MODEL_CACHE), local_files_only=not allow_download)
        except Exception as e:  # missing files, corrupt cache, no network
            index.reason = f"embedding model unavailable: {type(e).__name__}: {str(e)[:160]}"
            return index
        revision = _model_revision()
        docs = [entry_document(e) for e in entries]
        key = hashlib.sha256(json.dumps([MODEL, revision, entries_sha256, docs], ensure_ascii=False).encode()).hexdigest()[:16]
        vec_file, meta_file = VECTOR_CACHE / f"{key}.npy", VECTOR_CACHE / f"{key}.json"
        if vec_file.exists() and meta_file.exists():
            meta = json.loads(meta_file.read_text(encoding="utf-8"))
            if meta.get("ids") == [e["id"] for e in entries] and meta.get("entries_sha256") == entries_sha256:
                index.matrix = np.load(vec_file)
                index.meta, index.from_cache = meta, True
        if index.matrix is None:
            vectors = np.array(list(index.model.embed(docs, batch_size=32)), dtype=np.float32)
            vectors /= np.linalg.norm(vectors, axis=1, keepdims=True)
            VECTOR_CACHE.mkdir(parents=True, exist_ok=True)
            np.save(vec_file, vectors)
            index.meta = {"model": MODEL, "revision": revision, "entries_sha256": entries_sha256,
                          "ids": [e["id"] for e in entries], "dim": int(vectors.shape[1]), "key": key}
            meta_file.write_text(json.dumps(index.meta, indent=1), encoding="utf-8")
            index.matrix = vectors
        index.ids = [e["id"] for e in entries]
        index.build_seconds = time.perf_counter() - t0
        index.available, index.reason = True, "ok"
        return index

    def search(self, query: str, k: int = 10) -> list[tuple[str, float]]:
        import numpy as np
        q = np.array(next(iter(self.model.embed([QUERY_PREFIX + query]))), dtype=np.float32)
        q /= np.linalg.norm(q)
        scores = self.matrix @ q
        order = sorted(range(len(scores)), key=lambda i: (-float(scores[i]), self.ids[i]))[:k]
        return [(self.ids[i], float(scores[i])) for i in order]
