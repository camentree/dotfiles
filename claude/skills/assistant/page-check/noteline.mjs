import { createRequire } from 'node:module'
const require = createRequire('/Users/camen/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/')
const { chromium } = require('playwright-core')
const [port, shots, clickId] = process.argv.slice(2)
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1100 } })).newPage()
const problems = []
page.on('pageerror', (error) => problems.push(error.message))
for (const viewName of ['focus', 'everything']) {
  await page.goto('about:blank')
  await page.goto(`http://localhost:${port}/#view=${viewName}`)
  await page.waitForSelector('#view > *', { state: 'attached' })
  await page.waitForTimeout(700)
  const cards = await page.evaluate(() => [...document.querySelectorAll('#view .task')].map((card) => {
    const note = card.querySelector('.note-line > span')
    return `${card.dataset.id} ${card.dataset.place} | ${card.querySelector('.status-line').textContent.trim()} | ${note ? `${note.textContent} [${note.scrollWidth > note.clientWidth ? 'cut with an ellipsis' : 'fits'}] ${card.querySelector('.note-line > small').textContent}` : 'no note line'}`
  }))
  console.log(`${viewName}\n  ${cards.join('\n  ')}`)
  await page.screenshot({ path: `${shots}/note-${viewName}.png` })
}
if (clickId) {
  await page.locator(`#view .task[data-id="${clickId}"] .note-line`).first().click()
  await page.waitForTimeout(500)
  console.log(`click on the note line: notes menu ${await page.evaluate(() => [...document.querySelectorAll('.comment p')].filter((line) => line.offsetParent).length)} notes shown`)
  await page.screenshot({ path: `${shots}/note-clicked.png` })
}
console.log(problems.length ? `page errors: ${problems.join(' | ')}` : 'no page errors')
await browser.close()
