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
await page.goto(`http://localhost:${port}/#view=everything`)
await page.waitForSelector('#view > *', { state: 'attached' })
await page.waitForTimeout(500)
const state = await (await fetch(`http://127.0.0.1:${port}/api/state`)).json()
let failed = 0
for (const status of ['Needs You', 'Waiting on Others', 'Ready']) {
  const row = page.locator(`#side section[data-key="panel:status:${status}"] .quiet`).first()
  if (!(await row.count())) continue
  const id = await row.getAttribute('data-goto')
  await row.hover()
  await page.waitForTimeout(450)
  const tags = await page.locator('#preview .tag.tone').allTextContents()
  const colours = await page.locator('#preview .tag.tone').evaluateAll((elements) => elements.map((element) => getComputedStyle(element).color))
  const want = [state.cards[id].status, ...(state.cards[id].needsYou && state.cards[id].status !== 'Needs You' ? ['Needs You'] : [])]
  const ok = JSON.stringify(tags) === JSON.stringify(want)
  if (!ok) failed += 1
  console.log(`${ok ? 'PASS' : 'FAIL'} preview of a row under ${status}: tags ${tags.join(' + ')} (${colours.join(' ')})`)
  await page.locator('#preview').screenshot({ path: `${shots}/preview-${status.replace(/ /g, '-')}.png` })
  await page.mouse.move(400, 880)
  await page.waitForTimeout(350)
}
console.log(problems.length ? `page errors: ${problems.join(' | ')}` : 'no page errors')
await browser.close()
