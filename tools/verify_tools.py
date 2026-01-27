from __future__ import annotations

import argparse
import json
import os
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable, List, Optional

REPO_ROOT = Path(__file__).resolve().parents[1]
CONFIG_PATH = REPO_ROOT / "tools" / "lint_config.json"


@dataclass(frozen=True)
class LintConfig:
    include_extensions: set[str]
    include_filenames: set[str]
    exclude_dirs: set[str]
    rules: dict[str, bool]


def load_config() -> LintConfig:
    if not CONFIG_PATH.exists():
        raise FileNotFoundError(f"Missing lint config: {CONFIG_PATH}")
    with CONFIG_PATH.open("r", encoding="utf-8") as handle:
        raw = json.load(handle)
    return LintConfig(
        include_extensions=set(raw.get("include_extensions", [])),
        include_filenames=set(raw.get("include_filenames", [])),
        exclude_dirs=set(raw.get("exclude_dirs", [])),
        rules=raw.get("rules", {}),
    )


def _should_include(path: Path, config: LintConfig) -> bool:
    if path.name in config.include_filenames:
        return True
    return path.suffix in config.include_extensions


def iter_text_files(paths: Iterable[str]) -> Iterable[Path]:
    config = load_config()
    for raw_path in paths:
        path = Path(raw_path)
        if path.is_dir():
            for root, dirs, files in os.walk(path):
                dirs[:] = [d for d in dirs if d not in config.exclude_dirs]
                for name in files:
                    file_path = Path(root) / name
                    if _should_include(file_path, config):
                        yield file_path
        elif path.is_file() and _should_include(path, config):
            yield path


def _read_text(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def lint_file(path: Path, config: LintConfig) -> List[str]:
    issues: List[str] = []
    try:
        text = _read_text(path)
    except UnicodeDecodeError:
        return [f"{path}: non-utf8 file skipped"]

    if config.rules.get("trailing_whitespace", False):
        for line_no, line in enumerate(text.splitlines(), start=1):
            if line.rstrip(" \t") != line:
                issues.append(f"{path}:{line_no}: trailing whitespace")

    if config.rules.get("final_newline", False):
        if text and not text.endswith("\n"):
            issues.append(f"{path}: missing final newline")

    if config.rules.get("json_valid", False) and path.suffix == ".json":
        try:
            json.loads(text)
        except json.JSONDecodeError as exc:
            issues.append(f"{path}: invalid json ({exc})")

    return issues


def lint_paths(paths: Iterable[str]) -> List[str]:
    config = load_config()
    issues: List[str] = []
    for path in iter_text_files(paths):
        issues.extend(lint_file(path, config))
    return issues


def format_text(text: str, ensure_final_newline: bool) -> str:
    lines = text.splitlines()
    stripped = [line.rstrip(" \t") for line in lines]
    formatted = "\n".join(stripped)
    if ensure_final_newline:
        formatted += "\n" if formatted else ""
    return formatted


def format_paths(paths: Iterable[str], check_only: bool) -> List[Path]:
    config = load_config()
    changed: List[Path] = []
    for path in iter_text_files(paths):
        try:
            text = _read_text(path)
        except UnicodeDecodeError:
            continue
        formatted = format_text(text, config.rules.get("final_newline", False))
        if formatted != text:
            changed.append(path)
            if not check_only:
                path.write_text(formatted, encoding="utf-8")
    return changed


def parse_args(argv: Optional[List[str]] = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Shared verify tooling utilities")
    parser.add_argument("paths", nargs="*", default=["."], help="Files or directories")
    return parser.parse_args(argv)


def main(argv: Optional[List[str]] = None) -> int:
    args = parse_args(argv)
    issues = lint_paths(args.paths)
    if issues:
        print("Found lint issues:")
        for issue in issues:
            print(f"- {issue}")
        return 1
    print("Lint passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
