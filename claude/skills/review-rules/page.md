# rules.json and how to judge it

`render.cjs` turns this file into the page. Every field below is required but `destination.why` and `conflicts`.

```json
{
  "generatedOn": "2026-12-15",
  "since": "2026-09-16",
  "pullRequestCount": 33,
  "threadCount": 97,
  "commentCount": 102,
  "leftOut": 60,
  "rules": [
    {
      "number": 1,
      "rule": "Key a list by the item's id, never its index.",
      "why": "A filtered list shifts its indexes, and React reuses the wrong row.",
      "reviewers": ["jkjustjoshing"],
      "hits": 1,
      "pullRequests": [{ "number": 701, "title": "...", "url": "...", "threads": ["<thread url>"] }],
      "example": { "reviewer": "jkjustjoshing", "url": "<thread url>", "path": "frontend/...", "line": 187, "diffHunk": "<from threads.json>", "quote": "<the comment, trimmed to what makes the point>" },
      "cost": { "reviewerComments": 1, "pullRequests": 1, "difficulty": "easy", "difficultyReason": "visible in the line that renders the list" },
      "enforcement": { "kind": "linter", "detail": "eslint react/no-array-index-key" },
      "destination": { "file": "~/Projects/valinor/frontend/CLAUDE.local.md", "section": "## Code style checks", "why": "frontend only" },
      "conflicts": { "file": "~/.claude/CLAUDE.md", "line": "<the existing line it contradicts, quoted>" }
    }
  ],
  "covered": [
    { "pr": 701, "reviewer": "jkjustjoshing", "url": "<thread url>", "quote": "<short>", "coveredBy": { "file": "~/.claude/skills/verify/SKILL.md", "section": "step 3", "line": "<the covering line, quoted>" } }
  ]
}
```

The counts at the top come from `threads.json`: pull requests and threads are distinct `pr.number` and `thread.url`, comments are its entries.

## Judging each field

- **Grouping**: one rule is one thing a builder could check before pushing, worded as an instruction a fresh agent can follow without the thread. Group comments that ask for the same thing in different code; split a comment that asks for two things. A comment that would apply to other work is a rule even when it was made once (/address-comments step 6: don't wait for a comment to repeat). A comment about that change only (a product question, a wrong value, praise, a review summary) is no rule: count it in `leftOut`. Lead with what goes wrong for a user or a reviewer in `why`, one sentence.
- **Order**: most reviewer comments first, then hardest to catch.
- **hits**: how many threads asked for it. `cost.reviewerComments` is the sum of `reviewerCommentCount` over those threads (every reviewer message is a round trip); `cost.pullRequests` the distinct pull requests.
- **difficulty**: `easy` when the diff line itself shows it, `medium` when it takes reading the surrounding code or running the tests, `hard` when it takes running the app, another module, or production knowledge. The reason names which.
- **enforcement**: `linter` with the named rule (eslint, scalafix, wartremover; say whether the repo already has it on), `test` with the test that would fail, else `rule`. A linter or test is proposed in place of a written line, as /address-comments step 6 says.
- **example**: the clearest comment in the group, with its `diffHunk` from `threads.json` (null for a review summary) and the quote cut to the sentences that make the point.
- **destination**: by /address-comments step 6 (`~/.claude/skills/address-comments/SKILL.md`), and the subdirectory's file when the rule holds only for `frontend/` or `backend/`. `file` is a path and nothing else, `section` the heading, `why` any short reason (a new file, beside which line).
- **covered**: a comment whose ask is already a line in a `## Code style checks` section of `~/.claude/CLAUDE.md`, `~/CLAUDE.local.md`, valinor's `CLAUDE.local.md` (root, `frontend/`, `backend/`), or in step 3 of `~/.claude/skills/verify/SKILL.md`. Quote the covering line. When a group is only partly covered, propose the part that is not.
- **conflicts**: read the same places for a line the rule pulls against (a proposed "extract the second copy" against "three similar lines beat a helper"). Set `conflicts` to that line: the page marks the rule as a change to it, never as a plain addition, and picking it means editing that line.
