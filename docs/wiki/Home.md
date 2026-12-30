<p align="center">
  <img src="https://raw.githubusercontent.com/ahmershahdev/civictwine/main/public/mark.svg" width="80" height="80" alt="Civictwine interlocking hearts">
</p>
<h1 align="center">Civictwine</h1>
<p align="center">
  A neighborhood network for sharing updates, organizing events, and helping neighbors.
</p>

<p align="center">
  <a href="https://github.com/ahmershahdev/civictwine#run-the-local-demo">Run locally</a> ·
  <a href="https://github.com/ahmershahdev/civictwine/issues">Issues</a> ·
  <a href="https://github.com/ahmershahdev/civictwine/milestones?state=closed">Milestones</a>
</p>

<p align="center">
  <a href="https://ahmershah.dev/projects/civictwine">Project page</a> ·
  <a href="https://ahmershah.dev/projects/civictwine/walkthrough-720.mp4">Watch the walkthrough (2:51)</a> ·
  <a href="https://ahmershah.dev/blogs/civictwine-who-gets-the-next-seat">Waitlist article (9 min)</a> ·
  <a href="https://ahmershah.dev/blogs/civictwine-case-study-two-trays-of-seedlings">Case study (10 min)</a>
</p>

> [!IMPORTANT]
> This is a local demo with fictional residents. Anyone with access can open
> a demo profile. Keep it isolated. [Verification](../VERIFICATION.md) lists
> the remaining release checks.

![Feed, events, moderation, and settings](https://raw.githubusercontent.com/ahmershahdev/civictwine/main/docs/evidence/screens.webp)

## Start with a neighborhood

| Sign in as | Try this | Look for |
| --- | --- | --- |
| Sofia Rivera | Request membership in Oak Hill under **Explore** | The request stays pending until a reviewer approves it. |
| Marcus Reed | Open Oak Hill and select **Moderation → Members** | Approve Sofia and check the activity history. |
| Maya Bennett | Plan a one-seat event in Maplewood | Two neighbors can test cancellation and waitlist promotion. |
| Lily Chen | Offer to help with a request | Withdraw before assignment or complete the task after acceptance. |
| Ben Larson | Review a reported post | A reviewer who reported the post needs another reviewer to decide it. |

## Engineering guide

- [Architecture](../ARCHITECTURE.md) covers the system diagram, database
  relationships, role permissions, and API contracts.
- [Design](../DESIGN.md) explains layout, navigation, and interaction choices.
- [Security](../SECURITY-ENGINEERING.md) covers data boundaries and review
  requirements. Use the [private reporting policy](https://github.com/ahmershahdev/civictwine/blob/main/SECURITY.md)
  for sensitive findings.
- [Quality](../QUALITY.md) defines acceptance criteria.
  [Verification](../VERIFICATION.md) records actual results.
- [Roadmap](../ROADMAP.md) separates local milestones from release work.

## Privacy and discoverability

Search engines have no public member pages to index. The repository publishes
a [short documentation index](https://github.com/ahmershahdev/civictwine/blob/main/llms.txt) and a
[combined reference](https://github.com/ahmershahdev/civictwine/blob/main/llms-full.txt). Both describe the
project without exporting member data.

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
- [Open the local 404 page](http://localhost:4310/missing). Unknown browser paths return a themed page with a home link. Unknown API paths return JSON. Both use HTTP 404. Private pages use descriptive titles, metadata, no-store caching and noindex. There are no public pages to submit to search engines.
