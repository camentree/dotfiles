const fs = require('fs')
const path = require('path')

const usage = 'usage: node difit-comments-watch.cjs <task directory> [port ...] [--once]'
const once = process.argv.includes('--once')
const [taskDirectory, ...rest] = process.argv.slice(2).filter((argument) => argument !== '--once')
if (!taskDirectory || !fs.existsSync(taskDirectory)) {
  console.error(usage)
  process.exit(2)
}
const givenPorts = rest.filter((argument) => /^\d+$/.test(argument))
const seenPath = path.join(taskDirectory, 'difit-comments-seen.json')
const pollMilliseconds = 3000
const goneLimit = 5
const idleMinutes = 60

const readSeen = () => {
  try {
    return new Set(JSON.parse(fs.readFileSync(seenPath, 'utf8')).seen || [])
  } catch (error) {
    return new Set()
  }
}

const writeSeen = (seen) => {
  const temporaryPath = `${seenPath}.tmp`
  fs.writeFileSync(temporaryPath, JSON.stringify({ seen: [...seen] }, null, 2))
  fs.renameSync(temporaryPath, seenPath)
}

const serversOf = () => {
  const servers = new Map(givenPorts.map((port) => [port, null]))
  for (const name of fs.readdirSync(taskDirectory)) {
    if (!name.endsWith('difit.json')) continue
    try {
      const server = JSON.parse(fs.readFileSync(path.join(taskDirectory, name), 'utf8'))
      const port = server.url ? new URL(server.url).port : server.port
      if (port) servers.set(String(port), path.join(taskDirectory, name.replace(/difit\.json$/, 'comments.json')))
    } catch (error) {
      continue
    }
  }
  return servers
}

const bodyOf = async (port) => {
  const response = await fetch(`http://localhost:${port}/api/comments-json`, { cache: 'no-store', signal: AbortSignal.timeout(5000) })
  if (!response.ok) throw new Error(`answered ${response.status}`)
  return response.json()
}

const save = (commentsPath, body) => {
  const text = JSON.stringify(body, null, 2)
  let saved = null
  try {
    saved = fs.readFileSync(commentsPath, 'utf8')
  } catch (error) {
    saved = null
  }
  if (saved === text) return
  const savedCount = saved ? (JSON.parse(saved).threads || []).length : 0
  if ((body.threads || []).length < savedCount) {
    fs.writeFileSync(commentsPath.replace(/\.json$/, `.${new Date().toISOString().replace(/[:.]/g, '-')}.json`), saved)
  }
  fs.writeFileSync(`${commentsPath}.tmp`, text)
  fs.renameSync(`${commentsPath}.tmp`, commentsPath)
}

const oneLine = (text) => String(text || '').replace(/\s*\n\s*/g, ' / ').trim()

const placeOf = (thread) => {
  const position = thread.position || {}
  const line = typeof position.line === 'object' ? `${position.line.start}-${position.line.end}` : position.line
  return `${thread.filePath}:${line}${position.side === 'old' ? ' (old side)' : ''}`
}

const announce = (port, thread, seen) => {
  const messages = thread.messages || []
  const lastClaude = messages.map((message) => message.author).lastIndexOf('claude')
  let printed = 0
  messages.forEach((message, index) => {
    if (message.author === 'claude') return
    const key = `${message.id}@${message.updatedAt}`
    if (seen.has(key)) return
    const editedId = [...seen].some((seenKey) => seenKey.startsWith(`${message.id}@`))
    seen.add(key)
    if (index < lastClaude && !editedId) return
    const kind = editedId ? 'edited' : index === 0 ? 'new thread' : 'reply'
    console.log(`difit ${port} ${placeOf(thread)} ${kind}: ${oneLine(message.body)}`)
    printed += 1
  })
  return printed
}

const main = async () => {
  const seen = readSeen()
  const startedAt = Date.now()
  let goneRounds = 0
  while (true) {
    const servers = serversOf()
    const ports = [...servers.keys()]
    let answered = 0
    let changed = false
    let printed = 0
    for (const [port, commentsPath] of servers) {
      try {
        const body = await bodyOf(port)
        const threads = body.threads || []
        answered += 1
        if (commentsPath) save(commentsPath, body)
        for (const thread of threads) {
          const sizeBefore = seen.size
          printed += announce(port, thread, seen)
          if (seen.size !== sizeBefore) changed = true
        }
      } catch (error) {
        continue
      }
    }
    if (changed) writeSeen(seen)
    if (once && printed) return
    if (once && Date.now() - startedAt >= idleMinutes * 60 * 1000) {
      console.log(`idle: no comment for ${idleMinutes} minutes`)
      return
    }
    goneRounds = answered ? 0 : goneRounds + 1
    if (goneRounds >= goneLimit || !ports.length) {
      console.log(`difit comment watch ended: no difit server answers${ports.length ? ` on ${ports.join(', ')}` : ` (no *difit.json in ${taskDirectory})`}`)
      return
    }
    await new Promise((resolve) => setTimeout(resolve, pollMilliseconds))
  }
}

main()
