# Security engineering and threat model

The following controls are release requirements. See the [verification record](VERIFICATION.md) for the tested subset.

## Content policy

Text checks run locally on the API. Explicit abuse patterns are rejected. Ambiguous English payment or personal-data requests and selected shorteners trigger independent review for posts, replies and help requests. Private messages matching these checks are rejected without adding them to the queue. Reports of private messages remain a separate, user-initiated action. Do not treat an automated result as grounds for a ban.

Pending text is protected by group and role checks. Staff can see authors. Account deletion cascades through membership. Pending text becomes inaccessible after seven days and the hourly cleanup job deletes expired records. Signed audit entries record action and identifiers without copying the text. Decision notices can contain the reviewer’s explanation and are subject to the 90-day notice cleanup. Backups have a separate retention lifecycle.

The checks can miss indirect, multilingual or disguised requests, and legitimate advice may trigger review. Test both allowed and denied actions when changing the policy. See the OWASP guidance on [authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) and [logging](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).

Uploaded originals are held in memory and discarded. An unavailable scanner, malformed scan response or failed decode prevents publication. The API limits concurrent processing, decoded pixels and encoded sizes, strips image metadata, and checks membership and blocks on every photo read. It never resolves member-supplied URLs or embeds them as links. Browser context-menu suppression is a usability preference. Only server authorization controls access.

Review disposable domains before adding them to the local denylist. For an incorrect match, the local operator can review the domain and adjust the configured entries. Keep password-denylist inputs separate from user records. Follow the [OWASP upload guidance](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) and [SSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html) when extending ingestion.

## Abuse controls

The server applies local text rules to published fields and direct messages before writing content. The policy covers common English phrases and simple flooding patterns. It cannot assess the meaning of photos, other languages or every obfuscation. Reports and appeals permit quoted text while retaining URL validation.

