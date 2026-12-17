---
name: review-rules
description: Propose code-review rules from what reviewers said on Camen's recent valinor pull requests. Reads every review thread (ported august-backend and august-frontend ones too), groups the comments into rules he does not have yet, and writes one page with each rule's cost and an example. Writes a rule into his notes only after he picks it.
---

# Review rules

The cross-PR version of /address-comments step 6: the same comment coming back on pull request after pull request becomes one line a builder reads before writing.

Input: `--since <YYYY-MM-DD>` (default 90 days ago), `--bots` to keep bot comments. Output directory: the running task's directory when started under a task, else `~/Documents/notes/review-rules/`, with the page named `review-rules.html` under a task, else `<YYYY-MM-DD>.html`. Read only against GitHub: post nothing to GitHub, Linear or Slack.

1. Fetch: `node ~/.claude/skills/review-rules/fetch-threads.cjs [--since <date>] [--bots] > <output>/threads.json`. It lists his pull requests in augusthealth/valinor updated since the date, reads their review threads, review summaries and conversation comments, credits a ported comment (`**<login>** wrote on ... [the old pull request]`) to its reviewer, and leaves out bots and his own comments. Its stderr line has the counts.
2. Group: read `threads.json` and write `<output>/rules.json` as `page.md` beside this file says: comments asking for the same thing become one rule, a comment that would apply to other work is a rule even when made once, only comments about that change alone are left out, each rule judged for cost, difficulty, enforcement and destination.
3. Drop covered: read the `## Code style checks` sections of `~/.claude/CLAUDE.md`, `~/CLAUDE.local.md` and valinor's `CLAUDE.local.md` files (root, `frontend/`, `backend/`), and step 3 of `~/.claude/skills/verify/SKILL.md`. A rule already there moves to `covered` with the line that covers it; a rule that contradicts a line there gets `conflicts` with that line, so it shows as a change to it.
4. Render: `node ~/.claude/skills/review-rules/render.cjs <output>/rules.json <output>/<page>`.
5. Hand over. Interactive: print the page path and ask which to add in one AskUserQuestion, multiSelect, a rule per option (he can also type "add rules 1, 4", which the page's Copy button gives him). Under a task: `--material "other|Review rules|file://<page>"` and one `--decision "Proposed rules" --why "<each rule's number, line and destination>" --alternative "write none"`, then end the turn; the pick arrives as `[answer]` or `[note]`.
6. Write only the picked rules, each to its destination's `## Code style checks` section, editing an existing entry over adding one; a linter or test pick is proposed as that change instead. Nothing picked, nothing written.

If a step here fails or is missing, fix it, then record the fix once: how to do the step → this skill; a fact about the repo → its CLAUDE.md if mine, else CLAUDE.local.md; how I want you to work → my CLAUDE.md. Rule and one-line why, edit an existing entry over adding one.
