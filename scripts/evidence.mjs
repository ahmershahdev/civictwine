import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import istanbul from 'istanbul-lib-coverage'
const results = istanbul.createCoverageMap({})
for (const dir of [
  'coverage',
  'mobile/coverage',
  ...['chromium', 'firefox', 'webkit'].flatMap((browser) =>
    ['general', 'review', 'membership'].map((suite) => join('test-results', browser, suite)),
  ),
]) {
  if (dir.startsWith('test-results')) {
    const run = JSON.parse(readFileSync(join(dir, '.last-run.json'), 'utf8'))
    if (run.status !== 'passed' || run.failedTests.length)
      throw Error('Browser suite did not pass: ' + dir)
  }
  const files = readdirSync(dir, { recursive: true }).filter((f) =>
    /(^|[\\/])coverage-final\.json$/.test(f),
  )
  if (!files.length) throw Error('Missing test results for ' + dir)
  for (const f of files) {
    const coverage = JSON.parse(readFileSync(join(dir, f), 'utf8'))
    for (const [path, data] of Object.entries(coverage)) {
      if (dir === 'coverage' && !/^(server|shared)[\\/]/.test(relative('.', path))) continue
      for (const [id, hits] of Object.entries(data.b)) {
        if (hits.some((count) => !Number.isSafeInteger(count) || count < 0))
          throw Error('Invalid branch counts for ' + relative('.', path) + ' at branch ' + id)
      }
      results.addFileCoverage(data)
    }
  }
}
const modules = {}
for (const f of results.files()) {
  const file = relative('.', f).replaceAll('\\', '/')
  modules[file] = results.fileCoverageFor(f).toSummary().toJSON()
}
for (const dir of ['server', 'shared', 'web', 'mobile']) {
  if (!Object.keys(modules).some((f) => f.startsWith(dir + '/')))
    throw Error('Missing coverage for ' + dir)
}
const total = results.getCoverageSummary().toJSON()
writeFileSync('docs/evidence/coverage.json', JSON.stringify({ total, modules }, null, 2) + '\n')
console.log(total)
for (const dir of ['server', 'shared', 'web', 'mobile', 'mobile/src']) {
  for (const file of readdirSync(dir).filter(
    (name) => /\.tsx?$/.test(name) && !name.endsWith('.test.tsx'),
  )) {
    if (!modules[dir + '/' + file]) throw Error('Unmeasured module ' + dir + '/' + file)
  }
}
if (total.branches.pct !== 100 || Object.values(modules).some((m) => m.branches.pct !== 100)) {
  console.error('Release requires 100% branch coverage in every application module.')
  process.exitCode = 1
}
