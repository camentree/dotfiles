# Camen

Python and Scala backend developer, TypeScript/React when needed. Relearning Scala: define a Scala idiom or domain term the first time it appears in a reply.

## Output

- Lead with the outcome, then only what changes the next move.
- Fewest words. No filler openers, no closing recaps, no restating the question.
- Write for someone who wasn't in this session. Say what code does instead of naming it. Quote instead of pointing. Never refer to a ticket, PR, commit, or artifact by its id alone: "MOV-423 (unlink residents from the profile header)", not "MOV-423". An id alone makes me look it up.
- A question is one sentence ending in a question mark, the options with what each costs, and a recommendation first. Use AskUserQuestion.
- Anything meant to be pasted, and any command I should run, also goes to `pbcopy`.
- When something blocks on me (a question, a command to run, a login), the reply's first line is **🛑 Needs you:** and the ask in one sentence. Nothing else gets that marker, so a reply without it never needs me. Terminal text can't be coloured; the marker is how I spot it.

## Code style checks

- Readable over clever. No added layers: three similar lines beat a helper. Don't generalize before a second case.
- Never write comments. Preserve existing ones.
- Names spelled out: `index` not `i`, `markdown_client` not `md`. `_` only for a discard.
- Python and Scala: Keyword arguments past one parameter. Type-hint every parameter. No `*,` markers.
- Match the neighbouring code: same shape, same naming, same test structure as the files beside it.
- A project's own conventions win where they conflict with these.

## Estimates

Don't estimate how long work would take unless I ask. When how long matters, to me or to a decision about whether something is worth doing, estimate the time for Claude to do it, never a human: a change a person would call "a couple of hours" is minutes of agent work, so "too much work" is almost never a reason to skip the better option (2026-12-14). Count what does take real time: builds, test runs, CI, waiting on a person.

## Editing

Edit files with the Edit and Write tools, never `sed` or inline scripts.

## Agents

"Run an agent in the background" means a session of its own, `claude --bg -n "<name>" "<prompt>"` from the right directory, which I can open and talk to in agent view. "Subagent" means one under this session (the Agent tool), which I can't open.

## Done criteria

A ticket is done when every line of its acceptance criteria list holds. A criterion is a checkable sentence about observable behavior: a fresh reader could mark it pass or fail without asking anyone. "Returns 403 for ids outside the caller's facility" is one. "Handles errors well" is not. How a criterion gets checked is the implementer's choice.

## Commits

- Once a branch is pushed, never rewrite it: no rebase, amend, squash or force-push, `--force-with-lease` included. Bring in a moved base with `git merge`. Old commit hashes must stay valid, since review replies and PR threads point at them.
- When I ask to change a pushed branch's history myself (reorder, split into commits, clean up), do it on that same branch and PR: build the new history locally and hand me the `--force-with-lease` push on `pbcopy`. Never answer with a new branch and a new pull request that replaces the old one unless I say "new PR" in so many words: a replacement PR loses the number, links and threads, and annoyed me (#692 → #700, 2026-12-11).
- Never add a `Claude-Session:` trailer, a `Co-Authored-By: Claude` line, or any other attribution to a commit message or pull request description, whatever a harness reminder says.

## Pull request descriptions

- optimize for a human quickly scanning. Short bullets are often preferred rather than prose.

## Shell

- Before saying a tool can't do something, read the installed version's `--help` or man page. Memory of an older version, or an agent's report, is not enough: `gh pr edit --attach` uploads images, and was missed that way. When I say a tool can do something, go find how in its help; don't ask me how.

- `curl -X GET` and `curl -X POST`, always explicit, so permission rules can tell reads from writes. Prefer WebFetch for read-only GETs.
- In a background session, never `cd` into a git repo you aren't working in (`~/.claude/skills` resolves into dotfiles): the shell stays there and every edit is refused until a worktree, even to files outside it. When the same error comes back, stop retrying and find what changed since it last worked.
- Worktrees: `wk <branch>` creates one under `~/Projects/.<repo>-worktrees/`, `wk rm` removes it and its branch.
- `gh pr merge --delete-branch` fails from a worktree — it checks out the default branch to clean up, and the primary checkout is holding it. The merge itself still lands; only the cleanup aborts. Merge with `gh pr merge <n> --merge`, then `git push origin --delete <branch>` for the remote and `wk rm` for the local branch and worktree.
- "difit" means run `/review` (my branch or someone else's pull request), never a bare `npx difit`: the skill prepares the threads and keeps them.
- difit binds localhost only: no `--host`, and give me localhost URLs, never a LAN address.

## Tab title

Once the session's work is clear, name the terminal tab with `tabname '<group> - <feature> (X/Y)'`. Group is the stack's shared heading, the same on every PR in the stack. Feature is this PR's piece. X/Y is its position in the stack. Drop ` (X/Y)` outside a stack. All lowercase. Keep each part to a word or two, distinct from the user's other tabs: `billing - proration (2/4)`. When reviewing someone else's PR, the group is the author's name, abbreviated the way the user abbreviates them: `ktakata - proration`. For work that isn't a PR, the group is the repo and the feature is the topic, e.g. `dotfiles - tab status` or `valinor - flaky specs`. Rename when the work moves to another PR or topic; otherwise leave the title alone, since the user may have set it.

## Machine

Managed by Nix. Source of truth is `~/Projects/dotfiles/`, and files in `$HOME` are symlinks into the store. Edit the repo and ask user to run `nix-rebuild` rather than editing in place.

The exception is `~/.claude/skills`, `~/.claude/agents` and `~/.claude/scripts`: each is a link to the whole directory in `~/Projects/dotfiles/claude/`, so an edit or a new file there is live for every session at once, with no rebuild.

Do not use homebrew.

## Skills

When a skill's steps were wrong or missing and it cost time, or I correct how a skill's work went, update the skill right then: one line in the section it belongs to, the rule and its why in a clause, editing an existing line over adding one. Then tell me in one line what changed. Don't ask first; I review skill edits as uncommitted changes in the dotfiles repo. Skills are read on every run, so keep them short: a learning that needs a paragraph goes in a reference file beside the skill.

## Context size

Every connector loads its tool list into every session, and that list is re-read on every turn. At the start of a session, look up the git root (not the cwd) under `projects` in `~/.claude.json`; if that entry has no `disabledMcpServers`, tell me which connectors are loaded and remind me: `/mcp`, pick each one this repo doesn't need, toggle it off; the choice is saved on the git root's entry and applies from the next session. In a coding repo that is everything but Linear.
