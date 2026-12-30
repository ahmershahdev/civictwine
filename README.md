<p align="center">
  <img src="public/mark.svg" width="80" height="80" alt="Civictwine interlocking hearts">
</p>
<h1 align="center">Civictwine</h1>
<p align="center">
  A neighborhood network for sharing updates, organizing events, and helping neighbors.
</p>

<p align="center">
  <a href="#run-the-local-demo">Quick start</a> ·
  <a href="docs/ARCHITECTURE.md">Architecture &amp; API</a> ·
  <a href="docs/VERIFICATION.md">Test evidence</a> ·
  <a href="SECURITY.md">Security</a> ·
  <a href="https://github.com/ahmershahdev/civictwine/wiki">Wiki</a>
</p>

<p align="center">
  <a href="https://ahmershah.dev/projects/civictwine">Project page</a> ·
  <a href="https://ahmershah.dev/projects/civictwine/walkthrough-720.mp4">Watch the walkthrough (2:51)</a> ·
  <a href="https://ahmershah.dev/blogs/civictwine-who-gets-the-next-seat">Waitlist article (9 min)</a> ·
  <a href="https://ahmershah.dev/blogs/civictwine-case-study-two-trays-of-seedlings">Case study (10 min)</a>
</p>

> [!IMPORTANT]
> **Local demo only.** Use fictional data on an isolated workstation. Demo
> profiles let anyone switch identities and read verification codes. The
> [release checklist](docs/ROADMAP.md) remains open.

![Maplewood feed, event calendar, moderation queue, and profile settings in dark mode](docs/evidence/screens.webp)

[View the phone layouts](docs/evidence/narrow.webp) · [Android feed](docs/evidence/android-feed.webp) · [Review queue](docs/evidence/automated-review.webp)

## Run the local demo

The host checks use Node.js 22.19.0 and npm 10.9.3. Docker Compose runs the API with Node.js 22.24.0 in Linux containers. Start Docker, then run these commands from the repository root.

```sh
npm ci
npm run setup
docker compose --profile app --profile media up -d --build
```

