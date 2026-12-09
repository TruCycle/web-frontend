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

## 2026-12-09 11:50 (UK) — Claude (integration, owner's browser) — silo 0 and G

**Linear:** DEP-310 (redesign), DEP-290 (tracker)

**Done:**
- Opened the 15 redesign PRs as drafts, FE#65 to FE#79, from the v8 texts (`redesign-PR-texts-v8.zip` in Drive). All have `silo:G`; no footers.
- Created the label `not-restyle` and added it to FE#72, FE#73, FE#75, FE#77 and FE#79.
- Cloudflare `trucycle-web-staging`: production branch changed from `staging/release-3` to `release/redesign`. Build variables and Access unchanged. No build ran yet.
- Wrote the redesign merge rules and triggers into `AGENTS.md` (section 6, "Redesign release").

**State:** `main` at `36ac189`; `release/redesign` equal to `main`. Production healthy; Release 3 flags on.

**Open PRs:** FE#65 to FE#79 (drafts, not reviewed on GitHub; each passed its own gate and an independent review in the builder session). BE#19 waits for the owner's decision.

**Blockers:** none.

**Next 3 actions:**
1. Merge FE#65 (G1) into `release/redesign` when the owner says so. Then change FE#66's base to `release/redesign`, and go on in the order in `AGENTS.md`.
2. After each merge, check the staging build on Cloudflare and the page at 390 px and 1280 px.
3. After FE#79 merges, add the required-checks rule on `release/redesign` (see the triggers table in `AGENTS.md`).

**Waiting on the owner:** merge approval for each redesign PR; sign-off of each slice from its screenshots; the staging soak and the date of the release PR.
