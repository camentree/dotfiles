import { createRequire } from 'node:module'
const require = createRequire('/Users/camen/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/')
const { webkit } = require('playwright-core')
const [port] = process.argv.slice(2)
const shots = process.env.SHOTS || '/tmp/work-page-shots'
const browser = await webkit.launch({ executablePath: `${process.env.HOME}/Library/Caches/ms-playwright/webkit-2370/pw_run.sh` })
const report = (name, ok, detail = '') => console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`)
for (const height of [1000, 620]) {
  const page = await (await browser.newContext({ viewport: { width: 1440, height } })).newPage()
  const problems = []
  page.on('pageerror', (error) => problems.push(error.message))
  await page.route('**/api/**', (route) => (route.request().method() === 'POST' ? route.fulfill({ contentType: 'application/json', body: '{"ok":true}' }) : route.continue()))
  await page.goto(`http://localhost:${port}/#view=focus`)
  await page.waitForSelector('#view > *', { state: 'attached' })
  await page.waitForTimeout(500)
  if (!(await page.locator('#now .notice[data-notice]').count())) {
    console.log('no needs-you banner on the live page to try this on')
    break
  }
  await page.locator('#now .notice > span').first().click()
  await page.waitForTimeout(600)
  const open = await page.evaluate(() => {
    const panel = document.querySelector('#now .quick').getBoundingClientRect()
    const shownCards = [...document.querySelectorAll('#view .task')].filter((card) => card.getClientRects().length).length
    const box = document.getElementById('now')
    return { panelBottom: Math.round(panel.bottom), window: window.innerHeight, shownCards, scrollsInside: box.scrollHeight > box.clientHeight, page: document.documentElement.scrollHeight <= window.innerHeight, windowScroll: window.scrollY }
  })
  report(`${height}px: the opened panel runs to the bottom and no task shows behind it`, open.shownCards === 0 && open.page && (open.scrollsInside || open.window - open.panelBottom <= 30), JSON.stringify(open))
  await page.screenshot({ path: `${shots}/cover-${height}.png` })
  await page.locator('#now .notice > span').first().click()
  await page.waitForTimeout(600)
  const closed = await page.evaluate(() => ({ quick: Boolean(document.querySelector('#now .quick')), cards: [...document.querySelectorAll('#view .task')].filter((card) => card.getClientRects().length).length }))
  report(`${height}px: closing it brings the list back`, !closed.quick && closed.cards > 0, JSON.stringify(closed))
  report(`${height}px: no page errors`, problems.length === 0, problems.join(' | '))
  await page.close()
}
await browser.close()
