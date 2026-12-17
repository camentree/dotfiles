import { createRequire } from 'node:module'
const require = createRequire('/Users/camen/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/')
const { chromium, webkit } = require('playwright-core')
const [engine, port] = process.argv.slice(2)
const shots = process.env.SHOTS || '/tmp/work-page-shots'
const browser = engine === 'webkit'
  ? await webkit.launch({ executablePath: `${process.env.HOME}/Library/Caches/ms-playwright/webkit-2370/pw_run.sh` })
  : await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' })
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
const page = await context.newPage()
const problems = []
page.on('pageerror', (error) => problems.push(error.message))
let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed += 1
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`)
}
const open = async (view) => {
  await page.goto('about:blank')
  await page.goto(`http://localhost:${port}/#view=${view}`)
  await page.waitForSelector('#view > *', { state: 'attached' })
  await page.waitForTimeout(400)
}
const heightOf = (selector) => page.evaluate((chosen) => document.querySelector(chosen).getBoundingClientRect().height, selector)

await open('focus')
await page.evaluate(() => { localStorage.clear() })
await open('everything')
const readyLines = await page.locator('#view [data-list="status:Ready"] .status-line').allTextContents()
check('ready: status lines do not say "needs you:"', readyLines.length > 0 && readyLines.every((line) => !/needs you:/.test(line)), readyLines[0])
const doubled = await page.evaluate(async () => {
  const state = await (await fetch('/api/state')).json()
  return Object.values(state.cards).filter((card) => card.block && /^blocked/i.test(card.block.reason)).map((card) => card.id)
})
await open('everything')
const blockedLines = await page.locator('#view [data-list="status:Blocked"] .status-line').allTextContents()
check('blocked: the word is said once and pull request urls read as #n', blockedLines.every((line) => !/blocked:? blocked/i.test(line) && !/github\.com/.test(line)), `${doubled.length} reasons start with "blocked" · ${blockedLines.join(' | ').slice(0, 160)}`)
const labels = await page.locator('#now .nowbar .lead').allTextContents()
check('everything: the top rows say each label once per run', labels.filter((label) => label === 'You are on').length <= 1 && labels.filter((label) => label === 'Needs you').length <= 1, labels.join(','))

await open('focus')
const selector = '#view [data-list] .task'
const closed = await heightOf(selector)
await page.locator(`${selector} .title`).first().click()
await page.waitForTimeout(70)
const midway = await heightOf(selector)
await page.waitForTimeout(400)
const opened = await heightOf(selector)
check('card: grows open over time', midway > closed && midway < opened, `${Math.round(closed)} -> ${Math.round(midway)} -> ${Math.round(opened)}`)
const lines = await page.locator(`${selector}.open .status-line, ${selector}.open .agentline`).count()
check('open card: one status line', lines === 1, String(lines))
const meta = await page.locator(`${selector}.open .meta`).first().textContent()
const marks = await page.locator(`${selector}.open .tmenu button`).allTextContents()
const titled = await page.locator(`${selector}.open .status-line[title]`).count()
check('open card: no tick box or loose "you" or "new" in the facts row; mark done is in the menu; the status line has no tooltip', (await page.locator(`${selector}.open .more input[type=checkbox]`).count()) === 0 && !/\byou\b|\bnew\b|done/.test(meta) && marks.includes('mark done') && titled === 0, `${meta.trim().slice(0, 60)} · ${marks.join(', ')}`)
await page.locator(`${selector}.open`).first().hover()
const tints = await page.evaluate((chosen) => ({ card: getComputedStyle(document.querySelector(`${chosen}.open`)).backgroundColor, head: getComputedStyle(document.querySelector(`${chosen}.open .thead`)).backgroundColor }), selector)
await page.waitForTimeout(250)
const settled = await page.evaluate((chosen) => ({ card: getComputedStyle(document.querySelector(`${chosen}.open`)).backgroundColor, head: getComputedStyle(document.querySelector(`${chosen}.open .thead`)).backgroundColor }), selector)
check('open card: only the header row is tinted on hover', settled.card !== settled.head, JSON.stringify({ tints, settled }))
await page.screenshot({ path: `${shots}/${engine}-calm-open.png` })
await page.locator(`${selector}.open .title`).first().click()
await page.waitForTimeout(70)
const shrinking = await heightOf(selector)
await page.waitForTimeout(400)
check('card: shrinks closed over time', shrinking < opened && shrinking > closed, `${Math.round(opened)} -> ${Math.round(shrinking)} -> ${Math.round(await heightOf(selector))}`)
const fades = await page.evaluate((chosen) => ({ card: getComputedStyle(document.querySelector(chosen)).transitionDuration, tools: getComputedStyle(document.querySelector(`${chosen} .tools`)).transitionDuration }), selector)
check('hover tint and icons fade over 120ms', fades.card.includes('0.12s') && fades.tools.includes('0.12s'), JSON.stringify(fades))

if (await page.locator('#now .notice').count()) {
  await page.locator('#now .notice').first().click()
  await page.waitForTimeout(70)
  const partly = await heightOf('#view .opened')
  await page.waitForTimeout(400)
  const full = await heightOf('#view .opened')
  check('notice: its card grows open', partly > 0 && partly < full, `${Math.round(partly)} -> ${Math.round(full)}`)
  await page.locator('#now .notice').first().click()
  await page.waitForTimeout(400)
}

