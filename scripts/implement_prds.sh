#!/usr/bin/env bash
set -euo pipefail

mkdir -p output/reports schemas docs prds plans

schema="./schemas/milestone_report.schema.json"

while IFS= read -r prd; do
  base="$(basename "$prd" .md)"
  prompt=$(cat <<PROMPT
Read $prd.
Implement exactly what it requires.
If you make ANY assumption: update docs/ASSUMPTIONS.md with Assumption, Reason, Impact, To confirm, Date.
Update PROGRESS.md with PASS/FAIL and evidence + link to output/reports/${base}.json.
Run: make verify.
If make verify fails: fix until it passes.
Do not move to the next PRD until DONE.
PROMPT
)

  codex exec --full-auto --skip-git-repo-check --output-schema "$schema" \
    -o "output/reports/${base}.json" \
    "$prompt"

  if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    git add -A
    git commit -m "Implement ${base}" || true
  fi
done < <(find prds -maxdepth 1 -type f -name '[1-9]*-*.md' | sort -V)

echo "Done. See output/reports and PROGRESS.md."
