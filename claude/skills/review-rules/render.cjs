#!/usr/bin/env node
const fs = require("fs");

const [rulesPath, outputPath] = process.argv.slice(2);
const report = JSON.parse(fs.readFileSync(rulesPath, "utf8"));

function escape(text) {
  return String(text == null ? "" : text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function hunkLines(diffHunk) {
  if (!diffHunk) return "";
  const lines = diffHunk.split("\n").slice(1).slice(-12);
  return lines.map((line) => {
    const kind = line.startsWith("+") ? "added" : line.startsWith("-") ? "removed" : "context";
    return `<span class="${kind}">${escape(line) || " "}</span>`;
  }).join("");
}

function inlineMarkdown(text) {
  return escape(text)
    .split(/```[\w-]*\n?([\s\S]*?)(?:```|$)/)
    .map((piece, index) => index % 2 === 1
      ? `<pre class="fenced"><code>${piece.replace(/\n$/, "")}</code></pre>`
      : piece
        .replace(/`([^`\n]+)`/g, "<code>$1</code>")
        .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>"))
    .join("");
}

function pullRequestLinks(pullRequests) {
  return pullRequests.map((pullRequest) => {
    const threads = pullRequest.threads.map((url, index) =>
      `<a href="${escape(url)}">thread ${index + 1}</a>`).join(", ");
    return `<li><a href="${escape(pullRequest.url)}">#${pullRequest.number}</a> ${escape(pullRequest.title)}: ${threads}</li>`;
  }).join("");
}

function ruleCard(rule) {
  const example = rule.example;
  const location = example.path ? `${example.path}${example.line ? `:${example.line}` : ""}` : "the pull request as a whole";
  return `<article class="rule" id="rule-${rule.number}">
  <header>
    <label><input type="checkbox" value="${rule.number}" aria-labelledby="rule-${rule.number}-number rule-${rule.number}-title"> <span class="number" id="rule-${rule.number}-number">${rule.number}</span></label>
    <h2 id="rule-${rule.number}-title">${escape(rule.rule)}</h2>
  </header>
  ${rule.conflicts ? `<p class="conflict"><strong>Conflicts with</strong> <code>${escape(rule.conflicts.file)}</code>: ${escape(rule.conflicts.line.replace(/\.\s*$/, ""))}. Picking it changes that line.</p>` : ""}
  <p class="why">${escape(rule.why)}</p>
  <dl>
    <dt>Raised by</dt><dd>${rule.reviewers.map(escape).join(", ")}</dd>
    <dt>Hit</dt><dd>${rule.hits} ${rule.hits === 1 ? "time" : "times"}</dd>
    <dt>Cost</dt><dd>${rule.cost.reviewerComments} reviewer ${rule.cost.reviewerComments === 1 ? "comment" : "comments"} over ${rule.cost.pullRequests} ${rule.cost.pullRequests === 1 ? "pull request" : "pull requests"}; <span class="difficulty ${escape(rule.cost.difficulty)}">${escape(rule.cost.difficulty)}</span> to catch: ${escape(rule.cost.difficultyReason)}</dd>
    <dt>Enforce by</dt><dd><strong>${escape(rule.enforcement.kind)}</strong>: ${escape(rule.enforcement.detail)}</dd>
    <dt>Goes in</dt><dd><code>${escape(rule.destination.file)}</code>, ${escape(rule.destination.section)}${rule.destination.why ? `: ${escape(rule.destination.why)}` : ""}</dd>
  </dl>
  <ul class="pulls">${pullRequestLinks(rule.pullRequests)}</ul>
  <figure>
    <figcaption>${escape(example.reviewer)} on <a href="${escape(example.url)}">${escape(location)}</a></figcaption>
    ${example.diffHunk ? `<pre class="hunk">${hunkLines(example.diffHunk)}</pre>` : ""}
    <blockquote>${inlineMarkdown(example.quote)}</blockquote>
  </figure>
</article>`;
}

