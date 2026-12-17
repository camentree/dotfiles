import { createRequire } from 'node:module'
const require = createRequire('/Users/camen/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/')
const { chromium, webkit } = require('playwright-core')
const [engine, port] = process.argv.slice(2)
const shots = process.env.SHOTS || '/tmp/work-page-shots'
const browser = engine === 'webkit'
  ? await webkit.launch({ executablePath: `${process.env.HOME}/Library/Caches/ms-playwright/webkit-2370/pw_run.sh` })
  : await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage()
let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed += 1
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`)
}
await page.goto(`http://localhost:${port}/#view=everything`)
await page.waitForSelector('#view > *', { state: 'attached' })
await page.waitForTimeout(500)
const key = '#side section[data-key="panel:status:Ready"] .group-head'
const tops = () => page.evaluate((chosen) => ({ head: Math.round(document.querySelector(chosen).getBoundingClientRect().top * 10) / 10, next: Math.round(document.querySelector('#side section[data-key="panel:status:Agent Working"] .group-head').getBoundingClientRect().top) }), key)
const samples = []
samples.push(await tops())
for (const round of [1, 2]) {
  await page.locator(key).click()
  for (const pause of [30, 80, 150, 300]) {
    await page.waitForTimeout(pause)
    samples.push(await tops())
  }
}
const heads = [...new Set(samples.map((sample) => sample.head))]
check('sidebar: a section title stays still while its section folds and unfolds', heads.length === 1, `title top at ${heads.join(', ')}; next title at ${samples.map((sample) => sample.next).join(', ')}`)
await page.locator(key).hover()
await page.waitForTimeout(200)
const order = await page.evaluate((chosen) => {
  const head = document.querySelector(chosen)
  const left = (selector) => Math.round(head.querySelector(selector).getBoundingClientRect().left)
  const row = head.closest('section').querySelector('.quiet .dot')
  return { dots: head.querySelectorAll('.dot').length, title: left('.name'), rowDot: row ? Math.round(row.getBoundingClientRect().left) : null, arrow: left('.chev'), count: left('b'), shown: getComputedStyle(head.querySelector('.chev')).opacity }
}, key)
check('sidebar: the arrow shows on hover to the right of the title', order.title < order.arrow && order.shown === '1', JSON.stringify(order))
check('sidebar: a section title has no coloured dot and starts on the same left edge as the rows under it', order.dots === 0 && order.title === order.rowDot, JSON.stringify(order))
await page.screenshot({ path: `${shots}/${engine}-still-side.png`, clip: { x: 1020, y: 0, width: 420, height: 420 } })
console.log(failed ? `${failed} FAILED` : 'all passed')
await browser.close()
