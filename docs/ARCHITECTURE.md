# Civictwine architecture

Civictwine runs as a modular TypeScript application. The API owns membership checks and state transitions. The browser and Expo app share TypeScript projections and action types. A private group requires an invitation. Public groups expose their name, region, rules and membership count to signed-in people, and require approval to read content.

```mermaid
flowchart LR
    W["React and TanStack Query"] -->|cookie and same-origin JSON| API
    M["Expo and React Native"] -->|bearer and JSON| API
    M --> K["SecureStore session and draft queue"]
    API["Fastify routes"] --> R["Read models and policy"]
    API --> C["Validated commands"]
    R --> PG[(PostgreSQL)]
    C --> PG
    API -->|photo in memory| AV["ClamAV and sharp"]
    API --> RDS[(Redis)]
    RDS -->|invalidation only| SSE["Server-sent events"]
    SSE --> W
    API -->|verification in non-demo mode| MAIL["SMTP"]
    PG --> J["Notification and retention jobs"]
    J -->|optional generic notification| E["Expo Push API"]
```

## Logical data model

See the ordered migrations in `server/sql`. Foreign keys preserve identity references after account anonymization. Reports reference different content tables by kind and subject. The application validates those references inside a group transaction.

```mermaid
erDiagram
    people ||--o{ sessions : authenticates
    people ||--o{ members : joins
    communities ||--o{ members : admits
    members ||--o{ held_submissions : submits
    communities ||--o{ invitations : issues
    communities ||--o{ posts : hosts
    people ||--o{ posts : writes
    posts ||--o| images : attaches
    posts ||--o{ replies : receives
    posts ||--o{ reactions : receives
    people ||--o{ replies : writes
    people ||--o{ reactions : adds
    people ||--o{ relationships : initiates
    people ||--o{ relationships : receives
    communities ||--o{ messages : scopes
    people ||--o{ messages : sends
    people ||--o{ messages : receives
    communities ||--o{ events : schedules
    people ||--o{ events : organizes
    events ||--o{ rsvps : queues
    people ||--o{ rsvps : submits
    communities ||--o{ requests : contains
    people ||--o{ requests : makes
    people o|--o{ requests : fulfills
    requests ||--o{ offers : receives
    people ||--o{ offers : makes
    communities ||--o{ reports : reviews
    people ||--o{ reports : files
    people ||--o{ reports : concerns
    people ||--o{ notices : receives
    communities ||--o{ notices : scopes
    people ||--o{ receipts : owns
```

The two links from people to reports distinguish the reporter from the
reported author. Audit rows store numeric references independently, so
they can outlive membership. The migration ledger tracks schema checksums.

## Command lifecycle

```mermaid
sequenceDiagram
    participant Client
    participant API as Fastify
    participant DB as PostgreSQL
    participant Cache as Redis
    Client->>API: Group action with operation UUID
    API->>API: Check session and parse command
    API->>Cache: Check write budget
    API->>DB: Begin transaction and insert receipt
    alt Existing operation
        DB-->>API: Stored fingerprint
        API-->>Client: Replay acknowledgement or conflict
    else New operation
        API->>DB: Lock group and enforce action policy
        alt Authorized and valid
            API->>DB: Apply change, audit and commit
            API->>Cache: Publish group ID
            API-->>Client: Action result
        else Denied or stale
            API->>DB: Roll back including receipt
            API-->>Client: Error and request ID
        end
    end
```

For text actions, a retry with identical input can reuse the receipt.
A changed payload with that UUID returns HTTP 409. Images also have a
receipt check before scanning. Refresh signals contain no message text.
Clients read the authorized snapshot again after a change.

## Access matrix

| Role | Access within a community | Limits |
| --- | --- | --- |
| Resident | Read and publish posts, attach photos, reply, react, save, follow, block, report, message, RSVP, offer and request help | Members only. Only the request owner selects a volunteer. Only the assignee can complete the task. |
| Verified volunteer | Resident actions and a verified role label | A manager checks eligibility and assigns the role. The signed audit record includes the new role and target. No extra access to addresses. |
| Organizer | Resident actions and creation of events and weekly series | Capacity applies independently to each occurrence. |
| Moderator | Organizer actions, invitations, admission, content review, temporary suspensions, restorations and moderation history | Cannot act on managers, peers or themselves. |
| Group manager | Moderator actions plus rules, promotions, role grants and permanent suspensions | Cannot demote a manager. Assign a successor before deleting an account. |
| Platform administrator | An account flag exists in the schema | No automatic cross-group access. Platform-wide administration is unfinished. |

Suspended members can see their reason and submit an appeal. Pending applicants cannot read the board. Blocking hides both sides of ordinary social reads and prevents direct interaction. Moderators see reported content for their group, including the specific reported message.

## Decisions and invariants

