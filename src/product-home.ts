// The product home (brief item 3, D18): one GitHub repository per product, made by the harness's
// own bot account, with issues; every commit names its issue and the run that made it.
//
// The token is read from GITHUB_BOT_TOKEN and never written to disk: git receives it as an
// HTTP header for one command only (not in the remote URL, not in .git/config).
import { execFile } from "node:child_process";
import { promisify } from "node:util";

// git runs in the background with a time limit (gap G71): a synchronous git call stops the whole
// harness, relay included, so a slow push to GitHub would hold up live deliveries.
const run = promisify(execFile);
export async function gitAsync(dir: string, args: string[], env: Record<string, string> = {}, timeoutMs = 20_000): Promise<string> {
  const { stdout } = await run("git", args, { cwd: dir, encoding: "utf8", timeout: timeoutMs, env: { ...process.env, ...env } });
  return stdout.trim();
}
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export type Bot = { login: string; id: number };
export type HomeOptions = {
  token: string;
  apiBase?: string; // https://api.github.com (a fake one in tests)
  gitBase?: string; // https://github.com (a local folder in tests)
  userAgent?: string;
};

export class ProductHome {
  private api: string;
  private gitBase: string;
  private options: HomeOptions;
  constructor(options: HomeOptions) {
    this.options = options;
    this.api = options.apiBase ?? "https://api.github.com";
    this.gitBase = options.gitBase ?? "https://github.com";
  }

  private async call(method: string, path: string, body?: unknown): Promise<any> {
    const response = await fetch(`${this.api}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${this.options.token}`,
        accept: "application/vnd.github+json",
        "user-agent": this.options.userAgent ?? "delivery-harness",
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`GitHub ${method} ${path}: ${response.status} ${text.slice(0, 200)}`);
    return text ? JSON.parse(text) : null;
  }

  async bot(): Promise<Bot> {
    const user = await this.call("GET", "/user");
    return { login: user.login, id: user.id };
  }

  // Creates the repository, or reuses it when it already exists (a retried order must not fail).
  async ensureRepo(name: string, description: string): Promise<{ full_name: string; html_url: string; created: boolean }> {
    const bot = await this.bot();
    try {
      const repo = await this.call("GET", `/repos/${bot.login}/${name}`);
      return { full_name: repo.full_name, html_url: repo.html_url, created: false };
    } catch (error) {
      if (!/: 404 /.test((error as Error).message)) throw error;
    }
    const repo = await this.call("POST", "/user/repos", { name, description, private: false, has_issues: true, auto_init: false });
    return { full_name: repo.full_name, html_url: repo.html_url, created: true };
  }

  async openIssue(fullName: string, title: string, body: string): Promise<{ number: number; html_url: string }> {
    const issue = await this.call("POST", `/repos/${fullName}/issues`, { title, body });
    return { number: issue.number, html_url: issue.html_url };
  }

  async closeIssue(fullName: string, number: number, comment: string): Promise<void> {
    await this.call("POST", `/repos/${fullName}/issues/${number}/comments`, { body: comment });
    await this.call("PATCH", `/repos/${fullName}/issues/${number}`, { state: "closed" });
  }

  // Commits everything in the product folder as the bot and pushes it. The message names the
  // issue and the run (brief item 3). Returns the commit's full sha.
  // The push answers the branch the code went to. If GitHub refuses main because it holds another
  // run's history (practice run 7: P94 moved the old code aside, so the new run starts a new history
  // and GitHub answered "fetch first"), the code goes to a branch named after this run instead, and
  // nothing on GitHub is overwritten (P99, G82). Later releases of the same run follow on that branch.
  async commitAndPush(options: { dir: string; fullName: string; bot: Bot; issue: number; runId: string; summary: string; branch?: string; pushLater?: (push: Promise<string>) => void }): Promise<string> {
    const { dir } = options;
    const branch = options.branch ?? "main";
    const git = (args: string[], extra: string[] = [], env: Record<string, string> = {}, timeoutMs = 20_000) =>
      gitAsync(dir, [...extra, ...args], env, timeoutMs);
    if (!existsSync(join(dir, ".git"))) await git(["init", "-q", "-b", branch]);
    // What never goes into a product repository: saved answers, call logs, the build's scratch files.
    writeFileSync(join(dir, ".gitignore"), ["data/", "node_modules/", "FEEDBACK.md", ".env", ""].join("\n"));
    const author = [
      "-c", `user.name=${options.bot.login}`,
      "-c", `user.email=${options.bot.id}+${options.bot.login}@users.noreply.github.com`,
    ];
    await git(["add", "-A"]);
    const message = `${options.summary}\n\nIssue: #${options.issue}\nRun: ${options.runId}\nMade by the delivery harness.`;
    await git(["commit", "-q", "--allow-empty", "-m", message], author);
    const remote = `${this.gitBase}/${options.fullName}.git`;
    // The token travels as a header for this one push only, through git's environment settings
    // (not the command line, which other programs on the machine can see).
    const basic = Buffer.from(`${options.bot.login}:${this.options.token}`).toString("base64");
    const authEnv: Record<string, string> = this.gitBase.startsWith("https://")
      ? { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "http.extraHeader", GIT_CONFIG_VALUE_0: `Authorization: Basic ${basic}` }
      : {};
    const sha = await git(["rev-parse", "HEAD"]);
    // The push may be left for later (G69): a release reports itself live with the local commit's
    // id, and the push follows, so GitHub's speed never delays the switch.
    const pushTo = async (to: string) => {
      try {
        await git(["push", "-q", remote, `HEAD:refs/heads/${to}`], [], authEnv, 90_000);
      } catch (e) {
        if (isRefusedPush(e)) throw e; // another history is there: trying again changes nothing
        await git(["push", "-q", remote, `HEAD:refs/heads/${to}`], [], authEnv, 90_000); // one more try
      }
    };
    const push = async (): Promise<string> => {
      try {
        await pushTo(branch);
        return branch;
      } catch (e) {
        if (!isRefusedPush(e)) throw e;
        const runBranch = runBranchName(options.runId);
        await pushTo(runBranch);
        return runBranch;
      }
    };
    if (options.pushLater) {
      options.pushLater(push());
      return sha;
    }
    await push();
    return sha;
  }
}

// GitHub refused the push because the branch holds commits this history does not have.
export function isRefusedPush(e: unknown): boolean {
  return /\[rejected\]|fetch first|non-fast-forward/i.test(String((e as Error)?.message ?? e));
}

// "run-" and the run id's first 8 characters, e.g. "run-01a27f0b".
export function runBranchName(runId: string): string {
  return `run-${runId.replace(/[^A-Za-z0-9-]/g, "").slice(0, 8) || "unknown"}`;
}

// A repository name from the client's name, e.g. "Halden Trail" -> "halden-trail-app".
export function repoName(clientName: string, suffix = "app"): string {
  const slug = clientName.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return `${slug || "product"}-${suffix}`;
}
