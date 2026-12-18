const childProcess = require('node:child_process')
const crypto = require('node:crypto')
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')

const home = process.env.HOME
const port = Number(process.env.WORK_PORT || 4990)
const dryRun = process.env.WORK_DRY_RUN === '1'
const pageDirectory = path.join(home, '.claude/skills/assistant/page')
const tasksDirectory = path.join(home, '.claude/tasks')
const notesDirectory = path.join(home, 'Documents/notes')
const workDirectory = path.join(home, 'work')
const backlogPath = path.join(notesDirectory, 'today/backlog.js')
const githubPath = path.join(workDirectory, 'github.json')
const minePath = path.join(workDirectory, 'mine.json')
const projectsPath = path.join(workDirectory, 'projects.json')
const logPath = path.join(workDirectory, 'log.jsonl')
const logImagesDirectory = path.join(workDirectory, 'log-images')
const outboxPath = path.join(workDirectory, 'outbox.jsonl')
const assistantLockPath = path.join(workDirectory, 'assistant.lock')
const answersPath = path.join(workDirectory, 'answers.jsonl')
const reviewSuggestionsPath = path.join(workDirectory, 'review-suggestions.json')
const reviewGuidelinesRenderCommand = [process.execPath, path.join(home, '.claude/skills/review-rules/suggestions.cjs'), 'render']
const configPath = path.join(workDirectory, 'config.json')
const syncsPath = path.join(workDirectory, 'syncs.jsonl')
const placementPath = path.join(workDirectory, 'placement.json')
const departedPath = path.join(workDirectory, 'departed.json')
const movesPath = path.join(workDirectory, 'moves.jsonl')
const resetStoragePath = path.join(workDirectory, 'reset-storage.jsonl')
const taskSetScript = path.join(__dirname, 'task-set.cjs')
const workStateScript = path.join(__dirname, 'work-state.cjs')
const nixProfile = path.join('/etc/profiles/per-user', os.userInfo().username, 'bin')
const childEnvironment = { ...process.env, PATH: `${nixProfile}:${process.env.PATH || ''}` }

const me = 'camentree'
const owner = 'augusthealth'
const names = { camentree: 'you', jessebutterfield: 'Jesse', jkjustjoshing: 'Josh', naomigelfand: 'Naomi', ytolstyk: 'Yuri' }
const sizeWords = { 'x-small': 'under an hour', small: 'about an hour', medium: 'a couple of hours', large: 'a day', 'x-large': 'several days' }
const sectionNames = ['Questions', 'Merge', 'Review', 'Work', 'Ask']
const answerStatus = 'Answer questions'
const mergeStatus = 'Ready to Merge'
const reviewOthersStatus = "Review others' work"
const reviewAgentsStatus = "Review agents' work"
const startWorkStatus = 'Start new work'
const statusNames = [mergeStatus, reviewOthersStatus, reviewAgentsStatus, startWorkStatus, 'Waiting on Others', 'Done']
const statusNumbers = { [mergeStatus]: 1, [reviewOthersStatus]: 2, [reviewAgentsStatus]: 3, [startWorkStatus]: 4 }
const statusNamesVersion = 5
const askingStatuses = [mergeStatus, reviewOthersStatus, reviewAgentsStatus]
const renamedStatuses = { 'In Progress': statusNames, 'Needs You': statusNames, 'Waiting on Me': statusNames, Ready: statusNames, 'Not Started': [startWorkStatus], 'Agent Working': statusNames, [answerStatus]: statusNames }
const markWords = { running: ['agent started working', 'agent no longer working'], ready: ['ready for you', 'no longer ready for you'], question: ['waits on your answer', 'no longer waits on your answer'] }
const stoppedNeed = 'pick it up again, you stopped it'
const chaseAfterDays = 2
const chaseStackDepth = 3
const workingHoursSince = (since) => {
  const from = Date.parse(since)
  if (!from) return 0
  let worked = 0
  for (let moment = from; moment < Date.now(); moment += 3600000) {
    if (![0, 6].includes(new Date(moment).getDay())) worked += 1
  }
  return worked
}
const movedWords = { Questions: reviewAgentsStatus,Ask: 'Waiting on Others', Merge: mergeStatus, Review: reviewOthersStatus, Queued: reviewAgentsStatus, Queueing: reviewAgentsStatus, 'Waiting for Me': reviewAgentsStatus, 'Waiting for Review': 'Waiting on Others', Backlog: reviewOthersStatus, Complete: 'Done' }
const checkBlockers = ['checks failing', 'checks pending', 'GitHub does not allow merging yet']
const waitingBlocker = (text) => text === 'has a conflict' || text.startsWith('waits for #')
const reviewsProject = 'Reviews'
const otherProject = 'Misc'
const looseProjectOf = (card) => (!card.project || card.project === 'Other' ? otherProject : card.project)
const renamedSections = { Answer: 'Questions', Respond: 'Work', Address: 'Work', PRs: 'Work', Solicit: 'Ask' }
const materialKinds = ['pr', 'difit', 'context', 'proof', 'linear', 'other']
const safariScript = path.join(__dirname, 'safari-tab-group.applescript')
const renamedGroups = { 'Waiting for me': 'Waiting for Me' }
const assistantTaskId = 'notes/assistant'
const buttonOrder = ['queue', 'review', 'block', 'requeue', 'dismiss']
const skippedStreams = ['Reviews', 'Tooling']
const firstHour = 8
const lastHour = 18
const refreshMilliseconds = 2 * 60 * 1000
const idleRefreshMilliseconds = 10 * 60 * 1000
const watchedMilliseconds = 10 * 60 * 1000
const firstPauseMinutes = 10
const longestPauseMinutes = 60
const syncTimeoutMilliseconds = 5 * 60 * 1000
const outboxMilliseconds = 30 * 1000
const staleMilliseconds = 20 * 60 * 1000
const startingMilliseconds = 90 * 1000
const startingNow = (agent) => Boolean(agent && agent.since) && Date.now() - Date.parse(agent.since) < startingMilliseconds
const hourMilliseconds = 60 * 60 * 1000
const awayMilliseconds = 60 * 60 * 1000
const contentTypes = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.pdf': 'application/pdf' }

const readJson = (file, fallback) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    return fallback
  }
}
const writeJson = (file, value) => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(`${file}.tmp`, `${JSON.stringify(value, null, 2)}\n`)
  fs.renameSync(`${file}.tmp`, file)
}
const reviewSuggestionsOf = () => {
  const stored = readJson(reviewSuggestionsPath, null)
  const suggestions = stored && Array.isArray(stored.suggestions) ? stored.suggestions : []
  return {
    lastRun: stored ? stored.lastRun || null : null,
    suggestions: suggestions.map((suggestion) => ({ ...suggestion, raisedNames: (suggestion.raisedBy || []).map((login) => nameOf(login)) }))
  }
}
const renderReviewGuidelines = () => {
  if (!reviewGuidelinesRenderCommand.length) return
  const [command, ...args] = reviewGuidelinesRenderCommand
  childProcess.execFile(command, args, { env: childEnvironment }, (error, output, errors) => {
    if (error) console.log(`review guidelines render failed: ${String(errors || error.message).trim().slice(-200)}`)
  })
}
const readLines = (file) => {
  try {
    return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
  } catch (error) {
    return []
  }
}
const writeLines = (file, values) => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(`${file}.tmp`, values.map((value) => `${JSON.stringify(value)}\n`).join(''))
  fs.renameSync(`${file}.tmp`, file)
}
const appendLine = (file, value) => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.appendFileSync(file, `${JSON.stringify(value)}\n`)
}

const pad = (number) => String(number).padStart(2, '0')
const today = () => {
  const now = new Date()
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}
const isToday = (moment) => {
  const date = new Date(moment)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` === today()
}
const ago = (moment) => {
  const minutes = Math.max(1, Math.round((Date.now() - Date.parse(moment)) / 60000))
  if (minutes < 60) return `${minutes} min`
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)}h`
  return `${Math.round(minutes / (24 * 60))}d`
}
const daysSince = (moment) => (Date.now() - Date.parse(moment)) / (24 * hourMilliseconds)
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`
const nameOf = (login) => names[login] || login
const loginOf = (name) => Object.keys(names).find((login) => names[login] === name) || name
const ticketIdOf = (url) => ((url || '').match(/\b(?:MOV|INT|BILL)-\d+\b/i) || [''])[0].toUpperCase() || null
const clockOf = (time) => {
  const [hours, minutes] = time.split(':').map(Number)
  return `${hours % 12 || 12}:${pad(minutes)} ${hours < 12 ? 'am' : 'pm'}`
}

const readConfig = () => ({ autostart: false, maxAutoAgents: 3, assistant: true, ...readJson(configPath, {}) })
const localAppProbeMilliseconds = 30 * 1000
const localAppsAnswering = {}
let lastLocalAppProbe = 0
const configuredLocalApps = () => {
  const apps = readConfig().localApps
  return (Array.isArray(apps) ? apps : []).filter((app) => app && typeof app.url === 'string' && /^https?:\/\//.test(app.url))
}
const localApps = () => {
  const apps = configuredLocalApps()
  if (Date.now() - lastLocalAppProbe >= localAppProbeMilliseconds) {
    lastLocalAppProbe = Date.now()
    apps.forEach((app) => {
      fetch(app.url, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(2000) })
        .then(() => { localAppsAnswering[app.url] = true })
        .catch(() => { localAppsAnswering[app.url] = false })
    })
  }
  return apps.map((app) => ({ label: typeof app.label === 'string' && app.label ? app.label : app.url, url: app.url, answering: localAppsAnswering[app.url] }))
}
const difitProbeMilliseconds = 10 * 1000
const difitPortsAnswering = {}
let lastDifitProbe = 0
const difitPortOf = (material) => {
  if (!URL.canParse(material.url || '')) return ''
  const address = new URL(material.url)
  return (address.pathname.endsWith('/review.html') ? address.searchParams.get('port') : address.port) || ''
}
const difitPortsOf = (card) => (card.materials || []).filter((material) => material.kind === 'difit').map(difitPortOf).filter(Boolean)
const withDifitAnswering = (cards) => {
  const ports = [...new Set(Object.values(cards).flatMap(difitPortsOf))]
  if (Date.now() - lastDifitProbe >= difitProbeMilliseconds) {
    lastDifitProbe = Date.now()
    ports.forEach((difitPort) => {
      fetch(`http://localhost:${difitPort}/`, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(2000) })
        .then(() => { difitPortsAnswering[difitPort] = true })
        .catch(() => { difitPortsAnswering[difitPort] = false })
    })
  }
  return Object.fromEntries(Object.entries(cards).map(([id, card]) => {
    const answers = difitPortsOf(card).map((difitPort) => difitPortsAnswering[difitPort])
    if (!answers.length) return [id, card]
    return [id, { ...card, difitAnswering: answers.includes(true) ? true : answers.every((answer) => answer === false) ? false : null }]
  }))
}
const emptyMine = () => ({ ticks: {}, unticked: {}, completed: {}, commentsDone: {}, comments: {}, flow: {}, blocks: {}, waits: {}, tracked: {}, checkFailed: {}, day: { date: today(), hours: {} }, asked: {}, snoozed: {}, dismissed: {}, order: {}, trackers: { water: [], stood: [] }, assistant: null, autostarted: {}, titles: {} })
const readMine = () => ({ ...emptyMine(), ...readJson(minePath, {}) })
const updateMine = (change) => {
  const mine = readMine()
  const result = change(mine)
  writeJson(minePath, mine)
  return result
}

const seedProjects = () => {
  global.window = {}
  delete require.cache[backlogPath]
  require(backlogPath)
  const now = new Date().toISOString()
  const projects = []
  const tasks = {}
  let nextTask = 1
  for (const stream of global.window.BACKLOG.streams.filter((candidate) => !skippedStreams.includes(candidate.name))) {
    const project = { name: stream.name, done: stream.done || 0, total: stream.total || 0, due: stream.target || null, pulls: [], tickets: [], tasks: [] }
    for (const item of stream.groups.flatMap((group) => group.items)) {
      const links = item.links || []
      const pullLink = links.find((link) => /github\.com\/[^/]+\/[^/]+\/pull\/\d+/.test(link.url))
      const ticketLink = links.find((link) => ticketIdOf(link.url))
      const tickets = links.map((link) => ticketIdOf(link.url)).filter(Boolean)
      project.tickets.push(...tickets.filter((ticket) => !project.tickets.includes(ticket)))
      if (pullLink) {
        project.pulls.push(pullLink.url)
        continue
      }
      const id = `task:${nextTask}`
      nextTask += 1
      tasks[id] = { id, title: item.text, project: stream.name, size: item.size || null, ticket: ticketLink ? ticketLink.url : null, done: false, added: now, agent: null }
      project.tasks.push(id)
    }
    projects.push(project)
  }
  projects.push({ name: 'Misc', done: 0, total: 0, due: null, pulls: [], tickets: [], tasks: [] })
  return { seeded: now, nextTask, projects, tasks }
}
const readProjects = () => {
  if (!fs.existsSync(projectsPath)) writeJson(projectsPath, seedProjects())
  const stored = readJson(projectsPath, { nextTask: 1, projects: [], tasks: {} })
  const other = stored.projects.find((project) => project.name === 'Other')
  const misc = stored.projects.find((project) => project.name === otherProject)
  if (other && misc) {
    for (const field of ['pulls', 'tickets', 'tasks', 'finished', 'closed']) misc[field] = [...(misc[field] || []), ...(other[field] || [])]
    misc.done = (misc.done || 0) + (other.done || 0)
    misc.total = (misc.total || 0) + (other.total || 0)
    stored.projects = stored.projects.filter((project) => project !== other)
  }
  for (const item of Object.values(stored.tasks || {})) if (item.project === 'Other') item.project = otherProject
  return stored
}
const updateProjects = (change) => {
  const projects = readProjects()
  const result = change(projects)
  writeJson(projectsPath, projects)
  return result
}

const readTasks = () => {
  const found = []
  const walk = (directory, depth) => {
    let entries
    try {
      entries = fs.readdirSync(directory, { withFileTypes: true })
    } catch (error) {
      return
    }
    for (const entry of entries) {
      const full = path.join(directory, entry.name)
      if (entry.isDirectory() && depth < 6) walk(full, depth + 1)
      else if (entry.name === 'task.json') {
        const task = readJson(full, null)
        if (task && task.repo && task.branch) found.push(task)
      }
    }
  }
  walk(tasksDirectory, 0)
  return found
}
const taskPathOf = (task) => path.join(tasksDirectory, task.repo, task.branch, 'task.json')

let agentsList = []
let agentsKnown = false
const runClaude = (args, cwd) => {
  if (dryRun && args[0] !== 'agents') {
    if (!fs.existsSync(cwd)) return Promise.resolve({ code: -1, output: 'spawn /bin/zsh ENOENT' })
    console.log(`dry run in ${cwd}: claude ${JSON.stringify(args)}`)
    const shortId = Math.random().toString(16).slice(2, 10)
    return Promise.resolve({ code: 0, output: `backgrounded · ${shortId} · dry run` })
  }
  return new Promise((resolve) => {
    const child = childProcess.spawn('/bin/zsh', ['-lic', 'claude "$@"', 'claude', ...args], { cwd, env: childEnvironment, stdio: ['ignore', 'pipe', 'pipe'] })
    let output = ''
    child.stdout.on('data', (chunk) => (output += chunk))
    child.stderr.on('data', (chunk) => (output += chunk))
    child.on('error', (error) => resolve({ code: -1, output: error.message }))
    child.on('close', (code) => resolve({ code, output }))
  })
}
const dryRunAgentsPath = path.join(workDirectory, 'dry-run-agents.json')
const listAgents = async () => {
  const { code, output } = dryRun && fs.existsSync(dryRunAgentsPath) ? { code: 0, output: fs.readFileSync(dryRunAgentsPath, 'utf8') } : await runClaude(['agents', '--json'], home)
  const start = output.indexOf('[')
  const end = output.lastIndexOf(']')
  if (code !== 0 || start < 0 || end < start) return null
  try {
    agentsList = JSON.parse(output.slice(start, end + 1))
    agentsKnown = true
    return agentsList
  } catch (error) {
    return null
  }
}
const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))

const assistantCompaction = ['--autocompact', '300000', '--settings', '{"autoCompactEnabled":true}']
const startSession = async ({ cwd, model, name, prompt, addDirectories, flags }) => {
  const extraDirectories = (addDirectories || []).flatMap((directory) => ['--add-dir', directory])
  const extraFlags = flags || []
  const withDirectories = await runClaude(['--bg', '--permission-mode', 'auto', '--model', model, ...extraFlags, ...extraDirectories, '-n', name, prompt], cwd)
  const untrusted = extraDirectories.length > 0 && /Added folder not trusted/.test(withDirectories.output)
  const { output } = untrusted ? await runClaude(['--bg', '--permission-mode', 'auto', '--model', model, ...extraFlags, '-n', name, prompt], cwd) : withDirectories
  const match = /backgrounded · ([0-9a-f]+)/.exec(output)
  if (!match) throw new Error(`session did not start: ${output.trim().slice(-300)}`)
  if (dryRun) return { shortId: match[1], sessionId: `dry-${match[1]}` }
  const list = (await listAgents()) || []
  const listed = list.find((agent) => agent.id === match[1])
  return { shortId: match[1], sessionId: listed ? listed.sessionId : match[1] }
}

const recordedDirectoryOf = (sessionId) => {
  const projects = path.join(home, '.claude/projects')
  for (const project of fs.existsSync(projects) ? fs.readdirSync(projects) : []) {
    const transcript = path.join(projects, project, `${sessionId}.jsonl`)
    if (!fs.existsSync(transcript)) continue
    const handle = fs.openSync(transcript, 'r')
    const buffer = Buffer.alloc(65536)
    const length = fs.readSync(handle, buffer, 0, buffer.length, 0)
    fs.closeSync(handle)
    const match = /"cwd":"([^"]+)"/.exec(buffer.toString('utf8', 0, length))
    if (match && fs.existsSync(match[1])) return match[1]
  }
  return null
}
const deliveryDirectoryOf = (sessionId, running, cwd) => {
  if (running && fs.existsSync(running.cwd)) return running.cwd
  if (cwd && fs.existsSync(cwd)) return cwd
  const directory = recordedDirectoryOf(sessionId) || home
  console.log(`deliver: ${cwd} does not exist, resuming ${sessionId} in ${directory}`)
  return directory
}

