#!/usr/bin/env node
const fs = require("fs");
const os = require("os");
const path = require("path");

const suggestionsPath = process.env.REVIEW_SUGGESTIONS_FILE
  || path.join(os.homedir(), "work/review-suggestions.json");
const guidelinesPath = process.env.REVIEW_GUIDELINES_FILE
  || path.join(os.homedir(), "Projects/dotfiles/claude/skills/review-rules/guidelines.md");
const fileLockPath = `${suggestionsPath}.lock`;
const fileLockStaleMilliseconds = 30 * 1000;
const breakerStaleMilliseconds = 10 * 1000;
const shortFields = ["title", "idea", "quote", "quoteBy", "quotePull", "area"];
const areas = ["Frontend", "Backend", "Descriptions", "Proof", "Naming", "Explanations"];
const contentFields = [...shortFields, "line", "why", "kind", "pulls", "hits", "roundTrips", "raisedBy", "example", "firstSeen", "lastSeen", "catch", "enforceBy", "enforceDetail", "conflictsWith"];

function sleep(milliseconds) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
}

function modifiedAt(lockPath) {
  try {
    return fs.statSync(lockPath).mtimeMs;
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

function breakIfStale(lockPath, observedModifiedAt) {
  const breakerPath = `${lockPath}.break`;
  try {
    fs.mkdirSync(breakerPath);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    const breakerModifiedAt = modifiedAt(breakerPath);
    if (breakerModifiedAt !== null && Date.now() - breakerModifiedAt > breakerStaleMilliseconds) fs.rmSync(breakerPath, { recursive: true, force: true });
    return;
  }
  try {
    if (modifiedAt(lockPath) === observedModifiedAt && Date.now() - observedModifiedAt > fileLockStaleMilliseconds) {
      fs.rmSync(lockPath, { recursive: true, force: true });
    }
  } finally {
    fs.rmSync(breakerPath, { recursive: true, force: true });
  }
}

function tryLock() {
  try {
    fs.mkdirSync(fileLockPath);
    return true;
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  const observedModifiedAt = modifiedAt(fileLockPath);
  if (observedModifiedAt !== null && Date.now() - observedModifiedAt > fileLockStaleMilliseconds) {
    breakIfStale(fileLockPath, observedModifiedAt);
    try {
      fs.mkdirSync(fileLockPath);
      return true;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
  }
  return false;
}

function withFileLock(action) {
  const deadline = Date.now() + 2 * fileLockStaleMilliseconds;
  while (!tryLock()) {
    if (Date.now() > deadline) throw new Error(`could not lock ${suggestionsPath}`);
    sleep(100);
  }
  try {
    return action();
  } finally {
    fs.rmSync(fileLockPath, { recursive: true, force: true });
  }
}

function readState() {
  if (!fs.existsSync(suggestionsPath)) return { text: null, data: { lastRun: null, reviewedThrough: null, suggestions: [] } };
  const text = fs.readFileSync(suggestionsPath, "utf8");
  return { text, data: JSON.parse(text) };
}

function writeAtomically(targetPath, text) {
  const temporaryPath = `${targetPath}.${process.pid}.tmp`;
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.writeFileSync(temporaryPath, text);
  fs.renameSync(temporaryPath, targetPath);
}

function update(change) {
  return withFileLock(() => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const before = readState();
      const result = change(before.data);
      const current = fs.existsSync(suggestionsPath) ? fs.readFileSync(suggestionsPath, "utf8") : null;
      if (current !== before.text) continue;
      writeAtomically(suggestionsPath, JSON.stringify(before.data, null, 2) + "\n");
      return result;
    }
    throw new Error(`${suggestionsPath} kept changing while it was being written`);
  });
}

function later(first, second) {
  if (!first) return second;
  if (!second) return first;
  return new Date(first) >= new Date(second) ? first : second;
}

function storedPull(pull) {
  return { number: pull.number, title: pull.title, threadUrl: pull.threadUrl };
}

function shortFieldsProblem(suggestion) {
  const missing = shortFields.filter((name) => typeof suggestion[name] !== "string" || !suggestion[name].trim());
  if (missing.length) return `missing ${missing.join(", ")}`;
  if (suggestion.title.split(/\s+/).length > 8) return "title is over 8 words";
  if (suggestion.idea.split(/\s+/).length > 25) return "idea is over 25 words";
  if (suggestion.quote.length > 200) return "quote is over 200 characters";
  if (!areas.includes(suggestion.area)) return `area must be one of ${areas.join(", ")}`;
  if (!/^#\d+$/.test(suggestion.quotePull)) return "quotePull must look like #702";
  return null;
}

function merge(candidatesPath) {
  const candidates = JSON.parse(fs.readFileSync(candidatesPath, "utf8"));
  for (const suggestion of candidates.new || []) {
    const problem = shortFieldsProblem(suggestion);
    if (problem) throw new Error(`new ${suggestion.id}: ${problem}`);
  }
  const now = new Date().toISOString();
  return update((data) => {
    const byId = new Map(data.suggestions.map((suggestion) => [suggestion.id, suggestion]));
    const added = [];
    const bumped = [];
    for (const sighting of candidates.seen || []) {
      const existing = byId.get(sighting.id);
      if (!existing) throw new Error(`seen: no suggestion ${sighting.id}`);
      const known = new Set(existing.pulls.map((pull) => pull.threadUrl));
      const newPulls = (sighting.pulls || []).filter((pull) => !known.has(pull.threadUrl));
      if (!newPulls.length) continue;
      existing.pulls = [...existing.pulls, ...newPulls.map(storedPull)];
      existing.hits += newPulls.length;
      existing.roundTrips += newPulls.reduce((total, pull) => total + (pull.roundTrips || 1), 0);
      existing.raisedBy = [...new Set([...existing.raisedBy, ...(sighting.raisedBy || [])])];
      existing.lastSeen = later(existing.lastSeen, sighting.lastSeen);
      bumped.push(existing.id);
    }
    for (const suggestion of candidates.new || []) {
      if (byId.has(suggestion.id)) throw new Error(`new: ${suggestion.id} already exists (status ${byId.get(suggestion.id).status}); send it as seen`);
      const stored = { ...pickContent(suggestion), id: suggestion.id, pulls: suggestion.pulls.map(storedPull), status: "new", statusAt: now };
      data.suggestions.push(stored);
      byId.set(stored.id, stored);
      added.push(stored.id);
    }
    if (candidates.covered && candidates.covered.length) {
      data.covered = data.covered || [];
      const knownUrls = new Set(data.covered.map((entry) => entry.url));
      for (const entry of candidates.covered) {
        if (!knownUrls.has(entry.url)) data.covered.push({ url: entry.url, coveredBy: entry.coveredBy });
      }
    }
    data.lastRun = now;
    if (candidates.reviewedThrough) data.reviewedThrough = later(data.reviewedThrough, candidates.reviewedThrough);
    return { added, bumped };
  });
}

function pickContent(fields) {
  return Object.fromEntries(Object.entries(fields || {}).filter(([name]) => contentFields.includes(name)));
}

function guidelineEntry(suggestion) {
  const lines = [`- **${suggestion.title}.** ${suggestion.idea}`];
  if (suggestion.status === "yes-but" && suggestion.note) lines.push(`  Camen: ${suggestion.note}`);
  return lines.join("\n");
}

function renderGuidelines(data) {
  const kept = data.suggestions.filter((suggestion) => suggestion.status === "yes" || suggestion.status === "yes-but");
  const sections = areas
    .map((area) => {
      const entries = kept.filter((suggestion) => suggestion.area === area);
      return entries.length ? `## ${area}\n\n${entries.map(guidelineEntry).join("\n")}\n` : null;
    })
    .filter(Boolean);
  return [
    "# Review guidelines",
    "",
    "What reviewers have asked for on Camen's pull requests, kept because he agreed. These are guidelines, not a checklist. When you review your own work, read them, see which apply to this change, and decide what to check or enforce. When you are not sure your manager would agree with what you decided, raise it to them.",
    "",
    sections.length ? sections.join("\n") : "None yet.\n",
  ].join("\n");
}

function render() {
  return withFileLock(() => {
    const text = renderGuidelines(readState().data);
    const current = fs.existsSync(guidelinesPath) ? fs.readFileSync(guidelinesPath, "utf8") : null;
    if (current === text) return { file: guidelinesPath, changed: false };
    writeAtomically(guidelinesPath, text);
    return { file: guidelinesPath, changed: true };
  });
}

function summary() {
  const data = readState().data;
  const counts = {};
  for (const suggestion of data.suggestions) {
    const key = `${suggestion.status} ${suggestion.area || suggestion.kind}`;
    counts[key] = (counts[key] || 0) + 1;
  }
  return { file: suggestionsPath, lastRun: data.lastRun, reviewedThrough: data.reviewedThrough, covered: (data.covered || []).length, counts };
}

const [command, firstArgument] = process.argv.slice(2);
const commands = {
  path: () => ({ file: suggestionsPath, reviewedThrough: readState().data.reviewedThrough }),
  merge: () => merge(firstArgument),
  render,
  summary,
};

if (!commands[command]) {
  process.stderr.write(`commands: ${Object.keys(commands).join(", ")}\n`);
  process.exit(2);
}
process.stdout.write(JSON.stringify(commands[command](), null, 2) + "\n");
