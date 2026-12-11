import { createRequire } from 'node:module'
const require = createRequire('/Users/camen/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/')
const { webkit } = require('playwright-core')
const [port] = process.argv.slice(2)
const shots = process.env.SHOTS || '/tmp/work-page-shots'
const browser = await webkit.launch({ executablePath: `${process.env.HOME}/Library/Caches/ms-playwright/webkit-2370/pw_run.sh` })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
const problems = []
page.on('pageerror', (error) => problems.push(error.message))
await page.route('**/api/**', (route) => (route.request().method() === 'POST' ? route.fulfill({ contentType: 'application/json', body: '{"ok":true}' }) : route.continue()))
const report = (name, ok, detail = '') => console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`)
await page.goto(`http://localhost:${port}/#view=focus`)
await page.waitForSelector('#view > *', { state: 'attached' })
await page.waitForTimeout(500)
await page.locator('#side [data-mode="project"]').click()
await page.waitForTimeout(500)
const state = await (await fetch(`http://127.0.0.1:${port}/api/state`)).json()
const shelved = Object.values(state.cards).filter((card) => card.backlog && card.status === 'Not Started' && card.listed)
const project = state.projects.find((entry) => entry.name === shelved[0].project)
const inProject = shelved.filter((card) => card.project === project.name)
const key = `#side section[data-key="panel:project:${project.name}"]`
const sub = `#side section[data-key="panel:backlog:${project.name}"]`
const before = await page.evaluate(([outer, inner, ids]) => ({
  count: document.querySelector(`${outer} > .group-head .of`).textContent,
  backlogHead: document.querySelector(`${inner} .group-head`) ? document.querySelector(`${inner} .group-head`).textContent : null,
  folded: !document.querySelector(`${inner} .group-head.open`),
  rowsShown: ids.filter((id) => document.querySelector(`${outer} [data-goto="${CSS.escape(id)}"]`)).length
}), [key, sub, inProject.map((card) => card.id)])
report('a project with a backlogged task has a folded Backlog row, its tasks hidden, and a count that leaves them out', before.backlogHead && before.backlogHead.includes(`Backlog${inProject.length}`) && before.folded && before.rowsShown === 0 && before.count.startsWith(`${project.done} of ${project.total - inProject.length}`), `${project.name}: ${JSON.stringify(before)}; server total ${project.total}`)
await page.locator(`${sub} .group-head`).click()
await page.waitForTimeout(500)
const after = await page.evaluate(([inner, ids]) => ids.filter((id) => document.querySelector(`${inner} [data-goto="${CSS.escape(id)}"]`)).length, [sub, inProject.map((card) => card.id)])
report('opening Backlog lists them', after === inProject.length, String(after))
await page.locator(key).screenshot({ path: `${shots}/backlog-project.png` })
await page.locator(`${sub} .group-head`).click()
await page.locator('#side [data-mode="status"]').click()
await page.waitForTimeout(300)
report('no page errors', problems.length === 0, problems.join(' | '))
await browser.close()
