import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const probes = [
  ['model', "role === 'moderator'", "role === 'resident'", 'role resident'],
  ['model', "role === 'organizer'", "role === 'volunteer'", 'role volunteer'],
  ['model', 'position <=', 'position <', 'RSVP positions'],
  ['model', 'total >=', 'total >', 'RSVP positions'],
  ['commands', 'reason = line(500)', 'reason = line(501)', 'rejects invalid input'],
  ['commands', 'z.strictObject(', 'z.object(', 'rejects invalid input'],
  ['commands', '.max(10000)', '.max(10001)', 'event capacity'],
  ['commands', '.max(12)', '.max(13)', 'event capacity'],
  ['commands', '!!a.reason', 'true', 'review decisions'],
  ['commands', 'a.reason === undefined', 'true', 'review decisions'],
  ['commands', '.positive()', '.nonnegative()', 'assignment IDs'],
  ['commands', '2147483647', '2147483648', 'assignment IDs'],
  ['content', "'local',", "'exampleonly',", 'only accepts well-formed'],
]

mkdirSync('.local', { recursive: true })
const root = mkdtempSync(resolve('.local', 'mutations-'))
const cli = resolve('node_modules/vitest/vitest.mjs')
let runNumber = 0
function evaluate() {
  const path = root + '/' + runNumber++ + '.json'
  const run = spawnSync(process.execPath, [cli, 'run', '--reporter=json', '--outputFile=' + path], {
    cwd: root,
    encoding: 'utf8',
    timeout: 60000,
  })
  if (run.error) throw run.error
  const report = JSON.parse(readFileSync(path, 'utf8'))
  if (report.numFailedTestSuites && !report.numFailedTests)
    throw Error('Mutation suite failed to load')
  return { report, status: run.status }
}

try {
  cpSync('shared', root + '/shared', { recursive: true })
  for (const file of ['server/missing.ts', 'tests/content.test.ts', 'tests/model.test.ts'])
    cpSync(file, root + '/' + file)
  const baseline = evaluate()
  if (baseline.status !== 0 || !baseline.report.numPassedTests) throw Error('Baseline failed')
  for (const [name, original, mutant, assertion] of probes) {
    const file = root + '/shared/' + name + '.ts'
    const source = readFileSync(file, 'utf8')
    if (!source.includes(original)) throw Error('Missing mutation target: ' + original)
    writeFileSync(file, source.replace(original, mutant))
    const { report, status } = evaluate()
    writeFileSync(file, source)
    const detected = report.testResults.some((test) =>
      test.assertionResults.some(
        (result) => result.status === 'failed' && result.title.includes(assertion),
      ),
    )
    if (status !== 1 || !detected || report.numTotalTests !== baseline.report.numTotalTests)
      throw Error('Expected assertion did not catch change: ' + original)
    console.log('Detected', name, original, '->', mutant)
  }
} finally {
  rmSync(root, { recursive: true, force: true })
}
