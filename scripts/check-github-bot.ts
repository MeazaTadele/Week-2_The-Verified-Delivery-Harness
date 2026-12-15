// Checks the harness's GitHub bot token (docs/setup/github-bot.md, Part E).
// Prints the account and the token's scopes. Never prints the token.
// Run: node --env-file=.env scripts/check-github-bot.ts

const token = process.env.GITHUB_BOT_TOKEN;
const expectedUser = process.env.GITHUB_BOT_USER;
if (!token) {
  console.error("GITHUB_BOT_TOKEN is not set in .env (see docs/setup/github-bot.md, Part D).");
  process.exit(1);
}
const response = await fetch("https://api.github.com/user", {
  headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "delivery-harness" },
});
if (!response.ok) {
  console.error(`GitHub answered ${response.status}: ${(await response.text()).slice(0, 200)}`);
  process.exit(1);
}
const user = (await response.json()) as { login: string; id: number };
const scopes = response.headers.get("x-oauth-scopes") ?? "(none listed: a fine-grained token?)";
console.log(`GitHub bot: ${user.login} (id ${user.id})`);
console.log(`token scopes: ${scopes}`);
if (expectedUser && expectedUser.toLowerCase() !== user.login.toLowerCase()) console.log(`warning: GITHUB_BOT_USER says ${expectedUser}, but the token belongs to ${user.login}`);
console.log(/\b(public_repo|repo)\b/.test(scopes) ? "ok: the harness can create public repositories as this account" : "problem: the token needs the public_repo scope");
