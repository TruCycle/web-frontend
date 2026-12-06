# A01 implementation checkpoint (not acceptance)

The sole lazy PostHog gateway now accepts the sixteen typed investor event names
and projects current authenticated identity to UUID, approved roles, partner flag
and outward postcode district. Auth registration, verification, email/Google login,
local sign-out and partner upgrade use confirmed success seams. Session hydration
and refresh update identity without counting a login. Failed/superseded login
requests do not emit an event. Google signup is intentionally not inferred: the
backend must expose its confirmed new-user result before that seam can count it.

New investor events/identity require `VITE_APP_ENV=staging` or `production` and the
existing project token. The environment cannot be overridden by event properties.
Legacy public pageviews retain their existing configuration behaviour. Auth routes
still block pageviews and arbitrary captures; only sanitised manual events and
current identity updates may use the auth delivery path. Unknown/rejected actions
are discarded, including during lazy loading. Consent and identity generations
prevent late work from being replayed for a later consent choice or account.

SDK persistence is **memory**. The pinned SDK stores session-entry URL/referrer
before `before_send`, including on auth routes; stripping outbound URL properties
alone does not protect browser storage. Anonymous identity resets on full reload;
current authenticated UUID is hydrated again. This tradeoff needs review before
release. Consent preference remains in the existing consent store. The existing
withdrawal cleanup and actual batch/retry delivery guard remain in place. SDK
`reset()` restores its default opt-out, so the gateway reapplies the app's existing
accepted consent synchronously after reset. It does not accept on the user's behalf.
Already-started HTTP requests cannot be recalled.

`test:investor-events`, `test:consent`, `test:consent:browser` and
`test:investor:browser` exercise allowlists, denied/lazy/withdrawal races, real SDK
payload and storage privacy, identity switches, real React auth success/failure,
StrictMode, hydration and superseded login. Fixtures use synthetic accounts and an
intercepted collector; they never prove hosted delivery or provider configuration.

Remaining A01 work: found-item/Vision/listing/partner action seams, confirmed
Google new-user contract, repeated collection/QR semantics, call-site regression
coverage, coordinated review, hosted PostHog evidence and exact release gates.
A01/A02/A05/A06 and all acceptance rows remain open. No production environment,
provider, database, deployment or release flag has been changed by this checkpoint.

## Application seams added (6 December, pending review)

Confirmed API success now emits found posting/claiming, listing request/approval,
partner shop creation, manual collection and partner pickup events. Spot Vision
records safe success/error outcomes and duration only when enabled in Spot context;
disabled classification and listing context do not count Spot analysis. Post events
include only category/weight/flytip/outward district plus coarse AI category/kept
metadata; that metadata does not change the HTTP request. Unknown rescue weight
and category remain null. Manual collection and partner pickup emit rescue only
for an explicit first `scan_result=completed` with `status=complete`, never
`already_completed` or missing/unknown outcomes. Public API return types stay intact.
Network action callbacks bind to starting consent/account generations, so a late
response cannot count a denied action or be attributed to the next account.

Google signup now requires a literal backend `is_new_user=true`; missing, false or
malformed fields do not count a signup. The additive backend response contract is
prepared separately on `silo-h/google-new-user-contract` and must be reviewed and
released through the normal gates. It contains no server analytics or database
migration. Auth session hydration still does not count login/signup.

Three event names remain deliberately unwired: found_item_status_changed,
found_item_claim_cancelled and partner_dropoff_confirmed. Existing backend APIs can
return success for repeat requests without proving a new transition. Coordinated
response metadata and regressions must resolve this before A01 can be accepted.
Found-item rescue counting shares that status-transition dependency. Do not infer
fresh physical completion from HTTP success or a terminal item status alone.
