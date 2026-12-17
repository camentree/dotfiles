import { createRequire } from 'node:module'
const require = createRequire('/Users/camen/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/')
const { chromium, webkit } = require('playwright-core')
const [engine, port, theme = 'light'] = process.argv.slice(2)
const shots = process.env.SHOTS || '/tmp/work-page-shots'
const browser = engine === 'webkit'
  ? await webkit.launch({ executablePath: `${process.env.HOME}/Library/Caches/ms-playwright/webkit-2370/pw_run.sh` })
  : await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme: theme })).newPage()
let failed = 0
for (const view of ['focus', 'everything']) {
  for (const open of [true, false]) {
    await page.goto('about:blank')
    await page.goto(`http://localhost:${port}/#view=${view}`)
    await page.waitForSelector('#view > *', { state: 'attached' })
    await page.waitForTimeout(400)
    if ((await page.evaluate(() => document.documentElement.classList.contains('panel-open'))) !== open) await page.keyboard.press(']')
    await page.waitForTimeout(600)
    const seen = await page.evaluate(() => {
      const box = document.getElementById('chat-button').getBoundingClientRect()
      const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
      const covered = [...document.querySelectorAll('#view .task, #top .nowbar, #top .notice')].filter((element) => {
        const other = element.getBoundingClientRect()
        return other.left < box.right && other.right > box.left && other.top < box.bottom && other.bottom > box.top
      }).length
      return { right: Math.round(window.innerWidth - box.right), bottom: Math.round(window.innerHeight - box.bottom), onTop: Boolean(top && top.closest('#chat-button')), covered, colour: getComputedStyle(document.getElementById('chat-button')).backgroundColor, side: getComputedStyle(document.getElementById('side')).backgroundColor }
    })
    const ok = seen.right === 22 && seen.bottom === 22 && seen.onTop && seen.covered === 0 && seen.colour !== seen.side
    if (!ok) failed += 1
    console.log(`${ok ? 'PASS' : 'FAIL'} ${view}, sidebar ${open ? 'open' : 'closed'}: + at the bottom right, on top, covering no card ${JSON.stringify(seen)}`)
    await page.screenshot({ path: `${shots}/${engine}-${theme}-plus-${view}-${open ? 'open' : 'closed'}.png`, clip: { x: 940, y: 700, width: 500, height: 300 } })
  }
}
await page.locator('#chat-button').click()
await page.waitForTimeout(300)
const popup = await page.evaluate(() => {
  const box = document.getElementById('chat-popup').getBoundingClientRect()
  return { right: Math.round(window.innerWidth - box.right), shown: !document.getElementById('chat-popup').hidden, inside: box.left >= 0 && box.top >= 0 }
})
if (!(popup.shown && popup.right === 22 && popup.inside)) failed += 1
console.log(`${popup.shown && popup.right === 22 && popup.inside ? 'PASS' : 'FAIL'} the chat opens above the +, at the right ${JSON.stringify(popup)}`)
await page.screenshot({ path: `${shots}/${engine}-${theme}-plus-chat.png` })
console.log(failed ? `${failed} FAILED` : 'all passed')
await browser.close()
