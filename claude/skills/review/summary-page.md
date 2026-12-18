# The summary page

`summary.html` in the task directory, beside `proof/` and `review/`, so he gets up to speed from one page and watches the review move (asked for 2026-11-18). A review spanning a companion pull request has one page, in the main pull request's task directory. It always looks the same, and the review's session keeps it current through the whole review.

## The frame is fixed

At Set up, copy `~/.claude/skills/review/summary-skeleton.html` to `summary.html` and never change its `<style>`, its `<script>`, or the order of its parts: the title, the row of links, then one `<section class="round">` per round of review, newest first. The first round is `round-1`: its title "First review · <sha>", its progress bar, "What the PR does" (open), then the five steps with ids `step-…`. A later round (his re-review, or a round of addressed review comments) is a new section above the others, `round-<n>`, titled "Re-review · <n> new commits · <base>..<head>": its own progress bar, its review-comments section (below, open), then its own five steps with ids `r<n>-step-…`; every older round stays exactly as it was, its sections collapsed ("What the PR does" loses `open`). Each bar counts only its own round's steps (his words on #839, 2026-12-17: "the progress bar at the top being for the initial review is confusing … keep the progress bar and old review as they were, and above it add a new progress bar for the new review and the new review card. the old review cards should be collapsed"). `~/.claude/tasks/valinor/jkjustjoshing/generic-masked-input/summary.html` is the model. Only these change:

- the `<title>` and `<h1>`, and each round's `<h2 class="round-title">`;
- the links in `<nav class="links">`: each pull request, the ticket, each difit while it runs, the proof page once it lands;
- each step's `data-status` (`todo`, `active`, `waiting` when it is on him, `done`) and `data-state`, a few words of where it stands. Code review is `done` only when our own code review ran on this round's commits (a compile, a format check or an earlier round's review is not one; until then `todo`, "not run"; #732, 2026-12-16: it was ticked on "compiles, formatted"). Code review and Behavior review are `done` once they have run, findings or not: their findings wait on him in difit, not on the page (he asked, 2026-11-19). The script builds the step's summary line and each round's progress bar from those two, so never write either by hand. Only the newest round's steps change: a new round's start at Run the app for the new commits, Code review and Behavior review of them, Your review `waiting` until he answers, Comments posted `todo` until the replies go out (#732, 2026-12-15: an all-green bar from the first round read as if he had already reviewed the fixes);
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
- **Review comments** (a round of addressed comments on his pull request, or his re-review of a teammate's): one `<details open id="review-<reviewer>-<date>">` per GitHub review, in its round's section right after the round's progress bar, titled "<Reviewer>'s review · 14 Dec, 11:31 am" (Eastern; on a re-review "Your review · <verdict> · <date>"), never a tab or page of its own (his words on #721, 2026-12-14: "we don't need the comments tab, and move the comments things to its own section in context separated by PR review … start all tabs collapsed except for that review comments one. It would be nice to also see the source comment"). Inside: one line of who reviewed and what was pushed since, then one collapsed nested `<details>` per comment, in the same order as the difit tabs, numbered, its `<summary>` the comment's gist and where it stands, never a table or bare `<h3>`s (#701, 2026-12-15: he wanted each comment's before and after, each toggleable, in difit order), each in this order: where it stands in one line (fixed or addressed, partly, not addressed and why, answered without a change, asked you); the comment quoted whole and linked; before and after, side by side as two `<figure>`s in a `<div class="pair">` with the same framing, the before taken at the commit the reviewer saw (not master), screenshots or recordings, or the outcome in a sentence each when there is nothing to see; what it asks, in plain words with a resident; what the commit did (the hash linking to its difit wrapper, or the reply); last, the code it sits on as it was when reviewed, in a collapsed nested `<details>` holding a `<pre class="command">`. Side effects as a `note`; the review's summary comment last, quoted. Only the newest review-comments section is open, and the summary material's url ends in `#<that section's id>`. Authors answer in different ways (a commit with no reply, a reply with no commit), so judge from the code, never from whether the thread was resolved (2026-12-14: "what I asked, what the author did, what is still unaddressed"). `~/.claude/tasks/valinor/camen/mov-668-split-the-task-definer-drawer-into-tabs/summary.html` is the model he approved.
- **Run the app:** what is running and where.
- **Code review:** each finding in plain words with its own recording or screenshot inside its `finding` div, never only under Behavior review (#839, 2026-12-17: the clip sat only there and he saw a finding with no proof), and the card's `--finding --detail` links that recording; the author's questions answered, what held behind a toggle; a companion pull request's findings and CI under their own `<h3>`.
- **Behavior review:** the verdict, what looks off, then behind toggles what the recording doesn't cover and how it was run.
- **Your review:** after he finishes, his verdict and what he raised, generalized into the idea that runs through it.
- **Comments posted:** each review's link and verdict, one line per comment, and the findings not posted.

## Keeping it current

Update it in the same turn as each event (the app answers, an agent reports, he comments, a comment is queued, a review is posted), then, once his tabs are open, reload the tab in place (the difit skill's In Safari URL recipe) with the changed step's id (`#step-<id>`, or `#r<n>-step-<id>` in a later round) to land on it. Agents return their part in plain words (`review/summary.md`, `proof/summary.md`, or in their report when the harness refuses the file), and the session turns it into the page.

## Length

No subtitle or last-updated line, which he called bloat. Inside a section lead with the verdict and what looks off, don't restate what the recording shows, and put the rest behind toggles: a full list plus every screenshot was too long (2026-11-18).

## Serving

The work server serves the task directory, so its relative links into `proof/` work: `http://localhost:4990/files/<repo>/<branch>/summary.html`, the first of `review.tabs` and the first tab in the Safari tab group. No server of its own: parallel reviews raced for the same ports, and one review's tabs opened another's summary (2026-11-18). The server adds an "open the agent" button at its top right as it serves it, with "restart" beside it when the task has an agent session, so never write either into the page: it would show twice (2026-12-16).
