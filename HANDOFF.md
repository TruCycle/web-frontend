# HANDOFF.md — TruCycle web-frontend

The shift log for this repo. Any agent (Claude, Codex, Cursor, Gemini or other) reads the top entry before it starts and adds an entry when it stops.

## Rules

- Newest entry at the top.
- Keep the last five entries. Older entries are in the Linear comments and the Notion work log.
- Facts only. No secrets. No copy of the backlog: give the Linear id.
- Write your entry on your own branch. Integration (silo 0) resolves conflicts at merge.

## Entry template

    ## YYYY-MM-DD HH:MM (UK) — <agent and tool> — silo <letter>
    **Linear:** DEP-xxx
    **Done:** 1 to 5 bullets, each with its evidence (PR, commit, test result).
    **State:** main at <sha>; production <healthy or not>; flags <changes>.
    **Open PRs:** BE#/FE# number, state, what it waits for.
    **Blockers:** what stops the work, and who can remove it.
    **Next 3 actions:** in order.
    **Waiting on the owner:** decisions or steps only the owner can do.

---

## 2026-12-14 23:12 (UK) — Antigravity — silo E

**Linear:** DEP-307
**Done:** Synced Draft `FE#92` (`silo-e/expand-legal-pages-uk-gdpr`) with `origin/main` (`FE#90`, `FE#94`, `FE#89`, `FE#93`, `FE#91` merged), preserving `test:camera-upload` and `test:legal` in `package.json` / `.github/workflows/checks.yml` plus `https://ico.org.uk` in `scripts/security-headers.test.mjs`. Verified `PrivacyPage.tsx` §5/§7 fixes and ran local tests (`legal-pages` + `security-headers` + `palette-check`).
**State:** `main` at `fdccde4` (`Palette check` green); `node_modules` kept absent locally.
**Open PRs:** `FE#92` (Draft pending Legal Adviser + Ade sign-off for `RC-01`–`RC-04`).
**Blockers:** Independent Legal Adviser + owner sign-off required before merging `FE#92`.
**Next 3 actions:** 1. Verify `Frontend checks` and `Palette check` pass on synced `FE#92`. 2. Complete Legal Adviser + Ade review of `/privacy`, `/terms`, `/cookies` (`RC-01`–`RC-04`). 3. Mark `FE#92` Ready and merge on Ade's approval.
**Waiting on the owner:** Legal Adviser review (`RC-01`–`RC-04`) and named merge approval for `FE#92`.

## 2026-12-14 21:00 (UK) — Antigravity — silo G

**Linear:** DEP-311
**Done:** Wired `test:camera-upload` (`scripts/camera-upload-resilience.test.mjs`, `3/3` passed locally) into `package.json` and `.github/workflows/checks.yml`, added trailing-slash / invalid-character folder rejection cases to `scripts/build-staging.test.mjs` on `FE#91` (`silo-g/camera-landscape-and-upload-error`), and merged `main` (`FE#90`, `FE#94`, `FE#89`, `FE#93`).
**State:** `main` upgraded past `FE#90`/`FE#94`/`FE#89`/`FE#93`; `node_modules` kept absent locally.
**Open PRs:** `FE#91` (awaiting updated CI + Ready/merge), `FE#92` (Draft pending Legal Adviser `RC-01`–`RC-04`).
**Blockers:** None once CI passes on updated `FE#91`.
**Next 3 actions:** 1. Verify `Frontend checks` and `Palette check` pass on `FE#91`. 2. Mark Ready and merge `FE#91`. 3. Sync Draft `FE#92` with updated `main`.
**Waiting on the owner:** Legal Adviser review for `FE#92` (`RC-01`–`RC-04`).

## 2026-12-14 20:55 (UK) — Antigravity — silo F

