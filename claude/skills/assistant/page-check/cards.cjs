const http = require('node:http')
const port = process.argv[2]
http.get(`http://127.0.0.1:${port}/api/state`, (response) => {
  let body = ''
  response.on('data', (chunk) => (body += chunk))
  response.on('end', () => {
    const state = JSON.parse(body)
    const rows = Object.values(state.cards).map((card) => {
      const homes = state.sections.filter((entry) => entry.cards.includes(card.id))
      const home = homes.find((entry) => !(entry.name === 'Merge' && card.mergeBlockers) && !(entry.name === 'Work' && card.prsCopy)) || homes[0]
      const group = home ? (home.groups.find((candidate) => candidate.cards.includes(card.id)) || {}).name : null
      const copyGroup = home && card.mergeBlockers && home.name !== 'Merge' ? null : group
      const inProject = state.projects.some((project) => project.cards.includes(card.id))
      const listed = state.statuses ? state.statuses.filter((entry) => entry.cards.includes(card.id)).map((entry) => entry.name).join('+') : ''
      return {
        id: card.id,
        place: home ? `${home.name}:${home.name === 'Merge' && card.mergeBlockers && homes.length > 1 ? 'Blocked' : copyGroup || ''}` : inProject ? 'project only' : 'nowhere',
        state: card.state,
        agent: card.agent ? card.agent.state : '-',
        done: card.done ? 'done' : '',
        status: card.status || '',
        listed,
        kind: card.kind || '',
        needs: card.needs || '',
        blockers: (card.blockers || []).map((blocker) => blocker.text).join('; '),
        title: card.title.slice(0, 50)
      }
    })
    rows.sort((first, second) => first.id.localeCompare(second.id))
    if (process.argv[3] === 'json') console.log(JSON.stringify(rows, null, 1))
    else for (const row of rows) console.log([row.id, row.place, row.state, row.agent, row.done, row.status, row.listed, row.kind, row.needs, row.blockers, row.title].join(' | '))
  })
})
