# Stadiumap - working agreement

Project standards and workflows are in `.cursor/rules/` and `.cursor/skills/`: read and follow them.

## Admin site

Tomer's private admin site (admin.tomerchermesh.com, repo `TomerChermesh/admin`) tracks every app. After any task or idea
for this app, update it in the same session:

- Tasks and ideas live in Cloudflare KV (namespace `admin-state`, binding `STATE`), keys `tasks` and `ideas`. Add new
  ones, close finished tasks (`done: { at, by: 'Claude' }`, `queued: false`) and archive ideas that were built. The format
  is in the admin repo's README ("Tasks and ideas"). Leave `n` out: the site numbers new items. Keep every other item as it is.
- The app's facts and capabilities (what it runs on, what's live, what's missing) live in `public/data.js` in the admin
  repo: update them in a PR there.