1. **Keep commands transactional.** A group row lock serializes changes within a group. This favors straightforward enforcement at neighborhood scale. Hot groups may require finer locks and instrumentation. A unique per-person operation UUID and payload digest prevent duplicate commands. Replaying an invitation cannot recover its original secret. Create a new code if delivery fails.
2. **Use ordered rows for RSVPs.** Admission is the first N remaining rows by sequence number, where N is capacity. Cancellation or suspension promotes the next row. Weekly dates are computed in the organizer's time zone. Suspensions clear outstanding offers and reopen unfinished assignments. A request has a single assignee. An owner can choose only a person who has offered and remains eligible.
3. **Separate private reads from invalidation.** The browser receives group refresh signals over SSE. Redis carries group IDs. The client fetches an authorized snapshot after a signal and periodically reconciles. Native chat polls while active. The board previews 200 recent messages. The web conversation view pages through stored messages in batches of 50, checks both memberships and blocks on each request, and reconciles on reconnect.
4. **Minimize device storage.** The native client stores a session token and at most five small pending text posts per account in SecureStore. Successful posts leave the queue in order. Other changes need a live connection. The board stays in memory. No local SQLite database is needed for this bounded queue.
5. **Fail closed for media.** Only an active member may submit a photo. Bytes stay in memory during the scanner check. A clean result must pass image decoding and WebP conversion before PostgreSQL storage. Private image reads require current membership and an unblocked author. The scanner and decoder still need production isolation and quota testing.
6. **Keep delivery asynchronous.** Notifications enter the notices table alongside changes. A job claims up to 20 due rows using row locks, retries up to five times and sends a generic push when enabled. Delivery can repeat after a crash. Receipt tracking and dead-letter operations remain open.

## API conventions

The browser uses a seven-day HttpOnly, SameSite Strict cookie. Mutation requests require an exact origin, JSON and the `X-Civic: 1` header. The native client omits cookies, supplies `X-Client: native` without Origin and uses a bearer token. All paths below are under `/api`. Errors return an error string and request ID.

| Method and resource | Purpose |
| --- | --- |
| GET config, POST demo | Discover isolated fixture profiles and start a demo session. The demo entry point is disabled outside demo mode. |
| POST challenge, verify, logout | Begin registration, sign-in or reset, exchange a single-use email code and any required second factor, revoke the current session |
| POST authenticator | Prepare a session-bound secret with the current password, enable with a fresh code, or disable with the password and a second factor |
| GET home | Signed-in profile, blocked accounts and visible communities |
| POST groups, redeem, profile, device | Create a group, redeem an invitation, edit a profile or register a device token |
| GET export, POST delete | Export account records as JSON or anonymize the account with explicit confirmation |
| GET :group/board, :group/feed?before=ID | Load a member snapshot or 20 older posts by descending identifier |
| GET :group/messages?peer=ID&before=ID | Page through one authorized conversation. Omit before for the latest 50. |
| GET :group/review, :group/image/:post, :group/updates | Read moderation data, an authorized image or refresh signals |
| POST :group/actions | Execute a strict command from `shared/commands.ts` with a UUID in `Idempotency-Key` |

For example, an authenticated member can reserve a seat by sending `{"type":"rsvp","id":1,"going":true}` to their group actions endpoint. Read the board after a successful write to determine confirmed or waitlisted status.

## Member handles and offers

Apply `005_usernames.sql` before the API upgrade. The migration backfills active accounts and generates a handle on registration. A transaction-scoped lock avoids competing for a candidate. The unique index enforces uniqueness and the active-account check prevents missing values. The allocator widens its numeric suffix after collisions and fails after 24 attempts. The handle is a display identifier, never an authentication credential. Profile changes cannot set it. Account deletion clears it. A previously used handle may eventually be reassigned.

Members can send `{"type":"withdrawOffer","id":12}` with the request ID to their group actions endpoint. The API takes the volunteer identity from the authenticated session. Assignment and withdrawal lock the same request. Only a pending offer can be withdrawn. Stale operations return HTTP 409 and a replay of an earlier operation cannot remove a later offer.

## Private review

Migration `004_review.sql` adds a queue keyed to group membership. A successful submission can return `{"held":17}` instead of being visible to members. Only the author receives it in `board.pending` and their export. Independent group reviewers see the oldest 50 items in `review.held`. The queue stores validated text and context, never file bytes. A per-author transaction lock protects the five-item cap across groups.

Use group actions `{"type":"withdraw","id":17}` as author, `{"type":"decide","id":17,"publish":true}` to publish or `{"type":"decide","id":17,"publish":false,"reason":"Please use the full address."}` to decline. Approval rechecks the author’s membership, current text rules, parent availability and relationship restrictions. Consuming the hold, writing the decision, inserting approved content and notifying its author share one transaction. Stale decisions return HTTP 409. On an idempotent replay, refresh the board before displaying status.

Back up the database before migration. For rollback, stop writes, preserve pending decisions and roll back the API and clients together. Keep the additive table until the review backlog is reconciled. Older builds cannot process it and do not enforce holds.

## Authenticator recovery

Registered residents can enable a time-based authenticator in browser settings. Enrollment requires the current password. The API seals each random seed with AES-GCM using a dedicated server key and the user ID as associated data. Redis holds an encrypted setup value for five minutes. A fresh code confirms enrollment, which issues eight single-use recovery codes. The database stores their hashes. Only the signed-in user sees the original codes at setup.

The [OTPAuth](https://github.com/hectorm/otpauth) library checks six digits within one 30-second interval on either side of the server clock. The server locks the account before checking monotonic time steps or consuming a recovery code. Password reset and sign-in use the same factor checks. Reset and session issuance share a transaction. Changes to enrollment revoke other sessions. Keep the encryption key separate from database backups and recover it before starting a restore. The application has no operator bypass for a lost authenticator and exhausted recovery codes.

## Operations

The API process also runs the job timers. PostgreSQL stores durable records, signed audit fields and migration checksums. Redis holds short-lived verification challenges, request counters and invalidation channels. Keep each environment separate. Apply additive migrations before starting clients. Back up before schema changes and restore to a new database to validate a rollback. Never edit an applied migration.

The local setup shares the database owner role and has no TLS between services. A production deployment needs separate database principals, encrypted connections, managed secrets, tested key rotation, centrally monitored logs and a reviewed retention schedule.
