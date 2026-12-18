(() => {
  const taskId = document.currentScript.dataset.task
  const host = document.createElement('div')
  host.id = 'work-agent-link'
  const root = host.attachShadow({ mode: 'open' })
  const saved = (() => { try { return localStorage.getItem('work-page-theme') } catch (error) { return null } })()
  const dark = saved === 'dark' || (saved !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)
  root.innerHTML = `<style>
    :host { all: initial; position: fixed; top: 10px; right: 12px; z-index: 2147483000; display: flex; flex-direction: column; align-items: flex-end; gap: 4px; font: 13px/1.5 -apple-system, BlinkMacSystemFont, system-ui, sans-serif; --radius: 8px; --card: ${dark ? '#19191c' : '#ffffff'}; --text: ${dark ? '#e9e9ec' : '#1d1d20'}; --line: ${dark ? '#2d2d33' : '#dcdce2'}; --faint: ${dark ? '#55575f' : '#b4b6bd'}; --field: ${dark ? '#232327' : '#f1f1f4'}; --accent: ${dark ? '#8f94f2' : '#5b5bd6'}; --failure: ${dark ? '#ef8a7b' : '#c4372a'}; }
    .row { display: flex; gap: 6px; }
    button { display: inline-flex; align-items: center; gap: 5px; font: inherit; color: var(--text); background: var(--card); border: 1px solid var(--line); border-radius: var(--radius); padding: 2px 10px; cursor: pointer; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08); white-space: nowrap; }
    button[hidden] { display: none; }
    button:hover { background: var(--field); border-color: var(--faint); }
    button:active { transform: translateY(1px); }
    button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
    button.busy, button.busy:hover, button:disabled, button:disabled:hover { color: var(--accent); border-color: var(--line); background: var(--card); cursor: progress; transform: none; }
    button.sent { font-weight: 600; }
    svg { width: 14px; height: 14px; }
    p { margin: 0; max-width: 320px; padding: 3px 8px; border-radius: var(--radius); background: var(--card); color: var(--failure); font-size: 12px; font-weight: 600; text-align: right; }
  </style><div class="row"><button type="button" class="restart" hidden><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M13 8a5 5 0 1 1-1.5-3.55"/><path d="M13 2.5v3h-3"/></svg><span>restart</span></button><button type="button" class="agent"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><rect x="2.5" y="5" width="11" height="8" rx="2"/><path d="M8 5V2.5M6 9v1M10 9v1"/></svg><span>open the agent</span></button></div><p hidden></p>`
  const button = root.querySelector('.agent')
  const label = button.querySelector('span')
  const restart = root.querySelector('.restart')
  const restartLabel = restart.querySelector('span')
  const problem = root.querySelector('p')
  let card = null
  let busy = false
  button.title = 'Open the agent that made this page in Ghostty'
  restart.title = "Ask the agent to bring back up what isn't running: the app, difit and the comment watch. What already answers is left alone"

  const findCard = (state) => state.cards[taskId] || Object.values(state.cards).find((item) => item.task === taskId) || null
  const sessionOf = (item) => item && item.agent && (item.agent.session || item.agent.sessionId)

  fetch('/api/state', { cache: 'no-store' }).then((response) => response.json()).then((state) => {
    card = findCard(state)
    const session = sessionOf(card)
    if (session) button.title = `Open the agent that made this page in Ghostty: ${session}`
    restart.hidden = !session
  }).catch(() => {})

  const showProblem = (text) => {
    problem.textContent = text
    problem.hidden = !text
  }

  button.addEventListener('click', async () => {
    if (busy) return
    busy = true
    showProblem('')
    button.className = 'agent busy'
    label.textContent = 'opening…'
    let failure = ''
    try {
      const response = await fetch('/api/terminal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: card ? card.id : taskId }), signal: AbortSignal.timeout(30000) })
      const answer = await response.json()
      if (!answer.ok) failure = `Not opened: ${answer.error || response.status}`
    } catch (error) {
      failure = "No answer from the work page's server: Ghostty may have opened anyway, look before pressing again"
    }
    busy = false
    button.className = failure ? 'agent' : 'agent sent'
    label.textContent = failure ? 'open the agent' : 'opened ✓'
    showProblem(failure)
    if (!failure) setTimeout(() => { button.className = 'agent'; label.textContent = 'open the agent' }, 4000)
  })

  const restartDone = () => {
    restart.disabled = false
    restartLabel.textContent = 'restart'
  }

  const waitForAgent = (doingBefore) => {
    const until = Date.now() + 3 * 60 * 1000
    const poll = async () => {
      if (Date.now() >= until) return restartDone()
      try {
        const latest = findCard(await (await fetch('/api/state', { cache: 'no-store' })).json())
        if (((latest && latest.agent) || {}).doing !== doingBefore) return restartDone()
      } catch (error) {}
      setTimeout(poll, 5000)
    }
    setTimeout(poll, 5000)
  }

  restart.addEventListener('click', async () => {
    if (restart.disabled) return
    restart.disabled = true
    restartLabel.textContent = 'restarting…'
    showProblem('')
    const agent = (card && card.agent) || {}
    let failure = ''
    try {
      const response = await fetch('/api/restart', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: card ? card.id : taskId }), signal: AbortSignal.timeout(30000) })
      const answer = await response.json()
      if (!answer.ok) failure = `Not restarted: ${answer.error || response.status}`
    } catch (error) {
      failure = "No answer from the work page's server: the agent may have been asked anyway, look before pressing again"
    }
    if (failure) {
      restartDone()
      showProblem(failure)
      return
    }
    waitForAgent(agent.doing)
  })

  const place = () => document.body.appendChild(host)
  if (document.body) place()
  else document.addEventListener('DOMContentLoaded', place)
})()
