/**
 * Pip's action allowlist for the browser. Generated from frontend/assistant/actions/actions.json
 * (tests/pip-actions.test.ts fails if they differ). Pip only proposes these; the user clicks; nothing
 * here can upload, run recognition, export, clear data or execute script.
 */
export const PIP_ROUTES = {
  "home": {
    "path": "/",
    "title": "Introduction",
    "query": []
  },
  "dashboard": {
    "path": "/dashboard",
    "title": "Dashboard",
    "query": []
  },
  "verify": {
    "path": "/verify",
    "title": "Cheque verification",
    "query": [
      "example"
    ]
  },
  "recognize": {
    "path": "/recognize",
    "title": "Amount recognition",
    "query": [
      "example",
      "sample",
      "upload"
    ]
  },
  "benchmarks": {
    "path": "/benchmarks",
    "title": "Research benchmarks",
    "query": []
  }
} as const;
export const PIP_TARGETS: Record<string, { routes: string[]; purpose: string; sensitive?: string }> = {
  "header.recheck": {
    "routes": [
      "*"
    ],
    "purpose": "Recheck backend and model status"
  },
  "nav.sidebar-toggle": {
    "routes": [
      "*"
    ],
    "purpose": "Collapse or expand the sidebar"
  },
  "nav.mobile-menu": {
    "routes": [
      "*"
    ],
    "purpose": "Open the page list on narrow screens"
  },
  "dashboard.kpis": {
    "routes": [
      "dashboard"
    ],
    "purpose": "This tab's live request counts"
  },
  "dashboard.verify": {
    "routes": [
      "dashboard"
    ],
    "purpose": "Go to cheque verification"
  },
  "dashboard.recognise": {
    "routes": [
      "dashboard"
    ],
    "purpose": "Go to amount recognition"
  },
  "dashboard.check-connection": {
    "routes": [
      "dashboard"
    ],
    "purpose": "Recheck the engine"
  },
  "dashboard.activity": {
    "routes": [
      "dashboard"
    ],
    "purpose": "This tab's recent live requests"
  },
  "dashboard.export": {
    "routes": [
      "dashboard"
    ],
    "purpose": "Where to export; Pip never exports",
    "sensitive": "export"
  },
  "dashboard.clear": {
    "routes": [
      "dashboard"
    ],
    "purpose": "Where to clear history; Pip never clears",
    "sensitive": "delete"
  },
  "dashboard.research": {
    "routes": [
      "dashboard"
    ],
    "purpose": "Frozen research snapshot"
  },
  "lab.view-tabs": {
    "routes": [
      "verify",
      "recognize"
    ],
    "purpose": "Switch between Live lab and Archived comparisons"
  },
  "lab.input-source": {
    "routes": [
      "verify",
      "recognize"
    ],
    "purpose": "Choose how to provide the input"
  },
  "lab.mode": {
    "routes": [
      "verify",
      "recognize"
    ],
    "purpose": "Choose Baseline, ATHN or both"
  },
  "lab.result": {
    "routes": [
      "verify",
      "recognize"
    ],
    "purpose": "The live result"
  },
  "verify.steps": {
    "routes": [
      "verify"
    ],
    "purpose": "Progress through upload, boxes and compare"
  },
  "verify.upload": {
    "routes": [
      "verify"
    ],
    "purpose": "Where to choose a cheque image; Pip never uploads",
    "sensitive": "upload"
  },
  "verify.box-toggle": {
    "routes": [
      "verify"
    ],
    "purpose": "Choose the figures or words box"
  },
  "verify.zoom": {
    "routes": [
      "verify"
    ],
    "purpose": "Zoom to place small boxes"
  },
  "verify.suggest": {
    "routes": [
      "verify"
    ],
    "purpose": "Suggest both boxes again from the layout and the ink"
  },
  "verify.sample": {
    "routes": [
      "verify"
    ],
    "purpose": "Choose a recorded sheet"
  },
  "verify.run": {
    "routes": [
      "verify"
    ],
    "purpose": "Where to start a comparison; Pip never starts it",
    "sensitive": "run_inference"
  },
  "recognize.sample": {
    "routes": [
      "recognize"
    ],
    "purpose": "Choose a development sample"
  },
  "recognize.field-type": {
    "routes": [
      "recognize"
    ],
    "purpose": "Figures or words grammar"
  },
  "recognize.run": {
    "routes": [
      "recognize"
    ],
    "purpose": "Where to start recognition; Pip never starts it",
    "sensitive": "run_inference"
  },
  "recognize.compare-summary": {
    "routes": [
      "recognize"
    ],
    "purpose": "Summary of both methods (after a compare run)"
  },
  "benchmarks.tabs": {
    "routes": [
      "benchmarks"
    ],
    "purpose": "The four research tabs"
  },
  "benchmarks.refresh": {
    "routes": [
      "benchmarks"
    ],
    "purpose": "Reload the saved metrics file from the backend"
  },
  "benchmarks.measure": {
    "routes": [
      "benchmarks"
    ],
    "purpose": "CER, WER or exact rate"
  },
  "benchmarks.subset-source": {
    "routes": [
      "benchmarks"
    ],
    "purpose": "Genuine or synthetic subsets"
  },
  "benchmarks.pair-source": {
    "routes": [
      "benchmarks"
    ],
    "purpose": "Genuine or synthetic pairs"
  },
  "benchmarks.pair-method": {
    "routes": [
      "benchmarks"
    ],
    "purpose": "Baseline or ATHN decisions"
  },
  "benchmarks.matrix-key": {
    "routes": [
      "benchmarks"
    ],
    "purpose": "What the matrix colours mean"
  },
  "benchmarks.limitations": {
    "routes": [
      "benchmarks"
    ],
    "purpose": "The research limitations"
  }
};
export const PIP_DRAWERS: Record<string, string> = {
  "samples": "dashboard",
  "activity": "dashboard",
  "provenance": "dashboard",
  "sample-library": "recognize"
};
export const PIP_TOURS: Record<string, { route: string; title: string; steps: string[] }> = {
  "verify-full-cheque": {
    "route": "verify",
    "title": "Verify a full cheque",
    "steps": [
      "lab.input-source",
      "verify.upload",
      "verify.box-toggle",
      "verify.zoom",
      "lab.mode",
      "verify.run",
      "lab.result"
    ]
  },
  "recognize-compare": {
    "route": "recognize",
    "title": "Compare Baseline and ATHN on one crop",
    "steps": [
      "recognize.sample",
      "lab.mode",
      "recognize.run",
      "recognize.compare-summary"
    ]
  },
  "read-benchmarks": {
    "route": "benchmarks",
    "title": "Read the research results",
    "steps": [
      "benchmarks.tabs",
      "benchmarks.measure",
      "benchmarks.subset-source",
      "benchmarks.limitations"
    ]
  }
};
