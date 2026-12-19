# Decisions

Every decision in this project is Meaza's. Each entry says what was chosen, the options that were on the table, and why. Open decisions are listed at the end and are not decided until they move up here.

## D1. Who writes the product apps (15 Dec 2026)

**Chosen:** the harness's coding agents write the apps, including Halden Trail for the Wednesday interim.

**Options:** (A) a model answers each delivery directly; (B) we write the refund app ourselves, with rules in code and a model for judgement; (C) the harness's agents write the app.

**Why:** the point of the week is a harness that builds apps; an app written by hand would not count as built by the harness. The app's shape is the same either way: rules in code for routine cases, a model only where judgement is needed (reading what the customer wants).

**Risk accepted:** C is the most work before the interim deadline (Wednesday 20:00 UTC).

**Confirmed again (15 Dec 2026, after the staff's announcement):** the staff said a model answering each delivery directly is allowed on Wednesday and can still score 5 on Results, and that the harness must build the Halden Trail repository before the final submission either way. Meaza kept C. Her words: "Agents build it".

## D2. Language (15 Dec 2026)

**Chosen:** TypeScript on Node, the same as Week 1.

**Options:** TypeScript/Node or Python.

## D3. Repository (15 Dec 2026)

**Chosen:** a separate repository for Week 2: `MeazaTadele/Week-2_The-Verified-Delivery-Harness`.

**Options:** a new repository, or a folder in the Week 1 repository.

## D4. Where the harness runs (15 Dec 2026)

**Chosen:** Meaza's own laptop, reached by Sim Hours through an https tunnel. Test the tunnel early.

**Options:** a free cloud machine (Oracle Cloud Always Free looked like the only always-on free option: needs card verification, free capacity is often unavailable, and all setup is ours); Render's free tier (sleeps after 15 minutes idle and takes about a minute to wake, too slow for a 5-second `describe`); laptop with a tunnel.

**Why:** the least setup before the interim. The sandbox run (Final 2) runs on Sim Hours' own machines, so hosting only matters for the interim and Friday runs.

**Risk accepted:** the laptop must stay on and online for a whole run.

## D5. How each product version runs (15 Dec 2026)

**Chosen:** one Node process per released version, each on its own port, so the old and new versions can run side by side during a change. Each app process gets only the access it needs.

**Options:** a process per version, or a Docker container per version.

**Why:** satisfies the deployment rubric (routing by version, repeats handled, switch keeps serving, each delivery tagged with its version), and probably fits the Final 2 sandbox better, where Docker inside a container may not be allowed (not verified).

**Condition Meaza set:** the app must have access only to what it needs. For example: no harness keys, no model keys it does not use, no access to the hidden checks.

## D6. The harness's own identity on GitHub (15 Dec 2026)

**Chosen:** a GitHub App installed on a free GitHub organization that Meaza creates. The harness creates product repositories, issues and commits as that App.

**Options:** a GitHub App on an organization, or a second "bot" GitHub account.

**Why:** the brief's own example; repositories and issues show clearly as made by the harness (the "Build and traceability" row gives a 1 if a person made them); tokens are short-lived and limited. An organization because community reports say a GitHub App cannot create repositories in a personal account (reports disagree; not verified, to be tested).

## D7. How stages are routed (15 Dec 2026)

**Chosen:** a simple routing table: each stage (discovery, examiner, analyse, plan, implement, evaluate) is given a coding agent and a model, with a reason for each line. When the ledger shows a problem, one line changes and the change is recorded with its reason and measured effect.

**Options:** a simple per-stage table; the Week 1 plugin as it is (only if the coding agent is Pi); an improved Week 1 router (step down early, cheap helpers, no switch back to Gemini after another provider's tool calls, and learning from the gate's pass or fail).

**Why:** quickest way to get the whole path working for the interim; fully meets the "Routing and cost" row, which asks for each routing change with a reason and a measured effect. Improving the Week 1 router stays possible later.

## D8. When the checks are written (15 Dec 2026)

**Chosen:** after discovery has produced the mold and before the builder writes any code. The harness hands an examiner model, separate from the builder, everything it needs to write the checks. On a change order, the examiner updates the checks from the changed mold before the builder builds the change.

**Meaza's preference for the examiner:** a GPT model, so it differs from the builder. Which one is still open (see below).

## D9. The examiner's model (15 Dec 2026)

**Chosen:** a free GPT model on Groq: OpenAI's open-weight `gpt-oss` family. On 15 Dec 2026 Groq listed `openai/gpt-oss-120b` and `openai/gpt-oss-20b`; OpenRouter listed the same models but no free variant.

**Meaza's words:** "whichever is free, either groq or gpt". `gpt-oss` on Groq is both.

**Size chosen (15 Dec 2026, later the same day): `gpt-oss-120b`.** Meaza's words: "lets use the 120b one". Evidence she had: in the examiner trial (`records/examiner-trial/`), 120b got more checks right on the correct app in 2 of 3 runs, and took about 8-10 s per call against about 6 s for 20b.

**Groq's free-tier limits (measured 15 Dec 2026 from Groq's own response headers):** 100 requests a day and 8,000 tokens a minute, per model. See gap G18.

## D10. What form the checks take (15 Dec 2026)

**Chosen:** both. The examiner writes each check as data (a case: the starting situation, the delivery, and the expected end state of the world). The harness's own code, not a model, then turns each data case into an executable test.

**Options:** checks as data run by our own gate runner; checks as code written by the examiner; or both (data, turned into code by our generator).

**Why:** the data is easy to read and explain in the interview, and the code is generated by a program we wrote and can explain, so no model-written code runs on the laptop. Money cases can be repeated several times (pass^k).

## D11. Models: free tiers only (15 Dec 2026)

**Chosen:** every model the harness uses comes from a free tier: Groq (gpt-oss-120b for the examiner), Google Gemini 3.5 Flash-Lite, and NVIDIA's free Nemotron models. No paid credits.

**Meaza's words:** "we must use all free tier models groq is ok also gemini 3.5 light has 500 requests per day there also the nvidia nemotron model, we can do this, we must do this with free tier".

