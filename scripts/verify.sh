#!/usr/bin/env bash
#
# Architecture-overhaul verification gate (plan architecture-overhaul-21e4fe).
#
# Runs the safety net that must stay green after every refactor step:
#   1. Backend pytest suite (route-inventory contract + boot smoke + agents).
#   2. Frontend route-manifest diff vs the committed baseline.
#   3. (Optional) frontend type-check + build when node_modules is installed.
#
# Usage:  bash scripts/verify.sh
# Exit non-zero on the first failing gate.

set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND="$ROOT/claude_chatbot"
FRONTEND="$ROOT/PiSales"
FAIL=0

echo "==> [1/3] Backend test suite"
if [ -x "$BACKEND/.venv/bin/python" ]; then
  ( cd "$BACKEND" && .venv/bin/python -m pytest ) || FAIL=1
else
  echo "    SKIP: $BACKEND/.venv not found (run: uv venv && uv pip install -e '.[dev]')"
fi

echo "==> [2/3] Frontend route-manifest diff"
if command -v node >/dev/null 2>&1; then
  CURRENT="$(cd "$FRONTEND" && node scripts/route-manifest.mjs 2>/dev/null)"
  BASELINE_FILE="$FRONTEND/scripts/baseline-routes.txt"
  if [ -f "$BASELINE_FILE" ]; then
    if ! diff <(echo "$CURRENT") "$BASELINE_FILE" >/dev/null; then
      echo "    ROUTE DRIFT detected:"
      diff <(echo "$CURRENT") "$BASELINE_FILE" | sed 's/^/      /'
      echo "    If intentional: (cd PiSales && node scripts/route-manifest.mjs > scripts/baseline-routes.txt)"
      FAIL=1
    else
      echo "    OK: frontend routes match baseline"
    fi
  else
    echo "    SKIP: no baseline at $BASELINE_FILE"
  fi
else
  echo "    SKIP: node not found"
fi

echo "==> [3/3] Frontend type-check + build (optional)"
if [ -d "$FRONTEND/node_modules" ]; then
  ( cd "$FRONTEND" && npm run type-check && npm run build ) || FAIL=1
else
  echo "    SKIP: $FRONTEND/node_modules not installed (run: cd PiSales && npm ci)"
fi

if [ "$FAIL" -ne 0 ]; then
  echo "==> VERIFY FAILED"
  exit 1
fi
echo "==> VERIFY PASSED"