const attachedTo = (running) => {
  try {
    const commands = childProcess.execFileSync('/bin/ps', ['-axo', 'command'], { encoding: 'utf8' }).split('\n')
    const targets = commands.map((command) => /(?:^|\/)claude attach (.+)$/.exec(command.trim())).filter(Boolean).map((match) => match[1].replace(/^["']|["']$/g, ''))
    return targets.some((target) => target === running.id || target === running.sessionId || (Boolean(running.name) && running.name.includes(target)))
  } catch (error) {
    return false
  }
}

const acknowledged = new Map()
const waitingPrompts = new Map()
const promptMilliseconds = 6 * hourMilliseconds
const promptDetailOf = (input) => {
  const given = input && typeof input === 'object' ? input.command || input.file_path || input.url || input.description || input.prompt || JSON.stringify(input) : String(input || '')
  const text = String(given).trim()
  return text.length > 4000 ? `${text.slice(0, 3999)}…` : text
}
const askedWordsOf = (tool) => {
  if (tool === 'Bash') return 'a Bash command'
  if (['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(tool)) return 'an edit to a file'
  if (!tool || tool === 'a tool') return 'a tool'
  return `the ${tool} tool`
}
const promptOf = (sessionId) => {
  const prompt = sessionId ? waitingPrompts.get(sessionId) : null
  if (prompt && Date.now() - Date.parse(prompt.at) > promptMilliseconds) waitingPrompts.delete(sessionId)
  return waitingPrompts.get(sessionId) || null
}
const queueMessage = ({ sessionId, text, cwd, id, at }) => {
  if (acknowledged.has(id)) return
  appendLine(outboxPath, { id: id || crypto.randomUUID(), sessionId, text, cwd, at: at || new Date().toISOString() })
}
const deliveryReply = (delivery, messageId) => ({ status: 200, delivery, ...(/queued/.test(delivery) ? { queued: messageId } : {}) })

const deliver = async ({ sessionId, text, cwd, id, at }) => {
  const queued = readLines(outboxPath).some((entry) => entry.sessionId === sessionId)
  const list = (await listAgents()) || []
  const running = list.find((agent) => agent.sessionId === sessionId)
  const assistant = readMine().assistant
  const isAssistant = Boolean(assistant) && assistant.sessionId === sessionId
  if (running && running.kind === 'background' && running.status === 'busy' && !isAssistant && readConfig().assistant) {
    const relayed = await tellAssistant(`[relay ${running.name} · ${running.id}] ${text}`, id)
    return /^queued/.test(relayed) ? `relayed through the assistant, ${relayed}` : 'relayed through the assistant'
  }
  if (queued || (running && (running.status === 'busy' || running.kind !== 'background'))) {
    queueMessage({ sessionId, text, cwd, id, at })
    if (running && running.kind !== 'background') return 'queued for its terminal session'
    return running && attachedTo(running) ? 'queued until its terminal tab closes' : 'queued'
  }
  if (running && attachedTo(running)) {
    if (!isAssistant && readConfig().assistant) {
      const relayed = await tellAssistant(`[relay ${running.name} · ${running.id}] ${text}`, id)
      return /^queued/.test(relayed) ? `relayed through the assistant, ${relayed}` : 'relayed through the assistant'
    }
    queueMessage({ sessionId, text, cwd, id, at })
    return 'queued until its terminal tab closes'
  }
  const directory = deliveryDirectoryOf(sessionId, running, cwd)
  if (isAssistant) lockAssistant('resuming it with a message')
  try {
    if (running) {
      await runClaude(['stop', running.id], directory)
      let stopped = dryRun
      for (let attempt = 0; attempt < 10 && !stopped; attempt += 1) {
        await wait(1000)
        const listing = await listAgents()
        stopped = Boolean(listing) && !listing.some((agent) => agent.sessionId === sessionId && agent.pid)
      }
      if (!stopped) {
        console.log(`deliver: ${sessionId} still has a process after claude stop, so it was not resumed (a resume would start a copy); message queued`)
        queueMessage({ sessionId, text, cwd, id, at })
        return 'queued'
      }
      await wait(1000)
    }
    const { code, output } = await runClaude(['--bg', '--resume', sessionId, text], directory)
    const copy = /started a (?:restricted )?copy(?: of that conversation)? as ([0-9a-f]+)/.exec(output)
    if (isAssistant && copy && code === 0 && /backgrounded/.test(output)) {
      await adoptAssistantCopy({ sessionId, shortId: copy[1] })
      return 'delivered'
    }
    const task = readTasks().find((candidate) => candidate.agent && candidate.agent.sessionId === sessionId)
    if (task && copy && code === 0 && /backgrounded/.test(output)) {
      await adoptTaskCopy({ task, sessionId, shortId: copy[1] })
      return 'delivered'
    }
    if (code !== 0 || !/backgrounded/.test(output) || /started a copy/.test(output)) throw new Error(`delivery to ${sessionId} in ${directory} failed: ${output.trim().slice(-300)}`)
  } finally {
    if (isAssistant) unlockAssistant()
  }
  return 'delivered'
}

let draining = false
const drainOutbox = async () => {
  if (draining || !readLines(outboxPath).length) return
  draining = true
  try {
    const entries = readLines(outboxPath)
    fs.writeFileSync(outboxPath, '')
    for (const entry of entries) {
      if (acknowledged.has(entry.id)) continue
      try {
        const assistant = readMine().assistant
        const forAssistant = Boolean(assistant) && (assistant.sessionId === entry.sessionId || (assistant.former || []).includes(entry.sessionId))
        const moved = readTasks().find((task) => task.agent && task.agent.sessionId && (task.agent.former || []).includes(entry.sessionId))
        await (forAssistant ? withAssistant(() => deliver({ ...entry, sessionId: readMine().assistant.sessionId })) : deliver(moved ? { ...entry, sessionId: moved.agent.sessionId } : entry))
      } catch (error) {
        console.log(`outbox: ${error.message}`)
        appendLine(outboxPath, entry)
      }
    }
  } finally {
    draining = false
  }
}

const listedAgentOf = (agent) => {
  if (!agent) return null
  if (agent.sessionId) return agentsList.find((candidate) => candidate.sessionId === agent.sessionId) || null
  const byName = agentsList.filter((candidate) => agent.session && candidate.name === agent.session).sort((first, second) => second.startedAt - first.startedAt)
  return byName[0] || null
}
const sessionIdOf = (agent) => {
  const listed = listedAgentOf(agent)
  return listed ? listed.sessionId : (agent && agent.sessionId) || null
}

const posterDirectory = path.join(home, 'Library/Caches/work-page/posters')
const posterTools = ['/run/current-system/sw/bin', '/etc/profiles/per-user/camen/bin', '/usr/local/bin'].find((directory) => fs.existsSync(path.join(directory, 'ffmpeg')) && fs.existsSync(path.join(directory, 'ffprobe')))
const posterQueue = []
const posterFailed = new Set()
let posterBusy = false
const makePosters = () => {
  if (posterBusy || !posterQueue.length) return
  posterBusy = true
  const { file, target, key } = posterQueue.shift()
  const finish = (made) => {
    if (!made) posterFailed.add(key)
    posterBusy = false
    makePosters()
  }
  childProcess.execFile(path.join(posterTools, 'ffprobe'), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { timeout: 20000 }, (probeError, duration) => {
    const at = Number(duration) > 0 ? Number(duration) * 0.4 : 0
    if (probeError) return finish(false)
    fs.mkdirSync(posterDirectory, { recursive: true })
    childProcess.execFile(path.join(posterTools, 'ffmpeg'), ['-v', 'error', '-y', '-ss', String(at), '-i', file, '-frames:v', '1', '-vf', 'scale=320:-2', `${target}.part.jpg`], { timeout: 30000 }, (frameError) => {
      const made = !frameError && fs.existsSync(`${target}.part.jpg`) && fs.statSync(`${target}.part.jpg`).size > 0
      if (made) fs.renameSync(`${target}.part.jpg`, target)
      finish(made)
    })
  })
}
const proofFile = (task, file) => (path.isAbsolute(file) ? path.relative(path.join(tasksDirectory, task.repo, ...task.branch.split('/')), file) : file)
const posterOf = (task, file) => {
  const video = insideOf(tasksDirectory, [task.repo, ...task.branch.split('/'), ...proofFile(task, file).split('/')].join('/'))
  if (!posterTools || !video || !fs.existsSync(video)) return null
  const key = crypto.createHash('sha1').update(`${video}:${fs.statSync(video).mtimeMs}`).digest('hex')
  const target = path.join(posterDirectory, `${key}.jpg`)
  if (fs.existsSync(target)) return `/posters/${key}.jpg`
  if (!posterFailed.has(key) && !posterQueue.some((entry) => entry.key === key)) posterQueue.push({ file: video, target, key })
  makePosters()
  return null
}
const proofUrl = (task, file) => `/files/${[task.repo, ...task.branch.split('/'), ...proofFile(task, file).split('/')].map(encodeURIComponent).join('/')}`
const agentOf = (task) => {
  if (!task || !task.agent || !(task.agent.state || task.agent.sessionId || task.agent.session)) return null
  const listedAgent = listedAgentOf(task.agent)
  const listed = Boolean(listedAgent)
  const stale = !task.agent.heartbeat || Date.now() - Date.parse(task.agent.heartbeat) > staleMilliseconds
  const prompt = promptOf(sessionIdOf(task.agent))
  const waitingForApproval = Boolean(prompt) || (Boolean(listedAgent) && listedAgent.status === 'waiting')
  const quietAndIdle = stale && !(listedAgent && listedAgent.status === 'busy')
  const answeredAt = task.answeredAt || (task.question && task.question.answer && task.question.answer.at)
  const takingAnswer = !waitingForApproval && task.agent.state === 'blocked' && !(task.question && !task.question.answer) && Boolean(answeredAt) && Date.parse(answeredAt) > Date.parse(task.agent.since || 0)
  if (takingAnswer) return { state: 'working', doing: 'answer sent, the agent is reading it', asks: null, kind: task.agent.kind || null, since: answeredAt, heartbeat: task.agent.heartbeat, session: task.agent.session, sessionId: task.agent.sessionId }
  const state = waitingForApproval || (task.agent.state === 'working' && !startingNow(task.agent) && (quietAndIdle || (agentsKnown && !listed))) ? 'stopped' : task.agent.state
  return { state: state || 'idle', doing: prompt ? `needs an approval in its terminal: ${askedWordsOf(prompt.tool)}` : waitingForApproval ? 'needs an approval in its terminal' : task.agent.doing, asks: prompt ? { tool: prompt.tool, detail: prompt.detail } : null, kind: task.agent.kind || null, since: task.agent.since, heartbeat: task.agent.heartbeat, session: task.agent.session, sessionId: task.agent.sessionId }
}
const taskFields = (task, id, pullUrl) => ({
  explanation: task ? task.explanation : null,
  decisions: task ? task.decisions || [] : [],
  findings: task ? task.findings || [] : [],
  proof: task ? (task.proof || []).map((item, index) => ({ caption: item.caption, url: proofUrl(task, item.file), kind: item.kind, ...(item.kind === 'video' && index === (task.proof || []).findIndex((entry) => ['image', 'video'].includes(entry.kind)) ? { poster: posterOf(task, item.file) } : {}) })) : [],
  context: task ? (task.context || []).map((item) => ({ caption: item.caption, url: proofUrl(task, item.file), kind: item.kind })) : [],
  question: task && task.question ? { ...task.question, pictures: (task.question.pictures || []).map((file) => proofUrl(task, file)), received: Boolean(task.question.answer) && Boolean(task.agent && task.agent.heartbeat) && Date.parse(task.agent.heartbeat) > Date.parse(task.question.answer.at) } : null,
  description: task ? task.description : null,
  links: task && task.review ? (task.review.tabs || []).filter((tab) => /^https?:/.test(tab.url)).map((tab) => ({ label: tab.label.replace(/[()]/g, ''), url: tab.url })) : [],
  difitLabels: task && task.review && task.review.difit ? [].concat(task.review.difit).map((entry) => entry.label || null) : [],
  materials: withDescriptionEditor(materialsOf(task, id, pullUrl), task, id),
  tabGroup: (task && task.tabGroup) || null
})
const withDescriptionEditor = (materials, task, id) => {
  if (!task || task.kind !== 'mine' || !materials.length || materials.some((material) => (material.url || '').includes('/pr.html'))) return materials
  const editor = { kind: 'other', label: 'PR description', url: `http://localhost:${port}/pr.html?id=${encodeURIComponent(id)}` }
  const lastDifit = materials.map((material) => material.kind).lastIndexOf('difit')
  return lastDifit === -1 ? [...materials, editor] : [...materials.slice(0, lastDifit + 1), editor, ...materials.slice(lastDifit + 1)]
}
const tabKinds = { pr: 'pr', difit: 'difit', context: 'context', proof: 'proof', linear: 'linear' }
const materialsOf = (task, id, pullUrl) => {
  if (!task) return []
  if (task.materials) return task.materials
  const stillPrepared = Boolean(task.ready) || Boolean(task.agent && ['ready', 'reviewing'].includes(task.agent.state))
  return stillPrepared ? derivedMaterials(task, id, pullUrl) : []
}
const derivedMaterials = (task, id, pullUrl) => {
  const wrapperUrl = (difitPort) => `http://localhost:${port}/review.html?id=${encodeURIComponent(id)}&port=${difitPort}`
  const fromTabs = ((task.review && task.review.tabs) || []).filter((tab) => /^https?:/.test(tab.url)).map((tab) => {
    const word = ((tab.label || '').match(/\(([^)]+)\)/) || ['', ''])[1].toLowerCase()
    const kind = tabKinds[word.split(' ')[0]] || 'other'
    return { kind, label: (tab.label || '').replace(/[()]/g, '') || tab.url, url: kind === 'difit' ? wrapperUrl(new URL(tab.url).port) : tab.url }
  })
  const fromDifit = [].concat((task.review && task.review.difit) || []).filter((entry) => entry.port || entry.url).map((entry) => ({ kind: 'difit', label: entry.label ? `difit ${entry.label}` : 'difit', url: wrapperUrl(entry.port || new URL(entry.url).port) }))
  const pull = task.pull || (pullUrl && /\/pull\/\d+/.test(pullUrl) ? pullUrl : null)
  const fromPull = pull ? [{ kind: 'pr', label: 'pr', url: pull }] : []
  const proofPages = (task.proof || []).filter((item) => item.kind === 'page').map((item) => item.file)
  const proofIndex = task.repo && task.branch && fs.existsSync(path.join(tasksDirectory, task.repo, task.branch, 'proof/index.html')) ? ['proof/index.html'] : []
  const fromProof = [...new Set([...proofPages, ...proofIndex])].map((file) => ({ kind: 'proof', label: 'proof', url: `http://localhost:${port}${proofUrl(task, file)}` }))
  const seen = new Set()
  return [...fromTabs, ...fromDifit, ...fromPull, ...fromProof].filter((material) => {
    if (seen.has(material.url)) return false
    seen.add(material.url)
    return true
  })
}
const blankCard = { tags: [], who: 'you', lines: null, checks: 'none', standing: null, waits: null, checked: false, agent: null, primary: null, buttons: [], possible: [], reviewer: null, asked: null, size: null, project: null, stackOrder: null, greptileReviews: null, teammateReviews: null, materials: [], tabGroup: null, staleReview: null, myReview: null, reviewKind: null, reviewedHidden: false }
const botReviewer = (pull) => pull.reviewedBy && pull.reviewedBy.bots.length && pull.reviewedBy.bots.every((login) => login.startsWith('greptile')) ? 'greptile' : 'bots'
const pullCard = (pull, task) => ({
  ...blankCard,
  id: `${pull.repository}#${pull.number}`,
  title: pull.title,
  url: pull.url,
  tags: pull.draft ? ['draft'] : [],
  ref: `#${pull.number} → ${pull.stackedOn ? `#${pull.stackedOn}` : pull.base}`,
  who: nameOf(pull.author),
  opened: pull.createdAt,
  lines: pull.lines,
  checks: pull.checks,
  greptileReviews: pull.reviewedBy ? pull.reviewedBy.bots.filter((login) => login.startsWith('greptile')).length : 0,
  teammateReviews: pull.reviewedBy ? pull.reviewedBy.people.filter((login) => login !== me && login !== pull.author).length : 0,
  stackOrder: pull.stack ? `${pull.stack.position}/${pull.stack.size}` : null,
  agent: agentOf(task),
  ...taskFields(task, `${pull.repository}#${pull.number}`, pull.url),
  project: task && task.project === 'Other' ? otherProject : (task && task.project) || null,
  task: task ? `${task.repo}/${task.branch}` : null
})
const taskCard = (task) => ({
  ...blankCard,
  id: task.id || `${task.repo}/${task.branch}`,
  title: task.title || task.branch,
  url: task.pull || task.ticket || null,
  ref: `${ticketIdOf(task.ticket) || task.branch} → ${task.base || 'master'}`,
  opened: (task.agent && task.agent.since) || task.updated,
  agent: agentOf(task),
  project: task.project === 'Other' ? otherProject : task.project || null,
  ...taskFields(task, task.id || `${task.repo}/${task.branch}`, task.pull)
})
const byHandCard = (item) => {
  const listed = listedAgentOf(item.agent)
  return {
    ...blankCard,
    id: item.id,
    title: item.title,
    url: item.ticket,
    ref: ticketIdOf(item.ticket) || '',
    opened: item.added,
    agent: item.agent && item.agent.kind === 'talk' ? { state: 'idle', doing: null, kind: 'talk', since: item.agent.since, session: item.agent.session, sessionId: item.agent.sessionId }
      : listed || startingNow(item.agent) ? { state: 'working', doing: 'started', kind: item.agent.kind || null, since: item.agent.since, session: item.agent.session, sessionId: item.agent.sessionId }
      : agentsKnown && item.agent && item.agent.sessionId ? { state: 'done', doing: null, kind: item.agent.kind || null, since: item.agent.since, session: item.agent.session, sessionId: item.agent.sessionId } : null,
    size: sizeWords[item.size] || item.size,
    project: item.project,
    backlog: Boolean(item.backlog),
    ...taskFields(null),
    explanation: item.explanation || null,
    context: (item.context || []).map((entry) => ({ caption: entry.caption, url: proofUrl({ repo: 'by-hand', branch: item.id.replace(':', '-') }, entry.file), kind: entry.kind }))
  }
}

const answerStanding = (card, fallback) => {
  if (card.question && !card.question.answer) return `asked you ${ago(card.question.asked)} ago`
  if (card.question && !card.question.received) return `you answered ${ago(card.question.answer.at)} ago, not picked up yet`
  return `stopped ${ago(card.agent.since || fallback)} ago`
}
const needsAnswer = (card) => Boolean(card.question && !card.question.answer) || Boolean(card.agent && card.agent.state === 'stopped')
const answerNeed = (card) => {
  if (card.question && !card.question.answer) return "answer the agent's question"
  const asksFor = /^needs an approval in its terminal: (.+)$/.exec((card.agent && card.agent.doing) || '')
  if (card.agent && card.agent.state === 'stopped' && asksFor) return `approve in its terminal: ${asksFor[1]}`
  if (card.agent && card.agent.state === 'stopped') return /approval/.test(card.agent.doing || '') ? 'give the agent the approval it waits for in its terminal' : 'open the agent, it stopped before finishing'
  return null
}
const inAgentHands = (card) => Boolean(card.agent) && (card.agent.state === 'working' || (card.agent.state === 'blocked' && Boolean(card.question && card.question.answer)))
const queuedNeed = (card, task, pull, flow) => {
  const teammate = pull && pull.author !== me ? `${nameOf(pull.author)}'s pull request` : null
  const prepared = Boolean(task && task.ready) || (Boolean(card.agent && ['ready', 'reviewing'].includes(card.agent.state)) && card.materials.length > 0)
  const fixes = card.materials.filter((material) => material.kind === 'difit').length
  if (prepared && teammate) return `review ${teammate} (prepared)`
  if (task && task.ready === 'fixes') return fixes === 1 ? 'look at 1 fix before it is pushed' : fixes ? `look at ${fixes} fixes before they are pushed` : 'look at the fixes before they are pushed'
  if (task && task.ready === 'work') return 'look at the built work before its pull request is opened'
  if (task && task.ready === 'review') return "read the agent's review of your pull request"
  if (flow && flow.state === 'queued' && resultToRead(card, task, pull)) return "read the agent's result in the explanation, then tick it done"
  if (flow && flow.state === 'queued' && flow.stopped) return stoppedNeed
  if (flow && flow.state === 'queued') return teammate ? `review ${teammate}, you queued it` : 'review it, you queued it'
  if (prepared) return card.agent.state === 'reviewing' ? 'finish the review you have open in difit' : 'look at what the agent prepared'
  return null
}
const threadsNeed = (pull) => {
  const from = [...pull.threads.people.filter((login) => login !== me).map(nameOf), ...(pull.threads.bot ? [botReviewer(pull) === 'greptile' ? 'greptile' : 'the bot'] : [])]
  const count = pull.threads.person + pull.threads.bot
  if (from.length === 1) return `reply to ${from[0]}'s ${plural(count, 'thread')}`
  return `reply to ${plural(count, 'thread')}${from.length ? ` from ${from.join(' and ')}` : ''}`
}
const waitingNeed = (card, pull, settled) => {
  if (pull.draft) return 'finish the draft and mark it ready for review'
  if (settled || inAgentHands(card)) return null
  if (pull.threads.person + pull.threads.bot) return threadsNeed(pull)
  const requesters = pull.reviewers.filter((reviewer) => reviewer.review === 'changes requested').map((reviewer) => nameOf(reviewer.login))
  return requesters.length ? `address the changes ${requesters.join(' and ')} requested` : null
}
const askingPlaces = ['Questions:', 'Merge:', 'Review:Queued', 'Review:Backlog', 'Work:Queued', 'Work:Waiting for Me', 'Ask:']
const withoutAgent = (card) => !card.agent || card.agent.state === 'done'
const respondStanding = (pull) => {
  const others = pull.threads.people.filter((login) => login !== me).map(nameOf)
  if (pull.threads.person) return `${plural(pull.threads.person, 'thread')}${others.length ? ` from ${others.join(' and ')}` : ''}, ${ago(pull.threads.since)}`
  if (pull.threads.bot) return `${plural(pull.threads.bot, 'thread')} from ${botReviewer(pull) === 'greptile' ? 'greptile' : 'the bot'}, ${ago(pull.threads.since)}`
  if (pull.checks === 'fail') return `checks failing, ${ago(pull.lastPush)}`
  return `${pull.notes[0] || 'needs you'}, ${ago(pull.stateSince || pull.lastPush)}`
}

const groupNames = {
  Questions: [''],
  Merge: ['', 'Blocked', 'Complete'],
  Review: ['', 'Queued', 'Queueing', 'Backlog', 'Blocked', 'Complete'],
  Work: ['', 'Queued', 'Queueing', 'Waiting for Me', 'Waiting for Review', 'Blocked', 'Complete'],
  Ask: ['']
}
const mergeKeys = ['Merge:', 'Merge:Blocked', 'Work:', 'Work:Queued', 'Work:Queueing', 'Work:Waiting for Me', 'Work:Waiting for Review', 'Ask:']
const renameSectionKeys = (lists) => Object.fromEntries(Object.entries(lists || {}).map(([key, value]) => {
  const [name, group, ...rest] = key.split(':')
  return [[renamedSections[name] || name, ...(group === undefined ? [] : [renamedGroups[group] || group]), ...rest].join(':'), value]
}))
const renameSectionWords = (text) => Object.entries({ ...renamedSections, ...renamedGroups }).reduce((words, [before, after]) => words.replace(new RegExp(`^(moved to )?${before}$`), `$1${after}`), text || '')
const migrateSectionNames = () => {
  const placement = readJson(placementPath, null)
  if (placement) {
    const before = JSON.stringify(placement)
    for (const field of ['lists', 'traces', 'manual', 'computed']) if (placement[field]) placement[field] = renameSectionKeys(placement[field])
    for (const key of Object.keys(placement.traces || {})) placement.traces[key] = placement.traces[key].map((trace) => ({ ...trace, text: renameSectionWords(trace.text), to: trace.to ? Object.keys(renameSectionKeys({ [trace.to]: true }))[0] : trace.to }))
    if (JSON.stringify(placement) !== before) writeJson(placementPath, placement)
  }
  const mine = readJson(minePath, null)
  if (mine) {
    const before = JSON.stringify(mine)
    for (const tick of Object.values(mine.ticks || {})) tick.section = renamedSections[tick.section] || tick.section
    mine.order = renameSectionKeys(mine.order)
    if (JSON.stringify(mine) !== before) writeJson(minePath, mine)
  }
  const moves = readLines(movesPath)
  const renamedMoves = moves.map((move) => ({ ...move, from: renameSectionWords(move.from), text: renameSectionWords(move.text) })).map((move) => ({ ...move, from: movedWords[move.from] || move.from, text: move.text.replace(/^moved to (.+)$/, (whole, place) => `moved to ${movedWords[place] || place}`) }))
  if (JSON.stringify(renamedMoves) !== JSON.stringify(moves)) writeLines(movesPath, renamedMoves)
}
const markFields = ['ticks', 'unticked', 'completed', 'commentsDone', 'comments', 'flow', 'blocks', 'waits', 'tracked', 'checkFailed', 'asked', 'snoozed', 'dismissed']
const carryMarks = (marks, successors) => {
  let changed = false
  for (const [before, after] of Object.entries(successors)) {
    for (const field of markFields) {
      if (!marks[field] || marks[field][before] === undefined) continue
      marks[field][after] = field === 'comments' ? [...(marks[field][after] || []), ...marks[field][before]].sort((first, second) => Date.parse(first.at) - Date.parse(second.at)) : marks[field][after] ?? marks[field][before]
      delete marks[field][before]
      changed = true
    }
    for (const [list, ids] of Object.entries(marks.order || {})) {
      if (!ids.includes(before)) continue
      marks.order[list] = [...new Set(ids.map((id) => (id === before ? after : id)))]
      changed = true
    }
  }
  return changed
}
const carryPlacement = (successors) => {
  const placement = readJson(placementPath, null)
  if (!placement) return
  let changed = false
  for (const [before, after] of Object.entries(successors)) {
    for (const field of ['lists', 'computed']) {
      for (const [key, ids] of Object.entries(placement[field] || {})) {
        if (!ids.includes(before)) continue
        placement[field][key] = [...new Set(ids.map((id) => (id === before ? after : id)))]
        changed = true
      }
    }
  }
  if (changed) writeJson(placementPath, placement)
}
const mergeOrder = (pulls) => {
  const numbers = new Set(pulls.map((pull) => pull.number))
  const byNumber = new Map(pulls.map((pull) => [pull.number, pull]))
  const dependsOn = new Map(pulls.map((pull) => [pull.number, [...(pull.waitsOn || []), ...(pull.stackedOn ? [pull.stackedOn] : [])].filter((number) => numbers.has(number) && number !== pull.number)]))
  const soonest = (pull) => [pull.reviewDecision === 'APPROVED' && pull.checks === 'pass' ? 0 : 1, pull.threads.person + pull.threads.bot, pull.createdAt]
  const unitOf = (pull) => (pull.stack && byNumber.get(pull.stack.bottom)) || pull
  const compare = (first, second) => {
    const [one, two] = [soonest(unitOf(first)), soonest(unitOf(second))]
    for (const index of [0, 1, 2]) if (one[index] !== two[index]) return one[index] < two[index] ? -1 : 1
    return ((first.stack && first.stack.position) || 0) - ((second.stack && second.stack.position) || 0)
  }
  const placed = []
  const done = new Set()
  let lastStack = null
  while (placed.length < pulls.length) {
    const remaining = pulls.filter((pull) => !done.has(pull.number))
    const free = remaining.filter((pull) => dependsOn.get(pull.number).every((number) => done.has(number)))
    const reaches = (from, target, seen = new Set()) => from === target || (!seen.has(from) && !done.has(from) && (seen.add(from), dependsOn.get(from).some((next) => reaches(next, target, seen))))
    const inCycle = remaining.filter((pull) => (!pull.stackedOn || done.has(pull.stackedOn) || !numbers.has(pull.stackedOn)) && dependsOn.get(pull.number).filter((number) => !done.has(number)).every((number) => reaches(number, pull.number)))
    const ready = free.length ? free : inCycle.length ? inCycle : remaining
    ready.sort((first, second) => Number(!(first.stack && first.stack.bottom === lastStack)) - Number(!(second.stack && second.stack.bottom === lastStack)) || compare(first, second))
    placed.push(ready[0])
    done.add(ready[0].number)
    lastStack = ready[0].stack ? ready[0].stack.bottom : null
  }
  return placed.map((pull) => `${pull.repository}#${pull.number}`)
}
const shortDoing = (doing) => (doing || 'done').replace(/https?:\S+/g, '').split(/:|;|\(| - |,/)[0].trim() || 'done'
const liveAgent = (card) => Boolean(card.agent) && ['working', 'blocked', 'ready', 'reviewing', 'stopped'].includes(card.agent.state)
const flowGroups = { 'in-progress': '', queued: 'Queued', blocked: 'Blocked' }
const approvalStands = (pull) => Boolean(pull.myReview) && pull.myReview.state === 'APPROVED' && !pull.requestedMe
const pushAfterApprovalBringsItBack = false
const sinceMyReview = (pull) => {
  const review = pull.myReview
  const authored = review.commitsSince ? commitsAuthoredAfter(pull, review.at) : 0
  return {
    counted: typeof review.commitsSince === 'number',
    commits: authored === null ? review.commitsSince : authored,
    rebased: Boolean(review.commitsSince) && authored !== null && authored < review.commitsSince,
    replies: review.repliesSince || 0,
    rerequested: Boolean(review.rerequested) || Boolean(pull.requestedMe)
  }
}
const neededAgain = (pull) => {
  if (!pull.myReview) return false
  const since = sinceMyReview(pull)
  if (!since.counted) return Boolean(pull.respondedSinceReview) && !approvalStands(pull)
  return since.rerequested || since.replies > 0 || (since.commits > 0 && (pull.myReview.state !== 'APPROVED' || pushAfterApprovalBringsItBack))
}
const listWords = (parts) => (parts.length > 2 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts.join(' and '))
const myReviewWords = (review) => `you ${review.state === 'APPROVED' ? 'approved' : review.state === 'CHANGES_REQUESTED' ? 'requested changes' : review.state === 'DISMISSED' ? 'reviewed (dismissed)' : 'commented'} ${ago(review.at)} ago`
const commitsAuthoredAfter = (pull, moment) => (pull.commits ? pull.commits.filter((commit) => Date.parse(commit.authored) > Date.parse(moment)).length : null)
const sameCommit = (first, second) => first.startsWith(second) || second.startsWith(first)
const staleReviewOf = (card, task, pull) => {
  if (!task || !card.materials.length || !pull.headSha) return null
  const review = pull.myReview
  if (review && Date.parse(review.at) > Date.parse(pull.lastPush)) return null
  const preparedHead = (task.review && task.review.preparedHead) || null
  if (preparedHead && sameCommit(pull.headSha, preparedHead)) return null
  const stillPrepared = Boolean(task.ready) || Boolean(task.agent && ['ready', 'reviewing'].includes(task.agent.state))
  const preparedSincePush = stillPrepared && Date.parse(task.updated) > Date.parse(pull.lastPush)
  if (!preparedHead && !(review && review.commitsSince > 0 && !preparedSincePush)) return null
  const preparedIndex = preparedHead && pull.commits ? pull.commits.findIndex((commit) => sameCommit(commit.oid, preparedHead)) : -1
  const commits = preparedIndex !== -1 ? pull.commits.length - 1 - preparedIndex : commitsAuthoredAfter(pull, (preparedHead && task.review.preparedAt) || (review ? review.at : pull.lastPush))
  return { preparedHead, head: pull.headSha, commits }
}
const staleReviewWords = (pull, stale) => {
  const did = stale.commits ? `pushed ${plural(stale.commits, 'commit')}` : stale.commits === 0 ? 'force-pushed' : 'pushed new commits'
  if (!pull.myReview) return `prepared, then ${nameOf(pull.author)} ${did}: not reviewed yet`
  return stale.commits && stale.commits !== sinceMyReview(pull).commits ? `the last ${stale.commits} not reviewed yet` : 'not reviewed yet'
}
const requestWords = (pull) => {
  const when = `${ago(pull.askedAt || pull.stateSince || pull.createdAt)} ago`
  if (pull.reason === 'asks you') return `${nameOf(pull.author)} requested you ${when}`
  if ((pull.reason || '').startsWith('asks ')) return `${nameOf(pull.author)} requested ${pull.reason.slice(5)} ${when}`
  return pull.reason === 'watched' ? 'you watch it' : ''
}
const reviewKindOf = (card, pull) => {
  if (pull.myReview) return 're-review'
  const underWay = Boolean(card.agent && ['working', 'ready', 'reviewing', 'blocked', 'stopped'].includes(card.agent.state)) || card.materials.length > 0 || Boolean(pull.pendingReview) || card.state === 'in-progress'
  return underWay ? 'in progress' : 'new'
}
const preparedWords = (card, pull, task) => {
  const prepared = Boolean(task && task.ready) || (Boolean(card.agent && card.agent.state === 'ready') && card.materials.length > 0)
  const drafted = !pull.pendingReview ? '' : pull.pendingComments ? `you have ${plural(pull.pendingComments, 'draft comment')}` : 'you have a draft review on GitHub'
  const stands = card.state === 'preparing' ? `being prepared${card.agent.doing ? `: ${card.agent.doing}` : ''}`
    : card.staleReview ? staleReviewWords(pull, card.staleReview)
    : card.agent && card.agent.state === 'reviewing' ? 'open in difit'
    : prepared ? 'prepared, ready for you'
    : card.materials.length && !pull.myReview ? 'prepared earlier'
    : ''
  return [stands, drafted].filter(Boolean)
}
const reviewStandingOf = (card, pull, task, mentioned, stackWords) => {
  const mentionedBy = mentioned ? nameOf(pull.mention.by) : null
  const waiting = card.waitsOn ? `waiting on ${card.waitsOn.who}` : ''
  if (!pull.myReview) return [waiting, requestWords(pull), mentionedBy ? `${mentionedBy} mentioned you ${ago(pull.mention.at)} ago` : '', ...preparedWords(card, pull, task), stackWords].filter(Boolean).join(' · ')
  const since = sinceMyReview(pull)
  const author = nameOf(pull.author)
  const deeds = [
    since.commits && since.rebased ? 'rebased' : '',
    since.commits ? `pushed ${plural(since.commits, 'commit')}` : '',
    since.replies ? `replied on ${since.replies} of your ${plural(pull.myReview.threads, 'thread')}` : '',
    since.rerequested ? 're-requested you' : '',
    mentionedBy === author ? 'mentioned you' : '',
    !since.commits && since.rebased ? 'rebased, nothing new' : ''
  ].filter(Boolean)
  const unanswered = since.commits && pull.myReview.threads && !since.replies ? `, no replies on your ${plural(pull.myReview.threads, 'thread')}` : ''
  return [waiting, myReviewWords(pull.myReview), deeds.length ? `${author} ${listWords(deeds)}${unanswered}` : '', mentionedBy && mentionedBy !== author ? `${mentionedBy} mentioned you` : '', ...preparedWords(card, pull, task), stackWords].filter(Boolean).join(' · ')
}
const staleRange = (stale) => (stale.preparedHead ? `${stale.preparedHead.slice(0, 10)}..${stale.head.slice(0, 10)}` : `the commits pushed since the last Prepare, up to ${stale.head.slice(0, 10)} (the prepared head was not recorded)`)
const reviewGroupOf = (card, pull, flow) => {
  const reviewed = Boolean(pull.myReview) && !neededAgain(pull) && !pull.pendingReview
  const reviewingSince = card.state === 'in-progress' && flow && Date.parse(flow.at) > Date.parse(pull.myReview ? pull.myReview.at : 0)
  if (reviewed && !reviewingSince) return 'Complete'
  if (card.state === 'preparing') return 'Queueing'
  return flowGroups[card.state] ?? 'Backlog'
}
const queueingOf = (card, flow) => card.state === 'preparing' && Boolean(flow) && flow.state === 'queued'
const agentFinishedSince = (card, flow) => Boolean(card.agent) && card.agent.state === 'done' && Date.parse(card.agent.since) > Date.parse(flow.at)
const resultToRead = (card, task, pull) => !task && !pull && Boolean(card.agent) && card.agent.state === 'done' && !card.materials.length && Boolean(card.explanation)
const queueReleased =(card, task, flow, pull) => Boolean(flow) && flow.state === 'queued' && !flow.stopped && agentFinishedSince(card, flow) && !card.materials.length && !(task && task.ready) && !resultToRead(card, task, pull)
const taskStateOf = (card, task, marks, pull) => {
  const flow = marks.flow[card.id]
  if (marks.blocks[card.id]) return 'blocked'
  if (flow && flow.state === 'in-progress' && !agentFinishedSince(card, flow)) return 'in-progress'
  if (card.agent && card.agent.state === 'working') return 'preparing'
  if (queuedNeed(card, task, pull, queueReleased(card, task, flow, pull) ? null : flow)) return 'queued'
  return 'not-started'
}
const tabGroupOf = (card, pull) => `${pull && pull.author !== me ? nameOf(pull.author) : card.project || (pull ? `pr ${pull.number}` : 'task')} - ${featureOf(card.title)}`.toLowerCase()

const yourTurnSince = (card, source, tick) => {
  if (!source || source.byHand) return null
  const after = (moment) => Boolean(moment) && Date.parse(moment) > Date.parse(tick.at)
  const task = source.task
  const pull = source.pull
  const now = new Date().toISOString()
  if (card.question && !card.question.answer && after(card.question.asked)) return { at: card.question.asked, why: 'the agent asked you a question' }
  if (card.agent && card.agent.state === 'stopped' && tick.agentState !== 'stopped') return { at: now, why: /approval/.test(card.agent.doing || '') ? 'the agent needs an approval' : 'the agent stopped' }
  if (!pull) return task && task.ready === 'work' && after(task.updated) ? { at: task.updated, why: "the agent's work is ready" } : null
  if (pull.mention && after(pull.mention.at)) return { at: pull.mention.at, why: `${nameOf(pull.mention.by)} mentioned you` }
  if (pull.author !== me) {
    if (neededAgain(pull) && after(pull.authorActivity)) return { at: pull.authorActivity, why: `${nameOf(pull.author)} responded` }
    if (task && task.ready === 'review' && after(task.updated)) return { at: task.updated, why: 'a prepared review is ready' }
    return null
  }
  const approver = pull.reviewers.find((reviewer) => reviewer.reviewedAt === pull.lastReview && reviewer.review === 'approved')
  if (after(pull.lastReview) && !approver) return { at: pull.lastReview, why: 'a new review' }
  if (pull.threads && after(pull.threads.lastOther)) return { at: pull.threads.lastOther, why: 'a new comment' }
  if (task && task.ready === 'fixes' && after(task.updated)) return { at: task.updated, why: 'fixes are ready for your look' }
  if (tick.checks === 'pass' && pull.checks === 'fail') return { at: now, why: 'checks started failing' }
  if (card.merge === 'ready' && (tick.waits || tick.section !== 'Merge')) return { at: now, why: 'approved, ready to merge' }
  return null
}

let lastBuiltCards = {}
let lastSuccessors = {}
let localCommits = { updated: null, byWorktree: {} }
const commitCount = (worktree, range) => {
  try {
    return Number(childProcess.execFileSync('git', ['-C', worktree, 'rev-list', '--count', ...range], { env: childEnvironment, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 }).trim())
  } catch (error) {
    return null
  }
}
const localCommitsOf = (worktree, base, updated) => {
  if (localCommits.updated !== updated) localCommits = { updated, byWorktree: {} }
  if (!localCommits.byWorktree[worktree]) {
    const ahead = commitCount(worktree, [`origin/${base}..HEAD`])
    localCommits.byWorktree[worktree] = { ahead: ahead === null ? commitCount(worktree, [`${base}..HEAD`]) : ahead, unpushed: commitCount(worktree, ['HEAD', '--not', '--remotes']) }
  }
  return localCommits.byWorktree[worktree]
}
const buildState = () => {
  const github = readJson(githubPath, { updated: null, mine: [], teammates: [], meetings: [] })
  const tasks = readTasks()
  const mine = readMine()
  const projectsData = readProjects()
  const date = today()
  const hidden = (id) => mine.snoozed[id] === date || Boolean(mine.dismissed[id])
  const hiddenCards = []
  const noteHidden = (card, section) => hiddenCards.push({ id: card.id, title: card.title, url: card.url, section, why: mine.dismissed[card.id] ? 'dismissed' : 'snoozed until tomorrow' })
  const tasksByPull = new Map(tasks.filter((task) => task.pull).map((task) => [task.pull, task]))
  const tasksByBranch = new Map(tasks.map((task) => [`${task.repo}/${task.branch}`, task]))
  const taskOfPull = (pull) => tasksByPull.get(pull.url) || tasksByBranch.get(`${pull.repository}/${pull.head}`) || null
  const byHandOf = new Map(tasks.flatMap((task) => {
    const sessions = task.agent ? [task.agent.sessionId, ...(task.agent.former || [])].filter(Boolean) : []
    const item = Object.values(projectsData.tasks).find((candidate) => candidate.agent && sessions.includes(candidate.agent.sessionId))
    return item ? [[task, item]] : []
  }))
  const pullIdOfTask = new Map([...github.mine, ...github.teammates].flatMap((pull) => (taskOfPull(pull) ? [[taskOfPull(pull), `${pull.repository}#${pull.number}`]] : [])))
  const successors = {}
  for (const task of tasks) {
    const taskId = task.id || `${task.repo}/${task.branch}`
    const latest = pullIdOfTask.get(task) || taskId
    if (latest !== taskId) successors[taskId] = latest
    if (byHandOf.has(task)) successors[byHandOf.get(task).id] = latest
  }
  if (carryMarks(mine, successors)) updateMine((stored) => carryMarks(stored, successors))
  carryPlacement(successors)
  const cards = {}
  const sources = {}
  const sectionOf = {}
  const groupOf = {}
  const lists = Object.fromEntries(sectionNames.map((name) => [name, []]))
  const workReady = []
  const place = (card, section) => {
    if (hidden(card.id)) {
      noteHidden(card, section)
      return
    }
    sectionOf[card.id] = section
    lists[section].push(card.id)
  }

  const openUrls = new Set(github.mine.map((pull) => pull.url))
  const partKeyOf = (task) => (byHandOf.has(task) ? byHandOf.get(task).id : ticketIdOf(task.ticket))
  const partCounts = new Map()
  for (const task of tasks) {
    if (task.kind !== 'mine' || (task.pull && !openUrls.has(task.pull)) || !partKeyOf(task)) continue
    partCounts.set(partKeyOf(task), (partCounts.get(partKeyOf(task)) || 0) + 1)
  }
  const partOf = (task) => {
    const key = task ? partKeyOf(task) : null
    if (!key || (partCounts.get(key) || 0) < 2) return null
    const whole = byHandOf.get(task) || Object.values(projectsData.tasks).find((item) => ticketIdOf(item.ticket) === key)
    return whole ? whole.title : key
  }
  const reviewerNames = (pull) => pull.reviewers.filter((reviewer) => reviewer.status !== 'approved').map((reviewer) => nameOf(reviewer.login)).join(' and ')
  const anotherReview = (pull) => (pull.teamsPending || []).length ? pull.teamsPending.map((slug) => `needs ${slug.length <= 3 ? slug.toUpperCase() : slug} review`).join(', ') : 'waiting for another review'
  const waitingStanding = (pull) => pull.waits || (reviewerNames(pull) ? `waiting on ${reviewerNames(pull)}` : anotherReview(pull))
  for (const pull of github.mine) {
    const task = taskOfPull(pull)
    const card = pullCard(pull, task)
    cards[card.id] = card
    sources[card.id] = { pull, task, repository: pull.repository }
    card.partOf = partOf(task)
    card.state = taskStateOf(card, task, mine, pull)
    card.tabGroup = card.tabGroup || tabGroupOf(card, pull)
    const threadCount = pull.threads.person + pull.threads.bot
    const lastActivity = Date.parse(pull.threads.lastOther || 0) || 0
    const settledByAgent = Boolean(task && task.agent && task.agent.state === 'done' && task.agent.kind !== 'fix' && !task.ready) && Date.parse(task.updated) > lastActivity && pull.checks !== 'fail'
    const queued = card.state === 'queued' ? queuedNeed(card, task, pull, mine.flow[card.id]) : null
    const approvals = pull.reviewers.filter((reviewer) => reviewer.status === 'approved').length
    const approved = pull.reviewDecision === 'APPROVED'
    const fixesWaiting = Boolean(task && task.ready === 'fixes' && card.agent && ['ready', 'reviewing'].includes(card.agent.state))
    const openBase = github.mine.find((other) => other.head === pull.base)
    const waitFor = (number) => {
      const other = github.mine.find((candidate) => candidate.number === number)
      return { text: `waits for #${number}${other ? ` (${other.title})` : ''}`, card: `${pull.repository}#${number}` }
    }
    const holds = [
      pull.checks === 'pending' && { text: 'checks pending', url: `${pull.url}/checks` },
      openBase && waitFor(openBase.number),
      ...pull.waitsOn.filter((number) => !openBase || number !== openBase.number).map(waitFor),
      (pull.waits || '').includes('do not merge') && { text: 'do not merge label', url: pull.url }
    ].filter(Boolean)
    const githubHold = !['CLEAN', 'HAS_HOOKS', 'UNSTABLE'].includes(pull.mergeState) && pull.checks === 'pass' && { text: 'GitHub does not allow merging yet', url: pull.url }
    const changesRequested = pull.reviewers.some((reviewer) => reviewer.review === 'changes requested')
    const waitingForMe = pull.draft || Boolean(threadCount) || changesRequested
    const commentsDone = mine.commentsDone[card.id]
    const newSinceDone = (moment) => Boolean(moment) && Date.parse(moment) > Date.parse(commentsDone.at)
    const commentsStillDone = Boolean(commentsDone) && !newSinceDone(pull.threads.lastOther) && !(newSinceDone(pull.lastReview) && !pull.reviewers.some((reviewer) => reviewer.reviewedAt === pull.lastReview && reviewer.review === 'approved'))
    const reviewSettled = (commentsStillDone || !(pull.threads.person || changesRequested)) && !fixesWaiting && card.state !== 'in-progress'
    if (approved) card.reviewState = 'approved'
    else if (approvals) card.reviewState = plural(approvals, 'approval')
    if (approved && !needsAnswer(card) && reviewSettled) {
      const blockers = [
        pull.checks === 'fail' && { text: 'checks failing', url: `${pull.url}/checks` },
        pull.conflict && { text: 'has a conflict', url: pull.url },
        ...holds,
        githubHold,
        card.state === 'blocked' && { text: mine.blocks[card.id].reason }
      ].filter(Boolean)
      place(card, 'Merge')
      groupOf[card.id] = blockers.length ? 'Blocked' : ''
      card.standing = `approved ${ago(pull.stateSince)} ago`
      card.blockers = blockers.length ? blockers : null
      card.waits = blockers.length ? blockers.map((blocker) => blocker.text).join(' · ') : null
      card.merge = blockers.length ? 'blocked' : 'ready'
      card.needs = answerNeed(card) || (blockers.length ? null : 'merge')
    } else if (needsAnswer(card)) {
      place(card, 'Questions')
      card.standing = answerStanding(card, pull.stateSince)
      card.needs = answerNeed(card)
    } else {
      place(card, 'Work')
      const fixesReady = task && task.ready === 'fixes'
      const settled = settledByAgent && card.state === 'not-started'
      const waiting = waitingNeed(card, pull, settled)
      card.standing = fixesReady ? `fixes ready ${ago(task.updated)} ago` : waitingForMe ? (pull.draft ? 'draft' : respondStanding(pull)) : waitingStanding(pull)
      if (settled) card.standing = `${shortDoing(task.agent.doing)} ${ago(task.agent.since || task.updated)} ago`
      if (approved) card.standing = `approved, ${card.standing}`
      groupOf[card.id] = flowGroups[card.state] ?? (queueingOf(card, mine.flow[card.id]) ? 'Queueing' : waiting ? 'Waiting for Me' : 'Waiting for Review')
      card.needs = groupOf[card.id] === 'Queued' ? queued : groupOf[card.id] === 'Waiting for Me' ? waiting : null
    }
    if (approvals && !pull.draft && sectionOf[card.id] !== 'Merge' && !hidden(card.id) && !(approved && !reviewSettled)) {
      const reasons = [
        !approved && pull.threads.person && { text: `${plural(pull.threads.person, 'thread')} to answer`, card: card.id },
        pull.checks === 'fail' && { text: 'checks failing', url: `${pull.url}/checks` },
        pull.conflict && { text: 'has a conflict', url: pull.url },
        ...pull.reviewers.filter((reviewer) => !approved && reviewer.review === 'changes requested').map((reviewer) => ({ text: `${nameOf(reviewer.login)} requested changes`, url: pull.url })),
        !approved && { text: (pull.teamsPending || []).length ? anotherReview(pull) : 'needs another approval', url: pull.url },
        ...holds,
        approved && card.state === 'blocked' && { text: mine.blocks[card.id].reason },
        approved && needsAnswer(card) && { text: answerNeed(card), card: card.id }
      ].filter(Boolean)
      card.mergeBlockers = reasons.length ? reasons : [githubHold || { text: 'GitHub does not allow merging yet', url: pull.url }]
      lists.Merge.push(card.id)
    }
    const prsCopy = flowGroups[card.state] ?? (queueingOf(card, mine.flow[card.id]) ? 'Queueing' : (sectionOf[card.id] !== 'Ask' && card.needs) || pull.draft ? 'Waiting for Me' : 'Waiting for Review')
    if (['Ask', 'Questions', 'Merge'].includes(sectionOf[card.id]) && !(approved && ['Waiting for Review', 'Queued'].includes(prsCopy))) {
      card.prsCopy = prsCopy
      if (card.prsCopy === 'Waiting for Me' && !card.needs) card.needs = waitingNeed(card, pull, false)
      lists.Work.push(card.id)
    }
  }

  const mentionStands = (id, pull) => {
    const tick = mine.ticks[id]
    return Boolean(pull.mention) && !(tick && tick.checked && (!tick.at || tick.at > pull.mention.at))
  }
  for (const pull of github.teammates) {
    const task = taskOfPull(pull)
    const card = pullCard(pull, task)
    if (pull.mentionOnly && !mentionStands(card.id, pull)) continue
    sources[card.id] = { pull, task, repository: pull.repository }
    card.state = taskStateOf(card, task, mine, pull)
    card.tabGroup = card.tabGroup || tabGroupOf(card, pull)
    card.myReview = pull.myReview || null
    card.reviewKind = reviewKindOf(card, pull)
    if (needsAnswer(card)) {
      cards[card.id] = card
      place(card, 'Questions')
      card.standing = answerStanding(card, pull.stateSince)
      card.needs = answerNeed(card)
      continue
    }
    if (hidden(card.id)) {
      noteHidden(card, 'Review')
      continue
    }
    cards[card.id] = card
    place(card, 'Review')
    groupOf[card.id] = reviewGroupOf(card, pull, mine.flow[card.id])
    card.needs = groupOf[card.id] === 'Queued' ? queuedNeed(card, task, pull, mine.flow[card.id]) : groupOf[card.id] === 'Backlog' ? `${card.myReview ? 're-review' : 'review'} ${nameOf(pull.author)}'s pull request (no review prepared)` : null
    card.reviewState = { APPROVED: 'approved', CHANGES_REQUESTED: 'changes requested', REVIEW_REQUIRED: 'review required' }[pull.reviewDecision] || null
    card.stack = pull.stack ? pull.stack.members : null
    card.staleReview = groupOf[card.id] === 'Complete' ? null : staleReviewOf(card, task, pull)
    if (card.staleReview) card.needs = `re-review ${nameOf(pull.author)}'s pull request (${card.staleReview.commits ? plural(card.staleReview.commits, 'new commit') : 'new commits'} not prepared)`
  }

  const mentionAsks = new Set()
  for (const [id, source] of Object.entries(sources)) {
    const pull = source.pull
    if (!pull || !mentionStands(id, pull) || !['Review:Backlog', 'Review:Complete', 'Work:Waiting for Review', 'Work:Complete'].includes(`${sectionOf[id]}:${groupOf[id]}`)) continue
    mentionAsks.add(id)
    if (sectionOf[id] === 'Review' && groupOf[id] === 'Complete' && !pull.mentionOnly) cards[id].staleReview = staleReviewOf(cards[id], source.task, pull)
    groupOf[id] = 'Queued'
    cards[id].needs = `reply to ${nameOf(pull.mention.by)}'s mention`
    cards[id].standing = `${nameOf(pull.mention.by)} mentioned you ${ago(pull.mention.at)} ago`
  }
  for (const pull of github.teammates) {
    const id = `${pull.repository}#${pull.number}`
    const card = cards[id]
    if (!card || sectionOf[id] !== 'Review') continue
    card.waitsOn = mine.waits[id] || null
    if (groupOf[id] === 'Complete' && !mine.completed[id]) {
      card.reviewedHidden = true
      card.standing = reviewStandingOf({ ...card, state: 'reviewed', staleReview: null, materials: [] }, pull, null, false, '')
      hiddenCards.push({ id, title: card.title, url: card.url, section: 'Review', why: `reviewed, hidden until you are needed again: ${card.standing}${mine.blocks[id] ? ` · blocked: ${mine.blocks[id].reason}` : ''}` })
      continue
    }
    if (groupOf[id] === 'Complete') {
      card.standing = myReviewWords(pull.myReview)
      continue
    }
    const unreviewedUnder = pull.stack ? pull.stack.members.slice(0, pull.stack.position - 1).filter((member) => ['unreviewed', 'not asked'].includes(member.myReview)).map((member) => `#${member.number}`) : []
    const stackWords = unreviewedUnder.length ? `${pull.stack.position} of ${pull.stack.size} in ${nameOf(pull.author)}'s stack, ${unreviewedUnder.length > 3 ? `${unreviewedUnder.slice(0, 2).join(', ')} and ${unreviewedUnder.length - 2} more` : unreviewedUnder.join(', ')} under it not reviewed by you` : ''
    card.standing = reviewStandingOf(card, pull, sources[id].task, mentionStands(id, pull), stackWords)
  }

  for (const task of tasks) {
    if (task.pull && !openUrls.has(task.pull)) continue
    if (task.pull || task.kind !== 'mine' || pullIdOfTask.has(task)) continue
    const card = taskCard(task)
    const byHand = byHandOf.get(task)
    card.partOf = partOf(task)
    if (byHand) {
      if (!card.partOf) card.title = byHand.title
      card.project = card.project || byHand.project
      card.explanation = card.explanation || byHand.explanation || null
    }
    cards[card.id] = card
    sources[card.id] = { task, repository: task.repo }
    card.state = taskStateOf(card, task, mine, null)
    card.tabGroup = card.tabGroup || tabGroupOf(card, null)
    const completedToday = Boolean(mine.completed[card.id]) && isToday(mine.completed[card.id].at)
    if (needsAnswer(card)) {
      place(card, 'Questions')
      card.standing = answerStanding(card, task.updated)
      card.needs = answerNeed(card)
      if (sectionOf[card.id] && card.id !== assistantTaskId) {
        card.prsCopy = flowGroups[card.state] ?? 'Waiting for Me'
        lists.Work.push(card.id)
      }
    } else if (flowGroups[card.state] !== undefined) {
      place(card, 'Work')
      groupOf[card.id] = flowGroups[card.state]
      card.needs = card.state === 'queued' ? queuedNeed(card, task, null, mine.flow[card.id]) : null
      if (task.ready === 'work') workReady.push(card.id)
      card.standing = task.ready === 'work' ? `ready ${ago(card.agent && card.agent.since ? card.agent.since : task.updated)} ago, no pull request` : card.state
    } else if (task.agent && task.agent.state === 'done') {
      card.standing = `${shortDoing(task.agent.doing)} ${ago(task.agent.since || task.updated)} ago`
      if (isToday(task.agent.since || task.updated) || completedToday) {
        place(card, 'Work')
        groupOf[card.id] = 'Complete'
      }
    } else {
      card.standing = card.agent ? `${card.agent.doing || card.agent.state}, ${ago(card.agent.since || task.updated)}` : 'not started'
      if (card.id !== assistantTaskId && (liveAgent(card) || completedToday)) {
        place(card, 'Work')
        groupOf[card.id] = queueingOf(card, mine.flow[card.id]) ? 'Queueing' : 'Waiting for Review'
        if (card.agent && card.agent.state === 'working') card.standing = 'agent working'
      }
    }
  }

  const mergedToday = new Set()
  const departedToday = readJson(departedPath, { date, pulls: {} })
  for (const [id, gone] of Object.entries(departedToday.date === date ? departedToday.pulls : {})) {
    if (gone.state !== 'MERGED' || !gone.pull || gone.pull.author !== me || cards[id]) continue
    const card = pullCard(gone.pull, taskOfPull(gone.pull))
    card.agent = null
    card.standing = `merged ${new Date(gone.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase()}`
    cards[id] = card
    sources[id] = { pull: gone.pull, task: taskOfPull(gone.pull), repository: gone.pull.repository }
    place(card, 'Merge')
    groupOf[id] = 'Complete'
    mergedToday.add(id)
  }

  const sessionsWithTask = new Set(tasks.flatMap((task) => (task.agent ? [task.agent.sessionId, ...(task.agent.former || [])] : [])).filter(Boolean))
  const projects = projectsData.projects.map((project) => {
    const pullIds = github.mine
      .filter((pull) => project.pulls.includes(pull.url) || pull.tickets.some((ticket) => project.tickets.includes(ticket)) || (taskOfPull(pull) || {}).project === project.name)
      .map((pull) => `${pull.repository}#${pull.number}`)
    const pullTickets = new Set(github.mine.filter((pull) => pullIds.includes(`${pull.repository}#${pull.number}`)).flatMap((pull) => pull.tickets))
    const taskIds = Object.values(cards).filter((card) => sources[card.id].task && !sources[card.id].pull && card.project === project.name).map((card) => card.id)
    const byHandIds = project.tasks
      .map((id) => projectsData.tasks[id])
      .filter((item) => item && !item.done && !pullTickets.has(ticketIdOf(item.ticket)) && !(item.agent && sessionsWithTask.has(item.agent.sessionId)))
      .map((item) => {
        const card = byHandCard(item)
        cards[card.id] = card
        sources[card.id] = { byHand: item, repository: 'valinor' }
        card.standing = card.agent ? `${card.agent.state === 'done' ? 'agent finished, started' : 'started'} ${ago(card.agent.since)} ago` : 'not started'
        card.state = taskStateOf(card, null, mine, null)
        card.tabGroup = tabGroupOf(card, null)
        const blockedUnstarted = card.state === 'blocked' && !card.agent && !mine.blocks[card.id].started
        if (!hidden(card.id) && !sectionOf[card.id] && !blockedUnstarted && (flowGroups[card.state] !== undefined || card.state === 'preparing')) {
          place(card, 'Work')
          groupOf[card.id] = flowGroups[card.state] ?? (queueingOf(card, mine.flow[card.id]) ? 'Queueing' : 'Waiting for Review')
          card.needs = card.state === 'queued' ? queuedNeed(card, null, null, mine.flow[card.id]) : null
          card.standing = card.state === 'preparing' ? 'agent working' : card.agent ? card.standing : card.state
        }
        if (!hidden(card.id)) return card.id
        noteHidden(card, 'Projects')
        return null
      })
      .filter(Boolean)
    const doneByHandIds = project.tasks
      .map((id) => projectsData.tasks[id])
      .filter((item) => item && item.done)
      .map((item) => {
        const card = byHandCard(item)
        cards[card.id] = card
        sources[card.id] = { byHand: item, repository: 'valinor' }
        card.done = item.doneAt || null
        card.state = 'complete'
        card.agent = null
        card.standing = item.doneAt ? `done ${isToday(item.doneAt) ? '' : `${new Date(item.doneAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, `}${new Date(item.doneAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase()}` : 'done'
        card.buttons = []
        card.possible = []
        card.primary = null
        if (item.doneAt && isToday(item.doneAt) && !sectionOf[card.id]) {
          place(card, 'Work')
          groupOf[card.id] = 'Complete'
          card.completed = item.doneAt
        }
        return card.id
      })
    for (const id of pullIds) cards[id].project = cards[id].project || project.name
    const doneTaskIds = taskIds.filter((id) => mine.completed[id])
    const openCards = [...pullIds, ...taskIds.filter((id) => !mine.completed[id]), ...byHandIds]
    const done = project.done + (project.finished || []).length + doneByHandIds.length + doneTaskIds.length
    return { name: project.name, done, total: done + openCards.length, due: project.due, backlog: Boolean(project.backlog), cards: [...openCards, ...doneTaskIds, ...doneByHandIds] }
  })

  for (const card of Object.values(cards)) {
    card.titleOriginal = mine.titles[card.id] ? card.title : null
    card.title = mine.titles[card.id] || card.title
    card.state = card.state || 'not-started'
    card.block = mine.blocks[card.id] || null
    card.flowAt = mine.flow[card.id] ? mine.flow[card.id].at : null
    card.waitsOn = mine.waits[card.id] || null
    card.checkFailed = mine.checkFailed[card.id] || null
    const agentStillWorking = Boolean(card.agent) && card.agent.state === 'working'
    if (['queued', 'in-progress'].includes(card.state) && !agentStillWorking && !card.materials.length && sources[card.id] && sources[card.id].task) card.materials = withDescriptionEditor(derivedMaterials(sources[card.id].task, card.id, card.url), sources[card.id].task, card.id)
    const ownPull = sources[card.id] && sources[card.id].pull && sources[card.id].pull.author === me
    const brokenPull = Boolean(ownPull) && (sources[card.id].pull.conflict || sources[card.id].pull.checks === 'fail')
    card.waitsOnTeammate = Boolean(ownPull) && !brokenPull && (sectionOf[card.id] === 'Ask' || (sectionOf[card.id] === 'Work' && groupOf[card.id] === 'Waiting for Review'))
    const inBacklog = sectionOf[card.id] === 'Review' && groupOf[card.id] === 'Backlog'
    const stalePrepared = Boolean(card.staleReview)
    const reprepareAsked = stalePrepared && Boolean(mine.flow[card.id]) && mine.flow[card.id].staleHead === card.staleReview.head && Date.now() - Date.parse(mine.flow[card.id].at) < 5 * 60 * 1000
    card.queueing = groupOf[card.id] === 'Queueing' || card.prsCopy === 'Queueing' || reprepareAsked
    if (!mergedToday.has(card.id) && !card.done) {
      card.possible = ['queue', 'review', 'block', 'requeue', 'dismiss']
      card.buttons = [
        (inBacklog || (stalePrepared && !reprepareAsked && !['preparing', 'in-progress'].includes(card.state)) || (!['queued', 'preparing', 'in-progress'].includes(card.state) && !card.materials.length && !card.waitsOnTeammate)) && 'queue',
        !inBacklog && !stalePrepared && !card.queueing && !agentStillWorking && (card.materials.length > 0 || card.state === 'queued') && 'review',
        card.state !== 'blocked' && 'block',
        ['in-progress', 'blocked'].includes(card.state) && 'requeue',
        'dismiss'
      ].filter(Boolean)
    }
    card.buttons = buttonOrder.filter((button) => card.buttons.includes(button))
    const tick = mine.ticks[card.id]
    card.checked = Boolean(tick && tick.checked && tick.section === (sectionOf[card.id] || null))
    if (card.checked && !tick.at) {
      const baseline = { ...tick, at: new Date().toISOString(), checks: card.checks || null, waits: card.waits || null, agentState: card.agent ? card.agent.state : null }
      updateMine((mineData) => {
        mineData.ticks[card.id] = baseline
      })
      mine.ticks[card.id] = baseline
    }
    const turn = tick && tick.checked && mine.ticks[card.id].at && !card.reviewer ? yourTurnSince(card, sources[card.id], mine.ticks[card.id]) : null
    if (turn) {
      card.checked = false
      const note = { why: turn.why, at: turn.at, cleared: new Date().toISOString() }
      updateMine((mineData) => {
        delete mineData.ticks[card.id]
        mineData.unticked[card.id] = note
      })
      mine.unticked[card.id] = note
      appendLine(movesPath, { at: note.cleared, id: card.id, title: card.title, from: '', text: `unticked: ${turn.why}` })
    }
    const unticked = mine.unticked[card.id]
    card.unticked = unticked && Date.now() - Date.parse(unticked.cleared) < 15 * 60 * 1000 && !card.checked ? unticked : null
    const completed = mine.completed[card.id]
    const asksNow = sectionOf[card.id] === 'Questions' && Boolean(card.question && !card.question.answer)
    if (completed && sectionOf[card.id] && !asksNow) {
      if (yourTurnSince(card, sources[card.id], completed)) {
        updateMine((mineData) => {
          delete mineData.completed[card.id]
        })
      } else if (sectionOf[card.id] === 'Work' && sources[card.id].pull && !isToday(completed.at)) {
        const pull = sources[card.id].pull
        const waiting = waitingNeed(card, pull, false)
        groupOf[card.id] = waiting ? 'Waiting for Me' : 'Waiting for Review'
        card.standing = waiting ? (pull.draft ? 'draft' : respondStanding(pull)) : waitingStanding(pull)
        card.needs = waiting
      } else if (sectionOf[card.id] === 'Merge' && !mergedToday.has(card.id)) {
        card.checked = true
        card.completed = completed.at
      } else {
        if (sectionOf[card.id] === 'Questions') {
          const pull = sources[card.id].pull
          const home = pull && pull.author !== me ? 'Review' : 'Work'
          lists.Questions.splice(lists.Questions.indexOf(card.id), 1)
          if (!lists[home].includes(card.id)) lists[home].push(card.id)
          sectionOf[card.id] = home
          card.prsCopy = null
        }
        groupOf[card.id] = 'Complete'
        card.standing = `completed by you ${new Date(completed.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase()}`
        card.completed = completed.at
      }
    }
    const reviewFlow = mine.flow[card.id]
    if (card.question && card.question.answer && !card.question.received && sectionOf[card.id] !== 'Questions') card.standing = answerStanding(card, null)
    if (reviewFlow && ((reviewFlow.state === 'in-progress' && agentFinishedSince(card, reviewFlow)) || queueReleased(card, sources[card.id] && sources[card.id].task, reviewFlow, sources[card.id] && sources[card.id].pull))) {
      updateMine((mineData) => {
        delete mineData.flow[card.id]
      })
      delete mine.flow[card.id]
    }
    if (groupOf[card.id] === 'Complete') {
      card.state = 'complete'
      if (card.completed || (mine.ticks[card.id] && mine.ticks[card.id].checked)) card.checked = true
      const keepsBlock = sectionOf[card.id] === 'Review'
      if (mine.flow[card.id] || (mine.blocks[card.id] && !keepsBlock)) {
        updateMine((mineData) => {
          delete mineData.flow[card.id]
          if (!keepsBlock) delete mineData.blocks[card.id]
        })
        delete mine.flow[card.id]
      }
    }
  }
  Object.values(cards).forEach((card) => {
    card.comments = mine.comments[card.id] || []
  })
  const waitedOn = new Set(github.mine.flatMap((pull) => pull.reviewers.filter((reviewer) => reviewer.status !== 'approved').map((reviewer) => reviewer.login)))
  const attention = (id) => {
    const card = cards[id]
    const pull = sources[id] && sources[id].pull
    const agentState = card.agent ? card.agent.state : null
    const readyFirst = card.primary === 'open' || card.primary === 'send' ? 0 : agentState === 'working' ? 3 : 1
    if (!pull) return readyFirst * 1000
    const fromPeople = pull.threads && pull.threads.person ? 0 : 1
    const owedAReview = pull.author !== me && waitedOn.has(pull.author) ? 0 : 1
    const stackPlace = pull.stack ? pull.stack.position : 0
    return readyFirst * 1000 + (pull.author === me ? fromPeople : owedAReview) * 100 + stackPlace
  }
  const ordered = (list, ids) => {
    const order = mine.order[list] || []
    const rank = (id) => (order.includes(id) ? order.indexOf(id) : order.length)
    return [...ids].sort((first, second) => rank(first) - rank(second))
  }

  const dayHours = mine.day && mine.day.date === date ? mine.day.hours : {}
  const day = []
  for (let hour = firstHour; hour <= lastHour; hour += 1) {
    const entry = dayHours[hour] || {}
    day.push({
      hour,
      title: entry.title || '',
      cards: (entry.cards || []).filter((id) => cards[id]),
      meetings: github.meetings.filter((meeting) => Number(meeting.start.split(':')[0]) === hour).map((meeting) => `${clockOf(meeting.start)} ${meeting.title}`)
    })
  }

  const waitingOf = (pull) => {
    const hiddenEntry = hiddenCards.find((entry) => entry.id === `${pull.repository}#${pull.number}`)
    if (hiddenEntry) return hiddenEntry.why === 'dismissed' ? 'dismissed' : 'snoozed'
    if (pull.draft) return 'draft'
    if (pull.checks === 'pending') return 'checks running'
    if (pull.waits) return pull.waits
    if (reviewerNames(pull)) return `waiting on ${reviewerNames(pull)}`
    if (pull.reviewDecision === 'REVIEW_REQUIRED') return anotherReview(pull)
    return pull.notes[0] || pull.column.replace(/-/g, ' ')
  }
  const pullRow = (pull, note) => ({ id: `${pull.repository}#${pull.number}`, number: pull.number, title: pull.title, note, waiting: waitingOf(pull), state: (cards[`${pull.repository}#${pull.number}`] || {}).state || null, stack: pull.stack ? `${pull.stack.position}/${pull.stack.size}` : '', age: ago(pull.stateSince || pull.createdAt), old: daysSince(pull.stateSince || pull.createdAt) >= 4, url: pull.url })
  const inColumn = (column) => github.mine.filter((pull) => pull.column === column && !(column !== 'drafted' && pull.draft))
  const needsMeNote = (pull) => {
    const task = taskOfPull(pull)
    if (task && task.ready === 'fixes') return 'fixes ready'
    const threadCount = pull.threads.person + pull.threads.bot
    if (threadCount && !pull.threads.person) return `${plural(threadCount, 'thread')} from ${botReviewer(pull) === 'greptile' ? 'greptile' : 'the bot'}`
    return threadCount ? plural(threadCount, 'thread') : pull.checks === 'fail' ? 'checks failing' : pull.notes[0] || ''
  }
  const agentWorkRows = workReady.filter((id) => sectionOf[id]).map((id) => ({ id, number: '', title: cards[id].title, note: 'work ready, no pull request', stack: '', age: ago(cards[id].opened), old: false, url: cards[id].url }))
  const draftRows = inColumn('drafted').map((pull) => pullRow(pull, (cards[`${pull.repository}#${pull.number}`].question ? 'question' : 'draft')))
  const pulls = {
    you: [
      { heading: 'Needs me', rows: inColumn('needs-me').map((pull) => pullRow(pull, needsMeNote(pull))) },
      { heading: 'Accepted', rows: inColumn('accepted').map((pull) => pullRow(pull, 'merge')) },
      { heading: 'Not published', rows: [...draftRows, ...agentWorkRows] }
    ],
    others: [
      { heading: 'Needs review', rows: inColumn('needs-review').map((pull) => pullRow(pull, cards[`${pull.repository}#${pull.number}`].reviewer ? cards[`${pull.repository}#${pull.number}`].standing : reviewerNames(pull))) },
      { heading: 'Can be reviewed', rows: inColumn('can-review').map((pull) => pullRow(pull, reviewerNames(pull))) },
      { heading: 'Wait to review', rows: inColumn('wait-to-review').map((pull) => pullRow(pull, reviewerNames(pull))) },
      { heading: 'Blocked', rows: inColumn('blocked').map((pull) => pullRow(pull, pull.waits || '')) }
    ]
  }

  const placement = readJson(placementPath, { date, lists: {}, traces: {} })
  const placementBefore = JSON.stringify(placement)
  placement.date = date
  const keyOf = {}
  const current = {}
  for (const name of sectionNames) {
    const byAttention = ordered(name, [...lists[name]].sort((first, second) => attention(first) - attention(second)))
    for (const group of groupNames[name] || ['']) {
      const key = `${name}:${group}`
      const alsoMerge = (id) => name === 'Merge' && Boolean(cards[id].mergeBlockers)
      const alsoPrs = (id) => name === 'Work' && Boolean(cards[id].prsCopy)
      current[key] = byAttention.filter((id) => (alsoMerge(id) ? 'Blocked' : alsoPrs(id) ? cards[id].prsCopy : groupOf[id] || '') === group)
      for (const id of current[key]) if ((!alsoMerge(id) && !alsoPrs(id)) || !sectionOf[id]) keyOf[id] = key
    }
  }
  const asked = new Set(askingPlaces.flatMap((key) => current[key] || []))
  for (const card of Object.values(cards)) {
    if (asked.has(card.id) && !card.needs) console.log(`needs: ${card.id} sits in ${askingPlaces.filter((key) => (current[key] || []).includes(card.id)).join(' and ')} with nothing named for him`)
    card.needs = asked.has(card.id) ? card.needs || null : null
  }
  const agentHas = (card) => {
    const task = sources[card.id] && sources[card.id].task
    const agent = card.agent
    if (agent && agent.kind === 'fix') return false
    if (agent && ['working', 'blocked', 'ready', 'reviewing', 'stopped'].includes(agent.state)) return true
    if (card.state === 'queued') return card.needs !== stoppedNeed
    return ['in-progress', 'blocked'].includes(card.state) && Boolean(task && task.ready) && !(agent && agent.state === 'done')
  }
  const factStatus = (card) => {
    const home = sectionOf[card.id] || null
    const group = groupOf[card.id] || ''
    const pull = sources[card.id] && sources[card.id].pull
    const teammate = Boolean(pull) && pull.author !== me
    if (card.done || (group === 'Complete' && !(teammate && !mine.completed[card.id]))) return 'Done'
    if (teammate) return reviewOthersStatus
    if (card.waitsOn && card.state !== 'blocked') return 'Waiting on Others'
    if (agentHas(card)) return reviewAgentsStatus
    if (card.needs === stoppedNeed || (pull && pull.draft)) return startWorkStatus
    if (home === 'Merge') return group === '' ? mergeStatus : 'Waiting on Others'
    if (pull && card.state === 'in-progress' && pull.reviewDecision === 'APPROVED' && pull.checks === 'pass' && !pull.conflict) return mergeStatus
    if (pull && mentionAsks.has(card.id)) return 'Waiting on Others'
    if (pull && (home === 'Work' ? group === 'Waiting for Me' || ['in-progress', 'blocked'].includes(card.state) && Boolean(waitingNeed(card, pull, false)) : home === 'Questions' && Boolean(waitingNeed(card, pull, false)))) return reviewAgentsStatus
    if (pull) return 'Waiting on Others'
    if (mine.completed[card.id]) return 'Done'
    if (card.agent && card.agent.state === 'done' && card.id !== assistantTaskId) return reviewAgentsStatus
    return startWorkStatus
  }
  const pinnedBefore = placement.pinned || {}
  const statusOf = (card) => {
    const facts = factStatus(card)
    if (card.state !== 'in-progress' || facts === 'Done' || facts === reviewOthersStatus) return facts
    const earlier = (placement.statuses || {})[card.id]
    return pinnedBefore[card.id] || (statusNames.includes(earlier) && earlier !== 'Done' ? earlier : facts)
  }
  const readyOf = (card) => {
    if (card.status === 'Done' || card.blocked || card.needsYou || card.running || card.staleReview || card.reviewedHidden) return false
    const task = sources[card.id] && sources[card.id].task
    const prepared = card.state === 'queued' || Boolean(task && task.ready) || (Boolean(card.agent) && ['ready', 'reviewing'].includes(card.agent.state) && card.materials.length > 0)
    if (card.status === mergeStatus) return true
    if (card.status === reviewOthersStatus) return prepared && !card.waitsOn
    if (card.status === 'Waiting on Others') return Boolean(task && task.ready === 'fixes' && sources[card.id].pull && sources[card.id].pull.author === me)
    if (card.status === reviewAgentsStatus) return agentHas(card) || (Boolean(card.agent) && card.agent.state === 'done' && !(sources[card.id] && sources[card.id].pull))
    return false
  }
  const blockedOf = (card) => {
    if (card.status === 'Done') return null
    if (card.block) return { reason: card.block.reason, at: card.block.at, by: 'you' }
    const holds = sectionOf[card.id] === 'Merge' && card.status === 'Waiting on Others' ? (card.blockers || []).filter((blocker) => !checkBlockers.includes(blocker.text) && !waitingBlocker(blocker.text)) : []
    return holds.length ? { reason: holds.map((blocker) => blocker.text).join(' · '), at: null, by: 'page' } : null
  }
  const nextOf = (card) => {
    const pull = sources[card.id] && sources[card.id].pull
    if (card.status === 'Done' || card.reviewedHidden) return null
    if (card.needsYou) return { who: 'you', what: card.needs || 'answer the agent', press: null }
    if (card.blocked) return null
    if (card.on) return { who: 'you', what: 'current', press: null }
    if (card.running) return { who: 'agent', what: 'is working on it', press: null }
    if (card.ready) return { who: 'you', what: card.needs || 'look at what the agent left for you', press: null }
    if (card.status === reviewOthersStatus && card.waitsOn) return { who: 'others', what: `waiting on ${card.waitsOn.who}`, press: null }
    if (card.staleReview && card.buttons.includes('queue')) return { who: 'agent', what: `can prepare the review of ${nameOf(pull.author)}'s ${card.staleReview.commits ? plural(card.staleReview.commits, 'new commit') : 'new commits'}`, press: 'queue' }
    const reviewers = pull && pull.author === me ? pull.reviewers.filter((reviewer) => reviewer.status !== 'approved').map((reviewer) => nameOf(reviewer.login)) : []
    const broken = card.status === 'Waiting on Others' && pull && pull.author === me && !card.waitsOn ? (pull.conflict ? 'the conflict with its base' : pull.checks === 'fail' ? 'the failing checks' : null) : null
    if (broken) return card.buttons.includes('queue') ? { who: 'agent', what: `can fix ${broken}`, press: 'queue' } : { who: 'you', what: `fix ${broken}`, press: null }
    if (card.chase) return { who: 'you', what: card.chase.why, press: null }
    if (card.status === 'Waiting on Others' && card.needs && mentionAsks.has(card.id)) return { who: 'you', what: card.needs, press: null }
    const lastComment = pull ? [pull.threads.lastOther, pull.lastReview].filter(Boolean).sort().pop() : null
    const pickedUp = [mine.commentsDone[card.id] && mine.commentsDone[card.id].at, card.agent && card.agent.kind === 'address' && card.agent.since].some((moment) => Boolean(moment) && Date.parse(moment) > Date.parse(lastComment || 0))
    if (card.status === 'Waiting on Others' && card.address && !card.address.off && !pickedUp) return { who: 'agent', what: 'can address the review comments', press: 'address' }
    if (card.status === 'Waiting on Others') return { who: 'others', what: card.waitsOn ? `waiting on ${card.waitsOn.who}` : card.waits ? `waiting on ${card.waits.replace(/waits for (#\d+)/g, '$1 to merge')}` : reviewers.length ? `waiting on ${reviewers.join(' and ')}'s review` : 'waiting on review', press: null }
    if (card.status === reviewOthersStatus && !card.materials.length && card.buttons.includes('queue')) return { who: 'agent', what: `can prepare the review of ${nameOf(pull.author)}'s pull request`, press: 'queue' }
    if (card.status === reviewAgentsStatus && groupOf[card.id] === 'Waiting for Me' && card.address && !card.address.off) return { who: 'agent', what: `can ${(card.needs || 'address the comments').replace(/^reply to/, 'address')}`, press: 'address' }
    if (card.status === startWorkStatus && !card.needs && card.buttons.includes('queue')) return card.url || card.explanation ? { who: 'agent', what: 'can start it', press: 'queue' } : { who: 'you', what: 'say what it is first: it has no ticket or explanation for an agent', press: null }
    return { who: 'you', what: card.needs || 'start it', press: null }
  }
  const chaseOf = (card) => {
    const pull = sources[card.id] && sources[card.id].pull
    if (card.status !== 'Waiting on Others' || !pull || pull.author !== me || pull.draft) return null
    if (card.waitsOn || card.needs || sectionOf[card.id] !== 'Work' || groupOf[card.id] !== 'Waiting for Review') return null
    if (pull.conflict || pull.checks === 'fail') return null
    if (pull.stack && pull.stack.position > chaseStackDepth) return null
    const waitingReviewers = pull.reviewers.filter((reviewer) => reviewer.status !== 'approved')
    const asks = waitingReviewers.flatMap((reviewer) => [reviewer.asked, reviewer.requestedAt, (mine.asked[card.id] || {})[reviewer.login]])
    const since = [pull.createdAt, pull.readyAt, ...asks].filter((moment) => typeof moment === 'string').sort().pop()
    const hours = workingHoursSince(since)
    if (hours <= chaseAfterDays * 24) return null
    const days = Math.floor(hours / 24)
    const names = waitingReviewers.map((reviewer) => nameOf(reviewer.login)).join(' and ')
    return { since, days, why: `no review for ${days} working days: ask ${names || 'a reviewer'} again`, reviewers: waitingReviewers.map((reviewer) => reviewer.login) }
  }
  const checkGroupOf = (name) => (/checks complete$/i.test(name) ? 'summary'
    : /do not merge/i.test(name) ? null
    : /lint/i.test(name) ? 'formatting'
    : /smoke|jest|unit tests|integration tests|subproject tests|database tests|agent checks/i.test(name) ? 'tests'
    : /format|scalafix|scalafmt|generated models|pr title/i.test(name) ? 'formatting'
    : /build|compile|typecheck|bundle size|preflight|deploy/i.test(name) ? 'build'
    : 'tests')
  const ciOf = (card) => {
    const pull = sources[card.id] && sources[card.id].pull
    if (!pull) return null
    const runs = (pull.checkRuns || []).map((run) => ({ ...run, group: checkGroupOf(run.name) })).filter((run) => run.group)
    const worst = (results) => (results.includes('failed') ? 'failed' : results.includes('running') ? 'running' : results.length ? 'success' : null)
    const groups = Object.fromEntries(['build', 'formatting', 'tests'].map((group) => [group, worst(runs.filter((run) => run.group === group).map((run) => run.result))]))
    const summary = worst(runs.filter((run) => run.group === 'summary').map((run) => run.result))
    if (summary === 'failed' && !Object.values(groups).includes('failed')) groups.tests = 'failed'
    const all = Object.values(groups).filter(Boolean)
    const state = pull.checks === 'fail' || all.includes('failed') ? 'failing' : pull.conflict ? 'conflict' : pull.checks === 'pending' || all.includes('running') ? 'running' : all.length || pull.checks === 'pass' ? 'pass' : null
    return {
      state,
      ...groups,
      conflict: pull.conflict ? pull.base : null,
      failed: runs.filter((run) => run.result === 'failed' && run.group !== 'summary').map((run) => run.name)
    }
  }
  const reviewsByOf = (card) => {
    const pull = sources[card.id] && sources[card.id].pull
    if (!pull) return null
    return (pull.reviewsBy || []).map((review) => ({
      name: review.login === me ? 'you' : /^greptile/.test(review.login) ? 'greptile' : nameOf(review.login),
      verdict: { APPROVED: 'approved', CHANGES_REQUESTED: 'changes requested' }[review.state] || 'commented',
      at: review.at,
      comments: review.comments || 0
    }))
  }
  const pullFactsOf = (card) => {
    const pull = sources[card.id] && sources[card.id].pull
    if (!pull) return null
    const reviewers = pull.reviewers || []
    const myReview = pull.myReview && pull.myReview.state ? pull.myReview : null
    return {
      mine: pull.author === me,
      draft: Boolean(pull.draft),
      conflict: Boolean(pull.conflict),
      approvedBy: reviewers.filter((reviewer) => reviewer.review === 'approved').map((reviewer) => nameOf(reviewer.login)),
      changesBy: reviewers.filter((reviewer) => reviewer.review === 'changes requested').map((reviewer) => nameOf(reviewer.login)),
      waitingOn: reviewers.filter((reviewer) => reviewer.review !== 'approved').map((reviewer) => nameOf(reviewer.login)),
      reviewedBefore: reviewers.filter((reviewer) => reviewer.review !== 'approved' && reviewer.reviewedAt).map((reviewer) => nameOf(reviewer.login)),
      asked: reviewers.some((reviewer) => reviewer.requestedAt || reviewer.asked || reviewer.reviewedAt) || Boolean((pull.teamsPending || []).length),
      openThreads: pull.threads.person + pull.threads.bot,
      threadPeople: pull.threads.people.filter((login) => login !== me).map((login) => nameOf(login)),
      myReview: myReview ? { state: { APPROVED: 'approved', CHANGES_REQUESTED: 'changes requested', DISMISSED: 'dismissed' }[myReview.state] || 'commented', commitsSince: myReview.commitsSince || 0, repliesSince: myReview.repliesSince || 0, rerequested: Boolean(myReview.rerequested) } : null
    }
  }
  const localOf = (card) => {
    const source = sources[card.id]
    const task = source && source.task
    if (!task || task.kind !== 'mine' || !task.worktree || !fs.existsSync(task.worktree)) return null
    return { ...localCommitsOf(task.worktree, source.pull ? source.pull.base : task.base || 'master', github.updated), pull: Boolean(source.pull || task.pull) }
  }
  const addressOf = (card) => {
    const pull = sources[card.id] && sources[card.id].pull
    if (!pull || pull.author !== me) return null
    const requested = pull.reviewers.some((reviewer) => reviewer.review === 'changes requested')
    const off = !(pull.threads.person + pull.threads.bot) && !requested ? 'no open threads or requested changes'
      : card.agent && !['done', 'stopped'].includes(card.agent.state) ? 'an agent is already on it'
      : card.state === 'in-progress' ? 'it is current: stop it first'
      : null
    return { off }
  }
  const leftNeed = (card) => {
    if (card.agent && card.agent.state === 'done') return card.explanation ? "read the agent's result in the explanation, then tick it done" : 'check what the agent finished, then tick it done'
    return 'look at what the agent left for you'
  }
  const backOf = (card) => {
    const { pull, task } = sources[card.id] || {}
    if (task && task.back) return task.back
    if (!pull || pull.author !== me) return card.unticked ? card.unticked.why : null
    const requesters = pull.reviewers.filter((reviewer) => reviewer.review === 'changes requested').map((reviewer) => nameOf(reviewer.login))
    const threadCount = pull.threads.person + pull.threads.bot
    const commenters = [...pull.threads.people.filter((login) => login !== me).map(nameOf), ...(pull.threads.bot ? [botReviewer(pull) === 'greptile' ? 'greptile' : 'the bot'] : [])]
    const cause = threadCount ? `${commenters.join(' and ') || 'a reviewer'} left ${plural(threadCount, 'open thread')}`
      : requesters.length ? `${requesters.join(' and ')} requested changes`
      : pull.conflict ? 'it has a conflict with its base'
      : pull.checks === 'fail' ? 'checks failed'
      : pull.mention ? `${nameOf(pull.mention.by)} mentioned you`
      : card.unticked ? card.unticked.why : null
    const working = card.agent && ['fix', 'address'].includes(card.agent.kind) ? card.agent : null
    const kindWords = { fix: 'fixing it', address: 'addressing them' }
    const agentPart = task && task.ready === 'fixes' ? 'the agent has fixes ready for your look before pushing'
      : card.question && !card.question.answer ? 'the agent asks you before going on'
      : working && working.state === 'working' ? `the agent is ${kindWords[working.kind]}${working.doing ? `: ${working.doing}` : ''}`
      : working && working.state === 'done' && cause ? `the agent finished: ${shortDoing(working.doing)}`
      : null
    if (!cause && !(task && task.ready === 'fixes') && !(working && working.state === 'working')) return null
    return [cause, agentPart].filter(Boolean).join(' → ')
  }
  const inProject = new Set(projects.flatMap((project) => project.cards))
  for (const card of Object.values(cards)) {
    const pull = sources[card.id] && sources[card.id].pull
    card.status = statusOf(card)
    const settles = factStatus(card)
    card.settlesIn = card.status !== settles ? settles : null
    card.needsYou = sectionOf[card.id] === 'Questions'
    card.running = inAgentHands(card)
    card.on = card.state === 'in-progress' ? { since: card.flowAt } : null
    card.kind = !pull ? 'task' : pull.author === me ? 'pull request' : 'review'
    if (card.kind === 'review') card.project = reviewsProject
    card.listed = !hidden(card.id) && !card.reviewedHidden && (Boolean(sectionOf[card.id]) || (inProject.has(card.id) && card.status !== 'Done'))
    card.blocked = blockedOf(card)
    card.ready = readyOf(card)
    const asks = card.needsYou || (askingStatuses.includes(card.status) && !card.on && !card.blocked && !card.running && !card.reviewedHidden) || ([startWorkStatus, 'Waiting on Others'].includes(card.status) && Boolean(card.needs) && !card.on && !card.blocked && !card.waitsOn)
    if (asks && !card.needs) {
      card.needs = leftNeed(card)
      if (sectionOf[card.id] && asked.has(card.id)) console.log(`needs: ${card.id} is ${card.status} with nothing named for him`)
    }
    if (!asks) card.needs = null
    card.chase = chaseOf(card)
    card.address = addressOf(card)
    card.pullFacts = pullFactsOf(card)
    card.ci = ciOf(card)
    card.reviewsBy = reviewsByOf(card)
    card.local = localOf(card)
    card.addressed = sources[card.id] && sources[card.id].task && sources[card.id].task.addressed ? sources[card.id].task.addressed.count : null
    card.next = nextOf(card)
    card.back = card.status === 'Done' ? null : backOf(card)
  }
  const trackedBefore = JSON.stringify(mine.tracked)
  for (const [id, mark] of Object.entries(mine.tracked)) {
    const done = Boolean(cards[id]) && cards[id].status === 'Done'
    if (cards[id] && !done) delete mark.doneOn
    else if (mark.doneOn && mark.doneOn < today()) delete mine.tracked[id]
    else if (done && !mark.doneOn) mark.doneOn = today()
  }
  if (JSON.stringify(mine.tracked) !== trackedBefore) {
    updateMine((stored) => {
      stored.tracked = mine.tracked
    })
  }
  for (const card of Object.values(cards)) card.tracked = mine.tracked[card.id] || null
  const listedIds = Object.keys(cards).filter((id) => cards[id].listed)
  const looseProjects = [...new Set(listedIds.filter((id) => !inProject.has(id)).map((id) => looseProjectOf(cards[id])))]
  for (const name of looseProjects) {
    const known = projects.find((project) => project.name === name)
    const loose = listedIds.filter((id) => !inProject.has(id) && looseProjectOf(cards[id]) === name)
    const finished = loose.filter((id) => cards[id].status === 'Done')
    for (const id of loose) cards[id].project = name
    if (known) {
      known.cards = [...known.cards, ...loose]
      known.done += finished.length
      known.total += loose.length
    } else projects.push({ name, done: finished.length, total: loose.length, due: null, backlog: false, loose: true, cards: loose })
  }
  for (const card of Object.values(cards)) if (card.project === 'Other') card.project = otherProject
  const departed = readJson(departedPath, { date, pulls: {} })
  const goneText = (id) => {
    if (cards[id] && cards[id].reviewedHidden) return `hidden until you are needed again: ${cards[id].standing}`
    if (hiddenCards.some((hiddenCard) => hiddenCard.id === id)) return null
    if (cards[id]) return sources[id] && sources[id].pull && lastBuiltCards[id] && Boolean(lastBuiltCards[id].merge) && sources[id].pull.reviewDecision !== 'APPROVED' ? 'approval withdrawn' : 'nothing for you here now'
    const gone = departed.pulls[id]
    if (!gone) return 'no longer listed'
    if (gone.state === 'MERGED') return `merged${gone.by ? ` by ${nameOf(gone.by)}` : ''}`
    if (gone.state === 'CLOSED') return 'closed'
    return 'review no longer requested'
  }
  const merging = mergeOrder(github.mine)
  placement.manual = placement.manual || {}
  placement.computed = placement.computed || {}
  for (const key of mergeKeys) {
    const computed = (current[key] || []).filter((id) => merging.includes(id)).sort((first, second) => merging.indexOf(first) - merging.indexOf(second))
    placement.computed[key] = computed
    const manual = placement.manual[key]
    if (manual && manual.signature !== computed.join(',')) delete placement.manual[key]
  }
  for (const key of Object.keys(placement.lists)) {
    const [name, group] = key.split(':')
    if ((groupNames[name] || ['']).includes(group)) continue
    delete placement.lists[key]
  }
  delete placement.traces
  for (const key of new Set([...Object.keys(placement.lists), ...Object.keys(current)])) {
    const previous = placement.lists[key] || []
    const now = current[key] || []
    const stable = [...previous.filter((id) => now.includes(id)), ...now.filter((id) => !previous.includes(id))]
    const computed = placement.computed[key] ? [...placement.computed[key], ...now.filter((id) => !placement.computed[key].includes(id))] : null
    const manual = placement.manual[key] ? [...placement.manual[key].ids.filter((id) => now.includes(id)), ...now.filter((id) => !placement.manual[key].ids.includes(id))] : null
    placement.lists[key] = manual || computed || stable
    if (!placement.lists[key].length) delete placement.lists[key]
  }
  const statusBefore = placement.statuses || null
  placement.statuses = Object.fromEntries(listedIds.map((id) => [id, cards[id].status]))
  const namesChanged = placement.names !== statusNamesVersion
  placement.names = statusNamesVersion
  for (const [id, before] of Object.entries(statusBefore || {})) {
    const now = placement.statuses[id]
    if (namesChanged || now === before || (renamedStatuses[before] || []).includes(now)) continue
    const text = now ? `moved to ${now}` : goneText(id)
    if (!text) continue
    appendLine(movesPath, { at: new Date().toISOString(), id, title: (cards[id] || {}).title || (departed.pulls[id] && departed.pulls[id].title) || id, from: before, text })
  }
  const reviewedBefore = placement.reviewed || []
  placement.reviewed = Object.keys(cards).filter((id) => cards[id].reviewedHidden)
  for (const id of reviewedBefore) {
    if (!cards[id] || !cards[id].listed || cards[id].status !== reviewOthersStatus) continue
    appendLine(movesPath, { at: new Date().toISOString(), id, title: cards[id].title, from: '', text: `back in ${reviewOthersStatus}: ${cards[id].standing}` })
  }
  const onBefore = placement.on || Object.keys(statusBefore || {}).filter((id) => statusBefore[id] === 'In Progress')
  placement.on = listedIds.filter((id) => cards[id].on)
  for (const id of new Set([...onBefore, ...placement.on])) {
    if (onBefore.includes(id) === placement.on.includes(id) || !cards[id] || !cards[id].listed || cards[id].status === 'Done') continue
    appendLine(movesPath, { at: new Date().toISOString(), id, title: cards[id].title, from: '', text: placement.on.includes(id) ? `you started it, in ${cards[id].status}` : `"current" mark taken off, in ${cards[id].status}` })
  }
  const blockedBefore = placement.blocked || listedIds.filter((id) => cards[id].blocked)
  placement.blocked = listedIds.filter((id) => cards[id].blocked)
  for (const id of new Set([...blockedBefore, ...placement.blocked])) {
    if (blockedBefore.includes(id) === placement.blocked.includes(id) || !cards[id] || !cards[id].listed || cards[id].status === 'Done') continue
    appendLine(movesPath, { at: new Date().toISOString(), id, title: cards[id].title, from: '', text: cards[id].blocked ? `blocked: ${cards[id].blocked.reason}, in ${cards[id].status}` : `no longer blocked, in ${cards[id].status}` })
  }
  const dayStatuses = placement.day && placement.day.date === date ? placement.day.statuses : Object.fromEntries(statusNames.map((name) => [name, [...new Set(readLines(movesPath).filter((move) => move.from === name && isToday(move.at)).map((move) => move.id))]]))
  for (const id of listedIds) dayStatuses[cards[id].status] = [...new Set([...(dayStatuses[cards[id].status] || []), id])]
  placement.day = { date, statuses: dayStatuses }
  placement.pinned = Object.fromEntries(listedIds.filter((id) => cards[id].on && cards[id].status !== 'Done').map((id) => [id, cards[id].status]))
  const marksOf = (card) => [card.running && 'running', card.ready && 'ready', card.needsYou && 'question'].filter(Boolean)
  const marksBefore = placement.marks || null
  placement.marks = Object.fromEntries(listedIds.filter((id) => marksOf(cards[id]).length).map((id) => [id, marksOf(cards[id])]))
  for (const id of marksBefore && !namesChanged ? new Set([...Object.keys(marksBefore), ...Object.keys(placement.marks)]) : []) {
    const card = cards[id]
    if (!card || !card.listed || card.status === 'Done') continue
    const before = marksBefore[id] || []
    const now = placement.marks[id] || []
    const words = [...now.filter((mark) => !before.includes(mark)).map((mark) => markWords[mark][0]), ...before.filter((mark) => !now.includes(mark)).map((mark) => markWords[mark][1])]
    if (words.length) appendLine(movesPath, { at: new Date().toISOString(), id, title: card.title, from: '', text: `${words.join(', ')}, in ${card.status}` })
  }
  if (JSON.stringify(placement) !== placementBefore) writeJson(placementPath, placement)
  const reviewKindRanks = { 're-review': 0, 'in progress': 10, new: 20 }
  const rankOf = (id) => (cards[id].blocked ? 40 : (cards[id].status === reviewOthersStatus ? reviewKindRanks[cards[id].reviewKind] || 0 : 0) + (cards[id].ready ? 0 : cards[id].running ? 3 : cards[id].next && cards[id].next.who === 'others' ? 2 : 1))
  const sectionOrder = sectionNames.flatMap((name) => (groupNames[name] || ['']).flatMap((group) => placement.lists[`${name}:${group}`] || []))
  const baseOrder = [...new Set([...sectionOrder, ...projects.flatMap((project) => ordered(`project:${project.name}`, project.cards)), ...listedIds])]
  const stackKeyOf = (id) => {
    const pull = sources[id] && sources[id].pull
    return pull && pull.author !== me && pull.stack ? `${pull.repository}#${pull.stack.bottom}` : null
  }
  const stacksTogether = (name, ids) => {
    if (name !== reviewOthersStatus) return ids
    const dragged = new Set(mine.order[`status:${name}`] || [])
    const placed = new Set()
    return ids.flatMap((id) => {
      if (placed.has(id)) return []
      const key = dragged.has(id) ? null : stackKeyOf(id)
      const group = key ? ids.filter((other) => !dragged.has(other) && stackKeyOf(other) === key).sort((first, second) => sources[first].pull.stack.position - sources[second].pull.stack.position) : [id]
      group.forEach((member) => placed.add(member))
      return group
    })
  }
  const statusesOut = statusNames.map((name) => ({ name, number: statusNumbers[name] || null, today: dayStatuses[name] || [], cards: stacksTogether(name, ordered(`status:${name}`, baseOrder.filter((id) => cards[id] && cards[id].listed && cards[id].status === name)).map((id, index) => ({ id, index })).sort((first, second) => rankOf(first.id) - rankOf(second.id) || first.index - second.index).map((entry) => entry.id)) }))
  lastBuiltCards = JSON.parse(JSON.stringify(cards))
  lastSuccessors = successors
  const moves = readLines(movesPath)
  if (moves.length > 300) writeLines(movesPath, moves.slice(-200))
  const sectionsOut = sectionNames.map((name) => {
    const groups = (groupNames[name] || ['']).map((group) => ({ name: group, cards: placement.lists[`${name}:${group}`] || [] }))
    return { name, cards: groups.flatMap((group) => group.cards), groups }
  })

  const syncs = readLines(syncsPath)
  const lastOk = [...syncs].reverse().find((entry) => entry.ok)
  const state = {
    updated: github.updated,
    sync: { running: Boolean(refreshing), lastOk: lastOk ? lastOk.at : github.updated, pausedUntil: pausedUntil > Date.now() ? new Date(pausedUntil).toISOString() : null, history: syncs.slice(-50).reverse(), moves: readLines(movesPath).slice(-50).reverse() },
    date,
    agentsWorking: agentsList.filter((agent) => agent.kind === 'background' && agent.status === 'busy').length,
    agents: agentsList.filter((agent) => agent.kind === 'background').map((agent) => {
      const card = Object.values(cards).find((candidate) => listedAgentOf(candidate.agent) === agent)
      return { name: agent.name, sessionId: agent.sessionId, status: agent.status === 'waiting' ? 'needs an approval' : agent.status || null, state: agent.state || null, card: card ? card.id : null, section: card ? sectionOf[card.id] || null : null, cardStatus: card && card.listed ? card.status : null }
    }),
    statuses: statusesOut,
    sections: sectionsOut,
    cards,
    day,
    projects: projects.map((project) => ({ ...project, cards: ordered(`project:${project.name}`, project.cards) })),
    pulls,
    log: readLines(logPath).slice(-200),
    acked: [...acknowledged.keys()].filter((key) => Date.now() - acknowledged.get(key) < 2 * 60 * 60 * 1000),
    hidden: hiddenCards.map((hiddenCard) => ({ ...hiddenCard, title: mine.titles[hiddenCard.id] || hiddenCard.title })),
    reviewSuggestions: reviewSuggestionsOf(),
    answered: readLines(answersPath).slice(-20).reverse(),
    trackers: { water: (mine.trackers.water || []).filter(isToday), stood: (mine.trackers.stood || []).filter(isToday) },
    prompts: [...waitingPrompts.keys()].filter((sessionId) => promptOf(sessionId) && !Object.values(cards).some((card) => card.listed && card.needsYou && card.agent && card.agent.sessionId === sessionId)).map((sessionId) => {
      const prompt = waitingPrompts.get(sessionId)
      const listed = agentsList.find((agent) => agent.sessionId === sessionId)
      return { sessionId, name: (listed && listed.name) || path.basename(prompt.cwd || '') || 'a Claude session', background: Boolean(listed) && listed.kind === 'background', tool: prompt.tool, words: askedWordsOf(prompt.tool), detail: prompt.detail, at: prompt.at }
    })
  }
  return { state, sources, sectionOf, github }
}

const worktreeOf = (checkout, branch) => {
  if (dryRun) return checkout
  try {
    const printed = childProcess.execFileSync('/bin/zsh', ['-lic', 'wk "$1"', 'wk', branch], { cwd: checkout, env: childEnvironment, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    const directory = printed.trim().split('\n').pop()
    return directory && fs.existsSync(directory) ? directory : checkout
  } catch (error) {
    return checkout
  }
}
const featureOf = (title, wordCount = 3) => (title || '').toLowerCase().replace(/[^a-z0-9 ]/g, '').split(/\s+/).filter(Boolean).slice(0, wordCount).join(' ')
const sessionNameOf = ({ group, title, fallback, taken }) => {
  const nameWith = (wordCount) => `${group} - ${featureOf(title, wordCount)}`.toLowerCase()
  let wordCount = 3
  while (taken.has(nameWith(wordCount)) && nameWith(wordCount + 1) !== nameWith(wordCount)) wordCount += 1
  return taken.has(nameWith(wordCount)) ? `${nameWith(wordCount)} ${fallback}`.toLowerCase() : nameWith(wordCount)
}
const startAgent = async (id, kind, note) => {
  await listAgents()
  const { state, sources } = buildState()
  const card = state.cards[id]
  const source = sources[id]
  if (!card || !source) return { status: 404, error: `no card ${id}` }
  const sessionId = source.task && sessionIdOf(source.task.agent)
  if (card.agent && !['done', 'stopped'].includes(card.agent.state) && sessionId) {
    if (!note) return { status: 409, error: 'an agent is already on this card' }
    const messageId = crypto.randomUUID()
    return deliveryReply(await deliver({ sessionId, text: `[note] ${note}`, cwd: source.task.worktree || path.join(home, 'Projects', source.repository), id: messageId }), messageId)
  }
  const earlierAgent = (source.task && source.task.agent) || (source.byHand && source.byHand.agent) || null
  const earlier = listedAgentOf(earlierAgent)
  if (card.state === 'in-progress') return { status: 409, error: 'it is your current card, so no new agent is started on it: stop it first' }
  if (earlier && (earlier.status === 'busy' || attachedTo(earlier))) return { status: 409, error: `this card's session ${earlier.id} is ${earlier.status === 'busy' ? 'busy' : 'open in a terminal'}, so no second agent is started beside it` }
  const pull = source.pull
  const target = pull ? pull.url : source.byHand ? source.byHand.ticket || source.byHand.title : source.task.pull || source.task.ticket || source.task.title || source.task.branch
  const prompts = { review: `/review ${target} --prepare`, address: `/address-comments ${target} --unattended`, fix: `/fix-ci ${target}`, start: `/manage ${target}` }
  if (!prompts[kind]) return { status: 400, error: `kind must be one of ${Object.keys(prompts).join(', ')}` }
  const botsOnly = Boolean(pull) && pull.threads.person === 0 && pull.threads.bot > 0
  const models = { review: 'opus', address: 'opus', fix: 'opus', start: 'opus' }
  const group = pull && pull.author !== me ? nameOf(pull.author) : card.project || (pull ? `pr ${pull.number}` : source.repository)
  const taken = new Set(agentsList.filter((agent) => !earlier || agent.id !== earlier.id).map((agent) => (agent.name || '').toLowerCase()))
  const name = sessionNameOf({ group, title: card.title, fallback: pull ? `#${pull.number}` : id, taken })
  const byHandLine = source.byHand ? `\n\nThe work page's by-hand task ${id}, project "${card.project}": record --project "${card.project}" and --own-session in the task.json you create, which replaces its card.` : ''
  const prompt = `${prompts[kind]}${byHandLine}${note ? `\n\nNote from Camen: ${note}` : ''}`
  const checkout = path.join(home, 'Projects', source.repository)
  const worktrees = path.join(home, 'Projects', `.${source.repository}-worktrees`)
  const headBranch = pull ? pull.head : source.task ? source.task.branch : null
  const cwd = headBranch ? worktreeOf(checkout, headBranch) : checkout
  if (earlier) {
    await runClaude(['stop', earlier.id], home)
    console.log(`stopped ${earlier.sessionId} on ${id} before starting ${kind}: one agent per card`)
  }
  const worktreeRule = cwd !== checkout ? ['--append-system-prompt', `Your working directory ${cwd} is already this branch's git worktree, isolated from other jobs and the main checkout though it is not under .claude/worktrees/: edit in place and never call EnterWorktree, which stops for an approval nobody is at the terminal to give. For another branch's worktree, run \`wk <branch>\` in Bash, which makes one under ~/Projects/.<repo>-worktrees/ and prints its path, and \`cd\` there. Commit and push only as the skill says.`]
    : ['--append-system-prompt', `Your working directory ${cwd} is this repository's main checkout: do not edit here. For the task's branch, run \`wk <branch>\` in Bash, which makes a worktree under ~/Projects/.<repo>-worktrees/ and prints its path, then \`cd\` there and edit in place. Never call EnterWorktree, which stops for an approval nobody is at the terminal to give. Commit and push only as the skill says.`]
  const started = await startSession({ cwd, model: models[kind], name, prompt, addDirectories: [worktrees], flags: worktreeRule })
  if (source.task && earlierAgent && earlierAgent.sessionId) {
    const fresh = readJson(taskPathOf(source.task), source.task)
    writeJson(taskPathOf(source.task), { ...fresh, agent: { ...fresh.agent, former: [...((fresh.agent && fresh.agent.former) || []), earlierAgent.sessionId].slice(-20) } })
  }
  if (source.byHand) {
    updateProjects((projects) => {
      projects.tasks[id].agent = { session: name, sessionId: started.sessionId, since: new Date().toISOString(), kind }
    })
  } else {
    const repository = pull ? pull.repository : source.task.repo
    const branch = pull ? pull.head : source.task.branch
    const extra = source.task ? [] : ['--kind', pull.author === me ? 'mine' : 'teammate', '--pull', pull.url, '--title', pull.title, '--base', pull.base]
    childProcess.execFileSync(process.execPath, [taskSetScript, '--task', `${repository}/${branch}`, '--session', name, '--session-id', started.sessionId, '--agent-kind', kind, '--state', 'working', '--doing', 'starting', ...extra], { encoding: 'utf8' })
  }
  console.log(`started ${kind} on ${id}: ${name} (${started.sessionId})`)
  return { status: 200, session: name, sessionId: started.sessionId }
}

let assistantTurn = Promise.resolve()
const withAssistant = (work) => {
  const run = assistantTurn.then(work, work)
  assistantTurn = run.catch(() => {})
  return run
}
const lockAssistant = (why) => writeJson(assistantLockPath, { at: new Date().toISOString(), pid: process.pid, why })
const unlockAssistant = () => fs.rmSync(assistantLockPath, { force: true })
const assistantLockedElsewhere = () => {
  const lock = readJson(assistantLockPath, null)
  return Boolean(lock) && lock.pid !== process.pid && Date.now() - Date.parse(lock.at) < 2 * 60 * 1000
}
const listAgentsSurely = async () => {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const list = await listAgents()
    if (list) return list
    await wait(3000)
  }
  return null
}
const assistantDirectoryOf = (assistant) => (assistant && assistant.directory) || notesDirectory
const startAssistant = async (reason) => {
  lockAssistant(`starting one: ${reason}`)
  try {
    const list = await listAgentsSurely()
    if (!list) throw new Error('claude agents gave no listing, so it is unknown which assistants run; not starting one')
    const recorded = readMine().assistant
    for (const other of list.filter((agent) => agent.kind === 'background' && (agent.name === 'assistant' || (Boolean(recorded) && agent.sessionId === recorded.sessionId)))) {
      await runClaude(['stop', other.id], workDirectory)
      console.log(`assistant: stopped ${other.sessionId} (before starting a new one: ${reason})`)
    }
    const started = await startSession({ cwd: workDirectory, model: 'fable', name: 'assistant', prompt: '/assistant', flags: assistantCompaction })
    updateMine((mine) => {
      const former = mine.assistant && mine.assistant.sessionId ? [...(mine.assistant.former || []), mine.assistant.sessionId].slice(-20) : []
      mine.assistant = { sessionId: started.sessionId, directory: workDirectory, date: today(), hourly: new Date().toISOString(), started: new Date().toISOString(), former }
    })
    console.log(`assistant: started ${started.sessionId} (${reason})`)
    return started.sessionId
  } finally {
    unlockAssistant()
  }
}
const adoptTaskCopy = async ({ task, sessionId, shortId }) => {
  const list = (await listAgentsSurely()) || []
  const copy = list.find((agent) => agent.id === shortId)
  const copySessionId = copy ? copy.sessionId : shortId
  const fresh = readJson(taskPathOf(task), task)
  fresh.agent = { ...fresh.agent, session: copy && copy.name ? copy.name : fresh.agent.session, sessionId: copySessionId, former: [...(fresh.agent.former || []), sessionId].slice(-20) }
  writeJson(taskPathOf(task), fresh)
  for (const original of list.filter((agent) => agent.sessionId === sessionId)) await runClaude(['stop', original.id], home)
  console.log(`deliver: resuming ${sessionId} started a copy, ${task.repo}/${task.branch} now records ${copySessionId} as its agent`)
}
const adoptAssistantCopy = async ({ sessionId, shortId }) => {
  const list = (await listAgentsSurely()) || []
  const copy = list.find((agent) => agent.id === shortId)
  const copySessionId = copy ? copy.sessionId : shortId
  updateMine((mine) => {
    mine.assistant = { ...mine.assistant, sessionId: copySessionId, former: [...(mine.assistant.former || []), sessionId].slice(-20) }
  })
  for (const original of list.filter((agent) => agent.sessionId === sessionId)) await runClaude(['stop', original.id], workDirectory)
  console.log(`assistant: resuming ${sessionId} started a copy, now registered as ${copySessionId}`)
}
const tellAssistant = (text, id) => withAssistant(async () => {
  if (!readConfig().assistant) return 'assistant off'
  const assistant = readMine().assistant
  const list = await listAgentsSurely()
  const listed = Boolean(list) && Boolean(assistant && assistant.sessionId) && list.some((agent) => agent.sessionId === assistant.sessionId)
  const justStarted = Boolean(assistant && assistant.started) && Date.now() - Date.parse(assistant.started) < 2 * 60 * 1000
  if (!listed && assistant && assistant.sessionId && (!list || justStarted || assistantLockedElsewhere())) {
    queueMessage({ sessionId: assistant.sessionId, text, cwd: assistantDirectoryOf(assistant), id })
    return 'queued'
  }
  if (!list) {
    console.log('assistant: none started (claude agents gave no listing and no assistant is recorded)')
    return 'not delivered: the list of running agents could not be read'
  }
  if (!listed) {
    const sessionId = await startAssistant(assistant && assistant.sessionId ? `its session ${assistant.sessionId} is not in claude agents` : 'none recorded')
    queueMessage({ sessionId, text, cwd: workDirectory, id })
    return 'queued for a new assistant'
  }
  return deliver({ sessionId: assistant.sessionId, text, cwd: assistantDirectoryOf(assistant), id })
})
const dryRunPresencePath = path.join(workDirectory, 'dry-run-presence.json')
const awayReason = () => {
  if (dryRun && fs.existsSync(dryRunPresencePath)) return readJson(dryRunPresencePath, {}).away || null
  try {
    const power = childProcess.execFileSync('/usr/sbin/ioreg', ['-r', '-c', 'IOPMrootDomain', '-d', '1'], { encoding: 'utf8' })
    if (/"AppleClamshellState" = Yes/.test(power)) return 'the lid is closed'
    const capabilities = /"System Capabilities" = (\d+)/.exec(power)
    if (capabilities && !(Number(capabilities[1]) & 2)) return 'the display is off'
    const input = childProcess.execFileSync('/usr/sbin/ioreg', ['-r', '-c', 'IOHIDSystem', '-d', '1'], { encoding: 'utf8' })
    const idle = /"HIDIdleTime" = (\d+)/.exec(input)
    if (idle && Number(idle[1]) / 1000000 >= awayMilliseconds) return 'no keyboard or trackpad input for an hour'
    return null
  } catch (error) {
    console.log(`presence: could not be read, taken as present (${error.message})`)
    return null
  }
}
const awaySkipped = new Set()
const skippedWhileAway = (what) => {
  const reason = awayReason()
  if (!reason) {
    awaySkipped.delete(what)
    return false
  }
  if (!awaySkipped.has(what)) console.log(`away (${reason}): ${what} skipped until he is back`)
  awaySkipped.add(what)
  return true
}

const tendAssistant = () => withAssistant(async () => {
  if (!readConfig().assistant) return
  const assistant = readMine().assistant
  if (!assistant || !assistant.sessionId) return
  if (skippedWhileAway('the assistant\'s daily start and hourly wake')) return
  if (assistant.date !== today()) {
    await startAssistant(`a new day: the last one started ${assistant.date}`)
    return
  }
  const hour = new Date().getHours()
  if (hour < firstHour || hour > lastHour || Date.now() - Date.parse(assistant.hourly || 0) < hourMilliseconds) return
  const list = await listAgentsSurely()
  if (!list || assistantLockedElsewhere()) return
  if (!list.some((agent) => agent.sessionId === assistant.sessionId)) {
    await startAssistant(`its session ${assistant.sessionId} is not in claude agents`)
    return
  }
  updateMine((mine) => {
    mine.assistant.hourly = new Date().toISOString()
  })
  await deliver({ sessionId: assistant.sessionId, text: '[hourly]', cwd: assistantDirectoryOf(assistant) })
})

const autostartRefused = new Set()
const autostart = async () => {
  const config = readConfig()
  if (!config.autostart) return
  if (skippedWhileAway('autostart of agents')) return
  const { state, github } = buildState()
  const running = Object.values(readMine().autostarted).filter((entry) => agentsList.some((agent) => agent.sessionId === entry.sessionId && agent.state !== 'done')).length
  let room = (config.maxAutoAgents || 3) - running
  const marks = readMine()
  for (const pull of github.mine) {
    if (room <= 0) return
    const id = `${pull.repository}#${pull.number}`
    const card = state.cards[id]
    const threadCount = pull.threads.person + pull.threads.bot
    const checksFailed = pull.checks === 'fail'
    const conflict = Boolean(pull.conflict)
    const key = `${id}@${pull.headSha}:${threadCount}`
    const entry = readMine().autostarted[key]
    if (entry && entry.checksFailed && pull.checks === 'pass') {
      updateMine((mine) => {
        mine.autostarted[key].checksFailed = false
      })
      continue
    }
    if (!card || !(threadCount || checksFailed || conflict)) continue
    if (marks.ticks[id] || marks.completed[id]) continue
    const kind = checksFailed || conflict ? 'fix' : 'address'
    if (entry && !(conflict && !entry.conflict) && !(checksFailed && !entry.checksFailed) && !(entry.kind === 'fix' && kind === 'address' && threadCount)) continue
    if (!withoutAgent(card)) {
      if (entry && card.agent.kind === 'fix') {
        updateMine((mine) => {
          mine.autostarted[key] = { ...entry, conflict: conflict || Boolean(entry.conflict), checksFailed: checksFailed || Boolean(entry.checksFailed) }
        })
      }
      continue
    }
    const result = await startAgent(id, kind, '')
    if (result.status !== 200 && !autostartRefused.has(key)) {
      autostartRefused.add(key)
      console.log(`autostart: no agent started on ${id}: ${result.error}`)
    }
    if (result.status !== 200) continue
    updateMine((mine) => {
      mine.autostarted[key] = { sessionId: result.sessionId, at: new Date().toISOString(), kind: kind, conflict: conflict || Boolean(entry && entry.conflict), checksFailed: checksFailed || Boolean(entry && entry.checksFailed) }
    })
    room -= 1
  }
}

let refreshing = null
let lastRefreshStarted = 0
let lastPolled = 0
let pausedUntil = 0
let pauseMinutes = 0
const pullStateOf = (url) => {
  const [, repository, number] = /github\.com\/[^/]+\/([^/]+)\/pull\/(\d+)/.exec(url)
  return JSON.parse(run('gh', ['api', `repos/${owner}/${repository}/pulls/${number}`, '--jq', '{ state: (if .merged then "MERGED" else (.state | ascii_upcase) end), mergedBy: (if .merged_by then { login: .merged_by.login } else null end) }'], home))
}
const settleProjects = async () => {
  const github = readJson(githubPath, { mine: [] })
  const openUrls = new Set(github.mine.map((pull) => pull.url))
  const settled = (project, url) => (project.finished || []).includes(url) || (project.closed || []).includes(url)
  const gone = readProjects().projects.flatMap((project) => project.pulls.filter((url) => !openUrls.has(url) && !settled(project, url)))
  const states = {}
  for (const url of new Set(gone)) {
    try {
      states[url] = pullStateOf(url).state
    } catch (error) {
      console.log(`could not read the state of ${url}`)
    }
  }
  updateProjects((data) => {
    for (const project of data.projects) {
      project.finished = project.finished || []
      project.closed = project.closed || []
      for (const pull of github.mine) {
        if (!project.pulls.includes(pull.url) && pull.tickets.some((ticket) => project.tickets.includes(ticket))) project.pulls.push(pull.url)
      }
      for (const url of project.pulls) {
        if (settled(project, url)) continue
        if (states[url] === 'MERGED') project.finished.push(url)
        if (states[url] === 'CLOSED') project.closed.push(url)
      }
    }
  })
}

const syncChange = (before, after) => {
  const byId = (github) => new Map([...(github.mine || []), ...(github.teammates || [])].map((pull) => [`${pull.repository}#${pull.number}`, pull]))
  const old = byId(before)
  const now = byId(after)
  const parts = []
  const requests = (after.teammates || []).filter((pull) => !old.has(`${pull.repository}#${pull.number}`)).length
  if (requests) parts.push(plural(requests, 'new review request'))
  for (const [id, pull] of now) {
    const previous = old.get(id)
    const number = `#${pull.number}`
    if (!previous) {
      if (pull.author === me) parts.push(`${number} opened`)
      continue
    }
    if (previous.checks !== pull.checks && ['pass', 'fail'].includes(pull.checks)) parts.push(`${number} checks ${pull.checks === 'pass' ? 'passed' : 'failing'}`)
    if (previous.reviewDecision !== pull.reviewDecision && pull.reviewDecision === 'APPROVED') parts.push(`${number} approved`)
    const threads = (entry) => (entry.threads ? entry.threads.person + entry.threads.bot : 0)
    if (threads(pull) > threads(previous)) parts.push(`${number} new comments`)
    if (previous.lastPush !== pull.lastPush && pull.author !== me) parts.push(`${number} pushed`)
  }
  for (const [id, pull] of old) if (!now.has(id)) parts.push(`#${pull.number} left`)
  return parts.length ? parts.join(', ') : 'no change'
}

const noteDeparted = async (before, after) => {
  const present = new Set([...(after.mine || []), ...(after.teammates || [])].map((pull) => pull.url))
  const gone = [...(before.mine || []), ...(before.teammates || [])].filter((pull) => !present.has(pull.url))
  const departed = readJson(departedPath, { date: today(), pulls: {} })
  if (departed.date !== today()) {
    departed.date = today()
    departed.pulls = {}
  }
  if (!gone.length && departed.date === today()) return
  for (const pull of gone) {
    let view = { state: 'UNKNOWN', mergedBy: null }
    try {
      view = pullStateOf(pull.url)
    } catch (error) {
      console.log(`could not read the state of ${pull.url}`)
    }
    departed.pulls[`${pull.repository}#${pull.number}`] = { title: pull.title, state: view.state, by: view.mergedBy ? view.mergedBy.login : null, at: new Date().toISOString(), pull }
  }
  writeJson(departedPath, departed)
}

const refresh = () => {
  if (refreshing) return refreshing
  const started = new Date()
  lastRefreshStarted = started.getTime()
  const before = readJson(githubPath, { mine: [], teammates: [] })
  refreshing = new Promise((resolve) => {
    const child = childProcess.spawn(process.execPath, [workStateScript], { env: childEnvironment, stdio: ['ignore', 'pipe', 'pipe'], timeout: syncTimeoutMilliseconds })
    let output = ''
    child.stdout.on('data', (chunk) => (output += chunk))
    child.stderr.on('data', (chunk) => (output += chunk))
    child.on('error', (error) => resolve({ code: -1, output: error.message }))
    child.on('close', (code, signal) => resolve({ code: signal ? -1 : code, output: signal ? `${output}\ntimed out after ${syncTimeoutMilliseconds / 60000} minutes, stopped` : output }))
  })
    .then(async (result) => {
      console.log(`refresh ${new Date().toISOString()}: ${result.output.trim().split('\n').slice(-3).join(' | ')}`)
      const lines = result.output.trim().split('\n').filter((line) => line.trim() && !/\bat \S|node:internal|^\s*'|^Node\.js|^\s*[}{^\]]\s*,?$/.test(line))
      const reason = (lines.find((line) => /timed out after|^gh:|gh auth|HTTP \d|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|ECONNRESET|rate limit|could not/i.test(line)) || lines.find((line) => /error/i.test(line) && !/Command failed/.test(line)) || lines.find((line) => /error|failed/i.test(line)) || lines.pop() || 'no output').trim().replace(/^Error:\s*/, '').slice(0, 200)
      const rateLimited = result.code !== 0 && /rate limit/i.test(result.output)
      if (rateLimited) {
        pauseMinutes = pauseMinutes ? Math.min(pauseMinutes * 2, longestPauseMinutes) : firstPauseMinutes
        const retryAfter = (/retry after (\S+Z)/.exec(result.output) || [])[1]
        pausedUntil = Math.max(Date.now() + pauseMinutes * 60 * 1000, retryAfter ? Date.parse(retryAfter) : 0)
      } else if (result.code === 0) {
        pauseMinutes = 0
        pausedUntil = 0
      }
      const pauseText = `paused until ${new Date(pausedUntil).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase()} (GitHub rate limit)`
      const usage = /github: (\d+) calls?, cost (\d+)/.exec(result.output)
      const entry = { at: started.toISOString(), seconds: Math.round((Date.now() - started) / 1000), ok: result.code === 0, error: result.code === 0 ? null : rateLimited ? pauseText : reason, change: result.code === 0 ? syncChange(before, readJson(githubPath, before)) : null, ...(rateLimited ? { paused: new Date(pausedUntil).toISOString(), pauseMinutes } : {}), ...(usage ? { calls: Number(usage[1]), cost: Number(usage[2]) } : {}) }
      writeLines(syncsPath, [...readLines(syncsPath), entry].slice(-50))
      if (entry.ok) await noteDeparted(before, readJson(githubPath, before))
      await listAgents()
      if (entry.ok) await settleProjects()
      await drainOutbox()
      await tendAssistant()
      await autostart()
      return result
    })
    .catch((error) => {
      console.log(`refresh failed: ${error.stack}`)
      return { code: -1, output: error.message }
    })
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

const agentWorking = () => agentsList.some((agent) => agent.kind === 'background' && agent.status === 'busy')
const syncTick = () => {
  if (Date.now() < pausedUntil) return
  if (skippedWhileAway('the timed GitHub sync')) return
  const watchedNow = Date.now() - lastPolled < watchedMilliseconds || agentWorking()
  if (!watchedNow && Date.now() - lastRefreshStarted < idleRefreshMilliseconds - 30 * 1000) return
  refresh()
}

const run = (command, args, cwd) => {
  if (dryRun) {
    console.log(`dry run in ${cwd}: ${command} ${JSON.stringify(args)}`)
    return ''
  }
  return childProcess.execFileSync(command, args, { cwd, env: childEnvironment, encoding: 'utf8' })
}
const ghosttyTabScript = `on run arguments
  set {workingDirectory, shellCommand, tabTitle} to arguments
  if application "Ghostty" is not running then return "not running"
  tell application "Ghostty"
    set surface to new surface configuration
    set initial working directory of surface to workingDirectory
    set command of surface to shellCommand
    set wait after command of surface to true
    if (count of windows) > 0 then
      set openedTab to new tab in front window with configuration surface
    else
      set openedTab to selected tab of (new window with configuration surface)
    end if
    set name override of openedTab to tabTitle
    activate
  end tell
  return "opened"
end run`
const openTerminal = (directory, command, title) => {
  const quoted = `'${command.replace(/'/g, `'\\''`)}'`
  try {
    if (run('osascript', ['-e', ghosttyTabScript, directory, `/bin/zsh -lic ${quoted}`, title], directory).trim() === 'opened') return
  } catch (error) {
    console.log(`ghostty tab not opened, opening a window: ${error.message.split('\n')[0]}`)
  }
  run('open', ['-na', 'Ghostty.app', '--args', `--working-directory=${directory}`, '--wait-after-command=true', '-e', '/bin/zsh', '-lic', command], directory)
}

const safariLock = dryRun ? path.join(home, 'safari-tab-group.lock') : '/tmp/safari-tab-group.lock'
const safariLockStaleAfter = 2 * 60 * 1000
const openTabGroup = async (name, urls) => {
  let tookOver = null
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      fs.mkdirSync(safariLock)
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
      let age = 0
      try {
        age = Date.now() - fs.statSync(safariLock).mtimeMs
      } catch {
        continue
      }
      if (age > safariLockStaleAfter) {
        fs.rmSync(safariLock, { recursive: true, force: true })
        tookOver = `took over ${safariLock}, left ${Math.round(age / 60000)} minutes ago`
        console.log(tookOver)
        appendLine(logPath, { at: new Date().toISOString(), from: 'work page', text: `review of "${name}": ${tookOver}` })
        continue
      }
      await wait(500)
      continue
    }
    try {
      if (dryRun) {
        console.log(`dry run: safari tab group "${name}": ${urls.join(' ')}`)
        return { ok: true, how: [tookOver, 'dry run, not opened'].filter(Boolean).join('; ') }
      }
      const how = run('osascript', [safariScript, name, ...urls], home).trim()
      if (how.startsWith('not opened')) return { ok: false, error: `Safari did not open the tab group: ${how}` }
      return { ok: true, how: [tookOver, how].filter(Boolean).join('; ') }
    } catch (error) {
      return { ok: false, error: `Safari did not open the tab group: ${error.message.split('\n')[0]}` }
    } finally {
      fs.rmSync(safariLock, { recursive: true, force: true })
    }
  }
  return { ok: false, error: `another session holds ${safariLock}` }
}

const startCardSession = async (id, card, source) => {
  const pull = source.pull
  const group = pull && pull.author !== me ? nameOf(pull.author) : card.project || (pull ? `pr ${pull.number}` : source.repository)
  const taken = new Set(agentsList.map((agent) => (agent.name || '').toLowerCase()))
  const session = sessionNameOf({ group, title: card.title, fallback: pull ? `#${pull.number}` : id, taken })
  const checkout = path.join(home, 'Projects', source.repository)
  const worktrees = path.join(home, 'Projects', `.${source.repository}-worktrees`)
  const headBranch = pull ? pull.head : source.task ? source.task.branch : null
  const cwd = headBranch ? worktreeOf(checkout, headBranch) : checkout
  const repository = pull ? pull.repository : source.task ? source.task.repo : null
  const recorded = source.byHand ? `The work page already records this session on its by-hand task ${id}.` : `The work page records this session on that card. Write what you do there with node ~/.claude/scripts/task-set.cjs --task ${repository}/${headBranch}.`
  const prompt = [`Camen opened this session from his work page, on the card "${card.title}" (${id}).`, card.url, card.explanation, recorded, 'Read that and then wait: he says in this session what he wants. For a branch of your own run `wk <branch>` in Bash and `cd` there, never EnterWorktree.'].filter(Boolean).join('\n\n')
  const started = await startSession({ cwd, model: 'opus', name: session, prompt, addDirectories: [worktrees], flags: [] })
  if (source.byHand) {
    updateProjects((projects) => {
      projects.tasks[id].agent = { session, sessionId: started.sessionId, since: new Date().toISOString(), kind: 'talk' }
    })
  } else {
    const extra = source.task ? [] : ['--kind', pull.author === me ? 'mine' : 'teammate', '--pull', pull.url, '--title', pull.title, '--base', pull.base]
    childProcess.execFileSync(process.execPath, [taskSetScript, '--task', `${repository}/${headBranch}`, '--session', session, '--session-id', started.sessionId, ...extra], { encoding: 'utf8' })
  }
  console.log(`opened a session on ${id}: ${session} (${started.sessionId})`)
  return { ...started, session, cwd }
}

const deliverToCard = async (id, text) => {
  const { sources } = buildState()
  const source = sources[id]
  const task = source && source.task
  const messageId = crypto.randomUUID()
  if (id === assistantTaskId) return deliveryReply(await tellAssistant(text, messageId), messageId)
  await listAgents()
  const sessionId = task && sessionIdOf(task.agent)
  if (!sessionId) return { status: 409, error: 'no agent session on this card' }
  return deliveryReply(await deliver({ sessionId, text, cwd: task.worktree || path.join(home, 'Projects', task.repo), id: messageId }), messageId)
}

const reviveCard = (id, restart) => {
  const { sources, state } = buildState()
  const card = state.cards[id]
  if (!card) return { status: 404, error: `no card ${id}` }
  const servers = card.materials.filter((material) => material.kind === 'difit')
  if (!servers.length && !restart) return { status: 409, error: 'no difit on this card to reopen' }
  if (!card.agent) return { status: 409, error: 'no agent session on this card' }
  const task = sources[id] && sources[id].task
  const taskDirectory = task ? path.dirname(taskPathOf(task)) : '<task directory>'
  const worktree = (task && task.worktree) || '<the review worktree>'
  const apps = card.materials.filter((material) => {
    if (material.kind === 'difit' || !URL.canParse(material.url || '')) return false
    const address = new URL(material.url)
    return ['localhost', '127.0.0.1'].includes(address.hostname) && Boolean(address.port) && Number(address.port) !== port
  })
  const appStep = `The app for this branch: run august-app status --worktree='${worktree}', and start only what does not answer as the review skill's Prepare step 1 says (august-app start, a background Bash of this session, never a subagent's; the internal-tools vite too when this review uses it), on the same ports when free: ${apps.length ? apps.map((material) => `${material.label} at ${material.url}`).join(', ') : 'no app url recorded, so start one only when this review ran one'}.`
  const difitStep = `Start every difit server of this review that does not answer, as the difit skill's Keeping threads alive says (threads restored, no --clean), each on the port its difit material names when nothing listens there (--port <port>): ${servers.map((material) => `${material.label} on ${difitPortOf(material) ? `port ${difitPortOf(material)}` : 'no port recorded'}`).join(', ')}.`
  const movedStep = restart
    ? 'A server that had to take another port: record its url again with --material under the same label, which replaces the old entry (never a second entry); a difit wrapper tab he has follows the card to the new port.'
    : 'A server that had to take another port: record its wrapper url again with --material under the same label, which replaces the old entry (never a second difit entry); the wrapper tab he has follows the card to the new port.'
  const watchStep = `Start the difit comment watch again, a background Bash (run_in_background), never a Monitor: node ~/.claude/scripts/difit-comments-watch.cjs '${taskDirectory}' --once, and handle what it prints as the difit skill's Reading his comments says (answer each comment in its thread, start the watch again after each, and on "idle:" do what [paused] asks).`
  const steps = restart
    ? [appStep, ...(servers.length ? [difitStep] : []), movedStep, ...(servers.length ? [watchStep] : []), `task-set.cjs --doing "${servers.length ? 'app and difit back up' : 'app back up'}", the state left as it is.`]
    : [difitStep, movedStep, watchStep, 'task-set.cjs --doing "difit reopened, watching comments", the state left as it is. Do not start the app.']
  const opening = restart
    ? 'He pressed restart on the context page: bring back up everything he reviews with. Leave alone anything already running and answering, never restarted for its own sake, so the press is safe to repeat. He has not pressed review: open no tab, reload none, and take no focus. In this turn:'
    : 'He pressed reopen on the card: its difit links may be dead, since the comment watch stops after an hour with no comment. He has not pressed review: open no tab, reload none, and take no focus. In this turn:'
  return deliverToCard(id, [restart ? '[restart]' : '[reopen]', opening, ...steps.map((step, index) => `${index + 1}. ${step}`)].join('\n'))
}

const handlers = {
  '/api/tick': async ({ id, checked }) => {
    const { sectionOf, state } = buildState()
    const card = state.cards[id] || {}
    updateMine((mine) => {
      mine.ticks[id] = { checked: Boolean(checked), section: sectionOf[id] || null, at: new Date().toISOString(), checks: card.checks || null, waits: card.waits || null, agentState: card.agent ? card.agent.state : null }
      if (checked) mine.commentsDone[id] = { at: mine.ticks[id].at }
      else delete mine.commentsDone[id]
      delete mine.unticked[id]
      delete mine.checkFailed[id]
    })
    if (!checked || !card.id) return { status: 200 }
    const urls = [card.url, ...(card.materials || []).map((material) => material.url)].filter(Boolean)
    const messageId = crypto.randomUUID()
    return deliveryReply(await tellAssistant(`[checked] ${id} ${card.title} ${[...new Set(urls)].join(' ')}`.trim(), messageId), messageId)
  },
  '/api/check-result': async ({ id, key: given, complete, reason }) => {
    const key = id || given
    const { state } = buildState()
    if (!state.cards[key]) return { status: 404, error: `no card ${key}` }
    if (complete) return handlers['/api/complete']({ id: key, complete: true })
    if (!(reason || '').trim()) return { status: 400, error: 'reason missing: say what is not done' }
    updateMine((mine) => {
      delete mine.ticks[key]
      delete mine.commentsDone[key]
      delete mine.completed[key]
      mine.checkFailed[key] ={ reason: reason.trim(), at: new Date().toISOString() }
    })
    return { status: 200 }
  },
  '/api/queue': async ({ id }) => {
    const { state, sources } = buildState()
    const card = state.cards[id]
    const source = sources[id]
    if (!card) return { status: 404, error: `no card ${id}` }
    if (card.waitsOnTeammate) return { status: 409, error: "nothing for you to review: it waits on a teammate's review" }
    const prepared = card.materials.length > 0 || card.state === 'in-progress'
    const working = Boolean(card.agent) && card.agent.state === 'working'
    const queue = () => updateMine((mine) => {
      mine.flow[id] = { state: 'queued', at: new Date().toISOString() }
      delete mine.blocks[id]
      delete mine.checkFailed[id]
    })
    if (card.staleReview && card.queueing) return { status: 409, error: 'queueing in progress: its agent was already asked to prepare the new commits' }
    if (card.staleReview && !working && card.state !== 'in-progress') {
      const stale = card.staleReview
      const staleNote = `Camen queued a re-prepare: the pull request's head moved after its review was prepared. Prepare only ${stale.preparedHead ? `the new commits, ${staleRange(stale)}` : staleRange(stale)}: the code review and the proof on those alone, the earlier materials kept. After a force-push, map the old commits to the new with git range-diff so a rebased commit is not reviewed twice, and say in --back how many commits are new. When done, record task-set.cjs --prepared-head ${stale.head.slice(0, 10)} with the usual --ready review --state ready.`
      const started = await startAgent(id, 'review', staleNote).catch((error) => ({ status: 500, error: error.message }))
      if (started.status !== 200) return started
      updateMine((mine) => {
        mine.flow[id] = { state: 'queued', at: new Date().toISOString(), staleHead: stale.head }
        delete mine.blocks[id]
        delete mine.checkFailed[id]
      })
      return { ...started, moved: 'preparing', kind: 'review' }
    }
    if (prepared || working) {
      queue()
      return { status: 200, moved: 'queued' }
    }
    const pull = source.pull
    const kind = !pull && !source.task ? 'start' : !pull ? (source.task.ready ? 'review' : 'start') : pull.author !== me ? 'review' : pull.threads.person + pull.threads.bot > 0 ? 'address' : pull.checks === 'fail' || pull.conflict ? 'fix' : 'review'
    const note = 'Camen queued this to review. Do what it needs first, then record what he should open with task-set.cjs --material "kind|label|url" (one per page) so the card lands in his Queued list.'
    const started = await startAgent(id, kind, note).catch((error) => ({ status: 500, error: error.message }))
    if (started.status !== 200) return started
    queue()
    return { ...started, moved: 'preparing', kind }
  },
  '/api/start': async ({ id }) => {
    const { state } = buildState()
    const card = state.cards[id]
    if (!card) return { status: 404, error: `no card ${id}` }
    if (card.status === 'Done') return { status: 409, error: 'it is done: untick it before starting it again' }
    updateMine((mine) => {
      delete mine.waits[id]
    })
    const working = Boolean(card.agent) && card.agent.state === 'working'
    if (card.materials.length && !working) return handlers['/api/review']({ id, started: true })
    updateMine((mine) => {
      mine.flow[id] = { state: 'in-progress', at: new Date().toISOString() }
      delete mine.blocks[id]
      delete mine.checkFailed[id]
    })
    return { status: 200, moved: 'in-progress' }
  },
  '/api/stop': async ({ id }) => {
    const { state } = buildState()
    const card = state.cards[id]
    if (!card) return { status: 404, error: `no card ${id}` }
    if (card.state !== 'in-progress') return { status: 409, error: 'you are not on it: there is nothing to stop' }
    return handlers['/api/requeue']({ id, stopped: true })
  },
  '/api/review': async ({ id, started }) => {
    const { sources, state } = buildState()
    const card = state.cards[id]
    if (!card) return { status: 404, error: `no card ${id}` }
    if (!started && card.queueing) return { status: 409, error: 'queueing in progress: an agent is preparing it, and it lands in Queued when ready' }
    if (card.agent && card.agent.state === 'working') return { status: 409, error: `the agent is still working${card.agent.doing ? `: ${card.agent.doing}` : ''}. Review it once it is ready` }
    if (!card.materials.length && card.state !== 'queued') return { status: 409, error: 'nothing to review yet: no review materials on this card. Press queue to have them prepared' }
    if (!started && state.sections.some((section) => section.name === 'Review' && section.groups.some((group) => group.name === 'Backlog' && group.cards.includes(id)))) return { status: 409, error: 'queue it first: it is in Backlog' }
    if (!card.materials.length) {
      const asked = await deliverToCard(id, '[open review]')
      if (asked.status && asked.status !== 200) return asked
      updateMine((mine) => {
        mine.flow[id] = { state: 'in-progress', at: new Date().toISOString() }
        delete mine.blocks[id]
      })
      return { ...asked, askedAgent: true }
    }
    const urls = card.materials.map((material) => material.url)
    const opened = await openTabGroup(card.tabGroup, urls)
    if (!opened.ok) return { status: 500, error: opened.error }
    updateMine((mine) => {
      mine.flow[id] = { state: 'in-progress', at: new Date().toISOString() }
      delete mine.blocks[id]
    })
    const reachable = Boolean(card.agent) && ['working', 'blocked', 'ready', 'reviewing', 'done', 'stopped'].includes(card.agent.state)
    if (!reachable) return { status: 200, tabGroup: card.tabGroup, urls, opened: opened.how }
    try {
      const task = sources[id] && sources[id].task
      const taskDirectory = task ? path.dirname(taskPathOf(task)) : '<task directory>'
      const told = await deliverToCard(id, [
        '[reviewing]',
        ...(card.staleReview ? [`head moved since prepare: run Prepare on ${staleRange(card.staleReview)} first: start its code review and proof agents on those commits before anything else in this turn, and record task-set.cjs --prepared-head ${card.staleReview.head.slice(0, 10)} when they finish.`] : []),
        `Opened in Safari tab group "${card.tabGroup}": ${urls.join(' ')}`,
        'He is reviewing now. In this turn:',
        '1. task-set.cjs --state reviewing --doing "reviewing in difit".',
        "2. Start what is not up, difit first since his difit tab is already open and waiting on it: every difit server this review runs (the difit skill's Start), each on the port its difit material already names when nothing listens there (--port <port>), otherwise on a free one, then the app for this branch.",
        '3. Update summary.html\'s steps: "Run the app" done with its urls, "Your review" in progress.',
        `4. A difit server that came up on another port: record its wrapper url again with --material under the same label, which replaces the old entry (never a second difit entry), and open no tab for it: the wrapper tab he has finds the new port from the card by itself. Record any other new url with --material, and open only those new tabs into the group "${card.tabGroup}", never the whole set again.`,
        `5. Wait for his difit comments with a background Bash (run_in_background), never a Monitor: node ~/.claude/scripts/difit-comments-watch.cjs '${taskDirectory}' --once. It costs nothing while it waits and exits only when something arrives. Lines "difit <port> <file>:<line> new thread|reply|edited: <text>" are his comments: handle them as in 6, then start the watch again. A line starting "idle:" means he left the review: do what [paused] asks (save every difit server's threads, stop those servers and the app, keep the materials, task-set.cjs --state ready --doing "paused, review again to resume") and do not start the watch again; his next review press does. "difit comment watch ended: …" means no difit server answers: unless you stopped them, start them again, then the watch. Stop it (TaskStop) when the review closes.`,
        '6. On each comment it reports, reply in that difit thread at once with one line on what you will do ("Making the change in a new commit", "Pushing <sha> and posting the hash on <reviewer>\'s thread", "Answering below"), act on it by ~/.claude/skills/review/push-and-post.md\'s markers, then reply again with the result (the commit hash, what was posted, or the answer). No comment of his is left without a reply. There is no send comments button any more.'
      ].join('\n'))
      return { status: 200, tabGroup: card.tabGroup, urls, opened: opened.how, delivery: told.delivery || null, ...(told.error ? { agentError: told.error } : {}) }
    } catch (error) {
      console.log(`review of ${id}: ${error.message}`)
      return { status: 200, tabGroup: card.tabGroup, urls, opened: opened.how, agentError: error.message }
    }
  },
  '/api/requeue': async ({ id, stopped }) => {
    const { state } = buildState()
    const card = state.cards[id]
    if (!card) return { status: 404, error: `no card ${id}` }
    if (!['in-progress', 'blocked'].includes(card.state)) return { status: 409, error: `it is ${card.state}, not in progress or blocked` }
    updateMine((mine) => {
      if (stopped) delete mine.flow[id]
      else mine.flow[id] = { state: 'queued', at: new Date().toISOString() }
      delete mine.blocks[id]
      delete mine.checkFailed[id]
    })
    const moved = stopped ? 'stopped' : 'queued'
    const live = Boolean(card.agent) && ['working', 'blocked', 'ready', 'reviewing'].includes(card.agent.state)
    if (!live) return { status: 200, moved }
    try {
      const told = await deliverToCard(id, [
        '[paused]',
        'He moved this card back to Queued: he is not reviewing it now. In this turn:',
        '1. Stop the difit comment watch (TaskStop on its background Bash).',
        "2. Save every difit server's threads as the difit skill's Keeping threads alive says, then stop those servers and the app (august-app stop --worktree=<worktree>), so the next review press restores them.",
        '3. task-set.cjs --state ready --doing "paused, review again to resume". Leave the materials as they are, the difit ones with their ports too: his review press opens them at once, and the difit tab waits for the server and follows it to whatever port it comes back on.',
        'His next review press arrives as [reviewing] and starts everything again.'
      ].join('\n'))
      return { status: 200, moved, delivery: told.delivery || null, ...(told.error ? { agentError: told.error } : {}) }
    } catch (error) {
      console.log(`requeue of ${id}: ${error.message}`)
      return { status: 200, moved, agentError: error.message }
    }
  },
  '/api/block': async ({ id, reason }) => {
    const { state } = buildState()
    const card = state.cards[id]
    if (!card) return { status: 404, error: `no card ${id}` }
    const why = (reason || '').trim().split('\n')[0]
    if (!why) return { status: 400, error: 'reason missing: say in a line what it is blocked on' }
    const at = new Date().toISOString()
    updateMine((mine) => {
      mine.blocks[id] = { reason: why, at, ...(mine.flow[id] ? { started: true } : {}) }
      delete mine.waits[id]
      delete mine.flow[id]
      mine.comments[id] = [...(mine.comments[id] || []), { at, text: `Blocked: ${why}` }]
    })
    const messageId = crypto.randomUUID()
    return deliveryReply(await tellAssistant(`[blocked] ${id} ${why}`, messageId), messageId)
  },
  '/api/unblock': async ({ id, key: given, why }) => {
    const key = id || given
    if (!readMine().blocks[key]) return { status: 404, error: `${key} is not blocked` }
    if (!(why || '').trim()) return { status: 400, error: 'why missing: say why the block no longer holds' }
    const at = new Date().toISOString()
    updateMine((mine) => {
      delete mine.blocks[key]
      mine.comments[key] = [...(mine.comments[key] || []), { at, text: `Unblocked: ${why.trim()}` }]
    })
    return { status: 200 }
  },
  '/api/day': async ({ action, hour, id, title }) => {
    if (!['add', 'remove', 'title'].includes(action) || !Number.isInteger(hour) || hour < 0 || hour > 23) return { status: 400, error: 'action or hour wrong' }
    updateMine((mine) => {
      if (!mine.day || mine.day.date !== today()) mine.day = { date: today(), hours: {} }
      const entry = mine.day.hours[hour] || { title: '', cards: [] }
      if (action === 'add' && id && !entry.cards.includes(id)) entry.cards.push(id)
      if (action === 'remove') entry.cards = entry.cards.filter((candidate) => candidate !== id)
      if (action === 'title') entry.title = title || ''
      mine.day.hours[hour] = entry
    })
  },
  '/api/asked': async ({ id, reviewer, reviewers, asked }) => {
    const names = reviewers || (reviewer ? [reviewer] : [])
    if (!id || !names.length) return { status: 400, error: 'id or reviewer missing' }
    updateMine((mine) => {
      const marks = mine.asked[id] || {}
      names.forEach((name) => {
        if (asked) marks[loginOf(name)] = typeof asked === 'string' ? asked : new Date().toISOString()
        else delete marks[loginOf(name)]
      })
      mine.asked[id] = marks
    })
  },
  '/api/snooze': async ({ id, undo }) => {
    updateMine((mine) => {
      if (undo) delete mine.snoozed[id]
      else mine.snoozed[id] = today()
    })
  },
  '/api/review-suggestion': async ({ id, status, note }) => {
    if (!['yes', 'no', 'yes-but', 'new'].includes(status)) return { status: 400, error: 'status is yes, no, yes-but or new' }
    const noteText = String(note || '').trim()
    if (status === 'yes-but' && !noteText) return { status: 400, error: 'note missing' }
    const stored = readJson(reviewSuggestionsPath, null)
    const suggestion = stored && Array.isArray(stored.suggestions) ? stored.suggestions.find((entry) => entry.id === id) : null
    if (!suggestion) return { status: 404, error: 'no such suggestion' }
    suggestion.status = status
    suggestion.statusAt = new Date().toISOString()
    if (status === 'yes-but') suggestion.note = noteText
    else delete suggestion.note
    writeJson(reviewSuggestionsPath, stored)
    renderReviewGuidelines()
    return { suggestion: id, now: status }
  },
  '/api/dismiss': async ({ id, undo }) => {
    updateMine((mine) => {
      if (undo) delete mine.dismissed[id]
      else mine.dismissed[id] = new Date().toISOString()
    })
  },
  '/api/order': async ({ list, ids }) => {
    if (!list || !Array.isArray(ids)) return { status: 400, error: 'list or ids missing' }
    const placement = readJson(placementPath, { date: today(), lists: {}, traces: {} })
    if (placement.lists[list]) {
      const known = placement.lists[list]
      placement.lists[list] = [...ids.filter((id) => known.includes(id)), ...known.filter((id) => !ids.includes(id))]
      if (mergeKeys.includes(list)) placement.manual = { ...(placement.manual || {}), [list]: { ids: placement.lists[list], signature: ((placement.computed || {})[list] || []).join(',') } }
      writeJson(placementPath, placement)
      return
    }
    updateMine((mine) => {
      mine.order[list] = ids
    })
  },
  '/api/complete': async ({ id, complete }) => {
    const { state } = buildState()
    const card = state.cards[id]
    if (!card) return { status: 404, error: `no card ${id}` }
    if (/^task:\d+$/.test(id)) {
      updateProjects((projects) => {
        projects.tasks[id].done = complete !== false
        if (complete === false) delete projects.tasks[id].doneAt
        else projects.tasks[id].doneAt = new Date().toISOString()
      })
      return
    }
    updateMine((mine) => {
      mine.completed = mine.completed || {}
      if (complete === false) delete mine.completed[id]
      else mine.completed[id] = { at: new Date().toISOString(), checks: card.checks || null, waits: card.waits || null, agentState: card.agent ? card.agent.state : null }
      if (complete === false) delete mine.commentsDone[id]
      else mine.commentsDone[id] = { at: mine.completed[id].at }
    })
  },
  '/api/task-agent': async ({ id, sessionId, session, kind }) => {
    if (!readProjects().tasks[id]) return { status: 404, error: 'no by-hand task with this id' }
    if (!sessionId || !session) return { status: 400, error: 'sessionId and session missing' }
    updateProjects((projects) => {
      projects.tasks[id].agent = { session, sessionId, since: new Date().toISOString(), kind: kind || 'start' }
    })
  },
  '/api/in-progress': async ({ id, on }) => {
    const source = buildState().sources[id]
    if (!readProjects().tasks[id] && !(source && source.task && !source.pull)) return { status: 404, error: 'only a task with no pull request can be put in progress this way' }
    updateMine((mine) => {
      if (on) {
        mine.flow[id] = { state: 'in-progress', at: new Date().toISOString() }
        delete mine.blocks[id]
      } else if (mine.flow[id] && mine.flow[id].state === 'in-progress') delete mine.flow[id]
    })
  },
  '/api/project-backlog': async ({ project, backlog }) => {
    if (!readProjects().projects.some((entry) => entry.name === project)) return { status: 404, error: `no project ${project}` }
    updateProjects((projects) => {
      projects.projects.find((entry) => entry.name === project).backlog = Boolean(backlog)
    })
  },
  '/api/task-backlog': async ({ id, backlog }) => {
    if (!readProjects().tasks[id]) return { status: 404, error: 'no by-hand task with this id' }
    updateProjects((projects) => {
      projects.tasks[id].backlog = Boolean(backlog)
    })
  },
  '/api/task-project': async ({ id, project }) => {
    if (!readProjects().tasks[id]) return { status: 404, error: 'no by-hand task with this id' }
    if (!readProjects().projects.some((entry) => entry.name === project)) return { status: 404, error: `no project ${project}` }
    updateProjects((projects) => {
      const task = projects.tasks[id]
      const target = projects.projects.find((entry) => entry.name === project)
      const ticket = task.ticket ? ticketIdOf(task.ticket) || task.ticket : null
      for (const source of projects.projects.filter((entry) => entry !== target && entry.tasks.includes(id))) {
        source.tasks = source.tasks.filter((taskId) => taskId !== id)
        source.total = Math.max(0, source.total - 1)
        if (ticket && source.tickets.includes(ticket)) {
          source.tickets = source.tickets.filter((entry) => entry !== ticket)
          if (!target.tickets.includes(ticket)) target.tickets.push(ticket)
        }
      }
      if (!target.tasks.includes(id)) {
        target.tasks.push(id)
        target.total += 1
      }
      task.project = project
    })
  },
  '/api/task-explanation': async ({ id, explanation }) => {
    if (!readProjects().tasks[id]) return { status: 404, error: 'no by-hand task with this id' }
    updateProjects((projects) => {
      projects.tasks[id].explanation = explanation || null
    })
  },
  '/api/task-title': async ({ id, title }) => {
    if (!readProjects().tasks[id]) return { status: 404, error: 'no by-hand task with this id' }
    if (!title) return { status: 400, error: 'title missing' }
    updateProjects((projects) => {
      projects.tasks[id].title = title
    })
  },
  '/api/task-context': async ({ id, caption, file, kind, clear }) => {
    if (!readProjects().tasks[id]) return { status: 404, error: 'no by-hand task with this id' }
    if (!clear && !file) return { status: 400, error: 'file missing' }
    const directory = path.join(tasksDirectory, 'by-hand', id.replace(':', '-'))
    if (file && !insideOf(directory, file)) return { status: 400, error: `put the file in ${directory} first; file is the path relative to it` }
    const shown = kind || (/\.(mp4|mov|webm|m4v)$/i.test(file || '') ? 'video' : 'image')
    updateProjects((projects) => {
      const kept = clear ? [] : projects.tasks[id].context || []
      projects.tasks[id].context = file ? [...kept, { caption: caption || null, file, kind: shown }] : kept
    })
    return { status: 200, directory }
  },
  '/api/title': async ({ id, title, reset }) => {
    const words = String(title || '').trim()
    if (!id || (!reset && !words)) return { status: 400, error: 'id or title missing' }
    if (/^task:\d+$/.test(id) && !reset) {
      const found = updateProjects((projects) => {
        if (!projects.tasks[id]) return false
        projects.tasks[id].title = words
        return true
      })
      return found ? { status: 200, title: words } : { status: 404, error: 'no such task' }
    }
    updateMine((mine) => {
      if (reset) delete mine.titles[id]
      else mine.titles[id] = words
    })
    return { status: 200, title: reset ? null : words }
  },
  '/api/task': async ({ project, title, explanation }) => {
    if (!title) return { status: 400, error: 'title missing' }
    const id = updateProjects((projects) => {
      const name = project || 'Misc'
      let target = projects.projects.find((candidate) => candidate.name === name)
      if (!target) {
        target = { name, done: 0, total: 0, due: null, pulls: [], tickets: [], tasks: [] }
        projects.projects.push(target)
      }
      const taskId = `task:${projects.nextTask}`
      projects.nextTask += 1
      projects.tasks[taskId] = { id: taskId, title, project: name, size: null, ticket: null, done: false, added: new Date().toISOString(), agent: null, explanation: explanation || null }
      target.tasks.push(taskId)
      target.total += 1
      return taskId
    })
    return { status: 200, id }
  },
  '/api/comment': async ({ id, at, text, remove }) => {
    if (!id) return { status: 400, error: 'id missing' }
    if (!remove && !(text || '').trim()) return { status: 400, error: 'text missing' }
    const found = updateMine((mine) => {
      const kept = mine.comments[id] || []
      if (at && !kept.some((comment) => comment.at === at)) return false
      const changed = remove ? kept.filter((comment) => comment.at !== at) : at ? kept.map((comment) => comment.at === at ? { at, text: text.trim() } : comment) : [...kept, { at: new Date().toISOString(), text: text.trim() }]
      if (changed.length) mine.comments[id] = changed
      else delete mine.comments[id]
      return true
    })
    if (!found) return { status: 404, error: 'no comment written at that time on this card' }
  },
  '/api/tracker': async ({ name, undo }) => {
    if (!['water', 'stood'].includes(name)) return { status: 400, error: 'name must be water or stood' }
    updateMine((mine) => {
      const marks = (mine.trackers[name] || []).filter(isToday)
      mine.trackers[name] = undo ? marks.slice(0, -1) : [...marks, new Date().toISOString()]
    })
  },
  '/api/log': async ({ text, from, card, images }) => {
    const pictures = [].concat(images || []).map((image) => /^data:(image|video)\/(png|jpeg|gif|webp|mp4|quicktime|webm);base64,(.+)$/.exec(String(image)))
    if (pictures.some((picture) => !picture || (picture[1] === 'image') !== ['png', 'jpeg', 'gif', 'webp'].includes(picture[2]))) return { status: 400, error: 'images must be png, jpeg, gif or webp data urls, videos mp4, mov or webm' }
    const decoded = pictures.map((picture) => ({ video: picture[1] === 'video', extension: { jpeg: 'jpg', quicktime: 'mov' }[picture[2]] || picture[2], bytes: Buffer.from(picture[3], 'base64') }))
    if (decoded.some((picture) => !picture.video && picture.bytes.length > 10 * 1024 * 1024)) return { status: 413, error: 'an image is over 10 MB' }
    if (decoded.some((picture) => picture.video && picture.bytes.length > 40 * 1024 * 1024)) return { status: 413, error: 'a video is over 40 MB' }
    if (!text && !decoded.length) return { status: 400, error: 'text missing' }
    const ids = [].concat(card || [])
    const titles = ids.length ? buildState().state.cards : {}
    const references = ids.map((id) => `re: ${(titles[id] && titles[id].title) || id} (${id})`)
    const at = new Date().toISOString()
    fs.mkdirSync(logImagesDirectory, { recursive: true })
    const names = decoded.map((picture, index) => {
      const name = `${at.replace(/[:.]/g, '-')}-${index + 1}.${picture.extension}`
      fs.writeFileSync(path.join(logImagesDirectory, name), picture.bytes)
      return name
    })
    const entry = { at, from: from || 'me', text: [text || '', ...references].join('\n').trim(), ...(ids.length ? { card: ids } : {}), ...(names.length ? { images: names } : {}) }
    appendLine(logPath, entry)
    if (entry.from !== 'me') return { status: 200 }
    const messageId = crypto.randomUUID()
    const imageLine = names.length ? `\nimages: ${names.map((name) => path.join(logImagesDirectory, name)).join(' ')}` : ''
    return deliveryReply(await tellAssistant(`[log] ${entry.text}${imageLine}`, messageId), messageId)
  },
  '/api/reset-storage': async ({ local, session, agent }) => {
    appendLine(resetStoragePath, { at: new Date().toISOString(), local: local || {}, session: session || {}, agent: agent || null })
    return { status: 200 }
  },
  '/api/outbox-ack': async ({ sessionId, id, at, text }) => {
    if (!sessionId || !(id || at || text)) return { status: 400, error: 'sessionId and one of id, at or text needed' }
    const matches = (entry) => entry.sessionId === sessionId && ((Boolean(id) && entry.id === id) || (Boolean(at) && entry.at === at) || (Boolean(text) && entry.text === text))
    const entries = readLines(outboxPath)
    const removed = entries.filter(matches)
    const now = Date.now()
    if (id) acknowledged.set(id, now)
    removed.forEach((entry) => { if (entry.id) acknowledged.set(entry.id, now) })
    if (!removed.length) return { status: 404, error: 'nothing queued for that session matches' }
    writeLines(outboxPath, entries.filter((entry) => !matches(entry)))
    return { status: 200, removed: removed.length }
  },
  '/api/answer': async ({ id, text, options }) => {
    const { state, sources } = buildState()
    const task = sources[id] && sources[id].task
    if (!task || !task.question) return { status: 404, error: 'no question on this card' }
    const chosen = Array.isArray(options) ? options : []
    const fresh = readJson(taskPathOf(task), task)
    const recorded = fresh.question && fresh.question.answer
    if (recorded && recorded.text === (text || '') && JSON.stringify(recorded.options || []) === JSON.stringify(chosen)) return { delivery: 'delivered', duplicate: true }
    fresh.question = { ...fresh.question, answer: { text: text || '', options: chosen, at: new Date().toISOString() } }
    fresh.answeredAt = fresh.question.answer.at
    writeJson(taskPathOf(task), fresh)
    appendLine(answersPath, { at: fresh.question.answer.at, id, title: state.cards[id].title, question: fresh.question.text, text: text || '', options: chosen })
    return deliverToCard(id, `[answer] ${text || ''}${chosen.length ? `\nOptions: ${chosen.join(', ')}` : ''}`)
  },
  '/api/agent': async ({ id, kind, note }) => startAgent(id, kind, note || ''),
  '/api/open': async ({ id }) => deliverToCard(id, '[open review]'),
  '/api/reopen': async ({ id }) => reviveCard(id, false),
  '/api/restart': async ({ id }) => reviveCard(id, true),
  '/api/send': async ({ id }) => deliverToCard(id, '[comments sent]'),
  '/api/publish': async ({ id, description }) => {
    const { sources } = buildState()
    const source = sources[id]
    if (source && source.pull && source.pull.author !== me) return { status: 409, error: 'a review is published from difit: write accept:, changes: or comment: in difit and press send comments' }
    return deliverToCard(id, `[publish]\n${description || ''}`)
  },
  '/api/pr-draft': async ({ id, title, labels, description }) => {
    const source = buildState().sources[id]
    if (!source || !(source.task || source.pull)) return { status: 404, error: 'no task or pull request on this card' }
    if (source.pull && source.pull.author !== me) return { status: 409, error: 'not your pull request' }
    const reference = source.task || { repo: source.pull.repository, branch: source.pull.head }
    const file = taskPathOf(reference)
    const fresh = readJson(file, source.task || { id: `${reference.repo}/${reference.branch}`, kind: 'mine', repo: reference.repo, branch: reference.branch, pull: source.pull.url })
    const savedAt = new Date().toISOString()
    writeJson(file, { ...fresh, title: String(title || '').trim() || fresh.title, labels: (Array.isArray(labels) ? labels : []).map((label) => String(label).trim()).filter(Boolean), description: String(description || ''), descriptionEditedAt: savedAt })
    fs.writeFileSync(path.join(path.dirname(file), 'description.md'), String(description || ''))
    return { status: 200, savedAt }
  },
  '/api/pr-attachment': async ({ id, name, data }) => {
    const source = buildState().sources[id]
    if (!source || !(source.task || source.pull)) return { status: 404, error: 'no task or pull request on this card' }
    const encoded = /^data:[^;,]*;base64,(.+)$/.exec(String(data || ''))
    if (!encoded) return { status: 400, error: 'data must be a base64 data url' }
    const bytes = Buffer.from(encoded[1], 'base64')
    if (String(data).startsWith('data:image/') && bytes.length > 10 * 1024 * 1024) return { status: 413, error: 'an image is over 10 MB' }
    if (String(data).startsWith('data:video/') && bytes.length > 40 * 1024 * 1024) return { status: 413, error: 'a video is over 40 MB' }
    const reference = source.task || { repo: source.pull.repository, branch: source.pull.head }
    const directory = path.join(path.dirname(taskPathOf(reference)), 'attachments')
    fs.mkdirSync(directory, { recursive: true })
    const wanted = path.basename(String(name || 'file')).replace(/[^A-Za-z0-9._-]+/g, '-')
    let saved = wanted
    for (let copy = 2; fs.existsSync(path.join(directory, saved)); copy += 1) saved = `${copy}-${wanted}`
    fs.writeFileSync(path.join(directory, saved), bytes)
    return { status: 200, path: `attachments/${saved}` }
  },
  '/api/terminal': async ({ id, session, sessionId, assistant }) => {
    if (assistant || id === assistantTaskId) {
      const recorded = readMine().assistant
      if (!recorded || !recorded.sessionId) return { status: 409, error: 'no assistant session is recorded' }
      await listAgents()
      const listed = agentsList.find((agent) => agent.sessionId === recorded.sessionId)
      const command = listed ? `claude attach ${listed.id || listed.sessionId}` : `claude --resume ${recorded.sessionId} --autocompact 300000 --settings '{"autoCompactEnabled":true}'`
      openTerminal(assistantDirectoryOf(recorded), command, 'assistant')
      return { status: 200, command }
    }
    if (session || sessionId) {
      await listAgents()
      const named = agentsList.find((agent) => agent.kind === 'background' && (sessionId ? agent.sessionId === sessionId : agent.name === session))
      if (!named) return { status: 409, error: `no session ${sessionId || `named ${session}`}` }
      const attach = `claude attach ${named.id || named.sessionId}`
      openTerminal(named.cwd, attach, named.name)
      return { status: 200, command: attach }
    }
    const { state, sources } = buildState()
    const cardId = state.cards[id] ? id : (Object.values(state.cards).find((card) => card.task === id) || { id }).id
    const source = sources[cardId]
    const agent = source && ((source.task && source.task.agent) || (source.byHand && source.byHand.agent))
    await listAgents()
    const listed = listedAgentOf(agent)
    if (!listed && !(agent && agent.sessionId)) {
      if (!source) return { status: 404, error: `no card ${id}` }
      const started = await startCardSession(cardId, state.cards[cardId], source)
      const attach = `claude attach ${started.shortId}`
      openTerminal(started.cwd, attach, started.session)
      return { status: 200, command: attach, started: true, session: started.session, sessionId: started.sessionId }
    }
    const directory = (source.task && source.task.worktree) || (listed && listed.cwd) || path.join(home, 'Projects', source.repository)
    const command = listed ? `claude attach ${listed.id || listed.sessionId}` : `claude --resume ${agent.sessionId}`
    openTerminal(directory, command, (listed && listed.name) || agent.session || state.cards[cardId].title)
    return { status: 200, command }
  },
  '/api/wait-on': async ({ id, who, undo }) => {
    const { state } = buildState()
    if (!state.cards[id]) return { status: 404, error: `no card ${id}` }
    if (undo) {
      updateMine((mine) => {
        delete mine.waits[id]
      })
      return { status: 200 }
    }
    const whom = (who || '').trim().split('\n')[0]
    if (!whom) return { status: 400, error: 'who missing: say in a line who it waits on, and until when if you know' }
    const at = new Date().toISOString()
    updateMine((mine) => {
      mine.waits[id] = { who: whom, at }
      delete mine.flow[id]
      delete mine.blocks[id]
      mine.comments[id] = [...(mine.comments[id] || []), { at, text: `Waiting on: ${whom}` }]
    })
    return { status: 200 }
  },
  '/api/track': async ({ id, on }) => {
    const { state } = buildState()
    if (!state.cards[id]) return { status: 404, error: `no card ${id}` }
    updateMine((mine) => {
      if (!on) delete mine.tracked[id]
      else if (!mine.tracked[id]) mine.tracked[id] = { at: new Date().toISOString() }
    })
    return { status: 200, tracked: Boolean(on) }
  },
  '/api/waiting': async ({ session_id: hookSession, sessionId, tool_name: tool, tool_input: input, cwd, clear }) => {
    const session = hookSession || sessionId
    if (!session) return { status: 400, error: 'session_id missing' }
    if (clear) return { status: 200, cleared: waitingPrompts.delete(session) }
    waitingPrompts.set(session, { tool: tool || 'a tool', detail: promptDetailOf(input), cwd: cwd || null, at: new Date().toISOString() })
    console.log(`waiting on a permission prompt: ${session} ${tool || ''}`)
    return { status: 200 }
  },
  '/api/refresh': async () => {
    if (refreshing) await refreshing
    const result = await refresh()
    return { status: result.code === 0 ? 200 : 500, output: result.output.trim().split('\n').slice(-3).join('\n') }
  }
}

const readBody = (request) =>
  new Promise((resolve, reject) => {
    let body = ''
    request.on('data', (chunk) => {
      body += chunk
      if (body.length > 120000000) request.destroy()
    })
    request.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {})
      } catch (error) {
        reject(error)
      }
    })
    request.on('error', reject)
  })

const sendJson = (response, status, value) => response.writeHead(status, { 'content-type': contentTypes['.json'], 'cache-control': 'no-store' }).end(JSON.stringify(value))

const sendFile = (request, response, file) => {
  const size = fs.statSync(file).size
  const type = contentTypes[path.extname(file).toLowerCase()] || 'application/octet-stream'
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range || '')
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]))
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1
    if (start > end || start >= size) {
      response.writeHead(416, { 'content-range': `bytes */${size}` }).end()
      return
    }
    response.writeHead(206, { 'content-type': type, 'content-length': end - start + 1, 'content-range': `bytes ${start}-${end}/${size}`, 'accept-ranges': 'bytes', 'cache-control': 'no-store' })
    fs.createReadStream(file, { start, end }).pipe(response)
    return
  }
  response.writeHead(200, { 'content-type': type, 'content-length': size, 'accept-ranges': 'bytes', 'cache-control': 'no-store' })
  fs.createReadStream(file).pipe(response)
}

const labelsByRepository = new Map()
const repositoryLabels = (repository) => {
  if (!labelsByRepository.has(repository)) {
    try {
      labelsByRepository.set(repository, JSON.parse(run('gh', ['label', 'list', '-R', `${owner}/${repository}`, '--limit', '500', '--json', 'name'], home)).map((label) => label.name).sort((first, second) => first.localeCompare(second)))
    } catch (error) {
      console.log(`listing ${repository}'s labels failed: ${error.message}`)
      return []
    }
  }
  return labelsByRepository.get(repository)
}
const pullDraftOf = (given) => {
  const { state, sources } = buildState()
  const id = lastSuccessors[given] || given
  const source = sources[id]
  if (!source || !(source.task || source.pull)) return null
  const reference = source.task || { repo: source.pull.repository, branch: source.pull.head }
  const task = source.task ? readJson(taskPathOf(source.task), source.task) : null
  const files = `/files/${[reference.repo, ...reference.branch.split('/')].map(encodeURIComponent).join('/')}/`
  const shared = { id, files, pull: source.pull ? source.pull.url : null, number: source.pull ? source.pull.number : null, savedAt: (task && task.descriptionEditedAt) || null }
  if (task && task.descriptionEditedAt) return { ...shared, from: 'edited', title: task.title || '', labels: task.labels || [], description: task.description || '' }
  if (source.pull) {
    try {
      const onGitHub = JSON.parse(run('gh', ['pr', 'view', source.pull.url, '--json', 'title,body,labels'], home))
      return { ...shared, from: 'github', title: onGitHub.title, labels: onGitHub.labels.map((label) => label.name), description: onGitHub.body }
    } catch (error) {
      console.log(`reading ${source.pull.url} for its description failed: ${error.message}`)
    }
  }
  return { ...shared, from: task && task.description ? 'draft' : 'empty', title: (task && task.title) || state.cards[id].title || '', labels: (task && task.labels) || [], description: (task && task.description) || '' }
}

const taskPageKind = (file) => path.basename(file) === 'summary.html' ? 'context' : path.extname(file) === '.html' && path.basename(path.dirname(file)) === 'proof' ? 'proof' : null
const sendTaskPage = (response, file, kind) => {
  const html = fs.readFileSync(file, 'utf8')
  const title = (html.match(/<title>\s*([^<]*)/i) || [])[1]
  const titled = title === undefined || title.startsWith(`(${kind})`) ? html : html.replace(/<title>\s*/i, `<title>(${kind}) `)
  const icon = `<link rel="icon" href="/icons/${kind}.svg" type="image/svg+xml">`
  const iconed = /<link[^>]+rel=["']?(shortcut )?icon/i.test(titled) ? titled : /<\/head>/i.test(titled) ? titled.replace(/<\/head>/i, `${icon}\n</head>`) : `${icon}\n${titled}`
  const agentLink = `<script src="/agent-link.js" data-task="${path.relative(fs.realpathSync(tasksDirectory), fs.realpathSync(path.dirname(file))).split(path.sep).join('/').replace(/"/g, '&quot;')}"></script>`
  const page = kind !== 'context' ? iconed : /<\/body>/i.test(iconed) ? iconed.replace(/<\/body>(?![\s\S]*<\/body>)/i, `${agentLink}\n</body>`) : `${iconed}\n${agentLink}`
  response.writeHead(200, { 'content-type': contentTypes['.html'], 'content-length': Buffer.byteLength(page), 'cache-control': 'no-store' }).end(page)
}

const resetPage = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Work · reset</title><link rel="icon" href="/icons/work.svg" type="image/svg+xml"></head>
<body style="font: 13px/1.5 -apple-system, system-ui, sans-serif; margin: 24px">
<p>Clearing what the work page saved in this browser, then opening it fresh…</p>
<pre id="saved" style="white-space: pre-wrap"></pre>
<script>
  const readArea = (area) => {
    const values = {}
    try {
      for (let index = 0; index < area.length; index += 1) values[area.key(index)] = area.getItem(area.key(index))
    } catch (error) {
      values['(unreadable)'] = String(error)
    }
    return values
  }
  const local = readArea(localStorage)
  const session = readArea(sessionStorage)
  document.getElementById('saved').textContent = JSON.stringify({ local: local, session: session }, null, 2)
  const finish = () => {
    try { localStorage.clear() } catch (error) {}
    try { sessionStorage.clear() } catch (error) {}
    setTimeout(() => location.replace('/reset/done'), 2000)
  }
  fetch('/api/reset-storage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ local: local, session: session, agent: navigator.userAgent }) }).then(finish, finish)
</script>
</body></html>
`
const resetDonePage = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Work · reset</title></head><body><script>location.replace(\'/\')</script></body></html>'

const insideOf = (directory, relative) => {
  const file = path.resolve(directory, relative)
  if (!file.startsWith(directory + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return null
  const real = fs.realpathSync(file)
  return real.startsWith(fs.realpathSync(directory) + path.sep) ? real : null
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost')
  try {
    if (request.method === 'POST' && url.pathname.startsWith('/api/')) {
      const origin = request.headers.origin
      if (origin && new URL(origin).host !== request.headers.host) {
        response.writeHead(403).end('other origin')
        return
      }
      const handler = handlers[url.pathname]
      if (!handler) {
        sendJson(response, 404, { error: 'no such call' })
        return
      }
      let body
      try {
        body = await readBody(request)
      } catch (error) {
        sendJson(response, 400, { error: 'not JSON' })
        return
      }
      if (body && !url.pathname.startsWith('/api/task-')) for (const field of ['id', 'key']) if (lastSuccessors[body[field]]) body[field] = lastSuccessors[body[field]]
      const result = (await handler(body)) || { status: 200 }
      const { status, ...rest } = result
      sendJson(response, status || 200, { ok: (status || 200) < 400, ...rest })
      return
    }
    if (request.method !== 'GET') {
      response.writeHead(405).end()
      return
    }
    if (url.pathname === '/reset') {
      response.writeHead(200, { 'content-type': contentTypes['.html'], 'cache-control': 'no-store' }).end(resetPage)
      return
    }
    if (url.pathname === '/reset/done') {
      response.writeHead(200, { 'content-type': contentTypes['.html'], 'cache-control': 'no-store', 'clear-site-data': '"cache", "storage"' }).end(resetDonePage)
      return
    }
    if (url.pathname === '/api/state') {
      const returning = Date.now() - lastPolled >= watchedMilliseconds
      lastPolled = Date.now()
      if (returning && Date.now() - lastRefreshStarted >= refreshMilliseconds) syncTick()
      const built = buildState().state
      sendJson(response, 200, { ...built, cards: withDifitAnswering(built.cards), localApps: localApps(), pageVersion: Math.max(...['index.html', 'buttons.js'].map((name) => fs.statSync(path.join(pageDirectory, name)).mtimeMs)) })
      return
    }
    if (url.pathname === '/api/pr-draft') {
      const draft = pullDraftOf(url.searchParams.get('id') || '')
      sendJson(response, draft ? 200 : 404, draft || { error: 'no task or pull request on this card' })
      return
    }
    if (url.pathname === '/api/pr-labels') {
      const source = buildState().sources[lastSuccessors[url.searchParams.get('id')] || url.searchParams.get('id')]
      sendJson(response, 200, { labels: source ? repositoryLabels(source.repository) : [] })
      return
    }
    if (url.pathname.startsWith('/log-images/')) {
      const file = insideOf(logImagesDirectory, decodeURIComponent(url.pathname.slice('/log-images/'.length)))
      if (!file) {
        response.writeHead(404).end('not found')
        return
      }
      sendFile(request, response, file)
      return
    }
    if (url.pathname.startsWith('/posters/')) {
      const file = insideOf(posterDirectory, decodeURIComponent(url.pathname.slice('/posters/'.length)))
      if (!file) {
        response.writeHead(404).end('not found')
        return
      }
      sendFile(request, response, file)
      return
    }
    if (url.pathname.startsWith('/files/')) {
      const file = insideOf(tasksDirectory, decodeURIComponent(url.pathname.slice('/files/'.length)))
      if (!file) {
        response.writeHead(404).end('not found')
        return
      }
      if (taskPageKind(file)) sendTaskPage(response, file, taskPageKind(file))
      else sendFile(request, response, file)
      return
    }
    const file = insideOf(pageDirectory, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1)))
    if (!file) {
      response.writeHead(404).end('not found')
      return
    }
    sendFile(request, response, file)
  } catch (error) {
    console.log(`${request.method} ${url.pathname} failed: ${error.stack}`)
    if (!response.headersSent) sendJson(response, 500, { error: error.message })
  }
})

fs.mkdirSync(workDirectory, { recursive: true })
if (!fs.existsSync(configPath)) writeJson(configPath, { autostart: false, maxAutoAgents: 3, assistant: true })
readProjects()
migrateSectionNames()
server.listen(port, '127.0.0.1', () => {
  console.log(`work page on http://localhost:${port}${dryRun ? ' (dry run)' : ''}`)
  listAgents()
  setInterval(listAgents, 20000)
  const lastSync = readLines(syncsPath).slice(-1)[0]
  if (lastSync && lastSync.paused) {
    pausedUntil = Date.parse(lastSync.paused)
    pauseMinutes = lastSync.pauseMinutes || firstPauseMinutes
  }
  syncTick()
  setInterval(syncTick, refreshMilliseconds)
  setInterval(() => drainOutbox().catch((error) => console.log(`outbox: ${error.message}`)), outboxMilliseconds)
})
process.on('SIGTERM', () => {
  console.log('stopping: finishing open requests')
  server.close(() => process.exit(0))
  server.closeIdleConnections()
  setTimeout(() => process.exit(0), 60000).unref()
})