**Linear:** DEP-313
**Done:** Fixed security review blocker on `FE#93` (`silo-f/caddy-canonical-and-404`): moved `header { ... -Server }` into reusable `(security_headers)` snippet imported inside both `:{$PORT:80}` and `handle_errors` -> `handle @not_found` so HTTP 404 responses keep CSP and all security headers and drop `Server`, and updated `scripts/security-headers.test.mjs` (`11/11` passed locally).
**State:** `main` at `bcd48af` (blocked on `Palette check` by pre-existing `ShopLocationMap.tsx` fixed in `FE#90`); `node_modules` kept absent locally.
**Open PRs:** `FE#89`–`FE#95` (`FE#90` ready to merge first; `FE#93` stays Draft pending `FE#90` merge + `Palette check` re-run).
**Blockers:** `Palette check` on `main` fails until `FE#90` merges (`ShopLocationMap.tsx`); direct requests to non-staging `/internal/vision` return HTTP 404 while rendering the SPA fallback unless added to `@spa`.
**Next 3 actions:** 1. Merge approved `FE#90` first to clear `Palette check` on `main`. 2. Re-run `FE#93` checks + R2 review after `FE#90` (and coordinate `Caddyfile` CSP with `FE#89`). 3. Mark `FE#93` Ready for owner merge approval.
**Waiting on the owner:** Named merge approval for `FE#90` first, then `FE#93`.

## 2026-12-09 17:28 (UK) — Antigravity — silo B, C, H, and F

**Linear:** DEP-312, DEP-296, DEP-300, DEP-314, DEP-315

**Done:**
- Merged `FE#83` (`0f2911c`) and `BE#43` (`210b935`, Option A recorded on `DEP-300`).
- Enabled GitHub `enforce_admins: true` (`O-4`) on both `main` branches and set `VITE_APP_ENV=production` on Railway `Trucycle Main App`.
- Created Cloudflare `trucycle-vision-staging` (`b9696de1-c073-4ef4-857a-a5cabba134ed`, failing closed `503`) and set `VISION_WORKER_URL` on Railway Staging `backend-api`.
- Built Silo B `/shops` OpenStreetMap Leaflet map PR (`silo-b/shops-osm-map`, `TC-010`) and Silo C UK GDPR retention + erasure PR (`BE#44`, `silo-c/gdpr-account-erasure`, `DEP-296`).

**State:** `main` at `0f2911c`. Production healthy (`/health` `200`).

**Open PRs:** `silo-b/shops-osm-map` (draft), `BE#44` (draft), `BE#19` (draft). Silo G `release/redesign` untouched.

**Blockers:** `trucycle-vision-staging` and Railway Staging `backend-api` still need `VISION_WORKER_SECRET` from owner (`DEP-314`).

**Next 3 actions:**
1. Complete CI + independent reviews on `silo-b/shops-osm-map` and `BE#44`.
2. Merge `silo-b/shops-osm-map` and `BE#44` on Ade's named approval.
3. Finish `DEP-314` staging secret check once Ade adds staging `VISION_WORKER_SECRET`.

**Waiting on the owner:**
- Named merge approval for `silo-b/shops-osm-map` and `BE#44`.
- `VISION_WORKER_SECRET` on staging Cloudflare + Railway (`DEP-314`).

---

## 2026-12-09 16:25 (UK) — Antigravity — silo H and Q

**Linear:** DEP-290, DEP-304, DEP-305, DEP-302

**Done:**
- Verified Release 3 live handoff v2 PASS (`method = qr` and `method = code`) and `TC-014` live bidirectional messaging PASS on `42f44e2` / `3cb658f` (`DEP-304`, `DEP-305`).
- Opened Silo H draft PR `silo-h/handoff-rescued-analytics` emitting `item_rescued` on confirmed `/handoff/complete` (`src/features/handoff/api/handoffApi.ts`) with tests.

**State:** `main` at `42f44e2`. Production healthy with Release 3 flags on.

**Open PRs:** New draft PR `silo-h/handoff-rescued-analytics`, plus `backend-api` `silo-f/governance-and-threat-model-records` and `BE#19`. Silo G `release/redesign` left untouched.

**Blockers:** `VITE_APP_ENV=production` still needs owner confirmation before investor events go live.

**Next 3 actions:**
1. Merge approved Silo H and Silo F PRs after CI and independent review pass.
2. Promote `imgrc` Vision Worker (`FE#28`) to close `DEP-314`.
3. Close validated QA packages on Linear after owner confirms evidence table.

