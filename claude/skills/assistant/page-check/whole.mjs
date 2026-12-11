import { createRequire } from 'node:module'
const require = createRequire('/Users/camen/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/')
const { webkit } = require('playwright-core')
const [port] = process.argv.slice(2)
const shots = process.env.SHOTS || '/tmp/work-page-shots'
const live = await (await fetch(`http://127.0.0.1:${port}/api/state`)).json()
const id = live.statuses.find((entry) => entry.name === 'Needs You').cards.find((card) => live.cards[card].question)
const report = (name, ok, detail = '') => console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`)
if (!id) {
  console.log('no card with a question on the live page to try this on')
  process.exit(0)
}
const stateFor = (status) => {
  const copy = JSON.parse(JSON.stringify(live))
  copy.cards[id].status = status
  for (const entry of copy.statuses) {
    if (entry.name !== 'Needs You') entry.cards = entry.cards.filter((card) => card !== id)
    if (entry.name === status) entry.cards.push(id)
  }
  return JSON.stringify(copy)
}
const browser = await webkit.launch({ executablePath: `${process.env.HOME}/Library/Caches/ms-playwright/webkit-2370/pw_run.sh` })
for (const status of ['In Progress', 'Agent Working']) {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
  const problems = []
  page.on('pageerror', (error) => problems.push(error.message))
  await page.route('**/api/**', (route) => route.fulfill({ contentType: 'application/json', body: route.request().method() === 'POST' ? '{"ok":true}' : stateFor(status) }))
  await page.goto(`http://localhost:${port}/#view=focus`)
  await page.waitForSelector('#view > *', { state: 'attached' })
  await page.waitForTimeout(500)
  const icon = page.locator('#now .notice .whole').first()
  const hiddenAtFirst = await icon.evaluate((element) => getComputedStyle(element).opacity)
  await page.locator('#now .notice').first().hover()
  await page.waitForTimeout(250)
  const onHover = await icon.evaluate((element) => getComputedStyle(element).opacity)
  await page.locator('#now .notice > span').first().click()
  await page.waitForTimeout(500)
  await page.mouse.move(700, 880)
  await page.waitForTimeout(250)
  const opened = await page.evaluate(() => ({ quick: Boolean(document.querySelector('#now .quick')), more: Boolean(document.querySelector('#now .quick-more')), icon: getComputedStyle(document.querySelector('#now .notice .whole')).opacity }))
  report(`${status}: the icon shows on hover, stays while the banner is open, and the bottom button is gone`, hiddenAtFirst === '0' && onHover === '1' && opened.quick && !opened.more && opened.icon === '1', JSON.stringify({ hiddenAtFirst, onHover, opened }))
  await page.locator('#now .notice .whole').first().click()
  await page.waitForTimeout(1400)
  const after = await page.evaluate((chosen) => {
    const card = document.querySelector(`#view .task[data-id="${CSS.escape(chosen)}"]`)
    const box = card ? card.getBoundingClientRect() : null
    const list = document.getElementById('view').getBoundingClientRect()
    return { view: document.documentElement.dataset.view, quick: Boolean(document.querySelector('#now .quick')), open: Boolean(card && card.classList.contains('open')), titleInView: Boolean(box) && box.top >= list.top - 2 && box.top < window.innerHeight - 80 }
  }, id)
  const want = status === 'In Progress' ? 'focus' : 'everything'
  report(`${status}: pressing it closes the banner and opens the whole task on ${want}`, after.view === want && !after.quick && after.open && after.titleInView, JSON.stringify(after))
  await page.screenshot({ path: `${shots}/whole-${want}.png` })
  report(`${status}: no page errors`, problems.length === 0, problems.join(' | '))
  await page.close()
}
await browser.close()