Redis uses a sorted set for each account and action. A single script removes expired entries and reserves a slot using Redis time. A separate keyed fingerprint expires after one minute. No raw message or photo is stored in these rate keys. A rejection includes Retry-After in seconds. A successful operation replay returns its existing receipt. Uploads reserve capacity before scanning, so failed and simultaneous attempts may consume capacity. A later database failure does not roll back a Redis reservation. Losing Redis data resets the windows. See the [limits](https://github.com/ahmershahdev/civictwine#moderation-and-spam-protection).

## Current trust boundaries

| Threat | Current control | Residual risk |
| --- | --- | --- |
| Location disclosure and stalking | A member chooses whether to share a region. Native location filtering uses the resolved city and never sends coordinates to this API. Blocks apply in both directions. | Text, photos and event descriptions can reveal location. Evaluate device geocoding privacy and metadata leakage before rollout. |
| Group boundary violations | Every board and review read checks current membership. Commands check group, role and object. Private groups use expiring single-use invitations. | Test stale sessions, multiple processes and account removal during concurrent changes. |
| Replay, sign-in abuse and credential theft | Argon2id, hashed opaque sessions, single-use proof in Redis, email and IP counters, reset revocation, optional authenticator verification, strict origins and custom JSON request headers. | Authenticator enrollment, one-time recovery and revocation are tested on synthetic accounts. Offline digest screening covers only supplied values. Production mail delivery and key rotation are unverified. |
| Malicious uploads | Size checks, two concurrent scans per process, INSTREAM scanning, decoded pixel limits, re-encoding and authorized reads. | Live ClamAV accepted a generated PNG and rejected the EICAR fixture. Docker queries the running scanner once per minute. Two failed checks after startup mark the service unhealthy for unavailable, malformed, future or older-than-72-hour definitions. This is an operational alert. Only a failed scan blocks uploads on scanner availability grounds. The API process still performs decoding. Each account has three upload attempts per rolling ten minutes. Invalid containers count toward the limit. Worker isolation and persistent storage quotas remain open. |
| Harassment and malicious reports | Unread state and chat are limited to participants. Reports reference existing content. Reviewers see only the reported message. Members can block, report and appeal. | Invalidation timing can reveal group activity. Verify policy for conflicts of interest and stronger abuse quotas. |
| Unavailable dependencies | Health checks, bounded connection waits, fail-closed uploads, expiring sessions, retries and PostgreSQL restore rehearsal. | Redis outages, overloaded queues and sustained stress need additional fault injection. |

Do not publish the demo environment. Its login selector, simulated email verification and single local database owner are for development only. Never reuse a demo database for real accounts.

## Security baseline

- Use OWASP ASVS 5.0 Level 2 as a traceable control baseline. Maintain a threat model with assets, trust boundaries, abuse cases, controls, residual risk, security test identifiers and evidence. Review OWASP API, web and generative-AI risks.
- Validate requests at every boundary with typed schemas, field allowlists, strict size/depth limits and safe output encoding. Reject MongoDB operator injection, SQL injection if SQL is introduced, mass assignment, prototype pollution, template/command injection, path traversal, unsafe redirects, SSRF, XXE, XSS, CRLF, request smuggling and insecure deserialization. Allowlist query filters and projections to prevent overfetching private fields. Use parameterized queries and safe driver APIs.
- Authenticate with verified, normalized, unique email and email ownership checks; disposable-domain detection with maintained policy/list, typo feedback and review path for false positives. Strong passwords (length, breached-password blocklist, no arbitrary forced rotation), Argon2id or an appropriately configured vetted password hasher, MFA and recovery codes, hashed expiring one-time verification/reset tokens, session revocation, secure HttpOnly SameSite cookies, rotation and replay defense. Avoid enumeration, brute-force lockout abuse and credential stuffing. Recovery and invite flows receive equal protection.
- Enforce RBAC, tenant/object/field-level authorization and least privilege for services, owners and admins. Reject IDOR/BOLA, privilege escalation, stale access, cross-tenant query/cache leaks, and unauthorized GraphQL/API projections if applicable. Re-check permissions for every sensitive action.
- Apply CSRF tokens and origin checking for cookie-authenticated mutations, nonce-based CSP (fresh per HTML response, no unsafe-inline/eval), HSTS when HTTPS is active, restrictive framing, MIME sniffing and referrer/permissions policy, CORS allowlists, HTTPS and secure cookie settings. Test headers and session handling. Local development has an explicitly isolated configuration.
- Rate limits and throttling per IP/account/tenant/route, auth and sensitive operation quotas, payload/connection/request timeouts, concurrency and queue caps, slow-client protection, resource ceilings, backpressure and graceful 429/503; guard DoS, application-layer flooding and permanent denial-of-service (PDoS) scenarios such as destructive state changes or resource exhaustion. Never claim full DDoS immunity.
- Record suspicious activity, temporary cooldowns/suspensions, reviewed permanent bans and scoped blocklists for accounts, tokens and abusive sources. Include reason, actor, duration, expiration, revocation and appeal/unban. Prevent evasion without collecting unnecessary PII. Enforce at API, sockets, background jobs and AI action boundaries.
- Audit security and business events with actor, tenant, request ID, action, outcome, timestamp, policy decision and redacted before/after fields as appropriate. Tamper-evident append-only audit records; hash chain or signature with verification and restricted keys where integrity requirements warrant. Keep secrets and raw sensitive prompts out of logs.
- Store secrets only in environment/secret stores, never in Git, images, frontend bundles or model artifacts. Use key rotation, short-lived scoped service credentials, secure random tokens and encryption in transit/at rest according to data risk. Verify HMAC or asymmetric digital signatures for webhooks and signed business artifacts, validate timestamps, prevent replay and use constant-time verification through established libraries.
- Apply transactions, unique constraints, atomic conditional updates, optimistic versions, idempotency keys, outbox/inbox deduplication, lease expiry, and retry policies to preserve invariants under duplicate/out-of-order events, race conditions, timeouts and concurrent requests. Validate stale edits and compensation paths.
- Keep public media and private objects separate. Upload to quarantine, allowlist extensions and MIME/magic bytes, enforce per-file/user/tenant quotas and decompression limits, reject truncated/corrupt/polyglot/malformed content, sanitize names, re-encode images when appropriate, parse documents in constrained workers, isolate untrusted content, verify content hashes and scan with ClamAV using updated signatures. Scanner outage fails closed or leaves in quarantine. Serve screened files only with access control and safe Content-Disposition. Test with harmless EICAR fixture, malformed files, archive bombs simulated safely, oversized uploads, and path traversal cases.
- Maintain privacy-by-design, data minimization, retention and deletion rules, consent where needed, account export, backup/restore tests, secure logs, scoped access and safe demo data. Never use real customer records in test fixtures or model training without authorization.
- CI/CD: dependency/lockfile review, SAST (CodeQL or equivalent), dependency audits, secret scanning (Gitleaks), SBOM, container and IaC scan (Trivy), minimal workflow permissions, pinned action SHAs, isolated PR jobs, no untrusted PR secret exposure, reproducible artifacts, image digest pins and provenance/signatures where supported. No automatic hosted deployment without authorization. Patch cadence and security reporting in SECURITY.md.

## Mobile attack surface (OWASP MASVS)
- Use Keychain/Keystore-backed secure storage for device credentials, minimize local data, secure refresh-token rotation, authenticated transport and revocation across logout or device loss.
- Validate deep links and app links, intents, platform channels/native modules and permission requests. Request location/camera/microphone/BLE/biometric access only for user-visible functionality; handle denial and revocation. Use correct platform signing and test authentic update paths.
- Encrypt or avoid caching sensitive data, keep secrets out of push notifications and backups, prevent screen/clipboard leakage where warranted, avoid insecure debug builds in releases, handle compromised-device signals proportionately, and verify secure session restoration.
- Bound offline data and queues per account. Stale prices, capacity, permissions and ledger state are revalidated server-side before applying mutations. Use idempotency/version checks and explicit conflicting/unsent state. Logout clears appropriate local material without losing server state.
- Validate all camera, file, media and device inputs before ingestion. Enforce authorization on server independently of native UI. Demonstrate OWASP MASVS scope with a control matrix and mobile platform tests.

## Project-specific abuse and failure cases

Stalking/location leakage, harassment, private groups, spam/bots, malicious uploads, doxxing, abusive reports and message auth.

Validate the complete journey using authorized/synthetic accounts and local fixtures. Record user/role, request IDs, expected/observed state, and actual remediation/retest evidence.

Resident joins neighborhood, creates post, messages member, RSVPs and volunteers for task; group admin moderates reports and bans repeat abuser; reconnect and competing RSVP tests preserve capacity.

## Release evidence

Maintain a control-to-test matrix. Release gates include authorization, data integrity, malware quarantine, resource limits, secrets/dependency scans, and project-specific adversarial cases. Fix release-blocking defects and document actual results, incident response, recovery and residual issues.

## References

- [OWASP ASVS](https://asvs.owasp.org/)
- [OWASP MASVS](https://mas.owasp.org/)
- [OWASP File Upload guidance](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)
- [OWASP LLM prompt injection guidance](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html)
