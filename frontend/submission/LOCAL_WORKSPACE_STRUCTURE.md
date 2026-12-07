# Local workspace: folders kept off GitHub

The project ran from a working folder that has more in it than this repository. The folders below were used
throughout the project but are deliberately not committed (see the root `.gitignore`). This file records their
structure, sizes and sources so the full workspace can be seen and rebuilt. Recorded on 7 Dec 2026 from the team's
machine; nothing in it was changed.

| Folder | What it is | Why it is not on GitHub | How to get it |
|---|---|---|---|
| `models/` | The LoGo-HTR downstream checkpoint used for all inference (no training was done) | 50 MB of model weights; the repository refuses weights and files over 5 MB | `scripts/setup_env.py` downloads it from https://huggingface.co/Shree10/LoGo-HTR (revision `64439ca9edfbf58e3007c2bb6af17559bcf2d29e`) and checks the SHA-256 below |
| `third_party/LoGoHTR/` | Upstream LoGoHTR code (MIT), unmodified, used to load the checkpoint | Cloned at a pinned commit rather than copied in | `scripts/setup_env.py` clones https://github.com/shreemitra/LoGoHTR at commit `9eaea5fe52e908ebf3b625ca4c05da3d1905a6af` |
| `research/` | The course deliverable guidelines and the reference paper (Mitra et al., WACV 2026) | Not student work; kept in the team's private handover archive | Course page and the paper's publisher |
| `.venv/` | Python 3.11.9 virtual environment (51 pinned packages) | Generated; machine-specific | `scripts/setup_env.py` from `requirements-*.txt` |
| `.cache/`, `.pytest_cache/`, `__pycache__/` | Output of the last live API check (16/16 passed) and test/interpreter caches | Generated | Rerun the checks and tests |

Also kept local and not listed in detail: the raw downloaded dataset archives (`cvl-strings-*.zip`, `*.parquet`,
the GNHK cache; re-downloadable from their public sources), the private handover archive, an API key file,
and frontend working data (`frontend/.demo-data/`, `frontend/recordings/`, build output). The evaluation and
stress-test dataset is submitted separately as `ChequeVerify_dataset.zip`.

## `models/`

```
models/
└── logo_htr/
    └── Downstream_Full_Model_Best.ckpt  (49.6 MB, SHA-256 25db3a51f70a08cd5cbbf88409470bc4b37821aff95bc5ee6ab89e1e4298c432)
```

## `third_party/`

```
third_party/
└── LoGoHTR/
    ├── comer/
    │   ├── datamodule/
    │   │   ├── __init__.py  (192 B)
    │   │   ├── datamodule.py  (7.1 KB)
    │   │   ├── dataset.py  (921 B)
    │   │   ├── dictionary.txt  (283 B)
    │   │   ├── IAM_Dict.txt  (237 B)
    │   │   ├── RIMES_Dictionary.txt  (313 B)
    │   │   ├── SSL_HWD_Dict.txt  (287 B)
    │   │   ├── transforms.py  (1.7 KB)
    │   │   └── vocab.py  (1.3 KB)
    │   ├── model/
    │   │   ├── transformer/
    │   │   │   ├── __init__.py  (0 B)
    │   │   │   ├── arm.py  (2.8 KB)
    │   │   │   ├── attention.py  (14.7 KB)
    │   │   │   └── transformer_decoder.py  (4.3 KB)
    │   │   ├── __init__.py  (0 B)
    │   │   ├── comer.py  (2.5 KB)
    │   │   ├── decoder.py  (3.9 KB)
    │   │   ├── encoder.py  (6.3 KB)
    │   │   └── pos_enc.py  (6.9 KB)
    │   ├── utils/
    │   │   ├── __init__.py  (0 B)
    │   │   ├── beam_search.py  (8.1 KB)
    │   │   ├── generation_utils.py  (8.4 KB)
    │   │   └── utils.py  (4.4 KB)
    │   ├── __init__.py  (0 B)
    │   └── lit_comer.py  (4.6 KB)
    ├── scripts/
    │   └── test/
    │       ├── eval.sh  (815 B)
    │       ├── extract_wrr.py  (711 B)
    │       └── test.py  (792 B)
    ├── .gitignore  (1.6 KB)
    ├── BarlowTwins.py  (1.1 KB)
    ├── config.yaml  (1.0 KB)
    ├── DataModule.py  (2.2 KB)
    ├── LICENSE  (1.1 KB)
    ├── Model.py  (6.0 KB)
    ├── pre_training.py  (6.3 KB)
    ├── README.md  (2.5 KB)
    ├── requirements.txt  (292 B)
    ├── setup.cfg  (845 B)
    ├── setup.py  (593 B)
    ├── train.py  (385 B)
    └── utils.py  (5.5 KB)
```

Not listed: 48 files in `.git/` and `__pycache__/` (the upstream clone's history and Python bytecode caches).

## `research/`

```
research/
├── guidlines/
│   ├── guidelines.md  (8.7 KB)
│   └── Project Deliverables & Submission Guidelines - Computer Vision Fall 2026 AI&DS.pdf  (106.9 KB)
└── paper2/
    ├── paper2.md  (56.5 KB)
    └── paper2.pdf  (1.7 MB)
```
