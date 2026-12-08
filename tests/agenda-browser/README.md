# Public chapter agenda acceptance

This tests the real SvelteKit `/events` route in the optimized production build. It starts a temporary loopback-only fake Supabase transport with three invented events and fixture values for optional providers. Use a clean checkout: the check rejects local environment files. It does not query member records, register anyone, send notifications, run migrations, or deploy.

From the repo root on Node 22+:
```sh
npm ci
node --test tests/event-agenda.test.mjs
npm ci --prefix tests/agenda-browser
npx --prefix tests/agenda-browser playwright install chromium
node tests/agenda-browser/check.mjs
```

Windows uses installed Edge headlessly. Linux uses Playwright Chromium. No login is needed. The event planner only saves selected event IDs on the viewer’s device; use Event details for existing registration. Calendar files use UTC timestamps derived from South African chapter times. They don’t reserve a place or sync automatically. Events without usable start times aren’t listed. Screenshots in the CI artifact show only the synthetic schedule.

Hosted acceptance still requires the fork’s own authorized Netlify integration and public-event feed. A passing CI check is not a hosted deployment.
