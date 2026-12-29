# Civictwine

Run the [local demo](https://github.com/ahmershahdev/civictwine#run-the-local-demo) to try neighborhood posts, chat, waitlists, volunteer assignment and community moderation. The browser and Expo app use the same API. See [Verification](../VERIFICATION.md) for measured checks and release blockers.

## Local-only scope and exceptions

Civictwine includes a browser website and an Expo app for Android and iOS. Use the website for the complete local demo. No public host or connected phone is required.

| Owner-approved exception | What can be verified locally | What remains unverified |
| --- | --- | --- |
| No deployment | Loopback Docker demo, browser workflows, seed and restore, local verification codes, dependency inventories and CI | Public hosting, production mail delivery, public indexing, signed distribution and a live release |
| No connected phone | Expo JavaScript exports, Jest component tests, simulated permissions, link handling, offline queue replay and API concurrency | Physical camera, GPS, notifications, app resume, operating system storage and device performance |

The demo displays verification codes, so it cannot establish real mailbox ownership. Use fictional data. The phone exception does not certify native builds or replace compatible emulator checks. Coverage, security, accessibility and load targets remain in effect. See the [verification record](../VERIFICATION.md) and [open issues](https://github.com/ahmershahdev/civictwine/issues).

## Photos, links and broken pages

- Choose a single JPEG, PNG or WebP up to 2,000,000 bytes. Each member gets ten upload attempts per minute across groups. The server checks the file signature, container length or end marker, MIME type and canonical base64 before scanning with ClamAV. Images must decode as a single frame with at most 16 million pixels. The server corrects orientation, strips metadata and saves only the compressed WebP, bounded to 1600 pixels per side and 2 MB. Compression can increase the size of a very small source.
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
