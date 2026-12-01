#!/usr/bin/env python3
"""TRON-AUDIT-01 evidence generator.

Reads Spring controllers and emits a machine-readable endpoint inventory.
Read-only: never modifies application source.
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / "backend" / "backend-spring" / "src" / "main" / "java"

MAPPING_RE = re.compile(
    r"@(Get|Post|Put|Delete|Patch)Mapping\s*\(([^)]*)\)|@(Get|Post|Put|Delete|Patch)Mapping\b"
)
CLASS_REQ_RE = re.compile(r'@RequestMapping\s*\(\s*(?:value\s*=\s*)?"([^"]+)"')


def clean_paths(args: str):
    if not args:
        return [""]
    paths = re.findall(r'"([^"]*)"', args)
    if not paths:
        return [""]
    return paths


def base_path(text: str) -> str:
    m = CLASS_REQ_RE.search(text)
    return m.group(1) if m else ""


def auth_for(text: str) -> str:
    if "@PreAuthorize" in text:
        return "role:ADMIN/OWNER"
    return "authenticated"


rows = []
for f in sorted(SRC.rglob("*Controller.java")):
    text = f.read_text(encoding="utf-8", errors="replace")
    # class-level mapping occurs before the class declaration
    class_idx = re.search(r"public\s+class\s+\w+", text)
    prefix = text[: class_idx.start()] if class_idx else ""
    base = base_path(prefix)
    class_auth = "role:ADMIN/OWNER" if "@PreAuthorize" in prefix else None

    for m in MAPPING_RE.finditer(text):
        verb = (m.group(1) or m.group(3) or "").upper()
        args = m.group(2) or ""
        for p in clean_paths(args):
            full = (base + p).replace("//", "/")
            if not full.startswith("/"):
                full = "/" + full
            line = text[: m.start()].count("\n") + 1
            rows.append(
                {
                    "method": verb,
                    "path": full,
                    "controller": f.stem,
                    "source": str(f.relative_to(ROOT)).replace("\\", "/"),
                    "line": line,
                    "authorization": class_auth or auth_for(args),
                }
            )

# Deduplicate while preserving order
seen = set()
out = []
for r in rows:
    key = (r["method"], r["path"], r["controller"])
    if key in seen:
        continue
    seen.add(key)
    out.append(r)

print(json.dumps(out, indent=2))
print(f"# total={len(out)}", file=__import__("sys").stderr)
