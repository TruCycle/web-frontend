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

## 2026-12-15 00:55 (UK) — Antigravity — silo 0

**Linear:** DEP-313, DEP-349–DEP-353, DEP-355–DEP-367
**Done:**
- Merged `FE#96` (`f6f32a5`) to `main` and verified live `https://trucycle.co.uk/health` (`200`), `/` (`200` + CSP), `www` (`301`), and `/does-not-exist-check-404` (`404` + CSP).
- Audited all 5 strategic backlog tracks against `main` (`f6f32a5`), updated Linear (`DEP-357` `S1`, `DEP-358` Wave 0 Privacy, `DEP-359`–`DEP-367` `M1`–`M8`, plus `DEP-349`–`DEP-356` in `Todo`; `DEP-356` Stage 1 keeps Gamified Carbon Points and omits `"How we work this out"`), and aligned Notion Completion Plan v4 on **Main App First -> Mirrored in Background**.
**State:** `main` at `f6f32a5`; production healthy; `node_modules` kept absent locally.
**Open PRs:** `FE#92` (Draft synced `094035d`, awaiting Legal `RC-01`–`RC-04`), plus this Silo 0 docs PR (`silo-0/sync-roadmap-pointers`).
**Blockers:** `DEP-314` (`imgrc` Worker secret parity) and client EXIF stripping (`DEP-358`) precede `S3` (`DEP-351`) and `M4` (`DEP-363`).
**Next 3 actions:** 1. Owner named merge approval for this docs PR. 2. Start Wave 0: `DEP-350` (`S2` Browse focus fix) + shared client EXIF strip (`DEP-358`) + promote `imgrc` (`DEP-314`). 3. Start Wave 1: `DEP-357` (`S1` categories) -> `DEP-351`/`DEP-352`/`DEP-361` (`S3`/`S4`/`M2`) -> `DEP-353` (`S5`).
**Waiting on the owner:** Named merge approval for this docs PR; `D-U1`–`D-U5`, `DEP-314` `VISION_WORKER_SECRET`, and Legal review for `FE#92`.

---

## 2026-12-14 23:20 (UK) — Antigravity — silo F

**Linear:** DEP-313
**Done:** Fixed live Caddy directive-order regression from `FE#93` (`GET https://trucycle.co.uk/health` returning `404` because Caddy `handle { error 404 }` ran before top-level `respond /health 200`): wrapped `respond /health 200` inside `handle /health { respond 200 }` before `handle @static` in `Caddyfile`, updated `scripts/security-headers.test.mjs` (`11/11` local pass), and verified `node tools/palette-check.mjs` clean on `silo-f/caddy-health-handle`.
**State:** `main` at `fdccde4` (`FE#90`, `FE#94`, `FE#89`, `FE#93`, `FE#91` merged; `www` `301`, `/` `200` + CSP, unknown routes `404` + CSP; `/health` awaits this hotfix); `node_modules` kept absent locally.
**Open PRs:** `FE#96` (`silo-f/caddy-health-handle`, awaiting owner named merge approval), `FE#92` (Draft synced at `094035d`, awaiting Legal Adviser `RC-01`–`RC-04`).
**Blockers:** Production `GET /health` returns `404` until `FE#96` merges with owner approval.
**Next 3 actions:** 1. Owner named merge approval for `FE#96`. 2. Merge `FE#96` to `main` and verify `GET https://trucycle.co.uk/health` returns `200`. 3. Legal Adviser review (`RC-01`–`RC-04`) for `FE#92`.
**Waiting on the owner:** Named merge approval for `FE#96`; Legal Adviser review for `FE#92`; optional removal of legacy Cloudflare Transform Rule emitting `Content-Security-Policy-Report-Only` with `us.i.posthog.com`.

---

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
