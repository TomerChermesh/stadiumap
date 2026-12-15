#!/usr/bin/env bash
# Detects which checks apply to the changed files and runs only those:
#   - every JS/TS project (folder with package.json) that has changes: typecheck + ESLint on changed files
#   - changed Python files anywhere: ruff (bugs only) + py_compile
# Exits non-zero on any failure. Says so explicitly when no check applied.
# Written for macOS bash 3.2: no associative arrays or mapfile.
set -uo pipefail

GIT=""
for candidate in $(type -ap git); do
  if "$candidate" --version >/dev/null 2>&1; then GIT="$candidate"; break; fi
done
[ -n "$GIT" ] || { echo "== no working git binary found"; exit 1; }

ROOT="$("$GIT" rev-parse --show-toplevel)" || exit 1
cd "$ROOT"

TRACKED=$("$GIT" diff --name-only HEAD 2>/dev/null || "$GIT" diff --name-only --cached) || { echo "== git diff failed"; exit 1; }
UNTRACKED=$("$GIT" ls-files --others --exclude-standard) || { echo "== git ls-files failed"; exit 1; }
CHANGED=$(printf '%s\n%s\n' "$TRACKED" "$UNTRACKED" | sort -u | while read -r f; do [ -n "$f" ] && [ -f "$f" ] && echo "$f"; done)

if [ -z "$CHANGED" ]; then
  echo "== nothing changed"
  exit 0
fi

status=0
ran=0
skipped=""

note_skip() { skipped="${skipped}  - $1"$'\n'; }

# Finds a tool in the project's node_modules, then the repo root's (hoisted monorepos)
node_bin() {
  if [ -x "$1/node_modules/.bin/$2" ]; then echo "$ROOT/$1/node_modules/.bin/$2"
  elif [ -x "$ROOT/node_modules/.bin/$2" ]; then echo "$ROOT/node_modules/.bin/$2"
  fi
}

has_script() { grep -Eq "\"$2\"[[:space:]]*:" "$1/package.json"; }

# ---------- JS / TS projects ----------
PROJECTS=$(find . -maxdepth 3 -name package.json -not -path '*/node_modules/*' | sed -e 's|/package.json$||' -e 's|^\./||' | sort)

# Deepest project folder that contains the file ("." = repo root)
owner_of() {
  local f="$1" best="" p
  for p in $PROJECTS; do
    if [ "$p" = "." ]; then
      [ -z "$best" ] && best="."
    else
      case "$f" in "$p"/*) [ ${#p} -gt ${#best} ] || [ "$best" = "." ] && best="$p";; esac
    fi
  done
  echo "$best"
}

for p in $PROJECTS; do
  P_FILES=""
  for f in $CHANGED; do
    [ "$(owner_of "$f")" = "$p" ] && P_FILES="${P_FILES}${f}"$'\n'
  done
  [ -n "$P_FILES" ] || continue

  label="$p"; [ "$p" = "." ] && label="(root)"

  if [ ! -d "$p/node_modules" ] && [ ! -d "$ROOT/node_modules" ]; then
    note_skip "$label: node_modules missing – run npm install to enable typecheck/lint"
    continue
  fi

  # Typecheck: prefer the project's own script, else plain tsc
  if has_script "$p" typecheck; then
    echo "== $label: npm run typecheck"
    (cd "$p" && npm run -s typecheck) || status=1
    ran=$((ran + 1))
  elif [ -f "$p/tsconfig.json" ]; then
    TSC=$(node_bin "$p" tsc)
    if [ -n "$TSC" ]; then
      echo "== $label: tsc"
      (cd "$p" && "$TSC" -p . --noEmit) || status=1
      ran=$((ran + 1))
    else
      note_skip "$label: tsconfig.json found but typescript is not installed"
    fi
  fi

  # ESLint on changed source files, only if ESLint is installed and configured
  LINT_FILES=$(echo "$P_FILES" | grep -E '\.(ts|tsx|js|jsx|mjs|cjs)$' | while read -r f; do
    [ -n "$f" ] || continue
    if [ "$p" = "." ]; then echo "$f"; else echo "${f#"$p"/}"; fi
  done)
  if [ -n "$LINT_FILES" ]; then
    ESLINT=$(node_bin "$p" eslint)
    if [ -z "$ESLINT" ]; then
      note_skip "$label: ESLint not installed – lint skipped"
    elif ls "$p"/eslint.config.* "$p"/.eslintrc* >/dev/null 2>&1 || grep -q '"eslintConfig"' "$p/package.json"; then
      echo "== $label: eslint (changed files)"
      # shellcheck disable=SC2086
      (cd "$p" && "$ESLINT" $LINT_FILES) || status=1
      ran=$((ran + 1))
    elif [ -f "$p/node_modules/eslint-config-react-app/index.js" ]; then
      echo "== $label: eslint react-app (changed files)"
      # shellcheck disable=SC2086
      (cd "$p" && "$ESLINT" --no-eslintrc -c node_modules/eslint-config-react-app/index.js $LINT_FILES) || status=1
      ran=$((ran + 1))
    else
      note_skip "$label: ESLint installed but no config found – lint skipped"
    fi
  fi
done

# ---------- Python ----------
PY_FILES=$(echo "$CHANGED" | grep -E '\.py$' || true)
if [ -n "$PY_FILES" ]; then
  if command -v ruff >/dev/null 2>&1; then
    echo "== python: ruff (bugs only)"
    # shellcheck disable=SC2086
    ruff check --select F,E9 $PY_FILES || status=1
    ran=$((ran + 1))
  else
    note_skip "python: ruff not installed – only compile check ran"
  fi
  echo "== python: compile"
  # shellcheck disable=SC2086
  python3 -m py_compile $PY_FILES || status=1
  ran=$((ran + 1))
fi

# ---------- Summary ----------
if [ -n "$skipped" ]; then
  echo "== skipped:"
  printf '%s' "$skipped"
fi

if [ $ran -eq 0 ]; then
  echo "== NO CHECKS RAN – nothing applicable to the changed files (not the same as passing)"
  exit 0
fi

[ $status -eq 0 ] && echo "== all checks passed ($ran ran)" || echo "== checks FAILED"
exit $status
