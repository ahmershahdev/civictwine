# Verification record

This record describes the local development build on Windows with Node 22.19.0, npm 10.9.3 and Docker Desktop Linux containers. It uses synthetic data. The roadmap and security plan remain acceptance requirements. All 33 measured application modules passed the branch gate.

| Final local check | Outcome |
| --- | --- |
| TypeScript, ESLint, Prettier, production browser build and Docker build | Passed |
| Vitest domain, integration and media tests | 80 passed |
| Native Jest component and adapter tests | 18 passed |
| Playwright desktop, narrow menu and manager flows | 69 passed across Chromium, Firefox and WebKit |
| Branch coverage across 33 application modules | 1,316 of 1,316 branches, 100% |
| Lines, statements and functions | 97.06%, 97.03% and 91.56% respectively |

The [test summary](evidence/test-summary.txt) combines the local API, native and browser coverage runs, including group navigation, generated usernames and withdrawing offers. Each engine ran 23 scenarios. Membership and multi-account flows used the live API. Edge cases also used controlled responses, including seven dedicated browser state tests. Native tests use simulated platform adapters. A clean-schema test covers migration, repeat seeding and checksum refusal. Startup and shutdown tests use simulated server, worker and database adapters. The Docker smoke test exercises the real listener.

### Measured branches by area

| Area | Modules | Covered / total | Uncovered |
| --- | ---: | ---: | ---: |
| server | 17 | 424 / 424 | 0 |
| shared | 3 | 45 / 45 | 0 |
| mobile | 2 | 245 / 245 | 0 |
| web | 11 | 602 / 602 | 0 |

See the [module report](evidence/coverage.json) for detailed measurements. Exercising both outcomes does not establish native device behavior, email delivery or release readiness.

## Milestone assessment

