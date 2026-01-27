#!/usr/bin/env python3
from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import List, Optional

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT))

from tools.verify_tools import format_paths  # noqa: E402


def parse_args(argv: Optional[List[str]] = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Format repository files")
    parser.add_argument("paths", nargs="*", default=["."], help="Files or directories")
    parser.add_argument("--check", action="store_true", help="Check formatting without writing")
    return parser.parse_args(argv)


def main(argv: Optional[List[str]] = None) -> int:
    args = parse_args(argv)
    changed = format_paths(args.paths, check_only=args.check)
    if args.check:
        if changed:
            print("Formatting issues found:")
            for path in changed:
                print(f"- {path}")
            return 1
        print("Format check passed.")
        return 0

    if changed:
        print("Formatted files:")
        for path in changed:
            print(f"- {path}")
    else:
        print("No formatting changes needed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
