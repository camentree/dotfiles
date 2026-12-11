import { createRequire } from 'node:module'
const require = createRequire('/Users/camen/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/')
const { webkit } = require('playwright-core')
const [port] = process.argv.slice(2)
const browser = await webkit.launch({ executablePath: `${process.env.HOME}/Library/Caches/ms-playwright/webkit-2370/pw_run.sh` })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 800 } })).newPage()
const problems = []
page.on('pageerror', (error) => problems.push(error.message))
await page.route('**/api/**', (route) => (route.request().method() === 'POST' ? route.fulfill({ contentType: 'application/json', body: '{"ok":true}' }) : route.continue()))
const report = (name, ok, detail = '') => console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`)
await page.goto(`http://localhost:${port}/#view=everything`)
await page.waitForSelector('#view > *', { state: 'attached' })
await page.waitForTimeout(500)
await page.evaluate(() => { document.querySelectorAll('#view .group-head:not(.open), #side .group-head:not(.open)').forEach((head) => head.click()) })
await page.waitForTimeout(700)
const watch = async (label, act) => {
  await page.evaluate(() => {
    window.seen = [document.getElementById('top').classList.contains('away')]
    window.watching = setInterval(() => window.seen.push(document.getElementById('top').classList.contains('away')), 40)
  })
  await act()
  await page.waitForTimeout(1500)
  const seen = await page.evaluate(() => {
    clearInterval(window.watching)
    return window.seen
  })
  return { label, start: seen[0], changed: seen.some((value) => value !== seen[0]) }
}
const rows = page.locator('#side .quiet')
const count = await rows.count()
const shownJump = await watch('header shown', () => rows.nth(count - 1).click())
report('a jump with the header shown leaves it shown', shownJump.start === false && !shownJump.changed, JSON.stringify(shownJump))
await page.mouse.move(500, 500)
await page.evaluate(() => { document.getElementById('view').scrollTop = 0 })
await page.waitForTimeout(1400)
for (let step = 0; step < 6; step += 1) {
  await page.mouse.wheel(0, 120)
  await page.waitForTimeout(80)
}
await page.waitForTimeout(500)
const hidden = await page.evaluate(() => document.getElementById('top').classList.contains('away'))
const hiddenDown = await watch('header hidden, jump down', () => rows.nth(count - 1).click())
const hiddenUp = await watch('header hidden, jump up', () => rows.nth(2).click())
report('a jump with the header hidden leaves it hidden, down or up', hidden && hiddenDown.start && !hiddenDown.changed && hiddenUp.start && !hiddenUp.changed, JSON.stringify({ hidden, hiddenDown, hiddenUp }))
await page.mouse.move(500, 500)
for (let step = 0; step < 3; step += 1) {
  await page.mouse.wheel(0, -40)
  await page.waitForTimeout(80)
}
await page.waitForTimeout(500)
report('his own scroll up still brings the header back', !(await page.evaluate(() => document.getElementById('top').classList.contains('away'))))
report('no page errors', problems.length === 0, problems.join(' | '))
await browser.close()
