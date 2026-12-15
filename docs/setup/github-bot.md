# Setting up the harness's GitHub bot account

The harness creates each product's repository, its issues and its commits under **its own GitHub identity**, never Meaza's personal account (tutor rule; decision D18). This page is the step-by-step setup. It takes about 10 minutes.

You will end with two lines in `.env` on your laptop:

```
GITHUB_BOT_USER=the-bot-username
GITHUB_BOT_TOKEN=ghp_...
```

**Never paste the token into a chat, a screenshot, an issue or a commit.** It is a password.

---

## Part A. Create the bot account (about 5 minutes)

1. **Open a private browser window**, so you stay logged in to your own account in the normal window.
   - Chrome or Edge: `Ctrl + Shift + N`. Firefox: `Ctrl + Shift + P`.
2. Go to **https://github.com/signup**.
3. **Email.** GitHub needs an email that no other GitHub account uses. Two easy ways:
   - If you use Gmail, add `+harness` before the `@` of your own address (for example `yourname+harness@gmail.com`). Gmail delivers it to your normal inbox, but GitHub treats it as a new address.
   - Or create a new free email address.
4. **Password.** Make a new, strong one (not your personal GitHub password). Save it in your password manager or somewhere safe.
5. **Username.** Something that says it is a bot and whose it is, for example `meaza-harness-bot` or `meazatadele-factory-bot`. If it is taken, GitHub says so: add a number.
6. **Email preferences:** untick product updates. Click **Continue**.
7. **Puzzle:** solve the "verify you are human" puzzle.
8. **Code:** GitHub emails a code to the address from step 3. Type it in.
9. If GitHub asks questions about you (team size, what you will do): click **Skip personalization** at the bottom. If it asks for a plan: choose **Free**.
10. You should now see the empty GitHub home page, logged in as the bot.

## Part B. Make it clear this is a bot (about 1 minute)

1. Top right, click the round picture, then **Settings**.
2. In **Public profile**:
   - **Name:** `Meaza's delivery harness (bot)`
   - **Bio:** `Automation account: creates product repositories for the TRP2 Week 2 delivery harness. Operated by MeazaTadele.`
3. Click **Update profile** at the bottom.

Why: graders (and GitHub) can see at once that this account is automation run by you, not a second person.

## Part C. Create the token (about 3 minutes)

The token is what the harness uses instead of a password. Still in the private window, logged in as the **bot**:

1. Top right, the round picture, then **Settings**.
2. In the left menu, scroll to the very bottom: click **Developer settings**.
3. Left menu: **Personal access tokens**, then **Tokens (classic)**.
4. Click **Generate new token** (top right), then **Generate new token (classic)**.
   - If GitHub asks for the bot's password or a code: give it.
5. Fill in:
   - **Note:** `delivery-harness`
   - **Expiration:** **30 days** (it lasts past Saturday; after that it stops working by itself, which is safer).
   - **Select scopes:** tick **only `public_repo`** (it is inside the `repo` group: tick the single line `public_repo`, **not** the whole `repo` box).
     - `public_repo` lets the harness create public repositories, push commits and open issues on them, and nothing else.
6. Scroll down and click **Generate token**.
7. GitHub shows the token **once** (it starts with `ghp_`). Click the copy icon next to it.

## Part D. Put the token on your laptop (about 1 minute)

1. In VS Code, open the `.env` file in the `week-2_The-Verified-Delivery-Harness` folder (the one that already has `SIMHOURS_RELAY_KEY`).
2. Add two new lines at the bottom (no spaces around `=`, no quotes):

```
GITHUB_BOT_USER=the-bot-username
GITHUB_BOT_TOKEN=paste-the-token-here
```

3. Save the file (`Ctrl + S`).
4. Check that `.env` is not going to git. In the terminal:

```bash
git status
```

`.env` must **not** appear in the list. (It is in `.gitignore`, so it should not.)

## Part E. Check the token works (after you `git pull`)

```bash
git pull
```

```bash
node --env-file=.env scripts/check-github-bot.ts
```

It prints the bot's username and the token's scopes, and **never** prints the token. Expected:

```
GitHub bot: the-bot-username (id 123456789)
token scopes: public_repo
ok: the harness can create public repositories as this account
```

Send that output (it holds no secret).

## If something goes wrong

- **"Bad credentials"**: the token was copied wrong or has spaces. Make a new one (Part C) and replace the line in `.env`.
- **The scopes line does not say `public_repo`**: make a new token and tick `public_repo`.
- **Lost the token**: you cannot see it again. Make a new one; delete the old one on the same page.
- **The token leaked** (pasted or shown somewhere): on the tokens page click **Delete** next to it at once, then make a new one.
- **GitHub asks the bot to turn on two-factor authentication** later: follow its steps with an authenticator app on your phone.
