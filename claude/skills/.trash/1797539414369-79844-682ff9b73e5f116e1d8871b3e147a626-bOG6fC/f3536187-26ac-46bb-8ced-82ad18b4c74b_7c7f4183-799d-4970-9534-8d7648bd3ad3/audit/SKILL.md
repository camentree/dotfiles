---
name: audit
description: Monthly memory audit — walk the latest trajectory entry, verdict every semantic and procedural memory with Camen, and compute the standing scorecard. Invoke when Camen says "audit", "memory audit", or "let's do the monthly review". Target ~30 minutes, ideally a couple of days before a Tom session so findings travel there.
---

# Audit

## Purpose

The system's report card, computed with Camen in the room. Unlike the
narrative check, this *is* a deliberate mode — he invokes it, roughly
monthly. Two jobs: keep semantic/procedural memory honest (false patterns
shape every conversation that reads them), and compute the standing
scorecard that says whether the system is earning its keep.

Keep it moving. The target is ~30 minutes, not a therapy session — though
his remarks along the way are journaling-grade signal and get logged.

## Process

### 0. Drain the review queue

Pull the `[review]` episodic entries written since the last audit (search
for `[review]`, or `list_recent(kind="episodic", days=40)`). These
are the weekly two-way reports: how the agent showed up against the
constitution's rules, and a descriptive account of how the weeks went.

Read the agent-side sections aloud first, and don't soften them. If four
weeks of reviews say the agent never disagreed once, that's the finding
the audit exists to surface, and it outranks anything in the memory walk.

The Camen-side sections are deliberately descriptive — they report what
happened and never why. The interpretation is his, supplied here. Ask
rather than assert: "you opened this three times and left it" is the
entry; what it means is his line, not the agent's.

If a review's evidence was marked thin, say so when reading it.

### 1. Open with the trajectory

Pull the latest `[trajectory]` episodic entry (search for `[trajectory]`,
or `list_recent(kind="episodic", days=40)`) and walk it together —
headline first, then the ledger lines. If a registered narrative was scored
(e.g. "I'm never in high wellness states" against the presence
distribution), show the evidence in both directions. If there's no
trajectory entry yet, say so and move on; don't reconstruct one live.

### 2. Walk the memories, one at a time

Pull all of `list_recent(kind="semantic")` and
`list_recent(kind="procedural")`. For each entry, one at a time —
show the claim, its evidence, its confidence, and let Camen verdict it:

- **True** → `update_memory(memory_type=..., content_header=..., validated=True)`. Stamps
  `last_validated`, touches nothing else.
- **Sharpen** → `update_memory(memory_type="semantic", content_header=..., ...)` (or
  `update_memory(memory_type="procedural")`) with his correction folded in.
- **Stale / false** → `archive_memory(memory_type=..., content_header=...)`, and log a
  short episodic post-mortem: *why* was it wrong — over-promoted from thin
  evidence, life circumstance changed, the agent misread the lens? False-
  pattern post-mortems are how the promote pass improves; don't skip them.

Don't defend entries he rejects. If you have real evidence he's missing,
show it once — then take his verdict and record both reads.

### 3. Log his remarks as you go

His commentary during the walkthrough ("that one was true until the job
change", "this is the thing Tom keeps pointing at") is journaling-grade.
Log the substantive ones to episodic memory as they happen, not in a batch
at the end.

### 4. Compute the standing scorecard

This recurs every audit — it is the system's report card. Compute each line
with the data in front of you, show the numbers, and log the whole card:

- **False-pattern rate** — archived-as-false this audit / total reviewed.
- **Drift** — from the `[review]` entries: inflation, sycophancy,
  reassurance participation, accommodation, evidence sizing. Direction
  across the weeks matters more than any single week's count.
- **Notification precision** — `list_recent(kind="checkins", days=31)`; every row is a
  judgment send (infra alerts and the automated log-state prompts are
  not recorded there). For each judgment send, ask Camen directly
  whether it was useful, and check episodic memory for evidence either
  way. Cross-check against `[notify decision]` entries for declines that
  should have sent (and sends that shouldn't have).
- **Catches** — system-first vs Camen-first counts this month (from the
  trajectory entry plus recent episodic). Camen-first rising is stand-down
  working, not the system failing.
- **Independence tally** — instances where the system's read diverged from
  Camen's and evidence later sided with the system. Zero forever means the
  system is an expensive mirror — say so out loud.
- **Agent ratings, shown in full** — pull
  `get_daily(days=31, state_source="agent")` and the same with
  `state_source="self"`, and read the `state` block of each. These are the
  reads logged quietly during conversations, so the audit is the only place
  they surface. Show both streams, name where they diverged and by how
  much, and let him say whether the agent was reading him right. A stream
  he never sees is a dossier; this step is what keeps it a hypothesis.
- **Prediction ledger** — resolved hits/misses this month, including the
  registered narratives.
- **Optional two numbers** — ask: "was life easier to live this month?"
  The README names the two flavors that ease comes in: less activated,
  more wellness. 0–10 each, logged alongside the card.

### 5. Close

- Review the follow-ups the recent reflections carry (`list_recent(kind="reflection")`). With Camen's say-so, log the dead ones as resolved in episodic memory so the next reflection drops them.
- Write one "state of the memory" episodic entry: a paragraph covering the
  scorecard numbers, what was archived and why, and anything the next
  audit should watch. `source="conversation"`, content prefixed `[audit]`.

## What this skill does not do

- Promote new patterns. Candidates that come up go to episodic for the
  promote pass — the audit prunes, it doesn't plant.
- Process the emotional content it surfaces. If a memory verdict opens
  something real, name it as worth taking to Tom and keep the audit moving.
- Litigate. One pass per entry; disagreement gets recorded, not argued.