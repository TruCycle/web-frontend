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

## 2026-12-09 11:45 (UK) — Antigravity — silo A, C, and Q

**Linear:** DEP-298, DEP-301, DEP-304, DEP-297, DEP-299, DEP-302, DEP-305

**Done:**
- Verified live anonymous + signed-in Silo Q checks on `36ac189` (`TC-018`, `TC-006`, `TC-007`, `TC-012`, `TC-013`, `TC-014` connect, `TC-015` spots, `TC-017` activation, `TC-023`, `TC-024`, `/listings`, `/collected`, `/handoff`, `TC-039`, `TC-046`, `TC-048`) and recorded evidence on Linear.
- Opened inline inactive-account verification resend draft PR `silo-c/login-inline-resend` (paired with backend `silo-c/simplify-pending-recovery`).

**State:** `main` at `36ac189`. Production healthy with `VITE_HANDOFF_V2=true`.

**Open PRs:** New draft PR for `silo-c/login-inline-resend` (plus `BE#41` and `BE#42` in `backend-api`). Silo G work on `release/redesign` left untouched.

**Blockers:** Two-account live handoff awaits Edge claim of QA item from Chrome (`uiadedo59@gmail.com`).

**Next 3 actions:**
1. Merge approved auth-simplicity PRs after CI and independent review pass.
2. Complete live two-account handoff (`qr` + `code` + `manual`) and `TC-014` messaging across Chrome and Edge.
3. Close validated QA packages on Linear.

**Waiting on the owner:**
- Named merge approval for the new draft PRs once CI and review are green.
- Claim `"QA Handoff Test — do not claim"` in Edge (`ade.adedo@gmail.com`).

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
