const port = process.argv[2]
const base = `http://127.0.0.1:${port}`
const post = async (path, body) => {
  const response = await fetch(`${base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  return { status: response.status, ...(await response.json()) }
}
const cardOf = async (id) => {
  const state = await (await fetch(`${base}/api/state`)).json()
  const card = state.cards[id]
  const listed = state.statuses.filter((entry) => entry.cards.includes(id)).map((entry) => entry.name)
  return card ? { status: card.status, listed: listed.join('+'), needs: card.needs, state: card.state, session: card.agent ? card.agent.sessionId : null, agentState: card.agent ? card.agent.state : null } : null
}
const main = async () => {
  for (const id of ['task:13', 'valinor#100', 'valinor#470', 'valinor/camen/fake-yesterday']) {
    console.log(`\n${id}`)
    console.log(' before', JSON.stringify(await cardOf(id)))
    const started = await post('/api/start', { id })
    console.log(' start ->', started.status, started.error || started.moved || started.opened || '')
    console.log(' after start', JSON.stringify(await cardOf(id)))
    const stopped = await post('/api/stop', { id })
    console.log(' stop ->', stopped.status, stopped.error || stopped.moved || '')
    console.log(' after stop', JSON.stringify(await cardOf(id)))
  }
  for (const id of ['task:19', 'valinor#103', 'valinor#470']) {
    console.log(`\nagent icon on ${id}`)
    console.log(' before', JSON.stringify(await cardOf(id)))
    const opened = await post('/api/terminal', { id })
    console.log(' terminal ->', opened.status, opened.error || `${opened.command} started=${opened.started} ${opened.sessionId}`)
    console.log(' after', JSON.stringify(await cardOf(id)))
  }
  console.log('\nold routes')
  console.log(' tick', (await post('/api/tick', { id: 'task:2', checked: true })).status, (await post('/api/tick', { id: 'task:2', checked: false })).status)
  console.log(' comment', (await post('/api/comment', { id: 'task:2', text: 'sandbox note' })).status)
  console.log(' in-progress', (await post('/api/in-progress', { id: 'task:2', on: true })).status, JSON.stringify(await cardOf('task:2')))
  console.log(' requeue', (await post('/api/requeue', { id: 'task:2' })).status, JSON.stringify(await cardOf('task:2')))
  console.log(' block', (await post('/api/block', { id: 'task:2', reason: 'sandbox' })).status, JSON.stringify(await cardOf('task:2')))
  console.log(' order', (await post('/api/order', { list: 'status:Ready', ids: ['valinor#567'] })).status)
  console.log(' stop when not in progress', JSON.stringify(await post('/api/stop', { id: 'task:3' })))
}
main()
