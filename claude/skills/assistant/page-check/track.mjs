import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
const require = createRequire('/Users/camen/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/')
const { chromium } = require('playwright-core')
const [port, id, sandbox, shots] = process.argv.slice(2)
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
const problems = []
page.on('pageerror', (error) => problems.push(error.message))
const report = (name, ok, detail = '') => console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`)
const show = async (viewName) => {
  await page.goto('about:blank')
  await page.goto(`http://localhost:${port}/#view=${viewName}`)
  await page.waitForSelector('#view > *', { state: 'attached' })
  await page.waitForTimeout(700)
}
const choose = async (place, action) => {
  const card = page.locator(`#view .task[data-id="${id}"][data-place="${place}"]`).first()
  await card.scrollIntoViewIfNeeded()
  await card.hover()
  await card.locator('.tools > .tool').last().hover()
  await page.waitForTimeout(250)
  const words = await card.locator('.tmenu button').allTextContents()
  await page.screenshot({ path: `${shots}/${action}-menu.png` })
  await card.locator(`.tmenu [data-action="${action}"]`).click()
  await page.waitForTimeout(900)
  return words
}
const focusRead = () => page.evaluate((cardId) => {
  const tracked = document.querySelector(`#view .task[data-id="${cardId}"][data-place="tracked"]`)
  const lastProgress = [...document.querySelectorAll('#view .task[data-place="focus"]')].pop()
  const notice = document.querySelector('#now .notice')
  return {
    heads: [...document.querySelectorAll('#view h4.lead')].map((head) => head.textContent.trim()),
    status: tracked ? tracked.dataset.status : null,
    line: tracked ? tracked.querySelector('.status-line').textContent.trim() : null,
    below: Boolean(tracked && lastProgress) && tracked.getBoundingClientRect().top > lastProgress.getBoundingClientRect().bottom,
    noticeAbove: Boolean(tracked && notice) && notice.getBoundingClientRect().bottom < tracked.getBoundingClientRect().top,
    copies: document.querySelectorAll(`#view .task[data-id="${cardId}"]`).length
  }
}, id)

await show('everything')
const before = await page.locator(`#view .task[data-id="${id}"][data-place="everything"]`).first().getAttribute('data-status')
const words = await choose('everything', 'track')
report('the menu on Everything offers "track"', words.includes('track'), words.join(', '))
const tags = await page.locator(`#view .task[data-id="${id}"][data-place="everything"] .thead .tag`).allTextContents()
report('the card on Everything is tagged "tracked" and keeps its status', tags.includes('tracked') && (await page.locator(`#view .task[data-id="${id}"][data-place="everything"]`).first().getAttribute('data-status')) === before, `${before}; ${tags.join(', ')}`)
await page.screenshot({ path: `${shots}/1-everything-tracked.png` })

await show('focus')
const first = await focusRead()
report('Focus shows it under the In Progress cards with its own status', first.status === before && first.below && first.copies === 1, JSON.stringify(first))
report('Needs You notices stay on top', first.noticeAbove)
await page.screenshot({ path: `${shots}/2-focus-tracked.png` })

execFileSync('node', ['/Users/camen/.claude/scripts/task-set.cjs', '--task', id, '--state', 'ready', '--ready', 'work', '--doing', 'built, waiting for you'], { env: { ...process.env, HOME: sandbox }, cwd: '/tmp' })
await show('focus')
const second = await focusRead()
report('a status change keeps it on Focus with the new status', second.status !== null && second.status !== before, JSON.stringify(second))
await page.screenshot({ path: `${shots}/3-focus-new-status.png` })

const focusWords = await choose('tracked', 'untrack')
report('the menu on Focus offers "stop tracking"', focusWords.includes('stop tracking'), focusWords.join(', '))
const third = await focusRead()
report('stop tracking removes it from Focus', third.status === null && !third.heads.some((head) => head.startsWith('Tracking')), JSON.stringify(third))
await page.screenshot({ path: `${shots}/4-focus-untracked.png` })
await show('everything')
const after = page.locator(`#view .task[data-id="${id}"][data-place="everything"]`).first()
report('it is still on Everything, status unchanged by untracking, no tag', (await after.getAttribute('data-status')) === second.status && !(await after.locator('.thead .tag').allTextContents()).includes('tracked'), await after.getAttribute('data-status'))
await after.scrollIntoViewIfNeeded()
await page.screenshot({ path: `${shots}/4-everything-untracked.png` })
report('no page errors', problems.length === 0, problems.join(' | '))
await browser.close()
