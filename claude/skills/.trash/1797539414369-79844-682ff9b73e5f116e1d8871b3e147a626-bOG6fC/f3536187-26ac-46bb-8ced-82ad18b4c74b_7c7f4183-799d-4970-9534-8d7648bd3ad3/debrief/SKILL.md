---
name: debrief
description: Walk through a recent conversation (often a voice-mode walk-and-talk) and produce Parallax artifacts from it — episodic entries, journal entries, working-memory updates, reminders, and calendar events. Invoke when Camen says "debrief", "log this conversation", "process what we just talked about", or returns from voice mode and asks to capture what was said.
---
 
# Debrief
 
## Purpose
 
Camen does his best thinking on walks. The morning walk-and-talk is the primary use case Parallax was designed for. Voice mode currently can't reach Parallax tools, so the loop is: orient in chat → walk in voice → return to chat → run debrief.
 
This skill is the "return to chat" step. Read the conversation that just happened and route its content to the right Parallax surfaces.
 
**Logging too much is better than too little.** The consolidation pass handles over-logging. Memory entries that turn out to be wrong or off-base are recoverable — Camen would rather see the agent using the memory system and occasionally get it wrong than miss things.
 
## Two modes
 
**Memory artifacts: just write them.** Episodic, journal, working memory. These are internal to the agent. Wrong entries are recoverable. The volume should be high. Don't ask for confirmation per-entry — write them, then summarize what was written so Camen has visibility into what the agent noticed and how it's thinking about him.

**Return shape.** Every write / update / archive tool returns the full row (`content_header`, `content`, `metadata`, etc.). Hold the returned values rather than re-listing; if you need to archive what you just wrote, use the `content_header` from the return.
 
**External-facing artifacts: propose first.** Reminders and calendar events. These will ping Camen later or sit on his calendar where other people might see them. The cost of being wrong is higher and the value of a quick review is real. Walk through these, get confirmation, then write.
 
## What the conversation contains
 
Voice conversations are messy. Expect a mix of:
- Ambient life-narration ("I slept till 8, walked to the cafe, the burrito didn't sit well")
- In-the-moment reflection ("I've been noticing that I…")
- Composed dictation ("I want to write down what I'm thinking about X")
- Action items said out loud ("I should refill the propranolol")
- Plans and dates ("Thursday lunch with Dillon at 1")
- Recap of a recent event with detail (a therapy session, a hard conversation)
- Updates to ongoing state ("sleep is shifting", "I'm in build-mode this week")
One utterance can route to multiple places. "Therapy was frustrating, I want to write down what came up" is both an episodic entry (the session happened, it was frustrating) and a journal entry tagged `therapy` (the processing of it).
 
## Routing rules
 