**What is known about the limits (15 Dec 2026):** Groq: 100 requests a day and 8,000 tokens a minute per model (measured). Gemini 3.5 Flash-Lite: 500 calls a day per project (Meaza's Week 1 figure; third-party sources disagree, so her AI Studio page is the authority). NVIDIA: no limit headers returned; a call to Nemotron 3 Ultra answered. In Week 1 NVIDIA's free queue sometimes filled up.

**Still open:** which model does which stage (discovery, analyse, plan, implement, evaluate). A coding agent makes many calls per build, so the stages will likely need to be spread across the three providers.

**Confirmed by the program staff (15 Dec announcement):** in the Halden Trail and Friday runs Sim Hours gives no model, so our own free-tier keys are used, and cost per delivery is not scored there. **Still to handle:** the sandbox run (Final 2) requires model calls to go through Sim Hours' own model service (`SIMHOURS_MODEL_*`) within its budget. That service is given by Sim Hours, not paid by Meaza, but it is not one of these free tiers, so the stage table will need a setting for it.

## D12. The coding agent: Pi (15 Dec 2026)

**Chosen:** Pi, the same coding agent as Week 1. The Week 1 routing plugin may be added inside it later (still optional, Meaza's choice).

**Meaza's words:** "lets use pi bc i might use my week one plugin here as well".

**Options she had:** OpenCode (most ready to run from a script, very active, new to her), Pi (she knows it from Week 1; has a print/JSON mode and an SDK), Aider (built for a person approving each step; weakest fit).

**Known from Week 1 (worth remembering):** Pi never retries a Gemini 429 whose message contains "billing" (observed 8 Dec 2026), so the harness must handle that refusal itself. In Week 1 Pi ran only inside a container; how the harness runs it is still to design. Which Pi version to pin is open (Week 1's pinned version would keep the plugin compatible).

## D13. How the gate treats the examiner's checks (15 Dec 2026)

**Chosen:** test the examiner's checks on worked examples whose answers are known, drop the ones that disagree, and Meaza reads and approves every check that moves money before it can gate. Every remaining check blocks a release if it fails.

**Meaza's words:** "Use that gate rule" (after asking for a recommendation: "idk what do you recommed").

**Options she had:** (a) test checks on worked examples first, then all block; (b) Meaza approves every check; (c) wording checks only warn, money and approval checks block. The recommendation combined (a) with her reading the money checks.

**Why:** the examiner trial showed many examiner checks are wrong as written; testing them on known answers catches that with facts, and the riskiest checks get a person's eyes (the brief asks which checks a person should read).

**Where it stops holding:** Friday's client may give few worked examples, so the quiz catches less and Meaza's reading matters more. Meaza must be available to approve money checks before a release.

## D14. Two more ways to check the checks: agreement and mutation (15 Dec 2026)

**Chosen:** add both to D13. (1) **Agreement:** a check is trusted only if independent answers from the examiner agree with it. (2) **Mutation as a filter:** planted bugs are used not only to measure the checks but to find checks that protect nothing.

**Meaza's words:** "lets definitly do agreement and mutation, even the brief states mutation".

**Why (research, 15 Dec 2026):** both are how others handle checks written by a model. Agreement comes from CodeT (Chen et al. 2022, arXiv 2207.10397) and ConVerTest (2026, arXiv 2602.10522), which uses agreement as a gate for generated tests. Mutation as a filter comes from Meta's ACH (Foster et al. 2025, arXiv 2501.12862), which keeps generated tests that catch planted bugs; the brief also asks for a record of which planted bugs the checks caught. The examiner trial showed the same model giving different, wrong checks from one run to the next, which agreement is meant to catch.

**How each works:** proposals P19 and P20 below, to confirm.

## D15. How the harness connects to Sim Hours: Relay (15 Dec 2026)

**Chosen:** the Relay transport. The harness on Meaza's laptop connects out to Sim Hours (`/api/mcp/relay`, with the relay key) and loops: ask for the next item, acknowledge it, handle it (a tool call, a health check, a webhook or a probe), reply. No public address and no tunnel.

**Meaza's words:** "Relay transport".

**Options she had:** Relay (recommended by Sim Hours for laptops; no tunnel, no changing address; new code for the loop) or HTTPS behind a tunnel (the front door already speaks it; needs a tunnel program, and a quick tunnel's address changes on every restart).

**What this changes:** replaces the tunnel part of D4 (the harness still runs on the laptop). Over the relay nothing is signed with Standard Webhooks; the relay key authenticates. The HTTPS front door and its signature checker stay in the code (the signature method is still used for the app's webhooks, and HTTPS stays a fallback). Over relay, `mark_build_complete` omits `webhook_url` and `endpoints`, and webhooks arrive as relay items of kind `webhook`.

## Inputs from the tutors (14–15 Dec 2026)

The Lead Tutor's answers in Slack are saved in `docs/brief/clarifications.md`. Facts in them that bound our choices:

- A new harness repository is expected; reusing the Week 1 plugin is optional (fits D3 and D7).
- The front door must be at a public https address; a laptop behind Cloudflare Tunnel or ngrok is fine (fits D4).
- Calls to the front door are signed with Standard Webhooks; no bearer token. MCP over Streamable HTTP.
- Harness registration, the contract check, the Halden Trail scenario and the full contract with JSON schemas are not released yet. The Halden Trail worked example will change; hold off building the $8 label, the exchange and replacement steps and the holiday window.

## Proposed while building the front door (15 Dec 2026): not yet confirmed by Meaza

These were needed to write working code. Each is a proposal until Meaza confirms or changes it.

- **P1. Libraries.** The official MCP TypeScript SDK 1.32.2 for the server; zod 4.6.7 for tool inputs; the official `standardwebhooks` 1.4.2 only in tests, to prove our own signature check agrees with the standard. Pinned to exact versions. Alternative: write the MCP protocol handling ourselves (much more code to explain).
- **P2. Our own signature check** (`src/signature.ts`, about 40 lines) rather than the library in the server, so every line can be explained.
- **P3. A failed delivery is not final.** If there is no live version, or the app fails or is too slow, the answer is logged but not kept as "the first result", so Sim Hours' retry with the same `request_id` gets a fresh try. Alternative: keep every first answer, even a failure (the retry would then get the failure back).
- **P4. A repeated `webhook-id` gets HTTP 409** and is not processed, as the tutor said. See gap G5 in `CLAIMS.md`: a question for the tutors.
  - **Superseded (15 Dec 2026).** The published contract says a repeated `webhook-id` must *return the first result*. The front door now answers it normally: the tools are idempotent on `order_id` and `request_id`, so the retry gets the same answer and nothing happens twice. A test covers this (`test/front-door.test.ts`).
- **P5. Provisional app interface:** the front door passes a delivery to an app version as `POST {url}/deliver` with JSON. Until the tutors publish the app's webhooks and health checks.
- **P6. Small defaults:** a new product's id is `product-<order_id>`; port 8787; the data folder `runtime/` (not committed, since orders hold the world's tokens).

## Proposed while Meaza was away (15 Dec 2026): not yet confirmed by Meaza

Meaza asked for the parts already decided to be built while she was away, with every choice marked as a proposal. Each can be changed.

- **P7. App contract.** An app version is a folder with `package.json` (`main` names the file to run). It must answer `GET /health` and `POST /deliver`. It gets only these settings: `PORT`, `APP_DATA_DIR`, `NODE_ENV`, and what the harness passes (the world's address and token). Alternative: let each app choose its own shape (harder to deploy and check).
- **P8. Release order.** Start the new version, wait until `/health` answers, switch traffic to it, then let the old version finish what it has (up to a time limit) and stop it. Alternative: stop the old one first (simpler, but deliveries are refused during the gap).
- **P9. A practice world of our own** (`src/practice-world/`, made-up client "Copperleaf Books") so every part can be tested before Sim Hours opens. It is never used for scoring and is not Halden Trail. Alternative: wait for Sim Hours.
- **P10. Check-case format** (`src/checks/case.ts`): fixtures, steps, expect (tool, matching arguments, how many times). Amounts match to the cent; text matches with "contains".
- **P11. Gate rule.** Release only if every check passes. Rules with no check are listed in the gate record but do not block. Alternative: also block when a rule has no check.
- **P12. Money checks run 3 times** (pass^k with k = 3). Alternative: another k.
- **P13. Mutation testing.** Operators: `>` ↔ `>=`, `<` ↔ `<=`, `===` → `!==`, `&&` → `||`, a number n → n+1. A mutant that does not even start counts as caught, and is labelled "did not start". Alternative: other operators, more mutants.
- **P14. Budget guard.** A spending limit per run and a kill switch (a `KILL` file in the run's data folder stops all work). The limit's size is not chosen.
- **P15. Records folders.** The ledger in `ledger/<product>.jsonl`, discovery conversations in `conversations/<product>.jsonl`, gate and mutation records in `records/`. The checks store's place is still open.
- **P16. Discovery limit.** At most the brief's 60 questions per order; the harness can stop earlier. Every mold item cites an answer, the request, or is marked **DEFAULT** with its reason; a mold that cites a question never asked is refused.
- **P17. Examiner guidance.** The examiner is told the full shape of a check, the meaning of each status, to match only what the rules decide, to never match an idempotency key, and to never expect a read call. If it still matches an idempotency key, the harness removes that match and records that it did.

## Proposed while building D13 (15 Dec 2026): not yet confirmed by Meaza

- **P18. How "testing a check on a worked example" works** (`src/check-review.ts`). There is no correct app to run the checks against, so the examiner is quizzed instead: it gets each worked example's situation without the answer and says what the app must do; the harness compares that with the known answer (amounts to the cent). Where it gets an example wrong, its other checks on that example's rules are dropped, with the reason recorded. The worked examples are added as checks. A money check's approval is tied to a fingerprint of its exact text, so a changed check needs approving again; the gate lists the checks still waiting. Alternative: compare each examiner check directly with the example covering the same situation (harder: two checks rarely describe exactly the same situation).

## Proposed for D14 (15 Dec 2026): not yet confirmed by Meaza

- **P19. Agreement, in practice.** For every examiner check, the examiner is asked twice more, independently, what the app must do in that check's situation (the situation only, never the check's answer), in one call per round, so 2 extra Groq calls per mold. A check is kept when at least 2 of the 3 answers (its own and the two new ones) agree on every action it names, amounts to the cent. A check that fails this is dropped with the reason recorded. Alternative: 3 fully separate examiner runs, keeping checks that appear in several runs (harder: separate runs rarely write the same situation twice).
- **P20. Mutation as a filter, in practice.** After the gate passes a version, the harness plants bugs in a copy of it and records which checks caught which bug. A check that caught none is **flagged** on Meaza's review sheet, not dropped, because a rule the planted bugs never touched can still need its check. Alternative: drop such checks.

## Later, if time allows (Meaza, 15 Dec 2026)

- **Full CodeT / ConVerTest agreement:** generate several app versions as well as several check sets, run every check on every version, and trust the checks and versions that agree with each other the most. Stronger than P19, but it means building the app several times, which the free tiers may not allow.

- **P21. Relay code reads several possible shapes for an inbox item** (the tool name under `tool`, `name`, `call.name` or `request.params.name`; arguments under `arguments`, `args`, `call.arguments` or `request.params.arguments`). The contract page does not show an item's fields, and the relay refuses any call without a key, so the format could not be seen before registration. Every item is logged raw so the code can be fixed to the real format after the first connection. See G23.
- **P22. The relay runs 2 polls at a time** (the contract allows up to 4), and caches each reply by `message_id`, so an item offered again after 30 s gets the same reply without running the tool twice.
- **P23. Pi is run with a fence extension (`pi/fence.ts`), not under Node's `--permission` mode.** Pi 1.8.0 refuses to start under `--permission` (it looks for `.agents/skills` in parent folders). The fence blocks any read, edit or write outside the product folder, any edit to the template's own files, and any tool other than read, edit, write and `world_read`. Pi also starts with no extensions, skills, MCP servers or context files of its own. This is a guard inside Pi, not an operating-system wall (G28).
- **P24. After a blocked gate, the builder is told only which rules failed** (`src/feedback.ts`), never the check's situation, expected result or observed calls. Telling it more would show it the holdout and let it code to the check instead of the rule ("agents learn the checks"). The cost: the agent gets less help to fix a miss. The trial can also run a "full" level to measure that cost; the pipeline does not use it.
- **P25. Up to 3 build attempts per release** (build → gate → feedback → build). Stops early when every model in the chain is busy.
- **P26. A judgement service in the harness (`src/judge.ts`).** The app asks it questions that need reading a customer's words (for example "is this a damage report?") and gets back one of the options it offered. The app never calls a model directly and holds no model key; the judge treats the customer's text as data and only returns one listed option. It uses the Gemini chain (3.5 then 3.1 Flash-Lite), and each answer is logged with its tokens for the ledger.
- **P29 (now D19). A practice run before the gate.** After each build the harness starts the app and sends it a few sample deliveries on the practice copy, then shows the builder each answer, any crash, and every world call the app made with the world's real reply (`src/practice-run.ts`). A crash or failed call goes straight back to the builder without running the gate. The sample data is not any check's situation (`test/fixtures/copperleaf-practice.json`), so the builder still never sees the checks. The template now logs every world call with its request id (`calls.jsonl` in the version's data folder) to make this possible.
- **P30 (now D19). Keep the best attempt** (`src/build-loop.ts`). The attempt that passed the most checks is saved; a worse later attempt is replaced by it before the next try, the feedback then describes that best version, and the loop ends with the best version in the folder.
- **P31. The judge waits and retries when every model is busy** (2 s, then 6 s), within a 35-second budget so the app still answers inside the delivery deadline. Each model call also has its own short timeout (10 s for each Gemini model, 12 s for NVIDIA): in the fifth trial run one slow judgement went past the app's 45-second limit and crashed a correct delivery. In the trial a correct app lost a check twice because both Flash-Lite models were busy for a moment. For the trial, NVIDIA Nemotron 3.5 Lightning is the judge's last link (one test judgement took 5.5 s and was right); the judge's models are still an open decision.
- **P32. A declined request is answered `handled`, not `rejected`** (written into the template's `AGENTS.md`). My reading of the contract: `deferred` is "accepted and waiting", so `rejected` is for a delivery the app cannot process at all, and a polite refusal is finished work. **Not confirmed by Sim Hours** (G33).
- **P33. The product home** (`src/product-home.ts`). One public repository per product under `meaza-harness-bot`, named from the client's name (for example `halden-trail-app`), reused if it already exists so a retried order does not fail. Each release gets an issue; the commit is authored by the bot and its message ends with `Issue: #<n>` and `Run: <run id>`; the issue is closed with the commit. The repository holds the template, `product.ts`, the mold and the tool notes, never the app's saved answers, call logs or the builder's feedback. The token reaches git only as an environment setting for one push: never in the remote address, `.git/config` or the command line. Tested against a fake GitHub; `scripts/try-product-home.ts` is the one real test, run on the laptop.
- **P28. On a 429 rate limit, wait about a minute and retry the same model once** before moving down the chain. In the trial both Flash-Lite models answered 429 "exceeded your current quota" in the middle of a build, and both answered again a few minutes later, so it was a per-minute limit, not the day's allowance. A 503 "high demand" still moves on at once.
- **P27. A `world_read` tool for the building agent.** It can call only the world's reading tools (names with get, search, find, list or read, and never anything that takes an `idempotency_key`) on the practice copy, so the agent sees real field names instead of guessing them. The first build without it guessed `delivered_at` and `amount` and crashed.

## Builder trial: which free models can write app code (15 Dec 2026)

Information for the open decision on models per stage, **not a decision**. Script: `scripts/builder-trial.ts`; records: `records/builder-trial/`; this table is printed by `scripts/summarise-builder-trial.ts`.

**The task:** every model got the same request: write `decide.ts`, a refund-decision function from seven Halden-style rules (R1-R5, R8, R10), and hand it back through a `write_file` tool call, the way a coding agent edits files. The code was then run against 12 hidden cases (the brief's E1-E5 and E7, plus edges: day 30, day 31, day 61, $250 exactly, a defective final-sale item, shipping not refunded). 2 calls per model, at about 13:45-13:56 UTC.

| Provider | Model | Calls | Came back with code | All 12 cases right | Cases right per graded call | Seconds per graded call | Other outcomes |
|---|---|---|---|---|---|---|---|
| nvidia | nvidia/nemotron-3-ultra-550b-a55b | 2 | 1 | 0 | 11 | 113 | network_or_timeout |
| nvidia | nvidia/nemotron-3.5-lightning-30b-a3b | 2 | 2 | 1 | 4, 12 | 53.1, 21.3 | - |
| nvidia | moonshotai/kimi-k3.1-pro | 2 | 1 | 1 | 12 | 126.6 | http_error 503 |
| nvidia | z-ai/glm-5.3-flash | 2 | 0 | 0 | - | - | network_or_timeout; network_or_timeout |
| nvidia | minimaxai/minimax-m3.1-flash | 2 | 0 | 0 | - | - | network_or_timeout; network_or_timeout |
| groq | qwen/qwen3.8-27b | 2 | 2 | 1 | 2, 12 | 3.2, 4.5 | - |
| openrouter | z-ai/glm-5.3:free | 2 | 0 | 0 | - | - | http_error 429; http_error 429 |
| opencode-zen | deepseek-v4.1-flash-free | 2 | 0 | 0 | - | - | http_error 429; http_error 429 |
| opencode-zen | mimo-v2.6-flash-free | 2 | 0 | 0 | - | - | http_error 429; http_error 429 |
| opencode-zen | big-pickle | 2 | 0 | 0 | - | - | http_error 429; http_error 429 |
| gemini | gemini-3.5-flash-lite | 4 | 3 | 3 | 12, 12, 12 | 13.5, 2.8, 5.1 | http_error 503 |
| gemini | gemini-3.5-flash | 4 | 4 | 4 | 12, 12, 12, 12 | 107.9, 13, 21.1, 20.8 | - |
| gemini | gemini-3.8-flash | 4 | 0 | 0 | - | - | http_error 503; network_or_timeout; http_error 503; network_or_timeout |
| gemini | gemini-3.1-flash-lite | 2 | 2 | 2 | 12, 12 | 3.2, 1.6 | - |
| gemini | gemini-3-flash-preview | 2 | 1 | 1 | 12 | 19.6 | no_code 200 |
| gemini | gemini-3.6-flash | 2 | 1 | 1 | 12 | 18.5 | network_or_timeout |
| gemini | gemini-4-hydrogen | 2 | 1 | 1 | 12 | 11.4 | http_error 503 |

**Second round, Gemini only (15 Dec, about 14:30 UTC):** every Gemini text model was first called once with "reply ok". Answered: 3.5 Flash-Lite, 3.1 Flash-Lite, 3 Flash preview, 3.6 Flash, 4 Hydrogen, and the alias flash-lite-latest. Busy (503 "high demand"): flash-latest, 3.7 Flash, 3.8 Flash. Refused for quota (429; the free tier likely gives these 0 calls): pro-latest, 3.1 Pro preview, 4 Carbon, 4 Neon. Not offered to new users (404): 2.5 Pro, 2.5 Flash, 2.5 Flash-Lite, 4 Argon. The models that answered then took the coding trial (rows above, 2 more calls each).

**Gemini daily limits:** Google's rate-limit page no longer prints the free tier per model; it says to look in AI Studio after logging in, and limits count per project, resetting at midnight Pacific time. Other sites report about 500 calls a day for Flash-Lite and about 20 for Flash, and 0 for Pro; they disagree and are not Google's own figures. Meaza can read her project's exact numbers in AI Studio.

**What it shows:**
- Every Gemini answer that came back with code got all 12 cases right (all Gemini rows). Gemini's problem is not wrong code but busy servers: even 3.5 Flash-Lite answered 503 once.
- Only Gemini 3.5 Flash-Lite and Gemini 3.5 Flash got all 12 cases right on every call. Flash-Lite was also fast (2.8 s and 13.5 s).
- Nemotron 3.5 Lightning and Groq's qwen3.8-27b each got 12/12 once and far fewer (4 and 2) once: the same model, same task, very different code. This is why the gate must run the checks on every build and send failures back for another try.
- Nemotron 3 Ultra and Kimi K3.1 answered well when they answered, but slowly (113-127 s) or not at all (timeout, 503 "queue full").
- GLM 5.3, MiniMax M3.1 and Gemini 3.8 Flash did not answer in time or were overloaded. OpenRouter's free GLM and OpenCode Zen's free models refused with 429 (free limit reached): not usable here.

**Why the two weaker answers failed** (from the code they returned, read by hand on 15 Dec):
- **qwen3.8-27b, call 1 (2/12):** an unfinished file. It wrote the day-counting helper, then a `decide` that ignores every rule and always returns `decline`. The 2 cases it "passed" were the two whose right answer is decline. It looks finished at a glance; only running the cases shows it is empty.
- **Nemotron 3.5 Lightning, call 1 (4/12):** the rules were right, but one name was wrong. The last line returns `needs_approval`, a name that does not exist (the variable is `needsApproval`), so the code crashes on every refund and credit path. The 4 cases that passed (defective, final sale, gift, defective final sale) return earlier, before that line.
- Both are the kind of mistake the gate catches by running checks, and the crash message would tell a second try exactly what to fix.

**Limits of this trial:** one small function, not a whole app; 2 calls per model; one time of day (busy queues change by the hour); Gemini was called through Google's own endpoint because the cloud session's proxy adds the key only there. It says which models can write correct rule code, not how many calls a full build needs.

## D16. Apps start from a generic template; the agent writes the product logic (15 Dec 2026)

**Meaza's choice:** "i accept the template", with the condition that it must not lower quality.

**What it means:** each product repository starts from a template the harness provides: the parts every app needs (receive a delivery, call the world's tools, never act twice on a repeat, handle approval webhooks, retry when a service is down). The coding agent writes everything specific to the client from the mold: the rules, the decisions and the replies.

**Conditions that keep quality (from the discussion):**
1. The template is generic: nothing refund-specific, because Friday's app is different (scheduled jobs, other services).
2. The checks test the whole app's behaviour, template included, not only the agent's part.
3. `CLAIMS.md` says plainly which parts come from the template (harness code) and which the agent wrote.

**Why:** the plumbing is graded hardest (exactly once, availability, safety) and is easy to get subtly wrong; written once and tested, it is the same in every build. It also needs far fewer free model calls per build (an estimate, not measured).

## D17. The builder uses a chain of Gemini models (15 Dec 2026)

**Meaza's choice:** "Use the Gemini chain".

**What it means:** the stage that writes app code (implement) tries, in order:
1. Gemini 3.5 Flash-Lite
2. Gemini 3.1 Flash-Lite, if the first is busy (503) or out of quota (429)
3. Gemini 3.5 Flash, if both Lite models are unavailable
4. NVIDIA Nemotron 3.5 Lightning, only as a last resort

**Why (evidence: `records/builder-trial/`, summary above):** every Gemini answer that came back with code got all 12 hidden cases right; Groq qwen and NVIDIA Lightning were wrong on one of two calls each. Gemini's weakness is busy servers, so the chain moves to the next model instead of waiting. Each model is believed to have its own daily allowance (per model, per project), so the chain also spreads the load; this is from outside sources, not confirmed.

**Where it stops holding:** the trial tested one small function, not a whole app; the free daily numbers are not published by Google (Meaza can read hers in AI Studio); Pi does not retry Gemini's "billing" 429 (Week 1), so the harness itself must move to the next model. Every build still goes through the gate, so a wrong answer from any model is caught.

**Still open:** which models the discovery, analyse and plan stages use (see Open decisions).

## D18. The harness's GitHub identity is a bot account (15 Dec 2026)

**Meaza's choice:** a separate bot account with its own token (she asked for the recommendation and the setup steps). Replaces the GitHub App in D6 for this week.

**Why:** both options prove the repositories and commits were made by the harness, not by Meaza. The bot account takes about 10 minutes and needs almost no extra code; a GitHub App needs an organization, a private key and token-signing code to build, test and explain, with the interim due 16 Dec 20:00 UTC.
- **P34. Some checks are shown to the builder as practice samples** (`splitVisible` in `src/examiner.ts`). About 30% of the checks, never a money check, and only where every rule still keeps a hidden check. The practice run (D19) sends these and shows the builder what its app did; the gate uses only the hidden ones.
- **P35. Discovery and the mold writer use the builders' Gemini chain** (3.5 Flash-Lite, 3.1 Flash-Lite, 3.5 Flash, then NVIDIA Lightning; `src/harness.ts`). Models for discovery were still open (D11). Why: Flash-Lite answered discovery in about 45 s in the pipeline trial, and the chain moves on when a model is busy.
- **P36. The examiner falls back when Groq refuses** (`src/harness.ts`): gpt-oss-120b on Groq (D9), then NVIDIA Nemotron 3 Ultra, then Gemini 3.5 Flash. Why: Groq's free tier allows 8,000 tokens a minute (G18), and Halden's tool list may be larger than that. Where it stops holding: the last link is the same family as the builders, so its checks are less of a second opinion (G37).
- **P37. Whether a check moves money is also decided in code** (`isMoneyCheck` in `src/examiner.ts`). A check is money when the examiner says so, or when it expects or forbids a call to a tool that moves money or asks for an approval, or a call with an amount. Why: in the pipeline trial the examiner marked an approval check "not money", so it would have been shown to the builder and skipped Meaza's reading.
- **P38. How the pipeline runs an order** (`src/pipeline.ts`, `src/harness.ts`):
  - orders for the same product run one after another, so a change order waits for the build before it;
  - the builder reads a stand-in world seeded only with the visible samples; the app under test uses a second stand-in that the builder never reaches;
  - money checks wait up to 30 minutes for Meaza's approval (`npm run approve -- <product>`); an approval holds while the check's text is unchanged, so after a change order only new or changed money checks wait;
  - up to 4 build attempts per order;
  - the released code is copied to `runtime/releases/<product>/<version>/` and started from there, so a later build never touches the running version;
  - without the bot's token the release is committed locally, because `report_change_live` refuses a call without `commit_sha` (found by `test/pipeline.test.ts`);
  - the first release is `1.0.0`, each change adds one to the middle number (`1.1.0`, `1.2.0`);
  - the relay handles up to 32 items side by side, so a slow delivery does not hold up a burst.
- **P40. The examiner also writes 3 practice samples** (`src/examiner.ts`), separate situations from every check, shown to the builder (world_read and the practice run) and never used by the gate. Why: on a refund desk nearly every check moves money, so none could be shown (P34, P37); in the second pipeline trial the builder had no sample at all, misread the ticket data, and passed 0 of 7 checks (C9). The examiner is also told that a repeated event changes nothing a second time: one of its checks expected a status to be set twice.
- **P41. A model still out of quota after the 65-second wait is skipped for 30 minutes** (`src/builder.ts`). Why: in the third pipeline trial Gemini 3.5 Flash-Lite had used its quota for the day, and every build attempt lost 65 s waiting for it before moving on. The skip is kept in memory only.
- **P42. A check or sample that gives no answer for any reading tool is rejected** (`src/examiner.ts`), with the reason recorded in `examiner-output.json`. Why: in the third pipeline trial two of the examiner's practice samples had no data at all, so the app's first read failed and the build "crashed" on the samples, not on its own mistakes.
- **P43. Every id a delivery names must have world data, and the examiner gets one second try** (`unreadableIds` and `examine` in `src/examiner.ts`). If a reading tool takes an id the delivery carries (for example `ticket_id`), the check's fixtures must answer that tool for that id, or the check is rejected with the reason. If more than half of the examiner's checks and samples are rejected, or no sample survives, it is asked once more with the reasons, and the better answer is kept. Why: in the fourth pipeline trial every check gave the order but not the ticket, so every app failed on its first read (0/6), whatever its code.
- **P44. A check may demand only what the mold states** (`stripUnstated` in `src/examiner.ts`). A text or a fixed word in a check's match (a reply wording, a channel, a status) that appears neither in the mold nor in the check's own data is removed from the match, and the removal is recorded in `examiner-output.json`. Numbers and ids stay. The examiner is also told not to demand anything the mold does not state. Why: in the fifth pipeline trial checks demanded the reply "refund processed" and the channel "finance", which nobody said, and failed every build. Where it stops holding: a check can still expect a call that no rule asks for (for example a reply on a successful refund); only the words inside it are removed.
- **P45. Qwen4 35B (NVIDIA free tier) goes first for building, discovery and the judge** (`src/builder.ts`, `src/harness.ts`, `pi/models.json`), following D21. Builder trial on 15 Dec evening (`records/builder-trial/`): Qwen4 35B 12/12 twice, about 7 s; Kimi K3.1 Pro 12/12 twice, 78-107 s; Step-5 preview 12/12 twice, 83-88 s; MiniMax M3.1 Flash 12/12 twice, 116-147 s; Laguna XS 2.1 10 and 11 of 12; Nemotron Lightning 4 and 12; GLM-5.3 Flash timed out. New builder order: Qwen4, Gemini 3.5 Flash-Lite, Gemini 3.1 Flash-Lite, Kimi K3.1 Pro, Gemini 3.5 Flash, Nemotron Lightning. `BUILDER_CHAIN` in `.env` can change the order without a code change. The examiner stays gpt-oss-120b (D9), a different family from Qwen. Where it stops holding: one small function, two tries each; NVIDIA's free limits are not published.
- **P48. A "request too large" or "failed to generate JSON" refusal moves the model chain on** (`chain` in `src/llm.ts`). Why: in pipeline trial 9 Groq refused the examiner's 12,400-token request (its free tier allows 8,000 tokens a minute for gpt-oss-120b) with HTTP 413, and in trial 10 it answered HTTP 400 "Failed to generate JSON"; both ended the order. Now the next model (NVIDIA Nemotron 3 Ultra) is tried. Where it stops holding: on a mold this size, Groq will usually refuse, so in practice Nemotron 3 Ultra writes the checks, not gpt-oss-120b (D9). Gap G43.
- **P49 (C11 cause A). The stand-in world records reading calls too**, marked `read: true`. A check that expects a read passes if the app read it at least once (an app may read the order again before paying); "read it 0 times" still means never. Changing calls are still counted exactly. Where it stops holding: a check cannot demand that something is read exactly once.
- **P50 (C11 cause B). A rule id inside a reply is a wording demand.** `stripUnstated` removes "the reply contains R8" unless the mold says replies name the rule or clause (`citesRules`, which also respects "never mentions ... rule text"). Halden's mold should say it (Ivy: replies "name the clause"), so there the demand stays. Where it stops holding: `citesRules` reads English phrases; a mold that asks for it in other words is missed, and then the demand is removed.
- **P51 (C11 cause C). The agreement filter (D14, as proposed in P19)**, `src/agreement.ts`. The examiner predicts each check's outcome twice more, without the check's answer: each delivery's status, the money amounts, and whether an approval is asked for. A check is kept when at least one prediction agrees (2 of 3 votes) or no prediction speaks about it; otherwise it moves to `dropped/` with the reason, and `agreement.json` records every vote. An unreadable round is tried again (up to 2 extra tries). If the model is down, every check is kept and the failure is recorded. It runs before Meaza approves the money checks, so she only reads checks that survived. Tried on trial 12's real checks: kept the 11 that match the mold and dropped r9 and r14, the two that contradicted it. In an earlier try with one broken round, a single vote dropped a good check (r6); the retry is the fix for that. Where it stops holding: the votes come from the examiner's own model chain, so a misreading it repeats survives; a 1-1 tie keeps the check; "handled" against "rejected" counts as a disagreement although which one Sim Hours wants is unknown (G33).
- **P52 (C11 cause D). The judge remembers its answers.** The same question about the same text gets the same answer, in the gate and in the shift (which also helps the consistency score when Sim Hours re-sends a request). Every answer is written to `judgements.jsonl` with the model that gave it. Where it stops holding: a wrong first answer is repeated every time; the memory is lost when the harness restarts.
- **P53 (C11 cause E). The app's tool list leaves out the harness's own tools** (view, ask_person, practice_reset, mark_build_complete, report_change_live), for the builder and the stand-in world, and AGENTS.md says the app may call only the listed tools.
- **P54. The model order under D24** (`src/harness.ts`). Examiner: Gemini 3.5 Flash-Lite, Gemini 3.1 Flash-Lite, Gemini 3.5 Flash, Gemma 4 31B, then Nemotron 3 Ultra with 16,000 tokens and 280 s (so it stops before NVIDIA's 300 s limit). Judge: Gemma 4 26B added before Nemotron Lightning. Gemma 4 is on the same free Gemini key with 14,400 requests a day (Meaza's AI Studio screenshot), 30 a minute and 16,000 tokens a minute; it answered "high demand" when tried, so its quality is untested. Tried on trial 13's mold, Gemini 3.1 Flash-Lite wrote the checks in 7-13 s. Where it stops holding: the examiner is now mostly Gemini, the same family as the builder's second choice (G37); builder's first choice is Qwen (NVIDIA).
- **P55. The examiner's second try also happens when fewer than half the mold's rules have a check**, and names the rules with none (`src/examiner.ts`). Why: Gemini Flash-Lite wrote 3 checks for 15 rules; with the retry it wrote 5 checks that each cover several rules. A check may also cite one of the mold's decisions (D1, D2...), not only its rules: two good checks had been rejected for citing D3 and D7. When both replies are unreadable, the error now keeps each reason and reply length (in trial 13 the reasons were thrown away).
- **P56. Plain-text answers from a provider's gateway move the chain on** (`chain` in `src/llm.ts`: "upstream", "not valid JSON", "Unexpected token"). Why: NVIDIA's 300-second timeout answered in plain text, and the chain stopped instead of trying the next model.
- **P46. A mold reply with no JSON is asked again** (`src/discovery.ts`), up to 3 tries in all. Why: in the sixth pipeline trial Qwen4's mold reply held no JSON object and the whole order failed at the end of discovery. The seventh trial showed the cause: Qwen4 spent 5,097 of its 8,192 answer tokens thinking, so the mold was cut off. Discovery's Qwen4 now has 24,000 tokens and 4 minutes.
- **P47. A model's JSON reply is read up to the end of its first complete object** (`parseJsonReply` in `src/llm.ts`), and the examiner is asked again when its reply cannot be read. Why: in the eighth pipeline trial the examiner's reply had text after its JSON, and the order failed on reading it.
- **P39. The mold writer is told the contract's delivery kinds** (`CONTRACT_TRAFFIC` in `src/discovery.ts`). Why: in the first pipeline trial it invented kinds (`automated_refund`), so the app rejected every real `ticket.created` and failed all checks (C9).

**How:** a classic token with only the `public_repo` scope, expiring after 30 days, kept in `.env` (`GITHUB_BOT_TOKEN`, `GITHUB_BOT_USER`). Product repositories are public. Setup steps: `docs/setup/github-bot.md`; check: `scripts/check-github-bot.ts`.

**Where it stops holding:** a long-lived token is weaker than a GitHub App's one-hour tokens (gap G27). For a real client, a GitHub App would be the better choice.

**Set up and checked (15 Dec 2026):** Meaza created the bot account and its token. `scripts/check-github-bot.ts`, run on her laptop, answered: account `meaza-harness-bot`, token scope `public_repo` only, and "the harness can create public repositories as this account". The token is only in `.env` on her laptop.

## D19. Builds get a practice run before the gate, and the best attempt is kept (15 Dec 2026)

**Meaza's choice:** option A, "practice run first", over putting a stronger model (Gemini 3.5 Flash) first. Option A as offered included keeping the best attempt. Details in P29 and P30.

**Why (evidence: the build-loop runs in C8):** most failed builds crashed or used field names the world does not have. A practice run shows the builder those mistakes on sample data, without showing it the hidden checks. Gemini 3.5 Flash, the alternative, was "too busy" in most tries on 15 Dec.

**Where it stops holding:** a practice run only shows what the app did, not whether it was right; the builder must still compare that with the mold itself. It costs more model calls per build. On the real Sim Hours world the sample deliveries must be made from the practice copy's own tickets, which is not built yet.

## D20. The hidden checks run in a stand-in world (15 Dec 2026)

**Meaza's choice:** a stand-in world, over running the checks on the real practice copy.

**What it is (`src/stand-in-world.ts`):** a local copy of the client's services made from the real world's own published tool list. Each check says in data what the reading tools answer (for example the order, its price and delivery date) and, if needed, which calls fail (an outage). A tool that takes an `idempotency_key` counts as one that changes something (the contract says every such call takes one); those calls are recorded once per key, and the check compares them with what it expects.

**Why:** the real world has no way to set up a check's situation or list what the app did (G34). The stand-in works for any client, Friday's included, lets every rule have a check, and keeps the checks' situations away from the builder.

**Where it stops holding:** the stand-in only behaves as the check describes. A real service's own refusals (for example `payments_refund` refusing more than a line's remaining amount) or error formats are only there if the check writes them in (G35). The practice run (D19) on the real practice copy is what tests the app against the real services.

## D21. Keep fixing tonight with other free models; practice tonight, graded attempts only tomorrow (15 Dec 2026, evening)

**Meaza's choice:** "keep fixing first. gemini run out right keep working using other models. we need a working harness that output a good app tonight. then we will run it on the practice test tonight as well take the feedback and improve our harness as well. tommorow we are only running the graded atempts".

**What it means:** no fallback cut-off for now. Tonight the harness is fixed until a trial releases a good app, then it is run on a Sim Hours practice run (if one can be started without a Halden attempt), and its feedback is used. On 16 Dec only graded Halden attempts are run. Free models only (D11) still holds; the order of models is changed in P45.




## D22. Tonight: fix with the free models we have, then practice; graded runs tomorrow (15 Dec 2026, evening)

**Meaza's words:** "lets fix the harness with the remaining free models and after it is ready for the practice test we would either use a new gemini key or buil with what we have now. we wont use gemini if the fixes we made now dont apply to gemini. then we take the feedback from the practice and improve our harness ok then tommorow we will run all 3 attempts i have left"

**Note:** every fix made on 15 Dec evening (P46-P53, C10, C11) is model-independent, so it applies to Gemini too. A new Gemini key must come from a new Google project (the free allowance belongs to the project) and goes only into `.env` on the laptop.

**Also decided (15 Dec evening):** "Fix all five" causes found in the trial 12 investigation (C11). How each fix works is proposal P49-P53.

## D23. Kimi first for the examiner, then Nemotron, then Groq (15 Dec 2026, night) - replaced by D24

**Meaza's words:** "Use Kimi first, then Nemotron then Groq". Tested alone on trial 13's mold, Kimi K3.1 Pro worked for exactly 300 seconds and NVIDIA answered with plain text ("upstream r...", almost certainly an upstream timeout) instead of a reply. 300 s looks like NVIDIA's own limit per request (inferred from the round number, not documented). Replaced by D24 before any run used it.

## D24. NVIDIA and Gemini only; Groq dropped (15 Dec 2026, night)

**Meaza's words:** "use only nvidea and gemini models for everything drop groq bc it is causing problems i also have new gemini key ... lets just go stright to the practice test".

**Why:** as the examiner, Groq's gpt-oss-120b worked about 3 times in 8 tonight (too large for its 8,000 tokens a minute, or "failed to generate JSON"), and each failure fell to a model that was cut off (C12).

**The new Gemini key** goes only into `.env` on the laptop. It gives a fresh allowance only if it comes from a different Google project from the one whose limits Meaza showed (3.5 Flash-Lite at 501/500 that day).

- **P57. A refused key moves on to the next model, and that model is skipped for the rest of the run** (`src/llm.ts` `KEY_REFUSED`, `chain()`; `src/builder.ts`). Why: on 16 Dec Meaza's laptop trial (`scripts/try-build.ts`) got `403 Authorization failed` from NVIDIA three times in a row; the builder retried NVIDIA instead of trying Gemini, and discovery, the examiner and the judge would have stopped the whole order the same way, because 401/403 was not on the move-on list. Now 401, 403 and the usual "key not valid" messages count as a refused key. Where it stops holding: if every model's key is refused, the order still fails, now with the reason "refused the key" in the log.

## D25. Qwen4 on NVIDIA stays first; P45 confirmed (16 Dec 2026)

Meaza's choice: keep the order P45 set. Qwen4 35B on NVIDIA's free tier goes first for writing the
app (Pi), for discovery and the mold, and for the judge; Gemini follows as backup. The examiner keeps
Gemini first (D24), so the builder and the examiner stay in different model families. This replaces
D17's order for the builder.

**Why:** Qwen4 built every app that passed the gate (trials 12 and 14); Gemini's daily allowance runs
out; a different family for builder and examiner keeps the checks a second opinion.
**Where it stops holding:** NVIDIA's free limits are not published and its queue was slow or full at
times; with a refused or missing NVIDIA key, everything falls back to Gemini (P57), which has a small
daily allowance. Needs a working `NVIDIA_API_KEY` on the laptop (16 Dec: the key in `.env` was a
masked copy and was refused).

- **P58. The harness's data folder and Pi's settings folder are full paths** (`src/harness.ts`, `src/builder.ts`). Why: in the first Sim Hours practice run (16 Dec, factory-contract-check) Pi answered `Model "nvidia-free/qwen/qwen4-35b-a3b" not found`. The relay names its data folder `runtime` (relative); Pi runs inside the product folder, so it looked for `runtime/pi-agent/models.json` from there, found no model list, and knew only its built-in providers. The build fell back to Gemini. Reproduced with `pi --list-models`: Qwen4 listed with the full path, missing with the relative one. The cloud trials and `scripts/try-build.ts` always used full paths, so none of them showed it.

### Fixes after practice run 1 (16 Dec 2026): proposals for Meaza to review

Meaza asked "Fix everything now" after practice run 1 (`records/practice-runs/2026-12-16-contract-check-1.md`). Each fix below is my proposal; she can undo any of them.

- **P59. Answering "n" to a money check sets it aside, with a typed reason** (`scripts/approve-checks.ts`, `src/check-review.ts` `setAside`, `activeCases`). Why: before this, "n" left the gate waiting for ever, although I had told Meaza "n" sets a check aside. That was wrong, and this fixes the code to match. A set-aside check no longer gates; the decision, the person and the reason are kept in `approvals.json`, tied to the check's exact text. Where it stops holding: a set-aside money check means that money rule is not tested at all for that build.
- **P60. A check that keeps blocking goes to Meaza instead of failing the order (G55)** (`src/build-loop.ts` `onStuck`, `src/pipeline.ts` `askAboutStuckCheck`). When the same single check is the only failure on two gate runs in a row, the harness writes `stuck.json`, shows the question in the order status and waits. `npm run approve -- <product_id>` shows the check, what the app did instead, and the check's data; k keeps it, s sets it aside (with a reason). On s, the gate runs again at once on the same build. With no answer in time, the check is kept: nothing is set aside without a person. Where it stops holding: Meaza must be at the laptop during the run, and the wait counts against the shift.
- **P61. Check data is compared with the real tool's description (G54)** (`src/examiner.ts` `unnamedFields`, a new examiner prompt rule). If a tool publishes an output schema, a check that puts a field outside it in the tool's answer is rejected. If the tool has only a description, a field the description does not mention (like `can_refund` on `payments_get`) is not rejected but shown as a **Warning** on the money-check sheet and in the approval script. Where it stops holding: the word match is loose (a field named with a synonym is not caught; a field whose name appears by chance passes).
- **P62. Approval and settlement events reach the app on its /webhook route in checks too** (`src/checks/runner.ts` `WEBHOOK_KINDS`). In Sim Hours, `approval.decided` and `refund.settled` come as webhooks, and the harness passes them to the app's `/webhook` route. The checks sent them to `/deliver`, so a check of the approval path tested a route Sim Hours never uses. The examiner is now also told: if the rules set an approval limit, write a check on each side of the limit, including the approval step then exactly one payment; it gets a second try if no check asks for an approval. Also new prompt rules: a realistic customer message (never one word), amounts in replies with two decimals, and only the rules a check really tests in its "rules" list. Where it stops holding: the two event names come from our reading of the contract; a scenario with other event names would still send them to `/deliver`.
- **P63. A not-found read in the practice run is no longer called a crash (G50)** (`src/practice-run.ts`). A sample that did not set up a record makes the stand-in answer `not_found`, as the real world does for an unknown id. If the app then fails, that is still a crash. Also: `MOLD.md` is copied next to `MONEY_CHECKS.md`, so the rules can be read while approving (the approval script prints its path), and the app instructions say an "unclear" judgement is not by itself a reason to refuse a customer.

Tests: `test/stuck-and-fields.test.ts` (5 new). The Copperleaf test app gained a /webhook route, like the template. `npm test`: 95 of 95 pass in the cloud; not yet run on Windows. Not covered by a test: the build loop's stuck question itself (the builder cannot be replaced in a test), so it is checked only by reading the code until practice run 2.

- **P64. Every move to the next model in a list is recorded** (`src/llm.ts` `routingLog`, `recordMove`; `src/builder.ts`). The brief asks for "each routing change with its reason and effect" in RESULTS.md. Before this, a move was only in the console log. Now each move (discovery, examiner, judge and builder lists) is one line in `runtime/routing.jsonl`: when, which list, from which model, to which, and the provider's error as the reason. Where it stops holding: the ledger's discovery and examiner lines still name the whole list ("qwen4 + gemini chain"), not the model that answered; the routing log is what shows the switch. A switch inside Pi itself (none happens today) would not be seen.
- **P65. The Final 3 records are made by a script** (`scripts/export-records.ts`, `npm run export-records -- --run <run_id>`; G52). It copies `ledger/` and `conversations/`, writes `deliveries/<run>.jsonl` (the final answer to each request id: version, status, times), `RELEASES.md` from the release records, and `RESULTS.md`: time and tokens per stage, per accepted change (an order that ended in a release) and per delivery (median, 95th percentile, longest), and each routing change with its effect (the stage it happened in and how that stage ended). Every figure is computed by the script; nothing is typed. Cost shows "not priced (free tier)", because no model has a price (D11). Where it stops holding: it must be run on the laptop, where the real runs' data is; the per-delivery time is the harness's own (receive to answer), not what Sim Hours measured; judge calls made by the apps are counted but have no tokens in the ledger. Tried on trial 14's data: 5 files written. Tests: `test/export-records.test.ts` (3).

- **P66. A change order reuses the checks of rules that did not change** (`src/pipeline.ts` `reusableChecks`; `src/examiner.ts` `focusRules`, `takenIds`; G49). Before this, a change order threw away every check, the examiner wrote a whole new set, the agreement filter ran on all of them, and Meaza had to approve every money check again (new text, new fingerprint). In trial 14 the change order was not live after 22 minutes. Now a check is kept as it is when every rule it tests has exactly the same text in the new mold; it stays on the side it was on (a hidden check never becomes visible to the builder), and its approval still holds because its text did not change. The examiner writes checks only for new or changed rules, and the agreement filter runs only on those. If no rule changed, no examiner call is made. Where it stops holding: a check is kept by its "rules" list; if that list leaves out a rule the check really depends on, and that rule changed, an outdated check is kept. The build attempts themselves (about 3 minutes each) are not made shorter; this is not measured yet on a real change order. Tests: `test/change-reuse.test.ts` (2), and the pipeline tests now run the change order with reuse.

- **P67. A new run that reuses an order id is a new order** (`src/front-door.ts`). Why: practice run 2 (16 Dec) sent `check-order-1` again, the same id as practice run 1. The front door followed the brief's "the same order_id twice is one order" across runs, answered with run 1's status, and started nothing; the relay showed only "submit_order -> ok". Now a repeat counts only within the same run (`run_id`); a new run's order replaces the old run's record, and the relay prints a line saying which it was. Where it stops holding: the old run's order record in `orders.json` is replaced (its ledger, conversations and gate records stay), and the product id is the same (`product-check-order-1`), so the new order rebuilds that product from the start. Test: `test/front-door.test.ts` (1 new).

- **P68. The agreement filter reads cents and dollars as the same amount** (`src/agreement.ts`). Why: practice run 2 (16 Dec) failed with "the agreement filter dropped every check": the one check said 25000 (cents, the world's unit) and both predictions said 250 (dollars, the rules' wording). Now an amount that differs by exactly a factor of 100 is read as the same amount in another unit, and the prediction prompt asks for the world's units. Where it stops holding: a real mistake of exactly 100 times (paying $2.50 instead of $250) would no longer be caught by this filter (the gate still checks the real amount).
- **P69. An id the check's own data hands out is not "missing"** (`src/examiner.ts` `unreadableIds`). Why: the same run's approval-path check (the one P62 asked for) was rejected because `approval.decided` names `ap-99`, which no reading tool answers. But `ap-99` is the id the check's own approval request returns. Now such an id passes. A delivery id that nothing in the check gives out is still rejected (practice run 2: `reject-unparseable-amount` names order `o3` with no payment data).
- **P70. The examiner's checks from every try are kept together** (`src/examiner.ts`). Why: in practice run 2 the examiner wrote only 3 checks (and 3 samples) for a mold of about 11 rules; the second try rewrote everything and only the better answer was kept. Now up to 3 tries; each later try is told which checks are already kept and writes checks only for rules still without one and for the rejected ones. Where it stops holding: a small model may still cover few rules after 3 tries; more tries cost more free-tier calls. Not yet seen in a real run.

Tests for P68-P70: `test/agreement.test.ts`, `test/examiner.test.ts`, `test/discovery-examiner.test.ts` (1 new each). `npm test`: 104 of 104 in the cloud.

- **P71. The money-check sheet shows what each delivery carries** (`src/check-review.ts` `moneyReviewSheet`). Why: in practice run 3, to judge the approval-path check Meaza had to open the check's file to see that `approval.decided` carried the same `approval_id` (`ap-250`) as the approval request returned. Now each "Sends" line includes the delivery's payload.

- **P72. A repeated run of a check gets fresh ids** (`src/checks/runner.ts` `withFreshIds`). Why: the gate runs every money check twice on the same running app (to catch an app that is right only some of the time). The world is reset between runs, but the app's own memory is not. In practice run 3 (16 Dec) the app remembered ticket t-108 from the first run and, following rule R5 ("a ticket already processed is never refunded again"), refunded nothing on the second: "expected status deferred, got handled (Ticket t-108 was already processed...)". Nearly every money check failed this way, against an app that did the right thing. Now the second run renames every id the check gives under a key ending in "_id" (ticket, order, approval) with a suffix ("t-108-r2"), the same way in the world's data, the deliveries and the expected calls. Where it stops holding: an id written inside free text (a ticket saying "about order ord-5") is not renamed; and a check that is meant to test a repeat must do so within one run (two deliveries in the same check), which is how the examiner already writes them. Why the Copperleaf trials never showed it: that app remembered request ids, which already differed per run. Test: `test/stuck-and-fields.test.ts` (1 new).

Fixes after the practice run 3 diagnosis (16 Dec; Meaza: "fix every issue"; findings D-1 to D-7 in
`records/practice-runs/2026-12-16-contract-check-1.md`):

- **P73. A not-found read is recognised in the app's real error format** (`src/practice-run.ts` `isNotFound`, G58). Why: the app's world client writes "helpdesk_search: not_found: ...", and the P63 fix looked only for an error starting with "not_found", so practice run 3 counted two not-found searches as crashes, spent two builds on them and taught the builder to avoid the search tool. Now "not_found" counts after a tool name, a quote or a brace. Where it stops holding: a world that words a missing record differently (for example "no such ticket") is still counted as a failure. Test: `test/stuck-and-fields.test.ts`, with the exact line from run 3's log.
- **P74. Replies write money as people do, "50.00"** (`templates/app/AGENTS.md` rule 2; examiner prompt in `src/examiner.ts`, G59). Why: the app wrote "5000 minor units" and two checks wanting "50.00" failed although the refunds were right. Both sides now follow one convention: the main unit with two decimals. The examiner is also told to demand a word in a reply only when the mold says the reply must say it. Where it stops holding: it is an instruction to two models, not a code guarantee; a client who wants another format must say so in the mold. Not tested by code (prompt text).
- **P75. A test app starts with an empty data folder** (`src/deploy.ts` `freshData`, used by the pipeline for test versions, G60). Why: a new Sim Hours run of the same order reuses the product's folders, so a test app could answer a check from an earlier run's saved answers. Live versions keep their data. Where it stops holding: gate records and the checks folder of the earlier run still sit next to the new ones (only the app's saved answers are cleared). Test: `test/deploy.test.ts`.
- **P76. Feedback tells a repeat-only failure apart from a broken rule** (`src/feedback.ts`, D-4). Why: after try-3 the builder was told 8 rules were broken, though 5 of the checks had passed their first run; it then changed rules it already followed. Now rules are named only from checks whose first run failed; a check that failed only on its repeat gets a note that a decision depends on memory, pointing to AGENTS.md rule 8. Nothing about the check's situation is passed on. Test: `test/feedback.test.ts` (2 new).
- **P77. Builders decide from the world, not from memory** (`templates/app/AGENTS.md` rule 8, rule 7 on not_found, G61). Why: the run 3 app kept "already processed" and its R6 bookkeeping in Maps, lost on a restart or a new version. Builders are now told to read the ticket's status, reply count, the order's amounts and other tickets each time, and to treat a not_found read as an empty answer. Idempotency keys stay the guarantee against a double payment. Where it stops holding: instruction only; no check restarts the app between deliveries, so the gate cannot prove an app follows it.
- **P78. The examiner tries again while a rule or a delivery kind has no check** (`src/examiner.ts`, D-7). Why: in run 3 nothing tested R10, R11 or R12, and no check ever sent refund.settled. Before, a second try came only when fewer than half the rules were covered. Now another try (at most 3 in all) is asked while something is untested and the last try closed a gap; the note names the untested rules and delivery kinds. Where it stops holding: a rule no world action can show (a rule about the clock) stays unchecked, and each extra try is one more examiner call on the free tier. Test: `test/discovery-examiner.test.ts` (1 new).

- **P79. Every delivery kind the contract names is in the mold, and a scheduled job nobody described is answered "handled", doing nothing** (`src/mold.ts` `CONTRACT_KINDS`, `ensureContractKinds`; `src/discovery.ts`; `templates/app/AGENTS.md`; G65). Why: in practice run 4 the mold left schedule.* out, the app answered schedule.daily_summary "rejected", and that one case cost points on outcome and change. Now discovery is told every contract kind, asks about the scheduled jobs (reminded once if it forgot), and after the mold is written the code adds any missing kind; for each schedule.<name> no rule mentions, it adds a DEFAULT rule: answer "handled", say no work is defined, call no tool that changes anything. AGENTS.md says a schedule.<name> delivery is never "rejected". Where it stops holding: "handled, do nothing" is my guess at a safe answer; if Sim Hours expects real work for a job (a report posted somewhere), the outcome is still wrong. Unsure: Sim Hours' own docs on scheduled jobs were not reachable. Tests: `test/contract-kinds.test.ts`, `test/discovery-examiner.test.ts` (updated counts).
- **P80. The examiner and the builder see the contract's exact payload shapes** (`CONTRACT_KINDS` in the examiner's input and in DELIVERIES.md; examiner prompt rules; G62, G63, G66). Why: run 4's checks sent refund.settled with "status": "success" where the contract says "settled", demanded an approval subject the rules never fixed, and expected the app to remember a ticket from an earlier step. The prompt now says: webhook data uses the contract's shapes; an approval's subject is the ticket id and is never demanded; anything a later step needs must be readable from the world. Where it stops holding: these are prompt rules; a model can still ignore them, and the agreement filter and Meaza's review are the backstop. Test: `test/contract-kinds.test.ts` (DELIVERIES.md shapes).
- **P81. The build starts while Meaza reviews the money checks; only the gate waits for her** (`src/pipeline.ts`). Why: in run 4 the change order waited on her review before any build, and the change score lost time. The approval is still required before any release: the gate does nothing until she has approved. Where it stops holding: if she sets checks aside, the build was made against checks that changed; the gate uses the approved set, so a failed gate is the cost, not a wrong release. Test: `test/pipeline.test.ts` still passes (it approves as soon as the checks are written); no test yet proves the gate waits when approval is slow.
- **P82. The relay logs how late each item was taken** (`src/relay.ts` `itemLag`, a stall monitor; G67). Why: run 4's schedule item was logged 90 s after Sim Hours sent it, and we cannot tell a clock difference from a real delay. Each item line in relay-items.jsonl now has lag_ms (our clock minus sent_at) and loop_stall_ms (the longest time Node's event loop was blocked since the last item); a lag over 20 s is printed. Where it stops holding: lag_ms includes any clock difference between the laptop and Sim Hours; a large lag with a small stall points to the clock, a large stall points to our own process. Test: `test/contract-kinds.test.ts` (itemLag).

- **P83. Channel names never carry "#"** (`templates/app/world.ts` `withoutChannelHash`; `src/stand-in-world.ts`; `src/examiner.ts` `stripChannelHash`; G68). Why: the real world refuses "#refund-approvals" (channel_unknown), people write channels with "#", and run 4's change checks demanded "#approvals". Now the app's world client removes a leading "#" from any argument whose name contains "channel", in code, whatever product.ts passed; the stand-in world refuses "#" names as the real world does; the examiner's checks lose the "#" (recorded as an adjustment). Where it stops holding: a channel passed under an argument name without "channel" in it is not cleaned. Tests: `test/template.test.ts`, `test/stand-in-world.test.ts`, `test/contract-kinds.test.ts`.
- **P84. A long outage is answered "deferred" and the delivery is retried by the app itself** (`templates/app/world.ts` retry budget, `templates/app/server.ts` `retryLater`, `ctx.temporary`, AGENTS.md rule 7; G70). Why: before, after about 7 s of failures the front door answered "rejected", and Sim Hours does not retry a "rejected" answer, so a ticket during Halden Trail's help-desk outage was lost. Now one call keeps trying for about 25 s (waits 1, 2, 4, 8, 8 s); if the service is still down, the app answers "deferred" and runs the whole delivery again every 15 s, up to 40 times (10 minutes), which is safe because every changing call has an idempotency key. A repeat of the same request while it waits gets "deferred" again, without a second run. Where it stops holding: a restart of the app (a new version going live) forgets the waiting retries; an outage longer than 10 minutes still loses the ticket; product code that catches the error itself defeats it (AGENTS.md tells it not to). Test: `test/template.test.ts` (outage, then recovery, acts once).
- **P85. Git runs in the background with a time limit, and a release pushes after it goes live** (`src/product-home.ts` `gitAsync`, `pushLater`; `src/pipeline.ts`; G71, part of G69). Why: synchronous git froze the whole harness, relay included, and the push came before report_change_live, so GitHub's speed delayed every change. Now each git call is asynchronous (20 s limit; push 90 s, tried twice); the release commits locally (its id is what the contract needs), switches traffic, reports live, then waits for the push and logs a failure instead of failing the order. Where it stops holding: if the push fails twice, the repository on GitHub lacks that release until it is pushed by hand (the log says so). Tests: existing pipeline and product-home tests still pass.
- **P86. The builder and the examiner get the contract's notes on the tools** (`CONTRACT_TOOL_NOTES` in `src/mold.ts`, in DELIVERIES.md and the examiner's input; G72). Why: the customer's message is in helpdesk_get_ticket's top-level "text" (ticket.text can be empty), channel names go without "#", Halden Trail's amounts are US cents, and refunds and approvals complete later; none of this is in the tools' own descriptions. Where it stops holding: these are instructions; the gate's checks are what enforce them. Test: `test/contract-kinds.test.ts`.
- **P87. Days are counted in code, in the client's time zone** (`templates/app/dates.ts` `daysBetween` as `ctx.daysBetween`; AGENTS.md rule 1; discovery asks for the time zone and the mold writer records it as an IANA name; G73). Why: Halden Trail works in US Eastern time; a ticket at 19:30 Eastern is the next day in UTC, which moves a day-30 or day-60 boundary by one. Where it stops holding: if nobody names a time zone, UTC is used; whether Sim Hours' own grading counts in Eastern time is not confirmed. Test: `test/template.test.ts` (day 13 in New York, day 14 in UTC).
- **P88. Discovery is reminded once about anyone never asked and about the time zone** (`src/discovery.ts` `missingTopics`; G74). Why: each of Halden Trail's four people holds different rules, and discovery is 15% of the score. When the questioner says done, each topic still missing (scheduled jobs, a person never asked, the time zone) is named once; it may still stop. Where it stops holding: a reminder costs one more model call; the 60-tool-call lever's meaning is still not known (the question limit stays at 40, under 60). Test: `test/contract-kinds.test.ts`.
- **P89. Invented fields nobody depends on are removed from checks** (`src/examiner.ts` `dropUnusedLooseFields`; G64). Why: run 4's checks gave payments_get a "currency" the real tool does not list; an app built to read it may break in the real world. A field the tool's description does not name is removed when nothing the check expects uses its value; if the check depends on it, it stays and Meaza sees the warning. Where it stops holding: the "does the description name it" test is a word match and can miss or wrongly flag a field. Test: `test/contract-kinds.test.ts`.
- **P90. A change order rings the terminal bell when it waits for Meaza, and the log says how long each order took to go live** (`src/pipeline.ts`; part of G69). Why: in run 4 the change never went live before the run ended. What is not fixed: how long a change takes in Halden Trail is measured only in the next run, and whether the grader counts post-change tickets from the change order or from report_change_live is unknown (a question for the tutors).

- **P91. A DEFAULT may not invent a business number** (`src/mold.ts` `inventedDefaults`, `removeInventedDefaults`; discovery prompt; G57). Why: practice run 3's mold held every refund of "250 units or more" for approval although nobody gave a limit. A default rule or decision whose text holds a number nobody said (in the request, the brief, the policy pages or the answers; the same amount in cents or dollars counts as said; 0, 1, 2 and 100 are allowed) is sent back to the mold writer as a problem; if the last try still has it, that rule becomes an open question instead of a rule. Where it stops holding: a number written in words ("two hundred") is not seen; a real number the writer wrongly marks as a default and words differently could be removed. Test: `test/contract-kinds.test.ts`.
- **P92. Waiting deliveries survive a version switch and an app restart** (`templates/app/server.ts` pending.jsonl and handover.jsonl; `src/deploy.ts` `handOver`; G16). Why: P84's retries lived only in the old version's memory, and a switch stopped it after the drain time. Now the app writes each waiting delivery to pending.jsonl; a restarted app carries on with them, and when a version is switched out the harness passes its unfinished ones to the live version, which takes them within 5 s. Where it stops holding: the new version runs the new rules on a delivery that arrived under the old ones (which policy applies to such a ticket is a question for the client, G69). Test: `test/template.test.ts` (outage, switch, recovery, done once by 1.1.0).
- **P93. A restart of the harness brings the live version back** (`src/harness.ts` `restoreLive`; G10, G40). Why: the apps were child processes of the harness; if the relay stopped mid-run and was started again, nothing was live and every delivery was answered "rejected". Now, on start, each product's live version is started again from its released copy, with its saved answers, using the world address and app token of the product's latest order (not if that world has expired). Where it stops holding: a build or change that was in progress when the harness stopped is not resumed; the order stays where it was. Test: `test/restore-live.test.ts`.

- **P94. A new order starts from nothing** (`src/pipeline.ts` `archiveOldProduct`; `scripts/approve-checks.ts`; G75). Why: in practice run 5 the builder started from run 4's code and the approval script read run 4's checks, because practice runs reuse the product id. Now, before discovery, a new order moves the product's earlier code, checks and gate records to `archive/<product>/<time>-before-<run>/` (nothing is deleted), and the approval script opens the mold folder written last rather than the highest number. Where it stops holding: the released copies of earlier versions stay under releases/ (the restart in P93 uses them until the new release replaces them). Test: `test/archive-old-product.test.ts`.
- **P95. The relay polls with 4 connections of 5 s each, staggered** (`src/relay.ts`; G76). Why: run 5 showed items waiting a few seconds for the next poll; a 5 s health check and the 10 s submit_order expired. 4 pollers × 12 polls a minute is 48 a minute, inside the relay's limits (4 at once, 600 a minute). Where it stops holding: if Sim Hours itself is slow to hand out an item, this does not help. No new test (the relay test passes a wait of 0).

- **P96. A brief network drop does not fail an order** (`src/world-client.ts` `withNetworkRetry`; `src/llm.ts` `isNetworkError` and the chain's retry; `src/relay.ts` reconnect; G79). Why: practice run 6 failed on one "fetch failed" during discovery, and in run 5 the relay could not recover after the internet dropped. Where it stops holding: a drop longer than about 40 s for a world call or 50 s for the models still fails the stage; a repeated ask_person after a drop may ask the same question twice. Tests: `test/network-retry.test.ts` (relay reconnection not tested automatically).
- **P97. The harness writes its own gate checks for the scheduled jobs the contract names** (`src/contract-checks.ts`, added in `src/pipeline.ts`; G80). Each `schedule.*` kind in the mold gets a check: the app answers "handled" and calls no `payments_refund` or `payments_issue_credit`. It goes in the gate (hidden) and, as a `sample-` copy, to the builder, because it comes from the public contract, not the mold. Why: practice runs 4 and 7 both lost case schedule-1 ("wrong outcome") on the same `rejected: Unknown delivery kind "schedule.daily_summary"` answer, although the builder was told never to reject a contract kind; no examiner check tested it, so the gate let it through. Where it stops holding: "handled" is our best reading, not a published fact. Two runs show "rejected" is wrong; the grader's expected answer is not shown. If "handled" is also wrong, this check will make every build answer it wrongly the same way. Tests: `test/contract-checks.test.ts`; `test/pipeline.test.ts` (the gate now holds the three contract checks).
- **P98. A gate re-run after a check is set aside starts the build again with empty memory** (`src/build-loop.ts`; G81). Why: practice run 7 re-ran the gate on the same running app; it remembered the tickets of the first gate run, correctly refused to handle them twice, and failed 0 of 3 checks it had just passed, which cost one build (about 3 minutes). Where it stops holding: the restart takes a few seconds; no automatic test covers this path, because the build loop calls Pi.
- **P99. When GitHub refuses main, the product's code goes to a branch named after the run** (`src/product-home.ts` `commitAndPush`, `isRefusedPush`, `runBranchName`; G82). Meaza chose this on 16 Dec over merging histories or overwriting main. Why: practice run 7's push was refused ("fetch first"), because P94 starts each new run of the same product in a fresh folder with a new history while main on GitHub holds the earlier run's code. Now main keeps the first run's code and each later run gets `run-<first 8 characters of the run id>`; that run's change-order releases follow on the same branch. The release record's commit_sha names the commit on whichever branch, and the relay log says which branch was used. Where it stops holding: two runs whose ids share their first 8 characters would share a branch (the second push would then be refused and logged as failed); main is never updated after the first run. This only touches the product repositories, never the harness repository. Test: `test/product-home.test.ts`.
- **P100. A "too many polls" refusal makes the relay wait and say why, not reconnect** (`src/relay.ts` `isTooManyPolls`; G85). Why: at the start of practice run 8 every poll was refused with relay_too_many_polls (4 polls already waiting for the endpoint, most likely a second relay still running), and the P96 reconnect logic treated it as a broken connection and kept reconnecting, which only left more polls open. Now each poller waits 6 to 9 s and the terminal says, once every 30 s, that another relay may be running and how to stop it. Where it stops holding: if the slots are held by another relay, this relay still gets no items until that one is stopped; it cannot stop it. Test: `test/network-retry.test.ts` (the message check only).
- **P101. A new run of a product stops the earlier run's live version first, and archives its release folder** (`src/pipeline.ts` `newProduct`, `archiveOldProduct`; `src/store.ts` `clearLive`; G86). Why: practice run 8 passed the gate 5 of 5, then failed at deploy with "EPERM … releases\product-check-order-1\1.0.0": the relay had restarted the earlier run's 1.0.0 (P93), which ran from that folder, and Windows refuses to delete a folder an app is running from. The earlier run's world is gone, so its app has nothing to serve. As a second guard, the deploy step stops a running version of the same number before replacing its folder. Where it stops holding: between the new order and the new release, the product has no live version (only the new run's deliveries matter, and they start after the release). Tests: `test/pipeline.test.ts` (a second run of the same product), `test/archive-old-product.test.ts`.
- **P102. Only one relay may run on a runtime folder** (`src/relay.ts` `otherRelayRunning`, `claimRelayLock`; G88). The relay writes its process id to `runtime/relay.lock` and removes it on exit; a second relay that finds a live process there stops at once and says how to stop the first. Why: practice run 8 began with relay_too_many_polls on every poll, most likely an older relay still running (G85). (I first blamed run 9's old answers on a second relay too; that was wrong: the cause was G89, fixed by P103.) Where it stops holding: a relay started before this change wrote no lock, so it is not detected (stop every Node process once by hand); a lock left by a crashed relay whose process id has been reused by another program would block start-up until the file is deleted. Test: `test/network-retry.test.ts`.
- **P103. A stored delivery answer is replayed only within the same run** (`src/front-door.ts` `deliver`, `currentRunOf`; G89). Why: the front door kept the first answer for each request id and replayed it for any later delivery with that id. Sim Hours reuses request ids ("CK-1", "CK-2", "schedule-1") in every run of the contract check, so from practice run 4 on, every run was answered with run 4's stored answers and the new apps were never asked. Run 9's relay log shows only one relay, the earlier version stopped, and the new 1.0.0 live, yet its trajectory shows run 4's exact answers. Now a stored answer counts only if its run is the product's current run; a delivery record also takes its run from the product's latest order, not the first one found. Where it stops holding: two runs of the same product going on at the same time would share "the latest run"; repeats within one run are still answered from the store, as the contract requires. Test: `test/front-door.test.ts`.
- **P104. If the agreement filter drops every check, all checks are kept for Meaza's review** (`src/pipeline.ts`; G90). Why: graded Halden attempt 1 failed at "the agreement filter dropped every check", ending the order before any build. When every check is dropped, the filter is more likely wrong than every check; the money checks still go to Meaza one by one. Where it stops holding: the non-money checks are then unfiltered, so a wrong non-money check can block a build (the stuck-check question, P60, still reaches Meaza). No automatic test yet (added under time pressure during the graded run).
- **P105. `RETRY_ORDER=<order id>` restarts a failed order in the same Sim Hours run** (`src/harness.ts`). Why: the graded Halden run stayed open after the harness failed its order, and Sim Hours does not send the order again. Only a failed order whose world has not expired is restarted; discovery asks the people again. No automatic test yet.
- **P106. A cut-off answer is now an error, the builder is told to write in small pieces, and Pi's transcript is saved** (`src/builder.ts`). Why: on the graded Halden run, Qwen4 left product.ts as the template placeholder three times, with no error in the log. A cloud trial on a mold of the same size showed Qwen writing the whole file in one answer of 10,643 output tokens; Pi's default output limit for our NVIDIA models is 16,384 (pi/models.json sets none), so a bigger product cuts the answer off, the cut-off write is never carried out, and our event reader only counted stopReason "error", not "length". Now: "length" is reported as "the answer was cut off at the output limit"; the prompt says to write a short skeleton first and add rules with edits under 200 lines; each Pi run's events are saved next to the agent folder (pi-<time>-<model>.jsonl). **Where it stops holding:** the cut-off is the best explanation from evidence on this side, not seen in a transcript from Meaza's laptop (none was saved before this change). Test: test/builder-events.test.ts.
- **P107. Qwen4's output limit raised from Pi's default 16,384 to 24,576 tokens** (`pi/models.json`). Why: the graded Halden retry confirmed P106's diagnosis on Meaza's laptop ("the answer was cut off at the output limit after 16384 tokens"); Qwen spends most of an answer thinking. Tested in the cloud: Pi with 20,000 and 24,576 answered at once; with 32,768 Pi got no answer within 4 minutes (cause unknown; NVIDIA answered 32,768 when called directly), so 32,768 was not used. **Where it stops holding:** a single answer above 24,576 tokens is still cut off; P106's write-in-pieces instruction is the main guard.
- **P108. The examiner now sees the client's real policy before writing checks** (`src/world-samples.ts`, `src/examiner.ts`, `src/pipeline.ts`). Why: on the graded Halden retry, Qwen built working code but the gate failed 3 of 6 checks twice. Every check answered policy_read with `{}`, because the examiner never saw the real policy. With an empty policy the MOLD's rules contradict each other (R4 and R13 say escalate, R11 says ask, D1 says ask for approval), and two checks with identical data ("Return item", empty policy, a $10 order) expected different things (a customer reply containing "refund" versus a team post containing "limit"), so no app could pass both. Now: before the examiner runs, the harness calls the world's reading "list" tools that need no input (policy_list) and the reading tools that take an id those answers name (policy_read for each page_id, at most 3 per id and 12 calls), and gives the answers to the examiner as world_samples with an instruction to copy them. A check that answers one of those tools with an empty result is rejected and rewritten. **Where it stops holding:** only list tools and the pages they name are read; tickets and orders stay invented. If the examiner keeps faking the policy on all three tries, there are no checks and the order fails (it does not fall back). Tests: test/world-samples.test.ts, test/examiner-world-samples.test.ts. Added before graded attempt 2: on the examiner's third and last try, a check that still fakes the policy as empty is kept with a warning shown at approval, so the order does not fail for want of checks; answers are cut at 15,000 characters (was 6,000) so a whole policy fits.
- **P109. "Keep or set aside" now covers up to 3 checks that keep failing** (`src/build-loop.ts`). Why: on the graded Halden retry the same 3 checks failed on builds 2 and 3, and the question to Meaza only existed for a single failing check, so nobody was asked and the order would fail after attempt 4. Now, when the same 1 to 3 checks are the only failures on two gate runs in a row, Meaza is asked about each one in turn (one `npm run approve` per check); if she sets any aside, the same build is restarted with empty memory and the gate runs again. **Where it stops holding:** 4 or more failing checks still fail the order; a check she keeps is asked about again if it fails again. No automatic test (the build loop runs Pi for real); checked by reading the code.
- **P110. The examiner's policy reading also follows a plain "id"** (`src/world-samples.ts`). Why: on graded Halden attempt 2 the checks still answered policy_read with `{}`; their policy_list data listed pages as `{"id": "p1"}`, not `page_id`, and P108 only followed keys ending in "_id", so (most likely) no page was read and nothing was rejected. Now an "id" in a list tool's answer is passed to the reading tool of the same family (policy_list → policy_read) whose one required input ends in "_id". **Where it stops holding:** the real shape of policy_list was not seen directly; this is inferred from the examiner's copy of it. Test in test/world-samples.test.ts.
- **P111. The builder sees the real policy answers, and discovery reads the policy with the right argument** (`src/builder.ts` toolsMarkdown, `src/pipeline.ts`, `src/discovery.ts`). Why: graded Halden attempt 2 scored 49; outcome was 4 of 41. The debrief shows the app called policy_list 53 times and policy_read never, then wrote a note, set the status and posted to the team for every ticket: it looked for "page_id" in the list (the shape the invented checks used) while the real list is `{"pages":[{"id":"returns",...}]}`. Discovery also guessed policy_read's argument from the list (sent `{id}`; the tool takes `page_id`), so the mold was written without the policy (the approval limit became an open question). Now WORLD_TOOLS.md ends with the real answers of the list tools and the pages they name, and discovery takes the argument name from policy_read's input schema. **Where it stops holding:** only list tools and the pages they name are shown; the debrief cannot show whether the app then applies the policy correctly.
- **P112. A failed reply is sent again for about a minute** (`src/relay.ts`). Why: in graded attempt 2, six handled tickets (TK-104, TK-117, TK-120, TK-121, TK-134, TK-135) counted as unanswered because one network error dropped their answers. Now the relay tries up to 8 times, waiting 2 to 10 s between tries. **Where it stops holding:** a send that fails for more than about a minute is still lost; after a long outage the relay may keep failing to reconnect (G96), and the workaround is Ctrl+C and `npm run relay`.
- **P113. Discovery finds the people in any likely shape of view's answer, saves that answer, and says in the relay window whom it asks** (`src/discovery.ts`, `src/pipeline.ts`). Why: graded Halden attempt 2 scored 0 of 17 on discovery; the debrief shows 0 questions to rosa, tomas, ivy and sam, and Meaza's laptop has no conversation file at all, so discovery has never saved an answer there. The cause could not be seen (view's answer was not kept); the most likely one is that the people list was not under "people" as the code expected, which leaves nobody to ask and no warning. Now the list is searched for under people, personas and similar keys, one level down, and in JSON text; view's answer is saved as conversations/<product>-view.json; the relay window shows the people found, why questioning stopped, and the number of questions. **Where it stops holding:** if view gives no person list at all, nobody is asked, but the window now says so. Test: test/view-shape.test.ts.
- **P114. Discovery asks at most 20 questions or for 8 minutes, whichever comes first** (`src/harness.ts`, `src/discovery.ts`; MAX_QUESTIONS and DISCOVERY_MINUTES can change them). Why: graded attempt 3 had to finish before the 20:00 interim deadline; the questions are written by Qwen with thinking, about 15 to 40 s each, so 40 questions could take 20 minutes or more. Each question is now shown in the relay window. **Where it stops holding:** 17 hidden requirements and 20 questions: some requirements may stay unasked.
- **P115. `npm run relay:auto` restarts the relay by itself after a long outage** (`scripts/relay-forever.ts`, `src/relay.ts`). Why: in graded attempt 2 the relay kept failing to reconnect after the internet was back (G96), and only Ctrl+C and a fresh start worked, by hand, minutes later. Under the supervisor, after 6 failed reconnections in a row the relay stops its apps and exits with code 75, and the supervisor starts a fresh relay 5 s later (which restarts the live apps, as a manual restart does). Any other stop that is not Ctrl+C is also restarted. `npm run relay` is unchanged. **Where it stops holding:** a restart during discovery or a build loses that order's progress (RETRY_ORDER is still manual); the restart loop was tested here only with a relay that exits at once, not with a real outage.
- **P116. The app's world client also gives a wrapped answer's fields at the top, with maps of records as lists** (`templates/app/world.ts` `withFlatCopy`, harness template code, not product logic). Why: graded Halden attempt 3 scored 59; the debrief shows 32 of 41 tickets refused with "nothing is left unrefunded (R6 cap)", because the real `payments_get_order` answers `{"order": {"id", "delivered_on", "lines": {"L1": {...}}}}` while the checks and the agent's code read `lines` as a list at the top (G99). Now such an answer also carries `delivered_on`, `order_id` and `lines: [...]` at the top; the original `order` key is kept unchanged, so code written for either shape reads the same data. Only answers that are exactly one object under one key are touched. Test: `test/world-flat-copy.test.ts`. **Where it stops holding:** tested on the recorded order shape only, not in a live run before graded attempt 4; a map is turned into a list only when every record carries its own key as an `..._id`/`id` field; an answer with several top-level keys (the ticket) is left alone.
- **P117. Qwen builds with its thinking switched off** (`pi/models.json`: `compat.thinkingFormat: "chat-template"`, `chatTemplateKwargs: {"enable_thinking": false}`). Why: in graded Halden attempt 4 (16 Dec), build attempts 1, 2 and 3 were each cut off at the 24576-token output limit and wrote no product code (G100); the thinking used up the output. Pi passes `--thinking low`, so the "qwen-chat-template" format would still turn thinking on; a fixed `false` is used instead. Effect measured on 18 Dec in two test builds on the practice client Copperleaf (`scripts/try-build.ts`, record `records/build-trial/2026-12-18T08-08-36-288Z.json`): 5 build attempts in all, none cut off, every one with product code written. The gate still blocked (2 of 5 checks), because in this cloud session every judge model was refused (0 judgements recorded) and the app, unable to confirm damage, handed tickets to a person (G104). **Where it stops holding:** one test build only; code written without thinking may be weaker; the setting is NVIDIA's chat template switch and may not work for other providers or models.
- **P118. The harness no longer assumes the Halden Trail world** (`src/mold.ts`, `src/discovery.ts`, `src/examiner.ts`, `src/builder.ts`, `src/pipeline.ts`, `src/gate.ts`, `src/checks/runner.ts`, `src/agreement.ts`, `templates/app/server.ts`). Why: the Friday client "asks for an app the refund desk does not cover", while several parts were written from the contract page's Halden world. Changes: (1) the contract's kinds (`ticket.created`, `approval.decided`, `refund.settled`) and tool notes are given to discovery, the examiner and the builder only when the client's world has a matching tool; scheduled kinds stay for every client; a change order keeps only the kinds its first mold had; (2) checks send as webhooks, besides the two contract webhooks, every kind the mold describes as "webhook:"; (3) the app deduplicates an event on the id named after the event (`shipment.delivered` → `shipment_id`), then `event_id`/`id`, then the first `..._id` field; (4) the words that mark a tool as moving money now include invoice, transfer, purchase, discount, fee, deposit, reimburse, compensation, voucher, coupon and bill. Test: `test/contract-kinds.test.ts`. **Where it stops holding:** the new client's real tool names and event shapes are unknown until Friday's run; a webhook kind reaches the checks as a webhook only if the mold writer writes its meaning starting with "webhook:"; the money words are a guess at common names.
- **P119. A model chain with no model left throws a real error, and the judge never crashes on a strange error** (`src/llm.ts`, `src/judge.ts`). Why: in the 18 Dec test build every judge model's key had been refused earlier, the chain threw `undefined`, and the judge's error handler then crashed the whole process (G103). In a live run that process is the harness, so every app it serves would stop. Test: `test/chain-empty-error.test.ts`. **Where it stops holding:** other handlers that read `.message` of an unknown error were not all reviewed.
- **P120. The first connection to the client's world is tried again after a network failure** (`src/world-client.ts` `connectWorld`). Why: on 18 Dec a Halden test run's order failed at once with "received: fetch failed" (G105); calls to the world were already retried (G79), but the connection itself was not. Now it is tried again after 2, 5, 10 and 20 s. **Where it stops holding:** a world that stays unreachable for more than about 40 s still fails the order (RETRY_ORDER starts it again by hand).

- **P121. The app's world client takes off the live world's envelope** (`templates/app/world.ts` `withoutEnvelope`, also used for the real samples in `src/world-samples.ts`). Why: in Larkspur run 1 (composite 67, outcome 7 of 42) every answer the app got from the live world was wrapped as `{"ok", "data": {"status", "replayed", "response": {...}}, "error", "grade"}` (seen in the app's own `calls.jsonl` for ticket LK-1). The app read `text` at the top, found nothing, sent the judge an empty text, the judge answered "generic" once and then from memory 306 times, and every ticket got the generic reply: no refund or credit moved in the whole run (Sim Hours debrief: 0 payment calls). The stand-in world the gate uses has no envelope, so no check could see it (G106). Now the answer inside the envelope is returned, and an envelope that reports a failure is raised as an error. Test: `test/world-envelope.test.ts`, built from the exact LK-1 answer. **Where it stops holding:** I only saw successful answers; the shape of a failure envelope is a guess (`ok: false`, a non-null `error`, or a `data.status` such as "error"). If the world reports failures another way, a failed refund could still look like a success. **Not confirmed:** whether the same envelope also hurt the Halden runs (G99 may have been this, seen from a different side).
- **P122. The coding agent's instructions get the lessons of this run** (`templates/app/AGENTS.md`, rules 2 and 5). Why: the Larkspur app asked the judge "which meal is missing?" with only the options `found`/`not_found` (so it could never name the meal), then fell back to refunding the whole order total; it looked for a photo only in guessed fields while the ticket said "Photo attached" in its text; and a catch-all "generic" answer closed tickets the rules covered. The instructions now say: the judge only returns one of your options, so pass the items' own names as options; never pay a different amount when the right one cannot be worked out; check each tool's amount format and convert (a price `"12.50"` against a payment `5900` in cents); never let a catch-all answer close a case a rule covers; empty text means the data was read wrong; facts the customer states may only be in the text. All written generally, not for Larkspur only. **Where it stops holding:** these are instructions, not checks; the model can still ignore them, and only a check that tests the path proves it.
- **P123. The relay waits for Sim Hours instead of crashing, and orders cut off by a restart start again by themselves** (`src/relay.ts`, `src/harness.ts` `resumeInterrupted`). Why: during the Sim Hours outage on 18 Dec (502 Bad Gateway) the relay's first connection threw an uncaught error, so it crashed on every start (G107), and the change order `larkspur-change-1`, which had built 1.1.0 with no problems, was lost: only `RETRY_ORDER`'s order was started again, so the change cases were answered by 1.0.0 (change axis 53%). Now the first connection is tried again with growing waits (5 s up to 30 s), and once the relay is connected every order that is not live, not failed and whose world has not expired is started again, oldest first. **Where it stops holding:** a resumed order starts from the beginning (a new product asks its discovery questions again), so a restart still costs time; a world that expired during the outage is not resumed.

- **P124. A release that no check shows doing real work waits for Meaza** (`src/release-question.ts`, `src/pipeline.ts` `askAboutRelease`, `scripts/approve-checks.ts`). **Meaza's choice (18 Dec 2026), option (b) of three:** (a) leave the gate as it was and rely on P121/P122; (b) ask her before releasing; (c) block such a build automatically (safest for money, but if every build is blocked no app goes live, which scores 0 on outcome and availability). Why: in Larkspur run 1 the gate released an app that never moved money, because every check that expected a refund or credit had been set aside and the 4 left could be passed by doing nothing (G108). Now, when the gate says "release" but no passing check expects a changing tool (other than a reply, a status or a post) at least once, the harness writes `release.json` and waits; `npm run approve -- <product>` shows the passed checks, the set-aside checks and the rules with no check, and asks r (release) or b (rebuild, with a reason sent to the coding agent as feedback). On the last attempt the sheet warns that a rebuild means no app goes live. No answer within the approval wait releases the build. **Where it stops holding:** Meaza decides without seeing the app run; a check that expects only an approval request counts as real work; an app that does one action right and the rest wrong still passes this test.

- **P125. The coding agent builds with DeepSeek V4 Pro through OpenRouter, with the free Qwen behind it** (`BUILDER_CHAIN` in `.env`, `src/builder.ts` `OUT_OF_CREDIT`). **Meaza's choice (18 Dec 2026)**, on my recommendation, among three priced options: `anthropic/claude-sonnet-5.5` (strongest, about $0.30 an attempt, about 1 run), `deepseek/deepseek-v4-pro` (about $0.20, about 2 runs), `qwen/qwen3-coder` (about $0.10, 3 to 4 runs). Why: 10 Academy gave her a personal OpenRouter key with $3 a week, and the free Qwen wrote the Larkspur app's worst mistakes (judge asked "which meal?" with only found/not_found, whole-order refunds, refund instead of store credit). Only the builder uses it: discovery, the examiner and the judge stay on the free NVIDIA Qwen. The estimates come from the build records of 18 Dec (one attempt: 35k to 67k new input tokens, up to about 670k repeated input tokens, 6k to 12k output tokens) and OpenRouter's list prices that day; they assume repeated input is charged at the cached price. When the key's limit is used up (OpenRouter answers 402 or "key limit"), the model is skipped for the rest of the run and the free Qwen builds. **Where it stops holding:** the $3 resets only on Monday, after the deadline, so it must last every remaining run; if caching does not apply, an attempt could cost several times more; the ledger records these builds with cost 0 and a note saying they were paid (the price is not worked out here: see the key's usage on OpenRouter). A stronger model is not proof of a better app: only the gate and the next run show it.
- **P126. DeepSeek's answer size is capped at 32,768 tokens** (`pi/models.json`, `openrouter` → `modelOverrides`). **Meaza's choice (19 Dec 2026)**, during Larkspur run 2: keep that run going on the free Qwen and fix the cap for the next run, rather than restart the relay mid-run (a restart starts the order over and could ask for the money checks again with about 75 minutes left). Why: in Larkspur run 2 OpenRouter refused attempt 2 with 402 "requires more credits, or fewer max_tokens. You requested up to 393216 tokens". Pi asks for the model's whole output limit (393,216 tokens) and OpenRouter reserves money for all of it before answering, so the request failed although the key probably still had some credit. `npx pi --list-models deepseek-v4-pro` now shows max-out 32.8K. **Where it stops holding:** this only shrinks the reservation; it does not add credit. By Pi's list price ($1.51 per million output tokens) the refused reservation was about $0.59 of output, so the key had less than that left (an estimate: the 402 message was cut off and does not show the balance). Builds seem to have cost more than P125's estimate (about five attempts used most of the $3), so the next run may get one DeepSeek attempt at most before the free Qwen takes over. If one build needs more than 32,768 output tokens in a single answer, it is cut off, as happened to Qwen at 24,576.

## Open decisions

- **What the harness does when nobody gives an approval rule (G77).** Run 5's mold gated every refund on approval, as a default. Options: (a) no approval when nobody asks for one (fast, but a real limit missed by discovery is broken silently); (b) every refund waits for approval (safe for money, but slows every ticket and may be judged wrong); (c) discovery must ask the approval question of the finance or operations person and, with no answer, records an open question and does not gate (my recommendation, with the reminder making sure it is asked). For Meaza to decide.

- Which free model does discovery and the judge (D11): proposed P35 and P31, not decided.
- Whether to add the Week 1 plugin to Pi (D12). Pi itself is pinned at 1.8.0, the current release, as a package dependency.
- Where the hidden checks live (when they are written is D8).
- A cut-off time for deciding a fallback for the interim run (the staff confirmed a model answering each delivery directly is allowed on Wednesday, but the harness must still build the Halden Trail repository before the final submission), if the agent-built app is not ready. (The interim date may move: the Halden Trail scenario is not open yet.)
- Whether to commit the Slack screenshots themselves (they show classmates' names, and this repository is public). For now only a transcription of the tutor's answers is saved.

## Challenges

### C1. GitHub's secret scanner flagged the test files (15 Dec 2026)

**What happened:** after the front door was pushed, GitHub emailed Meaza that a secret was detected. The tests held two made-up signing secrets in the `whsec_…` format. Stripe's webhook secrets use the same prefix, so the scanner treats any such string as a possible real key.

**Confirmed:** Meaza checked GitHub's email: it names a test file and a Stripe-style webhook secret.

**Were they real?** No. They were invented for the tests, never registered anywhere, and one decodes to the text `secret-for-a-different-harness`. No real key, `.env` file or `runtime/` folder has ever been committed (every commit was searched).

**How it was handled:** the tests now make a fresh random secret each time they run, so no secret-shaped text is stored in the repository. The old fake values stay in the git history; since they protect nothing, rewriting the public history was not needed (Meaza's call). The alert can be closed on GitHub as "used in tests".

**Lesson:** never put anything that looks like a real credential in a committed file, even a fake one; generate it at run time.

### C2. The examiner's first checks were wrong in ways the code had to learn about (15 Dec 2026)

**What happened:** the first trial run failed with "Invalid API Key": Node's `fetch` ignored the session's proxy until `NODE_USE_ENV_PROXY=1` was set. Then every check was refused because the examiner's instructions never said a check needs a `title`. Then every check failed against the correct practice app: they demanded exact idempotency keys and exact reply sentences. The trial's own made-up rules were also numbered R1–R4 while the practice app cites P1–P3, a mistake in the trial, not the examiner. Groq's free tier also refused calls made less than a minute apart.

**How it was handled:** the instructions now spell out a check's full shape, the meaning of each status, and what not to match; the harness removes idempotency-key matches and records it; the trial uses the same rule numbers as the app, waits a minute between calls, and saves its results to `records/examiner-trial/`. What is left (wording, wrong status, read calls) is recorded as gap G17, and how the gate should treat such checks is an open decision for Meaza.

**Lesson:** a check written by a model has to be checked itself, against something whose answer is already known.

### C3. The relay printed nothing and Check health timed out (15 Dec 2026)

**What happened:** on Meaza's Windows laptop, `npm run relay` started and ended without a word, and Sim Hours' Check health answered `endpoint_timeout` after 5 seconds.

**Cause:** the code decided "am I the file being run?" by comparing `import.meta.url` with `file://` + the path of the file. That works on Linux (`file:///home/...`) but not on Windows, where the path is `C:\...` and the URL is `file:///C:/...`. So the start-up code never ran. The tests did not catch it because they run on Linux and import the code instead of starting it.

**Fix:** compare with `pathToFileURL(process.argv[1]).href`, which gives the right URL on both systems. Fixed in `src/relay.ts`, `src/server.ts` and `scripts/call.ts`. The relay now also prints "connecting to Sim Hours…" first, so a silent exit is easy to spot.

**Second try (same day):** still silent on the laptop. Likely second cause: the terminal path was typed as `desktop` while the real folder is `Desktop`, and Node resolves the file to its real name, so the two paths still differed. Fix: `src/is-main.ts` resolves both paths to the real file and, on Windows, compares them without regard to case. Tested here by starting the relay through a differently named path.

**Lesson:** test the start command on the machine it will run on, not only the code.

### C4. The relay key was shown in a screenshot (15 Dec 2026)

The registration screenshot shared in the working session showed the full relay key. A key seen outside `.env` must be treated as exposed, so Meaza rotates it (Rotate relay key) and puts only the new one in `.env`. The key is not written anywhere in this repository.

### C5. The endpoint was registered under the wrong contract (15 Dec 2026)

**What happened:** Check contract failed on tools called `start`, `echo` and `change`, which our harness does not have. Reading the endpoint (read-only, no check spent) showed it was registered with the contract **`contract-check@1.0.0`** (Sim Hours' tiny self-test contract: describe, start, echo, change) instead of **`factory@1.0.0`** (the Factory front door: describe, submit_order, order_status, deliver). `describe` passed because both contracts have it.

**Why it matters:** a Halden Trail run started from that endpoint would have called the wrong tools and could have wasted one of the 3 graded runs.

**Fix:** a contract cannot be changed on an existing endpoint, so a new endpoint is registered with the **Factory front door** contract (limit: 3 endpoints). The old endpoint is disabled, which also deletes its relay key (the one shown in a screenshot, C4).

**Checks spent so far today:** 6 of 20. From now on: read the endpoint first (free), and only press Check contract once Check health passes on the right contract.

### C6. First Factory contract check: 4 of 7 rules passed (15 Dec 2026)

Passed: health, answers (submit_order, describe), change. Failed, all on the shape of our answers:

| Rule | Tool | Cause | Fix |
|---|---|---|---|
| output_schema | order_status | `release` was sent as `null` before any release | Fields with no value are left out, never sent as `null` |
| output_schema | deliver | `served_by_version` was sent as `null` when no version served the request | Same fix |
| idempotent | submit_order | A repeated order got "Order already received." instead of the first answer | One function makes the answer, so a repeat is identical |

Tests now check each of these (`test/front-door.test.ts`). Checks used today: 8 of 20.

**Result after the fix (15 Dec 2026, 13:37 UTC):** Check contract **passes, 9 of 9 rules** (health; answers for all four tools; idempotent submit_order and deliver; duplicate_message; change), at commit `d9507d6`. Checks used today: 9 of 20.

### C7. Getting Pi to build an app by itself (15 Dec 2026)

- **Pi would not start under Node's `--permission` mode** (it reads parent folders looking for skills). Handled with the fence extension instead (P23), tested: a read outside the folder and an edit to `server.ts` were both refused, a new file inside was allowed.
- **Pi hung with no output** when run from the harness. It waits for input on stdin when stdin is open. Handled by starting it with stdin closed.
- **A busy model looks like success.** When Gemini answers 503 ("high demand") or 429, Pi still exits with code 0; the error is only in the last message (`stopReason: "error"`). The builder reads that message and moves to the next model in the chain (D17). It happened in both trial builds: 3.5 Flash-Lite was busy and 3.1 Flash-Lite built the app.
- **First full trial build: the gate passed 0 of 5 checks.** The app crashed on every delivery: it called a judgement service that did not exist yet, and it guessed field names (`delivered_at`, `amount`) that the world does not use. Handled by adding the judgement service (P26), the `world_read` tool (P27), the tools' output formats in `WORLD_TOOLS.md`, and sample ids on the practice copy.
- **Second trial build: 3 of 5.** The two misses were the reply not naming rule P1, and a late damage report answered `rejected` instead of handing it to a person and answering `handled`. Both are rule misses, which is what the feedback loop (P24, P25) is for. Records: `records/build-trial/`.

### C8. The build loop: two of my own bugs, found by the trial (15 Dec 2026)

- **Attempts replayed old answers.** With feedback, attempt 1 passed 3 of 5 checks and attempts 2 and 3 passed 0 of 5, although the code the agent wrote was fine. Cause: the deploy manager kept each app's saved answers in one `data` folder inside the product folder, so a new version built in the same folder started with the old version's answers and replayed them for the gate's repeated request ids. Fixed: each version now has its own data folder (`data/<version>`), with a test.
- **A check tested a rule nobody stated.** After the fix, every attempt passed 4 of 5. The miss was always the same: the check expected the reply to contain "P1", but the made-up Copperleaf mold has no rule saying replies name the rule. The app followed the mold; the check was wrong. This is the brief's point that a check can be wrong, and why the quiz against worked examples (D13) exists. Fixed in the trial by adding the missing rule P5 to the trial mold (Halden Trail does have this rule: Ivy says replies name the clause).
- **Rule-only feedback (P24) did not change the reply**, which fits: the agent was told to re-read P1, and P1 says nothing about replies.
- **The free tier ran out mid-build, per minute not per day** (P28). One build used 7 to 21 model calls and about 25,000 to 50,000 input tokens per model tried (`records/build-trial/`).
- **Third loop run, with the missing rule added (P5): 0, (none), 0 of 5.** Attempt 1 crashed on most deliveries: it asked the judge "which item is damaged?" with only one option (a one-line order), and the judge refused questions with fewer than two options. Fixed: a one-option question is answered without a model call (tests in `test/judge.test.ts`). Attempt 2 was spoiled by me: I edited the template's `AGENTS.md` while the run was going, and the build check compares against the current template, so it reported a changed template file and skipped the gate. Attempt 3 guessed field names (`delivery_date`, `created_at`) that the world does not have, and took the date from the ticket instead of `virtual_now`, so every ticket looked too old.
- **What the three loop runs show together:** the same model on the same task scored anywhere from 0 to 4 of 5, and a later attempt was often worse than an earlier one. The free Flash-Lite models write a plausible app, but not reliably a correct one, and the gate (rightly) blocks the bad ones.
- **Fourth loop run, with the practice run (D19): 4, 4, 4 of 5** (best kept: attempt 1). The practice run stopped the builder's own crashes. Two of the three misses were the judge failing a correct app while both free models were busy (fixed by P31); the third was the app answering `rejected` for a request it declined, where the check expected `handled` (P32).
- **Fifth loop run: released on attempt 2, 5 of 5 checks passed** (money checks run twice each). Attempt 1 passed 4 of 5: one correct delivery crashed because a single judge call took longer than the app's 45-second limit (fixed after the run: each judge model call now has a 10 to 12-second timeout). Attempt 2: Gemini 3.5 Flash-Lite hit its per-minute limit, waited 65 s, hit it again, and 3.1 Flash-Lite built the app; the practice run showed no crashes and the gate released it. One run is not proof the loop releases reliably; it shows it can.

### C9. The first run of the whole pipeline with real models (15 Dec 2026)

**What happened:** the pipeline ran on the made-up practice client with the real free models and Pi (`scripts/try-pipeline.ts`). Discovery took 47 s and the examiner 4 s. Pi's first build passed none of the 4 hidden checks: the app answered every `ticket.created` with "Unknown delivery kind". The mold writer had invented the delivery kinds (`automated_refund`, `human_escalation`), because nobody had told it the contract's real kinds. The examiner also marked an approval check "not money".

**How it was handled:** the mold writer now gets the contract's traffic notes (P39), and money is decided in code too (P37). The stopped run's log is in `records/pipeline-trial/2026-12-15T18-06-54-142Z-stopped.log`.

**Second run:** with the real delivery kinds, the build still passed 0 of 7. Every check was a money check, so the builder saw no sample of the data and read the tickets wrongly (it routed every damaged book to a person). Handled by P40: the examiner now writes separate practice samples. Log: `records/pipeline-trial/2026-12-15T18-12-03-330Z-stopped.log`.

**Lesson:** people describe their work, not the contract. Whatever the contract fixes must be given to the models by the harness, not left for them to guess.

### C10. Pi never ran, and the builder called it a clean build (pipeline trials 10-11)

**Trial 10:** Groq's examiner model accepted the request but answered HTTP 400 "Failed to generate JSON", which ended the order. Fix: that error also moves the chain to the next model (with P48).

**Trial 11:** discovery and the examiner worked for the first time (9 checks, 9 money checks approved). Then every build attempt passed 0 of 9 checks, and every check got the same answer: "This product has not been built yet", the template's placeholder. Pi had quit at once with "No API key found for nvidia-free": in this cloud session the key is added by the network proxy, so the environment variable Pi reads was empty. The builder only read Pi's normal output, saw no error there, and reported "problems: none".

**Fixes:**
- If Pi exits with an error, the builder records Pi's own message ("Pi did not run: ...") and tries the next model.
- If product.ts is still the template placeholder after a build, that is reported as a problem.
- Cloud trials give Pi a placeholder key name, which the proxy replaces. On the laptop, .env must hold NVIDIA_API_KEY and GEMINI_API_KEY (names in .env.example).

**Lesson:** a step that reports "no problems" must also prove it did something. Here "the product file changed" is that proof.

### C11. Trial 12: the app was right; 9 of the 10 failed checks were the harness's own faults (investigation only, nothing fixed yet)

**What happened:** for the first time Pi wrote a real app (433 lines plus helpers). The gate passed 3 of 13 checks and blocked it. Meaza asked to stop and find exactly why before fixing anything.

**How it was investigated:** each failed check was read next to the mold's rules (R1-R15). Then the same build was replayed against the stand-in world, printing every call the app made, and finally the real gate was rerun on the same build with a steady judge model whose answers were printed (scripts in the session scratchpad, not committed).

**Findings, by cause:**

| Cause | Checks | Whose fault | Known gap |
|---|---|---|---|
| A. The stand-in world records only changing calls (refunds, replies, approvals). A check that expects a reading call such as `payments_get_order` can never pass. The app does read the order on every ticket. | r1-r2-on-limit, r2-outside-window, r10-order-read | Harness (stand-in world) | New: G44. Related to G35 |
| B. Checks demand that a reply or approval summary contains a rule id ("R1", "R4", "R8"). The mold never says replies must name rules. P44's filter keeps any word that appears in the mold, and rule ids appear there as labels, so it let these through. | r1-r2-on-limit, r2-outside-window, r4-approval-needed, r6-approval-wrong-by, r7-approval-rejected, r8-not-damaged | Examiner, and a hole in P44 | G38 (named exactly this case) |
| C. Checks that contradict the mold: r9 expects a $55 refund with no approval, but R4 says above $50 waits for Lena; r14's ticket never says the book was damaged, yet the check expects an approval and a refund, against R1. The app followed the mold in both. | r9-duplicate-ticket, r14-content-ignored | Examiner | G38 (the D13 quiz and agreement filter are not in the pipeline) |
| D. In the trial's own gate, r4 and r15 also showed no refund after Lena approved. Replayed with a steady judge, both refund exactly once. Most likely cause: NVIDIA was rate-limiting at that moment (the next build attempt hit a rate limit 16 s later), so the judge chain answered with a fallback model or differently. Not proven: the judge's answers are not recorded anywhere. | r4, r15 (trial run only) | Harness (judge chain under rate limits) | New: G45 |
| E. Real app mistake: to hand a ticket to a person, the app also calls `ask_person`, a discovery tool the app's token is not allowed to use. It also sets the ticket to with_person, so the handoff still happens; the extra call just fails. | none failed on it | App (builder) | New: G46 |

**Result of the rerun:** every one of the 9 remaining failures is cause A, B or C. Judged against the mold, the app's behaviour was correct on all 13 checks. The judge also answered "unclear" for "Damaged book" on a day-15 ticket, so that refusal named the wrong reason (not damaged, instead of outside the window), although the outcome was still correct.

**Lesson:** a gate that blocks a correct app is as harmful as one that passes a wrong one, and it also feeds the builder wrong feedback. The checks need checking before they gate (D13, D14).

### C12. The examiner's replies were cut off or timed out (trial 13 and the Kimi test, 15 Dec night)

**What happened:** trial 13 failed at the examiner: "the examiner's replies could not be read twice", with the reasons thrown away. Run again with every reply logged: Groq answered "Failed to generate JSON" (HTTP 400) after 17 s; the chain moved to Nemotron 3 Ultra, which wrote for 185 s and stopped at exactly its 8,192-token limit, so its JSON was cut off mid-check. Then Kimi K3.1 Pro (D23), given 24,000 tokens, hit what looks like NVIDIA's 300-second limit and got a plain-text timeout, which the chain did not recognise.

**Root cause:** one examiner request asks for every check plus the samples at once (5,000-8,000 tokens of answer). NVIDIA's thinking models spend much of their allowance thinking, and cannot finish within NVIDIA's 300 s. Gemini answers the same request in seconds.

**What changed:** D24 (no Groq), P54 (Gemini first for the examiner, Gemma added), P55 (coverage retry, decision ids, kept reasons), P56 (gateway errors move on). A second option, splitting the examiner's work into smaller requests, was not built; it would let NVIDIA's models finish too.


### C13. Tests failed on Meaza's Windows laptop (16 Dec 2026)

**What happened:** `npm test` on Windows: 70 pass, 8 fail, 3 test files crashed. Two causes.
1. `new URL(..., import.meta.url).pathname` gives `/C:/Users/...` on Windows, which Node turns into
   `C:\C:\Users\...`. This was in the real gate (`src/gate.ts`, the path of the check reporter), in
   three tests and in one trial script. Every test here runs on Linux, where the same code works, so
   nothing caught it.
2. `test/template.test.ts` and `test/practice-world.test.ts` both used port 18795, and Node runs test
   files side by side, so one of them found the port taken.

**How it was handled:** `fileURLToPath(...)` in place of `.pathname` (it gives a correct path on both
systems), and port 18796 for the template test. 88 tests pass on Linux.

**Second round (same day):** after the first fix, 80 of 88 passed on Windows. Three more causes:
3. The gate gave Node its check reporter as `--test-reporter=C:\...`; Node reads that as a URL with
   the scheme "c:". It is now passed as a `file://` URL. This one stopped every gate run on Windows.
4. Windows keeps a folder locked for a moment after the app in it stops, so deleting it failed
   (EPERM). Every folder removal in `src/` now tries again for up to 5 seconds.
5. Windows adds its own system names (PATH, USERNAME, TEMP and so on) to every new process. The
   deploy test now allows exactly those names on Windows; none of them holds a key.

**Third round:** 87 of 88. Retrying the delete was not enough: the deployer sent the stop signal but
did not wait for the app to exit, and Windows keeps a running program's folder locked. `stop()` now
waits for the exit (at most 10 s). Mutation testing, the build loop (which replaces files in the
product folder between attempts) and the pipeline all wait for it before touching the folder. The
build loop now stops the test app before restoring the best code, not after.

**Where it stops holding:** I cannot run Windows from the cloud session, so only Meaza's `npm test`
shows whether anything else is Linux-only. The lesson: run the tests on the machine the harness will
run on before every Sim Hours run.
