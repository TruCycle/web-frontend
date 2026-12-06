# A01 investor analytics implementation — pending acceptance

All sixteen typed event names have application call sites. The existing sole lazy
PostHog gateway handles capture/identity; no second SDK/project is introduced.

| Area | Confirmed seams |
| --- | --- |
| Auth | Email registration/verification, email/Google login, successful local sign-out and partner upgrade. Google signup requires literal backend is_new_user=true; email_verified requires literal backend activated=true (repeat links, refreshes and retries do not count). |
| Spot | Enabled Spot-only Vision analysis success/error and duration; found posting and claim creation. Only coarse AI category/kept metadata enters analytics. |
| Found lifecycle | Status-change/cancellation require literal backend transitioned=true (cancellation needs the backend 200 body; a 204 never counts); picked_up then emits found-item rescue. |
| Listings | Successful request/approval; manual collection emits rescue only for status=complete and scan_result=completed. |
| Partner | Valid shop creation; dropoff requires accepted plus transitioned=true; pickup and rescue require complete plus completed. |

The additive backend response contracts are prepared on
`silo-h/analytics-response-contracts`; coordinated independent review and release
are required. Missing/false/malformed transition flags and already_completed do
not count a new action. Old servers remain usable but cannot supply these missing
analytics events. Existing frontend API return types remain intact. Confirmed collection category/weight are used when returned; unknown or invalid
measurements remain null, never invented zero/estimates. Real zero is preserved.

## Consent, identity and privacy

Investor delivery requires explicit `VITE_APP_ENV=staging|production` and the
existing project token. Callers cannot override environment. Legacy public
pageviews retain their existing configuration behaviour. Auth pageviews/arbitrary
captures remain disabled; only approved manual events/current identity may use
the auth delivery path. Current identity projects UUID, approved roles, partner
flag and outward district, never raw user/profile/form/model objects.

Unknown/rejected/withdrawn actions cannot replay after lazy loading. Network
actions bind to starting consent/account generations; stale callbacks cannot
attribute responses to a later identity. Hydration and refresh update identity
without counting login/signup. Failed/superseded sign-in does not count success.
The transport guard preserves batch/retry/unload withdrawal checks; requests
already started cannot be recalled.

SDK persistence is memory: the pinned SDK stores session-entry URLs before
before_send, including auth query/hash tokens. Anonymous identity resets on full
reload; authenticated UUID is hydrated again. Review this tradeoff before release.
Consent preference remains in the existing consent store. SDK reset restores its
default opt-out; only the app's existing accepted consent is reapplied synchronously.
No consent choice is invented. SDK $identify/$set shapes are projected explicitly;
URL/referrer and arbitrary auto-person fields cannot escape in investor payloads.

## Evidence and remaining gates

`test:investor-events` covers catalogue privacy and actual API/classifier success,
failure, retry and malformed-response seams. `test:consent` covers lazy/network
races and delivery consent. `test:investor:browser` exercises the real pinned SDK
payload/storage/account switching and real React auth success/failure, StrictMode,
hydration, superseded login and confirmed Google signup. Existing API regression
fixtures explicitly stub optional analytics; privacy/call-site tests use the actual
sanitizer/gateway independently. Real-SDK batch/retry withdrawal has its own browser
regression. Fixtures use synthetic accounts and intercepted collectors.

This is local implementation evidence, not hosted acceptance or provider ingestion.
Independent review, exact-head CI, approved staging, real account/device/QR tests,
PostHog EU evidence, A02–A06 dashboards and the Completion Plan v4 release decisions
remain required. No provider configuration, deployment, database migration or
release flag is changed by this source work. No acceptance row/package is closed.
