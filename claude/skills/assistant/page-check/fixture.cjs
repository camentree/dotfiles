const fs = require('node:fs')
const path = require('node:path')
const sandbox = process.argv[2]
const yesterday = new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString()
const taskPath = path.join(sandbox, '.claude/tasks/valinor/camen/fake-yesterday/task.json')
const task = JSON.parse(fs.readFileSync(taskPath, 'utf8'))
task.agent.since = yesterday
task.agent.heartbeat = yesterday
task.updated = yesterday
fs.writeFileSync(taskPath, JSON.stringify(task, null, 2))
const agentsPath = path.join(sandbox, 'Documents/notes/work/dry-run-agents.json')
const agents = JSON.parse(fs.readFileSync(agentsPath, 'utf8')).filter((agent) => !String(agent.name).startsWith('misc - fake'))
agents.push({ pid: 1, id: '33333333', cwd: '/tmp', kind: 'background', startedAt: Date.now(), sessionId: '33333333-3333-3333-3333-333333333333', name: 'misc - fake census', status: 'busy' })
agents.push({ pid: 2, id: '11111111', cwd: '/tmp', kind: 'background', startedAt: Date.now(), sessionId: '11111111-1111-1111-1111-111111111111', name: 'misc - fake export', status: 'idle' })
fs.writeFileSync(agentsPath, JSON.stringify(agents, null, 2))
console.log('fixture written')
