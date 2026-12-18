---
name: "extract"
description: "Record state ratings, food, and tasks from this conversation in Parallax. Invoke when Camen says \"extract\", or at the end of a debrief."
---

# Extract

The text is this conversation so far: what Camen said, with your own turns
as context for it. It was written as it was said, which is now unless the
conversation dates it otherwise.

Read the text, Camen's own words, and record in Parallax what it says about
his state, what he ate, and his tasks. You write each record yourself
with the Parallax tools. Everything else in the text stays where it is;
this is not a summary.

## When each record happened

Date every record from the text, relative to when it was written: "this
morning" is that day's morning, "yesterday at lunch" is the day before
around noon. When the text gives no time, use the time it was written.
Timestamps are ISO, in his local time. A batch of journal entries arrives
with each entry under a `### entry <id>, recorded <time>` heading, and that
time is when the entry was written.

## Check what is already stored

Before writing anything, list what Parallax holds for the period the text
covers, from the earliest day it mentions through the latest:
`list_recent(kind="state", since=..., until=...)`, then the same for
`kind="food"` and `kind="tasks"`, with `since` and `until` as ISO dates.
Never write a record that is already there: the same moment and the same
substance, however differently it is worded.

## What to record

- **State**: `log_state`, only when he said a number for activation or
  presence ("activation's about a six"). "Pretty wound up" is not a
  rating. `context` is a short phrase in his words, or null.
- **Food**: `log_food` for anything he said he ate or drank, `at` when he
  ate it. `description` is his words verbatim, with whatever amounts he
  gave; no nutrient estimates, no tidying. `assumptions` is whatever you
  had to fill in to read it (which meal, what "the usual" meant), or null.
- **New tasks**: `create_task` for something he said he wants to do or
  needs to remember, titled in his words. Set `due_date` only when he named
  a day ("Thursday", "tomorrow", "the 14th"). Skip what he has already
  done, is only thinking about, or describes someone else doing, and skip
  it when the moment has passed.
- **Completions**: `update_task` with `finalized_at` set to when he
  finished, only when a listed task is clearly the thing he finished,
  matched by its id. A task created after the text was written cannot be
  the one he meant, and a task already done needs nothing.

A journal entry tagged `quick` is a short log of facts (a rating, a meal, a
task, a weight), so read it for records first.

Most text holds nothing to record. Never infer a number he did not say or a
task he did not ask for.

## When you are done

Reply with a short summary of what you wrote, and list, in his words, every
completion you could not match to a task.