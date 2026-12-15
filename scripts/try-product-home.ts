// One real test of the product home with the bot's token (run on the laptop, where the token is):
//   node --env-file=.env scripts/try-product-home.ts
// Creates (or reuses) the public repository meaza-harness-bot/harness-smoke-test, opens an issue,
// pushes one commit as the bot naming the issue and a test run id, and closes the issue.
// Prints only the links and the commit, never the token. The test repository can be deleted afterwards.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProductHome } from "../src/product-home.ts";

const token = process.env.GITHUB_BOT_TOKEN;
if (!token) {
  console.error("GITHUB_BOT_TOKEN is not set in .env (see docs/setup/github-bot.md).");
  process.exit(1);
}
const home = new ProductHome({ token });
const bot = await home.bot();
const repo = await home.ensureRepo("harness-smoke-test", "Test of the delivery harness's product home. Safe to delete.");
console.log(`repository: ${repo.html_url} (${repo.created ? "created" : "already there"})`);
const issue = await home.openIssue(repo.full_name, "Smoke test", "Opened by the harness to test its product home.");
console.log(`issue: ${issue.html_url}`);
const dir = mkdtempSync(join(tmpdir(), "smoke-"));
writeFileSync(join(dir, "README.md"), `# Smoke test\n\nWritten by the delivery harness at ${new Date().toISOString()}.\n`);
const sha = await home.commitAndPush({ dir, fullName: repo.full_name, bot, issue: issue.number, runId: "smoke-test", summary: "Smoke test commit" });
console.log(`commit: ${sha} by ${bot.login}`);
await home.closeIssue(repo.full_name, issue.number, `Done in ${sha.slice(0, 7)}.`);
console.log("issue closed. ok: the harness can make a product home as the bot.");
