# Civictwine

Run the [local demo](https://github.com/ahmershahdev/civictwine#run-the-local-demo) to try neighborhood posts, chat, waitlists, volunteer assignment and community moderation. The browser and Expo app use the same API. See [Verification](../VERIFICATION.md) for measured checks and release blockers.

## Local-only scope and exceptions

Civictwine includes a browser website and an Expo app for Android and iOS. Use the website for the complete local demo. No public host or connected phone is required.

| Owner-approved exception | What can be verified locally | What remains unverified |
| --- | --- | --- |
| No deployment | Loopback Docker demo, browser workflows, seed and restore, local verification codes, dependency inventories and CI | Public hosting, production mail delivery, public indexing, signed distribution and a live release |
| No connected phone | Android 15 emulator smoke test with Expo Go, JavaScript exports, Jest tests, simulated permissions, link handling, offline replay and API concurrency | Physical camera, GPS, notifications, app resume, operating system storage and device performance |

The demo displays verification codes, so it cannot establish real mailbox ownership. Use fictional data. The phone exception does not certify native builds or replace compatible emulator checks. Coverage, security, accessibility and load targets remain in effect. See the [verification record](../VERIFICATION.md) and [milestone history](https://github.com/ahmershahdev/civictwine/milestones?state=closed).

### Local demo closeout

**Release blocked.** The 134 behavioral tests passed. The [verification record](../VERIFICATION.md) covers 1,220 of 1,319 measured branches (92.49%). All 99 untested branches are in the browser client.

On December 30, 2026 the owner approved closing M8–M10 for the local demo with unfinished release work explicitly deferred. The unchecked requirements remain release blockers. No deployment, release tag or distribution package is planned for this handoff.

| Milestone | Verified locally | Deferred before release |
| --- | --- | --- |
| [M8](https://github.com/ahmershahdev/civictwine/issues/8) | Desktop and phone-width layouts, keyboard and axe checks, role restrictions, upload limits, recovery, dependency and runtime scans | Manual screen-reader speech checks, full security control review, native release review and wider overload testing |
| [M9](https://github.com/ahmershahdev/civictwine/issues/9) | Server, mobile component and three-engine browser tests, Android emulator smoke test, five and ten sessions, throttling, recovery and a 30-minute soak | 100% branch coverage, complete role and device matrix, expanded mutation and stress tests, standalone Android and iOS automation and native performance measurements |
| [M10](https://github.com/ahmershahdev/civictwine/issues/10) | Clean CI build, local Docker demo, restore, dependency inventories, screenshots and documentation | Rerun the full release workflow after M8 and M9 pass, review updated inventories and obtain separate release approval |

Windows supports the Android emulator used here. It has no local Xcode or iOS simulator. The owner excluded public deployment and testing on a connected phone. Those scope decisions do not waive the release requirements for emulator testing, security or coverage.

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

![Maplewood feed, events, report review and profile settings](https://raw.githubusercontent.com/ahmershahdev/civictwine/main/docs/evidence/screens.webp)

- [Roadmap](../ROADMAP.md)
- [Architecture](../ARCHITECTURE.md)
- [Design](../DESIGN.md)
- [Security](../SECURITY-ENGINEERING.md)
- [Quality](../QUALITY.md)
- [Verification](../VERIFICATION.md)

[Repository](https://github.com/ahmershahdev/civictwine) · [Milestones](https://github.com/ahmershahdev/civictwine/milestones) · [Issues](https://github.com/ahmershahdev/civictwine/issues)
