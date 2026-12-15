---
name: commit-push
description: Runs typecheck and lint on the current changes, then commits and pushes them with a short, factual commit message. Use when the user asks to commit, push, commit-push, or ship the current changes.
disable-model-invocation: true
---

# Commit & Push

## 1. Run checks

```bash
bash .cursor/skills/commit-push/scripts/check.sh
```

It detects what applies to the changed files: for every JS/TS project (any folder with `package.json`) that has changes it runs the `typecheck` script or `tsc`, and ESLint on changed files if ESLint is installed and configured; for changed Python files anywhere it runs `ruff --select F,E9` (if installed) + `py_compile`. It prints what it skipped and why.

- If it fails: fix the errors in the code, rerun, and only continue when it passes. ESLint warnings don't block.
- If a failure is in code unrelated to the change and the fix is not obvious, stop and ask the user.
- If it prints `NO CHECKS RAN`, nothing was verified: run the project's build (e.g. `npm run build`) if there is one, and tell the user no automated checks applied.
- Mention anything listed under `skipped` in the final report.

## 2. Review what goes in

```bash
git status --short
git diff HEAD --stat
```

- Never commit secrets or local files: `.env`, `venv/`, `.venv/`, `node_modules/`, `build/`, `dist/`, `.DS_Store`, `.idea/`.
- Stage with `git add -A`, then unstage anything from the list above if it slipped in.

## 3. Write the commit message

Read `git diff --cached` and describe what actually changed, in a few words.

Rules:
- One line, imperative, ~4–10 words, max ~60 chars. Lowercase start is fine.
- Say what changed for the app, not how you worked on it.
- No ticket/issue IDs, hashes, dates, emojis, prefixes like `feat:`/`chore:`, or filler ("various fixes", "updates", "wip", "misc").
- No mention of AI, agents, or tooling.
- If the change covers several unrelated things, name the 2–3 main ones joined with commas.

Good:
```
add buy-me-a-coffee button to sidebar
show podium inside scores card
always show gambler and tax season cards
fix tie display in transfer highlights, add clear cache
```

Bad:
```
feat(ui): FPL-123 updates            # prefix, id, vague
WIP various fixes                     # filler
Refactored GwSummary.tsx per request  # how, not what
```

Commit with a HEREDOC:

```bash
git commit -m "$(cat <<'EOF'
<message>
EOF
)"
```

Don't add `--no-verify` and don't amend existing commits.

## 4. Push

```bash
git push
```

If there's no upstream, use `git push -u origin HEAD`. If the push is rejected because the remote is ahead, run `git pull --rebase` and push again; if the rebase conflicts, stop and ask the user. Never force-push.

## 5. Report

Tell the user the commit message, the branch, and that checks passed (mention any ESLint warnings briefly).