await page.locator('#side .quiet').first().hover()
await page.waitForTimeout(60)
const early = await page.evaluate(() => document.getElementById('preview').hidden)
await page.waitForTimeout(300)
const later = await page.evaluate(() => document.getElementById('preview').hidden)
const spots = await page.evaluate(() => {
  const box = document.getElementById('preview').getBoundingClientRect()
  const row = document.querySelector('#side .quiet').getBoundingClientRect()
  return { gapX: (box.right + row.left) / 2, gapWidth: Math.round(row.left - box.right), y: row.top + 10, insideX: box.left + 60 }
})
await page.mouse.move(spots.gapX, spots.y, { steps: 4 })
await page.waitForTimeout(400)
const inGap = await page.evaluate(() => document.getElementById('preview').hidden)
await page.mouse.move(spots.insideX, spots.y, { steps: 6 })
await page.waitForTimeout(500)
const onIt = await page.evaluate(() => document.getElementById('preview').hidden)
await page.mouse.move(400, 500, { steps: 4 })
await page.waitForTimeout(400)
const gone = await page.evaluate(() => document.getElementById('preview').hidden)
check('preview: waits before showing, stays across the gap and under the pointer, goes when the pointer leaves both', early && !later && spots.gapWidth > 4 && !inGap && !onIt && gone, JSON.stringify({ early, later, gap: spots.gapWidth, inGap, onIt, gone }))

await page.locator('#side [data-mode="project"]').click()
await page.waitForTimeout(500)
const boxes = await page.locator('#side .new-task').count()
const order = await page.evaluate(() => [...document.querySelectorAll('#side section')].map((section) => ({ name: section.querySelector('.group-head > span:nth-of-type(2)').textContent, rows: section.querySelectorAll('.quiet').length, open: section.querySelector('.group-head').classList.contains('open') })))
const firstEmpty = order.findIndex((entry) => !entry.rows && !entry.open)
check('project mode: no add boxes until asked for', boxes === 0, String(boxes))
check('project mode: projects with nothing open come last, folded', order[0].rows > 0 && order.slice(firstEmpty).every((entry) => !entry.open), order.map((entry) => `${entry.name}:${entry.rows}`).join(' '))
await page.locator('#side .group-head').first().hover()
await page.waitForTimeout(200)
check('project mode: a project title has no + and no coloured dot', (await page.locator('#side .group-head .add, #side .group-head .dot').count()) === 0)
await page.screenshot({ path: `${shots}/${engine}-calm-project.png` })
await page.locator('#side [data-mode="status"]').click()
await page.waitForTimeout(400)

const before = await page.evaluate(() => document.documentElement.dataset.view)
await page.locator('#to-everything').click()
await page.waitForTimeout(40)
const fading = await page.evaluate(() => ({ view: document.documentElement.dataset.view, fading: document.getElementById('main').classList.contains('fading') }))
await page.waitForTimeout(500)
const arrived = await page.evaluate(() => ({ view: document.documentElement.dataset.view, opacity: getComputedStyle(document.getElementById('main')).opacity }))
check('views: Focus to Everything fades instead of swapping in one frame', before === 'focus' && fading.fading && fading.view === 'focus' && arrived.view === 'everything' && arrived.opacity === '1', JSON.stringify({ fading, arrived }))
const groupKey = '#view section[data-key="everything:Ready"]'
const groupOpen = await heightOf(groupKey)
await page.locator(`${groupKey} .group-head`).click()
await page.waitForTimeout(70)
const groupMid = await heightOf(groupKey)
await page.waitForTimeout(400)
const groupShut = await heightOf(groupKey)
check('everything: a group shrinks closed over time', groupMid < groupOpen && groupMid > groupShut, `${Math.round(groupOpen)} -> ${Math.round(groupMid)} -> ${Math.round(groupShut)}`)
await page.locator(`${groupKey} .group-head`).click()
await page.waitForTimeout(400)

const pollNodes = await page.evaluate(async () => {
  const card = document.querySelector('#view .task')
  window.dispatchEvent(new Event('focus'))
  await new Promise((resolve) => setTimeout(resolve, 800))
  return { same: card === document.querySelector('#view .task'), growing: document.querySelectorAll('.growing').length }
})
check('a state poll animates nothing', pollNodes.growing === 0, JSON.stringify(pollNodes))

await page.setViewportSize({ width: 1100, height: 800 })
for (const view of ['focus', 'everything']) {
  await open(view)
  const overlap = await page.evaluate(() => {
    const button = document.getElementById('chat-button').getBoundingClientRect()
    return [...document.querySelectorAll('#view .task, #top .nowbar, #top .notice')].filter((element) => {
      const box = element.getBoundingClientRect()
      return box.left < button.right && box.right > button.left
    }).length
  })
  check(`1100px ${view}: the chat button's column is clear of cards`, overlap === 0, String(overlap))
  await page.screenshot({ path: `${shots}/${engine}-calm-1100-${view}.png` })
}
await page.locator('#chat-button').click()
await page.waitForTimeout(40)
const chatAnimation = await page.evaluate(() => getComputedStyle(document.getElementById('chat-popup')).animationDuration)
check('chat: the popup eases in', chatAnimation === '0.15s', chatAnimation)
const dayLabel = await (async () => {
  await open('focus')
  return page.locator('#trackers .tracker span').first().textContent()
})()
check('focus: the Day bar says time left, not the clock again', dayLabel === '' || /left$/.test(dayLabel), dayLabel)
check('no page errors', problems.length === 0, problems.join(' | '))
console.log(failed ? `${failed} FAILED` : 'all passed')
await browser.close()