Open [localhost:4310](http://localhost:4310) after the API starts. Check [service readiness](http://localhost:4310/health) or run `docker compose logs api`. The database and Redis listen on loopback ports 5419 and 6389. Stop services with `docker compose --profile app --profile media down`. The named database volume persists.

Setup creates a local `.env` with random secrets if the file is absent. The API applies checksummed migrations and seeds once in demo mode. Seeded names, conversations and pictures are fictional. Event dates depend on the initial seed date. The first browser visit opens Sofia’s feed. From **Settings**, sign out to choose a different local profile. Demo mode allows switching identities and displays verification codes locally. Never enable it on a public host.

### Try the roles

1. As Sofia, post an update, open comments, bookmark a post and message Lily. Visit **Explore** and request access to Oak Hill.
2. In another browser profile, choose Marcus Reed, the group manager. Open Oak Hill and approve the request under **Moderation → Members**. Review reports, edit rules and create invitations from the same section.
3. As Maya Bennett, plan a one-seat event. Have two other residents RSVP. Cancel the confirmed seat and check the second resident’s status.
4. Post a request on **Help board**, offer help from another account, accept the offer as the requester, mark it complete as the volunteer and leave feedback.

## Technology stack

| Layer | Implementation | Responsibility |
| --- | --- | --- |
| Web | React 19, TanStack Query, Tailwind CSS, Vite | Responsive feed, group administration, and live refresh |
| Mobile | Expo, React Native, SecureStore | Native sessions, queued text drafts, and camera posts |
| API | Node.js 22, TypeScript, Fastify, Zod | Identity, group permissions, and validated commands |
| Data | PostgreSQL 17, Redis 7 | Durable state and transactions, short-lived limits, and refresh signals |
| Media | ClamAV, sharp | Scan uploads, decode images, and produce WebP |
| Verification | Vitest, Jest, Playwright, axe, k6, Docker Compose | Domain, native component, browser, accessibility, and load tests |

### How changes reach neighbors

```mermaid
flowchart LR
    Browser["React web"] -->|Cookie| API["Fastify"]
    Phone["Expo mobile"] -->|Bearer token| API
    API -->|Transaction| DB[(PostgreSQL)]
    API -->|Limits and updates| Redis[(Redis)]
    Redis -->|Refresh signal via API| Browser
    API -->|Photo check| Scan["ClamAV and sharp"]
```

### Group data model

Membership connects a person to a community and determines their role there.
Each event has its own queue. A request can receive many offers and have one
assignee. See the [full ERD and API contracts](docs/ARCHITECTURE.md).

```mermaid
erDiagram
    people ||--o{ members : joins
    communities ||--o{ members : admits
    members ||--o{ held_submissions : submits
    communities ||--o{ posts : hosts
    posts ||--o{ replies : receives
    communities ||--o{ events : schedules
    events ||--o{ rsvps : queues
    people ||--o{ rsvps : submits
    communities ||--o{ requests : lists
    requests ||--o{ offers : receives
    people ||--o{ offers : makes
    people o|--o{ requests : fulfills
```

## Security and search visibility

The API checks membership and role on the server. Browser writes require an
exact origin and a custom header. Group commands use a UUID to recognize
retries. See the [security controls](docs/SECURITY-ENGINEERING.md) and
[private reporting instructions](SECURITY.md).

The authenticated website has no public catalog. HTML and API responses use
private caching and request no indexing. The crawler policy disallows all
paths. Keep personal profiles and group content out of search results,
sitemaps, and structured data. The public documentation is indexed separately
in [llms.txt](llms.txt) and [llms-full.txt](llms-full.txt).

## Develop on the host

Stop the API container first if it occupies port 4310. Run `npm run setup` after installing dependencies, then run the following.

```sh
npm run db
npm run migrate
npm run seed
npm run build
npm start
```

Run `npm run build` again after web edits and refresh the browser. `npm run dev` builds the browser once and watches the API. For a host process, enable photo uploads with `docker compose --profile media up -d scanner`. ClamAV requires time, network access for signatures and additional memory. Uploads fail closed if scanning fails. Check `docker compose --profile media ps` for scanner health. A failed connection or signature age over 72 hours triggers an unhealthy status. The age alert alone does not block uploads.

### Native app

From `mobile/`, run `npm ci`, then `npm start` with a compatible Expo development build. Use a simulator or development device with the API available. The Android emulator default is `http://10.0.2.2:4310`. Set `EXPO_PUBLIC_API_URL` to `http://localhost:4310` for a local iOS simulator, or an HTTPS origin for other devices. Production bundles require HTTPS. Sign in, register, reset a password or open the local demo. Manage groups and enroll an authenticator in the browser. Links such as `civictwine://groups/1/events` open a screen for active members in a configured native build.

The native app supports camera posts, pending text posts, chat, RSVPs, help offers and location-assisted group filtering. A physical device, push credentials and `EXPO_PUBLIC_PROJECT_ID` are needed for push testing. The native bundle command exports JavaScript for Android and iOS. Platform signing, installation and device tests are separate steps.

## Configuration

| Variable | Purpose |
| --- | --- |
| `ORIGIN` | Exact browser origin. The development default is `http://localhost:4310`. |
| `DEMO` | Set to `1` only for the isolated local sandbox. |
| `DATABASE_URL`, `POSTGRES_PASSWORD`, `REDIS_URL` | Local PostgreSQL and Redis connections. Compose supplies internal hostnames. |
| `MFA_KEY` | Separate 32-byte key encoded as 64 hex characters. Run `npm run setup` on an older demo to add it. Back up securely before enrollment. |
| `AUDIT_SECRET` | Server-only key for audit fields and single-use challenge proofs. |
| `CLAM_HOST` | ClamAV service on port 3310. |
| `DOCKER_CLI` | Optional absolute path to the Docker executable for the restore check on nonstandard installations. |
| `SMTP_URL`, `MAIL_FROM`, `BLOCKED_DOMAINS` | Use an SMTP URL with URL-encoded credentials. Implicit TLS on port 465 or `smtps` and required STARTTLS on other SMTP ports protect verification codes. Optional comma-separated domains also block subdomains. |
| `BLOCKED_PASSWORD_DIGESTS` | Optional comma-separated SHA-256 hex digests of known compromised values. Registration and reset reject matches without a network lookup. Never put a password or a member database in this list. |
| `PUSH_ENABLED` | Set to `1` only in a configured environment to enable outbound Expo push requests. |

## Verify changes

The [local verification record](docs/VERIFICATION.md) covers 80 API and domain tests,
18 native component tests, and 69 browser scenarios across three engines.
All 33 measured application modules reached 100% branch coverage. Device behavior,
external delivery, and release checks have separate requirements.

Install root and mobile dependencies and start the local database services. Test scripts create a disposable database on the local demo PostgreSQL instance. The tests require permission to create and drop their temporary database.

| Command | Checks |
| --- | --- |
| `npm run check` | TypeScript, ESLint, domain and API tests |
| `npm run format:check` | Prettier |
| `npm run build` | Production browser build and root type check |
| `npx playwright install chromium firefox webkit` then `npm run e2e` | Browser journeys. Build the web app first. |
| `npm --prefix mobile run check`, `npm --prefix mobile test`, `npm --prefix mobile run bundle` | Native types, Jest and Expo exports |
| `npm run coverage` | API, native and instrumented browser coverage. Fails below 100% branches per application module. |
| `npm run restore:check` | Dump and restore into a disposable database. Pause writes for the count comparison. |
| `node scripts/mutations.mjs` | Thirteen targeted changes to role, event, review, input and URL rules in disposable copies |
| `docker compose --profile benchmark run --rm load` | Short k6 read workloads against the running Compose demo API |
| `node scripts/build-index.mjs` | Regenerate both documentation indexes |

### Repeat the five-user Docker test

Run the following commands from the repository root after setup. Use a new
Compose project name for each run. This profile uses temporary database and
Redis storage and exposes no host ports. The application and test client
share a local image. The client connects over HTTP without database access.

```sh
docker compose -p civic-check -f compose.yaml -f compose.benchmark.yaml --profile app up --build -d --wait api
docker compose -p civic-check -f compose.yaml -f compose.benchmark.yaml --profile app --profile benchmark run --rm workflows
docker compose -p civic-check -f compose.yaml -f compose.benchmark.yaml --profile app --profile benchmark run --rm -e ROTATE=1 workflows
docker compose -p civic-check -f compose.yaml -f compose.benchmark.yaml --profile app down
```

The first run starts with five people, then runs two teams of five twice.
The second registers five accounts and rotates all five roles. It takes at
least ten minutes because it respects the posting limits. It also checks
authenticator enrollment, password reset, session revocation, and account
deletion. Stop the disposable project after a failure as well.

For smoke, spike, and recovery tests, see the
[workload descriptions and results](docs/VERIFICATION.md).

Read the [architecture and API guide](docs/ARCHITECTURE.md), [design decisions](docs/DESIGN.md), [security engineering plan](docs/SECURITY-ENGINEERING.md), [quality gates](docs/QUALITY.md) and [GitHub wiki](https://github.com/ahmershahdev/civictwine/wiki).

## Switching groups and finding neighbors

Open the group name to see joined groups, the current selection and **Browse groups**. Use the profile picture to open settings, saved posts or sign out. On a keyboard, use the arrow keys, Home, End and Escape. Each active account gets a short, randomly assigned handle such as `@mintfox37`. Search by display name or handle in **Neighbors**. Your handle stays the same when you change your display name. It is visible to other members who can see you and can link your identity across shared groups. Sign in with your email.

## Withdrawing an offer

On **Help board** or the native **Help** tab, select **Withdraw offer** and confirm. The requester receives a notice and you can offer again later. Once someone is assigned, withdrawal closes. If you’re the assigned volunteer and can’t make it, message the requester. New offers are limited to six per account in ten minutes to reduce notification spam.

## Moderation and spam protection

Every group has its own roles. The creator starts as manager. In the Maplewood demo, sign in as **Marcus Reed** and open **Moderation → Members → Manage** to assign a role. **Ben Larson** is a moderator. Review a member’s eligibility before changing their role.

- Managers assign roles, edit group rules and handle permanent bans. Moderators review reports, approve membership, remove content and temporarily suspend ordinary members for up to 30 days. They cannot change an existing suspension into a new one or lift a permanent ban.
- A report needs an independent reviewer. Reviewers cannot decide reports they submitted or see reports against themselves. An additional reviewer is needed if everyone eligible is involved. Only the reported message is available for review, never a private conversation history.
- Local rules screen for common English threats, abuse, credential requests, repeated text, promotional spam and more than two HTTPS addresses in a single field. Reports and appeals allow quoted language. Automated checks can miss abuse or block legitimate text. Members can report content, block a neighbor or appeal a suspension. A rule match alone does not ban anyone.

### What happens when a check flags your submission?

Posts, replies and help requests that match a known short link, unusual payment request or request for personal details go to a private queue. Open **Home feed** to see the reason or withdraw your text. Each account can have five items waiting across all groups. They expire after seven days.

On the website, open **Moderation → Reports → Automated checks** as a group moderator or manager. Check the context, then publish under the original author’s name or decline with a reason. The author receives a notice. Reviewers cannot decide their own submissions.

Flagged direct messages stay out of the queue. Revise the message before sending. If a photo accompanies flagged text, revise the text or remove the photo to request review. Local rules do not assess the meaning of a photo or verify the destination of a link.

The API enforces rolling limits per account across groups, devices and conversations. Changing the recipient does not reset a limit.

| Action | Maximum |
| --- | --- |
| Photo upload attempts, including damaged files | 3 per 10 minutes |
| Direct messages | 3 per minute |
| New help offers | 6 per 10 minutes |
| Replies | 6 per minute |
| Posts, help requests and event submissions | 4 per 10 minutes for each type |
| Reports | 5 per 10 minutes |
| New groups | 3 per hour |

Identical or near-identical text within each submission type is blocked for 60 seconds after case, spacing and punctuation normalization. The API returns HTTP 429 with a wait time. Retry after that interval. A rejected web form preserves the draft. Removing a photo lets you send text if the post limit still allows it.

## Photos, links and broken pages

- Choose a single JPEG, PNG or WebP up to 2,000,000 bytes. Each member gets three upload attempts per ten minutes across groups. The server checks the file signature, container length or end marker, MIME type and canonical base64 before scanning with ClamAV. Images must decode as a single frame with at most 16 million pixels. The server corrects orientation, strips metadata and saves only the compressed WebP, bounded to 1600 pixels per side and 2 MB. Compression can increase the size of a very small source.
- A rejected, corrupt or unscanned file cannot be posted. Choose **Remove photo** to preserve your text and submit without an attachment. The original file is never offered for download. A scan reduces risk but cannot guarantee a file is harmless.
- Use a complete HTTPS address for a link. Explicit URLs with unsafe schemes, embedded credentials, numeric hosts, local suffixes, unusual ports or malformed escapes are rejected. Addresses remain plain text. Civictwine does not open, preview or verify external sites. A valid address may still be broken or malicious.
- The website suppresses image selection, dragging and the image context menu. Text can still be selected. These controls cannot prevent screenshots or saving an image that a member can already view.
- [Try the 404 page](http://localhost:4310/missing). Unknown browser paths return a themed page with a home link. Unknown API paths return JSON. Both use HTTP 404. Private pages use descriptive titles, metadata, no-store caching and noindex. There are no public pages to submit to search engines.

## Local-only scope and exceptions

Civictwine includes a browser website and an Expo app for Android and iOS. Use the website for the complete local demo. No public host or connected phone is required.

| Owner-approved exception | What can be verified locally | What remains unverified |
| --- | --- | --- |
| No deployment | Loopback Docker demo, browser workflows, seed and restore, local verification codes, dependency inventories and CI | Public hosting, production mail delivery, public indexing, signed distribution and a live release |
| No connected phone | Android 15 emulator smoke test with Expo Go, JavaScript exports, Jest tests, simulated permissions, link handling, offline replay and API concurrency | Physical camera, GPS, notifications, app resume, operating system storage and device performance |

The demo displays verification codes, so it cannot establish real mailbox ownership. Use fictional data. The phone exception does not certify native builds or replace compatible emulator checks. Coverage, security, accessibility and load targets remain in effect. See the [verification record](docs/VERIFICATION.md) and [milestone history](https://github.com/ahmershahdev/civictwine/milestones?state=closed).

### Local demo closeout

On December 30, 2026 the owner approved closing M8–M10 for the local demo with unfinished release work explicitly deferred. The unchecked requirements remain release blockers. No deployment, release tag or distribution package is planned for this handoff.

| Milestone | Verified locally | Deferred before release |
| --- | --- | --- |
| [M8](https://github.com/ahmershahdev/civictwine/issues/8) | Desktop and phone-width layouts, keyboard and axe checks, role restrictions, upload limits, recovery, dependency and runtime scans | Manual screen-reader speech checks, full security control review, native release review and wider overload testing |
| [M9](https://github.com/ahmershahdev/civictwine/issues/9) | Server, mobile component and three-engine browser tests, Android emulator smoke test, five and ten sessions, throttling, recovery, a prior 30-minute soak and 100% measured application branch coverage | Complete role and device matrix, expanded mutation and stress tests, standalone Android and iOS automation and native performance measurements |
| [M10](https://github.com/ahmershahdev/civictwine/issues/10) | Clean CI build, local Docker demo, restore, dependency inventories, screenshots and documentation | Rerun the full release workflow after M8 and M9 pass, review updated inventories and obtain separate release approval |

Windows supports the Android emulator used here. It has no local Xcode or iOS simulator. The owner excluded public deployment and testing on a connected phone. Those scope decisions do not waive the release requirements for emulator testing, security or coverage.

[Contributing](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Security policy](SECURITY.md) · [Apache-2.0](LICENSE)
