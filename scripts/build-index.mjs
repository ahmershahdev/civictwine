import { readFileSync, writeFileSync } from 'node:fs'
const files = [
  'README.md',
  'docs/ARCHITECTURE.md',
  'docs/DESIGN.md',
  'docs/ROADMAP.md',
  'docs/QUALITY.md',
  'docs/SECURITY-ENGINEERING.md',
  'docs/VERIFICATION.md',
]
writeFileSync(
  'llms-full.txt',
  files
    .map((path) => readFileSync(path, 'utf8').trim().replaceAll('\r\n', '\n'))
    .join('\n\n---\n\n') + '\n',
)
