import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
const require = createRequire('/Users/camen/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/')
const { chromium, webkit } = require('playwright-core')
const [engine, port, sandbox, script] = process.argv.slice(2)
const shots = process.env.SHOTS || '/tmp/work-page-shots'
const hook = (mode, input) => execFileSync('/bin/bash', [script, mode], { input: JSON.stringify(input), env: { ...process.env, HOME: sandbox, WORK_PORT: port } })
const stateOf = async () => (await fetch(`http://127.0.0.1:${port}/api/state`)).json()
let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed += 1
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`)
}
const carded = '33333333-3333-3333-3333-333333333333'
const loose = '99999999-9999-9999-9999-999999999999'
const cardId = 'valinor/camen/fake-working'
const quiet = await stateOf()
check('before: the carded session is Agent Working and no prompt is listed', quiet.cards[cardId].status === 'Agent Working' && quiet.prompts.length === 0, `${quiet.cards[cardId].status}, ${quiet.prompts.length}`)
hook('clear', { session_id: loose })
check('clear with nothing waiting posts nothing', (await stateOf()).prompts.length === 0)
hook('waiting', { session_id: carded, hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'git push origin camen/fake-working\necho done' }, cwd: '/tmp/valinor' })
hook('waiting', { session_id: loose, hook_event_name: 'PermissionRequest', tool_name: 'Edit', tool_input: { file_path: '/tmp/notes/plan.md' }, cwd: '/tmp/notes' })
const waiting = await stateOf()
check('a carded session on a prompt is Needs You with what it asks', waiting.cards[cardId].status === 'Needs You' && waiting.cards[cardId].needs === 'approve in its terminal: Bash git push origin camen/fake-working', `${waiting.cards[cardId].status}: ${waiting.cards[cardId].needs}`)
check('a session with no card is listed in prompts, the carded one is not', waiting.prompts.length === 1 && waiting.prompts[0].sessionId === loose && waiting.prompts[0].tool === 'Edit' && waiting.prompts[0].detail === '/tmp/notes/plan.md', JSON.stringify(waiting.prompts))

const browser = engine === 'webkit'
  ? await webkit.launch({ executablePath: `${process.env.HOME}/Library/Caches/ms-playwright/webkit-2370/pw_run.sh` })
  : await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage()
const problems = []
page.on('pageerror', (error) => problems.push(error.message))
for (const view of ['focus', 'everything']) {
  await page.goto('about:blank')
  await page.goto(`http://localhost:${port}/#view=${view}`)
  await page.waitForSelector('#view > *', { state: 'attached' })
  await page.waitForTimeout(500)
  const words = await page.locator('#now').textContent()
  check(`${view}: both prompts show at the top`, /plan\.md/.test(words) && /fake/i.test(words), words.replace(/\s+/g, ' ').slice(0, 260))
  await page.screenshot({ path: `${shots}/${engine}-prompts-${view}.png`, clip: { x: 0, y: 0, width: 1020, height: 460 } })
}
hook('clear', { session_id: carded, hook_event_name: 'PostToolUse' })
hook('clear', { session_id: loose, hook_event_name: 'Stop' })
const after = await stateOf()
check('after the clearing hooks both are gone', after.cards[cardId].status === 'Agent Working' && after.prompts.length === 0, `${after.cards[cardId].status}, ${after.prompts.length}`)
check('no page errors', problems.length === 0, problems.join(' | '))
console.log(failed ? `${failed} FAILED` : 'all passed')
await browser.close()
