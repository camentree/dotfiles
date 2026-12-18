#!/usr/bin/env node
const { execFileSync } = require("child_process");

const repositoryOwner = "augusthealth";
const repositoryName = "valinor";
const pullRequestAuthor = "camentree";
const knownBots = new Set(["greptile-apps", "github-actions"]);

const argumentList = process.argv.slice(2);
const keepBots = argumentList.includes("--bots");
const sinceIndex = argumentList.indexOf("--since");
const since = sinceIndex >= 0
  ? argumentList[sinceIndex + 1]
  : new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
const sinceDate = new Date(since);

const portedPrefix = /^\*\*([^*]+)\*\* wrote on (?:`([^`]+)`(?: line `(\d+)`)? on )?\[the old pull request\]\(([^)]+)\)(?: on [^:\n]*)?:\s*\n/;
const portedReply = /\n\n\*\*([^*]+)\*\* \[replied\]\(([^)]+)\)(?: on [^:\n]*)?:\s*\n/;

const commentFields = "author{__typename login} body url createdAt";
const threadCommentFields = `${commentFields} diffHunk`;
const pageInfo = "pageInfo{hasNextPage endCursor}";

const pullRequestConnections = {
  reviewThreads: `id path line originalLine comments(first:100){${pageInfo} nodes{${threadCommentFields}}}`,
  reviews: commentFields,
  comments: commentFields,
};

function runGh(ghArguments) {
  return execFileSync("gh", ghArguments, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

function runQuery(query, variables) {
  const variableArguments = Object.entries(variables)
    .filter(([, value]) => value != null)
    .flatMap(([name, value]) => ["-F", `${name}=${value}`]);
  return JSON.parse(runGh(["api", "graphql", "-f", `query=${query}`, ...variableArguments])).data;
}

function fetchAllPages(query, variables, connectionOf) {
  const nodes = [];
  let after = null;
  do {
    const connection = connectionOf(runQuery(query, { ...variables, after }));
    nodes.push(...connection.nodes);
    after = connection.pageInfo.hasNextPage ? connection.pageInfo.endCursor : null;
  } while (after);
  return nodes;
}

function fetchPullRequestConnection(number, connectionName) {
  const query = `query($owner:String!,$repo:String!,$number:Int!,$after:String){repository(owner:$owner,name:$repo){pullRequest(number:$number){
    ${connectionName}(first:100,after:$after){${pageInfo} nodes{${pullRequestConnections[connectionName]}}}
  }}}`;
  return fetchAllPages(query, { owner: repositoryOwner, repo: repositoryName, number },
    (data) => data.repository.pullRequest[connectionName]);
}

function fetchThreadComments(thread) {
  if (!thread.comments.pageInfo.hasNextPage) return thread.comments.nodes;
  const query = `query($id:ID!,$after:String){node(id:$id){... on PullRequestReviewThread{
    comments(first:100,after:$after){${pageInfo} nodes{${threadCommentFields}}}
  }}}`;
  return fetchAllPages(query, { id: thread.id }, (data) => data.node.comments);
}

function isBot(login, typename) {
  return typename === "Bot" || knownBots.has(login) || login.endsWith("[bot]");
}

function unquote(text) {
  return text.split("\n").map((line) => line.replace(/^> ?/, "")).join("\n").trim();
}

function splitPorted(body) {
  const match = body.match(portedPrefix);
  if (!match) return null;
  const [prefix, login, path, line, url] = match;
  const pieces = body.slice(prefix.length).split(portedReply);
  const comments = [{ login, url, body: unquote(pieces[0]) }];
  for (let index = 1; index < pieces.length; index += 3) {
    comments.push({ login: pieces[index], url: pieces[index + 1], body: unquote(pieces[index + 2] || "") });
  }
  return { path: path || null, line: line ? Number(line) : null, comments };
}

function readComment(node) {
  const login = node.author ? node.author.login : "ghost";
  const ported = splitPorted(node.body || "");
  if (ported && login === pullRequestAuthor) {
    return ported.comments.map((comment, index) => ({
      url: index === 0 ? node.url : comment.url,
      reviewer: comment.login,
      body: comment.body,
      ported: true,
      bot: isBot(comment.login, null),
      originalUrl: comment.url,
      path: ported.path,
      line: ported.line,
    }));
  }
  return [{ url: node.url, reviewer: login, body: (node.body || "").trim(), ported: false, bot: isBot(login, node.author && node.author.__typename) }];
}

function keep(comment) {
  if (!comment.body) return false;
  if (comment.reviewer === pullRequestAuthor) return false;
  if (comment.bot && !keepBots) return false;
  return !comment.createdAt || new Date(comment.createdAt) >= sinceDate;
}

function entriesFor(pullRequest, thread, comments) {
  const kept = comments.filter(keep);
  return kept.map((comment) => ({
    pr: pullRequest,
    thread: {
      path: thread.path || comment.path || null,
      line: thread.line || comment.line || null,
      url: thread.url,
      diffHunk: thread.diffHunk || null,
    },
    url: comment.url,
    reviewer: comment.reviewer,
    body: comment.body,
    ported: comment.ported,
    ...(comment.originalUrl ? { originalUrl: comment.originalUrl } : {}),
    ...(keepBots ? { bot: comment.bot } : {}),
    createdAt: comment.createdAt,
    reviewerCommentCount: kept.length,
  }));
}

const pullRequests = JSON.parse(runGh([
  "pr", "list",
  "--repo", `${repositoryOwner}/${repositoryName}`,
  "--author", pullRequestAuthor,
  "--state", "all",
  "--search", `updated:>=${since.slice(0, 10)}`,
  "--json", "number,title,url",
  "--limit", "200",
]));

const entries = [];
for (const pullRequest of pullRequests) {
  for (const thread of fetchPullRequestConnection(pullRequest.number, "reviewThreads")) {
    const threadComments = fetchThreadComments(thread);
    const first = threadComments[0];
    if (!first) continue;
    const comments = threadComments.flatMap((node) =>
      readComment(node).map((comment) => ({ ...comment, createdAt: node.createdAt })));
    entries.push(...entriesFor(pullRequest, {
      path: thread.path,
      line: thread.line || thread.originalLine,
      url: first.url,
      diffHunk: first.diffHunk,
    }, comments));
  }

  const summaries = [
    ...fetchPullRequestConnection(pullRequest.number, "reviews"),
    ...fetchPullRequestConnection(pullRequest.number, "comments"),
  ];
  for (const node of summaries) {
    if (!node.body || !node.body.trim()) continue;
    const comments = readComment(node).map((comment) => ({ ...comment, createdAt: node.createdAt }));
    const portedPath = comments[0] && comments[0].path;
    entries.push(...entriesFor(pullRequest, {
      path: portedPath || null,
      line: null,
      url: node.url,
      diffHunk: null,
    }, comments));
  }
}

process.stdout.write(JSON.stringify(entries, null, 2) + "\n");
process.stderr.write(`${pullRequests.length} pull requests since ${since}, ${new Set(entries.map((entry) => entry.thread.url)).size} threads, ${entries.length} reviewer comments\n`);
