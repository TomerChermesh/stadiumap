#!/usr/bin/env bash
# Typecheck the whole frontend, lint only changed files. Exits non-zero on any failure.
set -uo pipefail

GIT=""
for candidate in $(type -ap git); do
  if "$candidate" --version >/dev/null 2>&1; then GIT="$candidate"; break; fi
done
[ -n "$GIT" ] || { echo "== no working git binary found"; exit 1; }

ROOT="$("$GIT" rev-parse --show-toplevel)" || exit 1
cd "$ROOT"

TRACKED=$("$GIT" diff --name-only HEAD) || { echo "== git diff failed"; exit 1; }
UNTRACKED=$("$GIT" ls-files --others --exclude-standard) || { echo "== git ls-files failed"; exit 1; }
CHANGED=$(printf '%s\n%s\n' "$TRACKED" "$UNTRACKED" | sort -u | while read -r f; do [ -n "$f" ] && [ -f "$f" ] && echo "$f"; done)

if [ -z "$CHANGED" ]; then
  echo "== nothing changed"
  exit 0
fi
FE_FILES=$(echo "$CHANGED" | grep -E '^frontend/src/.*\.(ts|tsx|js|jsx)$' | sed 's|^frontend/||' || true)
PY_FILES=$(echo "$CHANGED" | grep -E '^backend/.*\.py$' || true)

status=0

if echo "$CHANGED" | grep -q '^frontend/'; then
  echo "== frontend: typecheck"
  (cd frontend && npx tsc -p . --noEmit) || status=1
fi

if [ -n "$FE_FILES" ]; then
  echo "== frontend: eslint (changed files)"
  # shellcheck disable=SC2086
  (cd frontend && npx eslint --no-eslintrc -c node_modules/eslint-config-react-app/index.js $FE_FILES) || status=1
fi

if [ -n "$PY_FILES" ]; then
  echo "== backend: ruff (bugs only) + compile"
  # shellcheck disable=SC2086
  ruff check --select F,E9 $PY_FILES || status=1
  # shellcheck disable=SC2086
  python3 -m py_compile $PY_FILES || status=1
fi

[ $status -eq 0 ] && echo "== all checks passed" || echo "== checks FAILED"
exit $status
