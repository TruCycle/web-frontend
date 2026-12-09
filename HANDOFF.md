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

---

## 2026-12-09 11:45 (UK) — Antigravity — silo A, C, and Q

**Linear:** DEP-298, DEP-301, DEP-304, DEP-297, DEP-299, DEP-302, DEP-305

**Done:**
- Verified live anonymous + signed-in Silo Q checks on `36ac189` (`TC-018`, `TC-006`, `TC-007`, `TC-012`, `TC-013`, `TC-014` connect, `TC-015` spots, `TC-017` activation, `TC-023`, `TC-024`, `/listings`, `/collected`, `/handoff`, `TC-039`, `TC-046`, `TC-048`) and recorded evidence on Linear.
- Opened inline inactive-account verification resend PR `silo-c/login-inline-resend` (`FE#80`, paired with backend `BE#41`).

**State:** `main` at `36ac189`. Production healthy with `VITE_HANDOFF_V2=true`.

**Open PRs:** `FE#80` (ready for merge approval), plus `BE#41`, `BE#42`, `BE#19` in `backend-api`. Silo G work on `release/redesign` left untouched.

**Blockers:** Two-account live handoff awaits Edge claim of QA item from Chrome (`uiadedo59@gmail.com`).

**Next 3 actions:**
1. Merge approved auth-simplicity PRs after CI and independent review pass.
2. Complete live two-account handoff (`qr` + `code` + `manual`) and `TC-014` messaging across Chrome and Edge.
3. Close validated QA packages on Linear.

**Waiting on the owner:**
- Named merge approval for `FE#80`, `BE#41`, and `BE#42`.
- Claim `"QA Handoff Test — do not claim"` in Edge (`ade.adedo@gmail.com`).

---

## 2026-12-08 16:45 (UK) — Claude (integration, owner's browser) — silo 0 and A

**Linear:** DEP-304 (Release 3), DEP-301 (rate limits), DEP-290 (tracker)

**Done:**
- Release 3 is live on production with its flags on. Full log: two comments on DEP-304 of 8 Dec.
- Migrations 037, 038 and 039 applied by the owner. The ledger is at 39. The next free number is 040.
- Merged to `main`: BE#18 and BE#25 (with BE#34 and BE#38); FE#30 (with FE#52, FE#57, FE#58). FE#53, FE#54 and FE#55 were merged earlier.
- Smoke test passed: `/health/ready` ready; handoff routes need sign-in; the limiter counts sign-in attempts; the web app loads with no console errors.

**State:** `main` at `e00e1c3` (merge of FE#30). Production is healthy. Flags on: `HANDOFF_V2_ENABLED`, `REQUEST_RATE_LIMITS` (backend); `VITE_HANDOFF_V2` (frontend).

**Open PRs (checked 8 Dec 17:20):** none. FE#48 (consent analytics) and FE#60 (footer strip) were merged on 7 Dec.

**Blockers:** none for the redesign. End-to-end handoff on production needs two real accounts (silo Q).

**Next 3 actions:**
1. Silo G: cut `release/redesign` from frontend `main`; start slice 1 (tokens, font, logo, icons, guard tools).
2. Silo Q: end-to-end handoff on production (QR path and typed-code path); retest TC-013, TC-023, TC-024.
3. Silo A after-release tasks: alert destination, expiry sweep schedule, regenerate stored QR images, point staging at `main`.

**Waiting on the owner:**
- Watch refused sign-ins (429) and account lockouts for 48 hours.
- Sign-off for each redesign slice from its screenshots.

**Rollback for Release 3:** unset the three flags. The code and the tables can stay.
