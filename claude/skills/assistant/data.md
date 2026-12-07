# The work page's data

The current rules only. `data-history.md` beside this file holds, under the same headings, each rule's reason and incident, his words, superseded rules, and how the page draws things (sizes, tooltips, anchoring, theme, trackers, ghosts, press feedback, the difit wrapper).
Read it only when you need a rule's reason or a page-drawing detail, never on start; search it rather than reading it whole.

Camen's work page shows every piece of work by whose hands it is in. Three writers, three places, joined by the server. Nobody writes another's file.

| Writer | File | Holds |
|---|---|---|
| `~/.claude/scripts/work-state.cjs`, run by the server (Syncing with GitHub) | `~/Documents/notes/work/github.json` | Facts from GitHub. A failed refresh writes nothing. Never edited by hand or by an agent. |
| The task's agent, through `~/.claude/scripts/task-set.cjs` | `~/.claude/tasks/<repo>/<branch>/task.json` | What the agent knows: explanation, decisions, proof, findings, a question, its status, the drafted description. |
| `~/.claude/scripts/work-server.cjs`, port 4990 | `~/Documents/notes/work/mine.json`, `projects.json`, `log.jsonl`, `outbox.jsonl`, `answers.jsonl`, `placement.json`, `departed.json`, `syncs.jsonl`, `moves.jsonl` | What he did on the page (ticks, asks, blocks, dismissals, order, comments, by-hand tasks, Log, answers), messages waiting for a session, group order, pull requests that left GitHub's lists today, the last 50 syncs, card moves. Agents change these only through the API. |

`github.json` holds his open pull requests (`mine`) and, in `teammates`, others' open non-draft pull requests in valinor and Experimental-Tools only that ask for his review by name or through the move-ins team (no other team), that he reviewed, or that a `kind: teammate` task points at (drafts only then); plus, `mentionOnly: true`, drafts included, one where a non-bot wrote `@camentree` and he has not commented or reviewed since. Every pull request carries `mention` (`{ by, at }`, unanswered) and `reviewedBy` `{ people, bots }` (who reviewed or commented in an open thread, not the author).