**Waiting on the owner:**
- Named merge approval for the Silo H and Silo F PRs once CI and review pass.
- Decision on enabling `VITE_APP_ENV=production` and PostHog policy text publication.

---

## 2026-12-09 16:15 (UK) — Claude (silo G, with integration notes) — silo G

**Linear:** DEP-310

**Done:**
- FE#82 merged into `release/redesign` at `4223c8d` (branch `silo-g/staging-handoff-route`, commits `7a279be` and `6ef1e81`).
- Problem: on staging, `/handoff` showed the handoff page but the Worker answered HTTP 404. The Worker's route list (`workers/staging-web/routes.generated.js`) is generated from `AppRoutes.tsx`. `/handoff` is registered in `src/app/routes/handoffRoute.tsx` only when `VITE_HANDOFF_V2` is on.
- Fix: `scripts/build-staging.mjs` now writes the route list with `/handoff` added only when the staging build has handoff v2 on (`STAGING_HANDOFF_V2=true`). The committed list is unchanged. With the flag off, `/handoff` still answers 404. A local build with the flag on prints a warning not to commit `routes.generated.js`.
- Checks on FE#82: Palette check passed. Restyle guard skipped (label `not-restyle`).
- Silo F (Cloudflare, production zone): SSL mode stays Full, not Full (Strict), because Railway's docs say not to use Full (Strict). Always Use HTTPS is on: http now answers 301 to https. HSTS is on: max-age 1 month, no includeSubDomains, no preload, nosniff on. www, apex, api and blog all return 200 with the header. Release 3 monitoring: `request_rate_counter` normal, no lockouts.

**State:** `main` at `42f44e2`; `release/redesign` at `4223c8d`. Production healthy; HTTPS redirect and HSTS now on. Flags unchanged.

**Open PRs:** none from this session. FE#82 is merged.

**Blockers:** none.

**Next 3 actions:**
1. Integration: check `/handoff` = 200 and `/handof` = 404 on staging once the staging Worker rebuilds.
2. Staging check by Ade on 390 px and 1280 px for 1 to 2 days. Meanwhile, finish the branch that syncs `main` (FE#80, FE#81) into `release/redesign`. It is needed because FE#80 changed `LoginPage.tsx` on `main`, and that conflicts with the redesign.
3. After the release PR merges: merge the post-release branch (palette check on `main`; remove the redesign release rules from `AGENTS.md` section 6). Not before.

**Waiting on the owner:** confirm the Cloudflare build command for `trucycle-web-staging` is `npm run build:staging`, not plain `vite build`. Staging sign-off.

---

## 2026-12-09 13:15 (UK) — Claude (integration, owner's browser) — silo 0 and G

**Linear:** DEP-310

**Done:**
- Merged all 15 redesign PRs into `release/redesign` in the set order, with merge commits, retargeting each to `release/redesign` first. Tip: `ddb2bd3` (59 commits ahead of `main`, 0 behind).
- The builder session ran the full gate after each merge batch: PASS at every tip.
- Added `not-restyle` to FE#70 (G7), as the session asked.
- Push checks on `ddb2bd3`: Palette check PASS, checks PASS, Cloudflare staging build PASS (includes `test:staging` and `test:consent`). Staging now serves the redesign.

**State:** `main` at `36ac189`, production unchanged. Staging builds `release/redesign`.

**Open PRs:** FE#81 (this docs PR, draft). BE#19 waits for the owner.

**Blockers:** none.

**Branch rule (added 9 Dec, after the owner's passkey):** `release/redesign` is protected. Required status checks: **Palette check** and **Restyle guard**. Not required: up-to-date branches, reviews.

**Next 3 actions:**
1. Staging soak: owner and silo Q check the redesign on staging (390 px and 1280 px, main flows).
2. After the soak: open the release PR `release/redesign` → `main` from `PR-release.md` (v9 texts); production merge needs the owner's approval by name.
3. After the release PR merges: do the triggers in `AGENTS.md` section 6.

**Waiting on the owner:** soak sign-off; date for the release PR.

---
