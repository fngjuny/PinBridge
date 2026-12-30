// Run the same public CLI commands as the README, without a model or a running EDA.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const root = path.resolve(__dirname, '..')
const runs = path.join(root, 'runs')
fs.mkdirSync(runs, { recursive: true })
const output = fs.mkdtempSync(path.join(runs, 'review-'))

function run(args, code = 0) {
  const proc = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8' })
  if (proc.error) throw proc.error
  assert.equal(proc.status, code, [args.join(' '), proc.stderr, proc.stdout].join('\n'))
  return proc.stdout.trim()
}

function checkBreak(report) {
  assert.equal(report.ok, false)
  assert.deepEqual(report.paths.filter(p => !p.ok).map(p => p.role), ['SDA'])
  assert.equal(report.paths.filter(p => p.ok).length, 3)
  assert.match(report.issues.join(' '), /SDA.*J2\.4/)
}

console.log('PinBridge  |  离线验收  ·  示例快照和网表  ·  不调用模型或 EDA')
console.log('本次报告目录', path.relative(root, output))
for (const [id, action] of Object.entries({ A: 'DIRECT', B: 'REWIRE', C: 'ADAPTER', D: 'BLOCK', E: 'ASK' })) {
  const args = ['src/cli.js', '--case', id, '--engine', 'rules', '--out', output]
  if (id === 'C') args.push('--negative')
  const file = run(args).split(/\r?\n/).at(-1)
  const r = JSON.parse(fs.readFileSync(file, 'utf8'))
  const d = r.decision
  assert.equal(d.action, action)
  if (id !== 'C') assert.ok(!r.project)
  if (id === 'A') assert.deepEqual(d.target, [1, 2, 3, 4])
  if (id === 'B' || id === 'C') assert.deepEqual(d.target, [1, 2, 4, 3])
  if (id === 'C') {
    assert.ok(fs.statSync(path.join(path.dirname(file), r.project)).size > 0)
    assert.ok(r.check.ok && r.check.paths.length === 4 && r.check.paths.every(p => p.ok))
    checkBreak(r.negative)
  }
  if (id === 'D') assert.ok(!d.target && d.issues.length)
  if (id === 'E') assert.ok(!d.target && d.missing.length)
  const detail = { A: '直连  1 2 3 4', B: '换线  1 2 4 3', C: '转接  4/4  ·  断开 J2.4 后 3/4，定位 SDA', D: '电压冲突，停止接线', E: '输入范围缺失，等待确认' }
  console.log('PASS', id, action.padEnd(8), detail[id])
}

const broken = run(['src/verify.js', 'evidence/C/result.json', 'evidence/C/broken.enet'], 2)
checkBreak(JSON.parse(broken))
console.log('PASS   故障网表   SDA 断线，按预期返回退出码 2')
for (const mapping of [[2, 1, 4, 3, 6, 5], [1, 2, 4, 3, 6, 5, 8, 7]]) {
  const n = mapping.length
  const dir = 'evidence/multi/' + n + 'pin/'
  const report = JSON.parse(run(['src/verify.js', dir + 'routes.json', dir + 'adapter.enet']))
  assert.ok(report.ok && report.paths.every(p => p.ok))
  assert.deepEqual(report.paths.map(p => [p.input, p.output]), mapping.map((out, i) => [i + 1, out]))
  console.log('PASS  ', n + ' 针网表   ' + n + '/' + n, ' · ', mapping.join(' '))
}
console.log('8/8 通过')
