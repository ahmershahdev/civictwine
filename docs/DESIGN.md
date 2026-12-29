# User experience, visual research and discoverability

## Implemented direction

The primary audience is a resident deciding what to read, attend or offer. A persistent group selector and local feed keep the audience visible before posting. Desktop separates navigation, activity and the neighborhood calendar. Narrow screens keep the composer and feed in reading order, move navigation and search into the menu, and offer independent event and help views. The web app offers Light and Dark. Light is the default, including for a legacy System preference. The app applies the saved choice before first paint. All six dropdowns share a native select, an inset chevron and theme colors. Browsers supporting [customizable selects](https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Forms/Customizable_select) also show themed highlights and checkmarks. Other platforms keep their accessible system picker and inherit the selected color scheme.

### Visual research

- [Hadi Community on Awwwards](https://www.awwwards.com/sites/hadi-community) uses a tight wordmark, rounded type and a single strong accent. Civictwine applies that contrast to the primary action and active destination.
- [Readymag NYC Community Event on Awwwards](https://www.awwwards.com/sites/readymag-nyc-community-event) puts location and date in distinct positions. The calendar uses compact month and day tiles beside the title, with local times beneath.
- [Glocal Community Partners on Awwwards](https://www.awwwards.com/sites/glocal-community-partners) pairs human photography with approachable lettering. The member feed uses portraits and local photography, while an illustrated neighborhood distinguishes the group panel.
- [Luma Discover](https://luma.com/discover) groups scannable topics by icon and name. The composer uses three labeled shortcuts. [Meetup](https://www.meetup.com/) places search near location, which informed the persistent desktop search and neighborhood selector.

### Identity and interaction

The original mark interlocks two hearts. The browser uses DM Sans, a 4 px spacing scale, dark green text (#192d29), leaf green actions (#0b7050), mint selection (#e1f2e9), a neutral background (#f6f7f5), and peach date tiles. Dark mode uses a deep green surface (#192520) and light mint text for links. Small screens shorten the composer prompt. Accent colors always have text or a state label. Native uses platform text with the same palette.

The neighborhood illustration, market photograph and nine synthetic portraits were generated for this project. They depict no actual member profiles or addresses. DM Sans comes from Fontsource under the SIL Open Font License. Lucide supplies interface icons under its ISC license with the included upstream notices. The public files are illustrative demo assets. Uploaded content has a separate authorized route.

Search yields space before the Create post button or avatar can shrink. Below 781 px, the create action retains its accessible name and a 44 px target. Navigation, dialogs and confirmations enter over 200 ms. Controls use shorter state transitions. Reduced motion removes both.

The browser uses a modal dialog for composing, keeps visible focus outlines, restores focus on dismissal and honors reduced motion. Native text drafts show a pending state and allow retry or discard. The app asks for camera and location only after explicit actions. The private browser workspace uses noindex and disallows crawling. It has no public marketing routes or sitemap.

## Release targets

Civictwine — Location-oriented community network.

Mobile social community platform for neighborhood groups, events, volunteer requests, local discussion and accountable moderation.

Use mobile-first, role-specific navigation and accessible primary workflows. Device capabilities: Push, camera, approximate location, offline drafts, secure storage. Provide companion website/operations console where required by the product. Native interaction, permission prompts, offline draft status, and responsive web pages should support actual user tasks.

Roles: Resident, community organizer, verified volunteer, moderator, group administrator, administrator.

- Research at least three relevant Awwwards/product examples and domain workflows in M1, document inspiration and decisions, create original identity, information architecture, states, typography, spacing, tokens and accessible prototype. Use realistic assets where appropriate with licensing and attribution. Prioritize user task completion and originality.
- Build responsive Light and Dark themes, keyboard-friendly controls, appropriate touch target sizes, visible focus, color-independent status and screen reader semantics. Use motion with purpose and reduced-motion alternatives. Add Three.js/3D or Lenis-style scroll only if it meaningfully communicates product behavior and respects accessibility/device capability. Do not place ornamental motion in critical transactions/tasks.
- Design loading, empty, validation, permission denied, 404, error, offline and reconnect behavior. Cache safe shell/public content, protect private data, distinguish pending offline drafts from confirmed server mutations, reconcile versioned updates and revalidate permissions, prices, deadlines, capacity and transaction state.
- Public web surfaces use meaningful headings, stable clean slugs, breadcrumbs where appropriate, real 404 status, canonical URLs, title/description, OG metadata, sitemap/robots and JSON-LD that matches visible content. Restrict private pages with authorization and noindex. Generate public-only llms.txt/llms-full.txt from accurate documentation.
- Use public/private cache headers, fingerprinted assets, ETags, negotiated gzip/Brotli, compression of images, byte budgets, pagination/virtualized lists where needed, scoped cache keys and invalidation after writes. Native apps measure launch and resource use; web measures Core Web Vitals and slow/network-failure states. Avoid shared cache leaks.
- At release capture actual consistent viewport screenshot grids in 2x2/3x3 layout for key role workflows, alt text, polished original logo, diagrams and setup. Include UI screenshots in README and wiki alongside actual test/benchmark evidence.

## Sources

- [Awwwards performance and usability guidance](https://www.awwwards.com/mobile-excellence-guidelines.pdf)
- [Awwwards offline PWA design](https://pwa-book.awwwards.com/chapter-6)
- [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- [Core Web Vitals](https://web.dev/articles/vitals)