The page is `~/.claude/skills/assistant/page/index.html` at `http://localhost:4990`, served from disk; `buttons.js` holds labels, tooltips and disabled reasons. An edit reaches his open tab by itself (`pageVersion`, the files' mtime, reloads it while he is idle): no restart, no reload. Write pull requests as "#87" in anything the page shows: it links them. `review.html?id=<card or task id>&port=<port>` frames a difit server under a bar whose one button opens the card's agent; a card's difit link opens it, and it follows the card's current difit material rather than the port.

`~/Documents/notes/work/config.json`: `{ "autostart", "maxAutoAgents": 3, "assistant", "localApps": [{ "label", "url" }] }`. `localApps` is the local apps the assistant keeps running (today valinor's master frontend `http://127.0.0.1:3563/`, its backend `http://localhost:12010`, Experimental Tools `http://localhost:5293/`): edit it when one moves, starts or stops; no restart. `/api/state` serves it with `answering` from a HEAD probe.

**Autostart** (after each sync, never while he is away): an `address` or `fix` agent on his pull request with threads waiting on him, failing checks or a conflict, once per head and thread count (`mine.autostarted`), never on one he ticked or completed. The entry records the problems started on (`conflict`, `checksFailed`); a new problem on the same head starts one more fix agent, a recorded one never does. `checksFailed` resets only when checks pass. A fix agent he started by hand counts as handling the current problems.

## The task and its flow (2026-11-25 redesign)

Agents prepare things for his review → **Queued**; he presses **review** → **In Progress** (only ever: he is reviewing it now); from there he queues it again, blocks it, or ticks it done.

| Field | What it is | Who writes it |
|---|---|---|
| `state` | First match: `complete` (in a Complete group), `blocked` (`mine.blocks`), `in-progress` (`mine.flow[id].state`), `preparing` (agent `working`), `queued` (only when the server can name what he is to look at: task `ready`, agent `ready`/`reviewing` with materials, or he queued it), `not-started`. Materials alone never queue a card. Complete clears `flow` and `blocks`. An agent `done` after his review press (`flow.at`) releases In Progress; any other agent state keeps it. | server |
| `materials` | `[{ kind, label, url }]`, kind `pr`, `difit`, `context`, `proof`, `linear`, `other`: what review opens, in order. Missing, the server derives them from `review.tabs`, `review.difit` (as wrapper urls), the pull request, and proof pages. | agent `--material` (same url, or the one difit of that label/`&name=`, replaces), `--material-clear` |
| `tabGroup` | Safari tab group; default `<author or project or "pr N"> - <first three title words>`, lowercase. | agent `--tab-group` |
| `project`, `stackOrder` | First on the title row ("Linked Residents", "2/4"). | `task.json` / projects, GitHub |
| `block` | `{ reason, at }` | `POST /api/block` |
| `greptileReviews`, `teammateReviews` | Counts from `reviewedBy`. | server |
| `checkFailed` | `{ reason, at }`: a ticked task found not done; red border, "Not done: <reason>". A new tick or untick clears it. | `POST /api/check-result` |

Buttons: `answer` when a question is open, then always `queue`, `review`, `block`, `to queue`, `dismiss`. No merge (he merges on GitHub; a Merge card carries `merge`: `ready` or `blocked`), snooze, agent, send, publish or note button; no ghosts. Top right: speech bubble, pencil (his comments), robot (opens the session in Ghostty). One status line: "needs you: …" when `needs` is set, then the agent's status, else `standing`; then "Not done: …", "Blocked: …".

- **queue**: starts the preparing agent (teammate's `review`; his with threads `address`; failing checks or conflict `fix`; his otherwise `review`; no pull request `start`, or `review` when `ready` is set), told to record materials. The card is `preparing` in Queueing until the agent stops. On in Review → Backlog always (with leftover materials it moves straight to Queued, no agent); off in Queued, Queueing, In Progress, when materials are prepared, and on his pull request whose only need is a teammate's review (`waitsOnTeammate`).
- **review**: opens all materials at once in one Safari tab group (`~/.claude/scripts/safari-tab-group.applescript`): an existing group of that name gets only the urls it lacks, otherwise a new group is made and only its own sidebar row renamed; the script answers `not opened: …` (a 500 with that reason) rather than touch the group or tab holding the work page. Then it sets In Progress, sends a live agent `[reviewing]`. A Queued card without materials sends `[open review]`. An In Progress card whose agent is not `working` keeps review on and the press reaches its recorded session (resumed if needed), never a second agent. Off (409) in Review → Backlog ("queue it first"), Queueing, while the agent is `working`, and elsewhere without materials.
- **to queue**: In Progress or Blocked back to Queued, block cleared; a live agent gets `[paused]`.
- **dismiss**: hidden for good; restorable from the hidden list.
- **block**: sets `block`, adds "Blocked: <reason>" to his comments, sends the assistant `[blocked] <id> <reason>`.
- **tick**: sends the assistant `[checked] <id> <title> <urls>`, answered by `POST /api/check-result`. On his approved pull request it also means its comments need nothing more (→ Merge). On Ask it means "I asked". A card in Complete by his tick, `/api/complete` or `/api/check-result` has `checked: true`.

## What a card needs from him (2026-11-30)

**A card is in a place that asks for him if and only if its `needs` is set.** Asking places (`askingPlaces`): Questions, Merge `""`, Review → Queued, PRs → Queued, PRs → Waiting for Me, Ask; a copy counts. Everywhere else `needs` is `null`. The server writes it (no agent does); the page shows "needs you: <needs>". A card in an asking place with nothing named is logged. A new rule needs its wording, or it does not route there.

| Place | Rule | `needs` |
|---|---|---|
| Questions | unanswered question, any card | answer the agent's question |
| Questions | agent stopped | open the agent, it stopped before finishing |
| Questions | agent waits on an approval | give the agent the approval it waits for in its terminal |
| Merge `""` | approved, review settled, nothing holds the merge | merge |
| Ask | a reviewer to ask now | ask Josh to review it |
| Queued | `ready: fixes` | look at 2 fixes before they are pushed (count of difit materials; "the fixes" with none) |
| Queued | `ready: work` | look at the built work before its pull request is opened |
| Queued | teammate's, `ready: review` or agent `ready`/`reviewing` with materials | review Jesse's pull request (prepared) |
| Queued | his own, `ready: review` | read the agent's review of your pull request |
| Queued | by-hand task he queued, agent finished with no materials but an explanation (`resultToRead`; review opens the Explanation tab, posts nothing) | read the agent's result in the explanation, then tick it done |
| Queued | he pressed queue or to queue (`flow` `queued`) | review it, you queued it / review Jesse's pull request, you queued it |
| Queued | his own, agent `ready`/`reviewing` with materials, no `ready` | look at what the agent prepared (finish the review you have open in difit) |
| Queued | a non-bot `@camentree` since his last comment, review or tick, on a card that would sit in Review → Backlog/Complete or PRs → Waiting for Review/Complete (his press, Merge and asking places keep their place); a later mention unticks | reply to Jesse's mention |
| Waiting for Me | a draft | finish the draft and mark it ready for review |
| Waiting for Me | open threads, no agent on them | reply to Jesse's 1 thread / reply to greptile's 2 threads / reply to 3 threads from Jesse and greptile |
| Waiting for Me | changes requested, no threads, no agent | address the changes Jesse requested |

Not asking: leftover materials (his own goes by its other facts, a teammate's to Backlog); an agent working on it (PRs → Waiting for Review; `/fix-ci` pushes and ends `done`, `/address-comments --unattended` ends `--ready fixes --state ready`); checks, conflicts or new commits alone (Merge → Blocked blockers); a teammate's approval (Merge rules, never unticks; a tick clears on becoming mergeable); a question he answered (leaves Questions at once, standing "you answered 5 min ago, not picked up yet" until `question.received`); his queue press whose agent then finished with nothing (mark dropped, except `resultToRead`). Not covered: checks going passing → failing still untick (that lets autostart start the fix agent).

## `task.json`

One per task, beside `plan.md`, `proof/` and `review/`. `<repo>` is the `basename` of `git remote get-url origin` without `.git`, `<branch>` the branch (slashes kept as subdirectories; a teammate's pull request uses its head branch). A by-hand task has no file: it lives in `projects.json`.

Top-level keys: `id` (`<repo>/<branch>`), `title`, `kind`, `project`, `repo`, `branch`, `base`, `worktree`, `pull`, `ticket`, `agent` (`session`, `sessionId`, `state`, `doing`, `since`, `heartbeat`, `kind`, `former`), `ready`, `explanation`, `decisions` (`[{ title, why, alternative }]`), `findings` (`[{ title, detail, reproduced }]`), `proof` and `context` (`[{ caption, file, kind }]`), `question`, `description`, `labels`, `review`, `materials`, `tabGroup`, `updated`, `described`.

- `kind`: `mine` or `teammate`. `pull`: the url once there is one; the server joins to `github.json` on it, else `repo` + `branch`.
- `agent.state`: `working`, `blocked` (question open), `ready` (see `ready`), `reviewing` (his review open in difit), `done`. The server shows `stopped` when `working` and the session is gone from `claude agents --json`, or the heartbeat is over 20 minutes old and the session not busy, or it waits on an approval.
- `agent.sessionId` is the one session that holds the card (deliveries, robot, robot menu); the name counts only when no id is recorded. `agent.former`: up to 20 earlier ids; outbox messages under them go to the current one.
- `agent.kind` (`fix`, `address`, `review`, `start`): set by the server when it starts the agent; leads the status line. Without it the page reads a `doing` prefix "fixing CI:", "addressing comments:", "reviewing:" or "building:".
- `agent.doing`: five words or fewer, no urls or lists. `agent.heartbeat`: every agent-work call; at least every 10 minutes while working.
- `ready`: `review` (teammate review prepared), `fixes` (fixes wait for his look before pushing), `work` (built and pushed, no pull request yet), else `null`.
- `explanation`: two to four sentences (`writing.md`). `decisions`: choices made without asking he might reverse. `findings`: an agent's review of the change.
- `proof`: files relative to the task directory, `kind` `video`, `image` or `page`; recordings and screenshots first with their own captions, a proof page last. `context`: pictures on master before any work (where the feature goes, what the bug is), under `context/`.
- `question`: `{ text, explanation, why, options: [{ label, cost }], pictures, asked, answer }`; pictures may be videos. The server fills `answer` (`{ text, options, at }`) and delivers it. Clear with `--question-clear` once acted on.
- `description`: the drafted pull request description. `review`: `{ difit: { base, comments } or a list of { target, label, … } (one server per commit), tabs: [{ label, url }] }`; the labels become the card's `difitLabels`.

## `task-set.cjs`

Run from the task's worktree, or pass `--task <repo>/<branch>`. Creates the file when missing. Agent-work flags (`--state`, `--doing`, `--ready`, `--session`, `--session-id`, `--description-file`, decision, finding, proof, question, `--review-file`, `--material`, any `-clear` but `--context-clear`) set `updated` and `agent.heartbeat`. Describing flags (`--explanation`, `--context`, `--context-clear`, `--title`, `--kind`, `--project`, `--pull`, `--ticket`, `--base`, `--label`) set `described` only, never reading as an agent on the card.

`--own-session` records the calling session (`CLAUDE_CODE_SESSION_ID`, a subagent's being its parent's, and its name from `claude agents --json`): an agent that creates its own `task.json` records it at start, or its robot and his review press reach nobody. `--session "<name>"` alone looks the id up by name. A changed `agent.sessionId` moves the old one to `agent.former`.

```bash
node ~/.claude/scripts/task-set.cjs \
  [--title "..."] [--kind mine|teammate] [--project "..."] [--pull <url>] [--ticket <url>] [--base <branch>] \
  [--state working|blocked|ready|reviewing|done] [--doing "..."] [--own-session] [--session "<name>"] [--session-id <uuid>] \
  [--ready review|fixes|work|none] \
  [--explanation "..."] [--description-file <path>] [--label <label>]... \
  [--decision "<title>" --why "..." [--alternative "..."]] \
  [--finding "<title>" --detail "..." [--reproduced]] \
  [--proof <file> --caption "..."] [--proof-clear] [--findings-clear] [--decisions-clear] \
  [--context <file> --caption "..."] [--context-clear] \
  [--question "<text>" --explanation-q "..." --why-q "..." --option "<label>|<cost>"... [--picture <file>]...] [--question-clear] \
  [--review-file <path to json>] \
  [--material "<pr|difit|context|proof|linear|other>|<label>|<url>"]... [--material-clear] [--tab-group "<name>"] \
  [--json]
```

`--json` prints the file. A question sets `blocked`; the agent ends its turn and the answer arrives as a message. `--agent-kind` is the server's.

## Server API

All under `http://localhost:4990`, JSON bodies.

| Call | Does |
|---|---|
| `GET /api/state` | Everything the page draws (below). |
| `POST /api/tick` `{ id, checked }` | His tick. Cleared on a section change or a later tick-clearing event: a teammate's author responding (only a re-request while his approval stands) or a prepared review ready; on his own, a non-approving review, someone else's open-thread comment, fixes ready, checks passing → failing, or becoming mergeable; any agent asking, stopping or needing approval; agent work ready. By-hand tasks only by him. Shows "unticked: <why>" 15 minutes. |
| `POST /api/check-result` `{ key, complete: true }` / `{ key, complete: false, reason }` | Answer to `[checked]`: complete as `/api/complete`; not complete removes the tick and sets `checkFailed`. |
| `POST /api/queue` `{ id }` | Queue press. Answers `{ moved: "queued" }` or `{ moved: "preparing", session, kind }`; refuses a card waiting only on a teammate. |
| `POST /api/review` `{ id }` | Review press: opens materials, In Progress, `[reviewing]` to the agent in any state (resumed if needed). Answers `{ tabGroup, urls, opened, delivery, agentError? }`; Queued without materials sends `[open review]` (`askedAgent: true`). 409 in Backlog, Queueing, with the agent `working`, or without materials elsewhere. |
| `POST /api/requeue` `{ id }` | To queue: In Progress or Blocked → Queued, `[paused]` to a live agent; 409 otherwise. |
| `POST /api/block` `{ id, reason }` / `POST /api/unblock` `{ key, why }` | His block; the assistant's unblock when the reason no longer holds ("Unblocked: <why>" in his comments). |
| `POST /api/asked` `{ id, reviewer, asked }` | He asked (or un-asked) a reviewer. |
| `POST /api/snooze`, `POST /api/dismiss` `{ id }` | Hide until tomorrow (no button; kept for restoring) or for good. |
| `POST /api/order` `{ list, ids }` | His dragged order; `list` is `"<section>:<group>"` (`"Merge:"` for `""`), `"day:<hour>"` or `"project:<name>"`. |
| `POST /api/day` `{ action, hour, id, title }` | The old Day, no longer drawn. |
| `POST /api/task` `{ project, title, explanation? }` | Creates a by-hand task, answers `id` (`task:<n>`). Its recorded agent shows `working` while listed, then `done`. A by-hand task whose session is a `task.json`'s `agent.sessionId` or `former` has no card (404 on card routes): that `task.json` is the work. |
| `POST /api/task-agent` `{ id, sessionId, session, kind? }` | Records an existing session as a by-hand task's agent (`since` now, `kind` default `start`), so its card and robot show and open it. 404 not a by-hand task. |
| `POST /api/in-progress` `{ id, on }` | Puts a by-hand task In Progress (PRs → `""`, `needs` null) or takes that mark off, opening nothing: he works it with the agent in a terminal. Call `/api/task-agent` first, since an agent finished after the mark clears it. 404 for any other card. |
| `POST /api/project-backlog` `{ project, backlog }` | Puts a project in Start's Backlog or takes it out (404 unknown project). |
| `POST /api/task-explanation` `{ id, explanation }`, `POST /api/task-title` `{ id, title }` | A by-hand task's explanation; its title (404 unknown id, 400 empty). `task.json` cards use `task-set.cjs`. |
| `POST /api/task-context` `{ id, file, caption, kind?, clear? }` | A context picture for a by-hand task; the file goes in `~/.claude/tasks/by-hand/task-<n>/` first, `file` relative to it (refused if missing or outside). `clear: true` empties first. |
| `POST /api/tracker` `{ name: "water" \| "stood", undo? }` | One mark now, or undo today's last. |
| `POST /api/log` `{ text, from?, card?, images? }` | A Log message. `from` defaults to `me`, which is delivered to the assistant, so the assistant always sends `from: "assistant"`. `card` adds `re: <title> (<id>)` lines. `images` (data urls, 10 MB each) are saved under `log-images/` and the `[log]` text ends `images: <paths>`. |
| `POST /api/comment` `{ id, text }` / `{ id, at, text }` / `{ id, at, remove: true }` | His private reminder on a card; never sent anywhere, never counts as activity. |
| `POST /api/complete` `{ id, complete }` | Marks a card complete by hand (the assistant calls it when he asks) until a tick-clearing event; on his approved pull request also marks its comments done. On a by-hand task sets `done`/`doneAt` in `projects.json`. |
| `POST /api/outbox-ack` `{ sessionId, id?, at?, text? }` | The assistant acks an outbox message it handled; answers `{ removed }` or 404. Acked ids stay in `state.acked` two hours. |
| `GET /reset`, `POST /api/reset-storage` | Clears a browser's saved page settings after recording them. |
| `POST /api/answer` `{ id, text, options }` | Writes the answer to the question, `answers.jsonl`, and the agent. A repeat is ok (`duplicate: true`), not re-sent. |
| `POST /api/agent` `{ id, kind: "review" \| "address" \| "fix" \| "start", note }` | Starts a session with `/review --prepare`, `/address-comments --unattended`, `/fix-ci` or `/manage` and his note, named `<author or project or "pr N"> - <first three title words>` (more words, then the number, until unique). A working agent gets `[note] <note>` instead. One agent per card: a finished or stopped one still listed is `claude stop`ped first. 409, stopping nothing, when the card is In Progress or its session is busy or attached. On a by-hand task the prompt says to record `--project` and `--own-session`. |
| `POST /api/open` `{ id }` | Sends the agent `[open review]`. |
| `POST /api/send` `{ id }` | Sends `[comments sent]`; nothing calls it. |
| `POST /api/publish` `{ id, description }` | Sends `[publish]`; nothing calls it. Refused on a teammate's card: he publishes there with a difit verdict comment (`accept:`, `changes:`, `comment:`) and `post:` on each comment, and the agent posts (asking first if a comment looks wrong). |
| `POST /api/terminal` `{ id }` / `{ session, sessionId }` / `{ assistant: true }` | Opens a Ghostty tab on the card's recorded session (`claude attach` if listed, else `claude --resume <id>`), that session, or the assistant (`id: "notes/assistant"` too). A task id falls back to its card. |
| `POST /api/refresh` | Syncs now, even while paused; waits for a running sync, so the answer is current. A review agent calls it after posting a teammate review (→ Review → Complete at once). |
| `GET /files/<repo>/<branch>/<path>` | A file from a task directory. |

`POST /api/ghost` removed a ghost when ghosts were drawn; traces are no longer kept.

### `GET /api/state`

Keys: `updated`, `date`, `agentsWorking`, `sync` (`running`, `lastOk`, `pausedUntil`, `history`, `moves`), `agents`, `sections` (`[{ name, cards, groups: [{ name, cards }] }]`), `cards` (by id), `day`, `projects` (`[{ name, done, total, due, cards }]`), `pulls` (`you`, `others`: PRs-tab rows), `log`, `answered` (his last 20 answers), `trackers`, `localApps`, `pageVersion`, `acked`.

`agents` is every background session; one gets a `card` only when it is that card's recorded `agent.sessionId`, so a card has one robot-menu row. Read a session's state from its card's agent (`claude agents` says `done` for any idle turn); the assistant shows `idle` or `busy`. Display only.

Threads on his own pull requests count only unresolved ones whose last comment is not his (`threadWaitsOn` in `pull-common.cjs`); teammates' count every unresolved thread.

**Sections**: `Questions`, `Merge`, `Review`, `PRs` (was Address), `Ask`, then the page's own `Start`. Tabs: `Status`, `Projects`, `PRs` (the Now and Day tabs are gone). Group `""` first, no heading. Every section ends in `Complete`, uncounted; PRs, Merge and Questions empty it at local midnight, Review and Ask keep it while the condition holds. A card leaves Complete the moment it needs him.

- **Questions** `[""]`, no Complete: an unanswered question, a stopped agent, or an agent waiting on an approval. Answered leaves at once. The assistant's own `notes/assistant` task shows here ("Assistant") while its question is open.
- **Merge** `""`, `Blocked`, `Complete` (merged today, `departed.json`): only his pull request with `reviewDecision` `APPROVED` and a settled review (`reviewSettled`): no person's open thread waiting on him and no reviewer's last review requesting changes, or the comments marked done (his tick, `/api/complete`, `/api/check-result` complete: `mine.commentsDone[id]`, until someone else's thread comment or a non-approving review after it); no fixes waiting for his look; no review press. Bots' threads never unsettle. Settled and mergeable → `""`; else `Blocked` with `blockers` ("checks failing", "has a conflict" (agents fix those), checks pending, "waits for #N", do-not-merge label, "needs <team> review", "needs another approval", "GitHub does not allow merging yet", his block). Not settled → its home is PRs, standing "approved, …", no Merge copy. His tick never moves an open one to Complete. An unanswered question or stopped agent → Questions, with a Merge → Blocked copy when settled (`mergeBlockers` add "answer the agent's question").
- **Review** `""` (his press), `Queued`, `Queueing` (an agent preparing its review), `Backlog`, `Blocked`, `Complete` (he reviewed, the author has not responded since; a later review press overrides). The author responding (a commit, a review-thread comment, or a re-request, after his review) brings it back and clears a tick; while his approval stands and he is not re-requested, commits and comments do not.
- **PRs**: all his open pull requests, drafts included. `""` (his press), `Queued`, `Queueing` (only after his queue press), `Waiting for Me` (draft, or threads or requested changes with no agent on them; never checks or conflicts alone), `Waiting for Review` (waiting on a reviewer, or an agent working on it, or settled by an agent), `Blocked`, `Complete` (completed today). An approved unsettled one lives here. A home in Questions, Merge or Ask adds a PRs copy (`prsCopy`: its flow group, else Waiting for Me when `needs` or a draft, else Waiting for Review; a Merge card gets none in Waiting for Review or Queued). Started tasks without a pull request sit here too (press `""`, queued `Queued`, block `Blocked`, a live agent `Waiting for Review` "agent working", done or completed today `Complete`, question or stop → Questions); not started, finished before today, or the assistant's task: Start and Projects only.
- **Ask** `[""]`: per stack, the non-draft pull requests no teammate reviewed, in stack order, the first `max(1, count − 3)`; leaving out ones asked (`mine.asked`, a reviewer's `asked`, or a `summoningLabels` label, today `design-system`) and ones queued, in progress or blocked. Ticking records the ask; it stays until the reviewer answers.
- **Start** (page only, from `state.projects`): not-started tasks by project; drag saves `project:<name>`. A project marked `backlog` (in `projects.json`, carried on `state.projects`) is drawn instead in a last group `Backlog` (folded by default, fold kept as `Start:Backlog`), not counted in Start's number; nothing else about it changes. No page button moves a project in or out: the assistant calls `POST /api/project-backlog`.

A card listed twice (a Merge → Blocked or PRs copy) has one tick and one `sectionOf` (its home); the copy has its own order and is never counted. On Projects each project has tabs `All`, `Not Started`, then the sections, one saved order.

**Order** is stable: new cards go to the end, only his drag reorders. PRs' `""`, Waiting for Me, Waiting for Review and Merge are in merge order (`stackedOn`, `waitsOn`; ties to the soonest mergeable; cycles broken), his drag holding until that order changes (`placement.manual`).

A card's `id` is `<repo>#<n>`, `<repo>/<branch>` or `task:<n>`; `task` is a pull request card's `<repo>/<branch>`. Besides the Task fields it carries `checks` (`pass`, `fail`, `pending`, `none`), `standing` (the server's phrase for where it stands and how long), `blockers`/`mergeBlockers`, `agent` (as `task.json`, plus `stopped`), `buttons` (pressable now) and `possible`, and the `task.json` content. `waitsOn` (`my-prs.cjs`): its stack base, a frontend pull request's backend half, and any pull request its body names after "depends on", "merge after" and the like.

## Syncing with GitHub

- Every 2 minutes while the page polled in the last 10 minutes or an agent is busy, else every 10; never while he is away.
- A rate-limited run pauses syncs 10 minutes, doubling to 60, or to GitHub's reset time; a good run resets it. 502/503/504 is retried once.
- A run is five searches (his valinor pull requests, `review-requested:camentree`, `team-review-requested:augusthealth/move-ins`, `reviewed-by:camentree`, `mentions:camentree`, in valinor and Experimental-Tools) and one by-number call; only changed, new, or 30-minute-stale pull requests are fetched in full, the rest from `~/Documents/notes/work/github-cache.json` (delete to force a cold run, ~180 points). Hourly it also lists every open pull request in both repositories. An unchanged run costs 6 points.
- `my-prs.cjs` and `review-queue.cjs` still run alone for the today and find-reviews skills; `work-state.cjs` reuses their builders and still writes `prs.js` and `reviews.js`. Gone pull requests are read over REST.

## Worktrees

A session the page starts already runs in its branch's worktree, with `~/Projects/.<repo>-worktrees` added. Reach another with `wk <branch>` and `cd` in Bash, never EnterWorktree: it waits for an approval nobody gives. `POST /api/agent` adds a system prompt saying so. A session waiting on an approval shows as stopped.

## Messages to an agent

The server delivers his answers and presses into the agent's session; no agent watches a file. Each starts with what it is:

- `[answer] <his words>` and his ticked options; `[note] <his words>`; `[open review]`.
- `[reviewing]`, with the tab group, urls and numbered steps: `--state reviewing`, start difit (its material's port when free) and the app, update `summary.html`, record new urls with `--material` (a difit on a new port under the same label, no new tab), wait for comments with a background Bash (never a Monitor, so idle costs nothing) of `node ~/.claude/scripts/difit-comments-watch.cjs '<task directory>' --once`, which exits on new comments (started again after each), on `idle:` after 90 minutes with none (the agent then does what `[paused]` asks), or when no difit server answers, and answer each comment in its difit thread at once, act by `push-and-post.md`, then reply with the result.
- `[paused]`: stop the comment watch, difit servers and app, save the threads, keep the materials, `--state ready --doing "paused, review again to resume"`.
- `[publish]` and the description: `work` ready, open the pull request; `fixes`, push and post the drafted replies.
- `[comments sent]`: only from `/api/send`.

Delivery: an idle session is `claude stop`ped, confirmed gone from `claude agents --json`, then `claude --bg --resume <id>` with the message and no flags (flags start a copy); if it will not stop, the message waits in `outbox.jsonl` and is retried every 30 seconds. A session with `claude attach` open is never stopped; a busy one (mid-turn, or holding an app or difit as background shells) gets it through the assistant as `[relay <session name> · <session id>] <message>`, carrying his weight. Deliveries read `delivered`, `queued`, `queued for its terminal session` or `relayed through the assistant`. A resume that starts a copy instead: the copy is recorded as the agent (old id to `agent.former`), the original stopped. Claude Code has no way to message a running session; don't re-investigate until a new version's help lists one.

The assistant is always `mine.json`'s `assistant.sessionId` (the copy rule re-registers it; `assistant.former` keeps 20). Messages for it while his terminal is attached wait in the outbox: it watches `outbox.jsonl`, handles each, and acks with `POST /api/outbox-ack`. When it is not listed, a message or the hourly wake starts a fresh one (at most hourly), stopping any other `assistant` first. It is started with `--autocompact 300000 --settings '{"autoCompactEnabled":true}'`. It receives `[log] <his words>`, `[hourly]` and `[relay …]`.

## While he is away

No timed work runs while he is away (lid closed, awake without display, or 60 minutes without input; a failed check counts as present): no GitHub sync, assistant daily start or `[hourly]`, or autostart, logged once per stretch. What he started still goes through, and `POST /api/refresh` still syncs. Back, the next tick syncs and sends one `[hourly]` if an hour passed. A dry run reads `~/Documents/notes/work/dry-run-presence.json` instead.
