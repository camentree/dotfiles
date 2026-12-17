import { createRequire } from 'node:module'
import fs from 'node:fs'
const require = createRequire('/Users/camen/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/')
const { webkit } = require('playwright-core')
const [port, snapshot] = process.argv.slice(2)
const shots = process.env.SHOTS || '/tmp/work-page-shots'
const state = fs.readFileSync(snapshot, 'utf8')
const browser = await webkit.launch({ executablePath: `${process.env.HOME}/Library/Caches/ms-playwright/webkit-2370/pw_run.sh` })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage()
const problems = []
const posts = []
page.on('pageerror', (error) => problems.push(error.message))
await page.route('**/api/**', (route) => {
  if (route.request().method() === 'POST') {
    posts.push(`${new URL(route.request().url()).pathname} ${route.request().postData()}`)
    return route.fulfill({ contentType: 'application/json', body: '{"ok":true,"delivery":"delivered"}' })
  }
  return route.fulfill({ contentType: 'application/json', body: state })
})
await page.goto(`http://localhost:${port}/#view=focus`)
await page.waitForSelector('#view > *', { state: 'attached' })
await page.waitForTimeout(500)
const report = (name, ok, detail = '') => console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`)
const banners = await page.locator('#now .notice[data-notice]').count()
report('a Needs You banner is on Focus', banners > 0, String(banners))
await page.locator('#now .notice[data-notice]').first().click()
await page.waitForTimeout(500)
const quick = await page.evaluate(() => {
  const panel = document.querySelector('#now .quick')
  const banner = document.querySelector('#now .notice[data-notice]').getBoundingClientRect()
  const box = panel ? panel.getBoundingClientRect() : null
  return { shown: Boolean(panel), under: Boolean(box) && Math.abs(box.top - banner.bottom) < 16, field: Boolean(panel && panel.querySelector('textarea[data-enter="answer"]')), cards: document.querySelectorAll('#view .opened .task').length, listTop: document.getElementById('view').scrollTop }
})
report('a click opens the question right under the banner, with the answer box and no card yet', quick.shown && quick.under && quick.cards === 0, JSON.stringify(quick))
await page.screenshot({ path: `${shots}/banner-quick.png`, clip: { x: 60, y: 0, width: 960, height: 760 } })
await page.locator('#now [data-notice-full]').click()
await page.waitForTimeout(600)
const whole = await page.evaluate(() => {
  const card = document.querySelector('#view .opened .task')
  const list = document.getElementById('view').getBoundingClientRect()
  const head = card ? card.querySelector('.thead').getBoundingClientRect() : null
  return { card: Boolean(card), titleVisible: Boolean(head) && head.top >= list.top - 1 && head.bottom <= window.innerHeight, listTop: document.getElementById('view').scrollTop }
})
report('"show the whole task" opens the card with its title row in view', whole.card && whole.titleVisible, JSON.stringify(whole))
await page.screenshot({ path: `${shots}/banner-whole.png`, clip: { x: 60, y: 0, width: 960, height: 1000 } })
if (quick.field) {
  await page.locator('#now .quick textarea').fill('sandbox answer')
  await page.locator('#now .quick [data-answer]').click()
  await page.waitForTimeout(500)
  report('send in the banner posts the answer', posts.some((post) => post.startsWith('/api/answer') && post.includes('sandbox answer')), posts.join(' | ').slice(0, 200))
}
await page.locator('#now .notice[data-notice]').first().click()
await page.waitForTimeout(500)
report('a second click closes both', !(await page.evaluate(() => Boolean(document.querySelector('#now .quick') || document.querySelector('#view .opened .task')))))
report('no page errors', problems.length === 0, problems.join(' | '))
await browser.close()
