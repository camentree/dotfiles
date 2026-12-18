---
name: review-rules
description: Turn what reviewers said on Camen's recent valinor pull requests into suggested review guidelines for his agents - code, pull request descriptions, explanations, proof, naming. Merges them into ~/work/review-suggestions.json, where the work page lets him answer each yes, no, or "yes, but"; the ones he keeps are rendered into guidelines.md beside this file, which self-review reads. --unattended runs on its own, weekly from the assistant.
---

# Review rules

The cross-PR version of /address-comments step 6. Read only against GitHub: post nothing to GitHub, Linear or Slack. The suggestions file is `~/work/review-suggestions.json` (`REVIEW_SUGGESTIONS_FILE` and `REVIEW_GUIDELINES_FILE` override the two paths, for tests); the work page writes his answers into it, so change it only through `node ~/.claude/skills/review-rules/suggestions.cjs`, which locks it, re-reads it right before each write, and never changes a status.

1. Note the time (`date -u +%FT%TZ`), and read `reviewedThrough` with `suggestions.cjs path` (missing: 90 days ago).
2. Fetch: `node ~/.claude/skills/review-rules/fetch-threads.cjs --since <reviewedThrough> > <scratch>/threads.json`. It reads review threads, review bodies and conversation comments on his valinor pull requests, credits a ported comment (`**<login>** wrote on ... [the old pull request]`) to its reviewer, and leaves out bots and his own comments.
3. Judge: read `threads.json` and the suggestions file, and write `<scratch>/candidates.json` as `judging.md` beside this file says. Skip a comment whose own `url` is in `covered`. A comment that matches any existing suggestion, whatever he answered, goes under `seen`: a decided one is never proposed again.
4. Merge: `suggestions.cjs merge <scratch>/candidates.json` (with nothing new, an empty `{ "reviewedThrough" }`, so `lastRun` moves), then `suggestions.cjs render`, which rewrites `guidelines.md` from his yes and yes-but answers.
5. Default: print one line per new suggestion, its title and area, and how many old ones were hit again. `--unattended`: the same lines are the session's last message, no questions.

If a step here fails or is missing, fix it, then record the fix once: how to do the step → this skill; a fact about the repo → its CLAUDE.md if mine, else CLAUDE.local.md; how I want you to work → my CLAUDE.md. Rule and one-line why, edit an existing entry over adding one.