| Milestone | Implemented and exercised | Remaining evidence or scope |
| --- | --- | --- |
| M1 | Research, original identity, access matrix, API contracts, schema, Compose, pinned tools, seeded fixtures and CI | The application workflow runs against a clean GitHub checkout. |
| M2 | Normalized and verified email, Argon2id, optional encrypted authenticator enrollment, one-use recovery, reset protection, session revocation, scoped roles, origin and nonce checks, throttling, audit fields and media scanning | Local acceptance uses demo codes, domain filtering and a configurable digest denylist. Production email and operational key rotation remain unverified. |
| M3 | Group creation, private discovery boundaries, concurrent single-use invitation redemption, pending approval, eligibility labels, region privacy, rules and role grants | A manager verifies volunteer eligibility. Only a city or region is shared, with opt-in visibility. |
| M4 | Posting, replies, reactions, bookmarks, following, filtering, ranking, regional discovery, authenticated photo reads, scoped chat, unread state, blocks and reconnection | Search and ranking use loaded posts. The browser retrieves earlier messages in batches of 50. A live ClamAV check accepted a clean PNG and rejected the standard antivirus test fixture. |
| M5 | Weekly dates across a daylight-saving transition, ordered waitlists, cancellation, in-app notices, assignment races, suspension, reassignment, completion and feedback | Device push delivery is tracked separately. Each occurrence has its own waitlist. |
| M6 | Scoped moderation, temporary and permanent suspensions, appeals, blocks, counts, role history with signature checks, exports, anonymization and right-to-left message rendering | Community administration is scoped to each group. The interface is in English and supports multilingual content. No cross-group administrator override. |
| M7 | Expo registration and recovery, session storage, bounded drafts, retry, permission denial, membership-checked group link parsing and optional push registration | Local verification covers queued text, idempotency keys, scoped replay and simulated permissions. Only bundled public artwork may use the persistent media cache. Private attachments require an authorized read. Physical-device behavior and push delivery are excluded. Native supports a subset of browser features. |
| M8 | Responsive layouts, two web themes, native color scheme, keyboard focus, private cache rules, CSP, restore drill and dependency audits | Screen-reader speech, wider overload testing, native release checks and the remaining control assessment are open. |
| M9 | Domain, integration, accessibility and browser testing, native Jest, five and ten independent API clients, k6 reads, role checks, throttle recovery and soak | The application branch gate passed. Broader mutation testing, sustained cross-role stress and native end-to-end tests remain open. |
| M10 | Local Docker build, clean CI build, [published wiki](https://github.com/ahmershahdev/civictwine/wiki), setup, diagrams, synthetic artwork, screenshots, test reports and inventory generation | Remaining release checks depend on M8 and M9. The local project has no public release or deployment. |

On December 30, 2026 the owner approved closing M8–M10 for the local demo with unfinished release work explicitly deferred. The unchecked requirements remain release blockers. No deployment, release tag or distribution package is planned for this handoff.

## Local-only exceptions

The owner excluded deployment and physical-phone testing. The [README](https://github.com/ahmershahdev/civictwine#local-only-scope-and-exceptions) explains which behaviors were simulated. The local sign-in screen deliberately shows its verification code. Physical camera, background delivery, GPS, storage and performance were not tested. Neither local identity tests nor exported JavaScript establish production readiness.

## Traceability

| Evidence | Behaviors | Method |
| --- | --- | --- |
| `tests/transport.test.ts` | Production configuration, challenge privacy, SMTP settings and unavailable mail | Simulated transport with no external delivery |
| `tests/gateway.test.ts` | Native token revocation, rejection of mixed cookie credentials, redacted errors, private HTML, static caching and live updates after reconnect | HTTP injection and two streaming clients on loopback |
| `tests/config.test.ts` | Demo restrictions, missing settings, secure production cookie and redacted connection errors | Vitest with isolated configuration |
| `tests/model.test.ts` | Role capabilities, seat boundaries and invalid commands | Vitest data-driven assertions |
| `tests/api.test.ts` | Authentication, recovery, CSRF, group privacy, invitations, approval, account export and deletion, cross-group denial, role changes, moderation, replay, feed cursors, messaging and blocking | Fastify request injection with distinct sessions and a disposable PostgreSQL database |
| `tests/api.test.ts` | Five and ten people compete for three seats. Canceling the first promotes the fourth. Competing assignments produce exactly one winner and conflicts for the rest. | Concurrent requests from distinct fixture accounts, with the requester submitting competing choices |
| `tests/media.test.ts` | Size, MIME type, corrupt images, clean re-encoding, threat result and unavailable scanner | Synthetic local TCP scanner stub and real sharp decoding |
| `tests/web.spec.ts` | Group switching, profile navigation, username search, offer withdrawal, assignment, completion and feedback in two browser contexts, board outage recovery, desktop posting, replies, reactions, saving, RSVP, cancellation, requests, messages, privacy controls, keyboard dialog dismissal, menu navigation at 390 px, report review, invitation creation, recurring event planning, authenticator enrollment, recovery codes and right-to-left message recovery after disconnect | Playwright and axe |
| `mobile/App.journeys.test.tsx` | Dark mode, app resume, draft retry and discard, photo cancellation, push opt-in, permission refusal, assignment, completion and sign-out | Simulated native adapters in Jest |
| `mobile/App.test.tsx` | Sign-in and recovery rendering, link validation, returning member, device permission denial, chat, RSVP, volunteering, storage bounds, rejected and account-scoped replay | Jest and React Native Testing Library with simulated adapters |
| `scripts/restore-check.mjs` | pg_dump and pg_restore into a new database with comparison of six counts including pending submissions | Docker Compose PostgreSQL |
| `tests/load.js` | Signed-in neighborhood snapshot reads | k6 in the Compose network |
| `tests/membership.spec.ts` | Private group creation, invitation redemption, requests, suspension, appeal, restoration, following, blocking, and reporting | Playwright with a fresh PostgreSQL database and live API |
| `tests/states.spec.ts` | Session errors, moderator restrictions, older messages, waitlist conflicts, topic filters, and keyboard focus | Playwright with controlled HTTP responses for edge cases |
| `tests/workflows.mjs` | All 29 group commands, competing writes, data isolation, and private account operations | Independent native API sessions in Docker |
| `tests/roles.js` | Resident, organizer, manager, volunteer and moderator access, private-group boundaries, bookmark replay, shared IP throttling and recovery | k6 with separate demo sessions and isolated Compose services |

### Security checks by control

This source review uses [OWASP ASVS 5.0.0](https://github.com/OWASP/ASVS/tree/v5.0.0/5.0/en) and the [OWASP mobile control groups](https://mas.owasp.org/MASVS/). The table maps selected controls to evidence. A complete Level 2 assessment and native testing remain open.

| ASVS v5.0.0 | Risk and control | Evidence and remaining boundary |
| --- | --- | --- |
| 2.3.3, 2.3.4 | Two residents compete for the same seat or assignment. Transactions and locks serialize the change. | `tests/api.test.ts` covers seat contention, promotion and competing assignment or withdrawal. The losing operation cannot reverse the winner. |
| 2.3.5, 8.2.1 | Authors approve their own work or a moderator issues a permanent ban. | Independent hold and report tests deny self-review. Manager-only operations have separate authorization checks. Human review quality is unmeasured. |
| 2.3.2, 2.4.1 | One account floods a group or moves between groups to evade quotas. | Rolling Redis checks, concurrent sends, duplicate messages and upload limits are exercised in API tests. Coordinated abuse by multiple people remains a risk. |
| 3.3.1, 3.3.2, 3.3.4, 7.4.1 | Browser session exposed to scripts or reused after logout. | `tests/config.test.ts` covers production cookie settings. API tests cover sign-out, reset and invalidated sessions. The local HTTP demo does not exercise hosted TLS. |
| 5.2.1, 5.2.2, 5.2.6 | Invalid images or excessive decoder work. | `server/media.ts` checks the submitted container, declared type and decoded format, limits input to 16 million pixels and re-encodes. See `tests/media.test.ts` and the scanner drills below. Capacity depends on host resources. |
| 8.2.2, 8.3.1, 8.3.2 | A blocked member reads messages, photos or another group's records. | Server-side authorization and visibility tests cover private groups, history, images and suspension. A client can retain content it already received. |

| MASVS group | Source and exercised behavior | Residual check |
| --- | --- | --- |
| STORAGE, CRYPTO | `mobile/src/client.ts` uses Expo SecureStore for the session and bounded, account-specific drafts. Jest checks size, replay and expired sessions. | Verify backup exclusions, reinstall behavior and key protection in standalone builds. |
| AUTH, NETWORK | The client sends bearer tokens with cookies omitted. The request helper requires HTTPS outside development and allows local HTTP during development. Sign-out attempts server revocation and clears local state. | A failed logout request can leave the server session valid until expiry or revocation. Test offline logout and certificate errors on each platform. |
| PLATFORM, PRIVACY | Group links must match a known tab and active membership. The app requests permissions from user actions and blocks Android audio recording. Jest simulates permission denial. | Test OS permission revocation, custom scheme conflicts and notification previews. Handles can correlate members across shared groups. |
| CODE, RESILIENCE | Lockfile checks, JavaScript exports, dependency inventories and Android Expo Go smoke checks cover development behavior. | Review signed artifacts, update integrity and platform-specific release settings when builds are available. |

## Navigation and community safety

Inspected the [moderator panel](evidence/moderator.webp) at 320, 390, 768 and 1440 pixels. The four controls fit one row at 390 pixels and a two-column grid at 320 pixels. The demo moderator could choose one, seven or thirty days, with no permanent ban option or role selector.

A Firefox photo-recovery submission exceeded the client timeout during the Docker rebuild. Its trace showed a failed network request after about 20 seconds. All nine Firefox journeys passed on a separate rerun with the original timeout. The initial native sign-in test timed out during concurrent verification. The unchanged suite passed on rerun. An axe check found that the chat back button omitted the visible name from its accessible label. The corrected label includes both the name and action.

The [loading screen](evidence/loading.webp) shows the group response delayed at 390 pixels in Dark mode. The browser checks hold the board request, emulate reduced motion and use the keyboard to open chat. They exercise a rejected credential request and simulate a throttled response to check draft recovery. API tests exercise real Redis limits, concurrent attempts across groups, duplicate text, replay, permanent bans and independent report review.

## Content and recovery checks

The API suite exercises upload quotas, isolation between users, encoded body rejection, temporary email domains, origin checks and blocked passwords on registration and reset. Image fixtures include JPEG, WebP, PNG, invalid padding, truncated containers, appended data, scanner errors and positive detections. A clean PNG with metadata is resized to 1600 pixels wide and converted to WebP without EXIF. Links are plain text with no remote lookup. Tests reject credentials, local hosts, numeric addresses, insecure schemes and malformed escapes.

A simulated scanner returned truncated, oversized and malformed messages. All three stopped publication with HTTP 503. A third simultaneous request received HTTP 429, and processing resumed once two active requests completed. The Docker scanner health check reached healthy with signature database 28225.

Browser checks cover draft preservation, removing attachments, image menu and drag suppression, private 404 responses, axe, accessible focus and keyboard navigation. Windows WebKit skipped the link on a plain Tab in the initial run. The Windows WebKit check explicitly focuses it before pressing Enter. Chromium, Firefox and Linux WebKit use Tab. A later WebKit scan flagged feed contrast during page entry. Main content now enters at full opacity, and accessibility checks wait for fonts and finite transitions before measuring the rendered page. The [missing page](evidence/not-found.webp) was visually inspected in both themes from 320 to 1440 pixels. The [320 px upload error](evidence/upload-recovery.webp) shows the retained draft, removal control and submit button after tightening the dialog spacing on short screens.

## Local checks

The [verification run for PR #25](https://github.com/ahmershahdev/civictwine/actions/runs/52630524118) passed 77 Vitest cases, 18 Jest tests and 39 Playwright journeys on Linux. Two independent browser sessions posted a help request, offered assistance, assigned the volunteer, completed the task and shared feedback. A second scenario kept Settings available during a failed board request and verified recovery and failed sign-out feedback. The CI inventories contained 435 platform and 1,110 mobile components. All 18 platform and 9 mobile direct runtime dependencies were present, with no dangling dependency references. The Trivy report listed zero high or critical findings for the detected Wolfi and Node packages. Scanner results apply only to the image and database used for that run.

In an isolated Compose project, stopping Redis caused a failed readiness probe and restarting it restored service. Stopping PostgreSQL initially terminated the API because the pool reported an idle connection error without a listener. With the fix, each dependency outage returned HTTP 500 from readiness. Restarting the dependency restored HTTP 200 without restarting the API. A separate API restart preserved all 12 seeded residents. The regression check stops and starts each dependency on the disposable CI runner.

The [clean GitHub runner](https://github.com/ahmershahdev/civictwine/actions/runs/52572486376) installed both lockfiles, ran the application checks, exported the Android and iOS bundles, passed all three browser suites, restored the seeded database and started the Docker demo. Pull requests run the behavioral checks. A manual release run also enforces full branch coverage.

The initial browser test used an exact text locator that included option text. Targeting the Topic combobox by accessible role fixed that test. A cold React Native startup also exceeded the default five-second Jest timeout. The sign-in test now allows 30 seconds for the first render. A clean Linux run timed out on the Firefox registration flow after Chromium had exercised the same seeded profiles and shared request limits. Each browser now runs against a newly migrated PostgreSQL database and a separate Redis namespace. The application limits and coverage gate remain unchanged.


The Docker image installed root dependencies with npm ci. The standalone mobile lockfile also passed an offline npm ci dry run after removing an obsolete parent package record. The database migration ran on an empty database and the demo seeded 12 fictional accounts. The restore check matched 12 people, 50 memberships, four posts, zero RSVPs and two audit records in the initial run. A second restore matched all five counts with 20 audit records. This is a count comparison. It does not verify byte-for-byte recovery, media integrity or production recovery times.

CycloneDX generation succeeded for both dependency trees with 435 platform components and 1,110 mobile components. Expo exported Hermes bundles for Android and iOS, about 1.7 MB each. The device adapters were mocked in Jest. This run did not cover app installation, App Store signing, push delivery or battery measurement. The Windows environment has no local iOS simulator or Xcode. The Android SDK directory lacks installed build platforms and build tools. A Maestro flow is included for a configured development build.

### Feed and Help board timing

On the same local Windows workstation, a warm Chromium session at 1440 × 960 reloaded the feed four times. Each iteration waited for the first article, clicked **Help board**, then waited for **Ask for help**. Each iteration sent one board request. Times include browser automation.

| Measurement in milliseconds | Before navigation changes | Rebuilt app |
| --- | --- | --- |
| Reload to first article | 404, 271, 296, 237 | 624, 286, 278, 303 |
| Click to Help board action | 114, 140, 132, 117 | 122, 140, 119, 120 |

Median reload time went from 283.5 to 294.5 ms. Median Help navigation went from 124.5 to 121 ms. These small samples do not establish an overall speedup. The web client overlaps session and configuration requests. Settings and group discovery can open while the board loads.

The rebuilt local API returned HTTP 200 for health and the website. A restore into a temporary database matched 12 people, 50 memberships, 4 posts, 1 RSVP, 114 audit entries and 0 held submissions.

### Android emulator and browser navigation

A follow-up run used a separate Android 15 API 35 x86-64 virtual device, Expo Go 58.0.7, Metro on loopback and the local Docker demo. The [Android feed](evidence/android-feed.webp) loaded the saved demo session without interpreting the Expo launch URL as an unavailable group. Identical unread notices appeared once. The [Help tab](evidence/android-help.webp) showed both pending offers. Opening the system confirmation and choosing **Keep offer** preserved both. API and component tests cover confirmed withdrawal. This was a manual emulator smoke test. The emulator showed system responsiveness warnings under host load. It is unsuitable for performance claims. Neither a standalone Android build nor the Maestro suite was run.

The [group switcher](evidence/group-switcher.webp), [account menu](evidence/account-menu.webp) and [pending offer](evidence/offer-withdrawal.webp) were exercised in the browser. Tests cover Escape, arrow keys, focus return, outside clicks, dark mode, mobile navigation, handle lookup, cancellation and withdrawal. The server tests include 480 concurrent username allocations and competing assignment and withdrawal.


The [desktop grid](evidence/screens.webp) and [narrow browser grid](evidence/narrow.webp) show the running companion app. The browser review covered 1440, 768, 390 and 320 CSS pixels, including independent light and dark inspection. The original narrow composer truncated its prompt. The narrow prompt now fits, and mobile search is available in the menu. Automated scans exposed an inaccessible reaction count and duplicate landmark names. Keyboard testing exposed a missing return focus after Escape. All three issues were corrected. Slow runs exposed duplicate refreshes from commands and live events. The app now refreshes relevant queries and coalesces live signals. The UI suite allows up to 15 seconds for asynchronous expectations. The axe checks cover the feed and dark Settings. A follow-up regression checks 12 widths between 320 and 1440 px. At 820 px the original header shrank the avatar to 21 by 40 px and clipped the Create post label. Reserving intrinsic action width restores a 40 px circle and a single-line button. The expanded picker, selected option and arrow were visually reviewed in both themes. Screen-reader speech and physical touch targets still need human verification.

The running image returned 200 for readiness, 401 for an anonymous profile request and 404 for unknown paths. Separate HTML requests supplied distinct script nonces. Both npm audits reported zero known advisories after updating the mobile test stack and overriding affected transitive versions. Gitleaks reported no leaks in a local source snapshot. These checks establish neither comprehensive security nor compliance. The Compose API starts as a non-root process. Its health endpoint checks PostgreSQL and Redis. Media tests use a deterministic TCP stub for scanner faults. In a separate Compose check, ClamAV updated its signatures after DNS retries. The API converted a synthetic 48 by 48 PNG to WebP. It returned HTTP error code 400 from the scanner stage for the harmless [EICAR test string](https://www.eicar.org/download-anti-malware-testfile/) in memory. ClamAV logged the Eicar-Test-Signature detection.

Trivy 0.77.0 with embedded configuration checks reported no high or critical findings for the original Dockerfile. It did not evaluate Compose. A local image scan timed out downloading the vulnerability database, including on retry. The [first successful image scan](https://github.com/ahmershahdev/civictwine/actions/runs/52564242081) reported 49 high or critical findings in the Debian 12 and Node packages. The previous build copied the Node binary and production dependencies into a non-root Debian 13 distroless image, leaving npm, Yarn and the build tools in the builder. The verification workflow scans the built API image and retains its JSON report for 14 days. The [distroless scan](https://github.com/ahmershahdev/civictwine/actions/runs/52566514763) still reported one high-severity libc6 finding. No fixed version was listed. The replacement runtime uses a digest-pinned Wolfi glibc-dynamic image. It retains the existing Node binary and non-root UID. CI verifies Argon2 and WebP processing inside the final image. The [replacement image run](https://github.com/ahmershahdev/civictwine/actions/runs/52622285103) detected Wolfi with seven OS packages, scanned Node packages and reported no high or critical findings. It passed the native module checks, database restore and API recovery checks. This result applies to that image and scan date. Manual release runs fail for any high or critical finding.

## Five-user workflows

Run the [Docker workflow commands](https://github.com/ahmershahdev/civictwine#repeat-the-five-user-docker-test)
on a fresh disposable project. The test uses the native HTTP contract with
independent bearer sessions. Each team creates a group, and each phase waits
for all participants before checking the next state. A failed assertion or a
five-second request timeout stops the run. The aggregate p95 limit is 1,200 ms.

| Participants | Operation | Assertions |
| --- | --- | --- |
| All five members | Post twice with the same operation ID, change its body, like, save, reply, follow, message, and read | One post per author, one replay, a conflict for changed input, and only the two messages involving each member |
| Manager, moderator, and applicants | Reject, request again, approve, redeem an invitation, assign roles, and edit rules | Denied access before approval, single-use invitation, and manager-only rules |
| Organizer and all attendees | Schedule a series, race for two seats, then cancel the first reservation | Five unique positions, automatic promotion, and a notice to the promoted member |
| Requester, volunteer, and organizer | Withdraw and offer again, make two competing assignments, complete work, and leave feedback | One assignment succeeds, the other conflicts, and the winner sees the feedback |
| Author, reporter, and moderator | Withdraw a held reply, decline a held request, resolve a report, remove a post, block, suspend, appeal, and restore | No message through the block, no board access during suspension, and signed review history |
| Temporary accounts in rotation mode | Register, update a profile, enroll an authenticator, reset with a recovery code, disable the factor, sign in, and delete | Account identity survives reset, old sessions fail, and deletion revokes access |

The command count covers the discriminated action types in `shared/commands.ts`.
It does not measure every input combination. Media decoding, scanner errors,
browser cookies, and native permissions have separate tests. A fixture takes
over each temporary group so the rotating accounts can leave safely.

### Local workload results

The API and clients shared a Docker Desktop host. The workflow client times
requests through JSON decoding. k6 reports HTTP request duration. These
measurements use different clients and workloads.

| Run | Requests | Result | p95 | Maximum |
| --- | ---: | --- | ---: | ---: |
| Five registered accounts, five role rotations | 784 | 29 command types and five account lifecycles passed | 635 ms | 1,278 ms |
| Five sessions, then ten in two groups twice | 706 | All five group rounds and 29 command types passed | 454 ms | 811 ms |
| k6 smoke, baseline, load, ramp, spike and steady reads | 263 | 252 of 252 checks passed, no failed HTTP requests | 657 ms | 971 ms |

The five-account rotation preceded the query and connection changes below.
The five- and ten-session run and the k6 reads used the updated image.
The initial 25-reader spike exceeded the 1,200 ms p95 limit at 1.35 s.
The updated image recorded 967 ms for that phase. It used ten identities
across the 25 readers. The results are local observations, not capacity guarantees.

The role test checks a shared IP quota. One run immediately after a read
workload received no 429 responses and failed the throttle assertion. A
fresh run overlapped WebKit and container teardown. It returned 56 expected
429 responses, but 15 of 486 requests failed and ten-user p95 reached 6.61 s.
The browser timed out on the loading screen. In a separate run, the first
WebKit journey reached its 150-second limit after a long pause at the
Comment control. The trace recorded successful post, like and save requests
but no reply request. The complete WebKit group then passed with the same
time limits. The feed scenario took 31.1 seconds. An API test also exceeded 30 seconds during concurrent
suites. All 80 Vitest tests passed when run separately. Run each benchmark
in a separate project and keep other heavy workloads off the test host.
The thresholds and application limits are unchanged.

The isolated role rerun passed all 500 checks over 486 requests. The
300-request burst triggered 56 expected rate-limit responses. All ten
sessions completed the recovery workflow. The p95 values for five users,
ten users, burst, and recovery were 358, 357, 109, and 417 ms respectively.
No unexpected HTTP failures occurred. This does not explain the earlier
timeouts or establish a safe level of concurrent background work.

The non-root runtime returned 200 for readiness and the home page, 401 for
an anonymous home API request, and 404 for unknown website and API routes.
All five responses had no-store, noindex, and frame protections. A separate
restore matched counts for 12 people, 50 memberships, four posts, zero RSVPs,
45 audit records, and zero held submissions.

## Board query measurements

The board now selects up to 100 visible future events before ranking each
event's RSVPs. The existing `rsvp_order` index supports the lookup. The API
opens up to six connections at startup and releases idle connections after
two minutes. Readiness still checks PostgreSQL and Redis.

On PostgreSQL 17, a rolled-back test inserted 1,000 unrelated events with ten
RSVPs each. Both query versions returned the same results in both directions
of `EXCEPT ALL`. The second execution of each `EXPLAIN (ANALYZE, BUFFERS)`
gave these results on the shared workstation.

| Three visible events with four RSVPs each | Previous plan | Current plan |
| --- | ---: | ---: |
| Visible event IDs first | 0.704 ms | 0.743 ms |
| Visible event IDs last | 64.661 ms | 0.537 ms |

In the second case the original window function processed 10,041 rows. The
new plan processed four rows per visible event. This comparison measures
one database query. It does not predict end-to-end latency under load.

## Earlier benchmark records

The following k6 reports and soak measurements predate the query and
connection changes. They describe their respective images and test data.

### Short read workload

The [local k6 run](evidence/k6.txt) made 267 HTTP requests including setup. All 256 board checks passed. The aggregate rate was 2.10 requests per second with no failed HTTP requests. Each iteration slept three seconds. Ten synthetic sessions were reused as virtual users increased. The spike therefore represents 25 readers with at most ten distinct identities. Other local verification was also running. Use this as a functional baseline only.

| Scenario | Virtual users | Duration | Median | p95 | p99 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Smoke | 1 | 5 s | 76.71 ms | 111.94 ms | 115.08 ms |
| Baseline | 5 | 10 s | 64.25 ms | 328.90 ms | 337.25 ms |
| Load | 10 | 10 s | 52.00 ms | 600.58 ms | 613.45 ms |
| Ramp | 1–15 | 15 s | 29.67 ms | 53.49 ms | 55.80 ms |
| Spike | 25 | 6 s | 321.39 ms | 1.15 s | 1.17 s |
| Steady | 5 | 60 s | 35.09 ms | 72.86 ms | 112.69 ms |

The thresholds are p95 under 1.2 seconds per phase, fewer than 1% failed HTTP requests and more than 99% successful assertions. This run does not identify a breaking point. Two follow-up runs on the rebuilt container exceeded latency thresholds. During browser testing, 230 checks passed in 241 HTTP requests. Load, ramp and spike p95 reached 1.46 s, 1.32 s and 3.05 s. With browser testing stopped, 250 checks passed in 261 HTTP requests, but load and spike p95 reached 1.77 s and 2.34 s. Neither run had failed HTTP requests. The latency target is not reliably met on this host. The read-only phases did not measure long-duration behavior, CPU profiles, peak memory or queue lag.

The [Node 22.24 Docker run](evidence/k6-runtime.txt) on Node 22.24.0 passed the six phases with 267 requests, 256 successful checks and no failed requests. The p95 results in milliseconds were 51.14 for smoke, 138.41 for baseline, 404.99 for load, 63.68 for ramp, 564.74 for spike and 32.97 for steady reads. ClamAV was active and local browser testing was idle. The subsequent distroless build passed 250 checks over 261 requests but missed the load and spike targets with p95 of 1.58 and 1.25 seconds. The [local content safety run](evidence/k6-local.txt) passed all six phases, 256 checks and 267 HTTP requests, with a load p95 of 204.66 ms and a spike p95 of 506.94 ms. The runs do not isolate the effect of the runtime update.

A PostgreSQL `EXPLAIN (ANALYZE, BUFFERS)` check on the group 1 post ID cursor used an index-only scan of `feed` with four returned rows, four heap fetches and two shared-buffer hits. Planning took 12.378 ms and execution took 0.297 ms. This small seeded query does not measure full board latency.

## Independent review

The [author view](evidence/pending-small.webp) shows why a post is waiting and who can read it. The [desktop queue](evidence/automated-review.webp) and [dark narrow queue](evidence/automated-dark.webp) show the separate reviewer’s choices. The browser scenario checks text wrapping, keyboard confirmation, a canceled withdrawal, required decline reason, independent publication and withdrawal. The API tests check expiry, author access and export, rejected messages and photo combinations, suspensions, missing parents, self-review, duplicate requests and two reviewers racing to publish.

All 43 measured branches of `server/moderation.ts` and 18 of 20 branches of `web/held.tsx` were exercised. This measures the tested decisions, not the accuracy of abuse detection.

An initial run hit PostgreSQL’s five-second statement timeout during a concurrent offer test on the shared host. The unchanged operation passed on rerun. With the expanded suite, all simulated residents sharing a single address also reached the IP ceiling. Each resident now has a distinct documentation-range address in API tests. The rate limits in the application are unchanged.

Linux WebKit once left the second composer open even though the local suite passed. The revised scenario focuses the submit button, activates it with Enter and requires the response to include a hold ID. The local WebKit rerun passed. A second Linux run failed later at feed visibility. The full runner now starts the multi-account review with a clean database and independent rate-limit namespace and checks the publication response. The latest coverage includes separate general and isolated runs in all three engines. The earlier failures did not establish a single root cause.

## Role access and recovery

The [isolated role run](evidence/k6-roles.txt) passed all 500 checks over 486 HTTP requests. Five and then ten separate sessions checked their own role, moderation access and private-group visibility, changed bookmarks, retried the operation and verified their own saved state. Only the manager belonged to the private fixture group. Both the manager and moderator had review access in Maplewood.

A burst of 300 configuration reads from the same address received 56 expected HTTP 429 responses. All ten sessions completed the full sequence after the rate window. The workload accepted 403 only for the expected denials and 429 only in the burst. No unexpected HTTP failures occurred. Five-user, ten-user, burst and recovery p95 latencies were 247.65, 619.76, 80 and 164.36 ms respectively, below the 1,200 ms per-phase budget. This tests shared-address throttling and selected role boundaries. Full workflow stress and resource exhaustion limits remain open.

Use the isolated Compose setup below with a fresh project. Replace the middle command with `docker compose -p civictwine-mixed -f compose.yaml -f compose.benchmark.yaml --profile benchmark run --rm load run --quiet /work/roles.js`. Start each benchmark with a fresh database and quota window.

## Isolated mixed workload

Use a separate, disposable Compose project. The override clears host ports and keeps PostgreSQL and Redis data in memory. It requires Docker Compose with support for the reset tag. Start with the local demo configuration from `npm run setup`.

```sh
docker compose -p civictwine-mixed -f compose.yaml -f compose.benchmark.yaml --profile app up -d --build --wait api
docker compose -p civictwine-mixed -f compose.yaml -f compose.benchmark.yaml --profile benchmark run --rm load
docker compose -p civictwine-mixed -f compose.yaml -f compose.benchmark.yaml --profile app down
```

For the extended run, use `run --rm -e SOAK=1 load` in the second command. This keeps the initial five-user phase and increases the ten-user phase to 30 minutes.

The test uses ten distinct seeded sessions. Five users run for one minute and ten users run for five minutes. Each reads the feed, changes a private bookmark, retries with the same operation ID and checks the result before waiting eight seconds. The first smoke assertion incorrectly expected matching bodies. The API returns a replay flag, and the corrected smoke check verified that flag and the resulting bookmark.

The [mixed run](evidence/k6-mixed.txt) passed all 1,640 checks across 410 iterations and 1,651 requests including setup. No HTTP requests failed. The p95 values were 159.51 ms at five users and 94.68 ms at ten against a 1,200 ms budget. The combined median was 24.45 ms and p99 was 360.38 ms.

In 14 Docker stats samples per service, the highest observed CPU and memory values were 10.08% and 82.47 MiB for the API, 41.34% and 98.92 MiB for PostgreSQL and 24.07% and 4.38 MiB for Redis. These are samples during a shared workstation run, not continuous peak measurements. The short exercise does not cover a long soak or the entire role matrix.

### Thirty-minute soak

The [extended run](evidence/k6-soak.txt) passed 8,948 checks across 2,237 iterations and 8,959 HTTP requests, including setup. No HTTP requests failed. The workload averaged 4.77 requests per second. Both phases met the 1,200 ms p95 threshold.

| Concurrent users | Duration | Median | p95 | p99 | Maximum |
| --- | --- | --- | --- | --- | --- |
| 5 | 1 min | 49.83 ms | 539.53 ms | 840.48 ms | 970.11 ms |
| 10 | 30 min | 28.30 ms | 103.88 ms | 445.56 ms | 3.75 s |

The [51 samples per service](evidence/k6-samples.csv) recorded highest observed CPU and memory of 47.86% and 85.06 MiB for the API, 69.19% and 113.2 MiB for PostgreSQL and 32.40% and 4.727 MiB for Redis. Sampling started after warmup. Browser and integration tests shared the workstation. The local demo scanner was stopped during part of the run. The isolated workload does not exercise uploads. This measures bookmark writes, replay and readback under sustained light concurrency. It does not establish capacity for every role, maximum throughput, queue latency or production sizing.

## Targeted mutation checks

Run `node scripts/mutations.mjs` from the root. The reason-length probe initially survived when appeals and suspension reasons gained separate validation. A regression test now checks both sides of the 500-character limit for reports, suspensions and appeals. The expected assertions detected all 13 changes in isolated copies. They cover hosting and review permissions, seat boundaries, event capacity and recurrence, moderation decisions, positive integer IDs, reason length, strict command fields and a local hostname restriction. Other modules have no mutation score.

## Coverage and reproducibility

The collector requires passing general, review and membership runs for each engine. Each suite has its own database, rate-limit namespace and report directory. It rejects invalid branch counters and missing application modules. The browser fixture saves coverage for each instrumented page after its test. A V8 run emitted a negative count for an implicit authentication branch. An explicit early return now separates the unsuccessful challenge path after password processing. Tests verify that a wrong password and a duplicate registration both return a challenge without a code. A shared test address initially exhausted the request quota. Using the registered test account for those checks kept the application limit intact.

Run `npm run coverage` after setup. The command collects Vitest V8 output for the API and shared modules, Jest coverage for native modules and Istanbul browser instrumentation through Playwright. It restores a standard browser build afterward. See the [per-module results](evidence/coverage.json). Each application module must reach 100% branch coverage to pass. The gate checks for missing application modules. Build scripts, deployment tooling, SQL, native adapters outside JavaScript and platform behavior need their own verification. This run does not establish full project coverage.

Use `npm sbom --package-lock-only --sbom-format=cyclonedx` in both the root and mobile folders to generate dependency manifests. Application verification retains the two manifests in the `dependency-inventories` artifact for 14 days. Review and store them alongside an approved build. Do not include local credentials, browser traces containing sessions or private database dumps in published artifacts.
