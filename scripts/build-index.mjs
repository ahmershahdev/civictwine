import { readFileSync, writeFileSync } from 'node:fs'

const repo = 'https://github.com/ahmershahdev/civictwine'
const guides = [
  [
    'README.md',
    'Quick start',
    'Run the private Docker demo, switch roles, and configure the clients.',
  ],
  [
    'docs/ARCHITECTURE.md',
    'Architecture and ERD',
    'Trace commands, API routes, group permissions, and database relationships.',
  ],
  ['docs/DESIGN.md', 'Design', 'Review web and native interaction decisions.'],
  ['docs/ROADMAP.md', 'Roadmap', 'Distinguish local milestone closure from release acceptance.'],
  ['docs/QUALITY.md', 'Quality', 'Check coverage requirements and stress test criteria.'],
  [
    'docs/VERIFICATION.md',
    'Verification',
    'Find test results, reproduction commands, and outstanding checks.',
  ],
  [
    'docs/SECURITY-ENGINEERING.md',
    'Security engineering',
    'Review risks, safeguards, and operational requirements.',
  ],
  ['SECURITY.md', 'Private reporting', 'Report sensitive findings directly to the maintainer.'],
]
const intro = `# Civictwine

> A local neighborhood network built with React, Expo, Fastify, PostgreSQL, and Redis. Residents share posts, arrange events, and coordinate volunteer help.

This is a synthetic local demo. Public deployment and distribution are outside its scope. Use the verification record for measured results and remaining release work.
`
const source = (path) => repo + '/blob/main/' + path
const index = guides.map(([path, title, summary]) => `- [${title}](${source(path)}): ${summary}`)
writeFileSync(
  'llms.txt',
  intro +
    '\n## Guides\n\n' +
    index.join('\n') +
    `\n\n## Optional\n\n- [Wiki](${repo}/wiki): Walk through the demo by role.\n- [Combined reference](${source('llms-full.txt')}): Read the guides in one file.\n`,
)

const sections = guides.map(([path, title]) => {
  const body = readFileSync(path, 'utf8')
    .trim()
    .replaceAll('\r\n', '\n')
    .replace(/^<p align="center">[\s\S]*?(?=> \[!IMPORTANT\])/, '# Civictwine\n\n')
    .replace(
      /\]\((?!https?:|#)([^)\s]+)\)/g,
      (_, link) => '](' + new URL(link, source(path)).href + ')',
    )
  return `Source: [${title}](${source(path)})\n\n${body}`
})
writeFileSync('llms-full.txt', intro + '\n' + sections.join('\n\n---\n\n') + '\n')