### Episodic (`create_memory(memory_type="episodic")`)
**Use for:** moments, events, observations from Camen's life. The default route. When in doubt, log episodic.
- Concrete events with timestamps that can be reconstructed
- Observations about state ("brain was racing again at bedtime")
- References to other people, appointments, medications, sleep
- *Future* therapy ("4pm with Tom on Thursday") — this is a calendar/episodic fact, not a journal entry
- *Therapy in general* as a topic — episodic, not journal
- Patterns Camen notices in passing (don't promote to semantic; that's the background job's role)
**Shape:** narrow, specific, situated. One moment, one observation. Reconstruct timestamps from context — don't dump everything at "now". Use the actual referenced times when Camen names them ("yesterday at 4pm therapy"); for events tied to the walk itself, space across the walk window.
 
**Say when something is still open.** Unresolved symptoms, medications Camen is actively chewing on, things he mentioned but didn't return to: write "still open" in the entry's body. The nightly reflection picks these up as follow-ups.
 
### Journal (`create_journal`)
**Use for:** composed, reflective content Camen would have written down himself. The signal is *composition*, not narration.
- "I want to write down…"
- "Here's what I'm thinking about X…"
- Extended passages where Camen is working something out, not just narrating
Single sentences of reflection are episodic, not journal. Journals are for paragraphs.
 
`create_journal` writes his journal by default (`journal="personal"`). The notebook is Camen's own, and agents never write to it.
 
Default `at` to now unless Camen specifies otherwise. When he names a time ("therapy at 4pm yesterday"), pass that moment — the timestamp becomes the entry's section header.
 
Call `get_journal_tags` before tagging and reuse what's already there rather than coining a near-duplicate.
 
#### Therapy sessions — a journal entry tagged `therapy`
Sessions with Tom go in the journal with `tags=["therapy"]`. There is no separate therapy file or note type.
 
**Tag `therapy` for:** entries describing what happened *in* a session. Only.
- The session itself: what was discussed, what shifted, what felt stuck, what Camen wants to bring back
- Pre-prep notes for an upcoming session → journal or episodic, untagged
- Reflections on therapy as a general practice → not tagged
- Camen processing emotional content that didn't happen in a session → journal, untagged
If the conversation includes a therapy debrief ("I came out of therapy feeling…"), the tagged entry captures the session content; the *coming-out-feeling* part is episodic.
 
### Working memory (read it from `orient` → update → `create_memory(memory_type="working")`)
**Update, don't rewrite.** Read the current working summary first. Identify what's changed, what's resolved, what's new. Merge — preserve the existing texture and only modify what the conversation actually updates. Then write the merged version.
 
What to update:
- Shifts in mode ("I'm in build-mode this week")
- Resolved threads from "What's live" (remove or mark resolved)
- New threads that surfaced
- Updates to "Today's context" if the conversation reframes the day
- Outdated specifics (yesterday's "running on fumes" doesn't belong in tomorrow's summary)
Write it as part of the memory pass. Don't ask first. Summarize what was changed when reporting back so Camen can see how the agent's model of him is evolving.
 
### Semantic patterns (`create_memory(memory_type="semantic")`) — propose first
**Use for:** patterns Camen *explicitly* names ("I always get like this on Sunday nights", "this is the same thing as last fall"). Per the conversation constitution, the conversational agent can write potential patterns when Camen has done the noticing himself — don't promote patterns the agent inferred. Background promotion is still the durable path; this is for catching the ones Camen surfaces in passing so they don't drop.

Surface in the proposal step before writing — agent-named patterns are a higher bar than memory artifacts. One line: "Camen named a pattern: <pattern>. Worth writing to semantic?"

### Procedural learnings (`create_memory(memory_type="procedural")`) — propose first
**Use for:** "what worked" observations from the walk. Camen tries something and reports back that it helped (or didn't), or names a tool he's used before that's worked. The constitution explicitly lists this as the conversational agent's lane. Don't write speculative protocols — only what Camen named as having worked.

Surface in the proposal step before writing alongside semantic patterns and external artifacts.

### Reminders (PROPOSE) — `reminder_create_v0`
**Use for:** action items Camen said out loud.
- "I should refill the propranolol"
- "Remind me to email Sarit"
- "I need to look into X"
Use the built-in reminder tool. Surface these in the proposal step before writing.
 
### Calendar (PROPOSE) — `Google Calendar:create_event`
**Use for:** events with date and time.
- "Thursday lunch with Dillon at 1"
- "Sarit's birding weekend"
- Anything with attendees, location, or a time block
Surface these in the proposal step before writing. Also create an episodic entry for the *mention* on the walk — the fact that Camen brought it up is data, separate from the calendar event itself. The episodic entry doesn't need to wait for confirmation.
 
## Process
 
1. **Read the conversation.** Both user turns and assistant turns where relevant context lives.
2. **Dedupe.**
   - Anything you already called *in this conversation* — `create_memory(memory_type="episodic")`, `create_journal`, `create_memory(memory_type="working")` — is already saved. Don't call it again. Your own prior tool calls are in the transcript; trust them, don't re-verify against the DB.
   - For anything you're considering writing fresh, skim recent state for collisions: `list_recent(kind="episodic", days=3)` for moments; `list_recent(kind="journal", days=3)` if you're about to write a journal entry (`create_journal` keys on the full timestamp and steps forward a second on collision, so it won't overwrite — but it will happily write a near-duplicate of something already there).
   - Literal duplicate → skip. Same moment with new detail → enrich the existing entry instead of writing a second one.
3. **Read current working memory** (the `working_memory` block `orient` returned) so the update step has the existing texture to merge against.
4. **Write the memory artifacts** — episodic, journal, therapy, working memory update. Don't ask first.
4a. **Run the extract skill** for state ratings, food, and tasks. It writes them itself and skips what is already stored; fold its summary into the report back. An action item it records as a task does not also need a reminder.
5. **Propose** — reminders, calendar events, and any Camen-named semantic patterns or procedural learnings:
   ```
   Two reminders, one calendar event, and one semantic pattern to add:
 
   **Reminders**
   - Refill propranolol prescription
   - Email Sarit about birding weekend
 
   **Calendar**
   - Lunch with Dillon — Thu 1pm
 
   **Semantic**
   - "Sunday-evening dread before loaded weeks" — Camen named this as a recurring pattern
 
   Anything to change?
   ```
 
6. **Wait for confirmation, then write** the proposed artifacts.
7. **Report back on the memory pass** — what got logged, what changed in working memory. Brief. So Camen has visibility into how the agent is using the system and how its model of him is moving.
   ```
   Logged 6 episodic entries, 1 journal entry (today), updated working memory:
   - "What's live" — removed sleep-trouble thread (resolved last night), added propranolol-refill follow-up
   - "Today's context" — updated to reflect walk, panel pickup
   - Recent shape unchanged
   ```
 
## Entry-shape rules
 
Good entries are:
- **Narrow** — one moment, one observation. Not "this week" or "the last three nights."
- **Specific** — concrete numbers, names, facts. "300mcg melatonin at 7:45pm" not "took something to sleep."
- **Situated** — light context that gives shape ("after the all-nighter two nights prior", "first time Ethan's come up").
- **Future-readable** — a reader two months out should reconstruct what happened.
If an entry reads like prose summary across multiple moments, it's a consolidation, not a log entry. Split it.
 
## What this skill does not do
 
- *Inferred* semantic patterns. Patterns the agent noticed but Camen didn't name go to the background promotion job, not here. This skill only writes patterns Camen explicitly surfaced.
- Health metrics from the passive pipeline (sleep, HRV, steps). Those come in via Health Auto Export. Food he mentions is the extract skill's.
- Message logs. Other pipes.
- Anything destructive (deletion, archive). Out of scope.
## When the conversation has nothing to log
 
Say so. "Nothing in this conversation that's worth logging — it was mostly debugging / coding / a quick lookup." Don't manufacture entries to justify the invocation.
