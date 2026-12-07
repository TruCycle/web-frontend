# HV-12: Vision Worker test, promote and recover

Silo F, DEP-314 (S23). Prepared 5 December 2026. This maintains the existing Worker; new AI-image features remain deferred under DEP-138.

## Current evidence and prerequisites

- The Worker source and configuration are already in `workers/imgrc/` on main.
- The internal Vision page already waits for session bootstrap, redirects guests to login, and renders the tool only for administrators. Staging omits that route. These code observations do not prove the current hosted build.
- [FE#28](https://github.com/TruCycle/web-frontend/pull/28) adds per-IP limiting and pinned Wrangler scripts. At the inspected head `9bc7c1d2a399a79bf260aca0a375e18875e8f9bc`, its 15 Worker tests pass locally on Node 24.22.3 (5 Dec 2026). This is test evidence, not an independent review or deploy approval.
- FE#28 is still a draft. Main does not yet have its `vision:*` scripts. Do not run the commands below until integration merges the approved exact revision through the normal gate.
- No Cloudflare credential, deployed version, Worker/API secret match, live AI result or recovery rehearsal has been verified in this preparation. Do not mark S23 Done.

## Preflight: Ade and integration

1. Record the approved Git SHA and passing CI run on that SHA, independent reviewer, Ade's merge/release approval and staging test account. Use staging QA accounts only.
2. Confirm separate staging/production resources: Worker `trucycle-vision-staging` versus `imgrc`, and each API's existing `VISION_WORKER_URL` pointing to its matching Worker. Never change or add a variable without integration's approval.
3. In Cloudflare, verify `VISION_WORKER_SECRET` exists in each Worker. In Railway, verify the corresponding API has the matching secret and URL. Record only names/presence and the functional test result. The code expects exactly 64 lowercase hexadecimal characters; never copy a value to the release record.
4. Stop if missing/mismatched or if the released API is not live. Coordinate the API/Worker release with integration's R15 procedure in backend `doc/release/closeout-plan.md`. Treat secret rotation as a separate approved operation, not an incidental part of deploying code.
5. Capture the current Cloudflare deployment/version ids for both Workers before promotion. Keep the old version available for rollback; verify it supports the current API contract and secret handling.

## Test and stage

Run from the frontend checkout at the approved SHA, with the exact pinned Wrangler version supplied by FE#28:

```sh
npm ci
npm run test:vision
npm run typecheck
npm run lint
npm run build
npm run vision:deploy:staging -- --dry-run
```

Review the dry-run target name and bindings before the authorized staging deploy:

```sh
npm run vision:deploy:staging
```

Record the returned version/deployment id and UTC time. Do not log provider authentication output or secret values. Verify one unauthenticated POST gets 401 (503 indicates the secret precondition failed); do not send a real token in a command argument or log. The local Worker tests exercise misconfigured/bad credentials, method ordering, limits and Retry-After without production traffic.

Using the staging QA account, submit one synthetic item photo through Smart Spot. Confirm the API succeeds, the expected suggestion appears and the browser calls the API rather than the Worker directly. Check API health and ordinary posting. Do not probe live rate limits by flooding the Worker; the local tests cover saturation. Any failed precondition or staging check stops promotion.

## Promote from Git

Ade authorizes the production window only after staging evidence and the merge gate. Reconfirm the Git SHA, target `imgrc`, previous version and recovery readiness. From that exact checkout:

```sh
npm run vision:deploy -- --dry-run
npm run vision:deploy
```

Record the new production version/deployment id and time. Verify the unauthenticated status, API readiness and a permitted QA photo through the production app only if Ade has authorized that live test. Otherwise record the live smoke test as pending. Check that API-to-Worker errors are handled as temporary unavailability without revealing raw provider messages.

The per-isolate limit defaults to 120 authenticated requests/minute per IP. The API is the intended caller, so shared Railway egress matters. An optional shared limiter binding and limit changes need integration review; do not add dashboard configuration as an unrecorded deployment step. Keep any approved limit in Git as specified by FE#28.

## Recover

Stop rollout if readiness, the QA flow or error rates regress. Ade/integration selects the recorded previous compatible deployment in Cloudflare, or uses the pinned Wrangler rollback command after confirming its target:

```sh
npm run vision:wrangler -- rollback --config workers/imgrc/wrangler.toml
```

For staging, append `--env staging`. Check current Wrangler help and confirm the recorded version selected is the intended one before executing. A code rollback does not synchronize or restore secrets; if credentials changed, coordinate both holders through the separate rotation procedure. Never copy an old secret from a log or Git history.

Retest unauthenticated rejection, API readiness and the synthetic-photo flow. Record the restored version and outcome. If no compatible previous version exists, keep analysis unavailable and escalate to Ade; do not bypass authentication. There is no database migration or stored-data rollback in FE#28.

## Release record (complete for each environment)

| Field | Required evidence |
| --- | --- |
| Date, environment, operator | UTC time, staging/production, human approver/operator |
| Git revision and PR | Full approved SHA; FE#28 and any follow-up PR |
| Gate | CI URL/head SHA, independent review, Ade approval |
| Preconditions | Worker/API target names, secret presence/match confirmed; no values |
| Before and after | Previous and new Cloudflare version/deployment ids |
| Tests | Local test result; unauthenticated status; QA photo; API readiness |
| Recovery | Previous version available, recovery rehearsal/date or explicit pending |
| Outcome | Pass/fail, remaining blockers and DEP-314 evidence link |

Close DEP-314 only when deployment traceability, isolated resources, hosted test evidence and the repeatable recovery procedure are all evidenced. Preparing this runbook alone does not meet that exit.