function coveredList(covered) {
  if (!covered.length) return "";
  const rows = covered.map((entry) => `<li>
    <a href="${escape(entry.url)}">#${entry.pr} ${escape(entry.reviewer)}</a>: ${inlineMarkdown(entry.quote)}
    <div class="covered-by">Covered by <code>${escape(entry.coveredBy.file)}</code>, ${escape(entry.coveredBy.section)}: ${escape(entry.coveredBy.line)}</div>
  </li>`).join("");
  return `<details class="covered"><summary>${covered.length} ${covered.length === 1 ? "comment" : "comments"} already covered by a rule you have</summary><ul>${rows}</ul></details>`;
}

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Review rules ${escape(report.generatedOn)}</title>
<style>
  :root { color-scheme: light dark; --background: #fafaf9; --card: #ffffff; --text: #1c1917; --muted: #57534e; --border: #e7e5e4; --accent: #2563eb; --added: #dcfce7; --removed: #fee2e2; }
  @media (prefers-color-scheme: dark) { :root { --background: #0c0a09; --card: #1c1917; --text: #f5f5f4; --muted: #a8a29e; --border: #292524; --accent: #60a5fa; --added: #14532d; --removed: #7f1d1d; } }
  body { margin: 0; background: var(--background); color: var(--text); font: 15px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  main { max-width: 860px; margin: 0 auto; padding: 24px 16px 96px; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  .summary { color: var(--muted); margin: 0 0 24px; }
  a { color: var(--accent); }
  .rule { background: var(--card); border: 1px solid var(--border); border-radius: 10px; padding: 16px 20px; margin-bottom: 16px; overflow-wrap: anywhere; }
  .covered { overflow-wrap: anywhere; }
  .conflict { margin: 8px 0 0; padding: 6px 10px; border-left: 3px solid #d97706; background: color-mix(in srgb, #d97706 12%, transparent); }
  .rule header { display: flex; gap: 12px; align-items: baseline; }
  .rule h2 { font-size: 17px; margin: 0; }
  .number { font-weight: 700; color: var(--muted); }
  .why { color: var(--muted); margin: 4px 0 12px; }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: 4px 16px; margin: 0 0 8px; }
  dt { color: var(--muted); }
  dd { margin: 0; }
  .difficulty { font-weight: 600; }
  .pulls { margin: 4px 0 12px; padding-left: 20px; }
  figure { margin: 0; }
  figcaption { color: var(--muted); font-size: 13px; margin-bottom: 4px; }
  pre.hunk { margin: 0 0 8px; padding: 8px; border: 1px solid var(--border); border-radius: 6px; overflow-x: auto; font-size: 12px; }
  pre.hunk { overflow-wrap: normal; }
  pre.hunk span { display: block; }
  pre.fenced { margin: 4px 0; padding: 6px 8px; border: 1px solid var(--border); border-radius: 6px; overflow-x: auto; overflow-wrap: normal; white-space: pre; font-size: 12px; }
  #copy-status { color: var(--muted); font-size: 13px; }
  .added { background: var(--added); }
  .removed { background: var(--removed); }
  blockquote { margin: 0; padding: 4px 12px; border-left: 3px solid var(--border); white-space: pre-wrap; }
  .covered { margin-top: 32px; }
  .covered li { margin-bottom: 8px; }
  .covered-by { color: var(--muted); font-size: 13px; }
  .picker { position: fixed; bottom: 0; left: 0; right: 0; background: var(--card); border-top: 1px solid var(--border); padding: 12px 16px; display: flex; gap: 12px; justify-content: center; align-items: center; }
  .picker code { font-size: 15px; }
  button { font: inherit; padding: 4px 12px; border-radius: 6px; border: 1px solid var(--border); background: var(--background); color: var(--text); cursor: pointer; }
</style>
</head>
<body>
<main>
  <h1>Review rules</h1>
  <p class="summary">From ${report.commentCount} reviewer comments in ${report.threadCount} threads on ${report.pullRequestCount} of your valinor pull requests since ${escape(report.since)}. ${report.rules.length} proposed; ${report.leftOut} left out as about one change only. Tick the ones to add.</p>
  ${report.rules.map(ruleCard).join("\n")}
  ${coveredList(report.covered)}
</main>
<div class="picker">
  <code id="pick-line" aria-live="polite">Tick a rule to add</code>
  <button type="button" id="copy">Copy</button>
  <span id="copy-status" role="status"></span>
</div>
<script>
  const pickLine = document.getElementById("pick-line");
  const copyButton = document.getElementById("copy");
  const copyStatus = document.getElementById("copy-status");
  function pickedNumbers() {
    return [...document.querySelectorAll(".rule input:checked")].map((input) => input.value);
  }
  function update() {
    const numbers = pickedNumbers();
    pickLine.textContent = numbers.length ? "add rules " + numbers.join(", ") : "Tick a rule to add";
  }
  document.addEventListener("change", update);
  copyButton.addEventListener("click", async () => {
    if (!pickedNumbers().length) {
      copyStatus.textContent = "Tick a rule first";
      return;
    }
    try {
      await navigator.clipboard.writeText(pickLine.textContent);
      copyStatus.textContent = "Copied";
    } catch (error) {
      copyStatus.textContent = "Copy failed: select the line and copy it by hand";
    }
    setTimeout(() => { copyStatus.textContent = ""; }, 4000);
  });
</script>
</body>
</html>
`;

fs.writeFileSync(outputPath, page);
process.stdout.write(`${outputPath}\n`);
