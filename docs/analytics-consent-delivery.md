# Consent at PostHog delivery (TC-018)

Silo H, DEP-297. The shared consent record remains the only way to initialize PostHog. This change introduces no deployment variable or second initialization path.

PostHog's `before_send` callback runs when an event is captured, before it enters the batch or retry queue. In posthog-js 1.386.6, opting out does not discard those queues. A capture-time check therefore cannot guarantee silence after withdrawal.

`posthogDeliveryConsent.ts` wraps the SDK's typed `_send_request` method, which all batch, retry and unload paths use in this version. Each sanitized event object is recorded in a WeakSet while consent is accepted. A delivery requires both current accepted consent and membership in that set. Withdrawal replaces the set so reacceptance cannot revive older events. Unknown payloads and mixed old/new batches are dropped. No consent marker is added to the event payload or browser storage.

The adapter is intentionally confined to one module. `_send_request` is an internal SDK interface; the direct dependency is pinned to exactly 1.386.6. An unavailable method leaves analytics uninitialized. A version upgrade must typecheck and pass the real-SDK tests before release; preserving the method name alone does not prove compatibility. SDK compression is disabled to avoid an asynchronous compression step between the consent check and transport initiation. Payloads may therefore be larger. This does not cancel requests that already started before withdrawal.

Withdrawal also removes this project's main persistence, window id and primary-window marker from both browser stores while retaining unrelated application state and the SDK's opt-out preference. A blocked storage access does not prevent trying the other store.

## Verification

- `npm run test:consent`: capture/consent behavior plus delivery-boundary cases, including reacceptance and unload transports.
- `npm run test:consent:browser`: builds the actual TypeScript modules and real locked SDK into a temporary fixture, then exercises pending batches and 500-response retries in Chromium. The accepted positive control must reach the intercepted synthetic collector; rejected states must remain silent. No provider, authentication service or production API traffic is allowed.
- The browser fixture replaces the HeadlessChrome user agent and disables the automation flag for this test process so PostHog does not drop its events as bots. Production SDK options are not changed to bypass bot filtering.
- The fixture uses Puppeteer's installed browser. The existing test-tool override `CHROME_EXECUTABLE_PATH` can select an installed Chromium locally. It is not an application variable.

The normal build, lint, typecheck and other test scripts remain required. Hosted staging consent/network/storage evidence, an independent privacy review, exact-head CI and Ade's release approval are still needed before production or closure of DEP-297.

Rollback is a revert and rebuild; it restores the original queued-delivery and storage defects, so it does not count as passing TC-018. There is no migration or production-data change.
