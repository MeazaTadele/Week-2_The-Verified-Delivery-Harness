// Tests of the product home against a fake GitHub API and local git folders (no real GitHub).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProductHome, repoName } from "../src/product-home.ts";

const work = mkdtempSync(join(tmpdir(), "home-"));
const gitBase = join(work, "remotes");
const repos = new Map<string, { issues: { number: number; title: string; state: string; comments: string[] }[] }>();
let authHeaders: string[] = [];

const api = createServer(async (req, res) => {
  authHeaders.push(String(req.headers.authorization));
  let raw = "";
  for await (const c of req) raw += c;
  const body = raw ? JSON.parse(raw) : {};
  const send = (status: number, data: unknown) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(data)); };
  const url = req.url ?? "";
  if (url === "/user") return send(200, { login: "test-bot", id: 42 });
  let m = url.match(/^\/repos\/([^/]+\/[^/]+)$/);
  if (m && req.method === "GET") return repos.has(m[1]) ? send(200, { full_name: m[1], html_url: `https://example.test/${m[1]}` }) : send(404, { message: "Not Found" });
  if (url === "/user/repos" && req.method === "POST") {
    const full = `test-bot/${body.name}`;
    repos.set(full, { issues: [] });
    mkdirSync(join(gitBase, "test-bot"), { recursive: true });
    execFileSync("git", ["init", "-q", "--bare", join(gitBase, `${full}.git`)]);
    return send(201, { full_name: full, html_url: `https://example.test/${full}` });
  }
  m = url.match(/^\/repos\/([^/]+\/[^/]+)\/issues$/);
  if (m && req.method === "POST") {
    const issues = repos.get(m[1])!.issues;
    issues.push({ number: issues.length + 1, title: body.title, state: "open", comments: [] });
    return send(201, { number: issues.length, html_url: `https://example.test/${m[1]}/issues/${issues.length}` });
  }
  m = url.match(/^\/repos\/([^/]+\/[^/]+)\/issues\/(\d+)(\/comments)?$/);
  if (m) {
    const issue = repos.get(m[1])!.issues[Number(m[2]) - 1];
    if (m[3]) issue.comments.push(body.body); else issue.state = body.state;
    return send(200, {});
  }
  send(404, { message: "unknown" });
});
await new Promise<void>((r) => api.listen(0, "127.0.0.1", () => r()));
after(() => api.close());
const address = api.address() as { port: number };
const home = new ProductHome({ token: "test-token-not-real", apiBase: `http://127.0.0.1:${address.port}`, gitBase });

test("a repository name comes from the client's name", () => {
  assert.equal(repoName("Halden Trail"), "halden-trail-app");
  assert.equal(repoName("  Larkspur Pantry!! "), "larkspur-pantry-app");
});

test("repo, issue and a bot commit that names its issue and run; a repeat reuses the repo", async () => {
  const first = await home.ensureRepo("halden-trail-app", "Refund desk");
  assert.equal(first.created, true);
  assert.equal((await home.ensureRepo("halden-trail-app", "Refund desk")).created, false);

  const issue = await home.openIssue(first.full_name, "Build the first release", "From the mold");
  const dir = join(work, "product");
  mkdirSync(join(dir, "data"), { recursive: true });
  writeFileSync(join(dir, "product.ts"), "export const x = 1;\n");
  writeFileSync(join(dir, "data", "results.jsonl"), "{}\n");
  writeFileSync(join(dir, "FEEDBACK.md"), "builder notes\n");
  const bot = await home.bot();
  const sha = await home.commitAndPush({ dir, fullName: first.full_name, bot, issue: issue.number, runId: "run-123", summary: "Release 1.0.0" });
  assert.match(sha, /^[0-9a-f]{40}$/);

  const remote = join(gitBase, "test-bot/halden-trail-app.git");
  const log = execFileSync("git", ["--git-dir", remote, "log", "-1", "--format=%an <%ae>%n%B", "main"], { encoding: "utf8" });
  assert.match(log, /^test-bot <42\+test-bot@users\.noreply\.github\.com>/);
  assert.match(log, /Issue: #1/);
  assert.match(log, /Run: run-123/);
  const files = execFileSync("git", ["--git-dir", remote, "ls-tree", "-r", "--name-only", "main"], { encoding: "utf8" });
  assert.match(files, /product\.ts/);
  assert.doesNotMatch(files, /results\.jsonl|FEEDBACK\.md/); // saved answers and builder notes stay out

  await home.closeIssue(first.full_name, issue.number, `Released in ${sha.slice(0, 7)}`);
  assert.equal(repos.get(first.full_name)!.issues[0].state, "closed");
  assert.ok(authHeaders.every((h) => h === "Bearer test-token-not-real"));
});

test("a new history that GitHub refuses on main goes to a branch named after the run (P99, G82)", async () => {
  const repo = await home.ensureRepo("rerun-shop-app", "Refund desk");
  const bot = await home.bot();
  const first = join(work, "product-run1");
  mkdirSync(first, { recursive: true });
  writeFileSync(join(first, "product.ts"), "export const run = 1;\n");
  await home.commitAndPush({ dir: first, fullName: repo.full_name, bot, issue: 1, runId: "aaaa1111-run-one", summary: "Release 1.0.0" });

  // A second run starts a new folder (P94 moved the old one aside), so a new, unrelated history.
  const second = join(work, "product-run2");
  mkdirSync(second, { recursive: true });
  writeFileSync(join(second, "product.ts"), "export const run = 2;\n");
  let branch = "";
  const sha = await home.commitAndPush({ dir: second, fullName: repo.full_name, bot, issue: 2, runId: "01a27f0b-ced6-7246", summary: "Release 1.0.0", pushLater: (p) => { void p.then((b) => { branch = b; }); } });
  await new Promise((r) => setTimeout(r, 1500));
  assert.equal(branch, "run-01a27f0b");

  const remote = join(gitBase, `${repo.full_name}.git`);
  const main = execFileSync("git", ["--git-dir", remote, "show", "main:product.ts"], { encoding: "utf8" });
  assert.match(main, /run = 1/, "main keeps the first run's code");
  const runHead = execFileSync("git", ["--git-dir", remote, "rev-parse", "run-01a27f0b"], { encoding: "utf8" }).trim();
  assert.equal(runHead, sha, "the run's branch holds the commit the release reported");

  // The change order of the same run follows on the same branch.
  writeFileSync(join(second, "product.ts"), "export const run = 2.1;\n");
  let branch2 = "";
  await home.commitAndPush({ dir: second, fullName: repo.full_name, bot, issue: 3, runId: "01a27f0b-ced6-7246", summary: "Release 1.1.0", pushLater: (p) => { void p.then((b) => { branch2 = b; }); } });
  await new Promise((r) => setTimeout(r, 1500));
  assert.equal(branch2, "run-01a27f0b");
});
