# Analytics A01–A06 implementation and acceptance contract

**Prepared 5 December 2026. Status: proposal for integration/privacy review.**
No events, identity calls, environment variables or dashboards are implemented by
this document. A01–A06 remain open. Repository observations below refer to frontend
main `713caf3` and backend main `5769794`; they are not hosted acceptance evidence.

Sources: [A01](https://app.notion.com/p/416dcc63d27581359970dad878e16fc3),
[A02](https://app.notion.com/p/416dcc63d27581ec81faf8931c1f9575),
[A03](https://app.notion.com/p/416dcc63d275814eaeb0ef1cd2801b76),
[A04](https://app.notion.com/p/416dcc63d275819987f8e019734e8202),
[A05](https://app.notion.com/p/416dcc63d275819aac2dcec7b34fca45),
[A06](https://app.notion.com/p/416dcc63d27581c4a107ed1e82e4084f), and
[second-team handover](https://app.notion.com/p/42ddcc63d27581fb832bf04177ec53ce).
The 12 November analytics tasks contain historical branch/hosting instructions;
Completion Plan v4 and current integration/release approvals govern execution.

## Integration decisions required before code changes

| Decision | Concrete proposal | Why approval is needed |
|---|---|---|
| Environment | Add `VITE_APP_ENV`, restricted to `staging` or `production`; disable investor event capture for missing/invalid values rather than guessing from build mode. Register it through the existing S06 initialisation only. | New application variable is integration-owned. Vite production mode also builds staging, so `MODE` is insufficient. |
| Auth events | Review a narrow allowlist of sanitised manual lifecycle events on auth routes while continuing to suppress auth pageviews, URL/referrer fields, tokens and arbitrary events. Preserve consent checks at capture and actual send. | Current `isCurrentAuthenticationPath()` gates all S06 delivery, including these A01 events. Do not remove that guard globally or add another init path. |
| Identity | Integration adds user-id-only identify/reset through the existing session lifecycle. Explicitly allow only roles, partner flag and validated outward district. No replay of actions taken without consent. | `src/shared/context/AuthSessionContext.tsx` is auth/session core. Handle bootstrap, refresh, login, logout and account switching without changing authentication behavior. |
| Google registration | A05 returns `data.is_new_user: boolean`, based on the server's transaction result; frontend preserves it and emits a Google sign-up only when true. | Backend auth changes require integration agreement. Existing user linking and unique-conflict recovery must report false. |
| Listing rescue | Prefer A05 Option A: extend confirmed collection result with stored nullable `weight_kg` and category; preserve `scan_result` and stable claim id in the frontend result so repeats do not count as new rescues. Agree one authoritative emission path across manual and QR completion. | Collection spans claims, QR and item APIs. An HTTP success or complete status alone does not mean a new transition. Backend item/service edits require integration agreement. |
| Historical patch | Recover/review the original `77fe7b5` event patch before reuse. Reuse catalogue/call-site logic only after comparing with current APIs. | The object and exported patch are absent from this checkout. Its old init, provider and consent changes must not be restored. |

S06 live TC-018 remains failed. The locally tested delivery/storage fix on
`silo-h/consent-delivery-guard` (`dbf5fa5`) still needs review, exact-head CI,
approval and hosted retest. It is a prerequisite, not a deployed guarantee.

## Event catalogue and trigger rules

One typed catalogue belongs under `src/shared/lib/analytics/`, with a runtime
property allowlist. Never spread an API request, response, user, item or error into
capture. Category/status/source/method/outcome values must come from reviewed
controlled vocabularies; never accept free text from Vision or a form as a category.
Unknown weight stays null; do not infer weight from points, carbon or category.

| Event | Successful business trigger / call-site seam | Allowed event properties from A01 |
|---|---|---|
| `user_signed_up` | Confirmed email registration; Google only after A05 new-user response | `method` |
| `email_verified` | `verifyEmailToken` confirms `verified === true`; not token parsing or page load | none |
| `user_logged_in` | Successful committed email/Google sign-in; not session refresh | `method` |
| `user_logged_out` | One local sign-out transition; reset identity even if server revocation fails/retries | none |
| `spot_photo_analysed` | One settled Vision attempt, including failure; no image, raw model text or error details | `outcome`, `ai_category`, `duration_ms` |
| `found_item_posted` | `createFoundItem` returns a valid confirmed item | `category`, `weight_kg`, `is_fly_tipped`, `postcode_district`, `ai_suggested_category`, `ai_category_kept` |
| `found_item_claimed` | `claimFoundItem` confirmed claim creation | `item_id`, `has_message` |
| `found_item_claim_cancelled` | `cancelFoundItemClaim` confirmed cancellation | `item_id`, `has_message` |
| `found_item_status_changed` | `updateFoundItemStatus` confirms a new transition; not initial list fetch | `item_id`, `status`, `category`, `weight_kg` |
| `item_rescued` | Confirmed first `picked_up` transition for a spot or first completed listing collection; deduplicate manual/QR/retries | `item_id`, `source`, `category`, `weight_kg`, `via_shop` |
| `listing_claim_requested` | `createItemClaim` confirms creation | `item_id` |
| `listing_claim_approved` | `approveDonorListingClaim` confirms approval | `claim_id` |
| `partner_upgraded` | `upgradeToPartner` succeeds; not repeated identity hydration | `postcode_district` |
| `partner_shop_created` | `createPartnerShop` confirms shop creation | `postcode_district` |
| `partner_dropoff_confirmed` | Confirmed accepted drop-off action; no duplicate QR scan event | `item_id` |
| `partner_pickup_completed` | Confirmed first pickup action; reconcile with listing `item_rescued` emission | `item_id` |

The A01 table's slash pairs expand to **16 distinct events**. The table above is
the requested schema, not evidence of call-site implementation. Agree any extra
deduplication identifier as a schema change; do not silently add personal fields.

## Current A05 contract evidence

- Backend `src/modules/auth/auth.service.ts:loginWithGoogle` already calculates
  `created` and resets it to false when a concurrent request won. It currently
  returns only user/tokens. The controller also selects only user/tokens; both
  layers and the frontend response type/mapper must preserve the new boolean.
- Backend `src/modules/items/items.controller.ts:collect` delegates to
  `claims.completeClaimOutManual`. In `src/modules/claims/claims.service.ts`, a
  repeat returns `scan_result = already_completed`; a new completion returns
  `scan_result = completed`. Neither response includes category/weight.
- Frontend `src/features/items/api/itemsApi.ts:collectItem` checks only
  `status === complete` and returns void, losing that distinction. Do not emit
  `item_rescued` unconditionally after this current function resolves.
- Partner QR scan mapping preserves `accepted`/`duplicate`; partner action mapping
  preserves `scanResult`. Review all callers together to prevent a single pickup
  producing both a QR and manual rescue count.

A05 Option B proposes server PostHog events for users who rejected the banner.
That conflicts with S06's current consent contract and is **not approved by this
plan**. Exact operational totals can be reconciled separately from consented product
analytics. Do not add `posthog-node` or bypass a rejected choice to fill chart gaps.

## Privacy and identity acceptance

- S06 remains the only SDK init/opt-in path. Unknown, rejected and withdrawn choices
  cause zero optional ingestion, including batch/retry/unload; never queue those
  actions for later acceptance. Keep accepted-before-withdrawal in-flight limits
  explicit in the evidence.
- Exclude email, full name, address, full postcode, coordinates, auth tokens,
  message contents, item title/description, image/QR payloads and raw error/model
  text. Validate outward districts at the boundary; failure yields null/omission,
  not the original input. Do not log rejected values.
- Identify by opaque user id only after acceptance; prove anonymous-to-signed-in
  behavior, same-browser account switch and reset on logout/withdrawal. Never add
  email/name as person properties or `$set_once` values.
- Keep URL/referrer stripping and auth-page protection. A04 traffic-source charts
  are limited by this deliberate collection policy; attribution needs a separate
  approved coarse source model, not restoration of sensitive URL fields.
- Keep capture and identity errors non-blocking for the business action. Missing
  analytics configuration must not prevent signup, rescue or logout.

## Hosted A03 evidence cards

Each run records UTC time, approved deployment SHA/build marker, environment,
browser/device, synthetic QA actor references, expected/observed event counts,
redacted properties and an evidence link. No passwords, tokens, cookies or complete
raw request bodies in shared artefacts. Current state of every card: **Not run**.

| Card | Action | Required proof |
|---|---|---|
| Consent | Fresh/unknown, reject, reload, navigation; then accept; withdraw with queued batch and forced retry; reaccept | Zero optional requests in denied periods; accepted positive control; stale events never reappear |
| Email lifecycle | Designated synthetic signup, verify, login, logout, failed login, refresh and retry sign-out | Exactly the intended lifecycle events; no event on failure/refresh; anonymous identity after sign-out |
| Google lifecycle | Existing account, new account and concurrent/new-user retry after A05 | Correct method and new-user classification; no guessed signup |
| Spot and Vision | Success/error analysis, post, claim/cancel, status/picked-up, repeated same status | Correct allowed values, no raw data, one rescue per transition |
| Listing | Request/approve/collect, repeat collect, failed collect; with known and unknown weight | First completion counts once; repeats/failures zero; unknown stays null |
| Partner | Upgrade, create shop, drop-off, pickup and repeated QR/manual completion | Correct partner events; no duplicate rescue across paths |
| Identity/privacy | Anonymous acceptance, login A, logout, login B; full-postcode and free-text negative fixtures | No cross-account identity/PII; only approved person properties |
| Configuration | Invalid/missing environment and token, staging positive control | No production-labelled staging data; optional failures do not break actions |

Designated donor/collector/partner QA accounts, real-device work where required,
PostHog Activity access and the approved staging build are still prerequisites.
Local SDK tests are not substitutes for these hosted cards.

## A04 dashboard build specification

Use one EU project per A01's decision. Build staging insights with BOTH
`environment = staging` and `$host = staging.trucycle.co.uk`. Production copies
must filter BOTH `environment = production` and `$host = trucycle.co.uk` on every
insight, funnel and retention series. Agree reporting timezone and week boundaries
before publication; record them in dashboard descriptions. Never combine test data
with investor totals. Current dashboards: **not created or verified**.

| Dashboard | Insight definition | Limit / acceptance |
|---|---|---|
| Investor KPIs | Weekly count of `user_signed_up` | Google coverage incomplete until A05; consented cohort only |
| Investor KPIs | Weekly unique persons, any event, as requested by A04 | Label consented active persons; anonymous identity/reset can affect counts |
| Investor KPIs | Count of `item_rescued` | First prove manual/QR/retry deduplication; do not call this all platform rescues |
| Investor KPIs | Sum non-null `item_rescued.weight_kg`; adjacent known-weight coverage count/share | Declared/available weights only; null is unknown, never zero; no CO2 conversion |
| Investor KPIs | `found_item_posted` count by validated outward `postcode_district` | Separate unknown district; never full postcode |
| Activation | Ordered `user_signed_up` → `email_verified` → `found_item_posted` → `item_rescued` | Agree conversion window; Google may bypass email verification, and a collector may rescue without posting. Label this specific email-spotter path rather than universal activation. |
| Activation | Weekly retention from signup to return activity | Agree return-event set/window; keep filters on both start and return events |
| AI and traffic | Eligible posts with `ai_category_kept = true` / posts with non-null AI suggestion | Category-acceptance proxy, not verified model accuracy; show denominator and empty state |
| AI and traffic | Median `spot_photo_analysed.duration_ms`; error events / all settled analysis attempts | Finite non-negative duration; agree timeout/cancel classification before build |
| AI and traffic | Manual `$pageview` by sanitised `page_path` | Auth pages excluded; source attribution unavailable until separately approved |

Pin all three dashboards. Ade verifies Abraham's read access without granting edit
access by default; record dashboard/insight links, filter screenshots, QA counts,
timezone, cohort limitations and dated reviewer approval. “Configured” is not a
pass without readback and visible event reconciliation. No PostHog connector is
available in this session, so account-side work remains pending.

## A02/A06 release and rollback gates

1. Integration approves the decisions above; original patch is recovered/reconciled
   or a replacement is explicitly agreed. Implement/test on the agreed S06 base.
2. Independent review and exact-head CI pass; Ade approves the staging deployment.
   Confirm the actual service serving `staging.trucycle.co.uk`; do not configure the
   offline legacy Railway frontend from A02's historical instructions.
3. Ade sets the approved build-time variable values in the serving provider. Record
   names, environment and build id only. A restart cannot change Vite bundle values.
4. Run all A03 cards and reconcile the A04 staging charts. Record failures; no
   promotion with S06 failures, incomplete auth decisions or misleading totals.
5. Follow S00/S03 and the current approved production release target. Ade supplies
   production values and verifies matching release markers and production-only
   dashboard filters. Policy disclosure preparation remains separate and must ship.
6. On unexpected ingestion, identity leakage or environment mixing: withdraw/disable
   optional analytics through the approved controls and roll back to the last
   consent-safe approved build. Keep core flows available. Ade handles provider
   changes and any event deletion; do not delete raw evidence or declare recovery
   solely from a successful deployment.

Close each task only with its own linked acceptance evidence and dated Ade decision.
This plan is preparation for those gates, not a waiver or completed rollout.
