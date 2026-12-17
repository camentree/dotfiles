const fs = require('node:fs')
const [oldFile, newFile, oldHome, newHome] = process.argv.slice(2)
const before = JSON.parse(fs.readFileSync(oldFile, 'utf8'))
const after = Object.fromEntries(JSON.parse(fs.readFileSync(newFile, 'utf8')).map((row) => [row.id, row]))
const expected = (row) => {
  const [section, group] = row.place.split(':')
  if (row.done || group === 'Complete') return ['Done']
  if (section === 'Questions' || section === 'Ask') return ['Needs You']
  if (group === 'Blocked' && section !== 'Merge') return ['Blocked']
  if (row.place === 'Review:' || row.place === 'Work:') return ['In Progress']
  if (row.agent === 'working') return ['Agent Working']
  if (row.place === 'Merge:') return ['Needs You']
  if (row.place === 'Merge:Blocked') return ['Blocked', 'Waiting on Others']
  if (group === 'Queued') return ['Ready']
  if (group === 'Queueing') return ['Agent Working']
  if (group === 'Waiting for Me') return ['Needs You']
  if (group === 'Waiting for Review') return ['Waiting on Others']
  if (group === 'Backlog') return ['Not Started']
  if (row.state === 'blocked') return ['Blocked']
  return ['Not Started']
}
let missing = 0
let exceptions = 0
const counts = {}
for (const row of before) {
  const now = after[row.id]
  if (!now) {
    missing += 1
    console.log(`MISSING ${row.id}`)
    continue
  }
  counts[now.status] = (counts[now.status] || 0) + 1
  const wasDrawn = row.place !== 'nowhere'
  if (!expected(row).includes(now.status)) {
    exceptions += 1
    console.log(`EXCEPTION ${row.id}: was ${row.place} (state ${row.state}, agent ${row.agent}), expected ${expected(row).join(' or ')}, is ${now.status}`)
  }
  if (wasDrawn && !now.listed && !(row.place === 'project only' && now.status === 'Done')) console.log(`NOT DRAWN ${row.id}: was ${row.place}, is ${now.status}`)
  if (now.listed && now.listed.includes('+')) console.log(`DRAWN TWICE ${row.id}: ${now.listed}`)
  if (['Needs You', 'Ready'].includes(now.status) !== Boolean(now.needs)) console.log(`NEEDS MISMATCH ${row.id}: ${now.status} with needs "${now.needs}"`)
}
console.log(`${before.length} old cards, ${Object.keys(after).length} new cards, ${missing} missing, ${exceptions} exceptions`, JSON.stringify(counts))
const read = (home, file) => JSON.parse(fs.readFileSync(`${home}/Documents/notes/work/${file}`, 'utf8'))
for (const field of ['ticks', 'unticked', 'blocks', 'comments', 'commentsDone', 'completed', 'dismissed', 'snoozed', 'asked', 'flow', 'order', 'checkFailed', 'trackers']) {
  const same = JSON.stringify(read(oldHome, 'mine.json')[field]) === JSON.stringify(read(newHome, 'mine.json')[field])
  console.log(`mine.json ${field}: ${same ? 'same as under the old server' : 'DIFFERENT'}`)
}
console.log(`projects.json: ${JSON.stringify(read(oldHome, 'projects.json')) === JSON.stringify(read(newHome, 'projects.json')) ? 'same' : 'DIFFERENT'}`)
console.log(`answers.jsonl: ${fs.readFileSync(`${oldHome}/Documents/notes/work/answers.jsonl`, 'utf8') === fs.readFileSync(`${newHome}/Documents/notes/work/answers.jsonl`, 'utf8') ? 'same' : 'DIFFERENT'}`)
console.log(`placement.json lists: ${JSON.stringify(read(oldHome, 'placement.json').lists) === JSON.stringify(read(newHome, 'placement.json').lists) ? 'same' : 'DIFFERENT'}`)
