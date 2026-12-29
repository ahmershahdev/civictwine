<img src="public/mark.svg" width="54" alt="Civictwine interlocking hearts">

# Civictwine

Civictwine connects neighbors through local groups, conversations, events and offers of help. The local demo includes a responsive React app, an Expo client, a TypeScript API, PostgreSQL, Redis and fictional residents.

**Development status.** This is a working development build. The [verification report](docs/VERIFICATION.md) records 50 passing tests and 71.83% branch coverage against the 100% [release requirement](docs/ROADMAP.md). Keep the demo on an isolated workstation.

![Four desktop views showing the Maplewood feed, event calendar, moderation queue and dark profile settings](docs/evidence/screens.webp)

[View events, help, neighbors and settings at 390 px](docs/evidence/narrow.webp)

## Run the local demo

The host checks use Node.js 22.19.0 and npm 10.9.3. Docker Compose runs the API with Node.js 22.24.0 in Linux containers. Start Docker, then run these commands from the repository root.

```sh
npm ci
npm run setup
docker compose --profile app up -d --build
```

Open [localhost:4310](http://localhost:4310) after the API starts. Check [service readiness](http://localhost:4310/health) or run `docker compose logs api`. The database and Redis listen on loopback ports 5419 and 6389. Stop services with `docker compose --profile app --profile media down`. The named database volume persists.

Setup creates a local `.env` with random secrets if the file is absent. The API applies checksummed migrations and seeds once in demo mode. Seeded names, conversations and pictures are fictional. Event dates depend on the initial seed date. The first browser visit opens Sofia’s feed. From **Settings**, sign out to choose a different local profile. Demo mode allows switching identities and displays verification codes locally. Never enable it on a public host.

### Try the roles

1. As Sofia, post an update, open comments, bookmark a post and message Lily. Visit **Explore** and request access to Oak Hill.
2. In another browser profile, choose Marcus Reed, the group manager. Open Oak Hill and approve the request under **Moderation → Members**. Review reports, edit rules and create invitations from the same section.
3. As Maya Bennett, plan a one-seat event. Have two other residents RSVP. Cancel the confirmed seat and check the second resident’s status.
4. Post a request on **Help board**, offer help from another account, accept the offer as the requester, mark it complete as the volunteer and leave feedback.

### Develop on the host

Stop the API container first if it occupies port 4310. Run `npm run setup` after installing dependencies, then run the following.

```sh
npm run db
npm run migrate
npm run seed
npm run build
npm start
```

Run `npm run build` again after web edits and refresh the browser. `npm run dev` builds the browser once and watches the API. Enable photo uploads with `docker compose --profile media up -d scanner`. ClamAV requires time, network access for signatures and additional memory. Uploads fail closed if scanning fails.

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
| `PUSH_ENABLED` | Set to `1` only in a configured environment to enable outbound Expo push requests. |

## Verify changes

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
| `docker compose --profile benchmark run --rm load` | Short k6 read workloads against the running Compose demo API |
| `node scripts/build-index.mjs` | Refresh the long documentation index |

Read the [architecture and API guide](docs/ARCHITECTURE.md), [design decisions](docs/DESIGN.md), [security engineering plan](docs/SECURITY-ENGINEERING.md), [quality gates](docs/QUALITY.md) and [wiki source](docs/wiki/Home.md).

[Contributing](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Security policy](SECURITY.md) · [Apache-2.0](LICENSE)
