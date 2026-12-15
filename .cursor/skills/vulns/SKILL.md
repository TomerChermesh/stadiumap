---
name: vulns
description: Scans the current project for security vulnerabilities and react-icons sets that aren't MIT/Apache-2.0 licensed, sorts every finding into four groups by effort and urgency (easy+urgent, easy+not urgent, hard+urgent, hard+not urgent), then asks which groups to fix and keeps fixing in a loop until the user chooses to stop or nothing is left. Use when the user runs /vulns or asks to check the project for vulnerabilities.
disable-model-invocation: true
---

# /vulns – find, group, and fix vulnerabilities

Reply to the user in the language they write in. Group names in Hebrew:

| Group | Hebrew |
|-------|--------|
| Easy + urgent | קל ודחוף לתקן |
| Easy + not urgent | קל ולא דחוף לתקן |
| Hard + urgent | קשה ודחוף לתקן |
| Hard + not urgent | קשה ולא דחוף לתקן |

## Step 0: License rule

The react-icons license policy lives in [react-icons-licenses.mdc](react-icons-licenses.mdc) next to this file. If `.cursor/rules/react-icons-licenses.mdc` is missing in the project or differs from it, copy it there (`mkdir -p .cursor/rules`) so it applies on every future change, and mention it in the report.

## Step 1: Scan

Scan the whole project (not just recent changes). Read code yourself; also run any tool that applies:

- react-icons licenses (per [react-icons-licenses.mdc](react-icons-licenses.mdc)): grep all `from 'react-icons/<set>'` imports and report every set that isn't in the allowed list. Licenses of other dependencies are out of scope.

- Dependencies: `npm audit --json` / `pnpm audit` / `yarn npm audit`, `pip-audit`, `cargo audit`, `go list -m -u all` + govulncheck – whichever matches the lockfiles present. If a tool is missing, note it and continue.
- Secrets: grep for API keys, tokens, private keys, passwords, `.env` files committed or not in `.gitignore`, secrets in client bundles (`VITE_*`, `NEXT_PUBLIC_*`, etc.).
- Code: injection (SQL/NoSQL/command/path), XSS (`dangerouslySetInnerHTML`, `innerHTML`, unescaped templates), unsafe `eval`/`new Function`, SSRF, open redirects, insecure deserialization.
- Auth & access: missing authz checks, IDOR, weak session/JWT handling, missing rate limiting on auth endpoints.
- Web config: CORS, CSP and security headers, cookie flags, `target="_blank"` without `rel="noopener"`, iframe `sandbox`, mixed content, exposed source maps or debug endpoints.
- Infra/config: Dockerfiles running as root, permissive CI tokens, public buckets, default credentials.

Only report real findings with a concrete location. No generic advice, no speculation without evidence.

## Step 2: Classify

For each finding decide:

- **Urgent** – exploitable now with real impact: leaked secrets, auth bypass, injection/XSS reachable from user input, critical/high CVEs in code paths actually used. Otherwise **not urgent** (hardening, defense in depth, low/moderate CVEs, dev-only dependencies).
- Blocked react-icons sets: **urgent** if used in production code and the license demands something the app doesn't do (attribution, share-alike) or is non-permissive; otherwise not urgent. **Easy** if an equivalent icon exists in an allowed set, hard if it needs a design decision.
- **Easy** – small, local, low-risk change (a few lines, config flag, non-breaking dependency bump). **Hard** – touches many files, needs a breaking upgrade, architectural change, data migration, secret rotation outside the repo, or a product decision.

## Step 3: Report

Use this structure, omitting empty groups:

```markdown
## Vulnerability report – <N> findings

### Easy + urgent (<count>)
1. **<short title>** – `path/to/file.ts:42`
   Risk: <one sentence on what an attacker can do>
   Fix: <one sentence on the proposed fix>

### Easy + not urgent (<count>)
...

### Hard + urgent (<count>)
...

### Hard + not urgent (<count>)
...
```

If there are no findings at all, say so, list what was checked, and stop.

## Step 4: Ask which groups to fix

Use the AskQuestion tool with `allow_multiple: true`. Options: one per non-empty group (label includes the count, e.g. "Easy + urgent (3)"), plus a "Finish – stop here" option. Put the easy+urgent group first and mark it "(Recommended)".

If the user picks "Finish", give a short summary of what was fixed and what remains, then stop.

## Step 5: Fix

For each finding in the chosen groups:

1. Apply the fix, matching the surrounding code style.
2. Verify: re-run the relevant audit/check, plus the project's build/typecheck/tests if they exist.
3. If a fix needs something only the user can do (rotate a key in a dashboard, approve a breaking upgrade, choose between behaviors), do not guess – list it as a manual step.

Then report briefly: what was fixed, how it was verified, and any manual steps.

## Step 6: Loop

Re-scan the areas you touched and update the remaining list (fixes can resolve or reveal other findings). If anything remains, show the updated report and go back to Step 4. If nothing remains, say so and stop.
