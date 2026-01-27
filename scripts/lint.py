#!/usr/bin/env python3
from __future__ import annotations

import sys
from pathlib import Path
from typing import List, Optional

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT))

from tools.verify_tools import lint_paths  # noqa: E402


def main(argv: Optional[List[str]] = None) -> int:
    args = argv if argv is not None else sys.argv[1:]
    if not args:
        args = ["."]
    issues = lint_paths(args)
    if issues:
        print("Lint failed:")
        for issue in issues:
            print(f"- {issue}")
        return 1
    print("Lint passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
