# Judging review comments into suggestions

Camen reads each suggestion on the work page in a few seconds and answers yes, no, or "yes, but" with a note. Those he keeps become guidelines an agent weighs during self-review, not rules every review checks. So the short fields carry it; the rest is evidence behind them.

`suggestions.cjs merge <candidates.json>` takes what you judged and merges it in:

```json
{
  "reviewedThrough": "<the time the fetch started, ISO>",
  "seen": [
    { "id": "<an existing suggestion's id>", "pulls": [{ "number": 701, "title": "...", "threadUrl": "...", "roundTrips": 1 }], "raisedBy": ["jkjustjoshing"], "lastSeen": "<comment createdAt>" }
  ],
  "covered": [
    { "url": "<the comment's own url from threads.json>", "coveredBy": { "file": "~/.claude/skills/verify/SKILL.md", "line": "<the line that already says it, quoted>" } }
  ],
  "new": [
    {
      "id": "code-key-lists-by-id",
      "title": "Key list rows by id, not position",
      "idea": "In a filtered list positions shift, and the screen reuses the wrong row.",
      "quote": "`residentTasks` is filtered, so an index key can shift.",
      "quoteBy": "Josh",
      "quotePull": "#701",
      "area": "Frontend",
      "line": "Key a list by the item's id, never its index.",
      "why": "A filtered list shifts its indexes, and React reuses the wrong row.",
      "kind": "code",
      "raisedBy": ["jkjustjoshing"],
      "pulls": [{ "number": 701, "title": "...", "threadUrl": "..." }],
      "hits": 1,
      "roundTrips": 1,
      "catch": "easy",
      "enforceBy": "linter",
      "enforceDetail": "oxlint react/no-array-index-key, not on in frontend/oxlint.config.ts",
      "conflictsWith": null,
      "example": { "reviewer": "jkjustjoshing", "quote": "...", "path": "frontend/...", "lineNumber": 187, "diffHunk": "<from threads.json>", "url": "<thread url>" },
      "firstSeen": "<earliest comment createdAt>",
      "lastSeen": "<latest comment createdAt>"
    }
  ]
}
```

Merge refuses a `new` entry whose id exists, whatever its status, and one whose short fields break the limits below. Each pull in `seen` counts its `roundTrips` only when its thread is new to the suggestion. A comment already said by one of his guidelines, a `## Code style checks` section, or step 3 of verify goes under `covered`.

## The short fields

- **title**: at most 8 words, plain and imperative, no code names: "Send emails after the save commits".
- **idea**: one sentence, at most 25 words: what goes wrong without it, for a person, in plain words.
- **quote**: the reviewer's own words, trimmed with "…" to at most 200 characters; **quoteBy** their first name (Josh, Jesse, Jasmine, Alex); **quotePull** "#702".
- **area**: one of Frontend, Backend, Descriptions, Proof, Naming, Explanations.

## The evidence

- **Grouping**: one suggestion is one thing a builder or the self-review could weigh before pushing. Group comments that ask for the same thing; split one that asks for two. A comment that would apply to other work is a suggestion even when made once; only a comment about that change alone (a product question, a wrong value, thanks) is left out.
- **kind**: `code`, `description` (what the pull request description should say), `explanation` (how a change is explained), `proof` (screenshots, recordings, a run the reviewer would otherwise do), `naming`.
- **line** and **why**: the longer wording, kept for the record.
- **hits**: threads that asked for it. **roundTrips**: reviewer comments in those threads (`reviewerCommentCount`).
- **catch**: `easy` when the diff line shows it, `medium` when it takes the surrounding code or the tests, `hard` when it takes the running app, another module, or production knowledge.
- **enforceBy**: `linter` with the named rule, `test` with the test that would fail, else `review`; `enforceDetail` says which.
- **conflictsWith**: a line in his CLAUDE.md files or guidelines the suggestion pulls against, quoted with its file.
- **example**: the clearest comment, its `diffHunk` from `threads.json` (null for a review body or conversation comment).
- **id**: `<kind>-<a few words>`, lowercase with hyphens, unique in the file.
