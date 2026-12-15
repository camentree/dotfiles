# The summary page

`summary.html` in the task directory, beside `proof/` and `review/`, so he gets up to speed from one page and watches the review move (asked for 2026-11-18). A review spanning a companion pull request has one page, in the main pull request's task directory. It always looks the same, and the review's session keeps it current through the whole review.

## The frame is fixed

At Set up, copy `~/.claude/skills/review/summary-skeleton.html` to `summary.html` and never change its `<style>`, its `<script>`, or the order of its parts: the title, the row of links, the progress bar, "What the PR does" (open), any review-comments sections (below), then the five steps. Only these change:

- the `<title>` and `<h1>`;
- the links in `<nav class="links">`: each pull request, the ticket, each difit while it runs, the proof page once it lands;
- each step's `data-status` (`todo`, `active`, `waiting` when it is on him, `done`) and `data-state`, a few words of where it stands. Code review and Behavior review are `done` once they have run, findings or not: their findings wait on him in difit, not on the page (he asked, 2026-11-19). The script builds the step's summary line and the progress bar from those two, so never write either by hand. The steps track the newest round only: when a review-comments round opens, reset all five to it (Run the app for the fixes, Code review and Behavior review of the fix commits, Your review `waiting` until he approves them, Comments posted `todo` until the replies go out), each `data-state` naming the round ("greptile's fix: waiting on you"), and move the earlier round's outcome into a collapsed "Earlier round" line inside that step's body (#732, 2026-12-15: an all-green bar from the first round read as if he had already reviewed the fixes);
- the inside of each `<div class="body">`.

## The content is free

In whatever form the change calls for, built only from these:

- `<p>`, `<ul>`/`<ol>`, `<h3>` for a sub-heading, `<blockquote>` for a comment quoted whole, `<p class="note">` for a quiet aside;
- `<div class="finding">` for something wrong or questionable: a bold one-line lead, the story with real values, then a `note` with the fix and file:line;
- `<div class="held">` around what was checked and is fine;
- `<table>`;
- `<figure>` with an `<img>` or a `<video controls>` and a `<figcaption>`; two in a `<div class="pair">` for a before and after side by side;
- `<pre class="command"><code>` for a curl or a command to run;
- a nested `<details><summary>…</summary><div class="body">…</div></details>` for anything secondary.

No other classes and no inline styles. `~/.claude/skills/review/summary-example.html` is a finished one (#8100 and #9661, editable care rate).

## What goes in each

- **What the PR does:** the change in very simple terms, a story with a resident and real amounts when the change has a user, then its pieces and the author's questions. Then whatever shows it best: the proof's recording (captions above the picture, as the proof skill says, a screenshot as poster), screenshots, or the curls to try. A change with anything on screen always has its recording or screenshots here, not only in Behavior review (2026-12-02).
- **Review comments** (a round of addressed comments on his pull request, or his re-review of a teammate's): one top-level `<details open id="review-<reviewer>-<date>">` per GitHub review, newest first, right after "What the PR does", titled "<Reviewer>'s review · 14 Dec, 11:31 am" (Eastern; on a re-review "Your review · <verdict> · <date>"), never a tab or page of its own (his words on #721, 2026-12-14: "we don't need the comments tab, and move the comments things to its own section in context separated by PR review … start all tabs collapsed except for that review comments one. It would be nice to also see the source comment"). Inside: one line of who reviewed and what was pushed since, then one collapsed nested `<details>` per comment, in the same order as the difit tabs, numbered, its `<summary>` the comment's gist and where it stands, never a table or bare `<h3>`s (#701, 2026-12-15: he wanted each comment's before and after, each toggleable, in difit order), each in this order: where it stands in one line (fixed or addressed, partly, not addressed and why, answered without a change, asked you); the comment quoted whole and linked; before and after, side by side as two `<figure>`s in a `<div class="pair">` with the same framing, the before taken at the commit the reviewer saw (not master), screenshots or recordings, or the outcome in a sentence each when there is nothing to see; what it asks, in plain words with a resident; what the commit did (the hash linking to its difit wrapper, or the reply); last, the code it sits on as it was when reviewed, in a collapsed nested `<details>` holding a `<pre class="command">`. Side effects as a `note`; the review's summary comment last, quoted. On such a round "What the PR does" loses `open` and every step stays collapsed, so only the newest review-comments section is open, and the summary material's url ends in `#<that section's id>`. Authors answer in different ways (a commit with no reply, a reply with no commit), so judge from the code, never from whether the thread was resolved (2026-12-14: "what I asked, what the author did, what is still unaddressed"). `~/.claude/tasks/valinor/camen/mov-668-split-the-task-definer-drawer-into-tabs/summary.html` is the model he approved.
- **Run the app:** what is running and where.
- **Code review:** each finding in plain words, the author's questions answered, what held behind a toggle; a companion pull request's findings and CI under their own `<h3>`.
- **Behavior review:** the verdict, what looks off, then behind toggles what the recording doesn't cover and how it was run.
- **Your review:** after he finishes, his verdict and what he raised, generalized into the idea that runs through it.
- **Comments posted:** each review's link and verdict, one line per comment, and the findings not posted.

## Keeping it current

Update it in the same turn as each event (the app answers, an agent reports, he comments, a comment is queued, a review is posted), then, once his tabs are open, reload the tab in place (the difit skill's In Safari URL recipe) with `#step-<id>` to land on the section that changed. Agents return their part in plain words (`review/summary.md`, `proof/summary.md`, or in their report when the harness refuses the file), and the session turns it into the page.

## Length

No subtitle or last-updated line, which he called bloat. Inside a section lead with the verdict and what looks off, don't restate what the recording shows, and put the rest behind toggles: a full list plus every screenshot was too long (2026-11-18).

## Serving

The work server serves the task directory, so its relative links into `proof/` work: `http://localhost:4990/files/<repo>/<branch>/summary.html`, the first of `review.tabs` and the first tab in the Safari tab group. No server of its own: parallel reviews raced for the same ports, and one review's tabs opened another's summary (2026-11-18).
