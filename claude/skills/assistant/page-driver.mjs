import fs from 'node:fs'
import path from 'node:path'

const [statePath, shotsFolder, cardId] = process.argv.slice(2)
if (!statePath || !shotsFolder) {
  console.log('usage: node page-driver.mjs <state snapshot json> <screenshot folder> [card id], with headless Chrome on port 9333; with a card id it shoots that card, else the robot menu')
  process.exit(1)
}
fs.mkdirSync(shotsFolder, { recursive: true })
const stateText = fs.readFileSync(statePath, 'utf8')
const targets = await (await fetch('http://127.0.0.1:9333/json/list')).json()
const page = targets.find((target) => target.type === 'page')
const socket = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((resolve) => socket.addEventListener('open', resolve))
let nextId = 0
const waiting = new Map()
const send = (method, params = {}) => new Promise((resolve) => { nextId += 1; waiting.set(nextId, resolve); socket.send(JSON.stringify({ id: nextId, method: method, params: params })) })
const posts = []
socket.addEventListener('message', async (event) => {
  const message = JSON.parse(event.data)
  if (message.id && waiting.has(message.id)) { waiting.get(message.id)(message.result || message.error); waiting.delete(message.id) }
  if (message.method === 'Fetch.requestPaused') {
    const request = message.params.request
    if (request.method !== 'GET') posts.push(`${request.method} ${request.url}`)
    const body = request.url.includes('/api/state') ? stateText : '{"ok":true}'
    await send('Fetch.fulfillRequest', { requestId: message.params.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }], body: Buffer.from(body).toString('base64') })
  }
})
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression: expression, awaitPromise: true, returnByValue: true })).result.value
const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))
const shoot = async (name) => {
  const box = await evaluate(`(() => { const list = document.getElementById('agents-list'); const head = document.getElementById('agents'); const a = list.getBoundingClientRect(); const b = head.getBoundingClientRect(); const left = Math.min(a.x, b.x) - 10; const top = b.y - 10; return { x: left, y: top + window.scrollY, width: Math.max(a.right, b.right) - left + 10, height: Math.max(a.bottom, b.bottom) - top + 10 } })()`)
  const shot = await send('Page.captureScreenshot', { format: 'png', clip: { ...box, scale: 1 }, captureBeyondViewport: true })
  const shotPath = path.join(shotsFolder, `${name}.png`)
  fs.writeFileSync(shotPath, Buffer.from(shot.data, 'base64'))
  console.log('shot', shotPath)
}
await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/*' }] })
await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 2400, deviceScaleFactor: 1, mobile: false })
const cardSection = cardId && JSON.parse(stateText).sections.find((entry) => entry.cards.includes(cardId))
await send('Page.navigate', { url: 'about:blank' })
await pause(300)
await send('Page.navigate', { url: `http://localhost:4990/${cardSection ? `#tab=Status&section=${encodeURIComponent(cardSection.name)}` : ''}` })
await pause(3000)
if (cardId) {
  const cardGroup = (cardSection.groups || []).find((group) => group.cards.includes(cardId))
  if (cardGroup) {
    await evaluate(`(() => { const head = document.querySelector(${JSON.stringify(`[data-group="${cardSection.name}:${cardGroup.name}"]`)}); if (head && !head.classList.contains('open')) head.click() })()`)
    await pause(300)
  }
  const selector = JSON.stringify(`.task[data-id="${cardId}"]`)
  const box = await evaluate(`(() => { const card = [...document.querySelectorAll(${selector})].find((candidate) => candidate.offsetParent); if (!card) return null; card.scrollIntoView({ block: 'center' }); const rect = card.getBoundingClientRect(); return { x: rect.x - 4, y: rect.y + window.scrollY - 4, width: rect.width + 8, height: rect.height + 8 } })()`)
  if (!box) {
    console.log('card not visible', cardId)
  } else {
    console.log('status line', await evaluate(`[...document.querySelectorAll(${selector})].find((candidate) => candidate.offsetParent).querySelector('.agent-line, .pressed')?.textContent.trim().replace(/\\s+/g, ' ')`))
    const shot = await send('Page.captureScreenshot', { format: 'png', clip: { ...box, scale: 1 }, captureBeyondViewport: true })
    const shotPath = path.join(shotsFolder, `card-${cardId.replace(/[^a-z0-9]+/gi, '-')}.png`)
    fs.writeFileSync(shotPath, Buffer.from(shot.data, 'base64'))
    console.log('shot', shotPath)
  }
  console.log('posts', posts.join(', ') || 'none')
  socket.close()
  process.exit(0)
}
console.log('icon', await evaluate(`document.getElementById('agents').textContent.trim() + ' | ' + document.getElementById('agents').title`))
await evaluate(`document.getElementById('agents').click()`)
await pause(300)
console.log('folded rows', await evaluate(`[...document.querySelectorAll('#agents-list > li')].map((row) => row.textContent.trim().replace(/\\s+/g, ' ')).join(' / ')`))
await shoot('agents-folded')
if (await evaluate(`Boolean(document.querySelector('[data-others-toggle]'))`)) {
  await evaluate(`document.querySelector('[data-others-toggle]').click()`)
  await pause(300)
  console.log('expanded count', await evaluate(`document.querySelectorAll('#agents-list li.session').length`))
  await shoot('agents-expanded')
  await evaluate(`document.querySelector('[data-others-toggle]').click()`)
  await pause(300)
  console.log('refolded count', await evaluate(`document.querySelectorAll('#agents-list li.session').length`))
}
console.log('posts', posts.join(', ') || 'none')
socket.close()
