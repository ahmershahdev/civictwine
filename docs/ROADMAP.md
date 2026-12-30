# Civictwine enterprise delivery roadmap

The [verification report](VERIFICATION.md) records implementation progress, measured checks and release blockers. Unchecked items still require verification. Incrementally implement, test and verify each workstream. Dates remain open until estimated. Each milestone has one tracking issue with two detailed workstreams and explicit acceptance checks.

## Local acceptance scope

The owner excluded hosted deployment and physical-phone testing on December 29, 2026. M2 uses synthetic inbox codes and a local password denylist. M7 uses simulated permissions, retry and account isolation tests plus Android and iOS JavaScript exports. Real device delivery, hardware performance, operating system storage and production mail remain unverified. These exceptions do not waive independent M8 security and accessibility checks, the M9 coverage and performance gates or the M10 verification record. See the [scope and exceptions](https://github.com/ahmershahdev/civictwine#local-only-scope-and-exceptions).

On December 30, 2026 the owner approved closing M8–M10 for the local demo with unfinished release work explicitly deferred. The unchecked requirements remain release blockers. No deployment, release tag or distribution package is planned for this handoff. The decision applies only to closing the local tracking items. Before release, reopen the relevant work, complete each unchecked item and pass the original exit criteria below. See the [verification record](VERIFICATION.md).

## M1 - Product research, domain architecture and delivery foundation

- [x] Define product scope, roles, journeys, original design and accessibility targets. Analyze at least three relevant design/product references and meaningful industry workflows. Document role/action matrix, logical ERD, architecture, domain invariants, security threats, data licensing and local sandbox boundaries. Roles: Resident, community organizer, verified volunteer, moderator, group administrator, administrator.
- [x] Establish repository conventions, pinned toolchains, modular architecture, API contracts, fixtures, Compose plan, CI and test strategy. Planned stack: React Native/TypeScript, React Native Web where useful, native modules, secure storage, SQLite/TanStack Query, Node/TypeScript API, PostgreSQL, Redis, background queues, Android/iOS.

**Exit criteria:** Both workstreams meet acceptance, required checks pass, risks and actual verification are documented. Update tests and final evidence before closing the milestone.

## M2 - Secure platform, identity and test foundation

- [x] Implement supported registration/invitation, verified normalized unique and non-disposable email policy, strong password authentication and MFA where accounts apply, scoped RBAC/tenancy, session/token lifecycle, admin bans/appeals and role/action tests.
- [x] Implement typed validation, protected API, CSRF and nonce CSP for browser surfaces, rate limits, authorization and safe projections, audit, quarantine scanning, signature/replay defense, secure local configuration, CI gates and baseline integration/smoke tests. Add mobile secure storage, native permissions, device/session lifecycle and offline safety.

**Exit criteria:** Both workstreams meet acceptance, required checks pass, risks and actual verification are documented. Update tests and final evidence before closing the milestone.

## M3 - Community, membership and identity

- [x] Neighborhood communities, membership invites, verified roles, privacy settings, profile and location granularity.
- [x] Community creation, discovery, membership approval, group rules, roles and permission boundaries.

**Exit criteria:** Both workstreams meet acceptance, required checks pass, risks and actual verification are documented. Update tests and final evidence before closing the milestone.

## M4 - Social feed, discovery and messaging

- [x] Posts, media uploads, reactions, threads, ranking, follow and filter, discovery by approximate region.
- [x] Real-time scoped chat, unread state, notifications, reconnect and abuse controls, social graph/block relationships.

**Exit criteria:** Both workstreams meet acceptance, required checks pass, risks and actual verification are documented. Update tests and final evidence before closing the milestone.

## M5 - Events and local support requests

- [x] Event planning, RSVP, capacity, waitlist and notifications, recurring events and volunteer tasks.
- [x] Local requests, volunteer offers, assignment/confirmation, status, feedback/report and conflict prevention.

**Exit criteria:** Both workstreams meet acceptance, required checks pass, risks and actual verification are documented. Update tests and final evidence before closing the milestone.

## M6 - Moderation and administration

- [x] Report review, content actions, temporary/permanent bans, appeals, blocklists and community administrator controls.
- [x] Community analytics, privacy export/delete, accessibility and multilingual text support, audit and moderation workload.

**Exit criteria:** Both workstreams meet acceptance, required checks pass, risks and actual verification are documented. Update tests and final evidence before closing the milestone.

## M7 - Real-time and offline mobile resilience

- [x] Optimistic posting with reconciliation, safe draft queue, location permission and coarse geolocation, push and media cache.
- [x] Concurrent RSVP/assignment, feed pagination consistency, message reconnect/replay, abuse loads and mobile visual performance.

**Exit criteria:** Both workstreams meet acceptance, required checks pass, risks and actual verification are documented. Update tests and final evidence before closing the milestone.

## M8 - Design excellence, security and operational resilience

- [ ] Complete purposeful mobile/web interfaces and all loading, empty, errors, offline/reconnect, accessibility, Light and Dark web themes, native theme support and responsive workflows. Add public-page SEO, structured data, breadcrumbs, clean URLs, gzip/Brotli, safe caching/invalidation, 404, public-only llms.txt and performance/visual reviews where relevant.
- [ ] Verify threat model, injection, access/tenant checks, signatures and audit, replay/races, abuse controls, resource/PDoS, malicious/corrupt file quarantine and scanner failure, secret/dependency/container scans, data retention, backup/restore, observability and safe recovery. Stalking/location leakage, harassment, private groups, spam/bots, malicious uploads, doxxing, abusive reports and message auth.

**Exit criteria:** Both workstreams meet acceptance, required checks pass, risks and actual verification are documented. Update tests and final evidence before closing the milestone.

## M9 - Full branch coverage, E2E, concurrent users and stress repair

- [x] Pass the [application branch gate](VERIFICATION.md) in all 33 measured server, shared, mobile and web modules. Exercise all 29 group command types with five and ten Docker sessions.
- [ ] Require 100% scoped first-party project-wide branch coverage with module gates and documented generated/vendor exclusions only. Build role/action-to-test matrix. Exercise every supported task, failure, retry and denied action with unit, integration, contract, E2E and specific regression tests. Unit/component tests with Jest/RNTL and native E2E with Detox or Maestro on actual/simulated Android and iOS where compatible. Test permission denial, push, deep links, app resume, screen sizes, biometrics adapter, secure storage, offline queues, reconnect, camera/media/GPS capabilities as applicable, accessibility and native performance. Browser Playwright covers the website and operations UI.
- [ ] Run local Docker-backed smoke and complete workflows with 5 then 10 independent concurrent users or clients across roles, including race barriers. Use native E2E for mobile and Playwright for browser surfaces; run k6 load/stress/spike/soak on local environment, container restarts, faults, backup/restore, security and usability. Record failures, repair bugs, add regressions and rerun.

**Exit criteria:** Both workstreams meet acceptance, required checks pass, risks and actual verification are documented. Update tests and final evidence before closing the milestone.

## M10 - Release validation, portfolio documentation and wiki

- [ ] Reproduce clean clone build and seed, run full CI/coverage, E2E and 5/10-user scenarios, load/stress, security, data integrity and stack-specific evaluation. Fix release blockers and retest. Publish measured reports, reproducible commands, limitations, SBOM, local Docker demo and release tag. Hosted deployment and public distribution are excluded.
- [x] Create original logo, actual architecture/ERD and stack diagrams (Mermaid), accurate setup, demo, API/user guides, model cards where appropriate, real screenshot grid (2x2 or 3x3) with alt text and aligned formatting. Update accurate public llms.txt/llms-full.txt and GitHub wiki/sidebar. Verify links and real evidence.

**Exit criteria:** Both workstreams meet acceptance, required checks pass, risks and actual verification are documented. Update tests and final evidence before closing the milestone.
